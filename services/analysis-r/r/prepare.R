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
