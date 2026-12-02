# Verified inputs and prepared stacks are kept per analysis, so profile, preflight and execution
# download each file once and execution reuses preflight's stack. Layout under <root>/<analysisId>:
# inputs/<sha256>, stacks/<key>/ and tmp/ for work in progress.
#
# Runs hard-link entries into their own workspace instead of reading the cache. Evicting or
# expiring an entry only removes its cache name, so it can never change a file a run is using.
# An analysis only ever looks up its own directory, so entries are never shared between analyses.

input_cache_settings <- function() {
  list(
    max_bytes = suppressWarnings(as.numeric(Sys.getenv("R_RUNTIME_CACHE_BYTES", "6442450944"))),
    retention_seconds = 48 * 60 * 60,
    temporary_seconds = 60 * 60
  )
}

input_cache_root <- function(workspace) {
  root <- Sys.getenv("R_RUNTIME_CACHE_ROOT", "")
  if (nzchar(root)) {
    return(root)
  }
  file.path(dirname(normalizePath(workspace, mustWork = FALSE)), "cache")
}

# Returns the analysis's cache. Without a valid analysis ID the cache lives inside the workspace,
# so it is used only by this run and removed with it.
open_input_cache <- function(workspace, analysis_id) {
  shared <- is.character(analysis_id) && length(analysis_id) == 1L && grepl("^an_[a-z0-9]{32}$", analysis_id)
  root <- if (shared) input_cache_root(workspace) else NULL
  directory <- if (shared) file.path(root, analysis_id) else file.path(workspace, "input-cache")
  created <- tryCatch({
    dir.create(file.path(directory, "inputs"), recursive = TRUE, showWarnings = FALSE, mode = "0700")
    dir.create(file.path(directory, "tmp"), recursive = TRUE, showWarnings = FALSE, mode = "0700")
    dir.exists(file.path(directory, "inputs")) && dir.exists(file.path(directory, "tmp"))
  }, error = function(error) FALSE)
  if (!created && shared) {
    return(open_input_cache(workspace, NULL))
  }
  if (shared) {
    Sys.setFileTime(directory, Sys.time())
  }
  list(root = root, directory = directory, shared = shared)
}

file_sha256 <- function(path) {
  tolower(digest::digest(file = path, algo = "sha256", serialize = FALSE))
}

is_verified_file <- function(path, size, sha256) {
  isTRUE(file.exists(path)) &&
    isTRUE(file.info(path)$size == size) &&
    identical(file_sha256(path), tolower(sha256))
}

# Returns the entry path when it exists and still matches its size and hash. A damaged entry is
# removed, so the caller downloads it again.
cached_input <- function(cache, sha256, size) {
  path <- file.path(cache$directory, "inputs", tolower(sha256))
  if (!file.exists(path)) {
    return(NULL)
  }
  if (!is_verified_file(path, size, sha256)) {
    unlink(path, force = TRUE)
    return(NULL)
  }
  Sys.setFileTime(path, Sys.time())
  path
}

# Moves a verified download into the cache. Rename is atomic, so readers see either no entry or a
# complete one, and two runs adding the same file both succeed.
add_cached_input <- function(cache, temporary, sha256) {
  path <- file.path(cache$directory, "inputs", tolower(sha256))
  Sys.chmod(temporary, "0400", use_umask = FALSE)
  if (!file.rename(temporary, path)) {
    unlink(temporary, force = TRUE)
    return(NULL)
  }
  path
}

link_input <- function(source, target) {
  dir.create(dirname(target), recursive = TRUE, showWarnings = FALSE, mode = "0700")
  if (file.exists(target)) {
    unlink(target, force = TRUE)
  }
  linked <- suppressWarnings(file.link(source, target))
  if (!isTRUE(linked)) {
    linked <- isTRUE(file.copy(source, target)) && isTRUE(Sys.chmod(target, "0600"))
  }
  linked
}

# Inputs are files and prepared stacks are directories; both are evicted as a whole.
cache_entries <- function(root) {
  paths <- if (is.null(root) || !dir.exists(root)) character() else c(
    Sys.glob(file.path(root, "an_*", "inputs", "*")),
    Sys.glob(file.path(root, "an_*", "stacks", "*"))
  )
  sizes <- vapply(paths, function(path) {
    if (!dir.exists(path)) {
      return(as.numeric(file.info(path)$size))
    }
    sum(file.info(list.files(path, full.names = TRUE, all.files = TRUE, no.. = TRUE))$size, na.rm = TRUE)
  }, numeric(1))
  entries <- data.frame(path = paths, size = unname(sizes), mtime = file.info(paths)$mtime)
  entries[!is.na(entries$size) & !is.na(entries$mtime), , drop = FALSE]
}

# Removes analyses unused for the retention period and interrupted downloads, then evicts the least
# recently used entries until `reserve` more bytes fit under the cap.
sweep_input_cache <- function(cache, reserve = 0) {
  if (!cache$shared) {
    return(invisible(NULL))
  }
  settings <- input_cache_settings()
  now <- Sys.time()
  for (directory in Sys.glob(file.path(cache$root, "an_*"))) {
    if (identical(directory, cache$directory)) {
      next
    }
    modified <- file.info(c(directory, list.files(directory, recursive = TRUE, full.names = TRUE, include.dirs = TRUE)))$mtime
    if (difftime(now, max(modified, na.rm = TRUE), units = "secs") > settings$retention_seconds) {
      unlink(directory, recursive = TRUE, force = TRUE)
    }
  }
  temporary <- Sys.glob(file.path(cache$root, "an_*", "tmp", "*"))
  stale <- difftime(now, file.info(temporary)$mtime, units = "secs") > settings$temporary_seconds
  unlink(temporary[!is.na(stale) & stale], recursive = TRUE, force = TRUE)
  if (!is.finite(settings$max_bytes)) {
    return(invisible(NULL))
  }
  entries <- cache_entries(cache$root)
  entries <- entries[order(entries$mtime), , drop = FALSE]
  excess <- sum(entries$size) + reserve - settings$max_bytes
  for (index in seq_len(nrow(entries))) {
    if (excess <= 0) {
      break
    }
    unlink(entries$path[[index]], recursive = TRUE, force = TRUE)
    excess <- excess - entries$size[[index]]
  }
  invisible(NULL)
}

