# `dataset_ids` names the inputs that caused the failure, so that the user can find them. `detail`
# replaces the general message for the code.
abort_validation <- function(code, dataset_ids = character(), detail = NULL) {
  abort_problems(list(validation_problem(code, dataset_ids, detail)))
}

validation_problem <- function(code, dataset_ids = character(), detail = NULL) {
  list(code = code, datasetIds = dataset_ids, detail = detail)
}

# Reports several independent problems at once. The first one gives the error its code.
abort_problems <- function(problems) {
  first <- problems[[1L]]
  stop(structure(
    list(
      message = first$code,
      call = NULL,
      code = first$code,
      datasetIds = first$datasetIds,
      detail = first$detail,
      problems = problems
    ),
    class = c("validation_error", "error", "condition")
  ))
}


normalize_coordinate <- function(value) {
  numeric_value <- suppressWarnings(as.numeric(value))
  if (identical(numeric_value, -0)) 0 else numeric_value
}

input_validation_policy <- function(configuration) {
  policy <- configuration$inputValidation
  if (is.null(policy)) {
    return(list(
      coordinatePolicy = "reject-all",
      coveragePolicy = "require-all",
      minimumCoveragePercent = 100
    ))
  }
  policy
}

normalize_species <- function(value) {
  stringi::stri_trans_nfc(gsub("\\s+", " ", trimws(value)))
}

emit_event <- function(emit, stage, percent, message) {
  emit(list(kind = "event", stage = stage, percent = percent, message = message))
}

extract_raster_values <- function(raster, coordinates) {
  extracted <- as.data.frame(terra::extract(raster, coordinates))
  layer_count <- terra::nlyr(raster)
  if (ncol(extracted) == layer_count + 1L && identical(names(extracted)[[1L]], "ID")) {
    extracted <- extracted[, -1L, drop = FALSE]
  }
  if (ncol(extracted) != layer_count) abort_validation("PREDICTOR_VALUES_INVALID")
  extracted
}

capability_map <- function(capabilities) {
  entries <- capabilities$capabilities
  if (is.null(entries) || length(entries) == 0L || length(entries) > 128L) abort_validation("R_RUNTIME_PROTOCOL_INVALID")
  keys <- vapply(entries, function(item) item$storageKey, character(1))
  urls <- vapply(entries, function(item) item$url, character(1))
  if (anyDuplicated(keys) || any(!startsWith(urls, "http"))) abort_validation("R_RUNTIME_PROTOCOL_INVALID")
  stats::setNames(urls, keys)
}

input_file_requests <- function(manifest, workspace) {
  requests <- list()
  cursor <- 0L
  for (dataset in manifest$datasets) {
    failure_code <- if (identical(dataset$dataset$kind, "occurrence")) "OCCURRENCE_FILE_UNREADABLE" else "PREDICTOR_FILE_UNREADABLE"
    for (file in dataset$files) {
      cursor <- cursor + 1L
      filename <- if (is.null(file$originalName)) "" else basename(file$originalName)
      if (!nzchar(filename) || filename %in% c(".", "..")) filename <- sprintf("input-%03d", cursor)
      if (is.null(file$declaredSha256) || !grepl("^[0-9a-fA-F]{64}$", file$declaredSha256)) {
        abort_validation(failure_code, dataset$dataset$id)
      }
      requests[[cursor]] <- list(
        datasetId = dataset$dataset$id,
        storageKey = file$storageKey,
        size = file$size,
        sha256 = tolower(file$declaredSha256),
        failureCode = failure_code,
        target = file.path(workspace, "inputs", dataset$dataset$id, filename)
      )
    }
  }
  requests
}

