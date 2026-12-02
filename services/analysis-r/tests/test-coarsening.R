source("tests/preparation-helpers.R")
on.exit(unlink(test_workspace, recursive = TRUE, force = TRUE), add = TRUE)

# The smallest factor that fits both budgets.
assert_equal(coarsening_factor(2000, 2000, 1L), 1L, "A grid at the cell budget was coarsened.")
assert_equal(coarsening_factor(2001, 2000, 1L), 2L, "A grid over the cell budget was not coarsened.")
assert_equal(coarsening_factor(2000, 2000, 15L), 1L, "A grid at the value budget was coarsened.")
assert_equal(coarsening_factor(2000, 2000, 16L), 2L, "A grid over the value budget was not coarsened.")
assert_equal(coarsening_factor(43200, 21600, 1L), 16L, "A global 30-arc-second grid has the wrong factor.")
assert_true(is.null(coarsening_factor(2e6, 2e6, 1L)), "An impossible grid was accepted.")

maximum_grid_cells <- 30
maximum_grid_values <- 60

# A 7 by 10 grid with a factor of 2 leaves partial cells on its right and bottom edges.
values <- matrix(as.numeric(1:70), 7L, 10L, byrow = TRUE)
values[1L, 1:2] <- c(NA, 20)
values[3:4, 3:4] <- NA
continuous <- test_raster(values, c(0, 10, 40, 47))
classes <- matrix(rep(c(1, 1, 1, 2, 2), length.out = 70), 7L, 10L)
classes[5:6, 5:6] <- matrix(c(3, 3, 3, 1), 2L, 2L)
categorical <- test_raster(classes, c(0, 10, 40, 47))
paths <- list(
  write_test_raster("continuous.tif", continuous, "INT2S"),
  write_test_raster("categorical.tif", categorical, "INT1U")
)
points <- cbind(rep(c(0.5, 4.5, 6.5, 8.5, 9.5, 2.5), 2), c(41.5, 45.5, 43.5, 41.5, 46.5, 46.5, 46.5, 46.5, 46.5, 41.5, 43.5, 41.5))
request <- test_request(
  write_test_csv(points),
  paths,
  types = c("continuous", "categorical"),
  overrides = list(
    background = list(pointCount = 5L),
    inputValidation = list(coordinatePolicy = "reject-all", coveragePolicy = "exclude-uncovered", minimumCoveragePercent = 80L)
  )
)
validated <- run_validation(request)
prepared <- validated$preparation
assert_equal(prepared$coarseningFactor, 2L, "The factor was not reported.")
assert_equal(c(prepared$grid$width, prepared$grid$height), c(5, 4), "The coarsened grid has the wrong size.")
assert_equal(unlist(prepared$grid$resolution), c(2, 2), "The coarsened resolution is wrong.")
action <- prepared$actions[[1L]]
assert_equal(action$code, "predictors-coarsened", "Coarsening was not reported.")
assert_true(action$changesValues, "Coarsening must be marked as changing values.")

means <- terra::as.matrix(validated$rasters[[1L]], wide = TRUE)
assert_equal(means[1L, 1L], mean(c(20, 11, 12)), "A mean included NoData.", 1e-6)
assert_equal(means[1L, 2L], mean(c(3, 4, 13, 14)), "A mean is wrong.", 1e-6)
assert_true(is.na(means[2L, 2L]), "An empty block became valid.")
assert_equal(means[4L, 1L], mean(c(61, 62)), "A partial edge block is wrong.", 1e-6)
modes <- terra::as.matrix(validated$rasters[[2L]], wide = TRUE)
assert_true(all(modes %in% c(1, 2, 3)), "Classes were blended.")
assert_equal(modes[3L, 3L], 3, "The most common class was not used.")

# A grid within its budget keeps its exact values.
maximum_grid_cells <- 100
maximum_grid_values <- 200
unchanged <- run_validation(request)
assert_equal(unchanged$preparation$coarseningFactor, 1L, "A grid within budget was coarsened.")
assert_equal(terra::values(unchanged$rasters[[1L]])[, 1L], as.vector(t(values)), "Values within budget changed.", 0)

# Coarsening reads the source and not its overviews, which can use another method.
maximum_grid_cells <- 30
maximum_grid_values <- 60
overviews <- file.path(test_workspace, "overviews.tif")
file.copy(paths[[1L]], overviews)
system2("gdaladdo", c("-q", "-r", "nearest", overviews, "2"))
with_overviews <- run_validation(test_request(
  write_test_csv(points), list(overviews),
  overrides = list(background = list(pointCount = 5L), inputValidation = request$configuration$inputValidation)
))
assert_equal(
  terra::values(with_overviews$rasters[[1L]]), terra::values(validated$rasters[[1L]]),
  "Coarsening used an overview.", 1e-6
)

# A scale and offset in the file still apply after coarsening.
scaled <- file.path(test_workspace, "scaled.tif")
system2("gdal_translate", c("-q", "-a_scale", "0.1", "-a_offset", "5", paths[[1L]], scaled))
with_scale <- run_validation(test_request(
  write_test_csv(points), list(scaled),
  overrides = list(background = list(pointCount = 5L), inputValidation = request$configuration$inputValidation)
))
assert_equal(
  terra::values(with_scale$rasters[[1L]]), terra::values(validated$rasters[[1L]]) * 0.1 + 5,
  "Coarsening lost the scale or offset.", 1e-5
)

# Too few valid cells for the requested background points.
maximum_grid_cells <- 4e6
maximum_grid_values <- 60e6
large <- test_raster(matrix(stats::rnorm(1600), 40L, 40L), c(0, 10, 40, 50))
many <- cbind(stats::runif(20L, 0.1, 9.9), stats::runif(20L, 40.1, 49.9))
reduced <- run_validation(test_request(
  write_test_csv(many), list(write_test_raster("large.tif", large)),
  overrides = list(background = list(pointCount = 10000L))
))
assert_equal(reduced$configuration$background$pointCount, 1600, "Background points were not reduced.")
assert_equal(reduced$preparation$actions[[1L]]$code, "background-points-reduced", "The reduction was not reported.")
small <- run_preflight(test_request(
  write_test_csv(many), list(write_test_raster("small.tif", terra::aggregate(large, 2))),
  overrides = list(background = list(pointCount = 10000L))
))
assert_equal(small$status, "blocked", "A study area without enough cells passed.")

cat("Coarsening tests passed.\n")
