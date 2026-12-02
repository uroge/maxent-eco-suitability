# Chooses the grid that every predictor is placed on.

same_crs <- function(left, right) {
  identical(left, right) || isTRUE(sf::st_crs(left) == sf::st_crs(right))
}

# Approximate size of a cell in square metres, so that different CRSs can be compared.
cell_area <- function(raster) {
  area <- prod(terra::res(raster))
  reference <- sf::st_crs(terra::crs(raster))
  if (sf::st_is_longlat(reference) %in% TRUE) {
    latitude <- mean(as.vector(terra::ext(raster))[3:4])
    return(area * 111195^2 * cos(latitude * pi / 180))
  }
  metres <- suppressWarnings(as.numeric(reference$ud_unit))
  area * (if (length(metres) == 1L && is.finite(metres)) metres else 1)^2
}

# Points along the edges of an extent, dense enough to follow curved edges after a projection.
edge_points <- function(extent, count = 64L) {
  x <- seq(extent[[1L]], extent[[2L]], length.out = count)
  y <- seq(extent[[3L]], extent[[4L]], length.out = count)
  rbind(
    cbind(x, extent[[3L]]),
    cbind(x, extent[[4L]]),
    cbind(extent[[1L]], y),
    cbind(extent[[2L]], y),
    as.matrix(expand.grid(x = x[seq(4L, count, by = 8L)], y = y[seq(4L, count, by = 8L)]))
  )
}

# Extent after a projection, or NULL when too little of it can be projected.
projected_extent <- function(extent, from, to) {
  points <- suppressWarnings(tryCatch(
    terra::project(edge_points(extent), from = from, to = to),
    error = function(error) NULL
  ))
  if (is.null(points)) return(NULL)
  points <- points[is.finite(points[, 1L]) & is.finite(points[, 2L]), , drop = FALSE]
  if (nrow(points) < 4L) return(NULL)
  c(range(points[, 1L]), range(points[, 2L]))
}

intersect_extents <- function(left, right) {
  extent <- c(
    max(left[[1L]], right[[1L]]),
    min(left[[2L]], right[[2L]]),
    max(left[[3L]], right[[3L]]),
    min(left[[4L]], right[[4L]])
  )
  if (extent[[1L]] >= extent[[2L]] || extent[[3L]] >= extent[[4L]]) return(NULL)
  extent
}

# The CRS that most predictors use. Ties go to the CRS of the coarsest predictor.
target_crs <- function(sources) {
  definitions <- vapply(sources, function(source) terra::crs(source$raster), character(1))
  groups <- vapply(definitions, function(definition) {
    which(vapply(definitions, same_crs, logical(1), right = definition))[[1L]]
  }, integer(1))
  counts <- table(groups)
  leaders <- as.integer(names(counts)[counts == max(counts)])
  for (index in reference_order(sources)) {
    if (groups[[index]] %in% leaders) return(definitions[[groups[[index]]]])
  }
}

# Part of a predictor that lies within an area of the target CRS, in the target CRS. Starting from
# the area keeps worldwide predictors usable with a regional projection.
footprint <- function(source, crs, within) {
  definition <- terra::crs(source$raster)
  extent <- as.vector(terra::ext(source$raster))
  if (same_crs(definition, crs)) return(intersect_extents(extent, within))
  needed <- projected_extent(within, crs, definition)
  if (is.null(needed)) return(NULL)
  part <- intersect_extents(extent, needed)
  if (is.null(part)) return(NULL)
  placed <- projected_extent(part, definition, crs)
  if (is.null(placed)) return(NULL)
  intersect_extents(placed, within)
}

# Offset of a raster's corner from the template, in template cells.
corner_offset <- function(raster, template) {
  resolution <- terra::res(template)
  source <- as.vector(terra::ext(raster))
  target <- as.vector(terra::ext(template))
  c((source[[1L]] - target[[1L]]) / resolution[[1L]], (target[[4L]] - source[[4L]]) / resolution[[2L]])
}