# Gives every requested file a verified copy in the workspace. Files already in the analysis's input
# cache are linked; the rest are downloaded four at a time, verified, and added to the cache.
fetch_input_files <- function(requests, capabilities, workspace, emit, capability_path, analysis_id) {
  urls <- capability_map(capabilities)
  cache <- open_input_cache(workspace, analysis_id)
  by_hash <- split(seq_along(requests), vapply(requests, function(item) item$sha256, character(1)))
  link_entry <- function(path, sha256) {
    all(vapply(by_hash[[sha256]], function(index) link_input(path, requests[[index]]$target), logical(1)))
  }
  # Another run may evict an entry between the check and the link; that entry is downloaded again.
  reused <- Filter(function(sha256) {
    path <- cached_input(cache, sha256, requests[[by_hash[[sha256]][[1L]]]]$size)
    !is.null(path) && link_entry(path, sha256)
  }, names(by_hash))
  missing <- setdiff(names(by_hash), reused)
  missing_bytes <- sum(vapply(missing, function(sha256) requests[[by_hash[[sha256]][[1L]]]]$size, numeric(1)))
  emit_event(emit, "downloading", 10L, if (length(missing) == 0L) {
    "Reusing input files verified earlier for this analysis."
  } else {
    sprintf(
      "Downloading %d of %d input files (%.1f MB).",
      length(missing),
      length(by_hash),
      missing_bytes / 1e6
    )
  })
  if (length(missing) > 0L) {
    sweep_input_cache(cache, reserve = missing_bytes)
    temporary <- vapply(missing, function(sha256) tempfile(sha256, tmpdir = file.path(cache$directory, "tmp")), character(1))
    on.exit(unlink(temporary, force = TRUE), add = TRUE)
    attempt <- function(hashes) {
      if (!is.null(capability_path)) {
        refreshed <- tryCatch(jsonlite::read_json(capability_path, simplifyVector = FALSE), error = function(error) NULL)
        if (!is.null(refreshed)) urls <<- capability_map(refreshed)
      }
      keys <- vapply(hashes, function(sha256) requests[[by_hash[[sha256]][[1L]]]]$storageKey, character(1))
      if (any(!keys %in% names(urls))) abort_validation("R_RUNTIME_PROTOCOL_INVALID")
      unlink(temporary[hashes], force = TRUE)
      downloaded <- download_in_parallel(unname(urls[keys]), unname(temporary[hashes]))
      verified <- vapply(seq_along(hashes), function(index) {
        sha256 <- hashes[[index]]
        downloaded[[index]] && is_verified_file(temporary[[sha256]], requests[[by_hash[[sha256]][[1L]]]]$size, sha256)
      }, logical(1))
      hashes[!verified]
    }
    # Presigned addresses can expire during a long transfer, so failures are retried once with
    # freshly read capabilities.
    failed <- attempt(missing)
    if (length(failed) > 0L) failed <- attempt(failed)
    if (length(failed) > 0L) {
      first <- requests[[by_hash[[failed[[1L]]]][[1L]]]]
      abort_validation(first$failureCode, unique(vapply(unlist(by_hash[failed]), function(index) requests[[index]]$datasetId, character(1))))
    }
    # Linking before caching means a full cache or a concurrent eviction never fails the run.
    for (sha256 in missing) {
      if (!link_entry(temporary[[sha256]], sha256)) {
        first <- requests[[by_hash[[sha256]][[1L]]]]
        abort_validation(first$failureCode, first$datasetId)
      }
      add_cached_input(cache, temporary[[sha256]], sha256)
    }
  }
  sweep_input_cache(cache)
  invisible(NULL)
}

prepare_input_files <- function(manifest, capabilities, workspace, emit, capability_path = NULL, analysis_id = NULL) {
  if (is.null(manifest$datasets)) abort_validation("R_RUNTIME_PROTOCOL_INVALID")
  capability_map(capabilities)
  all_files <- unlist(lapply(manifest$datasets, function(dataset) dataset$files), recursive = FALSE)
  aggregate_size <- sum(vapply(all_files, function(file) file$size, numeric(1)))
  if (aggregate_size > 5 * 1024^3) abort_validation("INPUT_RESOURCE_LIMIT_EXCEEDED")
  requests <- input_file_requests(manifest, workspace)
  fetch_input_files(requests, capabilities, workspace, emit, capability_path, analysis_id)
  files_by_dataset <- list()
  cursor <- 0L
  for (dataset in manifest$datasets) {
    paths <- list()
    for (file in dataset$files) {
      cursor <- cursor + 1L
      paths[[length(paths) + 1L]] <- requests[[cursor]]$target
    }
    if (identical(dataset$dataset$format, "geotiff-zip")) {
      paths <- list(extract_geotiff_archive(paths[[1L]], workspace, cursor))
    }
    files_by_dataset[[dataset$dataset$id]] <- paths
  }
  files_by_dataset
}

minimum_occurrences <- 10L

