normalized_raster_unit <- function(raster) {
  value <- tryCatch(as.character(terra::units(raster)), error = function(error) "")
  value <- if (length(value) == 0L) "" else tolower(trimws(value[[1L]]))
  if (value %in% c("m", "metre", "metres", "meter", "meters")) "metre" else NULL
}

# Counts and extremes in one pass over the blocks instead of one pass for each statistic.
raster_value_summary <- function(raster) {
  summary <- tryCatch({
    blocks <- terra::blocks(raster)
    terra::readStart(raster)
    on.exit(terra::readStop(raster), add = TRUE)
    totals <- c(finite = 0, valid = 0, minimum = Inf, maximum = -Inf)
    for (block in seq_len(blocks$n)) {
      values <- terra::readValues(raster, row = blocks$row[[block]], nrows = blocks$nrows[[block]])
      present <- values[!is.na(values)]
      if (length(present) > 0L) {
        totals[["finite"]] <- totals[["finite"]] + sum(is.finite(present))
        totals[["valid"]] <- totals[["valid"]] + length(present)
        totals[["minimum"]] <- min(totals[["minimum"]], present)
        totals[["maximum"]] <- max(totals[["maximum"]], present)
      }
    }
    totals
  }, error = function(error) c(finite = NA_real_, valid = NA_real_, minimum = NA_real_, maximum = NA_real_))
  if (!isTRUE(summary[["valid"]] > 0)) {
    summary[c("minimum", "maximum")] <- NA_real_
  }
  finite <- unname(summary[["finite"]])
  valid <- unname(summary[["valid"]])
  list(
    finite = finite,
    valid = valid,
    minimum = unname(summary[["minimum"]]),
    maximum = unname(summary[["maximum"]]),
    allFinite = is.finite(finite) && is.finite(valid) && finite > 0 && finite == valid
  )
}

gdal_environment <- function() {
  c("current", GDAL_CACHEMAX = "128", GDAL_NUM_THREADS = "1", GDAL_PAM_ENABLED = "NO")
}

# Runs GDAL commands two at a time, which matches the runtime's CPU limit.
# `abort` reports a failed job; it receives the failure code and the job's dataset ID.
run_gdal <- function(jobs, failure_code = "PREDICTOR_FILE_UNREADABLE", abort = abort_validation) {
  pending <- seq_along(jobs)
  running <- list()
  on.exit(for (job in running) job$process$kill(), add = TRUE)
  while (length(pending) > 0L || length(running) > 0L) {
    while (length(pending) > 0L && length(running) < 2L) {
      job <- jobs[[pending[[1L]]]]
      pending <- pending[-1L]
      process <- processx::process$new(
        job$command,
        job$arguments,
        stdout = NULL,
        stderr = NULL,
        env = gdal_environment(),
        cleanup_tree = TRUE
      )
      running[[length(running) + 1L]] <- list(process = process, job = job)
    }
    running[[1L]]$process$wait(20)
    finished <- vapply(running, function(item) !item$process$is_alive(), logical(1))
    for (item in running[finished]) {
      if (!identical(item$process$get_exit_status(), 0L) || !file.exists(item$job$target)) {
        abort(failure_code, item$job$datasetId)
      }
    }
    running <- running[!finished]
  }
}

# West, south, east, and north in EPSG:4326, or NULL when the raster cannot be placed.
geographic_bounds <- function(raster) {
  extent <- terra::ext(raster)
  if (!isTRUE(sf::st_crs(terra::crs(raster)) == sf::st_crs(4326))) {
    extent <- tryCatch(
      terra::ext(terra::project(
        terra::densify(terra::as.polygons(extent, crs = terra::crs(raster)), max(terra::res(raster)) * 8),
        "EPSG:4326"
      )),
      error = function(error) NULL
    )
    if (is.null(extent)) return(NULL)
  }
  values <- as.vector(extent)
  bounds <- c(
    max(-180, values[[1L]]),
    max(-90, values[[3L]]),
    min(180, values[[2L]]),
    min(90, values[[4L]])
  )
  if (any(!is.finite(bounds)) || bounds[[1L]] >= bounds[[3L]] || bounds[[2L]] >= bounds[[4L]]) {
    return(NULL)
  }
  unname(as.list(bounds))
}

