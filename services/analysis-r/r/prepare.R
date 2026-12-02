# Describes how inputs were turned into the data that the model uses.

preparation_action <- function(code, message, dataset_ids = character(), changes_values = FALSE) {
  list(
    code = code,
    datasetIds = as.list(unname(dataset_ids)),
    message = substr(message, 1L, 512L),
    changesValues = changes_values
  )
}

plural <- function(count, singular, multiple = paste0(singular, "s")) {
  sprintf("%s %s", format(count, big.mark = ",", scientific = FALSE), if (count == 1) singular else multiple)
}

preparation_report <- function(raster, strategy, valid_cells, actions, buffer_km = NULL, factor = 1L) {
  resolution <- terra::res(raster)
  list(
    studyArea = list(
      strategy = strategy,
      bufferKm = buffer_km,
      geographicBounds = geographic_bounds(raster),
      validCells = valid_cells
    ),
    grid = list(
      crs = profile_crs(terra::crs(raster)),
      width = terra::ncol(raster),
      height = terra::nrow(raster),
      resolution = unname(as.list(resolution[1:2]))
    ),
    coarseningFactor = as.integer(factor),
    actions = actions
  )
}

occurrence_actions <- function(summary, dataset_id) {
  counts <- list(
    list(
      code = "duplicate-occurrences-removed",
      count = summary$deduplicatedOccurrences,
      reason = "with the same coordinates as another was removed"
    ),
    list(
      code = "invalid-occurrences-excluded",
      count = summary$invalidCoordinateOccurrences,
      reason = "with invalid coordinates was excluded"
    ),
    list(
      code = "uncovered-occurrences-excluded",
      count = summary$uncoveredOccurrences,
      reason = "without data in every predictor was excluded"
    )
  )
  lapply(Filter(function(item) item$count > 0, counts), function(item) {
    reason <- if (item$count == 1) item$reason else sub(" was ", " were ", item$reason, fixed = TRUE)
    preparation_action(
      item$code,
      sprintf("%s %s.", plural(item$count, "occurrence"), reason),
      dataset_id
    )
  })
}

maximum_grid_cells <- 4e6

maximum_grid_values <- 60e6

maximum_coarsening_factor <- 64L

minimum_background_points <- 1000L

# Smallest factor that fits the grid into both budgets, or NULL when none does.
coarsening_factor <- function(columns, rows, layers) {
  fits <- function(factor) {
    cells <- ceiling(columns / factor) * ceiling(rows / factor)
    cells <= maximum_grid_cells && cells * layers <= maximum_grid_values
  }
  for (factor in seq_len(maximum_coarsening_factor)) {
    if (fits(factor)) return(factor)
  }
  NULL
}

# Copies exact cells, so values, data types, and NoData stay as they are in the source.
crop_job <- function(source, target, window) {
  list(
    command = "gdal_translate",
    arguments = c(
      "-q",
      "-of", "GTiff",
      "-co", "TILED=YES",
      "-co", "BIGTIFF=IF_SAFER",
      if (isTRUE(source$assignedCrs)) c("-a_srs", terra::crs(source$raster)) else character(),
      "-srcwin", window$column, window$row, window$columns, window$rows,
      source$path,
      target
    ),
    target = target,
    datasetId = source$datasetId
  )
}

# Float sources without a declared NoData value can still mark missing cells with NaN. A declared
# value must not be replaced.
source_nodata_arguments <- function(source) {
  if (!startsWith(terra::datatype(source$raster)[[1L]], "FLT")) return(character())
  if (is.null(source$info) || !is.null(source$info$bands[[1L]]$noDataValue)) character() else c("-srcnodata", "nan")
}

