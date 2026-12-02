# Finds out which CRS each predictor uses when the file does not say so clearly.

# Share of locations that must hit data before a missing CRS is assumed to be EPSG:4326.
assumed_crs_hit_share <- 0.95

# What the file itself declares. terra fills in a CRS for files that have none.
raster_info <- function(path) {
  tryCatch(
    jsonlite::fromJSON(
      paste(
        utils::capture.output(sf::gdal_utils("info", path, options = c("-json", "-norat", "-noct"), quiet = FALSE)),
        collapse = "\n"
      ),
      simplifyVector = FALSE
    ),
    error = function(error) NULL
  )
}

declared_crs <- function(info) {
  wkt <- info$coordinateSystem$wkt
  if (is.null(wkt) || !nzchar(wkt)) NULL else wkt
}

# Longitude and latitude on the WGS 84 ellipsoid with a datum that was not named. A different, named
# datum is never treated as WGS 84.
has_unknown_wgs84_datum <- function(wkt) {
  source <- sub(".*SOURCECRS\\[(.*)TARGETCRS\\[.*", "\\1", gsub("[\r\n]", " ", wkt))
  grepl("GEOG(CRS|CS)\\[", source) &&
    !grepl("PROJ(CRS|CS)\\[", source) &&
    grepl("DATUM\\[\"unknown[^\"]*\"", source, ignore.case = TRUE) &&
    grepl("(ELLIPSOID|SPHEROID)\\[\"[^\"]*\", *6378137(\\.0*)?, *298\\.257223563", source)
}

is_geographic_extent <- function(raster) {
  extent <- as.vector(terra::ext(raster))
  extent[[1L]] >= -180.01 && extent[[2L]] <= 180.01 && extent[[3L]] >= -90.01 && extent[[4L]] <= 90.01
}

same_grid <- function(left, right) {
  identical(dim(left)[1:2], dim(right)[1:2]) &&
    all(abs(as.vector(terra::ext(left)) - as.vector(terra::ext(right))) < terra::res(left)[[1L]] * 0.1)
}

hit_share <- function(raster, coordinates) {
  if (is.null(coordinates) || nrow(coordinates) == 0L) return(0)
  mean(is.finite(extract_raster_values(raster, coordinates)[[1L]]))
}

# Gives every source a usable CRS and says how it was found. `coordinates` are longitude and
# latitude, or NULL when the CRS of the locations is unknown too.
resolve_crs <- function(sources, coordinates) {
  actions <- list()
  declared <- lapply(sources, function(source) declared_crs(source$info))
  known <- !vapply(declared, is.null, logical(1))
  for (index in which(known)) {
    if (!has_unknown_wgs84_datum(declared[[index]])) next
    terra::crs(sources[[index]]$raster) <- "EPSG:4326"
    sources[[index]]$assignedCrs <- TRUE
    actions <- c(actions, list(preparation_action(
      "datum-assumed",
      sprintf(
        "%s does not name its datum. It uses the WGS 84 ellipsoid, so EPSG:4326 was used.",
        sources[[index]]$name
      ),
      sources[[index]]$datasetId
    )))
  }
  problems <- list()
  for (index in which(!known)) {
    source <- sources[[index]]
    twins <- Filter(function(other) same_grid(sources[[other]]$raster, source$raster), which(known))
    definitions <- unique(vapply(twins, function(other) terra::crs(sources[[other]]$raster), character(1)))
    if (length(definitions) == 1L) {
      terra::crs(sources[[index]]$raster) <- definitions[[1L]]
      sources[[index]]$assignedCrs <- TRUE
      actions <- c(actions, list(preparation_action(
        "crs-inherited",
        sprintf(
          "%s has no CRS. Its grid is identical to %s, so %s was used.",
          source$name,
          sources[[twins[[1L]]]]$name,
          crs_label(definitions[[1L]])
        ),
        source$datasetId
      )))
      next
    }
    share <- if (is_geographic_extent(source$raster)) hit_share(source$raster, coordinates) else 0
    if (length(definitions) > 1L || share < assumed_crs_hit_share) {
      problems[[length(problems) + 1L]] <- validation_problem("PREDICTOR_CRS_UNRESOLVED", source$datasetId)
      next
    }
    terra::crs(sources[[index]]$raster) <- "EPSG:4326"
    sources[[index]]$assignedCrs <- TRUE
    actions <- c(actions, list(preparation_action(
      "crs-assumed",
      sprintf(
        "%s has no CRS. Its extent is valid longitude and latitude and %d%% of the occurrences lie on its data, so EPSG:4326 was assumed. Check the map.",
        source$name,
        floor(100 * share)
      ),
      source$datasetId
    )))
  }
  if (length(problems) > 0L) abort_problems(problems)
  list(sources = sources, actions = actions)
}

# Locations from a vector file without a CRS follow the same rule, against predictors that have one.
resolve_occurrence_crs <- function(coordinates, crs, sources, dataset_id) {
  if (!is.na(crs) && !is.na(sf::st_crs(crs))) return(list(crs = crs, actions = list()))
  plausible <- all(abs(coordinates[, 1L]) <= 180) && all(abs(coordinates[, 2L]) <= 90)
  shares <- if (plausible) {
    vapply(sources, function(source) {
      placed <- place_occurrences(coordinates, "EPSG:4326", terra::crs(source$raster))
      hit_share(source$raster, placed)
    }, numeric(1))
  } else {
    0
  }
  if (min(shares) < assumed_crs_hit_share) abort_validation("OCCURRENCE_CRS_MISSING", dataset_id)
  list(crs = "EPSG:4326", actions = list(preparation_action(
    "occurrence-crs-assumed",
    sprintf(
      "The occurrences have no CRS. They are valid longitude and latitude and at least %d%% lie on data, so EPSG:4326 was assumed. Check the map.",
      floor(100 * min(shares))
    ),
    dataset_id
  )))
}
