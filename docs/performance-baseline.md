# Scientific runtime performance

## Measuring

`services/analysis-r/scripts/benchmark.R` runs profile, preflight, and execution with the same child
process, protocol, and memory limit that jobs use. A loopback HTTP server supplies the inputs and
accepts the outputs, so transfer times show the runtime's own cost and not network speed.

```sh
docker run --rm --network none --memory 3g --cpus 2 --entrypoint sh \
  ecosuitability-analysis-r -c 'Rscript scripts/benchmark.R regional 6'
```

The scenarios are `regional`, `regional-fine`, `global-aligned`, `unknown-datum`, `missing-crs`,
`mixed-grids`, `mixed-crs`, and `categorical`. The second argument is the number of predictors and
the third is the number of repeats. A directory that contains GeoTIFFs and one CSV can replace the
scenario. `BENCHMARK_FEATURES` selects feature classes and `BENCHMARK_STUDY_AREA` selects the study
area strategy.

## Baseline before automatic preparation

Measured on 1 December 2026 on an Apple silicon laptop, in a container with 2 CPUs and 3 GB of memory,
with a 2 GB R heap limit. The Oracle VM has not been measured yet.

| Scenario                            | Mode      | Outcome                         | Seconds | Peak MB | Downloaded MB |
| ----------------------------------- | --------- | ------------------------------- | ------: | ------: | ------------: |
| `regional`, 6 predictors            | profile   | passed                          |     3.6 |     314 |           0.2 |
| `regional`, 6 predictors            | preflight | passed                          |     3.2 |     320 |           0.2 |
| `regional`, 6 predictors            | execution | completed                       |    26.7 |     632 |           0.2 |
| `regional`, 19 predictors           | execution | `MODEL_TRAINING_FAILED`         |    44.9 |    1436 |           0.6 |
| `regional-fine`, 6, linear features | execution | completed                       |    24.9 |    1903 |          13.6 |
| `global-aligned`, 16 predictors     | preflight | passed                          |    53.9 |    1897 |         250.5 |
| `global-aligned`, 16 predictors     | execution | `MODEL_TRAINING_FAILED`         |    75.6 |    2209 |         250.5 |
| WorldClim 2.5 minutes, 16 of 19     | preflight | passed                          |    34.0 |    2487 |         174.0 |
| WorldClim 2.5 minutes, 19           | preflight | `INPUT_RESOURCE_LIMIT_EXCEEDED` |    11.0 |     314 |         207.1 |
| `unknown-datum`                     | preflight | `PREDICTOR_CRS_INCOMPATIBLE`    |     3.8 |     250 |           0.2 |
| `mixed-grids`                       | preflight | `PREDICTOR_GRID_INCOMPATIBLE`   |     3.7 |     279 |           0.1 |
| `mixed-crs`                         | preflight | `PREDICTOR_CRS_INCOMPATIBLE`    |     3.5 |     249 |           0.2 |

What the measurements show:

- About 3 seconds of every job are fixed cost: starting R and loading the spatial databases.
- Global inputs spend almost all their time reading cells that the study area does not need, and
  come close to the container's memory limit.
- Every job downloads every input again, one file at a time.
- Training dominates small runs. The configured `modified.Newton` solver also fails on correlated or
  well separated data that glmnet's default solver fits.
- Four million cells and six predictors, 24 million values, take 11 seconds to project and peak at
  1.9 GB.

## Limits

The prepared grid is limited to 4 million cells and 60 million cell values. The measurements
support these limits for time, and memory leaves little room above them.

## Input cache

Profile, preflight and execution of one analysis now share verified inputs, and missing files
download four at a time. Measured with the 19 WorldClim rasters and the automatic study area:

| Job       | Before: seconds | Before: MB downloaded | After: seconds | After: MB downloaded |
| --------- | --------------: | --------------------: | -------------: | -------------------: |
| Profile   |            12.0 |                 207.1 |           12.1 |                207.1 |
| Preflight |            13.7 |                 207.1 |            7.2 |                    0 |
| Execution |            19.8 |                 207.1 |           13.7 |                    0 |

The benchmark's loopback server answers one request at a time, so these numbers do not show the
gain from parallel downloads. Reused inputs are still checked against their SHA-256.

## Prepared stack cache

Execution reuses the stack that preflight prepared when the inputs, plan, locations, policy version
and GDAL version are the same, and still repeats every check. With the 19 WorldClim rasters,
execution's validation stage went from 5.3 to 3.0 seconds; what remains is reading the occurrence
file, opening the sources, planning, and checking coverage. Cold and warm runs publish identical
artifacts.

## Sampling, projection and raster output

Measured with `regional-fine`, six predictors and linear features, two runs each:

| Change                                               | Stage      | Before: seconds | After: seconds | Run peak MB, before → after |
| ---------------------------------------------------- | ---------- | --------------: | -------------: | --------------------------: |
| Background candidates filtered before copying        | sampling   |       1.05–1.54 |      1.21–1.31 |                 1674 → 1640 |
| One pass for counts and extremes, COGs two at a time | projecting |       9.72–9.99 |      7.80–8.47 |                 1673 → 1606 |

Sampling selects exactly the same cells and values as before; a test compares it with the previous
algorithm over many blocks. Its time is dominated by reading the stack, so filtering mostly saves
memory copies. COG bytes and receipts are unchanged.

Two-core projection with `terra::predict(cores = 2)` took 32.1 seconds instead of 8.5, because each
worker process has to start R and receive the model. It was rejected.

When glmnet's modified Newton solver fails, the model is refitted with its standard Newton solver
and the execution summary reports it. Models that already fit are unchanged. With this, the 19
WorldClim rasters complete execution in 36 seconds with a peak of 1.4 GB.

## Uploads

- Browser subsetting of the 19 WorldClim rasters around the 39 locations keeps 17.2 MB of
  207.1 MB, rows 967 to 1133 of 3600, and takes 21 ms for all files in Node.
- Hashing a 200 MB file in the browser worker pool creates no main-thread task over 50 ms; the
  recorded test in `apps/web/e2e/upload-hashing.spec.ts` fails with tasks of about 110 ms when
  hashing runs on the main thread.
- Batched uploads create and complete 19 predictors in 2 API requests, plus completing the inputs,
  instead of about 95 requests against a limit of 120 a minute.