assert_enough_occurrences <- function(count, dataset_id) {
  if (count >= minimum_occurrences) return(invisible(NULL))
  abort_validation("OCCURRENCE_MINIMUM_NOT_MET", dataset_id, sprintf(
    "%s. At least %d are required.",
    if (count == 1L) "1 usable location remains" else sprintf("%d usable locations remain", count),
    minimum_occurrences
  ))
}

valid_coordinates <- function(longitude, latitude) {
  is.finite(longitude) & is.finite(latitude) &
    longitude >= -180 & longitude <= 180 &
    latitude >= -90 & latitude <= 90
}

coordinate_records <- function(longitude, latitude, species, policy, dataset_id = character()) {
  coordinates <- cbind(
    vapply(longitude, normalize_coordinate, numeric(1)),
    vapply(latitude, normalize_coordinate, numeric(1))
  )
  valid <- valid_coordinates(coordinates[, 1L], coordinates[, 2L])
  reversed <- valid_coordinates(coordinates[, 2L], coordinates[, 1L])
  if (mean(valid) < 0.5 && mean(reversed) >= 0.95) {
    abort_validation("OCCURRENCE_COORDINATES_SWAPPED", dataset_id, sprintf(
      "Latitude and longitude look swapped. %d of %d latitudes are outside -90 to 90, and the swapped values are valid. Choose the other columns in Configuration.",
      sum(!valid),
      length(valid)
    ))
  }
  if (any(!valid) && identical(policy$coordinatePolicy, "reject-all")) {
    abort_validation("OCCURRENCE_COORDINATES_INVALID", dataset_id, sprintf(
      "%d of %d locations %s invalid coordinates.",
      sum(!valid),
      length(valid),
      if (sum(!valid) == 1L) "has" else "have"
    ))
  }
  list(
    coordinates = coordinates[valid, , drop = FALSE],
    crs = "EPSG:4326",
    species = if (is.null(species)) NULL else species[valid],
    invalidCoordinateOccurrences = sum(!valid)
  )
}

vector_records <- function(shape, policy, require_crs = FALSE, wgs84 = FALSE) {
  if (is.null(shape)) abort_validation("OCCURRENCE_FILE_UNREADABLE")
  if (nrow(shape) > 500L || any(sf::st_geometry_type(shape) != "POINT")) {
    abort_validation("OCCURRENCE_GEOMETRY_INVALID")
  }
  coordinates <- sf::st_coordinates(shape)
  if (ncol(coordinates) < 2L || any(!is.finite(coordinates[, 1:2, drop = FALSE]))) {
    abort_validation("OCCURRENCE_GEOMETRY_INVALID")
  }
  coordinates <- coordinates[, 1:2, drop = FALSE]
  valid <- if (wgs84) {
    coordinates[, 1L] >= -180 & coordinates[, 1L] <= 180 &
      coordinates[, 2L] >= -90 & coordinates[, 2L] <= 90
  } else {
    rep(TRUE, nrow(coordinates))
  }
  if (any(!valid) && identical(policy$coordinatePolicy, "reject-all")) {
    abort_validation("OCCURRENCE_COORDINATES_INVALID")
  }
  shape_crs <- sf::st_crs(shape)
  list(
    coordinates = coordinates[valid, , drop = FALSE],
    crs = if (!is.na(shape_crs)) shape_crs$wkt else if (require_crs) NA_character_ else "EPSG:4326",
    species = NULL,
    invalidCoordinateOccurrences = sum(!valid)
  )
}

read_delimited_occurrences <- function(path, n_max = Inf) {
  read_table <- function(delimiter) readr::read_delim(
    path,
    delim = delimiter,
    col_types = readr::cols(.default = readr::col_character()),
    n_max = n_max,
    progress = FALSE
  )
  tryCatch(read_table(NULL), error = function(error) {
    header <- readLines(path, n = 1L, warn = FALSE)
    if (length(header) != 1L) stop(error)
    separators <- c(",", "\t", ";", "|", ":")
    field_counts <- vapply(separators, function(separator) {
      connection <- textConnection(header)
      on.exit(close(connection), add = TRUE)
      fields <- utils::count.fields(connection, sep = separator, quote = '"', comment.char = "")
      if (length(fields) != 1L || is.na(fields)) 0L else fields[[1L]]
    }, integer(1))
    best <- which.max(field_counts)
    if (field_counts[[best]] < 2L) stop(error)
    read_table(separators[[best]])
  })
}

