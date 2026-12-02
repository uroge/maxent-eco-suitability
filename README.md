# EcoSuitability

EcoSuitability is a web GIS application for modelling environmental and species habitat suitability.

A user uploads species occurrence records and environmental predictors, configures a MaxEnt-style model, and receives an interactive GIS map, model metrics, response curves, variable importance, and downloadable scientific/GIS artifacts.

The v1 workflow models one species from occurrence records and at least one environmental raster. See the [project glossary](GLOSSARY.md) for analysis terminology.

## Environment Setup

Each deployable application owns its environment contract. Commit only the
`.env.example` templates; real environment files and deployment secrets must
never enter Git.

```sh
cp apps/web/.env.example apps/web/.env.local
cp apps/api/.env.example apps/api/.env
cp apps/worker/.env.example apps/worker/.env
cp infrastructure/docker/.env.example infrastructure/docker/.env.local
```

- `apps/web/.env.local` contains browser-visible `NEXT_PUBLIC_*` values plus
  server-only Next.js values such as `API_INTERNAL_URL` and `CLERK_SECRET_KEY`.
- `apps/api/.env` and `apps/worker/.env` contain their own runtime configuration.
- `infrastructure/docker/.env.local` supplies Docker Compose values. Use `pnpm docker:up` after creating it.
- Production values belong in the hosting provider's secret manager, separately for each deployed service.

`NEXT_PUBLIC_*` values are embedded when the Next.js image is built. Set the
production public API URL before building; it cannot be changed by a runtime
container environment variable.

### Host-based development

For fast application development, run only Redis, SeaweedFS, the R runtime,
and TiTiler in Docker:

```sh
pnpm docker:infra
pnpm dev
```

Host-based web development builds the browser raster module with Rust. Install
Rustup, then run `rustup toolchain install 1.93.0 --profile minimal --target wasm32-unknown-unknown`.
The web Docker build installs the pinned toolchain in its build stage.
Other hosted builds, such as Vercel, must provide that toolchain before the web
build runs. Alternatively, place a module built from the same commit at
`apps/web/public/raster-v1.wasm` and set `RASTER_WASM_PREBUILT=1`.

To compare the browser raster implementations, run
`pnpm --filter @ecosuitability/web benchmark:raster` and open the printed URL.
The benchmark runs the WASM and TypeScript implementations in the same worker
against the bundled elevation GeoTIFF and a larger synthetic fixture. It reports
startup and fetch times, median and p95 processing latency, and WASM linear
memory high-water size. It profiles each implementation in a fresh worker
to compare sampled memory peaks when the browser exposes worker memory.
Set `RASTER_BENCHMARK_HOST=0.0.0.0` to run the benchmark from a mobile device on
the same network.

The local Compose file binds Redis and SeaweedFS plus the private runtime
health/API ports to loopback only. The host-run API uses TiTiler at
`http://localhost:8081`; the host-run worker uses the R runtime at
`http://localhost:8080`. The worker signs R input capabilities against
Docker's `http://seaweedfs:8333` service address while retaining
`http://localhost:8333` for its own storage access. Production Compose does not
publish either internal service.

Copy all four environment examples before starting. Keep the storage access
key and secret, `R_RUNTIME_SHARED_SECRET`, and
`TILE_INTERNAL_SHARED_SECRET` identical between the application environment
files and `infrastructure/docker/.env.local`. Replace the Clerk placeholders
with credentials from the same Clerk development instance.

## Design System

The shared Tailwind 4 token foundation lives in `@ecosuitability/ui`.
See [the design-system guide](docs/design-system.md) for tokens, appearance,
and client-brand configuration.

## What It Does

EcoSuitability answers:

> **Where are conditions most suitable for a species, based on known occurrences and environmental data?**

Users provide occurrence data such as:

- species
- latitude
- longitude

Environmental predictors may include:

- temperature
- rainfall
- elevation
- wind
- vegetation
- soil
- humidity
- land cover

Supply each predictor as a raster dataset covering the study area. Tabular inputs supply occurrence locations.

The R analysis engine uses `maxnet` to fit a MaxEnt-style species distribution model.

The analysis projects the trained model across the study area to generate a continuous habitat-suitability raster.

```mermaid
flowchart LR
  U[User] --> W[Next.js web app]

  W -->|Occurrences + predictors + configuration| A[NestJS API]

  A -->|Temporary job state| RDS[Redis]
  A -->|Enqueue job| Q[BullMQ]
  A -->|Store inputs| S[Object storage]

  Q --> K[Analysis worker]
  S --> K

  K --> R[R analysis engine]

  R -->|GeoTIFF, GeoJSON, JSON, report| K

  K -->|Store outputs| S
  K -->|Progress + result state| RDS

  W -->|Poll status/results| A
  A -->|Read temporary state| RDS
  A -->|Read result metadata| S
  A --> W
```

