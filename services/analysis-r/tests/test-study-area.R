source("tests/preparation-helpers.R")
on.exit(unlink(test_workspace, recursive = TRUE, force = TRUE), add = TRUE)

strategy <- function(name, ...) list(studyArea = c(list(strategy = name), list(...)))

expect_blocked <- function(preflight, pattern, message) {
  assert_equal(preflight$status, "blocked", message)
  assert_true(grepl(pattern, preflight$blockers[[1L]]), sprintf("%s: %s", message, preflight$blockers[[1L]]))
}

set.seed(3L)
global <- test_raster(
  outer(sin(1:300 / 20), cos(1:720 / 25), "+") * 100,
  c(-180, 180, -60, 90)
)
global <- round(global)
terra::values(global)[sample.int(terra::ncell(global), 4000L)] <- NA
global_path <- write_test_raster("global.tif", global, "INT2S")
second_path <- write_test_raster("second.tif", global + 5, "FLT4S")

alpine <- cbind(stats::runif(60L, 7, 14), stats::runif(60L, 45.5, 47.4))
alpine <- alpine[is.finite(terra::extract(global, alpine)[[1L]]), ]
csv <- write_test_csv(alpine)

# Cropping keeps exact cells, data types, and NoData.
request <- test_request(csv, list(global_path, second_path), overrides = strategy("automatic"))
validated <- run_validation(request)
preparation <- validated$preparation
bounds <- unlist(preparation$studyArea$geographicBounds)
assert_equal(preparation$studyArea$strategy, "automatic", "The resolved strategy is wrong.")
assert_true(
  bounds[[1L]] > 2 && bounds[[2L]] > 42 && bounds[[3L]] < 19 && bounds[[4L]] < 51,
  "The study area was not cropped around the occurrences."
)
source_crop <- terra::crop(global, terra::ext(validated$rasters[[1L]]))
assert_equal(terra::values(validated$rasters[[1L]]), terra::values(source_crop), "Cropped values differ from the source.", 0)
assert_equal(terra::datatype(validated$rasters[[1L]]), "INT2S", "Cropping changed the data type.")
assert_equal(terra::datatype(validated$rasters[[2L]]), "FLT4S", "Cropping changed the data type.")
assert_true(all(terra::origin(validated$stack) - terra::origin(global) < 1e-6), "Cropping moved the grid.")
assert_equal(action_codes(list(preparation = preparation))[[1L]], "study-area-cropped", "The crop was not reported.")
assert_true(!preparation$actions[[1L]]$changesValues, "A crop must not be reported as changing values.")

# The stack is valid only where every predictor is valid and the study area reaches.
stack_values <- terra::values(validated$stack)
assert_equal(is.na(stack_values[, 1L]), is.na(stack_values[, 2L]), "A cell is valid in only some predictors.")
assert_equal(sum(!is.na(stack_values[, 1L])), preparation$studyArea$validCells, "The valid cell count is wrong.")
assert_true(sum(!is.na(stack_values[, 1L])) < sum(!is.na(terra::values(source_crop))), "Cells outside the buffer were kept.")
kept <- !is.na(stack_values[, 1L])
assert_equal(stack_values[kept, 1L], terra::values(source_crop)[kept], "Stack values differ from the source.", 0)
corner <- terra::extract(validated$stack, cbind(bounds[[1L]] + 0.1, bounds[[2L]] + 0.1))[[1L]]
assert_true(is.na(corner), "A corner outside the rounded buffer was kept.")

# Preflight and execution prepare the same data.
again <- run_validation(request)
assert_equal(terra::values(again$stack), stack_values, "Preparation is not deterministic.", 0)

# The model runs on the prepared stack.
output <- tempfile("model-", tmpdir = test_workspace)
dir.create(output)
model <- execute_model(validated, output, function(value) NULL, "2026-12-01T00:00:00.000Z")
suitability <- terra::rast(file.path(model$outputDirectory, "suitability.tif"))
assert_equal(as.vector(terra::ext(suitability)), as.vector(terra::ext(validated$stack)), "Suitability covers the wrong area.")
assert_equal(is.na(terra::values(suitability))[, 1L], !kept, "Suitability was predicted outside the study area.")
summary <- jsonlite::read_json(file.path(model$outputDirectory, "execution-summary.json"))
assert_equal(summary$preparation$studyArea$strategy, "automatic", "The run did not record its study area.")

# Buffer limits: a quarter of the span, between 100 and 500 km.
assert_equal(automatic_buffer_km(0), 100, "The minimum buffer is wrong.")
assert_equal(automatic_buffer_km(800), 200, "The proportional buffer is wrong.")
assert_equal(automatic_buffer_km(9000), 500, "The maximum buffer is wrong.")

