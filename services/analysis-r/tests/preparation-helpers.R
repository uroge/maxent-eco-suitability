# Runs the real validation entry point on local files instead of downloaded ones.

source("r/validate.R")
source("r/cache.R")
source("r/profile.R")
source("r/raster-assets.R")
source("r/crs.R")
source("r/grid.R")
source("r/study-area.R")
source("r/prepare.R")
source("r/advice.R")
source("r/model.R")

assert_true <- function(value, message) {
  if (!isTRUE(value)) stop(message, call. = FALSE)
}

assert_equal <- function(actual, expected, message, tolerance = 1e-9) {
  comparison <- all.equal(actual, expected, tolerance = tolerance, check.attributes = FALSE)
  if (!isTRUE(comparison)) {
    stop(sprintf("%s (%s)", message, paste(comparison, collapse = "; ")), call. = FALSE)
  }
}

test_workspace <- tempfile("preparation-")
dir.create(test_workspace)

dataset_id <- function(index) sprintf("ds_%032d", index)

prepare_input_files <- function(manifest, capabilities, workspace, emit, capability_path = NULL, analysis_id = NULL) {
  stats::setNames(
    lapply(manifest$datasets, function(dataset) lapply(dataset$files, function(file) file$path)),
    vapply(manifest$datasets, function(dataset) dataset$dataset$id, character(1))
  )
}

test_raster <- function(values, extent, crs = "EPSG:4326", nrows = NULL, ncols = NULL) {
  raster <- terra::rast(
    nrows = if (is.null(nrows)) nrow(values) else nrows,
    ncols = if (is.null(ncols)) ncol(values) else ncols,
    xmin = extent[[1L]],
    xmax = extent[[2L]],
    ymin = extent[[3L]],
    ymax = extent[[4L]],
    crs = "EPSG:4326"
  )
  terra::crs(raster) <- crs
  terra::values(raster) <- if (is.matrix(values)) as.vector(t(values)) else values
  raster
}

write_test_raster <- function(name, raster, datatype = "FLT4S") {
  path <- file.path(test_workspace, name)
  terra::writeRaster(raster, path, overwrite = TRUE, datatype = datatype, NAflag = -9999)
  path
}

write_test_csv <- function(coordinates) {
  directory <- tempfile("csv-", tmpdir = test_workspace)
  dir.create(directory)
  path <- file.path(directory, "occurrences.csv")
  utils::write.csv(
    data.frame(longitude = coordinates[, 1L], latitude = coordinates[, 2L]),
    path,
    row.names = FALSE
  )
  path
}

test_request <- function(csv, rasters, types = rep("continuous", length(rasters)), overrides = list()) {
  configuration <- list(
    speciesName = "Test species",
    occurrence = list(format = "csv", longitudeColumn = "longitude", latitudeColumn = "latitude"),
    predictors = lapply(seq_along(rasters), function(index) list(
      datasetId = dataset_id(index),
      variableName = sprintf("v%d", index),
      type = types[[index]]
    )),
    studyArea = list(strategy = "predictor-intersection"),
    background = list(pointCount = 50L),
    model = list(featureClasses = list("linear"), regularizationMultiplier = 1),
    validation = list(method = "train-test-split", testFraction = 0.2),
    visualization = list(terrain = NULL),
    seed = 42L
  )
  for (name in names(overrides)) configuration[[name]] <- overrides[[name]]
  entry <- function(id, kind, format, path) list(
    dataset = list(id = id, kind = kind, format = format),
    files = list(list(originalName = basename(path), size = file.info(path)$size, path = path))
  )
  list(
    analysisId = "an_0123456789abcdef0123456789abcdef",
    inputRevision = 1L,
    configurationRevision = 1L,
    inputFingerprint = "a",
    configurationFingerprint = "b",
    policyVersion = "test",
    createdAt = "2026-12-01T00:00:00.000Z",
    configuration = configuration,
    inputManifest = list(datasets = c(
      list(entry(dataset_id(0L), "occurrence", "csv", csv)),
      lapply(seq_along(rasters), function(index) {
        entry(dataset_id(index), "predictor", "geotiff", rasters[[index]])
      })
    ))
  )
}

run_validation <- function(request) {
  workspace <- tempfile("workspace-", tmpdir = test_workspace)
  dir.create(workspace)
  validate_run(request, NULL, workspace, function(value) NULL)
}

run_preflight <- function(request) {
  tryCatch(
    preflight_result(request, validated = run_validation(request)),
    validation_error = function(error) preflight_result(request, failure = error)
  )
}

action_codes <- function(preflight) {
  vapply(preflight$preparation$actions, `[[`, character(1), "code")
}