read_occurrences <- function(dataset, files, configuration) {
  format <- dataset$dataset$format
  occurrence <- configuration$occurrence
  policy <- input_validation_policy(configuration)
  if (!identical(format, occurrence$format)) abort_validation("OCCURRENCE_FORMAT_INVALID")
  if (identical(format, "csv")) {
    table <- tryCatch(read_delimited_occurrences(files[[1L]]), error = function(error) NULL)
    if (is.null(table)) abort_validation("OCCURRENCE_FILE_UNREADABLE")
    if (ncol(table) > 100L || nrow(table) > 500L) abort_validation("INPUT_RESOURCE_LIMIT_EXCEEDED")
    longitude <- occurrence$longitudeColumn
    latitude <- occurrence$latitudeColumn
    species <- occurrence$speciesColumn
  } else if (identical(format, "xlsx")) {
    sheets <- tryCatch(readxl::excel_sheets(files[[1L]]), error = function(error) NULL)
    if (is.null(sheets) || length(sheets) > 20L || !(occurrence$worksheet %in% sheets)) abort_validation("OCCURRENCE_SCHEMA_INVALID")
    table <- tryCatch(readxl::read_excel(files[[1L]], sheet = occurrence$worksheet, col_types = "text"), error = function(error) NULL)
    if (is.null(table) || nrow(table) > 500L || ncol(table) > 100L || nrow(table) * ncol(table) > 50000L) abort_validation("INPUT_RESOURCE_LIMIT_EXCEEDED")
    longitude <- occurrence$longitudeColumn
    latitude <- occurrence$latitudeColumn
    species <- occurrence$speciesColumn
  } else if (identical(format, "geojson")) {
    shape <- tryCatch(sf::st_read(files[[1L]], quiet = TRUE), error = function(error) NULL)
    return(vector_records(shape, policy, wgs84 = TRUE))
  } else if (identical(format, "gpkg")) {
    layers <- tryCatch(sf::st_layers(files[[1L]]), error = function(error) NULL)
    if (is.null(layers)) abort_validation("OCCURRENCE_FILE_UNREADABLE")
    selected_layer <- occurrence$layer
    if (is.null(selected_layer)) {
      point_layers <-
        !is.na(layers$geomtype) &
        grepl("^POINT", layers$geomtype, ignore.case = TRUE)
      candidates <- layers$name[point_layers]
      if (length(candidates) > 1L) abort_validation("OCCURRENCE_GPKG_LAYER_AMBIGUOUS")
      if (length(candidates) != 1L) abort_validation("OCCURRENCE_GPKG_LAYER_INVALID")
      selected_layer <- candidates[[1L]]
    } else if (!(selected_layer %in% layers$name)) {
      abort_validation("OCCURRENCE_GPKG_LAYER_INVALID")
    }
    shape <- tryCatch(
      sf::st_read(files[[1L]], layer = selected_layer, quiet = TRUE),
      error = function(error) NULL
    )
    return(vector_records(shape, policy, require_crs = TRUE))
  } else if (identical(format, "shapefile")) {
    shp <- files[[which(vapply(dataset$files, function(file) identical(file$component, "shp"), logical(1)))]]
    shape <- tryCatch(sf::st_read(shp, quiet = TRUE), error = function(error) NULL)
    return(vector_records(shape, policy, require_crs = TRUE))
  } else {
    abort_validation("OCCURRENCE_FORMAT_INVALID")
  }
  names <- names(table)
  if (!(longitude %in% names) || !(latitude %in% names)) abort_validation("OCCURRENCE_SCHEMA_INVALID")
  if (any(nchar(unlist(table), type = "bytes") > 4096L, na.rm = TRUE)) abort_validation("INPUT_RESOURCE_LIMIT_EXCEEDED")
  species_values <- if (!is.null(species)) table[[species]] else NULL
  if (!is.null(species_values) && !(species %in% names)) abort_validation("OCCURRENCE_SCHEMA_INVALID")
  coordinate_records(table[[longitude]], table[[latitude]], species_values, policy, dataset$dataset$id)
}