# Places one predictor on the grid. Cells at an edge use the source cells they have. Overviews are
# ignored because their method is unknown.
warp_job <- function(source, grid, target) {
  extent <- as.vector(terra::ext(grid))
  number <- function(value) format(value, digits = 17, scientific = FALSE, trim = TRUE)
  list(
    command = "gdalwarp",
    arguments = c(
      "-q",
      "-of", "GTiff",
      "-co", "TILED=YES",
      "-co", "BIGTIFF=IF_SAFER",
      "-ovr", "NONE",
      "-wm", "128",
      "-s_srs", terra::crs(source$raster),
      "-t_srs", terra::crs(grid),
      "-te", number(extent[[1L]]), number(extent[[3L]]), number(extent[[2L]]), number(extent[[4L]]),
      "-ts", terra::ncol(grid), terra::nrow(grid),
      "-r", resampling_method(source, grid),
      "-ot", "Float32",
      "-wt", "Float32",
      "-dstnodata", "nan",
      source_nodata_arguments(source),
      source$path,
      target
    ),
    target = target,
    datasetId = source$datasetId
  )
}

# Copies the predictor's own cells when they coincide with the grid.
placement_job <- function(source, grid, target) {
  if (!is_aligned(source$raster, grid)) return(warp_job(source, grid, target))
  offset <- round(-corner_offset(source$raster, grid))
  window <- list(
    column = offset[[1L]],
    row = offset[[2L]],
    columns = terra::ncol(grid),
    rows = terra::nrow(grid)
  )
  crop_job(source, target, window)
}

# Short name of a CRS for messages.
crs_label <- function(crs) {
  reference <- sf::st_crs(crs)
  if (!is.na(reference$epsg)) return(sprintf("EPSG:%d", reference$epsg))
  name <- reference$Name
  if (is.null(name) || is.na(name) || !nzchar(name)) "a custom CRS" else substr(name, 1L, 60L)
}

# Locations in the CRS of the grid. Those that cannot be transformed have no finite coordinates and
# count as uncovered.
place_occurrences <- function(coordinates, from, to) {
  if (same_crs(from, to)) return(coordinates)
  suppressWarnings(terra::project(coordinates, from = from, to = to))
}

alignment_actions <- function(sources, template) {
  resampled <- Filter(function(source) !is_aligned(source$raster, template), sources)
  lapply(resampled, function(source) {
    before <- terra::res(source$raster)
    after <- terra::res(template)
    method <- switch(
      resampling_method(source, template),
      average = "averages",
      bilinear = "interpolation",
      mode = "the most common class",
      near = "the nearest class"
    )
    if (!same_crs(terra::crs(source$raster), terra::crs(template))) {
      return(preparation_action(
        "predictor-reprojected",
        sprintf(
          "%s was reprojected from %s to %s with %s.",
          source$name,
          crs_label(terra::crs(source$raster)),
          crs_label(terra::crs(template)),
          method
        ),
        source$datasetId,
        changes_values = TRUE
      ))
    }
    preparation_action(
      "predictor-resampled",
      sprintf(
        "%s was placed on the shared grid with %s, from %s × %s to %s × %s CRS units.",
        source$name,
        method,
        format(signif(before[[1L]], 4)),
        format(signif(before[[2L]], 4)),
        format(signif(after[[1L]], 4)),
        format(signif(after[[2L]], 4))
      ),
      source$datasetId,
      changes_values = TRUE
    )
  })
}

