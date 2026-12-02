source("tests/preparation-helpers.R")
on.exit(unlink(test_workspace, recursive = TRUE, force = TRUE), add = TRUE)

file_hash <- function(path) {
  digest::digest(file = path, algo = "sha256", serialize = FALSE)
}

# Declared hashes, as uploads carry them, are what makes a stack cacheable.
with_hashes <- function(request) {
  request$inputManifest$datasets <- lapply(request$inputManifest$datasets, function(dataset) {
    dataset$files <- lapply(dataset$files, function(file) {
      file$declaredSha256 <- file_hash(file$path)
      file
    })
    dataset
  })
  request
}

# The fine layer is averaged onto the coarse one's grid, so the stack has a placed layer too.
set.seed(3L)
fine <- test_raster(matrix(runif(400L), 20L, 20L), c(0, 10, 40, 50))
coarse <- test_raster(matrix(runif(100L), 10L, 10L), c(0, 10, 40, 50))
paths <- list(write_test_raster("fine.tif", fine), write_test_raster("coarse.tif", coarse))
points <- cbind(seq(0.7, 9.3, length.out = 14L), seq(40.6, 49.4, length.out = 14L))
request <- with_hashes(test_request(write_test_csv(points), paths))

stacks <- file.path(test_workspace, "cache", request$analysisId, "stacks")
gdal_runs <- 0L
original_run_gdal <- run_gdal
run_gdal <- function(jobs, ...) {
  gdal_runs <<- gdal_runs + 1L
  original_run_gdal(jobs, ...)
}

prepare <- function(value = request) {
  gdal_runs <<- 0L
  validated <- run_validation(value)
  validated$summary$validatedAt <- "2026-12-01T00:00:00.000Z"
  list(validated = validated, built = gdal_runs > 0L, stack = terra::sources(validated$stack))
}

# A cold run builds and caches the stack; a warm run reuses it without running GDAL.
cold <- prepare()
expected_stack <- file_hash(cold$stack)
assert_true(cold$built, "The first run did not prepare the stack.")
assert_equal(length(list.files(stacks)), 1L, "The prepared stack was not cached.")
entry <- list.files(stacks, full.names = TRUE)
assert_true(setequal(list.files(entry), c("manifest.json", "stack.tif", sprintf("%s.tif", dataset_id(1L)))), "The cache entry holds the wrong files.")
warm <- prepare()
assert_true(!warm$built, "A warm run prepared the stack again.")
assert_equal(file_hash(warm$stack), expected_stack, "The reused stack differs.")
assert_equal(warm$validated$preparation, cold$validated$preparation, "The reused stack changed the report.")
assert_equal(warm$validated$summary, cold$validated$summary, "The reused stack changed the summary.")

# Warm and cold runs publish identical artifacts.
completed_at <- "2026-12-01T00:10:00.000Z"
model_workspace <- function() {
  path <- tempfile("model-", tmpdir = test_workspace)
  dir.create(path)
  path
}
cold_result <- execute_model(cold$validated, model_workspace(), function(value) NULL, completed_at)
warm_result <- execute_model(warm$validated, model_workspace(), function(value) NULL, completed_at)
artifacts <- list.files(cold_result$outputDirectory)
assert_true(length(artifacts) >= 9L, "The model did not write its artifacts.")
for (name in artifacts) {
  assert_equal(
    file_hash(file.path(warm_result$outputDirectory, name)),
    file_hash(file.path(cold_result$outputDirectory, name)),
    sprintf("Artifact %s differs between cold and warm runs.", name)
  )
}

# A damaged entry is rebuilt and replaced. Damage to the shared file also reaches runs linked to it,
# which is why entries are read-only.
damaged <- file.path(entry, "stack.tif")
Sys.chmod(damaged, "0600")
writeBin(as.raw(1:10), damaged)
repaired <- prepare()
assert_true(repaired$built, "A damaged stack was reused.")
assert_equal(file_hash(repaired$stack), expected_stack, "The rebuilt stack differs.")
assert_true(!prepare()$built, "The rebuilt stack was not cached again.")

# An entry without its manifest is removed and rebuilt.
unlink(file.path(entry, "manifest.json"))
assert_true(prepare()$built, "An incomplete entry was reused.")
assert_true(file.exists(file.path(entry, "manifest.json")), "The incomplete entry was not replaced.")

# Changed inputs, configuration or policy never reuse the stack.
changed_policy <- request
changed_policy$policyVersion <- "other"
assert_true(prepare(changed_policy)$built, "A different policy version reused the stack.")
buffered <- request
buffered$configuration$studyArea <- list(strategy = "occurrence-buffer", bufferKm = 150)
assert_true(prepare(buffered)$built, "A different study area reused the stack.")
recoded <- with_hashes(test_request(
  write_test_csv(points),
  list(paths[[1L]], write_test_raster("coarse-changed.tif", coarse * 2))
))
assert_true(prepare(recoded)$built, "Changed input values reused the stack.")
moved <- with_hashes(test_request(write_test_csv(points + 0.01), paths))
assert_true(prepare(moved)$built, "Changed occurrences reused the stack.")

# A retried run in the same workspace replaces the read-only files linked from the cache.
retry_workspace <- tempfile("retry-", tmpdir = test_workspace)
dir.create(retry_workspace)
invisible(validate_run(request, NULL, retry_workspace, function(value) NULL))
unlink(list.files(stacks, full.names = TRUE), recursive = TRUE)
gdal_runs <- 0L
retried <- validate_run(request, NULL, retry_workspace, function(value) NULL)
assert_true(gdal_runs > 0L, "The retry did not rebuild the evicted stack.")
assert_equal(file_hash(terra::sources(retried$stack)), expected_stack, "The retried stack differs.")

# Evicting entries leaves stacks that runs are using intact.
Sys.setenv(R_RUNTIME_CACHE_BYTES = "1")
sweep_input_cache(open_input_cache(retry_workspace, request$analysisId))
Sys.unsetenv("R_RUNTIME_CACHE_BYTES")
assert_equal(length(list.files(stacks)), 0L, "The size cap did not evict stacks.")
assert_equal(file_hash(terra::sources(retried$stack)), expected_stack, "Eviction changed a stack in use.")

# Without declared hashes nothing is cached.
unhashed <- test_request(write_test_csv(points), paths)
invisible(prepare(unhashed))
assert_true(prepare(unhashed)$built, "A stack without input hashes was cached.")

cat("Prepared stack cache tests passed.\n")