# Inputs that already fit the occurrences keep the whole shared area.
regional <- terra::crop(global, terra::ext(5, 16, 44, 49))
regional_path <- write_test_raster("regional.tif", regional, "INT2S")
whole <- run_preflight(test_request(csv, list(regional_path), overrides = strategy("automatic")))
assert_equal(whole$status, "passed", "Regional inputs did not pass.")
assert_true(is.null(whole$preparation$studyArea$bufferKm), "A regional input was cropped.")
assert_equal(whole$preparation$studyArea$validCells, sum(is.finite(terra::values(regional))), "A regional input lost cells.")

# The share is measured by area and not by cell count.
polar <- test_raster(matrix(1, 60L, 60L), c(0, 60, 30, 90))
tall <- terra::vect("POLYGON ((0 70, 60 70, 60 90, 0 90, 0 70))", crs = "EPSG:4326")
share <- polygon_share(tall, polar)
assert_true(share > 0.1 && share < 0.16, sprintf("High latitudes are overweighted: %s", share))

# An explicit buffer always applies.
explicit <- run_validation(test_request(csv, list(global_path), overrides = strategy("occurrence-buffer", bufferKm = 300)))
assert_equal(explicit$preparation$studyArea$bufferKm, 300, "The requested buffer was not used.")
assert_true(
  explicit$preparation$studyArea$validCells > preparation$studyArea$validCells,
  "A larger buffer did not grow the study area."
)
inside <- run_validation(test_request(csv, list(regional_path), overrides = strategy("occurrence-buffer", bufferKm = 20)))
assert_true(
  inside$preparation$studyArea$validCells < sum(is.finite(terra::values(regional))),
  "An explicit buffer did not apply to a regional input."
)

# Locations on both sides of the antimeridian keep both sides.
pacific <- cbind(c(stats::runif(20L, 176, 180), stats::runif(20L, -180, -176)), stats::runif(40L, -20, -10))
pacific <- pacific[is.finite(terra::extract(global, pacific)[[1L]]), ]
crossing <- run_validation(test_request(write_test_csv(pacific), list(global_path), overrides = strategy("automatic")))
crossing_values <- terra::as.matrix(crossing$stack[[1L]], wide = TRUE)
filled <- which(colSums(is.finite(crossing_values)) > 0)
columns <- terra::xFromCol(crossing$stack, filled)
assert_true(any(columns > 175) && any(columns < -175), "One side of the antimeridian was dropped.")
assert_true(!any(abs(columns) < 150), "Cells far from the antimeridian were kept.")
assert_true(crossing$preparation$studyArea$bufferKm < 500, "The antimeridian inflated the span.")

# Worldwide locations fall back to the shared area.
worldwide <- cbind(stats::runif(80L, -170, 170), stats::runif(80L, -50, 80))
worldwide <- worldwide[is.finite(terra::extract(global, worldwide)[[1L]]), ]
everywhere <- run_preflight(test_request(write_test_csv(worldwide), list(global_path), overrides = strategy("automatic")))
assert_equal(everywhere$status, "passed", "Worldwide locations did not pass.")
assert_true(is.null(everywhere$preparation$studyArea$bufferKm), "Worldwide locations were cropped.")

# A projected grid is cropped in its own CRS.
projected <- terra::project(terra::crop(global, terra::ext(-10, 35, 35, 60)), "EPSG:3035", res = 20000)
projected_path <- write_test_raster("projected.tif", projected, "FLT4S")
local_points <- sf::st_coordinates(sf::st_transform(
  sf::st_as_sf(data.frame(x = alpine[, 1L], y = alpine[, 2L]), coords = c("x", "y"), crs = 4326),
  3035
))
template <- terra::rast(projected_path)
area <- resolve_study_area(list(studyArea = list(strategy = "occurrence-buffer", bufferKm = 150)), local_points, "EPSG:3035", template)
window <- study_area_window(template, area$polygon)
assert_true(window$columns * 20 < 1100 && window$columns * 20 > 700, "The projected crop has the wrong width.")

# An area without any data is explained.
empty <- global
empty[terra::ext(0, 22, 38, 56)] <- NA
empty_path <- write_test_raster("empty.tif", empty, "INT2S")
expect_blocked(
  run_preflight(test_request(csv, list(empty_path), overrides = strategy("automatic"))),
  "^empty.tif: The file has no data in the area used",
  "An empty study area was accepted."
)

# Outside the predictors altogether.
small <- write_test_raster("elsewhere.tif", terra::crop(global, terra::ext(100, 120, 0, 20)), "INT2S")
expect_blocked(
  run_preflight(test_request(csv, list(small), overrides = strategy("occurrence-buffer", bufferKm = 100))),
  "study area contains no cells",
  "Locations outside the predictors were accepted."
)

cat("Study area tests passed.\n")
