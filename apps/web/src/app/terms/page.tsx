import { ContentPage } from '@/components/ContentPage';

export default function TermsPage() {
  return (
    <ContentPage
      eyebrow="Draft · owner review required"
      title="Terms of use"
      intro="This concise draft reflects actual application behavior and requires owner and legal review before production use."
      sections={[
        {
          id: 'acceptable-use',
          title: 'Acceptable use',
          content: (
            <p>
              Use the service only with data you are authorized to process. Do not upload secrets,
              malicious archives, unlawful content, or data whose temporary processing is
              prohibited.
            </p>
          ),
        },
        {
          id: 'scientific-responsibility',
          title: 'Scientific responsibility',
          content: (
            <p>
              Outputs are reproducible modelling aids, not guarantees of species presence,
              regulatory conclusions, or professional ecological advice. You are responsible for
              study design, data quality, interpretation, and downstream decisions.
            </p>
          ),
        },
        {
          id: 'availability-and-deletion',
          title: 'Availability and deletion',
          content: (
            <p>
              Analyses and downloads are temporary and may expire after 48 hours. Cancellation is
              final. Service limits, dependency failures, and retention cleanup may make data
              unavailable, so retain source data and download required outputs promptly.
            </p>
          ),
        },
      ]}
    />
  );
}
