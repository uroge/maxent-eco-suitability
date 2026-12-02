source("tests/preparation-helpers.R")
on.exit(unlink(test_workspace, recursive = TRUE, force = TRUE), add = TRUE)

profile_request <- function(request) {
  profile_inputs(request, NULL, tempfile("profile-", tmpdir = test_workspace), function(value) NULL)
}

set.seed(12L)
world <- test_raster(outer(sin(1:300 / 20), cos(1:720 / 25), "+") * 100, c(-180, 180, -60, 90))
coarse <- terra::aggregate(world, 2)
projected <- terra::project(terra::crop(world, terra::ext(-5, 30, 38, 58)), "EPSG:3035", res = 25000)
paths <- list(
  write_test_raster("world.tif", world),
  write_test_raster("coarse.tif", coarse),
  write_test_raster("projected.tif", projected)
)
alpine <- cbind(stats::runif(40L, 7, 14), stats::runif(40L, 45.5, 47.4))
request <- test_request(
  write_test_csv(alpine),
  paths,
  overrides = list(studyArea = list(strategy = "automatic"), background = list(pointCount = 50L))
)

# Profiling reads metadata and locations, never the predictors' cells.
reads <- 0L
tracer <- function() reads <<- reads + 1L
trace("write_stack", tracer, print = FALSE)
profile <- profile_request(request)
assert_equal(reads, 0L, "Profiling prepared the predictors.")
untrace("write_stack")
planned <- vapply(profile$preparation$actions, `[[`, character(1), "code")
assert_true(all(c("predictor-reprojected", "predictor-resampled", "study-area-cropped") %in% planned), paste(planned, collapse = ", "))

# Preflight agrees with the plan for the same settings.
preflight <- run_preflight(request)
assert_equal(preflight$status, "passed", "The planned inputs did not pass preflight.")
authoritative <- vapply(preflight$preparation$actions, `[[`, character(1), "code")
assert_equal(sort(setdiff(authoritative, c("duplicate-occurrences-removed", "invalid-occurrences-excluded", "uncovered-occurrences-excluded", "background-points-reduced"))), sort(planned), "The plan and preflight disagree.")
assert_equal(profile$preparation$grid[c("crs", "width", "height")], preflight$preparation$grid[c("crs", "width", "height")], "The planned grid differs.")
assert_equal(profile$preparation$studyArea$bufferKm, preflight$preparation$studyArea$bufferKm, "The planned buffer differs.")

# Certain problems already block the profile.
two_bands <- write_test_raster("two-bands.tif", c(coarse, coarse))
blocked <- profile_request(test_request(write_test_csv(alpine), list(paths[[2L]], two_bands)))
assert_true(any(grepl("^two-bands.tif: The file has 2 bands", unlist(blocked$blockers))), "A certain problem was not shown.")

# Without confirmed columns a missing CRS waits for the locations.
plain <- coarse
terra::ext(plain) <- c(1e6, 1e6 + terra::ncol(plain), 1e6, 1e6 + terra::nrow(plain))
terra::crs(plain) <- ""
unplaced <- write_test_raster("unplaced.tif", plain)
missing <- file.path(test_workspace, "missing.tif")
system2("gdal_translate", c("-q", "-a_ullr", -180, 90, 180, -60, unplaced, missing))
ambiguous <- file.path(test_workspace, "ambiguous.csv")
utils::write.csv(data.frame(a = alpine[, 1L], b = alpine[, 2L]), ambiguous, row.names = FALSE)
waiting <- profile_request(test_request(ambiguous, list(missing)))
assert_true(any(grepl("resolved from the occurrences", unlist(waiting$warnings))), "A missing CRS was not deferred.")
assert_true(!any(grepl("coordinate reference system", unlist(waiting$blockers))), "A missing CRS blocked before the columns were confirmed.")
located <- profile_request(test_request(write_test_csv(alpine), list(missing)))
assert_equal(located$rasters[[1L]]$crs, "EPSG:4326", "The resolved CRS was not profiled.")
assert_true("crs-assumed" %in% vapply(located$preparation$actions, `[[`, character(1), "code"), "The assumed CRS was not planned.")

cat("Planned action tests passed.\n")
