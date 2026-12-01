# Chooses the grid that every predictor is placed on.

cell_area <- function(raster) prod(terra::res(raster))

# Offset of a raster's corner from the template, in template cells.
corner_offset <- function(raster, template) {
  resolution <- terra::res(template)
  source <- as.vector(terra::ext(raster))
  target <- as.vector(terra::ext(template))
  c((source[[1L]] - target[[1L]]) / resolution[[1L]], (target[[4L]] - source[[4L]]) / resolution[[2L]])
}

# Cells of both rasters coincide, so values can be copied without resampling.
is_aligned <- function(raster, template) {
  drift <- abs(terra::res(raster) - terra::res(template)) / terra::res(template)
  if (any(drift * c(terra::ncol(raster), terra::nrow(raster)) > 0.1)) return(FALSE)
  offset <- corner_offset(raster, template)
  all(abs(offset - round(offset)) < 0.1)
}

# Independent of the order in which the predictors were uploaded.
reference_order <- function(sources) {
  rasters <- lapply(sources, `[[`, "raster")
  extents <- lapply(rasters, function(raster) as.vector(terra::ext(raster)))
  order(
    vapply(sources, function(source) identical(source$type, "categorical"), logical(1)),
    -vapply(rasters, cell_area, numeric(1)),
    vapply(extents, `[[`, numeric(1), 1L),
    vapply(extents, `[[`, numeric(1), 3L),
    vapply(extents, `[[`, numeric(1), 2L),
    vapply(extents, `[[`, numeric(1), 4L)
  )
}

shared_extent <- function(sources) {
  extents <- vapply(sources, function(source) as.vector(terra::ext(source$raster)), numeric(4))
  c(max(extents[1L, ]), min(extents[2L, ]), max(extents[3L, ]), min(extents[4L, ]))
}

# Predictors that share no area with the first of the others, so that the message can name them.
disjoint_sources <- function(sources) {
  extents <- lapply(sources, function(source) as.vector(terra::ext(source$raster)))
  overlaps <- function(left, right) {
    max(left[[1L]], right[[1L]]) < min(left[[2L]], right[[2L]]) &&
      max(left[[3L]], right[[3L]]) < min(left[[4L]], right[[4L]])
  }
  counts <- vapply(extents, function(extent) {
    sum(vapply(extents, function(other) overlaps(extent, other), logical(1)))
  }, numeric(1))
  ids <- vapply(sources, `[[`, character(1), "datasetId")
  if (all(counts == max(counts))) ids else ids[counts < max(counts)]
}

# Whole cells of the reference grid inside the area that every predictor covers.
shared_template <- function(sources) {
  reference <- sources[[reference_order(sources)[[1L]]]]$raster
  shared <- shared_extent(sources)
  extent <- as.vector(terra::ext(reference))
  resolution <- terra::res(reference)
  left <- ceiling(round((shared[[1L]] - extent[[1L]]) / resolution[[1L]], 3))
  right <- floor(round((shared[[2L]] - extent[[1L]]) / resolution[[1L]], 3))
  top <- ceiling(round((extent[[4L]] - shared[[4L]]) / resolution[[2L]], 3))
  bottom <- floor(round((extent[[4L]] - shared[[3L]]) / resolution[[2L]], 3))
  if (left >= right || top >= bottom) {
    abort_validation("PREDICTORS_DO_NOT_OVERLAP", disjoint_sources(sources))
  }
  if (left == 0 && top == 0 && right == terra::ncol(reference) && bottom == terra::nrow(reference)) {
    return(terra::rast(reference))
  }
  terra::rast(
    nrows = bottom - top,
    ncols = right - left,
    xmin = extent[[1L]] + left * resolution[[1L]],
    xmax = extent[[1L]] + right * resolution[[1L]],
    ymin = extent[[4L]] - bottom * resolution[[2L]],
    ymax = extent[[4L]] - top * resolution[[2L]],
    crs = terra::crs(reference)
  )
}

# The part of the template that is used, after coarsening.
prepared_grid <- function(template, window, factor) {
  extent <- as.vector(terra::ext(template))
  resolution <- terra::res(template) * factor
  columns <- ceiling(window$columns / factor)
  rows <- ceiling(window$rows / factor)
  left <- extent[[1L]] + window$column * terra::res(template)[[1L]]
  top <- extent[[4L]] - window$row * terra::res(template)[[2L]]
  terra::rast(
    nrows = rows,
    ncols = columns,
    xmin = left,
    xmax = left + columns * resolution[[1L]],
    ymin = top - rows * resolution[[2L]],
    ymax = top,
    crs = terra::crs(template)
  )
}

# Averages or takes the most common class when cells get larger, and interpolates when they get
# smaller. Classes are never blended.
resampling_method <- function(source, grid) {
  coarser <- cell_area(grid) > cell_area(source$raster) * 1.0001
  if (identical(source$type, "categorical")) {
    if (coarser) "mode" else "near"
  } else if (coarser) {
    "average"
  } else {
    "bilinear"
  }
}
