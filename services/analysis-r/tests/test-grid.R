source("tests/preparation-helpers.R")
on.exit(unlink(test_workspace, recursive = TRUE, force = TRUE), add = TRUE)

few_points <- list(background = list(pointCount = 4L))
points_in <- function(xmin, xmax, ymin, ymax, count = 14L) {
  set.seed(11L)
  cbind(stats::runif(count, xmin, xmax), stats::runif(count, ymin, ymax))
}
values_of <- function(raster) terra::as.matrix(raster, wide = TRUE)

# Fine cells are averaged onto a coarser grid, and classes take the most common value.
coarse <- test_raster(matrix(as.numeric(1:16), 4L, 4L, byrow = TRUE), c(0, 8, 40, 48))
fine <- matrix(as.numeric(1:256), 16L, 16L, byrow = TRUE)
fine[1L, 1L] <- NA
fine[13:16, 13:16] <- NA
fine[16L, 16L] <- 500
fine_raster <- test_raster(fine, c(0, 8, 40, 48))
classes <- matrix(rep(1:2, each = 8L), 16L, 16L, byrow = TRUE)
classes[1:4, 1:4] <- c(3, 3, 3, 3, 3, 3, 3, 3, 3, 1, 1, 1, 1, 1, 1, 1)
class_raster <- test_raster(classes, c(0, 8, 40, 48))
paths <- list(
  write_test_raster("fine.tif", fine_raster),
  write_test_raster("coarse.tif", coarse),
  write_test_raster("classes.tif", class_raster, "INT1U")
)
types <- c("continuous", "continuous", "categorical")
csv <- write_test_csv(points_in(0.1, 7.9, 40.1, 47.9))
validated <- run_validation(test_request(csv, paths, types, few_points))
assert_equal(c(validated$preparation$grid$width, validated$preparation$grid$height), c(4, 4), "The coarsest continuous grid was not used.")
averaged <- values_of(validated$rasters[[1L]])
assert_equal(averaged[2L, 2L], mean(fine[5:8, 5:8]), "An average is wrong.", 1e-6)
assert_equal(averaged[1L, 1L], mean(fine[1:4, 1:4], na.rm = TRUE), "An average included NoData.", 1e-6)
assert_equal(averaged[4L, 4L], 500, "An average of one valid cell is wrong.", 1e-6)
assert_equal(values_of(validated$rasters[[2L]]), values_of(coarse), "A predictor already on the grid changed.", 0)
modes <- values_of(validated$rasters[[3L]])
assert_true(all(modes %in% 1:3), "Classes were blended.")
assert_equal(modes[1L, 1L], 3, "The most common class was not used.")
codes <- vapply(validated$preparation$actions, `[[`, character(1), "code")
assert_equal(codes, c("predictor-resampled", "predictor-resampled"), "Resampled predictors were not reported.")
assert_true(grepl("^fine.tif was placed .* averages, from 0.5 .* to 2 ", validated$preparation$actions[[1L]]$message), "The message lacks resolutions.")

# Missing cells that are only marked with NaN are ignored too.
undeclared <- file.path(test_workspace, "undeclared.tif")
terra::writeRaster(fine_raster, undeclared, datatype = "FLT4S", NAflag = NaN, overwrite = TRUE)
system2("gdal_edit.py", c("-unsetnodata", undeclared), stdout = FALSE, stderr = FALSE)
nan_values <- values_of(run_validation(test_request(csv, list(undeclared, paths[[2L]]), overrides = few_points))$rasters[[1L]])
assert_equal(nan_values, averaged, "Undeclared missing cells were averaged.", 1e-6)

# The upload order does not change the grid or the values.
reordered <- run_validation(test_request(csv, rev(paths), rev(types), few_points))
assert_equal(as.vector(terra::ext(reordered$stack)), as.vector(terra::ext(validated$stack)), "The grid depends on the upload order.")
assert_equal(values_of(reordered$rasters[[3L]]), averaged, "Values depend on the upload order.", 0)

