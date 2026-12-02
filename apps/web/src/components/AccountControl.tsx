'use client';

import Link from 'next/link';
import { UserButton, useAuth } from '@clerk/nextjs';
import { Button } from '@ecosuitability/ui';

export const AccountControl: React.FC = () => {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return <span aria-hidden="true" className="size-10 rounded-pill bg-muted" />;
  }

  if (isSignedIn) {
    return (
      <span className="inline-flex size-10 items-center justify-center">
        <UserButton />
      </span>
    );
  }

  return (
    <Button asChild size="sm" variant="ghost">
      <Link href="/sign-in">Sign in</Link>
    </Button>
  );
};
