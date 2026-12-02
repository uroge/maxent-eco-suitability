import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ClerkProvider } from '@clerk/nextjs';
import '@fontsource-variable/fraunces/opsz.css';
import '@fontsource-variable/fraunces/opsz-italic.css';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import 'maplibre-gl/dist/maplibre-gl.css';
import { appearanceBootstrapScript } from '@/appearance';
import { getConfiguredBrand } from '@/brand';
import { clerkAppearance } from '@/clerk-appearance';
import { AppearanceController } from '@/components/AppearanceController';
import './globals.css';

export const metadata: Metadata = {
  title: 'EcoSuitability',
  description: 'Environmental and species suitability analysis.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const brand = getConfiguredBrand();

  return (
    <html
      lang="en"
      data-brand={brand}
      data-theme="light"
      data-appearance="system"
      className="h-full antialiased"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: appearanceBootstrapScript }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ClerkProvider appearance={clerkAppearance} signInUrl="/sign-in" signUpUrl="/sign-up">
          <AppearanceController />
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
