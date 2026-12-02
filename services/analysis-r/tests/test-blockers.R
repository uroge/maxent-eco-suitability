source("tests/preparation-helpers.R")
on.exit(unlink(test_workspace, recursive = TRUE, force = TRUE), add = TRUE)

set.seed(8L)
raster <- test_raster(matrix(stats::rnorm(400), 20L, 20L), c(5, 15, 43, 53))
points <- cbind(stats::runif(20L, 5.5, 14.5), stats::runif(20L, 43.5, 52.5))
csv <- write_test_csv(points)
good <- write_test_raster("good.tif", raster)
two_bands <- write_test_raster("two-bands.tif", c(raster, raster))
corrupt <- file.path(test_workspace, "corrupt.tif")
writeBin(c(as.raw(c(0x49, 0x49, 0x2a, 0x00)), charToRaw(" not really a TIFF")), corrupt)
no_crs <- file.path(test_workspace, "no-crs.tif")
plain <- raster
terra::ext(plain) <- c(1e6, 1e6 + 20, 1e6, 1e6 + 20)
terra::crs(plain) <- ""
terra::writeRaster(plain, no_crs, overwrite = TRUE)
few_points <- list(background = list(pointCount = 20L))

# All problems with individual files are reported together, each with its file and next step.
first <- run_preflight(test_request(csv, list(good, two_bands, corrupt), overrides = few_points))
assert_equal(first$status, "blocked", "Broken predictors passed.")
assert_equal(unlist(first$blockers), c(
  "two-bands.tif: The file has 2 bands, but each predictor must have exactly one. Save each band as its own GeoTIFF.",
  "corrupt.tif: The file is not a readable GeoTIFF. Export it again as a GeoTIFF, or remove it from the predictors."
), "Problems were hidden or named wrongly.")
assert_equal(
  vapply(first$problems, function(problem) problem$datasetIds[[1L]], character(1)),
  c(dataset_id(2L), dataset_id(3L)),
  "Problems do not name their datasets."
)

# A missing CRS is reported for every affected file.
unresolved <- run_preflight(test_request(
  write_test_csv(cbind(points[, 1L] + 60, points[, 2L])),
  list(no_crs, write_test_raster("also-no-crs.tif", plain)),
  overrides = few_points
))
assert_equal(length(unresolved$blockers), 2L, "Only one missing CRS was reported.")

# A predictor without data in the area is named.
empty <- raster
terra::values(empty) <- NA_real_
nothing <- run_preflight(test_request(csv, list(good, write_test_raster("empty.tif", empty)), overrides = few_points))
assert_equal(unlist(nothing$blockers), "empty.tif: The file has no data in the area used. Replace it or remove it from the predictors.", "An empty predictor was not named.")

# Messages never contain storage keys, signed URLs, or paths.
everything <- c(unlist(first$blockers), unlist(unresolved$blockers), unlist(nothing$blockers))
assert_true(!any(grepl("https?://|analyses/an_|/tmp|/workspaces|ds_[0-9a-f]{32}", everything)), "A message exposes an internal reference.")

# The input profile reports the same problems.
profile <- profile_failure_result(
  test_request(csv, list(good, two_bands, corrupt)),
  tryCatch(run_validation(test_request(csv, list(good, two_bands, corrupt), overrides = few_points)), validation_error = identity)
)
assert_equal(length(profile$blockers), 2L, "The profile hides problems.")

cat("Blocker tests passed.\n")