# Coarse classes keep the nearest class, and coarse numbers are interpolated, on a finer grid.
grid <- terra::rast(fine_raster)
assert_equal(resampling_method(list(type = "categorical", raster = coarse), grid), "near", "Coarse classes are interpolated.")
assert_equal(resampling_method(list(type = "continuous", raster = coarse), grid), "bilinear", "Coarse values are not interpolated.")
ramp <- test_raster(matrix(rep(seq(0, 70, by = 10), each = 8L), 8L, 8L), c(0, 8, 40, 48))
target <- file.path(test_workspace, "bilinear.tif")
run_gdal(list(warp_job(
  list(type = "continuous", raster = ramp, path = write_test_raster("ramp.tif", ramp), datasetId = "ds"),
  test_raster(matrix(0, 16L, 16L), c(0, 8, 40, 48)), target
)))
assert_equal(values_of(terra::rast(target))[8L, 4:5], c(12.5, 17.5), "Interpolation is wrong.", 1e-6)

# Only categorical predictors still choose one grid.
all_classes <- run_validation(test_request(
  csv, list(paths[[3L]], write_test_raster("classes-coarse.tif", terra::aggregate(class_raster, 2, "modal"), "INT1U")),
  c("categorical", "categorical"), few_points
))
assert_equal(all_classes$preparation$grid$width, 8, "Categorical predictors chose the wrong grid.")

# Different extents use the shared area and whole reference cells.
left <- test_raster(matrix(as.numeric(1:100), 10L, 10L), c(0, 10, 40, 50))
right <- test_raster(matrix(as.numeric(1:100), 10L, 10L), c(4, 14, 43, 53))
overlap <- run_validation(test_request(
  write_test_csv(points_in(4.1, 9.9, 43.1, 49.9)),
  list(write_test_raster("left.tif", left), write_test_raster("right.tif", right)),
  overrides = few_points
))
assert_equal(as.vector(terra::ext(overlap$stack)), c(4, 10, 43, 50), "The shared area is wrong.")
assert_equal(values_of(overlap$rasters[[1L]]), values_of(left)[1:7, 5:10], "A shared-area crop changed values.", 0)
assert_equal(values_of(overlap$rasters[[2L]]), values_of(right)[4:10, 1:6], "A shared-area crop changed values.", 0)
assert_equal(overlap$preparation$actions[[1L]]$code, "shared-area-used", "The shared area was not reported.")

# A grid that is shifted by part of a cell is resampled.
shifted <- test_raster(matrix(as.numeric(1:100), 10L, 10L), c(0.4, 10.4, 40.4, 50.4))
drifted <- run_validation(test_request(
  write_test_csv(points_in(1, 9, 41, 49)),
  list(write_test_raster("left.tif", left), write_test_raster("shifted.tif", shifted)),
  overrides = few_points
))
assert_equal(drifted$preparation$actions[[1L]]$code, "predictor-resampled", "A shifted grid was not resampled.")
assert_true(is_aligned(left, test_raster(matrix(0, 5L, 5L), c(2, 7, 41, 46))), "Coinciding cells are not aligned.")

# Predictors without a shared area are named.
far <- write_test_raster("far.tif", test_raster(matrix(1:100, 10L, 10L), c(100, 110, 0, 10)))
near <- write_test_raster("near.tif", left)
apart <- run_preflight(test_request(csv, list(near, paths[[2L]], far), overrides = few_points))
assert_equal(apart$status, "blocked", "Predictors without a shared area passed.")
assert_equal(apart$blockers[[1L]], "far.tif: The predictors do not share an area.", "The wrong predictor was named.")

# Elevation units survive, so terrain stays available.
elevation <- fine_raster
terra::units(elevation) <- "metre"
with_units <- run_validation(test_request(
  csv, list(write_test_raster("elevation.tif", elevation), paths[[2L]]),
  overrides = few_points
))
assert_equal(normalized_raster_unit(with_units$rasters[[1L]]), "metre", "Resampling lost the units.")

cat("Grid tests passed.\n")
