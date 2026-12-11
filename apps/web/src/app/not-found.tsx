import Link from 'next/link';
import { Button } from '@ecosuitability/ui';
import { AppHeader } from '@/components/AppHeader';
import { StatePanel } from '@/components/StatePanel';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader />
      <main className="flex flex-1 flex-col">
        <StatePanel
          actions={
            <>
              <Button asChild>
                <Link href="/">Back to home</Link>
              </Button>
              <Button asChild variant="secondary">
                <Link href="/analyses/new">Start a new analysis</Link>
              </Button>
            </>
          }
          description="The address may be mistyped, or the page has moved. Analyses have their own links and expire after 48 hours."
          eyebrow="Page not found"
          title="We couldn’t find that page"
        />
      </main>
    </div>
  );
}
