export const analysisHelp = {
  occurrence: 'An occurrence is a record of where the species was observed.',
  predictor:
    'An environmental map layer the model uses, such as rainfall, elevation, or land cover.',
  predictorType:
    'Continuous values are measurements such as temperature. Categorical values are codes for groups such as forest or grassland.',
  crs: 'Coordinate reference system. It defines how coordinates locate a point or grid cell on Earth.',
  sharedCoverage:
    'Percent of previewed observation points inside the area shared by the outer boundaries of the profiled layers. Individual cells can still have missing values.',
  preparation:
    'Changes the app made so your files can be used together, such as cropping to the study area, putting every layer on one grid, or combining small cells into larger ones. Combining cells takes their average, or the most common class for categorical layers, so it changes values. Those changes are marked and saved with the results.',
  studyArea:
    'The area used for background points and predictions. Automatic uses the region around your occurrences, with a buffer of a quarter of their spread (100 to 500 km), when the layers cover much more; otherwise it uses the area where every layer has data. These are starting values, not scientific recommendations, so choose your own buffer if your species needs it.',
  duplicates: 'Records with exactly the same coordinates. One record per location is kept.',
  invalidCoordinates:
    'Locations with missing, unreadable, or out-of-range coordinates. New analyses leave them out and report how many.',
  coverage:
    'Percent of valid, unique observation locations with a value in every selected predictor.',
  uncovered:
    'Observation locations where at least one selected environmental layer has no value. New analyses leave them out as long as at least 80% of locations remain.',
  background:
    'Locations sampled from the study area to represent available conditions. The species may be present at some of these locations.',
  regularization:
    'Controls how closely the model follows the training data. Higher values generally produce simpler patterns.',
  features:
    'The shapes and combinations the model can use to relate environmental values to suitability.',
  evaluation:
    'Train/test split checks the model once on reserved locations. K-fold rotates the group reserved for testing.',
  seed: 'Starting number for random sampling and evaluation splits. Reuse it with the same inputs and settings to repeat those choices.',
  terrain: 'Uses an elevation layer to give the map a 3D surface. It affects how the map looks.',
  inputRevision: 'Version number of the attached dataset list.',
  configurationRevision: 'Version number of the saved model and map settings.',
  inputFingerprint:
    'A digital identifier calculated from the input manifest to verify which inputs the run used.',
  configurationFingerprint:
    'A digital identifier calculated from the saved settings to verify which settings the run used.',
  suitability:
    'A model score from 0 to 1. Higher scores indicate more suitable conditions for the species.',
  auc: 'Measures how well the model ranks held-out observations above background points. Around 0.5 is chance-level ranking and 1 is perfect ranking on those data.',
  meanAuc:
    'Average AUC across evaluation runs. AUC measures how well held-out observations rank above background points. Around 0.5 is chance-level ranking.',
  aucSpread:
    'How much AUC varied across evaluation runs. Higher values mean less similar scores. For a single train/test split, the app reports 0 because there is only one score.',
  threshold:
    'The suitability cutoff used to classify map cells. Scores at or above it are marked suitable.',
  accepted: 'Observation locations retained for analysis after input checks and duplicate removal.',
  importance:
    'How much the evaluation score (AUC) drops when a predictor’s values are shuffled. A larger drop means the model relied more on that predictor.',
  importancePercent:
    'This predictor’s share of the total measured importance across all predictors.',
  response:
    'Shows how predicted suitability changes across one predictor’s values while other predictors stay at typical values.',
} as const;
