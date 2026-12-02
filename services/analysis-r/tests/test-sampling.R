source("r/validate.R")
source("r/raster-assets.R")
source("r/model.R")

# The sampling before candidates were filtered, kept to prove the selection is unchanged.
reference_sample <- function(stack, count, seed) {
  set_model_seed(seed)
  block_plan <- terra::blocks(stack)
  layers <- terra::nlyr(stack)
  reservoir_cells <- numeric()
  reservoir_values <- matrix(numeric(), nrow = 0L, ncol = layers)
  reservoir_priorities <- numeric()
  terra::readStart(stack)
  on.exit(terra::readStop(stack), add = TRUE)
  for (block_index in seq_len(block_plan$n)) {
    values <- terra::readValues(stack, row = block_plan$row[[block_index]], nrows = block_plan$nrows[[block_index]], mat = TRUE)
    valid <- rowSums(is.finite(values)) == layers
    if (!any(valid)) {
      next
    }
    block_values <- values[valid, , drop = FALSE]
    block_cells <- (block_plan$row[[block_index]] - 1) * terra::ncol(stack) + which(valid)
    candidates_cells <- c(reservoir_cells, block_cells)
    candidates_values <- rbind(reservoir_values, block_values)
    candidates_priorities <- c(reservoir_priorities, stats::runif(nrow(block_values)))
    keep <- order(candidates_priorities, method = "radix")[seq_len(min(count, length(candidates_cells)))]
    reservoir_cells <- candidates_cells[keep]
    reservoir_values <- candidates_values[keep, , drop = FALSE]
    reservoir_priorities <- candidates_priorities[keep]
  }
  list(cells = reservoir_cells, values = reservoir_values)
}

# Small reads force many blocks, so the reservoir fills early and most blocks are filtered.
terra::terraOptions(steps = 40L, progress = 0L)
set.seed(11L)
template <- terra::rast(nrows = 600L, ncols = 500L, xmin = 0, xmax = 50, ymin = 0, ymax = 60, crs = "EPSG:4326")
layers <- lapply(1:3, function(index) {
  layer <- template
  values <- stats::runif(terra::ncell(layer))
  values[sample.int(length(values), length(values) %/% 5L)] <- NA
  terra::values(layer) <- values
  layer
})
path <- tempfile(fileext = ".tif")
on.exit(unlink(path), add = TRUE)
terra::writeRaster(terra::rast(layers), path, gdal = c("TILED=YES", "BLOCKXSIZE=64", "BLOCKYSIZE=64"))
stack <- terra::rast(path)
if (terra::blocks(stack)$n < 10L) {
  stop("The test stack must be read in many blocks.", call. = FALSE)
}
predictors <- lapply(1:3, function(index) list(variableName = sprintf("v%d", index), type = "continuous"))

for (case in list(list(count = 1000L, seed = 42L), list(count = 50000L, seed = 7L), list(count = 10L, seed = 3L))) {
  expected <- reference_sample(stack, case$count, case$seed)
  observed <- scan_study_area(stack, predictors, case$count, case$seed)
  if (!identical(observed$cells, expected$cells)) {
    stop(sprintf("Sampling %d cells selected different cells.", case$count), call. = FALSE)
  }
  if (!identical(unname(as.matrix(observed$values)), unname(expected$values))) {
    stop(sprintf("Sampling %d cells returned different values.", case$count), call. = FALSE)
  }
}

# One pass gives the same counts and extremes as separate passes.
summary_raster <- layers[[1L]]
summary_raster[1L] <- Inf
summary <- raster_value_summary(summary_raster)
expected <- c(
  terra::global(is.finite(summary_raster), "sum", na.rm = TRUE)[[1L]],
  terra::global(!is.na(summary_raster), "sum", na.rm = TRUE)[[1L]],
  as.numeric(terra::global(summary_raster, c("min", "max"), na.rm = TRUE)[1L, ])
)
if (!identical(c(summary$finite, summary$valid, summary$minimum, summary$maximum), as.numeric(expected)) || summary$allFinite) {
  stop("The one-pass summary differs from separate passes.", call. = FALSE)
}

cat("Sampling tests passed.\n")