# One file that holds every predictor for each cell together. A cell is either valid in every
# predictor and inside the study area, or NoData in all of them.
write_stack <- function(rasters, polygon, directory) {
  sources <- terra::rast(rasters)
  template <- terra::rast(rasters[[1L]])
  types <- vapply(rasters, function(raster) terra::datatype(raster)[[1L]], character(1))
  inside <- NULL
  if (!is.null(polygon)) {
    inside <- terra::rasterize(
      polygon,
      template,
      field = 1,
      background = 0,
      touches = TRUE,
      filename = file.path(directory, "study-area.tif"),
      overwrite = TRUE,
      wopt = list(datatype = "INT1U")
    )
    terra::readStart(inside)
    on.exit(terra::readStop(inside), add = TRUE)
  }
  path <- file.path(directory, "stack.tif")
  output <- terra::rast(template, nlyrs = length(rasters))
  layer_count <- length(rasters)
  terra::readStart(sources)
  on.exit(terra::readStop(sources), add = TRUE)
  blocks <- terra::writeStart(
    output,
    path,
    overwrite = TRUE,
    # Float32 cannot hold every 32-bit integer or Float64 value.
    datatype = if (any(types %in% c("FLT8S", "INT4S", "INT4U", "INT8S", "INT8U"))) "FLT8S" else "FLT4S",
    gdal = c("INTERLEAVE=PIXEL", "TILED=YES", "COMPRESS=NONE", "BIGTIFF=IF_SAFER"),
    n = layer_count + 2L
  )
  valid_cells <- 0
  layer_cells <- numeric(layer_count)
  for (block in seq_len(blocks$n)) {
    row <- blocks$row[[block]]
    row_count <- blocks$nrows[[block]]
    values <- terra::readValues(sources, row = row, nrows = row_count, mat = TRUE)
    if (is.null(dim(values))) values <- matrix(values, ncol = layer_count)
    finite <- is.finite(values)
    layer_cells <- layer_cells + colSums(finite)
    valid <- rowSums(finite) == layer_count
    if (!is.null(inside)) {
      valid <- valid & terra::readValues(inside, row = row, nrows = row_count) == 1
    }
    values[!valid, ] <- NA_real_
    valid_cells <- valid_cells + sum(valid)
    terra::writeValues(output, as.vector(values), row, row_count)
  }
  terra::writeStop(output)
  list(stack = terra::rast(path), validCells = valid_cells, layerCells = layer_cells)
}

# Decides the grid, study area, and actions from metadata and locations only, without reading any
# predictor's cells. The input profile shows this plan, and preparation carries it out.
plan_preparation <- function(sources, configuration, coordinates, crs, actions = list()) {
  dataset_ids <- vapply(sources, `[[`, character(1), "datasetId")
  template <- shared_template(sources)
  grid_crs <- terra::crs(template)
  # Before the occurrence columns are confirmed there are no locations, and no study area to plan.
  if (is.null(coordinates)) {
    placed <- NULL
    area <- list(strategy = "predictor-intersection", bufferKm = NULL, polygon = NULL)
    crs <- grid_crs
  } else {
    placed <- place_occurrences(coordinates, crs, grid_crs)
    usable <- is.finite(placed[, 1L]) & is.finite(placed[, 2L])
    if (!any(usable)) abort_validation("OCCURRENCE_CRS_INCOMPATIBLE")
    area <- resolve_study_area(
      configuration,
      coordinates[usable, , drop = FALSE],
      crs,
      template,
      share_reference(sources, template)
    )
  }
  window <- study_area_window(template, area$polygon)
  if (is.null(window)) abort_validation("STUDY_AREA_EMPTY")
  factor <- coarsening_factor(window$columns, window$rows, length(sources))
  if (is.null(factor)) abort_validation("INPUT_RESOURCE_LIMIT_EXCEEDED")
  grid <- prepared_grid(template, window, factor)

  actions <- c(actions, alignment_actions(sources, template))
  if (!same_crs(crs, grid_crs)) {
    actions <- c(actions, list(preparation_action(
      "occurrences-reprojected",
      sprintf("Occurrences were transformed from %s to %s.", crs_label(crs), crs_label(grid_crs))
    )))
  }
  if (factor > 1L) {
    resolution <- terra::res(template)
    actions <- c(actions, list(preparation_action(
      "predictors-coarsened",
      sprintf(
        "Cells were combined %d × %d to stay within the size limit, from %s to %s CRS units. Continuous predictors were averaged and categorical predictors use the most common class.",
        factor,
        factor,
        format(signif(resolution[[1L]], 4)),
        format(signif(resolution[[1L]] * factor, 4))
      ),
      dataset_ids,
      changes_values = TRUE
    )))
  }
  trimmed <- vapply(sources, function(source) {
    if (!same_crs(terra::crs(source$raster), grid_crs)) return(FALSE)
    terra::ncol(source$raster) * terra::res(source$raster)[[1L]] > terra::ncol(template) * terra::res(template)[[1L]] * 1.001 ||
      terra::nrow(source$raster) * terra::res(source$raster)[[2L]] > terra::nrow(template) * terra::res(template)[[2L]] * 1.001
  }, logical(1))
  if (any(trimmed)) {
    actions <- c(actions, list(preparation_action(
      "shared-area-used",
      sprintf("%s to the area that every predictor covers.", if (sum(trimmed) == 1L) "One predictor was cropped" else sprintf("%d predictors were cropped", sum(trimmed))),
      dataset_ids[trimmed]
    )))
  }
  if (window$columns < terra::ncol(template) || window$rows < terra::nrow(template)) {
    actions <- c(actions, list(preparation_action(
      "study-area-cropped",
      sprintf(
        "Predictors were cropped from %s × %s to %s × %s cells around the occurrences, with a %s km buffer.",
        format(terra::ncol(template), big.mark = ","),
        format(terra::nrow(template), big.mark = ","),
        format(window$columns, big.mark = ","),
        format(window$rows, big.mark = ","),
        format(round(area$bufferKm), big.mark = ",")
      ),
      dataset_ids
    )))
  } else if (!is.null(area$polygon)) {
    actions <- c(actions, list(preparation_action(
      "study-area-masked",
      sprintf(
        "Cells farther than %s km from the occurrence area were left out.",
        format(round(area$bufferKm), big.mark = ",")
      ),
      dataset_ids
    )))
  }
  list(
    template = template,
    grid = grid,
    gridCrs = grid_crs,
    coordinates = placed,
    area = area,
    window = window,
    factor = factor,
    actions = actions
  )
}

