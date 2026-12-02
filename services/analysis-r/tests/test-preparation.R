source("tests/preparation-helpers.R")
on.exit(unlink(test_workspace, recursive = TRUE, force = TRUE), add = TRUE)

continuous <- test_raster(matrix(seq_len(400) / 400, 20L, 20L), c(0, 20, 40, 60))
path <- write_test_raster("temperature.tif", continuous)
cells <- seq(5L, 400L, length.out = 12L)
coordinates <- terra::xyFromCell(continuous, as.integer(cells))

unchanged <- run_preflight(test_request(write_test_csv(coordinates), list(path)))
assert_equal(unchanged$status, "passed", "Aligned inputs did not pass preflight.")
assert_equal(unchanged$preparation$studyArea$strategy, "predictor-intersection", "The study area strategy is wrong.")
assert_equal(unlist(unchanged$preparation$studyArea$geographicBounds), c(0, 40, 20, 60), "The study area bounds are wrong.")
assert_equal(unchanged$preparation$studyArea$validCells, 400, "The valid cell count is wrong.")
assert_equal(unchanged$preparation$grid$width, 20, "The prepared grid width is wrong.")
assert_equal(length(unchanged$preparation$actions), 0L, "Unchanged inputs reported actions.")

duplicated <- run_preflight(test_request(
  write_test_csv(rbind(coordinates, coordinates[1:3, ])),
  list(path)
))
assert_equal(action_codes(duplicated), "duplicate-occurrences-removed", "Removed duplicates were not reported.")
assert_equal(duplicated$preparation$actions[[1L]]$message, "3 occurrences with the same coordinates as another were removed.", "The duplicate message is wrong.")
assert_equal(duplicated$preparation$actions[[1L]]$datasetIds[[1L]], dataset_id(0L), "The action does not name its dataset.")

# The report must stay valid JSON arrays when it crosses the runtime boundary.
encoded <- jsonlite::fromJSON(
  jsonlite::toJSON(duplicated$preparation, auto_unbox = TRUE, null = "null"),
  simplifyVector = FALSE
)
assert_true(is.list(encoded$actions[[1L]]$datasetIds), "Dataset identifiers are not an array.")
assert_equal(length(encoded$grid$resolution), 2L, "The grid resolution is not a pair.")

two_bands <- write_test_raster("two-bands.tif", c(continuous, continuous))
named <- run_preflight(test_request(write_test_csv(coordinates), list(path, two_bands)))
assert_equal(named$status, "blocked", "A multi-band predictor passed preflight.")
assert_true(startsWith(named$blockers[[1L]], "two-bands.tif: "), "The blocker does not name the predictor file.")
assert_true(is.null(named$preparation), "A blocked preflight returned a preparation report.")

cat("Preparation tests passed.\n")
