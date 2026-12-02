# Automatic Data Preparation

The scientific runtime makes uploaded files usable together when that can be done safely, and
reports everything else precisely. Preflight and execution run the same preparation, so the
report shown before queueing is the one saved with the results.

The numbers below are the app's starting values. They are chosen so that typical inputs run
within the service's limits, not recommended by the literature. Change the study area, buffer
and predictor selection when the species or question needs it.

## What Happens Automatically

| Situation                                      | What the runtime does                                                                                                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Predictors cover far more than the occurrences | Crops to the automatic study area                                                                                                                             |
| The prepared grid is still too large           | Coarsens by the smallest whole factor: the mean of continuous cells, the most common class of categorical cells                                               |
| Predictors have different extents              | Uses the area they share                                                                                                                                      |
| Predictors have different grids                | Places every predictor on the grid of the coarsest continuous one: averaging to coarser cells, bilinear to finer cells                                        |
| Predictors use different known CRSs            | Reprojects to the CRS most predictors use and transforms the occurrences                                                                                      |
| A CRS has an unknown datum on WGS 84           | Treats it as EPSG:4326                                                                                                                                        |
| A predictor has no CRS                         | Takes it from a predictor with the same grid, or assumes EPSG:4326 only if its bounds are longitude and latitude and at least 95% of occurrences fall on data |
| Occurrences are invalid or have no data        | Leaves them out and reports how many, within the coverage policy below                                                                                        |
| Predictors are strongly correlated             | Suggests a smaller set that can be applied in one click; nothing is dropped without the user's choice                                                         |

Categorical predictors are never averaged or interpolated. When every grid already matches,
values are cropped and copied exactly; nothing is resampled.

Every change that alters values is marked in the preparation report.

## Study Area

`studyArea.strategy` is one of:

- `automatic`, the default for new analyses: the occurrence hull with a buffer of a quarter of
  its span, at least 100 km and at most 500 km. It applies only when it covers less than half of
  the area the predictors share, weighted by cell area; otherwise the whole shared area is used.
  It also falls back to the shared area when the occurrences span more than 12,000 km or the
  buffered area would contain a pole.
- `occurrence-buffer`, with `bufferKm` from 10 to 2,000: the same hull with the chosen buffer. It
  fails with `STUDY_AREA_UNSUPPORTED` where the automatic area would fall back.
- `predictor-intersection`: the whole area the predictors share. Configurations saved before the
  automatic default keep this strategy.

A different study area changes the background sample and therefore the results.

## Limits

| Limit                                  | Value                |
| -------------------------------------- | -------------------- |
| Prepared grid cells                    | 4,000,000            |
| Prepared cell values (cells × layers)  | 60,000,000           |
| Coarsening factor                      | at most 64           |
| Background points when cells run short | at least 1,000       |
| Correlation that triggers a suggestion | absolute r above 0.8 |
| Locations per predictor before a hint  | 10                   |
| Default retained coverage              | 80% of the locations |
| Occurrence records                     | 500                  |

File-size limits apply to uploads; cell limits apply only to the prepared grid. The measured
reasons for the grid limits are in [the performance baseline](performance-baseline.md).

## Validation Policy

New analyses exclude invalid coordinates and occurrences without data, as long as at least 80% of
locations remain. Saved configurations keep their own policy.

`validationPolicyVersion` in `@ecosuitability/contracts` names the rules preflight applied. It
is `2026-12-01` for automatic preparation, and the API and worker read the same constant.

## Preparation Report

`dataPreparationSchema` describes the study area strategy and buffer, the prepared grid (CRS,
resolution, size, valid cells), the coarsening factor and a list of actions with a code, the
affected dataset IDs, a message and whether values changed. It appears:

- in the input profile, as the planned changes worked out from file headers only;
- in the preflight result, frozen with the queued submission;
- in the execution summary and the results overview.

Older results without a report still parse.

## Problems That Block A Run

Failures name each affected file in `problems`, so every problem can be fixed at once from the
Data screen. Codes added for preparation:

| Code                             | Meaning                                                                   |
| -------------------------------- | ------------------------------------------------------------------------- |
| `PREDICTOR_CRS_UNRESOLVED`       | A predictor has no CRS and none could be inferred safely                  |
| `PREDICTORS_DO_NOT_OVERLAP`      | The predictors share no area                                              |
| `STUDY_AREA_EMPTY`               | The study area holds no cells with data in every predictor                |
| `STUDY_AREA_UNSUPPORTED`         | A chosen buffer cannot be drawn for these occurrences                     |
| `OCCURRENCE_COORDINATES_SWAPPED` | Latitude and longitude look swapped                                       |
| `PREDICTOR_SUBSET_TOO_SMALL`     | A predictor uploaded around the occurrences does not cover the study area |

## Warnings That Do Not Block

- Filenames that look like future-climate layers, because the app trains and predicts on the same
  layers and cannot project a current model onto future climate.
- Fewer than 10 usable locations per predictor, which risks overfitting.
- The suggested predictor set for strongly correlated predictors.

