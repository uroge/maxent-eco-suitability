# Verified inputs are kept per analysis, so profile, preflight and execution download each file
# once. Layout: <root>/<analysisId>/inputs/<sha256>, with downloads in progress under tmp/.
#
# Runs hard-link entries into their own workspace instead of reading the cache. Evicting or
# expiring an entry only removes its cache name, so it can never change a file a run is using.
# An analysis only ever looks up its own directory, so entries are never shared between analyses.

input_cache_settings <- function() {
  list(
    max_bytes = suppressWarnings(as.numeric(Sys.getenv("R_RUNTIME_INPUT_CACHE_BYTES", "6442450944"))),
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

cache_entries <- function(root) {
  if (is.null(root) || !dir.exists(root)) {
    return(data.frame(path = character(), size = numeric(), mtime = as.POSIXct(character())))
  }
  paths <- Sys.glob(file.path(root, "an_*", "inputs", "*"))
  details <- file.info(paths)
  data.frame(path = paths, size = details$size, mtime = details$mtime)[!is.na(details$size), , drop = FALSE]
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
    modified <- file.info(c(directory, list.files(directory, recursive = TRUE, full.names = TRUE)))$mtime
    if (difftime(now, max(modified, na.rm = TRUE), units = "secs") > settings$retention_seconds) {
      unlink(directory, recursive = TRUE, force = TRUE)
    }
  }
  temporary <- Sys.glob(file.path(cache$root, "an_*", "tmp", "*"))
  stale <- difftime(now, file.info(temporary)$mtime, units = "secs") > settings$temporary_seconds
  unlink(temporary[!is.na(stale) & stale], force = TRUE)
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
    unlink(entries$path[[index]], force = TRUE)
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
