import { ContentPage } from '@/components/ContentPage';

export default function HelpPage() {
  return (
    <ContentPage
      eyebrow="Support"
      title="Preparing a successful analysis"
      intro="Most failures are caused by ambiguous occurrence fields, missing coordinate reference systems, incompatible raster grids, or insufficient predictor coverage."
      sections={[
        {
          id: 'before-upload',
          title: 'Before upload',
          content: (
            <ul>
              <li>Use one occurrence dataset.</li>
              <li>Keep Shapefile components under one basename.</li>
              <li>Provide one predictor per GeoTIFF or ZIP.</li>
              <li>
                Give CSV and XLSX coordinates as unambiguous numeric longitude and latitude fields.
              </li>
            </ul>
          ),
        },
        {
          id: 'during-setup',
          title: 'During setup',
          content: (
            <p>
              Warnings describe recoverable conditions. Blockers require a mapping or policy choice.
              If a file upload is interrupted, reselect the same local file: browsers do not restore
              file contents after refresh unless a retained file handle is available.
            </p>
          ),
        },
        {
          id: 'after-execution',
          title: 'After execution',
          content: (
            <p>
              Download important artifacts before the displayed expiry. Signed download URLs are
              short-lived; returning to Downloads creates a fresh URL while the 48-hour result
              record still exists.
            </p>
          ),
        },
      ]}
    />
  );
}
