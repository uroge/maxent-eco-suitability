source("tests/preparation-helpers.R")
on.exit(unlink(test_workspace, recursive = TRUE, force = TRUE), add = TRUE)

# Column names are recognised whatever their case.
assert_equal(profile_candidate_columns(c("Species", "Latitude", "LONGITUDE"), c("longitude", "lon")), "LONGITUDE", "Capital letters hide a longitude column.")
assert_equal(profile_candidate_columns(c("Species", "Latitude", "LONGITUDE"), c("latitude", "lat")), "Latitude", "Capital letters hide a latitude column.")
assert_equal(profile_candidate_columns(c("Decimal Lat", "lat."), c("lat")), "lat.", "Punctuation hides a column.")
capitals <- file.path(test_workspace, "capitals.csv")
writeLines(c("Species,Latitude,Longitude", "atratus,47.2,10.15", "atratus,46.7,13.75"), capitals)
profiled <- profile_tabular_source(capitals, "csv")
assert_equal(c(profiled$longitudeCandidates[[1L]], profiled$latitudeCandidates[[1L]], profiled$speciesCandidates[[1L]]), c("Longitude", "Latitude", "Species"), "Columns were not detected.")
assert_equal(nrow(profiled$coordinates), 2L, "Coordinates were not previewed.")

set.seed(6L)
raster <- test_raster(matrix(stats::rnorm(1200), 30L, 40L), c(0, 40, 30, 60))
path <- write_test_raster("raster.tif", raster)
inside <- cbind(stats::runif(40L, 0.5, 39.5), stats::runif(40L, 30.5, 59.5))
policies <- function(coordinate, coverage, percent) list(
  background = list(pointCount = 20L),
  inputValidation = list(coordinatePolicy = coordinate, coveragePolicy = coverage, minimumCoveragePercent = percent)
)
excluding <- policies("exclude-invalid", "exclude-uncovered", 80L)
check <- function(coordinates, overrides = excluding) {
  run_preflight(test_request(write_test_csv(coordinates), list(path), overrides = overrides))
}

# Invalid, uncovered, and duplicate locations are counted and excluded.
messy <- rbind(inside, inside[1:2, ], c(5, 95), c(NA, 40), cbind(c(50, 60), c(40, 45)))
preflight <- check(messy)
assert_equal(preflight$status, "passed", "Usable locations were rejected.")
messages <- vapply(preflight$preparation$actions, `[[`, character(1), "message")
assert_equal(messages, c(
  "2 occurrences with the same coordinates as another were removed.",
  "2 occurrences with invalid coordinates were excluded.",
  "2 occurrences without data in every predictor were excluded."
), "Excluded locations were not reported.")
summary <- run_validation(test_request(write_test_csv(messy), list(path), overrides = excluding))$summary
assert_equal(
  c(summary$acceptedOccurrences, summary$deduplicatedOccurrences, summary$invalidCoordinateOccurrences, summary$uncoveredOccurrences),
  c(40, 2, 2, 2),
  "The run and the preflight count differently."
)

# Limits state the actual and the required value.
blocker <- function(preflight) {
  assert_equal(preflight$status, "blocked", "An unusable dataset passed.")
  preflight$blockers[[1L]]
}
far <- cbind(stats::runif(15L, 60, 80), stats::runif(15L, 31, 59))
assert_equal(
  blocker(check(rbind(inside, far))),
  sprintf("%s: 72.7%% of the locations have data in every predictor. At least 80%% is required.", "occurrences.csv"),
  "The coverage limit is not explained."
)
assert_equal(
  blocker(check(inside[1:9, ])),
  "occurrences.csv: 9 usable locations remain. At least 10 are required.",
  "The minimum is not explained."
)
assert_equal(
  blocker(check(rbind(inside[1:9, ], far[1:2, ]))),
  "occurrences.csv: 9 usable locations remain. At least 10 are required.",
  "The minimum after exclusion is not explained."
)
assert_equal(
  blocker(check(rbind(inside, far[1:3, ]), policies("reject-all", "require-all", 100L))),
  "occurrences.csv: 3 of 43 locations have no data in at least one predictor.",
  "Rejected locations are not counted."
)
assert_equal(
  blocker(check(rbind(inside, c(5, 95)), policies("reject-all", "require-all", 100L))),
  "occurrences.csv: 1 of 41 locations has invalid coordinates.",
  "Invalid locations are not counted."
)

# Swapped columns are recognised from the data and from impossible latitudes.
swapped <- blocker(check(inside[, 2:1]))
assert_true(grepl("Latitude and longitude look swapped", swapped), swapped)
assert_true(grepl("100% of the locations", swapped), "The evidence is missing.")
american <- cbind(stats::runif(30L, -120, -95), stats::runif(30L, 30, 50))
impossible <- blocker(check(american[, 2:1]))
assert_true(grepl("Latitude and longitude look swapped", impossible), impossible)
# Locations that fit neither way are not called swapped.
neither <- blocker(check(cbind(stats::runif(20L, 100, 120), stats::runif(20L, -50, -20))))
assert_true(!grepl("swapped", neither), neither)

cat("Occurrence tests passed.\n")