# Downloads up to four files at a time straight to disk. Returns which downloads succeeded.
download_in_parallel <- function(urls, paths, connections = 4L) {
  succeeded <- rep(FALSE, length(urls))
  pool <- curl::new_pool(total_con = connections, host_con = connections)
  for (index in seq_along(urls)) {
    local({
      position <- index
      handle <- curl::new_handle(url = urls[[position]], failonerror = TRUE, connecttimeout = 30L)
      curl::multi_add(
        handle,
        done = function(response) {
          succeeded[[position]] <<- identical(as.integer(response$status_code), 200L)
        },
        fail = function(message) NULL,
        data = paths[[position]],
        pool = pool
      )
    })
  }
  curl::multi_run(pool = pool)
  succeeded
}

# Increase when preparation changes what it writes for the same inputs.
prepared_stack_format <- "prepared-stack-1"

# Identifies a prepared stack by everything that decides its cells: each source's hash and type,
# the GDAL commands that place it, the grid, the study area, the locations, the validation policy,
# and the GDAL version. Returns NULL when an input has no declared hash.
prepared_stack_key <- function(sources, jobs, unchanged, grid, area, coordinates, policy_version) {
  hashes <- vapply(sources, function(source) {
    if (is.null(source$sha256)) NA_character_ else tolower(source$sha256)
  }, character(1))
  if (anyNA(hashes) || is.null(policy_version)) {
    return(NULL)
  }
  paths <- vapply(sources, `[[`, character(1), "path")
  describe <- function(job) {
    arguments <- job$arguments
    source <- match(arguments, paths)
    arguments[!is.na(source)] <- hashes[source[!is.na(source)]]
    arguments[arguments == job$target] <- "<target>"
    c(job$command, arguments)
  }
  digest::digest(list(
    format = prepared_stack_format,
    gdal = terra::gdal(),
    policyVersion = policy_version,
    sources = lapply(seq_along(sources), function(index) {
      list(sources[[index]]$datasetId, hashes[[index]], sources[[index]]$type, unchanged[[index]])
    }),
    jobs = lapply(jobs, describe),
    grid = list(
      format(as.vector(terra::ext(grid)), digits = 17),
      dim(grid)[1:2],
      terra::crs(grid)
    ),
    polygon = if (is.null(area$polygon)) NULL else terra::geom(area$polygon),
    coordinates = unname(as.matrix(coordinates))
  ), algo = "sha256")
}

# Links a verified stack into `directory` and returns its metadata, or NULL when the entry is
# missing, damaged, or does not hold exactly the expected files.
restore_prepared_stack <- function(cache, key, directory, expected) {
  entry <- file.path(cache$directory, "stacks", key)
  manifest_path <- file.path(entry, "manifest.json")
  if (!file.exists(manifest_path)) {
    # Entries appear with their manifest in one rename, so a directory without one is damaged.
    unlink(entry, recursive = TRUE, force = TRUE)
    return(NULL)
  }
  metadata <- tryCatch(jsonlite::read_json(manifest_path, simplifyVector = FALSE), error = function(error) NULL)
  names <- vapply(metadata$files, function(file) basename(file$name %||% ""), character(1))
  valid <- !is.null(metadata) &&
    setequal(names, expected) &&
    length(names) == length(expected) &&
    all(vapply(metadata$files, function(file) {
      is_verified_file(file.path(entry, basename(file$name)), file$size, file$sha256)
    }, logical(1)))
  if (!valid) {
    unlink(entry, recursive = TRUE, force = TRUE)
    return(NULL)
  }
  linked <- all(vapply(names, function(name) link_input(file.path(entry, name), file.path(directory, name)), logical(1)))
  if (!linked) {
    return(NULL)
  }
  Sys.setFileTime(entry, Sys.time())
  metadata
}

# Adds the prepared files in `directory` to the cache. Failing to cache never fails the run.
store_prepared_stack <- function(cache, key, directory, files, metadata) {
  staging <- tempfile("stack-", tmpdir = file.path(cache$directory, "tmp"))
  stored <- tryCatch({
    dir.create(staging, mode = "0700")
    sources <- file.path(directory, files)
    linked <- all(vapply(seq_along(files), function(index) {
      isTRUE(suppressWarnings(file.link(sources[[index]], file.path(staging, files[[index]]))))
    }, logical(1)))
    if (linked) {
      metadata$files <- lapply(files, function(name) {
        path <- file.path(staging, name)
        list(name = name, size = as.numeric(file.info(path)$size), sha256 = file_sha256(path))
      })
      jsonlite::write_json(metadata, file.path(staging, "manifest.json"), auto_unbox = TRUE, digits = NA)
      Sys.chmod(file.path(staging, files), "0400", use_umask = FALSE)
      dir.create(file.path(cache$directory, "stacks"), showWarnings = FALSE, mode = "0700")
      file.rename(staging, file.path(cache$directory, "stacks", key))
    } else {
      FALSE
    }
  }, error = function(error) FALSE)
  if (!isTRUE(stored)) {
    unlink(staging, recursive = TRUE, force = TRUE)
  }
  sweep_input_cache(cache)
  invisible(isTRUE(stored))
}
