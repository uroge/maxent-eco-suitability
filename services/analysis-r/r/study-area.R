# Chooses the area that background points and predictions cover.

study_area_buffer <- list(fraction = 0.25, minimumKm = 100, maximumKm = 500)

# The automatic area is used only when it is smaller than this share of the predictor area.
automatic_area_share <- 0.5

# Beyond this span a local projection is too distorted, so the whole shared area is used.
maximum_hull_km <- 12000

# Hull of the locations and its longest side, in a projection centred on the locations.
occurrence_hull <- function(coordinates, crs) {
  points <- sf::st_as_sf(
    data.frame(x = coordinates[, 1L], y = coordinates[, 2L]),
    coords = c("x", "y"),
    crs = crs
  )
  geographic <- sf::st_coordinates(sf::st_transform(points, 4326))
  longitude <- geographic[, 1L] * pi / 180
  latitude <- geographic[, 2L] * pi / 180
  # The mean of unit vectors is correct on both sides of the antimeridian.
  x <- mean(cos(latitude) * cos(longitude))
  y <- mean(cos(latitude) * sin(longitude))
  z <- mean(sin(latitude))
  local <- sprintf(
    "+proj=aeqd +lat_0=%.9f +lon_0=%.9f +datum=WGS84 +units=m",
    atan2(z, sqrt(x^2 + y^2)) * 180 / pi,
    atan2(y, x) * 180 / pi
  )
  projected <- suppressWarnings(sf::st_coordinates(sf::st_transform(points, local)))
  if (any(!is.finite(projected))) return(NULL)
  list(
    hull = sf::st_convex_hull(sf::st_combine(sf::st_as_sf(
      data.frame(x = projected[, 1L], y = projected[, 2L]),
      coords = c("x", "y"),
      crs = local
    ))),
    longitude = atan2(y, x) * 180 / pi,
    spanKm = if (nrow(projected) > 1L) max(stats::dist(projected)) / 1000 else 0
  )
}

automatic_buffer_km <- function(span_km) {
  min(
    study_area_buffer$maximumKm,
    max(study_area_buffer$minimumKm, study_area_buffer$fraction * span_km)
  )
}

# Moves a polygon with continuous longitudes into -180 to 180, splitting it at the antimeridian.
split_at_antimeridian <- function(area) {
  world <- sf::st_as_sfc(sf::st_bbox(c(xmin = -180, ymin = -90, xmax = 180, ymax = 90), crs = sf::NA_crs_))
  area <- sf::st_set_crs(area, NA)
  parts <- lapply(c(-360, 0, 360), function(shift) sf::st_intersection(area + c(shift, 0), world))
  parts <- do.call(c, parts)
  sf::st_set_crs(sf::st_combine(parts[!sf::st_is_empty(parts)]), 4326)
}

# Buffered hull in the CRS of the grid, or NULL when it cannot be placed there.
study_area_polygon <- function(hull, buffer_km, crs) {
  # The work below is planar, in a local projection or in plain longitude and latitude.
  spherical <- sf::sf_use_s2()
  suppressMessages(sf::sf_use_s2(FALSE))
  on.exit(suppressMessages(sf::sf_use_s2(spherical)), add = TRUE)
  tryCatch({
    area <- sf::st_buffer(hull$hull, buffer_km * 1000, nQuadSegs = 32L)
    poles <- sf::st_transform(
      sf::st_as_sf(data.frame(x = c(0, 0), y = c(-90, 90)), coords = c("x", "y"), crs = 4326),
      sf::st_crs(area)
    )
    # A pole has no single longitude, so the area around it cannot be drawn as a simple polygon.
    if (any(lengths(sf::st_intersects(poles, area)) > 0L)) return(NULL)
    area <- sf::st_segmentize(area, max(1000, buffer_km * 20))
    target <- sf::st_crs(crs)
    area <- if (sf::st_is_longlat(target)) {
      continuous <- sf::st_transform(
        area,
        sprintf("+proj=longlat +datum=WGS84 +lon_wrap=%.9f +no_defs", hull$longitude)
      )
      sf::st_set_crs(split_at_antimeridian(sf::st_geometry(continuous)), target)
    } else {
      sf::st_geometry(sf::st_transform(area, target))
    }
    if (any(sf::st_is_empty(area)) || any(!is.finite(sf::st_bbox(area)))) return(NULL)
    terra::vect(sf::st_sf(geometry = area))
  }, error = function(error) NULL)
}

