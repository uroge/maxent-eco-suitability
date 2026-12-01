# Measures the scientific runtime with the same child process, protocol, and limits that jobs use.
#
#   Rscript scripts/benchmark.R [scenario] [layers] [repeats]
#   Rscript scripts/benchmark.R /directory/with/tifs/and/one/csv
#
# Prints one JSON line for each mode. Downloads and uploads use a loopback HTTP server, so their
# times show the runtime's own cost and not network speed.

source("r/validate.R")
source("scripts/benchmark-fixtures.R")

arguments <- commandArgs(trailingOnly = TRUE)
scenario <- if (length(arguments) >= 1L) arguments[[1L]] else "regional"
layers <- if (length(arguments) >= 2L) as.integer(arguments[[2L]]) else 6L
repeats <- if (length(arguments) >= 3L) as.integer(arguments[[3L]]) else 1L
port <- 18080L

root <- tempfile("benchmark-", tmpdir = Sys.getenv("BENCHMARK_ROOT", tempdir()))
inputs <- file.path(root, "inputs")
dir.create(inputs, recursive = TRUE)

if (dir.exists(scenario)) {
  files <- list.files(scenario, pattern = "\\.tiff?$", full.names = TRUE, ignore.case = TRUE)
  csv <- list.files(scenario, pattern = "\\.csv$", full.names = TRUE, ignore.case = TRUE)
  if (length(files) == 0L || length(csv) != 1L) stop("Expected GeoTIFFs and exactly one CSV file.")
  if (length(arguments) >= 2L) files <- utils::head(files, layers)
  file.copy(c(files, csv), inputs)
  files <- file.path(inputs, basename(files))
  csv <- file.path(inputs, basename(csv))
  fixture <- list(files = files, categorical = integer())
} else {
  if (is.null(benchmark_scenarios[[scenario]])) {
    stop(sprintf("Unknown scenario. Use one of: %s.", paste(names(benchmark_scenarios), collapse = ", ")))
  }
  fixture <- benchmark_scenarios[[scenario]](inputs, layers)
  csv <- write_occurrences(file.path(inputs, "occurrences.csv"), fixture$files, fixture$extent)
}

dataset_id <- function(index) sprintf("ds_%032d", index)

input_file <- function(path) {
  list(
    storageKey = basename(path),
    originalName = basename(path),
    size = as.numeric(file.info(path)$size),
    declaredSha256 = digest::digest(file = path, algo = "sha256", serialize = FALSE),
    component = NULL
  )
}

datasets <- c(
  list(list(
    dataset = list(id = dataset_id(0L), kind = "occurrence", format = "csv"),
    files = list(input_file(csv))
  )),
  lapply(seq_along(fixture$files), function(index) list(
    dataset = list(id = dataset_id(index), kind = "predictor", format = "geotiff"),
    files = list(input_file(fixture$files[[index]]))
  ))
)

columns <- names(readr::read_csv(csv, n_max = 1L, show_col_types = FALSE))
column <- function(pattern) columns[grepl(pattern, columns, ignore.case = TRUE)][[1L]]

configuration <- list(
  schemaVersion = 1L,
  speciesName = "Benchmark species",
  occurrence = list(format = "csv", longitudeColumn = column("^lon"), latitudeColumn = column("^lat")),
  predictors = lapply(seq_along(fixture$files), function(index) list(
    datasetId = dataset_id(index),
    variableName = sprintf("layer%02d", index),
    type = if (index %in% fixture$categorical) "categorical" else "continuous"
  )),
  studyArea = list(strategy = Sys.getenv("BENCHMARK_STUDY_AREA", "predictor-intersection")),
  inputValidation = list(
    coordinatePolicy = "reject-all",
    coveragePolicy = "require-all",
    minimumCoveragePercent = 100L
  ),
  background = list(strategy = "random", pointCount = 10000L),
  model = list(
    featureClasses = as.list(strsplit(
      Sys.getenv("BENCHMARK_FEATURES", "linear,quadratic,product,hinge"),
      ",",
      fixed = TRUE
    )[[1L]]),
    regularizationMultiplier = 1
  ),
  validation = list(method = "train-test-split", testFraction = 0.2),
  visualization = list(terrain = NULL),
  seed = 42L
)

analysis_id <- sprintf("an_%032d", 1L)
fingerprint <- function(character) paste0("jcs-sha256-v1:", paste(rep(character, 64L), collapse = ""))
request <- list(
  analysisId = analysis_id,
  jobId = analysis_id,
  attempt = 1L,
  inputRevision = 1L,
  configurationRevision = 1L,
  inputFingerprint = fingerprint("a"),
  configurationFingerprint = fingerprint("b"),
  policyVersion = "benchmark",
  createdAt = "2026-01-01T00:00:00.000Z",
  configuration = configuration,
  inputManifest = list(datasets = datasets)
)

transferred <- new.env(parent = emptyenv())
transferred$downloaded <- 0
transferred$uploaded <- 0
server <- httpuv::startServer("127.0.0.1", port, list(call = function(request) {
  path <- file.path(inputs, basename(request$PATH_INFO))
  if (identical(request$REQUEST_METHOD, "PUT")) {
    transferred$uploaded <- transferred$uploaded + length(request$rook.input$read())
    return(list(status = 200L, headers = list(), body = ""))
  }
  transferred$downloaded <- transferred$downloaded + file.info(path)$size
  list(status = 200L, headers = list("Content-Type" = "application/octet-stream"), body = c(file = path))
}))
url <- function(name) sprintf("http://127.0.0.1:%d/%s", port, name)

