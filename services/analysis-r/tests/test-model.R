source("r/validate.R")
source("r/raster-assets.R")
source("r/prepare.R")
source("r/model.R")

assert_equal <- function(actual, expected, message) {
  if (!isTRUE(all.equal(actual, expected, tolerance = 1e-10))) {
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
  if (!identical(observed, code)) {
    stop(sprintf("Expected %s but observed %s.", code, observed), call. = FALSE)
  }
}

assert_equal(auc(c(0.8, 0.9), c(0.1, 0.2)), 1, "AUC calculation is incorrect.")
threshold <- evaluate_pooled_scores(c(0.8, 0.9), c(0.1, 0.2))$threshold
assert_equal(threshold$sensitivity, 1, "Threshold sensitivity is incorrect.")
assert_equal(threshold$specificity, 1, "Threshold specificity is incorrect.")

tied <- evaluate_pooled_scores(c(0.8, 0.4), c(0.6, 0.2))
assert_equal(tied$threshold$threshold, 0.4, "Threshold must select the lowest cutoff on a tie.")

pooled <- evaluate_pooled_scores(
  c(0.8, 0.8, 0.35),
  c(0.9, 0.85, 0.7, 0.6, 0.5, 0.35, 0.3, 0.2, 0.1)
)
assert_equal(
  vapply(pooled$roc[-1L], function(point) point$threshold, numeric(1)),
  c(0.85, 0.8, 0.5, 0.35, 0.1),
  "The ROC curve must retain the ends of straight segments and changes in sensitivity."
)
assert_equal(
  vapply(pooled$roc, function(point) point$falsePositiveRate, numeric(1)),
  c(0, 2, 2, 5, 6, 9) / 9,
  "ROC false-positive rates must include scores tied at each cutoff."
)
assert_equal(
  vapply(pooled$roc, function(point) point$truePositiveRate, numeric(1)),
  c(0, 0, 2, 2, 3, 3) / 3,
  "ROC true-positive rates must include scores tied at each cutoff."
)

train_test_a <- partition_indices(
  20L,
  list(method = "train-test-split", testFraction = 0.2),
  42L
)
train_test_b <- partition_indices(
  20L,
  list(method = "train-test-split", testFraction = 0.2),
  42L
)
assert_equal(train_test_a, train_test_b, "Train/test partitioning is not deterministic.")
folds <- partition_indices(20L, list(method = "k-fold", folds = 5L), 42L)
if (length(folds) != 5L || any(vapply(folds, function(fold) length(fold$test), integer(1)) != 4L)) {
  stop("K-fold assignment is invalid.", call. = FALSE)
}

continuous <- terra::rast(nrows = 40L, ncols = 40L, xmin = 0, xmax = 40, ymin = 0, ymax = 40)
terra::values(continuous) <- seq_len(terra::ncell(continuous)) / terra::ncell(continuous)
terra::crs(continuous) <- "EPSG:4326"
categorical <- continuous
terra::values(categorical) <- rep(1:4, length.out = terra::ncell(categorical))
names(continuous) <- "temperature"
names(categorical) <- "land_cover"
stack <- c(continuous, categorical)
predictors <- list(
  list(variableName = "temperature", type = "continuous"),
  list(variableName = "land_cover", type = "categorical")
)
sample_a <- scan_study_area(stack, predictors, 200L, 42L)
sample_b <- scan_study_area(stack, predictors, 200L, 42L)
assert_equal(sample_a$cells, sample_b$cells, "Background sampling is not deterministic.")
assert_equal(sample_a$ranges[[1L]], c(1 / 1600, 1), "Continuous study-area range is wrong.")
assert_equal(sample_a$categories[[2L]], 1:4, "Categorical study-area levels are wrong.")
expect_code(scan_study_area(stack, predictors, 2000L, 42L), "BACKGROUND_CAPACITY_INSUFFICIENT")

categorical_invalid <- categorical
terra::values(categorical_invalid)[[1L]] <- 1.5
expect_code(
  scan_study_area(c(continuous, categorical_invalid), predictors, 100L, 42L),
  "PREDICTOR_CATEGORICAL_INVALID"
)

configuration <- list(
  speciesName = "Lynx lynx",
  predictors = list(
    list(datasetId = "ds_0123456789abcdef0123456789abcdef", variableName = "temperature", type = "continuous")
  ),
  background = list(pointCount = 200L),
  model = list(featureClasses = c("linear", "quadratic"), regularizationMultiplier = 1),
  validation = list(method = "k-fold", folds = 5L),
  seed = 42L,
  visualization = list(terrain = NULL)
)
continuous_with_nodata <- continuous
terra::values(continuous_with_nodata)[seq_len(40L)] <- NA_real_
presence_cells <- seq(50L, 1550L, length.out = 20L)
coordinates <- terra::xyFromCell(continuous, as.integer(presence_cells))
validated <- list(
  summary = list(
    acceptedOccurrences = 20L,
    deduplicatedOccurrences = 0L,
    selectedPredictors = 1L,
    validatedAt = "2026-09-02T12:00:00.000Z"
  ),
  coordinates = coordinates,
  occurrenceCrs = "EPSG:4326",
  rasters = list(continuous_with_nodata),
  configuration = configuration,
  configurationFingerprint = paste0("jcs-sha256-v1:", paste(rep("a", 64L), collapse = "")),
  inputFingerprint = paste0("jcs-sha256-v1:", paste(rep("b", 64L), collapse = ""))
)
events <- list()
emit <- function(value) events[[length(events) + 1L]] <<- value
workspace_a <- tempfile("model-a-")
workspace_b <- tempfile("model-b-")
dir.create(workspace_a)
dir.create(workspace_b)
on.exit(unlink(c(workspace_a, workspace_b), recursive = TRUE, force = TRUE), add = TRUE)
fixed_completed_at <- "2026-09-02T12:30:00.000Z"
result_a <- execute_model(validated, workspace_a, emit, fixed_completed_at)
result_b <- execute_model(validated, workspace_b, function(value) NULL, fixed_completed_at)

expected_files <- c(
  "execution-summary.json",
  "metrics.json",
  "variable-importance.json",
  "response-curves.json",
  "suitability.tif",
  "suitability-threshold.tif",
  "occurrences.geojson",
  "background.geojson",
  "run.log.txt"
)
if (!all(file.exists(file.path(result_a$outputDirectory, expected_files)))) {
  stop("The model did not generate the complete artifact set.", call. = FALSE)
}
occurrence_output <- sf::st_read(
  file.path(result_a$outputDirectory, "occurrences.geojson"),
  quiet = TRUE
)
background_output <- sf::st_read(
  file.path(result_a$outputDirectory, "background.geojson"),
  quiet = TRUE
)
if (sf::st_crs(occurrence_output)$epsg != 4326L || sf::st_crs(background_output)$epsg != 4326L) {
  stop("Published map vectors must use EPSG:4326.", call. = FALSE)
}
if (length(result_a$mapAssets) != 1L || !isTRUE(result_a$mapAssets[[1L]]$raster$cog)) {
  stop("The model did not publish a verified predictor COG.", call. = FALSE)
}
verify_cog(file.path(result_a$outputDirectory, "suitability.tif"), 0, 1)
verify_cog(file.path(result_a$outputDirectory, "suitability-threshold.tif"), 0, 1)
suitability_output <- terra::rast(file.path(result_a$outputDirectory, "suitability.tif"))
if (sum(!is.finite(terra::values(suitability_output))) != 40L) {
  stop("Suitability projection did not preserve predictor nodata cells.", call. = FALSE)
}
for (filename in expected_files) {
  hash_a <- digest::digest(
    file = file.path(result_a$outputDirectory, filename),
    algo = "sha256",
    serialize = FALSE
  )
  hash_b <- digest::digest(
    file = file.path(result_b$outputDirectory, filename),
    algo = "sha256",
    serialize = FALSE
  )
  assert_equal(hash_a, hash_b, sprintf("Artifact %s is not deterministic.", filename))
}

metrics <- jsonlite::read_json(
  file.path(result_a$outputDirectory, "metrics.json"),
  simplifyVector = TRUE
)
if (!is.finite(metrics$auc$mean) || metrics$auc$mean < 0 || metrics$auc$mean > 1) {
  stop("Model AUC is invalid.", call. = FALSE)
}
if (
  metrics$auc$standardDeviation < 0 ||
    metrics$folds != 5L ||
    nrow(metrics$evaluationRuns) != 5L ||
    nrow(metrics$pooledRoc) < 2L
) {
  stop("K-fold aggregate metrics are invalid.", call. = FALSE)
}
summary <- jsonlite::read_json(
  file.path(result_a$outputDirectory, "execution-summary.json"),
  simplifyVector = TRUE
)
if (
  !identical(summary$placeholder, FALSE) ||
    !identical(summary$scientificModelExecuted, TRUE) ||
    !identical(summary$configurationFingerprint, validated$configurationFingerprint) ||
    !identical(summary$inputFingerprint, validated$inputFingerprint)
) {
  stop("Execution summary provenance is incomplete.", call. = FALSE)
}

# When the modified Newton solver fails, glmnet's standard Newton solver fits the model and the
# fallback is reported. Models that fit keep the modified solver.
set.seed(1L)
fallback_presence <- data.frame(a = stats::rnorm(30L, 1), b = stats::rnorm(30L, 1))
fallback_background <- data.frame(a = stats::rnorm(500L), b = stats::rnorm(500L))
fallback_area <- list(categorical = c(FALSE, FALSE), categories = list(numeric(), numeric()))
fallback_configuration <- list(model = list(featureClasses = list("linear"), regularizationMultiplier = 1))
regular <- fit_model(fallback_presence, fallback_background, fallback_configuration, fallback_area)
if (!is.null(attr(regular, "solver")) || length(solver_fallback_action(list(regular))) != 0L) {
  stop("A model that fits with the modified Newton solver was refitted.", call. = FALSE)
}
maxnet_namespace <- asNamespace("maxnet")
original_maxnet <- maxnet_namespace$maxnet
unlockBinding("maxnet", maxnet_namespace)
assign("maxnet", function(..., type.logistic) {
  if (identical(type.logistic, "modified.Newton")) {
    stop("The solver did not converge.")
  }
  original_maxnet(..., type.logistic = type.logistic)
}, envir = maxnet_namespace)
fallback <- fit_model(fallback_presence, fallback_background, fallback_configuration, fallback_area)
assign("maxnet", original_maxnet, envir = maxnet_namespace)
lockBinding("maxnet", maxnet_namespace)
action <- solver_fallback_action(list(regular, fallback))
if (!identical(attr(fallback, "solver"), "Newton") || length(action) != 1L || !identical(action[[1L]]$code, "model-solver-fallback") || !grepl("^1 of 2 models", action[[1L]]$message)) {
  stop("The solver fallback was not used or not reported.", call. = FALSE)
}

cat("Scientific model tests passed.\n")
