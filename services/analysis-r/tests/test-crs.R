source("tests/preparation-helpers.R")
on.exit(unlink(test_workspace, recursive = TRUE, force = TRUE), add = TRUE)

few_points <- list(background = list(pointCount = 20L))
set.seed(4L)
raster <- test_raster(matrix(stats::rnorm(400), 20L, 20L), c(5, 15, 43, 53))
points <- cbind(stats::runif(30L, 5.1, 14.9), stats::runif(30L, 43.1, 52.9))
csv <- write_test_csv(points)
known <- write_test_raster("known.tif", raster)

with_srs <- function(source, name, srs) {
  path <- file.path(test_workspace, name)
  system2("gdal_translate", c("-q", "-a_srs", shQuote(srs), source, path))
  path
}
# terra gives any raster with a longitude and latitude extent a CRS, so GDAL places it afterwards.
without_crs <- function(source, name) {
  plain <- terra::rast(source)
  extent <- as.vector(terra::ext(plain))
  terra::ext(plain) <- c(1e6, 1e6 + terra::ncol(plain), 1e6, 1e6 + terra::nrow(plain))
  terra::crs(plain) <- ""
  unplaced <- write_test_raster(paste0("unplaced-", name), plain)
  path <- file.path(test_workspace, name)
  system2("gdal_translate", c("-q", "-a_ullr", extent[[1L]], extent[[4L]], extent[[2L]], extent[[3L]], unplaced, path))
  path
}
codes <- function(validated) vapply(validated$preparation$actions, `[[`, character(1), "code")

# The declared forms of an unknown datum, including the one in older WorldClim files.
worldclim <- paste0(
  'GEOGCS["WGS 84",DATUM["unknown",SPHEROID["WGS84",6378137,298.257223563],',
  'TOWGS84[0,0,0,0,0,0,0]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]'
)
for (definition in c(worldclim, "+proj=longlat +ellps=WGS84 +no_defs")) {
  unknown <- with_srs(known, "unknown.tif", definition)
  resolved <- run_validation(test_request(csv, list(unknown), overrides = few_points))
  assert_true(same_crs(terra::crs(resolved$stack), "EPSG:4326"), "An unknown WGS 84 datum was not resolved.")
  assert_equal(codes(resolved), "datum-assumed", "The assumed datum was not reported.")
  assert_equal(terra::values(resolved$rasters[[1L]]), terra::values(raster), "Assigning a CRS changed values.", 1e-6)
}

# Named datums and other ellipsoids keep their meaning.
assert_true(!has_unknown_wgs84_datum(sf::st_crs(4269)$wkt), "NAD83 was treated as WGS 84.")
assert_true(!has_unknown_wgs84_datum(sf::st_crs(4258)$wkt), "ETRS89 was treated as WGS 84.")
assert_true(!has_unknown_wgs84_datum(sf::st_crs("+proj=longlat +ellps=bessel +no_defs")$wkt), "Bessel was treated as WGS 84.")
assert_true(!has_unknown_wgs84_datum(sf::st_crs("+proj=utm +zone=32 +ellps=WGS84 +units=m")$wkt), "A projected CRS was treated as longitude and latitude.")
assert_true(!has_unknown_wgs84_datum(sf::st_crs(4326)$wkt), "A complete CRS was reported as unknown.")

# A missing CRS is taken from a predictor with the same grid.
missing <- without_crs(known, "missing.tif")
assert_true(is.null(declared_crs(raster_info(missing))), "The fixture has a CRS.")
inherited <- run_validation(test_request(csv, list(missing, known), overrides = few_points))
assert_equal(codes(inherited), "crs-inherited", "The inherited CRS was not reported.")
assert_true(grepl("missing.tif .* identical to known.tif, so EPSG:4326", inherited$preparation$actions[[1L]]$message), "The evidence is missing.")

# Without one, longitude and latitude are assumed only with enough evidence.
assumed <- run_validation(test_request(csv, list(missing), overrides = few_points))
assert_equal(codes(assumed), "crs-assumed", "The assumed CRS was not reported.")
assert_true(grepl("100% of the occurrences", assumed$preparation$actions[[1L]]$message), "The evidence is missing.")

expect_unresolved <- function(request, name, message) {
  preflight <- run_preflight(request)
  assert_equal(preflight$status, "blocked", message)
  assert_true(
    startsWith(preflight$blockers[[1L]], sprintf("%s: The file has no coordinate reference system", name)),
    sprintf("%s: %s", message, preflight$blockers[[1L]])
  )
}
elsewhere <- write_test_csv(cbind(stats::runif(30L, 40, 50), stats::runif(30L, 0, 9)))
expect_unresolved(test_request(elsewhere, list(missing), overrides = few_points), "missing.tif", "A CRS was assumed without evidence")
mixed <- write_test_csv(rbind(points[1:27, ], cbind(stats::runif(3L, 60, 70), 10)))
expect_unresolved(test_request(mixed, list(missing), overrides = few_points), "missing.tif", "A CRS was assumed with 90% of the evidence")
projected <- test_raster(matrix(stats::rnorm(400), 20L, 20L), c(4000000, 4100000, 2500000, 2600000), "EPSG:3035")
no_projected <- without_crs(write_test_raster("projected.tif", projected), "no-projected.tif")
expect_unresolved(test_request(csv, list(no_projected), overrides = few_points), "no-projected.tif", "Projected coordinates were assumed")

# Metres that merely look like degrees do not match the locations.
local_grid <- without_crs(write_test_raster("local.tif", test_raster(matrix(1:400, 20L, 20L), c(0, 80, 0, 80))), "local-missing.tif")
expect_unresolved(test_request(write_test_csv(cbind(points[, 1L] + 100, points[, 2L])), list(local_grid), overrides = few_points), "local-missing.tif", "A local grid was assumed")

# Occurrence files without a CRS follow the same rule.
sources <- list(list(raster = raster))
located <- resolve_occurrence_crs(points, NA_character_, sources, dataset_id(0L))
assert_equal(located$crs, "EPSG:4326", "Occurrences without a CRS were not resolved.")
assert_equal(located$actions[[1L]]$code, "occurrence-crs-assumed", "The assumed occurrence CRS was not reported.")
code <- tryCatch(
  resolve_occurrence_crs(points * 1000, NA_character_, sources, dataset_id(0L)),
  validation_error = function(error) error$code
)
assert_equal(code, "OCCURRENCE_CRS_MISSING", "Projected occurrences were assumed to be degrees.")
shape <- sf::st_as_sf(data.frame(x = points[, 1L], y = points[, 2L]), coords = c("x", "y"))
records <- vector_records(shape, input_validation_policy(list()), require_crs = TRUE)
assert_true(is.na(records$crs), "A missing occurrence CRS was invented.")

# Equivalent definitions are profiled under one name.
assert_equal(profile_crs(worldclim), "EPSG:4326", "An unknown datum has another name in the profile.")
assert_equal(profile_crs("OGC:CRS84"), "EPSG:4326", "CRS84 has another name in the profile.")
assert_equal(profile_crs("EPSG:3035"), "EPSG:3035", "A projected CRS lost its name.")

cat("CRS tests passed.\n")