# Turns the source rasters into the data that validation and the model share.
# `stack_cache` holds the analysis's cache and policy version. With it, a stack prepared earlier for
# exactly the same inputs and plan is reused instead of being built again.
# A predictor uploaded as a subset holds only the area around the occurrences at the time. When the
# study area or an occurrence reaches past it into the original's area, the original would give a
# different result, so preflight asks for the original instead of silently using less.
assert_subsets_cover <- function(sources, grid, area, placed) {
  if (!terra::is.lonlat(grid, perhaps = TRUE, warn = FALSE)) {
    return(invisible(NULL))
  }
  margin <- 1e-9
  # Without a polygon the whole shared area is used, so it is the area the originals would share.
  needed <- if (is.null(area$polygon)) {
    bounds <- lapply(sources, function(source) {
      source$originalBounds %||% as.vector(terra::ext(source$raster))[c(1L, 3L, 2L, 4L)]
    })
    c(
      max(vapply(bounds, `[[`, numeric(1), 1L)),
      max(vapply(bounds, `[[`, numeric(1), 2L)),
      min(vapply(bounds, `[[`, numeric(1), 3L)),
      min(vapply(bounds, `[[`, numeric(1), 4L))
    )
  } else {
    as.vector(terra::ext(area$polygon))[c(1L, 3L, 2L, 4L)]
  }
  points <- if (is.null(placed)) matrix(numeric(), ncol = 2L) else placed[is.finite(placed[, 1L]) & is.finite(placed[, 2L]), , drop = FALSE]
  short <- Filter(function(source) {
    original <- source$originalBounds
    if (is.null(original)) {
      return(FALSE)
    }
    uploaded <- as.vector(terra::ext(source$raster))[c(1L, 3L, 2L, 4L)]
    continues <- c(
      original[[1L]] < uploaded[[1L]] - margin,
      original[[2L]] < uploaded[[2L]] - margin,
      original[[3L]] > uploaded[[3L]] + margin,
      original[[4L]] > uploaded[[4L]] + margin
    )
    beyond <- c(
      needed[[1L]] < uploaded[[1L]] - margin,
      needed[[2L]] < uploaded[[2L]] - margin,
      needed[[3L]] > uploaded[[3L]] + margin,
      needed[[4L]] > uploaded[[4L]] + margin
    )
    inside_original <- points[, 1L] >= original[[1L]] & points[, 1L] <= original[[3L]] &
      points[, 2L] >= original[[2L]] & points[, 2L] <= original[[4L]]
    outside_upload <- points[, 1L] < uploaded[[1L]] | points[, 1L] > uploaded[[3L]] |
      points[, 2L] < uploaded[[2L]] | points[, 2L] > uploaded[[4L]]
    any(continues & beyond) || any(inside_original & outside_upload)
  }, sources)
  if (length(short) > 0L) {
    abort_problems(lapply(short, function(source) validation_problem("PREDICTOR_SUBSET_TOO_SMALL", source$datasetId)))
  }
  invisible(NULL)
}

