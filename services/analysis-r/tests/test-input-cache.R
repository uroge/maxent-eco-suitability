source("r/validate.R")
source("r/cache.R")

check <- function(condition, message) {
  if (!isTRUE(condition)) {
    stop(message, call. = FALSE)
  }
}

expect_code <- function(expression, code) {
  observed <- tryCatch(
    {
      force(expression)
      NULL
    },
    validation_error = function(error) error$code
  )
  check(identical(observed, code), sprintf("Expected %s but observed %s.", code, format(observed)))
}

root <- tempfile("input-cache-")
served <- file.path(root, "served")
workspaces <- file.path(root, "workspaces")
dir.create(served, recursive = TRUE)
dir.create(workspaces)
request_log <- file.path(root, "requests.log")
invisible(file.create(request_log))
port <- 18091L

# The server runs in its own process, because downloads block this one.
server <- processx::process$new(
  file.path(R.home("bin"), "Rscript"),
  c("-e", sprintf(
    paste(
      "httpuv::runServer('127.0.0.1', %d, list(call = function(request) {",
      "  name <- basename(request$PATH_INFO)",
      "  cat(name, '\\n', file = '%s', append = TRUE, sep = '')",
      "  path <- file.path('%s', name)",
      "  if (!file.exists(path)) return(list(status = 404L, headers = list(), body = ''))",
      "  list(status = 200L, headers = list('Content-Type' = 'application/octet-stream'), body = c(file = path))",
      "}))",
      sep = "\n"
    ),
    port,
    request_log,
    served
  )),
  stdout = "|",
  stderr = "|"
)
on.exit({
  server$kill()
  unlink(root, recursive = TRUE, force = TRUE)
}, add = TRUE)

for (attempt in seq_len(100L)) {
  ready <- tryCatch({
    curl::curl_fetch_memory(sprintf("http://127.0.0.1:%d/ready", port))
    TRUE
  }, error = function(error) FALSE)
  if (ready) {
    break
  }
  Sys.sleep(0.1)
}
if (!ready) {
  stop(paste("The test file server did not start:", server$read_all_error()), call. = FALSE)
}

write_input <- function(name, size) {
  path <- file.path(served, name)
  writeBin(as.raw(sample.int(256L, size, replace = TRUE) - 1L), path)
  list(
    storageKey = name,
    originalName = name,
    size = as.numeric(size),
    declaredSha256 = digest::digest(file = path, algo = "sha256", serialize = FALSE)
  )
}

set.seed(7L)
files <- lapply(sprintf("layer%02d.tif", 1:6), write_input, size = 200000L)
occurrence <- write_input("points.csv", 5000L)
manifest <- list(datasets = c(
  list(list(dataset = list(id = "ds_occurrence", kind = "occurrence", format = "csv"), files = list(occurrence))),
  lapply(seq_along(files), function(index) {
    list(dataset = list(id = sprintf("ds_layer%02d", index), kind = "predictor", format = "geotiff"), files = list(files[[index]]))
  })
))

capabilities_for <- function(entries) {
  list(capabilities = lapply(entries, function(file) {
    list(storageKey = file$storageKey, url = sprintf("http://127.0.0.1:%d/%s", port, file$storageKey))
  }))
}

capabilities <- capabilities_for(c(list(occurrence), files))
analysis <- sprintf("an_%032d", 1L)
other_analysis <- sprintf("an_%032d", 2L)
cache_root <- file.path(workspaces, "cache")
messages <- character()
emit <- function(value) {
  messages <<- c(messages, value$message)
}

requests <- function() {
  readLines(request_log)
}

run <- function(mode, analysis_id = analysis, manifest_value = manifest, capability_value = capabilities) {
  invisible(file.create(request_log))
  workspace <- file.path(workspaces, sprintf("%s.%s.1", analysis_id, mode))
  unlink(workspace, recursive = TRUE, force = TRUE)
  dir.create(workspace)
  paths <- prepare_input_files(manifest_value, capability_value, workspace, emit, NULL, analysis_id)
  list(workspace = workspace, paths = paths)
}

same_bytes <- function(path, file) {
  identical(digest::digest(file = path, algo = "sha256", serialize = FALSE), file$declaredSha256)
}

# The first stage downloads every file; later stages of the same analysis download nothing.
profile <- run("profile")
check(length(requests()) == 7L, "The first stage did not download every input once.")
check(same_bytes(profile$paths$ds_layer03[[1L]], files[[3L]]), "A downloaded input does not match its hash.")
check(basename(profile$paths$ds_layer03[[1L]]) == "layer03.tif", "Inputs lost their original names.")
check(length(list.files(file.path(cache_root, analysis, "inputs"))) == 7L, "Verified inputs were not cached.")
validate <- run("validate")
check(length(requests()) == 0L, "Preflight downloaded inputs that were already verified.")
check(same_bytes(validate$paths$ds_occurrence[[1L]], occurrence), "A reused input does not match its hash.")
check(any(grepl("Reusing input files", messages)), "Reuse was not reported.")