## Not Included

- Projecting a model trained on current climate onto future climate layers.
- Reading XLSX and GeoPackage occurrences in the browser to subset predictors; those predictors
  are uploaded whole and cropped by the runtime.
- More than 500 occurrence records.
- Different default feature classes.

## Where Each Step Runs

| Step                                            | Where                     | Why                                                                                       |
| ----------------------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------- |
| Read headers and occurrence extent, early hints | Browser worker            | Instant and before any upload                                                             |
| Copy the strips or tiles around the occurrences | Browser worker            | Cuts every later stage; the 19 WorldClim files go from 207 MB to 17 MB in about 20 ms     |
| SHA-256                                         | Browser worker pool       | Native hashing off the main thread; hashing 200 MB creates no main-thread task over 50 ms |
| Create and complete uploads                     | API, batched              | 19 predictors need about 3 requests instead of about 95                                   |
| Crop, CRS, reprojection, resampling, coarsening | Scientific runtime (GDAL) | Must be authoritative and identical for every client                                      |
| Correlation, coverage, study area               | Scientific runtime        | Needs the prepared values                                                                 |

The browser never resamples and makes no scientific decision. When it cannot subset a file it
uploads the original, and the runtime crops it in the same way, so results do not depend on the
browser. Measurements are in [the performance baseline](performance-baseline.md).

## Browser Subsetting

When predictors are chosen, a worker reads the occurrence extent and each GeoTIFF's header and
copies only the strips or tiles that intersect the occurrence area with one and a half times the
automatic buffer. The bytes are never decoded: compression, predictor, NoData, CRS keys and
metadata stay as they are. Overviews, masks, statistics and pointers to other data are left out.
The same selection always produces the same bytes. A file is read in bounded slices and never
loaded whole.

Occurrence extents come from CSV files with the profile's column rules, from GeoJSON files up to
20 MB in WGS 84, and from the header extent of point Shapefiles with a WGS 84 `.prj`. XLSX and
GeoPackage occurrences are not read in the browser.

The original is uploaded, with a short reason on the Data screen, when:

- the file is not a GeoTIFF, is damaged, is stored as one strip, holds several full images, is
  rotated, has more than one band, or is not in longitude and latitude;
- it does not overlap the occurrences, or the occurrence area needs the whole file;
- the subset would save less than 30%;
- the automatic study area would cover half or more of the file, so the runtime would use it all;
- it is a ZIP archive, no occurrence file is selected, or the occurrences cannot be read.

A failure to subset never prevents uploading the original.

### Derivation Metadata

A subset carries `derivation` on its upload file: the original's name, size and SHA-256, the
copied window of columns and rows, the original's geographic bounds and the buffer it covers.
This is untrusted description. Storage checksums identify the uploaded bytes, and the runtime
uses only the original bounds, to judge the automatic study area as it would for the original.
The API accepts it only on GeoTIFF predictors.

Configuration warns when the chosen buffer or the whole-area strategy needs more than the subsets
hold. Preflight then fails with `PREDICTOR_SUBSET_TOO_SMALL` for each such file, as it does when
replaced occurrences fall outside the subsets.

### Resume And Replacement

After a reload, choosing the same originals rebuilds the same subsets from the recorded windows,
so the usual name, size and checksum checks find the upload to continue. Other originals are
explained and refused. Replacing the occurrences warns when attached predictors are subsets.

## Runtime Caches

Each analysis has a cache on the workspace volume, under `R_RUNTIME_CACHE_ROOT` (by default
`/workspaces/cache`):

- `inputs/<sha256>`: verified input files. Profile, preflight and execution download each file
  once; missing files download four at a time.
- `stacks/<key>/`: prepared stacks. The key covers each input's hash and type, the GDAL commands
  that place it, the prepared grid, the study area, the locations, the validation policy version
  and the GDAL version. Execution reuses preflight's stack and still repeats every check.
- `tmp/`: downloads and stacks being written.

Entries are added by an atomic rename after verification and are verified again on use, so a
damaged entry is rebuilt. Runs hard-link entries into their workspace and never read the cache
directly, so eviction cannot change a file a run is using. An analysis only looks up its own
directory.

| Setting or rule         | Value                                             |
| ----------------------- | ------------------------------------------------- |
| `R_RUNTIME_CACHE_BYTES` | 6 GiB by default, for all analyses together       |
| Eviction                | Least recently used inputs and stacks first       |
| Retention               | An analysis unused for 48 hours is removed        |
| Interrupted work        | Files in `tmp/` untouched for an hour are removed |

Plan the workspace volume for the cache plus `R_RUNTIME_WORKSPACE_QUOTA_BYTES` for each run in
progress. Removing the cache directory is always safe; the next run downloads and prepares again.

## Deployment

The contract changes in this work are shared by every backend service. Deploy the API, worker,
scientific runtime and tile service together, and the web app after them. A web app that sends
batched uploads or derivation metadata needs an API that accepts them; an older web app keeps
working with the newer backend.