gdal_cog_info <- function(path) {
  output <- tryCatch(
    system2("gdalinfo", c("-json", path), stdout = TRUE, stderr = TRUE),
    error = function(error) character()
  )
  status <- attr(output, "status")
  if (length(output) == 0L || (!is.null(status) && status != 0L)) {
    abort_model("MODEL_ARTIFACT_GENERATION_FAILED")
  }
  tryCatch(
    jsonlite::fromJSON(paste(output, collapse = "\n"), simplifyVector = FALSE),
    error = function(error) abort_model("MODEL_ARTIFACT_GENERATION_FAILED")
  )
}

verify_cog <- function(path, minimum = -Inf, maximum = Inf) {
  info <- gdal_cog_info(path)
  raster <- tryCatch(terra::rast(path), error = function(error) NULL)
  if (is.null(raster) || terra::nlyr(raster) != 1L) {
    abort_model("MODEL_ARTIFACT_GENERATION_FAILED")
  }
  band <- info$bands[[1L]]
  image_structure <- info$metadata$IMAGE_STRUCTURE
  crs <- terra::crs(raster)
  extent <- as.vector(terra::ext(raster))
  resolution <- terra::res(raster)
  values <- raster_value_summary(raster)
  overview_count <- length(band$overviews %||% list())
  nodata <- suppressWarnings(as.numeric(band$noDataValue %||% NA_real_))
  compression <- as.character(image_structure$COMPRESSION %||% "")
  layout <- as.character(image_structure$LAYOUT %||% "")
  if (
    !identical(layout, "COG") || overview_count < 1L || compression == "" ||
      !is.finite(nodata) || identical(crs, "") || length(extent) != 4L ||
      any(!is.finite(extent)) || length(resolution) != 2L ||
      any(!is.finite(resolution)) || any(resolution <= 0) ||
      !values$allFinite || values$minimum < minimum || values$maximum > maximum
  ) {
    abort_model("MODEL_ARTIFACT_GENERATION_FAILED")
  }
  receipt <- list(
    cog = TRUE,
    overviewCount = overview_count,
    compression = compression,
    nodata = nodata,
    crs = crs,
    bounds = unname(as.list(extent[c(1L, 3L, 2L, 4L)])),
    resolution = unname(as.list(resolution)),
    width = terra::ncol(raster),
    height = terra::nrow(raster),
    dataType = as.character(terra::datatype(raster)[[1L]]),
    finiteValueCount = as.integer(values$finite),
    minimum = values$minimum,
    maximum = values$maximum
  )
  receipt$geographicBounds <- geographic_bounds(raster)
  receipt
}

# Writes the raster with its NoData value, ready for conversion to a COG.
write_cog_source <- function(raster, path, datatype, nodata) {
  dir.create(dirname(path), recursive = TRUE, showWarnings = FALSE, mode = "0700")
  source <- tempfile("cog-source-", tmpdir = dirname(path), fileext = ".tif")
  tryCatch(
    terra::writeRaster(
      raster,
      source,
      overwrite = TRUE,
      datatype = if (identical(datatype, "Float32")) "FLT4S" else "INT1U",
      NAflag = nodata,
      gdal = c("COMPRESS=DEFLATE", "TILED=YES")
    ),
    error = function(error) abort_model("MODEL_ARTIFACT_GENERATION_FAILED")
  )
  source
}

cog_job <- function(raster, source, path, datatype, nodata, resampling, dataset_id = character()) {
  overview_count <- max(
    1L,
    as.integer(ceiling(log2(max(terra::ncol(raster), terra::nrow(raster)) / 256)))
  )
  unlink(path, force = TRUE)
  list(
    command = "gdal_translate",
    arguments = c(
      "-q", "-of", "COG", "-ot", datatype,
      "-a_nodata", as.character(nodata),
      "-co", "COMPRESS=DEFLATE",
      "-co", paste0("OVERVIEW_COUNT=", overview_count),
      "-co", paste0("RESAMPLING=", resampling),
      source, path
    ),
    target = path,
    datasetId = dataset_id
  )
}

abort_artifact <- function(code, dataset_id) {
  abort_model("MODEL_ARTIFACT_GENERATION_FAILED")
}

write_verified_cog <- function(raster, path, datatype, nodata, resampling, minimum = -Inf, maximum = Inf) {
  source <- write_cog_source(raster, path, datatype, nodata)
  on.exit(unlink(source, force = TRUE), add = TRUE)
  run_gdal(list(cog_job(raster, source, path, datatype, nodata, resampling)), "MODEL_ARTIFACT_GENERATION_FAILED", abort_artifact)
  verify_cog(path, minimum, maximum)
}

