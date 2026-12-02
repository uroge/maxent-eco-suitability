source("tests/preparation-helpers.R")
on.exit(unlink(test_workspace, recursive = TRUE, force = TRUE), add = TRUE)

few_points <- list(background = list(pointCount = 20L))

# Predictors that hold their own longitude or latitude show where every cell ended up.
coordinate_raster <- function(extent, resolution, crs, axis) {
  raster <- terra::rast(xmin = extent[[1L]], xmax = extent[[2L]], ymin = extent[[3L]], ymax = extent[[4L]], resolution = resolution, crs = crs)
  centers <- terra::project(terra::xyFromCell(raster, seq_len(terra::ncell(raster))), from = crs, to = "EPSG:4326")
  terra::values(raster) <- centers[, axis]
  raster
}

laea <- coordinate_raster(c(4000000, 4600000, 2500000, 2900000), 5000, "EPSG:3035", 1L)
laea_latitude <- coordinate_raster(c(4000000, 4600000, 2500000, 2900000), 5000, "EPSG:3035", 2L)
degrees <- coordinate_raster(c(5, 18, 43, 51), 0.1, "EPSG:4326", 1L)
paths <- list(
  write_test_raster("laea.tif", laea),
  write_test_raster("laea-latitude.tif", laea_latitude),
  write_test_raster("degrees.tif", degrees)
)
set.seed(2L)
locations <- cbind(stats::runif(30L, 7.5, 12.8), stats::runif(30L, 46, 48.3))
csv <- write_test_csv(locations)

# Two of three predictors use EPSG:3035, so it becomes the grid.
majority <- run_validation(test_request(csv, paths, overrides = few_points))
assert_true(same_crs(terra::crs(majority$stack), "EPSG:3035"), "The most common CRS was not used.")
assert_equal(
  majority$coordinates,
  terra::project(locations, from = "EPSG:4326", to = "EPSG:3035"),
  "Occurrences were not transformed.", 1e-6
)
extracted <- extract_raster_values(majority$stack, majority$coordinates)
assert_true(max(abs(extracted[[1L]] - locations[, 1L])) < 0.08, "A predictor on its own grid moved.")
assert_true(max(abs(extracted[[3L]] - locations[, 1L])) < 0.15, "A reprojected predictor moved.")
assert_true(max(abs(extracted[[2L]] - locations[, 2L])) < 0.06, "Latitude moved.")
# The degree grid is coarser, so it sets the cell size and the others are averaged.
codes <- vapply(majority$preparation$actions, `[[`, character(1), "code")
assert_true("predictor-reprojected" %in% codes, "A reprojected predictor was not reported.")
assert_true("occurrences-reprojected" %in% codes, "Transformed occurrences were not reported.")
reprojected <- Filter(function(action) action$code == "predictor-reprojected", majority$preparation$actions)
assert_equal(length(reprojected), 1L, "A predictor in the chosen CRS was reprojected.")
assert_true(startsWith(reprojected[[1L]]$message, "degrees.tif was reprojected from EPSG:4326 to EPSG:3035 with "), "The message is wrong.")
bounds <- unlist(majority$preparation$studyArea$geographicBounds)
assert_true(bounds[[1L]] > 5 && bounds[[3L]] < 15 && bounds[[2L]] > 44 && bounds[[4L]] < 50, "Geographic bounds are wrong.")

# Upload order does not matter.
reordered <- run_validation(test_request(csv, rev(paths), overrides = few_points))
assert_equal(as.vector(terra::ext(reordered$stack)), as.vector(terra::ext(majority$stack)), "The grid depends on the order.")

# A tie goes to the CRS of the coarsest predictor.
tie <- run_validation(test_request(csv, paths[c(1L, 3L)], overrides = few_points))
assert_true(same_crs(terra::crs(tie$stack), "EPSG:4326"), "The tie was resolved wrongly.")
assert_true(is_aligned(tie$rasters[[2L]], degrees), "The coarsest predictor was resampled.")
tie_values <- extract_raster_values(tie$stack, tie$coordinates)
assert_true(max(abs(tie_values[[1L]] - locations[, 1L])) < 0.12, "A predictor reprojected to degrees moved.")

# A worldwide predictor works with a regional projection.
world <- coordinate_raster(c(-180, 180, -90, 90), 0.5, "EPSG:4326", 1L)
utm <- coordinate_raster(c(300000, 700000, 5050000, 5400000), 10000, "EPSG:32632", 1L)
utm_latitude <- coordinate_raster(c(300000, 700000, 5050000, 5400000), 10000, "EPSG:32632", 2L)
regional_points <- cbind(stats::runif(30L, 7, 11), stats::runif(30L, 46, 48.3))
regional <- run_validation(test_request(
  write_test_csv(regional_points),
  list(write_test_raster("utm.tif", utm), write_test_raster("utm2.tif", utm_latitude), write_test_raster("world.tif", world)),
  overrides = list(
    background = list(pointCount = 5L),
    inputValidation = list(coordinatePolicy = "reject-all", coveragePolicy = "exclude-uncovered", minimumCoveragePercent = 80L)
  )
))
assert_true(same_crs(terra::crs(regional$stack), "EPSG:32632"), "The regional projection was not used.")
world_values <- extract_raster_values(regional$stack, regional$coordinates)[[3L]]
placed <- terra::project(regional$coordinates, from = "EPSG:32632", to = "EPSG:4326")[, 1L]
assert_true(max(abs(world_values - placed)) < 0.6, "A worldwide predictor moved.")

# The whole model runs on a reprojected stack and publishes geographic bounds.
output <- tempfile("model-", tmpdir = test_workspace)
dir.create(output)
model <- execute_model(majority, output, function(value) NULL, "2026-12-01T00:00:00.000Z")
published <- unlist(model$mapAssets[[3L]]$raster$geographicBounds)
assert_true(published[[1L]] > 5 && published[[3L]] < 15, "The published raster has no usable bounds.")
written <- sf::st_coordinates(sf::st_read(file.path(model$outputDirectory, "occurrences.geojson"), quiet = TRUE))
assert_equal(written[order(written[, 1L]), 1:2], locations[order(locations[, 1L]), ], "Published occurrences moved.", 1e-6)

# Locations that the projection cannot place are excluded, and none at all is an error.
gnomonic <- "+proj=gnom +lat_0=47 +lon_0=12 +datum=WGS84 +units=m"
placed_far <- place_occurrences(rbind(c(12, 47), c(-168, -47)), "EPSG:4326", gnomonic)
assert_true(is.finite(placed_far[1L, 1L]) && !is.finite(placed_far[2L, 1L]), "An impossible location was placed.")

cat("Reprojection tests passed.\n")
