# Deterministic inputs for scripts/benchmark.R. Each scenario returns predictor files and a CSV.

unknown_datum_crs <- "+proj=longlat +ellps=WGS84 +no_defs"

fixture_template <- function(resolution, extent, crs = "EPSG:4326") {
  terra::rast(
    xmin = extent[[1L]],
    xmax = extent[[2L]],
    ymin = extent[[3L]],
    ymax = extent[[4L]],
    resolution = resolution,
    crs = crs
  )
}

write_fixture <- function(path, template, index, datatype = "INT2S", categorical = FALSE) {
  columns <- terra::xFromCol(template, seq_len(terra::ncol(template)))
  rows <- terra::yFromRow(template, seq_len(terra::nrow(template)))
  x_scale <- diff(range(columns))
  y_scale <- diff(range(rows))
  horizontal <- sin(columns / x_scale * (9 + 3 * index)) + sin(columns / x_scale * 61 + index)
  vertical <- cos(rows / y_scale * (7 + 2 * index)) + sin(rows / y_scale * 43 + index)
  # About a third of the cells are valid, similar to a global land mask.
  mask_columns <- sin(columns / x_scale * 25)
  mask_rows <- cos(rows / y_scale * 17)
  raster <- terra::rast(template)
  blocks <- terra::blocks(raster)
  set.seed(1000L + index)
  terra::writeStart(
    raster,
    path,
    overwrite = TRUE,
    datatype = datatype,
    NAflag = -32768,
    gdal = c("COMPRESS=LZW", "TILED=NO", "BLOCKYSIZE=1")
  )
  for (block in seq_len(blocks$n)) {
    selected <- seq.int(blocks$row[[block]], length.out = blocks$nrows[[block]])
    values <- outer(vertical[selected], horizontal, "+") * 100
    values <- values + stats::rnorm(length(values), sd = 8)
    if (categorical) {
      values <- floor((values + 450) / 180)
    }
    values[outer(mask_rows[selected], mask_columns, "+") < 0.45] <- NA
    terra::writeValues(raster, as.vector(t(round(values))), blocks$row[[block]], blocks$nrows[[block]])
  }
  terra::writeStop(raster)
  invisible(path)
}

write_occurrences <- function(path, rasters, extent, count = 40L) {
  set.seed(7L)
  accepted <- matrix(numeric(), ncol = 2L)
  while (nrow(accepted) < count) {
    candidates <- cbind(
      stats::runif(400L, extent[[1L]], extent[[2L]]),
      stats::runif(400L, extent[[3L]], extent[[4L]])
    )
    covered <- rep(TRUE, nrow(candidates))
    niche <- NULL
    for (raster in rasters) {
      source <- terra::rast(raster)
      points <- candidates
      if (!terra::is.lonlat(source, perhaps = TRUE, warn = FALSE)) {
        points <- terra::project(candidates, from = "EPSG:4326", to = terra::crs(source))
      }
      values <- terra::extract(source, points)
      values <- values[[ncol(values)]]
      covered <- covered & is.finite(values)
      if (is.null(niche)) niche <- values
    }
    # Locations follow the first predictor, so models have a signal to learn.
    covered <- covered & niche > stats::quantile(niche, 0.7, na.rm = TRUE)
    accepted <- rbind(accepted, candidates[covered, , drop = FALSE])
  }
  accepted <- accepted[seq_len(count), , drop = FALSE]
  utils::write.csv(
    data.frame(species = "Benchmark species", latitude = accepted[, 2L], longitude = accepted[, 1L]),
    path,
    row.names = FALSE
  )
  path
}

alps <- c(5, 16, 43.5, 49)

benchmark_scenarios <- list(
  # Fits the current limits, so it can be measured before and after every change.
  "regional" = function(directory, layers) {
    template <- fixture_template(1 / 24, alps)
    files <- vapply(seq_len(layers), function(index) {
      write_fixture(file.path(directory, sprintf("layer%02d.tif", index)), template, index)
    }, character(1))
    list(files = files, extent = alps)
  },
  # Enough cells to measure sampling and projection near the cell budget.
  "regional-fine" = function(directory, layers) {
    template <- fixture_template(1 / 256, alps)
    files <- vapply(seq_len(layers), function(index) {
      write_fixture(file.path(directory, sprintf("layer%02d.tif", index)), template, index)
    }, character(1))
    list(files = files, extent = alps)
  },
  "global-aligned" = function(directory, layers) {
    template <- fixture_template(1 / 24, c(-180, 180, -60, 90))
    files <- vapply(seq_len(layers), function(index) {
      write_fixture(file.path(directory, sprintf("layer%02d.tif", index)), template, index)
    }, character(1))
    list(files = files, extent = alps)
  },
  "unknown-datum" = function(directory, layers) {
    template <- fixture_template(1 / 24, alps, unknown_datum_crs)
    files <- vapply(seq_len(layers), function(index) {
      write_fixture(file.path(directory, sprintf("layer%02d.tif", index)), template, index)
    }, character(1))
    list(files = files, extent = alps)
  },
  "missing-crs" = function(directory, layers) {
    template <- fixture_template(1 / 24, alps)
    files <- vapply(seq_len(layers), function(index) {
      # terra writes a CRS for any longitude and latitude raster, so GDAL places it afterwards.
      plain <- terra::rast(template)
      terra::ext(plain) <- c(1e6, 1e6 + terra::ncol(plain), 1e6, 1e6 + terra::nrow(plain))
      terra::crs(plain) <- ""
      unplaced <- write_fixture(tempfile(fileext = ".tif", tmpdir = directory), plain, index)
      path <- file.path(directory, sprintf("layer%02d.tif", index))
      system2("gdal_translate", c("-q", "-a_ullr", alps[[1L]], alps[[4L]], alps[[2L]], alps[[3L]], unplaced, path))
      unlink(unplaced)
      path
    }, character(1))
    list(files = files, extent = alps)
  },
  "mixed-grids" = function(directory, layers) {
    files <- vapply(seq_len(layers), function(index) {
      offset <- (index %% 3L) * 0.013
      template <- fixture_template((1 / 24) * (1 + index %% 3L), alps + c(-1, 1, -1, 1) + offset)
      write_fixture(file.path(directory, sprintf("layer%02d.tif", index)), template, 1L)
    }, character(1))
    list(files = files, extent = alps + c(1, -1, 1, -1))
  },
  "mixed-crs" = function(directory, layers) {
    files <- vapply(seq_len(layers), function(index) {
      template <- if (index %% 2L == 0L) {
        fixture_template(1 / 24, alps)
      } else {
        fixture_template(4000, c(3700000, 4700000, 2200000, 3000000), "EPSG:3035")
      }
      write_fixture(file.path(directory, sprintf("layer%02d.tif", index)), template, 1L)
    }, character(1))
    list(files = files, extent = c(8, 12, 45, 47.5))
  },
  "categorical" = function(directory, layers) {
    template <- fixture_template(1 / 24, alps)
    files <- vapply(seq_len(layers), function(index) {
      write_fixture(
        file.path(directory, sprintf("layer%02d.tif", index)),
        template,
        index,
        categorical = index == 1L
      )
    }, character(1))
    list(files = files, extent = alps, categorical = 1L)
  }
)