# Share of the template that the polygon covers, weighted by cell area.
polygon_share <- function(polygon, template) {
  scale <- max(1, max(dim(template)[1:2]) / 720)
  coarse <- terra::rast(
    terra::ext(template),
    nrows = max(1L, ceiling(terra::nrow(template) / scale)),
    ncols = max(1L, ceiling(terra::ncol(template) / scale)),
    crs = terra::crs(template)
  )
  covered <- terra::rasterize(polygon, coarse, field = 1, background = 0, touches = TRUE)
  weights <- if (terra::is.lonlat(coarse, perhaps = TRUE, warn = FALSE)) {
    terra::cellSize(coarse, unit = "km")
  } else {
    terra::init(coarse, 1)
  }
  totals <- terra::global(c(covered * weights, weights), "sum", na.rm = TRUE)[[1L]]
  totals[[1L]] / totals[[2L]]
}

# The area that the automatic study area is compared with. A predictor uploaded as a subset of a
# larger file declares the original's bounds, so the decision is the same as for the original.
# The declared bounds only affect that decision; every cell still comes from the uploaded file.
share_reference <- function(sources, template) {
  declared <- Filter(Negate(is.null), lapply(sources, `[[`, "originalBounds"))
  if (length(declared) == 0L || !terra::is.lonlat(template, perhaps = TRUE, warn = FALSE)) {
    return(template)
  }
  bounds <- lapply(sources, function(source) {
    if (!is.null(source$originalBounds)) {
      return(source$originalBounds)
    }
    extent <- as.vector(terra::ext(source$raster))
    extent[c(1L, 3L, 2L, 4L)]
  })
  west <- max(vapply(bounds, `[[`, numeric(1), 1L))
  south <- max(vapply(bounds, `[[`, numeric(1), 2L))
  east <- min(vapply(bounds, `[[`, numeric(1), 3L))
  north <- min(vapply(bounds, `[[`, numeric(1), 4L))
  if (!(west < east && south < north)) {
    return(template)
  }
  terra::rast(
    terra::ext(west, east, max(-90, south), min(90, north)),
    resolution = terra::res(template),
    crs = terra::crs(template)
  )
}

# Returns the buffer and polygon to apply, or no polygon when the whole template is used.
resolve_study_area <- function(configuration, coordinates, crs, template, reference = template) {
  requested <- configuration$studyArea
  strategy <- requested$strategy %||% "predictor-intersection"
  whole <- list(strategy = strategy, bufferKm = NULL, polygon = NULL)
  if (identical(strategy, "predictor-intersection")) return(whole)
  hull <- occurrence_hull(coordinates, crs)
  if (is.null(hull) || hull$spanKm > maximum_hull_km) {
    if (identical(strategy, "automatic")) return(whole)
    abort_validation("STUDY_AREA_UNSUPPORTED")
  }
  buffer_km <- if (identical(strategy, "automatic")) {
    automatic_buffer_km(hull$spanKm)
  } else {
    as.numeric(requested$bufferKm)
  }
  polygon <- study_area_polygon(hull, buffer_km, terra::crs(template))
  if (is.null(polygon)) {
    if (identical(strategy, "automatic")) return(whole)
    abort_validation("STUDY_AREA_UNSUPPORTED")
  }
  if (identical(strategy, "automatic") && polygon_share(polygon, reference) >= automatic_area_share) {
    return(whole)
  }
  list(strategy = strategy, bufferKm = buffer_km, polygon = polygon)
}

# Columns and rows of the template that contain the polygon, or NULL when they do not overlap.
study_area_window <- function(template, polygon) {
  columns <- terra::ncol(template)
  rows <- terra::nrow(template)
  if (is.null(polygon)) return(list(column = 0L, row = 0L, columns = columns, rows = rows))
  area <- as.vector(terra::ext(polygon))
  extent <- as.vector(terra::ext(template))
  resolution <- terra::res(template)
  # Rounding first keeps edges that already lie on a cell boundary in place.
  left <- floor(round((area[[1L]] - extent[[1L]]) / resolution[[1L]], 6))
  right <- ceiling(round((area[[2L]] - extent[[1L]]) / resolution[[1L]], 6))
  top <- floor(round((extent[[4L]] - area[[4L]]) / resolution[[2L]], 6))
  bottom <- ceiling(round((extent[[4L]] - area[[3L]]) / resolution[[2L]], 6))
  left <- max(0, left)
  top <- max(0, top)
  right <- min(columns, right)
  bottom <- min(rows, bottom)
  if (left >= right || top >= bottom) return(NULL)
  list(
    column = as.integer(left),
    row = as.integer(top),
    columns = as.integer(right - left),
    rows = as.integer(bottom - top)
  )
}