## How an Analysis Works

```mermaid
flowchart TD
  I[Upload occurrence and environmental data] --> V[Validate files and configuration]

  V --> P[Prepare spatial data]

  P --> B[Sample background points]

  B --> M[Train MaxEnt-style model]

  M --> E[Evaluate model]

  E --> G[Predict suitability across study area]
  G --> X[Generate GIS + statistical artifacts]

  X --> D[Explore results, charts, map layers, and downloads]
```

The NestJS API creates an analysis ID, stores temporary input files in object storage, creates temporary job state in Redis, and queues a BullMQ job.

A separate worker receives the job, creates an isolated workspace, downloads the required inputs, and executes the R analysis engine.

R reports progress as machine-readable JSON lines. The worker parses those events and writes progress and job state directly to Redis.

The web application polls the NestJS API for status. The API reads the current state from Redis and returns it to the frontend.

When processing finishes, generated artifacts are uploaded to object storage and the Redis job state is marked as completed.

Analysis data is temporary and automatically expires after the configured retention period.

---

## Input Data

### Occurrence Data

Occurrence data can be uploaded as XLSX, CSV, GeoJSON, GeoPackage, or an
explicit Shapefile component set.

Example:

```text
species | latitude | longitude
--------|----------|----------
Oak     | 45.26    | 19.84
Oak     | 45.27    | 19.82
Oak     | 45.31    | 19.91
```

For XLSX and CSV, configure the latitude and longitude columns and optionally map a species column. The analysis samples background points from the study area.

### Environmental Predictors

Predictors can include:

```text
temperature
rainfall
wind
elevation
vegetation
soil
humidity
land_cover
```

Each predictor dataset is a GeoTIFF or a ZIP containing one GeoTIFF.

```text
temperature.tif
rainfall.tif
wind.tif
elevation.tif
vegetation.tif
```

Predictors may differ in extent, grid, resolution and CRS. The scientific runtime crops them to
the area around the occurrences, places them on one grid and reports every change; see
[Automatic data preparation](docs/data-preparation.md).

In simplified terms:

```text
Occurrence points
       +
Environmental rasters
       ↓
MaxEnt model
       ↓
Suitability prediction for every raster cell
       ↓
suitability.tif
```

---

## Outputs

Depending on the supplied inputs and analysis configuration, a completed analysis can provide:

### Interactive GIS outputs

- habitat suitability layer
- species occurrence points
- environmental predictor layers
- background points
- thresholded suitable-habitat areas
- interactive map inspection

### Model outputs

- AUC and other evaluation metrics
- suitability threshold
- variable importance
- variable contribution
- response curves
- model configuration and warnings

### Downloadable artifacts

- `execution-summary.json`
- `metrics.json`
- `variable-importance.json`
- `response-curves.json`
- `occurrences.geojson`
- `background.geojson`
- `suitability.tif`
- `suitability-threshold.tif`
- `run.log.txt`
- `ecosuitability-results.zip`, containing the nine scientific files plus `bundle-manifest.json`

Every row is driven by the published result manifest and includes the worker-verified SHA-256 checksum. The download screen requests a new signed URL for each attempt, displays the frozen input and configuration revisions, fingerprints, and random seed, and disables downloads after the result expires. See [Result artifacts and bundles](docs/result-artifacts.md) for the publication and recovery guarantees.

The R runtime normalizes every interactive raster into a private COG and verifies its layout, overview, compression, nodata, CRS, bounds, resolution, and finite values before upload; the worker then verifies the stored size, checksum metadata, and content headers before publication. Terrain remains unavailable unless the selected continuous predictor also passes data-type, metre-unit, transformability, resolution, finite-value, and TerrainRGB-range checks. These map assets are not additional scientific downloads. The API authorizes every tile, point, vector, and terrain request before proxying it to the internal `services/tiles` service; browsers cannot submit storage keys or arbitrary source URLs.

---

## Architecture