# Another analysis never sees these entries.
other <- run("profile", other_analysis)
check(length(requests()) == 7L, "Another analysis reused this analysis's inputs.")
unlink(file.path(cache_root, other_analysis), recursive = TRUE)

# A damaged entry is downloaded again.
damaged <- file.path(cache_root, analysis, "inputs", files[[2L]]$declaredSha256)
Sys.chmod(damaged, "0600")
writeBin(as.raw(1:10), damaged)
repaired <- run("execute")
check(identical(requests(), "layer02.tif"), "Only the damaged entry should have been downloaded again.")
check(same_bytes(repaired$paths$ds_layer02[[1L]], files[[2L]]), "The damaged entry was used.")

# An entry evicted while a run uses it leaves that run's file intact.
Sys.setenv(R_RUNTIME_INPUT_CACHE_BYTES = "1")
sweep_input_cache(open_input_cache(repaired$workspace, analysis))
Sys.unsetenv("R_RUNTIME_INPUT_CACHE_BYTES")
check(length(list.files(file.path(cache_root, analysis, "inputs"))) == 0L, "The size cap did not evict entries.")
check(same_bytes(repaired$paths$ds_layer05[[1L]], files[[5L]]), "Eviction changed a file in use by a run.")

# Least recently used entries are evicted first.
invisible(run("profile"))
entries <- file.path(cache_root, analysis, "inputs", vapply(files, function(file) file$declaredSha256, character(1)))
Sys.setFileTime(entries[[1L]], Sys.time() - 3600)
Sys.setenv(R_RUNTIME_INPUT_CACHE_BYTES = as.character(200000 * 5 + 5000))
sweep_input_cache(open_input_cache(repaired$workspace, analysis))
Sys.unsetenv("R_RUNTIME_INPUT_CACHE_BYTES")
check(!file.exists(entries[[1L]]) && all(file.exists(entries[-1L])), "The least recently used entry was not evicted first.")

# Analyses unused for 48 hours and interrupted downloads are removed; recent ones stay.
expired <- file.path(cache_root, other_analysis)
dir.create(file.path(expired, "inputs"), recursive = TRUE)
writeBin(as.raw(1:10), file.path(expired, "inputs", "entry"))
Sys.setFileTime(c(file.path(expired, "inputs", "entry"), file.path(expired, "inputs"), expired), Sys.time() - 49 * 3600)
interrupted <- file.path(cache_root, analysis, "tmp", "interrupted")
writeBin(as.raw(1:10), interrupted)
Sys.setFileTime(interrupted, Sys.time() - 2 * 3600)
in_progress <- file.path(cache_root, analysis, "tmp", "in-progress")
writeBin(as.raw(1:10), in_progress)
sweep_input_cache(open_input_cache(repaired$workspace, analysis))
check(!dir.exists(expired), "An analysis unused for 48 hours kept its cache.")
check(!file.exists(interrupted), "An interrupted download was kept.")
check(file.exists(in_progress), "A download in progress was removed.")
unlink(in_progress)

# A missing file or a wrong hash fails with the dataset named and leaves nothing behind.
missing_file <- list(storageKey = "absent.tif", originalName = "absent.tif", size = 10, declaredSha256 = strrep("a", 64L))
broken <- list(datasets = list(list(dataset = list(id = "ds_absent", kind = "predictor", format = "geotiff"), files = list(missing_file))))
failure <- tryCatch(run("validate", manifest_value = broken, capability_value = capabilities_for(list(missing_file))), validation_error = identity)
check(identical(failure$code, "PREDICTOR_FILE_UNREADABLE"), "A missing input did not fail as unreadable.")
check(identical(failure$problems[[1L]]$datasetIds, "ds_absent"), "The failure did not name the dataset.")
check(length(requests()) == 2L, "A failed download was not retried once.")
wrong <- files[[1L]]
wrong$declaredSha256 <- strrep("b", 64L)
expect_code(
  run("validate", manifest_value = list(datasets = list(list(dataset = list(id = "ds_wrong", kind = "predictor", format = "geotiff"), files = list(wrong)))), capability_value = capabilities_for(list(wrong))),
  "PREDICTOR_FILE_UNREADABLE"
)
check(length(list.files(file.path(cache_root, analysis, "tmp"))) == 0L, "Failed downloads left temporary files.")
check(!file.exists(file.path(cache_root, analysis, "inputs", strrep("b", 64L))), "An unverified download was cached.")

# Without a valid analysis ID the cache stays inside the workspace.
private <- run("profile", "not-an-analysis")
check(dir.exists(file.path(private$workspace, "input-cache", "inputs")), "An unidentified run used the shared cache.")
check(same_bytes(private$paths$ds_layer01[[1L]], files[[1L]]), "An unidentified run did not download its inputs.")

cat("Input cache tests passed.\n")