capabilities <- list(capabilities = lapply(
  unlist(lapply(datasets, function(dataset) dataset$files), recursive = FALSE),
  function(file) list(storageKey = file$storageKey, url = url(file$storageKey))
))

process_tree_memory <- function(pid) {
  # Processes can exit between these reads.
  children <- tryCatch(
    suppressWarnings(scan(sprintf("/proc/%d/task/%d/children", pid, pid), quiet = TRUE)),
    error = function(error) numeric()
  )
  status <- tryCatch(
    suppressWarnings(readLines(sprintf("/proc/%d/status", pid))),
    error = function(error) character()
  )
  resident <- sub("[^0-9]*([0-9]+).*", "\\1", grep("^VmRSS", status, value = TRUE))
  own <- if (length(resident) == 1L) as.numeric(resident) * 1024 else 0
  own + sum(vapply(children, function(child) process_tree_memory(as.integer(child)), numeric(1)))
}

run_mode <- function(mode) {
  workspace <- file.path(root, sprintf("%s.%s.1", analysis_id, mode))
  unlink(workspace, recursive = TRUE, force = TRUE)
  dir.create(workspace, recursive = TRUE)
  request$mode <- mode
  request_path <- file.path(workspace, "request.json")
  capability_path <- file.path(workspace, "capabilities.json")
  jsonlite::write_json(request, request_path, auto_unbox = TRUE, null = "null", digits = NA)
  jsonlite::write_json(capabilities, capability_path, auto_unbox = TRUE, null = "null")
  transferred$downloaded <- 0
  transferred$uploaded <- 0
  started <- Sys.time()
  elapsed <- function() round(as.numeric(difftime(Sys.time(), started, units = "secs")), 2)
  child <- processx::process$new(
    file.path(R.home("bin"), "Rscript"),
    c("scripts/validate-run.R", request_path, capability_path, workspace),
    stdout = "|",
    stderr = file.path(workspace, "stderr.log"),
    env = c("current", R_MAX_VSIZE = Sys.getenv("R_RUNTIME_CHILD_MEMORY_BYTES", "2147483648"))
  )
  stages <- list()
  peak <- 0
  outcome <- NULL
  while (child$is_alive() || child$is_incomplete_output()) {
    later::run_now(0.02)
    peak <- max(peak, process_tree_memory(child$get_pid()))
    for (line in child$read_output_lines()) {
      value <- jsonlite::fromJSON(line, simplifyVector = FALSE)
      if (identical(value$kind, "event")) {
        stages[[length(stages) + 1L]] <- list(stage = value$stage, at = elapsed())
      } else if (identical(value$kind, "artifacts-ready")) {
        names <- vapply(artifact_filenames(), identity, character(1))
        entries <- c(
          lapply(seq_along(value$artifacts), function(index) c(value$artifacts[[index]], list(
            filename = names[[index]],
            contentType = "application/octet-stream",
            contentDisposition = "attachment",
            url = url(names[[index]])
          ))),
          lapply(value$mapAssets, function(asset) list(
            kind = "map-asset",
            datasetId = asset$datasetId,
            size = asset$size,
            sha256 = asset$sha256,
            filename = asset$filename,
            contentType = "image/tiff",
            contentDisposition = "attachment",
            url = url(asset$filename)
          ))
        )
        temporary <- file.path(workspace, "output-capabilities.tmp")
        jsonlite::write_json(list(capabilities = entries), temporary, auto_unbox = TRUE, digits = NA)
        file.rename(temporary, file.path(workspace, "output-capabilities.json"))
      } else {
        outcome <- value
      }
    }
  }
  total <- elapsed()
  durations <- list()
  for (index in seq_along(stages)) {
    end <- if (index < length(stages)) stages[[index + 1L]]$at else total
    name <- stages[[index]]$stage
    durations[[name]] <- round((if (is.null(durations[[name]])) 0 else durations[[name]]) + end - stages[[index]]$at, 2)
  }
  result <- list(
    scenario = basename(scenario),
    layers = length(fixture$files),
    mode = mode,
    outcome = if (is.null(outcome)) "crashed" else if (identical(outcome$kind, "failed")) outcome$code else if (!is.null(outcome$result$status)) outcome$result$status else outcome$kind,
    blockers = if (is.null(outcome$result$blockers)) list() else outcome$result$blockers,
    seconds = total,
    stages = durations,
    peakMegabytes = round(peak / 1024^2),
    downloadedMegabytes = round(transferred$downloaded / 1e6, 1),
    uploadedMegabytes = round(transferred$uploaded / 1e6, 1),
    workspaceMegabytes = round(sum(file.info(list.files(workspace, recursive = TRUE, full.names = TRUE))$size) / 1e6, 1)
  )
  cat(jsonlite::toJSON(result, auto_unbox = TRUE), "\n", sep = "")
  if (identical(result$outcome, "crashed")) message(paste(readLines(file.path(workspace, "stderr.log")), collapse = "\n"))
  unlink(workspace, recursive = TRUE, force = TRUE)
}

artifact_filenames <- local({
  source("r/artifacts.R", local = TRUE)
  function() vapply(artifact_definitions(), `[[`, character(1), "filename")
})

for (iteration in seq_len(repeats)) {
  for (mode in c("profile", "validate", "execute")) run_mode(mode)
}

httpuv::stopServer(server)
unlink(root, recursive = TRUE, force = TRUE)