```mermaid
flowchart TB

  subgraph Web
    N[Next.js App Router]
    ML[MapLibre GL]
    CH[Recharts]
  end

  subgraph Application
    F[NestJS API]
    Q[BullMQ]
    RD[Redis]
    W[NestJS / BullMQ worker]
  end

  subgraph Scientific processing
    R[R]
    MX[maxnet]
    TR[terra]
    SF[sf]
  end

  subgraph Storage
    O[Cloudflare R2]
  end

  N --> F

  F --> RD
  F --> Q
  F --> O

  Q --> W

  W --> RD
  W <--> O

  W --> R

  R --> MX
  R --> TR
  R --> SF

  ML --> N
  CH --> N
```

The API and worker are separate application processes.

For the initial single-user deployment, they may run on the same small machine/container while remaining logically separated in the codebase.

The queue and object-storage boundaries allow the worker to be moved to dedicated compute or horizontally scaled later without redesigning the analysis pipeline.

---

## Technology Stack

| Area               | Technology                 | Purpose                                                            |
| ------------------ | -------------------------- | ------------------------------------------------------------------ |
| Web                | Next.js, TypeScript        | UI, routing, uploads, analysis configuration, progress and results |
| Maps               | MapLibre GL                | Interactive GIS visualization                                      |
| Charts             | Recharts                   | Metrics, variable importance and response curves                   |
| API                | NestJS, TypeScript         | Upload orchestration, validation, status and result access         |
| Worker             | NestJS, TypeScript, BullMQ | Background analysis execution and R orchestration                  |
| Queue              | BullMQ                     | Asynchronous analysis jobs                                         |
| Temporary state    | Redis                      | Queue backing, job status, progress and expiry                     |
| Scientific engine  | R, `maxnet`                | MaxEnt-style modelling                                             |
| Raster GIS         | `terra`                    | Raster loading, validation, extraction and prediction              |
| Vector GIS         | `sf`                       | Occurrence points, vectors, CRS operations and GeoJSON             |
| Production storage | Cloudflare R2              | Temporary uploaded inputs and generated artifacts                  |
| Local storage      | SeaweedFS                  | S3-compatible local replacement for R2                             |
| R dependencies     | `renv`                     | Reproducible R package environment                                 |
| Workspace          | pnpm workspaces, Turborepo | Shared packages, cached builds and CI                              |
| Containers         | Docker / Docker Compose    | Reproducible local and production environments                     |

There is **no SQL database** in the architecture.

Redis contains temporary runtime/job state only.

R2/SeaweedFS contains temporary analysis files only.

---

## Planned Repository Layout

```text
apps/

  web/
    Next.js App Router frontend

  api/
    NestJS API

  worker/
    NestJS/BullMQ analysis worker

packages/

  contracts/
    Shared Zod schemas
    API request/response contracts
    analysis configuration
    job states
    error codes
    result manifests

  geo-utils/
    Browser-safe and Node-safe GIS helpers

  ui/
    Shared CSS token stylesheet

  config/
    Shared TypeScript, ESLint and workspace configuration

services/

  analysis-r/
    R source
    renv.lock
    analysis tests
    analysis Docker image

infrastructure/

  docker/
    Dockerfiles
    Docker Compose
    local Redis/SeaweedFS configuration

tests/
    Integration and end-to-end fixtures

docs/
    Detailed architecture and scientific documentation
```

`packages/contracts` is the shared application boundary.

Schemas are defined with Zod and TypeScript types are inferred from those schemas.

The web application uses them for client-side validation and typed API communication.

The NestJS API validates the same contracts again at its trust boundary.

Backend-specific functionality stays outside shared packages, including:

- Redis access
- BullMQ
- R2 access
- filesystem operations
- R process execution
- worker infrastructure

---

## R Analysis Engine

The R code is the scientific calculation layer.

A planned structure is:

```text
services/analysis-r/

  main.R

  ingestion/
    read-input.R
    validate-input.R

  preprocessing/
    prepare-data.R
    spatial-validation.R
    background-points.R

  models/
    maxnet-model.R

  evaluation/
    auc.R
    thresholds.R
    variable-importance.R
    response-curves.R

  spatial/
    extract-environment.R
    raster-prediction.R
    suitability-map.R

  export/
    export-json.R
    export-geojson.R
    export-geotiff.R
    export-report.R

  tests/

  renv.lock
```

The worker executes only the R entry point:

```bash
Rscript main.R \
  --input /work/an_abc123/input \
  --config /work/an_abc123/config.json \
  --output /work/an_abc123/output
```

`main.R` orchestrates the internal scientific pipeline:

```text
read inputs
     ↓
validate data
     ↓
prepare spatial/environmental data
     ↓
prepare background data
     ↓
train maxnet model
     ↓
evaluate model
     ↓
predict suitability
     ↓
generate GIS/statistical outputs
     ↓
export result manifest
```