prepare_stack <- function(sources, configuration, coordinates, crs, workspace, actions = list(), stack_cache = NULL) {
  directory <- file.path(workspace, "prepared")
  dir.create(directory, recursive = TRUE, showWarnings = FALSE, mode = "0700")
  dataset_ids <- vapply(sources, `[[`, character(1), "datasetId")
  plan <- plan_preparation(sources, configuration, coordinates, crs, actions)
  grid <- plan$grid
  area <- plan$area
  factor <- plan$factor
  placed <- plan$coordinates
  grid_crs <- plan$gridCrs
  actions <- plan$actions
  assert_subsets_cover(sources, grid, area, placed)
  rasters <- lapply(sources, `[[`, "raster")
  unchanged <- vapply(sources, function(source) {
    identical(dim(source$raster)[1:2], dim(grid)[1:2]) && is_aligned(source$raster, grid) &&
      all(abs(corner_offset(source$raster, grid)) < 0.1)
  }, logical(1))
  targets <- file.path(directory, sprintf("%s.tif", dataset_ids))
  jobs <- lapply(which(!unchanged), function(index) placement_job(sources[[index]], grid, targets[[index]]))
  files <- c(basename(targets[!unchanged]), "stack.tif")
  key <- if (is.null(stack_cache)) NULL else {
    prepared_stack_key(sources, jobs, unchanged, grid, area, placed, stack_cache$policyVersion)
  }
  cached <- if (is.null(key)) NULL else restore_prepared_stack(stack_cache$cache, key, directory, files)
  if (is.null(cached)) {
    # A retried run may hold read-only files linked from the cache.
    unlink(file.path(directory, c(files, "study-area.tif")), force = TRUE)
    if (length(jobs) > 0L) {
      run_gdal(jobs)
    }
    rasters[!unchanged] <- lapply(targets[!unchanged], terra::rast)
    combined <- write_stack(rasters, area$polygon, directory)
    if (!is.null(key)) {
      store_prepared_stack(stack_cache$cache, key, directory, files, list(
        validCells = combined$validCells,
        layerCells = as.list(combined$layerCells)
      ))
    }
  } else {
    rasters[!unchanged] <- lapply(targets[!unchanged], terra::rast)
    combined <- list(
      stack = terra::rast(file.path(directory, "stack.tif")),
      validCells = cached$validCells,
      layerCells = vapply(cached$layerCells, as.numeric, numeric(1))
    )
  }

  empty <- dataset_ids[combined$layerCells == 0]
  if (length(empty) > 0L) {
    abort_problems(lapply(empty, function(id) validation_problem("PREDICTOR_EMPTY", id)))
  }
  if (combined$validCells == 0) abort_validation("STUDY_AREA_EMPTY")
  list(
    rasters = rasters,
    stack = combined$stack,
    validCells = combined$validCells,
    coordinates = placed,
    crs = grid_crs,
    area = area,
    factor = factor,
    actions = actions
  )
}