extract_geotiff_archive <- function(path, workspace, index) {
  entries <- tryCatch(utils::unzip(path, list = TRUE), error = function(error) NULL)
  if (is.null(entries) || nrow(entries) != 1L) abort_validation("PREDICTOR_ARCHIVE_INVALID")
  name <- entries$Name[[1L]]
  if (!grepl("^[^/\\\\]+\\.(tif|tiff)$", name, ignore.case = TRUE)) {
    abort_validation("PREDICTOR_ARCHIVE_INVALID")
  }
  expanded_size <- as.numeric(entries$Length[[1L]])
  compressed_size <- as.numeric(file.info(path)$size)
  if (
    !is.finite(expanded_size) || expanded_size < 1L ||
      expanded_size > 2 * 1024^3 ||
      !is.finite(compressed_size) || compressed_size < 1L ||
      expanded_size > compressed_size * 100
  ) {
    abort_validation("PREDICTOR_ARCHIVE_LIMIT_EXCEEDED")
  }
  destination <- file.path(workspace, sprintf("archive-%03d", index))
  dir.create(destination, recursive = TRUE, showWarnings = FALSE, mode = "0700")
  extracted <- tryCatch(
    utils::unzip(path, files = name, exdir = destination, junkpaths = TRUE),
    error = function(error) NULL
  )
  target <- file.path(destination, basename(name))
  if (is.null(extracted) || !file.exists(target) || nzchar(Sys.readlink(target))) {
    abort_validation("PREDICTOR_ARCHIVE_INVALID")
  }
  if (file.info(target)$size != expanded_size) abort_validation("PREDICTOR_ARCHIVE_INVALID")
  target
}

# West, south, east and north of the file a subset was copied from, when they are plausible.
declared_original_bounds <- function(derivation) {
  bounds <- suppressWarnings(as.numeric(unlist(derivation$originalBounds)))
  if (length(bounds) != 4L || any(!is.finite(bounds)) || bounds[[1L]] >= bounds[[3L]] || bounds[[2L]] >= bounds[[4L]]) {
    return(NULL)
  }
  if (bounds[[2L]] < -90 || bounds[[4L]] > 90 || bounds[[3L]] - bounds[[1L]] > 360) {
    return(NULL)
  }
  bounds
}

open_predictor_sources <- function(datasets, files_by_dataset, predictors) {
  if (length(predictors) > 20L) abort_validation("INPUT_RESOURCE_LIMIT_EXCEEDED")
  problems <- list()
  sources <- lapply(predictors, function(predictor) {
    id <- predictor$datasetId
    dataset <- datasets[[id]]
    problem <- function(code, detail = NULL) {
      problems[[length(problems) + 1L]] <<- validation_problem(code, id, detail)
      NULL
    }
    if (is.null(dataset) || !(dataset$dataset$format %in% c("geotiff", "geotiff-zip"))) {
      return(problem("PREDICTOR_FILE_UNREADABLE"))
    }
    if (dataset$files[[1L]]$size > 2 * 1024^3) {
      return(problem("INPUT_RESOURCE_LIMIT_EXCEEDED", "The file is larger than 2 GiB. Upload a smaller or compressed GeoTIFF."))
    }
    path <- files_by_dataset[[id]][[1L]]
    raster <- tryCatch(suppressWarnings(terra::rast(path)), error = function(error) NULL)
    if (is.null(raster)) return(problem("PREDICTOR_GEOTIFF_INVALID"))
    if (terra::nlyr(raster) != 1L) {
      return(problem("PREDICTOR_LAYER_COUNT_INVALID", sprintf(
        "The file has %d bands, but each predictor must have exactly one. Save each band as its own GeoTIFF.",
        terra::nlyr(raster)
      )))
    }
    list(
      datasetId = id,
      name = dataset$files[[1L]]$originalName %||% predictor$variableName,
      path = path,
      raster = raster,
      info = raster_info(path),
      type = predictor$type,
      sha256 = dataset$files[[1L]]$declaredSha256,
      originalBounds = declared_original_bounds(dataset$files[[1L]]$derivation)
    )
  })
  if (length(problems) > 0L) abort_problems(problems)
  sources
}

