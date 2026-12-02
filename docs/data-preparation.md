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
