source("tests/preparation-helpers.R")
on.exit(unlink(test_workspace, recursive = TRUE, force = TRUE), add = TRUE)

# A browser subset copies whole strips or tiles, so it is the original cropped on its own grid.
set.seed(9L)
original <- test_raster(matrix(runif(120L * 60L), 60L, 120L), c(0, 60, 20, 50))
original_path <- write_test_raster("original.tif", original)
subset_path <- file.path(test_workspace, "subset.tif")
status <- system2("gdal_translate", c("-q", "-srcwin", "55", "25", "10", "10", original_path, subset_path))
assert_true(identical(status, 0L), "The subset could not be written.")

points <- cbind(30 + runif(12L, -1, 1), 35 + runif(12L, -1, 1))
csv <- write_test_csv(points)
automatic <- list(studyArea = list(strategy = "automatic"))

prepare <- function(path, derivation = NULL) {
  request <- test_request(csv, list(path), overrides = automatic)
  request$inputManifest$datasets[[2L]]$files[[1L]]$derivation <- derivation
  validated <- run_validation(request)
  list(
    report = validated$preparation,
    values = terra::values(validated$stack),
    extent = as.vector(terra::ext(validated$stack))
  )
}

from_original <- prepare(original_path)
assert_equal(from_original$report$studyArea$strategy, "automatic", "The original did not use the automatic area.")

# Judged on its own, the subset is small enough that the automatic area would not apply.
undeclared <- prepare(subset_path)
assert_true(!identical(undeclared$extent, from_original$extent), "The subset alone should prepare a different area.")

declared <- prepare(subset_path, list(originalBounds = list(0, 20, 60, 50)))
assert_equal(declared$extent, from_original$extent, "The declared subset prepared a different extent.")
assert_true(identical(declared$values, from_original$values), "The declared subset prepared different cells.")
# The crop message names the size of the uploaded file, which is smaller for the subset.
without_messages <- function(report) {
  report$actions <- lapply(report$actions, function(action) action[names(action) != "message"])
  report
}
assert_equal(without_messages(declared$report), without_messages(from_original$report), "The declared subset reported different preparation.")

# Implausible declarations are ignored.
ignored <- prepare(subset_path, list(originalBounds = list(0, -100, 60, 50)))
assert_equal(ignored$extent, undeclared$extent, "Implausible bounds changed the study area.")

cat("Subset equivalence tests passed.\n")