# Locations that lie outside the predictors but fit them with the axes exchanged. Locations inside
# the predictors but without data are a coverage problem instead.
assert_coordinate_order <- function(sources, coordinates, crs, dataset_id) {
  if (!same_crs(crs, "EPSG:4326")) return(invisible(NULL))
  smallest_share <- function(points, measure) {
    min(vapply(sources, function(source) {
      measure(source$raster, place_occurrences(points, "EPSG:4326", terra::crs(source$raster)))
    }, numeric(1)))
  }
  within <- function(raster, points) {
    extent <- as.vector(terra::ext(raster))
    inside <- points[, 1L] >= extent[[1L]] & points[, 1L] <= extent[[2L]] &
      points[, 2L] >= extent[[3L]] & points[, 2L] <= extent[[4L]]
    mean(inside %in% TRUE)
  }
  if (smallest_share(coordinates, within) >= 0.2) return(invisible(NULL))
  exchanged <- coordinates[, 2:1, drop = FALSE]
  if (mean(valid_coordinates(exchanged[, 1L], exchanged[, 2L])) < 0.8) return(invisible(NULL))
  reversed <- smallest_share(exchanged, hit_share)
  if (reversed < 0.8) return(invisible(NULL))
  abort_validation("OCCURRENCE_COORDINATES_SWAPPED", dataset_id, sprintf(
    "Latitude and longitude look swapped. %d%% of the locations would lie on the predictors with the columns exchanged. Choose the other columns in Configuration.",
    floor(100 * reversed)
  ))
}

validate_predictors <- function(datasets, files_by_dataset, configuration, occurrence_crs, coordinates, workspace, occurrence_id = character(), stack_cache = NULL) {
  predictors <- configuration$predictors
  policy <- input_validation_policy(configuration)
  sources <- open_predictor_sources(datasets, files_by_dataset, predictors)
  known <- !is.na(occurrence_crs) && !is.na(sf::st_crs(occurrence_crs))
  geographic <- if (known) place_occurrences(coordinates, occurrence_crs, "EPSG:4326") else NULL
  predictor_crs <- resolve_crs(sources, geographic)
  locations <- resolve_occurrence_crs(coordinates, occurrence_crs, predictor_crs$sources, occurrence_id)
  assert_coordinate_order(predictor_crs$sources, coordinates, locations$crs, occurrence_id)
  prepared <- prepare_stack(
    predictor_crs$sources,
    configuration,
    coordinates,
    locations$crs,
    workspace,
    c(predictor_crs$actions, locations$actions),
    stack_cache
  )
  occurrence_values <- extract_raster_values(prepared$stack, prepared$coordinates)
  coverage <- rowSums(is.finite(as.matrix(occurrence_values))) == length(predictors)
  if (any(!coverage) && identical(policy$coveragePolicy, "require-all")) {
    abort_validation("PREDICTOR_COVERAGE_INSUFFICIENT", occurrence_id, sprintf(
      "%d of %d locations %s no data in at least one predictor.",
      sum(!coverage),
      length(coverage),
      if (sum(!coverage) == 1L) "has" else "have"
    ))
  }
  coverage_percent <- if (length(coverage) == 0L) 0 else 100 * mean(coverage)
  if (
    identical(policy$coveragePolicy, "exclude-uncovered") &&
      coverage_percent < policy$minimumCoveragePercent
  ) {
    abort_validation("OCCURRENCE_COVERAGE_THRESHOLD_NOT_MET", occurrence_id, sprintf(
      "%s%% of the locations have data in every predictor. At least %s%% is required.",
      format(round(coverage_percent, 1)),
      format(policy$minimumCoveragePercent)
    ))
  }
  if (!any(coverage)) abort_validation("PREDICTOR_COVERAGE_INSUFFICIENT")
  for (index in seq_along(predictors)) {
    predictor <- predictors[[index]]
    values <- occurrence_values[[index]][coverage]
    if (identical(predictor$type, "categorical")) {
      if (any(values != floor(values)) || length(unique(values)) < 2L || length(unique(values)) > 256L) {
        abort_validation("PREDICTOR_CATEGORICAL_INVALID", predictor$datasetId)
      }
    }
  }
  background_point_count <- configuration$background$pointCount
  if (!is.null(background_point_count) && prepared$validCells < background_point_count) {
    if (prepared$validCells < minimum_background_points) {
      abort_validation("BACKGROUND_CAPACITY_INSUFFICIENT")
    }
    prepared$backgroundPoints <- as.integer(prepared$validCells)
    prepared$actions <- c(prepared$actions, list(preparation_action(
      "background-points-reduced",
      sprintf(
        "The background sample uses all %s valid cells instead of %s points.",
        format(prepared$validCells, big.mark = ","),
        format(background_point_count, big.mark = ",", scientific = FALSE)
      )
    )))
  }
  prepared$coverage <- coverage
  prepared$coveragePercent <- coverage_percent
  prepared
}