dem_validation <- function(source, receipt) {
  data_type <- as.character(terra::datatype(source)[[1L]])
  data_type_valid <- data_type %in% c(
    "INT1U", "INT1S", "INT2U", "INT2S", "INT4U", "INT4S", "FLT4S", "FLT8S"
  )
  unit <- normalized_raster_unit(source)
  resolution_valid <- all(is.finite(terra::res(source))) && all(terra::res(source) > 0)
  values <- raster_value_summary(source)
  finite_values_valid <- isTRUE(values$allFinite)
  range_valid <- finite_values_valid && values$minimum >= -10000 && values$maximum <= 1667721.5
  crs_transformable <- tryCatch({
    bounds <- unlist(receipt$bounds, use.names = FALSE)
    corners <- sf::st_sfc(
      sf::st_multipoint(matrix(
        c(
          bounds[[1L]], bounds[[2L]],
          bounds[[1L]], bounds[[4L]],
          bounds[[3L]], bounds[[2L]],
          bounds[[3L]], bounds[[4L]]
        ),
        ncol = 2L,
        byrow = TRUE
      )),
      crs = terra::crs(source)
    )
    transformed <- sf::st_transform(corners, 4326)
    all(is.finite(sf::st_coordinates(transformed)))
  }, error = function(error) FALSE)
  reason <- if (!data_type_valid) {
    "The selected raster has an unsupported elevation data type."
  } else if (is.null(unit)) {
    "The selected raster does not declare elevation units in metres."
  } else if (!crs_transformable) {
    "The selected raster CRS cannot be transformed for terrain rendering."
  } else if (!resolution_valid) {
    "The selected raster has an invalid resolution."
  } else if (!finite_values_valid) {
    "The selected raster contains non-finite elevation values."
  } else if (!range_valid) {
    "The selected raster exceeds the supported TerrainRGB elevation range."
  } else {
    NULL
  }
  list(
    eligible = is.null(reason),
    reason = reason,
    sourceDataType = data_type,
    dataTypeValid = data_type_valid,
    unit = unit,
    crsTransformable = crs_transformable,
    resolutionValid = resolution_valid,
    finiteValuesValid = finite_values_valid,
    rangeValid = range_valid
  )
}

# Writes every predictor's COG source first, converts them two at a time, then verifies each.
create_predictor_map_assets <- function(validated, workspace) {
  directory <- file.path(workspace, "map-assets")
  terrain_dataset <- validated$configuration$visualization$terrain$datasetId %||% NULL
  predictors <- validated$configuration$predictors
  paths <- file.path(directory, paste0(vapply(predictors, `[[`, character(1), "datasetId"), ".tif"))
  sources <- character()
  on.exit(unlink(sources, force = TRUE), add = TRUE)
  jobs <- lapply(seq_along(predictors), function(index) {
    source <- write_cog_source(validated$rasters[[index]], paths[[index]], "Float32", -3.4e38)
    sources[[index]] <<- source
    cog_job(
      validated$rasters[[index]],
      source,
      paths[[index]],
      "Float32",
      -3.4e38,
      if (identical(predictors[[index]]$type, "categorical")) "NEAREST" else "AVERAGE",
      predictors[[index]]$datasetId
    )
  })
  run_gdal(jobs, "MODEL_ARTIFACT_GENERATION_FAILED", abort_artifact)
  assets <- lapply(seq_along(predictors), function(index) {
    predictor <- predictors[[index]]
    source <- validated$rasters[[index]]
    path <- paths[[index]]
    receipt <- verify_cog(path)
    dem <- if (identical(terrain_dataset, predictor$datasetId) && identical(predictor$type, "continuous")) {
      dem_validation(source, receipt)
    } else {
      NULL
    }
    list(
      datasetId = predictor$datasetId,
      filename = basename(path),
      size = as.numeric(file.info(path)$size),
      sha256 = digest::digest(file = path, algo = "sha256", serialize = FALSE),
      raster = receipt,
      dem = dem
    )
  })
  jsonlite::write_json(assets, file.path(workspace, "map-assets.json"), auto_unbox = TRUE, null = "null")
  assets
}
