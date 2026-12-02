source("tests/preparation-helpers.R")
on.exit(unlink(test_workspace, recursive = TRUE, force = TRUE), add = TRUE)

set.seed(9L)
base <- matrix(stats::rnorm(2500), 50L, 50L)
other <- matrix(stats::rnorm(2500), 50L, 50L)
layers <- list(
  temperature = base,
  temperature_copy = base * 2 + matrix(stats::rnorm(2500, sd = 0.1), 50L, 50L),
  rainfall = other,
  inverse = -base + matrix(stats::rnorm(2500, sd = 0.2), 50L, 50L),
  constant = matrix(3, 50L, 50L),
  land = matrix(rep(1:4, length.out = 2500), 50L, 50L)
)
stack <- terra::rast(lapply(layers, test_raster, extent = c(0, 50, 0, 50)))
predictors <- lapply(seq_along(layers), function(index) list(
  datasetId = dataset_id(index),
  type = if (names(layers)[[index]] == "land") "categorical" else "continuous"
))

advice <- predictor_advice(stack, predictors)
pair_ids <- lapply(advice$pairs, function(pair) unlist(pair$datasetIds))
assert_equal(pair_ids, list(dataset_id(1:2), dataset_id(c(1L, 4L)), dataset_id(c(2L, 4L))), "Correlated pairs are wrong.")
assert_true(all(abs(vapply(advice$pairs, `[[`, numeric(1), "correlation")) > 0.8), "A weak pair was listed.")
assert_true(advice$pairs[[2L]]$correlation < 0, "A negative correlation lost its sign.")
assert_equal(unlist(advice$constantDatasetIds), dataset_id(5L), "The constant predictor was not found.")
assert_equal(unlist(advice$suggestedDatasetIds), dataset_id(c(1L, 3L, 6L)), "The suggested set is wrong.")
assert_true(advice$sampledCells <= correlation_sample_size, "The sample is not bounded.")
assert_equal(predictor_advice(stack, predictors), advice, "The advice is not deterministic.")

# Uncorrelated predictors need no advice, and categorical predictors are never judged.
assert_true(is.null(predictor_advice(stack[[c(1L, 3L, 6L)]], predictors[c(1L, 3L, 6L)])), "Unrelated predictors got advice.")
assert_true(is.null(predictor_advice(stack[[6L]], predictors[6L])), "A categorical predictor got advice.")

# Preflight carries the advice.
points <- cbind(stats::runif(20L, 1, 49), stats::runif(20L, 1, 49))
paths <- lapply(names(layers)[1:2], function(name) write_test_raster(paste0(name, ".tif"), stack[[name]]))
preflight <- run_preflight(test_request(write_test_csv(points), paths, overrides = list(background = list(pointCount = 20L))))
assert_equal(length(preflight$predictorAdvice$pairs), 1L, "Preflight did not report correlated predictors.")

# Hints match the web app's patterns.
for (name in c("he85bi501.tif", "wc2.1_2.5m_bioc_ACCESS-CM2_ssp585_2041-2060.tif", "precipitation_2070.tif", "future_rainfall.tif")) {
  assert_true(looks_like_future_climate(name), sprintf("%s was not recognised.", name))
}
for (name in c("wc2.1_2.5m_bio_1.tif", "elevation_2050m.tif", "chelsa_bio10_1981-2010.tif", "dem2050.tif")) {
  assert_true(!looks_like_future_climate(name), sprintf("%s was flagged.", name))
}
future_path <- write_test_raster("he85bi501.tif", stack[["rainfall"]])
hinted <- run_preflight(test_request(write_test_csv(points), list(future_path, paths[[1L]], paths[[2L]]), overrides = list(background = list(pointCount = 20L))))
assert_equal(hinted$status, "passed", "A hint blocked the run.")
assert_true(any(grepl("^he85bi501.tif looks like future-climate layer", unlist(hinted$warnings))), "The future-climate hint is missing.")
assert_true(any(grepl("^20 usable locations for 3 predictors", unlist(hinted$warnings))), "The location hint is missing.")

cat("Advice tests passed.\n")