# Cells of both rasters coincide, so values can be copied without resampling.
is_aligned <- function(raster, template) {
  if (!same_crs(terra::crs(raster), terra::crs(template))) return(FALSE)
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

# Area that every predictor covers, starting from those that already use the target CRS.
shared_extent <- function(sources, crs) {
  native <- vapply(sources, function(source) same_crs(terra::crs(source$raster), crs), logical(1))
  shared <- c(-Inf, Inf, -Inf, Inf)
  for (source in c(sources[native], sources[!native])) {
    shared <- footprint(source, crs, shared)
    if (is.null(shared)) return(NULL)
  }
  shared
}

# Predictors that overlap fewer of the others, so that the message can name them.
disjoint_sources <- function(sources, crs) {
  world <- c(-180, 180, -90, 90)
  extents <- lapply(sources, function(source) {
    definition <- terra::crs(source$raster)
    extent <- as.vector(terra::ext(source$raster))
    if (same_crs(definition, "EPSG:4326")) return(extent)
    placed <- projected_extent(extent, definition, "EPSG:4326")
    if (is.null(placed)) world else placed
  })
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

# Cell size of a raster after a projection, measured at the middle of an area.
projected_resolution <- function(raster, crs, area) {
  middle <- cbind(mean(area[1:2]), mean(area[3:4]))
  source <- terra::project(middle, from = crs, to = terra::crs(raster))
  half <- terra::res(raster) / 2
  corners <- cbind(
    source[[1L]] + c(-half[[1L]], half[[1L]], half[[1L]], -half[[1L]]),
    source[[2L]] + c(-half[[2L]], -half[[2L]], half[[2L]], half[[2L]])
  )
  placed <- terra::project(corners, from = terra::crs(raster), to = crs)
  size <- sqrt(abs(sum(placed[, 1L] * placed[c(2:4, 1L), 2L] - placed[c(2:4, 1L), 1L] * placed[, 2L])) / 2)
  if (!is.finite(size) || size <= 0) return(NULL)
  signif(size, 6)
}

# A grid in the target CRS with the cell size of a predictor in another CRS. Its corner lies on a
# multiple of the cell size, so it does not depend on the shared area.
projected_reference <- function(raster, crs, area) {
  size <- projected_resolution(raster, crs, area)
  if (is.null(size)) abort_validation("PREDICTOR_CRS_INCOMPATIBLE")
  columns <- c(floor(area[[1L]] / size), ceiling(area[[2L]] / size))
  rows <- c(floor(area[[3L]] / size), ceiling(area[[4L]] / size))
  terra::rast(
    nrows = diff(rows),
    ncols = diff(columns),
    xmin = columns[[1L]] * size,
    xmax = columns[[2L]] * size,
    ymin = rows[[1L]] * size,
    ymax = rows[[2L]] * size,
    crs = crs
  )
}

# Cells of the reference grid inside the area that every predictor covers.
shared_template <- function(sources) {
  crs <- target_crs(sources)
  shared <- shared_extent(sources, crs)
  if (is.null(shared)) {
    abort_validation("PREDICTORS_DO_NOT_OVERLAP", disjoint_sources(sources, crs))
  }
  reference <- sources[[reference_order(sources)[[1L]]]]$raster
  if (!same_crs(terra::crs(reference), crs)) reference <- projected_reference(reference, crs, shared)
  extent <- as.vector(terra::ext(reference))
  resolution <- terra::res(reference)
  # A cell belongs to the shared area when its middle does.
  left <- max(0, ceiling(round((shared[[1L]] - extent[[1L]]) / resolution[[1L]] - 0.5, 3)))
  right <- min(terra::ncol(reference), floor(round((shared[[2L]] - extent[[1L]]) / resolution[[1L]] + 0.5, 3)))
  top <- max(0, ceiling(round((extent[[4L]] - shared[[4L]]) / resolution[[2L]] - 0.5, 3)))
  bottom <- min(terra::nrow(reference), floor(round((extent[[4L]] - shared[[3L]]) / resolution[[2L]] + 0.5, 3)))
  if (left >= right || top >= bottom) {
    abort_validation("PREDICTORS_DO_NOT_OVERLAP", disjoint_sources(sources, crs))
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