The NestJS API does not implement or need to understand the underlying scientific calculations.

---

## Progress Reporting

R writes structured JSON lines to stdout during execution.

Example (artifact entries abbreviated):

```json
{"stage":"validation","progress":10}
{"stage":"preprocessing","progress":25}
{"stage":"training","progress":45}
{"stage":"evaluation","progress":60}
{"stage":"prediction","progress":80}
{"stage":"export","progress":95}
```

The worker reads these events and updates Redis.

The frontend requests status through the API:

```http
GET /analyses/an_abc123/status
```

The API reads Redis and responds:

```json
{
  "analysisId": "an_abc123",
  "status": "running",
  "stage": "training",
  "progress": 45
}
```

Possible states include:

```text
queued
validating
preprocessing
training
evaluating
predicting
exporting
completed
failed
cancelled
```

---

## Result Manifest

Every successful analysis stores a validated manifest in Redis that points to the ten published artifacts. Scientific values are split between `execution-summary.json`, `metrics.json`, `variable-importance.json`, and `response-curves.json` rather than a synthetic aggregate result file.

Example:

```json
{
  "analysisId": "an_abc123",
  "completedAt": "2026-10-17T12:00:00.000Z",
  "resultExpiresAt": "2026-10-19T12:00:00.000Z",
  "reproducibility": {
    "inputRevision": 3,
    "configurationRevision": 2,
    "inputFingerprint": "jcs-sha256-v1:…",
    "configurationFingerprint": "jcs-sha256-v1:…",
    "seed": 42
  },
  "artifacts": [
    { "kind": "execution-summary", "filename": "execution-summary.json" },
    { "kind": "metrics", "filename": "metrics.json" },
    { "kind": "result-bundle", "filename": "ecosuitability-results.zip" }
  ]
}
```

The worker uploads the manifest and generated artifacts to object storage.

Redis then stores the temporary reference to the completed result.

---

## Data Lifecycle

```mermaid
sequenceDiagram

  participant U as User
  participant W as Web app
  participant A as API
  participant S as Object storage
  participant Q as BullMQ
  participant R as Redis
  participant K as Worker / R

  U->>W: Select files and settings

  W->>A: Create analysis

  A->>S: Store inputs and configuration
  A->>R: Initialize temporary analysis state
  A->>Q: Enqueue job

  A-->>W: Analysis ID

  Q->>K: Run job

  K->>S: Download inputs

  K->>K: Run R analysis

  K->>R: Update progress

  K->>S: Store outputs

  K->>R: Mark analysis completed

  W->>A: Request status

  A->>R: Read job state
  R-->>A: Current status
  A-->>W: Progress

  W->>A: Request results

  A->>R: Read result reference
  A->>S: Read result manifest / create signed URLs

  A-->>W: Results and artifact URLs
```

The worker **does not report progress through the API**.

It updates Redis directly.

The API acts as the controlled interface through which the frontend reads that state.

---

## Temporary Storage

Analysis data is temporary by design.

Example object layout:

```text
analyses/an_abc123/

  input/
    occurrences.xlsx
    temperature.tif
    rainfall.tif
    elevation.tif

  config/
    analysis.json

  results/
    execution-summary.json
    metrics.json
    suitability.tif
    suitability-threshold.tif
    occurrences.geojson
    background.geojson
    variable-importance.json
    response-curves.json
    run.log.txt
    ecosuitability-results.zip
```

Typical lifecycle:

```text
analysis created
      ↓
inputs stored
      ↓
analysis executed
      ↓
results available
      ↓
24–72 hour retention
      ↓
Redis state expires
      +
R2 objects automatically deleted
```

Redis TTLs and R2 lifecycle policies should use matching retention windows.

Signed URLs provide time-limited access to downloadable artifacts.

---

## Local Development

Local development uses Docker Compose.

```text
Next.js
   │
   ▼
NestJS API
   │
   ├──── Redis
   │
   ├──── BullMQ
   │
   └──── SeaweedFS
             │
             ▼
          Worker
             │
             ▼
             R
       ┌─────┼─────┐
     maxnet terra   sf
```

Expected services:

```text
web
api
worker
redis
seaweedfs
```

SeaweedFS provides an S3-compatible API locally while Cloudflare R2 provides the same storage role in production.

The R worker image includes:

- R
- `maxnet`
- `terra`
- `sf`
- GDAL
- PROJ
- GEOS
- required R/system dependencies
- `renv` dependency lock

This provides a reproducible scientific runtime across development, CI, and production.

---

## Initial Production Deployment

