# Points out predictors that carry the same information. The user decides what to do.

correlation_limit <- 0.8

correlation_sample_size <- 5000L

predictor_advice <- function(stack, predictors) {
  continuous <- which(vapply(predictors, function(predictor) identical(predictor$type, "continuous"), logical(1)))
  if (length(continuous) == 0L) return(NULL)
  # A regular sample does not depend on a random seed.
  sample <- terra::spatSample(
    stack[[continuous]],
    size = correlation_sample_size,
    method = "regular",
    na.rm = TRUE,
    warn = FALSE
  )
  sample <- as.matrix(sample)
  sample <- sample[stats::complete.cases(sample), , drop = FALSE]
  ids <- vapply(predictors[continuous], `[[`, character(1), "datasetId")
  spread <- if (nrow(sample) > 1L) apply(sample, 2L, stats::sd) else rep(0, length(ids))
  constant <- ids[!(spread > 0)]
  varied <- which(spread > 0)
  pairs <- list()
  correlations <- matrix(0, length(ids), length(ids))
  if (length(varied) > 1L) {
    correlations[varied, varied] <- stats::cor(sample[, varied, drop = FALSE])
    for (left in varied) {
      for (right in varied[varied > left]) {
        value <- correlations[left, right]
        if (abs(value) > correlation_limit) {
          pairs[[length(pairs) + 1L]] <- list(datasetIds = list(ids[[left]], ids[[right]]), correlation = round(value, 3))
        }
      }
    }
  }
  if (length(pairs) == 0L && length(constant) == 0L) return(NULL)
  # Keep the predictors that overlap least first, and the configured order among equals.
  partners <- colSums(abs(correlations) > correlation_limit) - 1
  kept <- integer()
  for (index in varied[order(partners[varied], varied)]) {
    if (all(abs(correlations[index, kept]) <= correlation_limit)) kept <- c(kept, index)
  }
  if (length(kept) == 0L) kept <- varied[seq_len(min(1L, length(varied)))]
  categorical <- vapply(predictors, `[[`, character(1), "datasetId")[-continuous]
  all_ids <- vapply(predictors, `[[`, character(1), "datasetId")
  suggested <- all_ids[all_ids %in% c(ids[kept], categorical)]
  if (length(suggested) == 0L) suggested <- all_ids[[1L]]
  list(
    pairs = pairs,
    constantDatasetIds = as.list(constant),
    suggestedDatasetIds = as.list(suggested),
    sampledCells = nrow(sample)
  )
}
