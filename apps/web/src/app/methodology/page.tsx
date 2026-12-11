import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@ecosuitability/ui';
import { ContentPage } from '@/components/ContentPage';
import { aucBandRange, aucBands } from '@/features/results/metric-interpretation';

export default function MethodologyPage() {
  return (
    <ContentPage
      eyebrow="Open methodology"
      title="How EcoSuitability works"
      intro="EcoSuitability validates one occurrence dataset and selected environmental rasters, then fits a deterministic maxnet model in an isolated R service."
      sections={[
        {
          id: 'inputs',
          title: 'Inputs and validation',
          content: (
            <>
              <p>
                Occurrence records may be CSV, XLSX, GeoJSON, GeoPackage, or Shapefile components.
                Predictors are GeoTIFFs or ZIP archives containing one GeoTIFF.
              </p>
              <ul>
                <li>Profiling identifies the source structure and likely column mappings.</li>
                <li>
                  A second preflight applies the final coordinate, coverage, raster-grid, and model
                  policies.
                </li>
                <li>
                  Exact duplicate coordinates are excluded automatically and deterministically.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: 'model',
          title: 'Model',
          content: (
            <p>
              Suitability is modelled with MaxEnt through the R <code>maxnet</code> package. Every
              result records its random seed and fingerprints of the inputs and configuration, so a
              run can be traced and repeated.
            </p>
          ),
        },
        {
          id: 'evaluation',
          title: 'Evaluation',
          content: (
            <p>
              Choose either one held-out train/test split or k-fold evaluation. Results report
              pooled held-out ROC points, per-run sample counts and AUC values, aggregate AUC
              statistics, and the maximum-sensitivity-plus-specificity threshold.
            </p>
          ),
        },
        {
          id: 'interpreting-auc',
          title: 'Interpreting AUC',
          content: (
            <>
              <p>
                Results label the mean held-out AUC with the conventional bands below (Swets 1988;
                Hosmer and Lemeshow). TSS is not reported.
              </p>
              <Table aria-label="AUC interpretation bands">
                <TableHeader>
                  <TableRow>
                    <TableHead>Mean AUC</TableHead>
                    <TableHead>Label shown on results</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {aucBands.map((band, index) => (
                    <TableRow key={band.label}>
                      <TableCell className="whitespace-nowrap font-mono text-data">
                        {aucBandRange(index)}
                      </TableCell>
                      <TableCell>{band.label}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <p>
                These labels are a reading aid, not a verdict. AUC depends on sampling design,
                background selection, and study extent, so compare it with the response curves and
                your knowledge of the species.
              </p>
            </>
          ),
        },
        {
          id: 'outputs',
          title: 'Outputs and limits',
          content: (
            <p>
              Outputs include execution provenance, metrics, permutation importance, response
              curves, continuous and threshold COG rasters, occurrence and background vectors, a run
              log, and a verified ZIP bundle. These are model products—not proof of presence, causal
              inference, or a substitute for domain review.
            </p>
          ),
        },
      ]}
    />
  );
}