The application is initially intended as a helper for a single user while keeping the codebase production-ready.

A suitable first deployment is:

```text
              Next.js
                 │
                 ▼
       Small compute instance
       ┌───────────────────┐
       │ NestJS API        │
       │ BullMQ Worker     │
       │ R runtime         │
       │ maxnet/terra/sf   │
       └─────────┬─────────┘
                 │
        ┌────────┴────────┐
        ▼                 ▼
      Redis         Cloudflare R2
```

The API and worker remain separate processes even when hosted on the same machine.

Initial worker concurrency can be:

```text
1
```

This matches the expected single-user workload and prevents multiple GIS analyses from competing for memory.

For a backend-only Oracle deployment with a local frontend and Cloudflare R2,
follow [`infrastructure/docker/ORACLE.md`](infrastructure/docker/ORACLE.md).

---

## Scaling

The application boundaries allow compute to scale without redesigning the scientific workflow.

Initial:

```text
API + Worker + R
one machine
one active analysis
```

Later:

```text
API
 │
 ▼
Redis / BullMQ
 │
 ├── Worker 1 + R
 ├── Worker 2 + R
 └── Worker 3 + R

All workers
     │
     ▼
Cloudflare R2
```

Because job communication already happens through BullMQ and files already live in object storage, workers can be moved to independent machines or containers without changing the API/R contract.

---

## Security

Uploaded files are untrusted input.

The application should enforce:

- allowed file formats
- file-size limits
- MIME/type validation
- upload-count limits
- archive extraction limits
- path traversal protection
- worker execution timeouts
- memory/CPU limits
- isolated per-analysis workspaces
- rate limiting
- signed result URLs

The R pipeline must never execute user-provided R code or shell commands.

Users provide only data and validated analysis configuration.

---

## Testing

### Web

Test:

- uploads
- configuration
- progress states
- errors and warnings
- MapLibre layers
- charts
- result downloads

### API

Test:

- request validation
- uploads
- Redis integration
- BullMQ integration
- R2 integration
- status endpoints
- signed URLs
- cancellation
- error mapping

### Worker

Test:

- job processing
- isolated workspaces
- R execution
- progress parsing
- timeouts
- output validation
- cleanup
- failed-job handling

### R

Test:

- input parsing
- coordinate validation
- raster validation
- preprocessing
- background generation
- model fitting
- predictions
- evaluation metrics
- result exports

Fixed scientific fixture datasets should be used for regression testing so dependency or implementation changes do not silently alter expected model behaviour.

---

## Full End-to-End Flow

```text
1. User uploads occurrence/environmental data

2. User configures the analysis

3. Web sends POST /analyses

4. API:
   - validates request
   - generates analysis ID
   - stores inputs in R2
   - stores configuration
   - initializes Redis state
   - enqueues BullMQ job

5. Web receives analysis ID

6. Worker receives the job

7. Worker:
   - creates isolated workspace
   - downloads inputs
   - launches R

8. R:
   - validates scientific data
   - prepares environmental data
   - prepares background points
   - trains maxnet
   - evaluates model
   - predicts suitability
   - generates GIS/statistical artifacts

9. R reports progress through stdout

10. Worker updates Redis

11. Worker uploads generated artifacts to R2

12. Worker marks the analysis completed in Redis

13. Web polls the API

14. API reads Redis and reports completion

15. Web requests results

16. API returns:
    - model metrics
    - chart data
    - GIS layer information
    - signed artifact URLs

17. User explores:
    - suitability map
    - occurrence points
    - environmental layers
    - AUC/metrics
    - variable importance
    - response curves

18. User downloads desired artifacts

19. After the retention period:
    - Redis state expires
    - R2 objects are deleted
```

---

## Responsibility Boundaries

```text
Next.js
→ user experience

MapLibre
→ interactive GIS visualization

Recharts
→ statistical visualization

NestJS API
→ validation, orchestration and controlled access

Redis
→ temporary analysis state

BullMQ
→ asynchronous job delivery

Cloudflare R2 / SeaweedFS
→ temporary scientific file storage

Analysis Worker
→ isolated execution and R orchestration

R
→ scientific processing

maxnet
→ MaxEnt-style modelling

terra
→ raster GIS processing

sf
→ vector GIS processing
```

There is **no SQL database** in this architecture.

The system is designed around temporary analyses and temporary artifacts rather than persistent projects or analysis history.

## Further Detail

See `EcoSuitability-Plan.md` for the complete implementation plan, scientific contracts, validation rules, security model, testing strategy, and deployment details.
