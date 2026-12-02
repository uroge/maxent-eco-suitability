# EcoSuitability

EcoSuitability models habitat suitability for a species within a study area.

## Language

### Analysis inputs

**Occurrence dataset**

A collection of location records for the species being modelled. A tabular occurrence dataset represents locations with latitude and longitude columns.

**Predictor dataset**

A raster representing an environmental variable across a geographic area, such as elevation or land cover.

**Study area**

The area used for background points and predictions. By default it is the occurrence area when the predictors cover much more, and otherwise the area every selected predictor shares.

**Occurrence buffer**

The distance around the hull of the occurrences that forms the study area. The automatic buffer is a quarter of the occurrences' span, from 100 to 500 km; a user may choose their own.

_Avoid_ “margin”, “padding”

**Prepared grid**

The single grid, in one CRS, that every selected predictor is placed on before modelling. It covers the study area and may be coarser than the inputs so that it stays within the cell limits.

**Preparation report**

The record of what the app changed so the inputs could be used together, such as cropping, coarsening, aligning, reprojecting or leaving out occurrences. It is shown before queueing and saved with the results.

**Predictor subset**

The part of a predictor file around the occurrences that the browser uploads instead of the whole file. Its cells are copied unchanged from the original.

**Background points**

Sampled locations that represent available environmental conditions in the study area. They have unknown presence and absence status.

_Avoid_ “absence points”

### Analysis lifecycle

**Dataset complete**

The state of a dataset after its required files have been received and verified and the dataset has been attached to the analysis.

**Inputs ready**

The analysis state after input collection has been completed with one occurrence dataset and at least one predictor dataset attached.

_Avoid_ “ready to run”

**Input profile**

A description of the attached inputs, including available occurrence fields, coverage, and raster characteristics.

**Preflight passed**

A scientific validation outcome confirming that a specific set of inputs and configuration satisfies the checks required to queue the analysis.

**Frozen submission**

The fixed selection of input datasets, configuration, and random seed under which a queued analysis runs.

**Published result**

The verified output of an analysis that is available to its owner, including map layers, diagnostics, and downloadable artifacts.
