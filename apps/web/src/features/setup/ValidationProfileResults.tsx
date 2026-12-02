import type { AnalysisInputProfile } from '@ecosuitability/contracts';
import {
  InfoHelp,
  Alert,
  Card,
  EmptyState,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@ecosuitability/ui';
import { analysisHelp } from '../analysis/analysis-help';
import { QueryStateAlert } from '../analysis/QueryStateAlert';
import { SpatialProfilePreview } from './SpatialProfilePreview';
import { PreparationSummary } from '../analysis/PreparationSummary';
import { ValidationFindings } from './ValidationFindings';
import { ValidationSummary } from './ValidationSummary';

const values = (items: string[]): string => (items.length ? items.join(', ') : 'None detected');

export const ValidationProfileResults: React.FC<{
  profile: AnalysisInputProfile;
  onRetry: () => void;
}> = ({ profile, onRetry }) => (
  <div className="space-y-6">
    {profile.status === 'failed' ? (
      <QueryStateAlert title="Profiling failed" onRetry={onRetry} />
    ) : null}
    <ValidationSummary
      checks={profile.checks}
      duplicates={profile.occurrence.duplicateCoordinateCount ?? null}
      predictorCount={profile.rasters.length}
      records={profile.occurrence.recordCount ?? null}
    />
    {profile.blockers.length ? (
      <Alert title="Configuration required" variant="information">
        {profile.blockers.join(' ')}
      </Alert>
    ) : null}
    {profile.warnings.map((warning) => (
      <Alert title="Check before continuing" variant="warning" key={warning}>
        {warning}
      </Alert>
    ))}
    {profile.preparation ? (
      <Card className="p-6">
        <PreparationSummary preparation={profile.preparation} planned />
      </Card>
    ) : null}
    <div className="grid gap-6 xl:grid-cols-2">
      <Card className="p-6">
        <h2 className="text-heading-3">Occurrence source</h2>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">
              Records <InfoHelp label="Records">{analysisHelp.occurrence}</InfoHelp>
            </dt>
            <dd>{profile.occurrence.recordCount ?? 'Unknown'}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              Duplicates <InfoHelp label="Duplicates">{analysisHelp.duplicates}</InfoHelp>
            </dt>
            <dd>{profile.occurrence.duplicateCoordinateCount ?? 'Pending mapping'}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              CRS <InfoHelp label="CRS">{analysisHelp.crs}</InfoHelp>
            </dt>
            <dd className="font-mono text-xs">{profile.occurrence.crs ?? 'Unknown'}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              Sources{' '}
              <InfoHelp label="Sources">
                Worksheets or map layers available inside the uploaded file.
              </InfoHelp>
            </dt>
            <dd>{values(profile.occurrence.layers)}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">Columns</dt>
            <dd>{values(profile.occurrence.columns)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              Longitude candidates{' '}
              <InfoHelp label="Longitude candidates">
                Columns that may contain east–west coordinates. Confirm the correct one in
                Configuration.
              </InfoHelp>
            </dt>
            <dd>{values(profile.occurrence.longitudeCandidates)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              Latitude candidates{' '}
              <InfoHelp label="Latitude candidates">
                Columns that may contain north–south coordinates. Confirm the correct one in
                Configuration.
              </InfoHelp>
            </dt>
            <dd>{values(profile.occurrence.latitudeCandidates)}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">
              Species candidates{' '}
              <InfoHelp label="Species candidates">
                Columns that may contain species names. Confirm the correct one if your file
                contains several species.
              </InfoHelp>
            </dt>
            <dd>{values(profile.occurrence.speciesCandidates)}</dd>
          </div>
        </dl>
      </Card>
      <Card className="p-6">
        <h2 className="text-heading-3">Spatial preview</h2>
        <div className="mt-4">
          <SpatialProfilePreview profile={profile} />
        </div>
      </Card>
    </div>
    {profile.occurrence.sources.length ? (
      <Card className="overflow-hidden">
        <div className="px-6 py-5">
          <h2 className="text-heading-3">Occurrence source options</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            These are the worksheets or map layers you can choose in Configuration.
          </p>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Source</TableHead>
                <TableHead>
                  Geometry{' '}
                  <InfoHelp label="Geometry">
                    The shape stored in the source. Tabular data store locations in columns. A point
                    layer stores a map point for each location.
                  </InfoHelp>
                </TableHead>
                <TableHead>Records</TableHead>
                <TableHead>Columns</TableHead>
                <TableHead>Longitude candidates</TableHead>
                <TableHead>Latitude candidates</TableHead>
                <TableHead>Species candidates</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {profile.occurrence.sources.map((source, index) => (
                <TableRow key={`${source.source ?? 'file'}-${index}`}>
                  <TableCell>{source.source ?? 'File'}</TableCell>
                  <TableCell>{source.geometryType ?? 'Tabular'}</TableCell>
                  <TableCell>{source.recordCount ?? 'Unknown'}</TableCell>
                  <TableCell>{values(source.columns)}</TableCell>
                  <TableCell>{values(source.longitudeCandidates)}</TableCell>
                  <TableCell>{values(source.latitudeCandidates)}</TableCell>
                  <TableCell>{values(source.speciesCandidates)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    ) : null}
    {profile.rasters.length ? (
      <Card className="overflow-hidden">
        <div className="px-6 py-5">
          <h2 className="text-heading-3">
            Raster metadata{' '}
            <InfoHelp label="Raster metadata">
              Properties of the uploaded environmental map grids.
            </InfoHelp>
          </h2>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Dataset</TableHead>
                <TableHead>
                  CRS <InfoHelp label="CRS">{analysisHelp.crs}</InfoHelp>
                </TableHead>
                <TableHead>
                  Dimensions{' '}
                  <InfoHelp label="Dimensions">
                    Number of columns by number of rows in the map grid.
                  </InfoHelp>
                </TableHead>
                <TableHead>
                  Resolution{' '}
                  <InfoHelp label="Resolution">
                    Width by height of one grid cell, in the units of the coordinate reference
                    system.
                  </InfoHelp>
                </TableHead>
                <TableHead>
                  Nodata{' '}
                  <InfoHelp label="Nodata">
                    The value reserved for cells where the environmental measurement is missing.
                  </InfoHelp>
                </TableHead>
                <TableHead>
                  Aligned{' '}
                  <InfoHelp label="Aligned">
                    Whether this grid lines up with the first predictor grid. The analysis checks
                    the selected layers together.
                  </InfoHelp>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {profile.rasters.map((raster) => (
                <TableRow key={raster.datasetId}>
                  <TableCell className="font-mono text-xs">{raster.datasetId}</TableCell>
                  <TableCell className="max-w-48 truncate font-mono text-xs">
                    {raster.crs}
                  </TableCell>
                  <TableCell>
                    {raster.width} × {raster.height}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {raster.resolution.join(' × ')}
                  </TableCell>
                  <TableCell>{raster.nodata ?? 'None'}</TableCell>
                  <TableCell>{raster.alignedToReference ? 'Yes' : 'No'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    ) : (
      <EmptyState title="No raster metadata" description="No predictor raster could be profiled." />
    )}
    <ValidationFindings checks={profile.checks} status={profile.status} />
  </div>
);