validate_run <- function(request, capabilities, workspace, emit, capability_path = NULL) {
  configuration <- request$configuration
  manifest <- request$inputManifest
  if (is.null(configuration) || is.null(manifest$datasets)) abort_validation("R_RUNTIME_PROTOCOL_INVALID")
  files_by_dataset <- prepare_input_files(manifest, capabilities, workspace, emit, capability_path, request$analysisId)
  occurrence <- Filter(function(dataset) identical(dataset$dataset$kind, "occurrence"), manifest$datasets)
  if (length(occurrence) != 1L) abort_validation("OCCURRENCE_FORMAT_INVALID")
  emit_event(emit, "parsing", 35L, "Parsing occurrence records.")
  records <- read_occurrences(occurrence[[1L]], files_by_dataset[[occurrence[[1L]]$dataset$id]], configuration)
  if (!is.null(records$species)) {
    expected <- tolower(normalize_species(configuration$speciesName))
    observed <- vapply(records$species, function(value) tolower(normalize_species(value)), character(1))
    if (any(observed != "" & observed != expected)) abort_validation("OCCURRENCE_SPECIES_INVALID")
  }
  unique_rows <- !duplicated(data.frame(x = records$coordinates[, 1L], y = records$coordinates[, 2L]))
  coordinates <- records$coordinates[unique_rows, , drop = FALSE]
  assert_enough_occurrences(nrow(coordinates), occurrence[[1L]]$dataset$id)
  if (identical(configuration$validation$method, "train-test-split")) {
    evaluation <- floor(nrow(coordinates) * configuration$validation$testFraction)
    if (evaluation < 2L || nrow(coordinates) - evaluation < 2L) abort_validation("OCCURRENCE_PARTITION_INVALID")
  } else if (nrow(coordinates) < 2L * configuration$validation$folds) {
    abort_validation("OCCURRENCE_PARTITION_INVALID")
  }
  emit_event(emit, "validating", 60L, "Validating selected predictor rasters.")
  datasets <- stats::setNames(manifest$datasets, vapply(manifest$datasets, function(dataset) dataset$dataset$id, character(1)))
  cache <- open_input_cache(workspace, request$analysisId)
  stack_cache <- if (cache$shared) list(cache = cache, policyVersion = request$policyVersion) else NULL
  prepared <- validate_predictors(datasets, files_by_dataset, configuration, records$crs, coordinates, workspace, occurrence[[1L]]$dataset$id, stack_cache)
  coverage <- prepared$coverage
  coordinates <- prepared$coordinates[coverage, , drop = FALSE]
  assert_enough_occurrences(nrow(coordinates), occurrence[[1L]]$dataset$id)
  if (identical(configuration$validation$method, "train-test-split")) {
    evaluation <- floor(nrow(coordinates) * configuration$validation$testFraction)
    if (evaluation < 2L || nrow(coordinates) - evaluation < 2L) abort_validation("OCCURRENCE_PARTITION_INVALID")
  } else if (nrow(coordinates) < 2L * configuration$validation$folds) {
    abort_validation("OCCURRENCE_PARTITION_INVALID")
  }
  if (!is.null(prepared$backgroundPoints)) {
    configuration$background$pointCount <- prepared$backgroundPoints
  }
  emit_event(emit, "validating", 90L, "Scientific input validation completed.")
  summary <- list(acceptedOccurrences = nrow(coordinates), deduplicatedOccurrences = sum(!unique_rows), invalidCoordinateOccurrences = records$invalidCoordinateOccurrences, uncoveredOccurrences = sum(!coverage), coveragePercent = prepared$coveragePercent, selectedPredictors = length(configuration$predictors), validatedAt = format(Sys.time(), "%Y-%m-%dT%H:%M:%OS3Z", tz = "UTC"))
  list(
    summary = summary,
    preparation = preparation_report(
      prepared$stack,
      prepared$area$strategy,
      prepared$validCells,
      c(prepared$actions, occurrence_actions(summary, occurrence[[1L]]$dataset$id)),
      buffer_km = prepared$area$bufferKm,
      factor = prepared$factor
    ),
    predictorAdvice = predictor_advice(prepared$stack, configuration$predictors),
    coordinates = coordinates,
    occurrenceCrs = prepared$crs,
    rasters = prepared$rasters,
    stack = prepared$stack,
    configuration = configuration,
    configurationFingerprint = request$configurationFingerprint,
    inputFingerprint = request$inputFingerprint
  )
}
