import { ClerkProvider } from '@clerk/nextjs';
import type React from 'react';

type ClerkAppearance = NonNullable<React.ComponentProps<typeof ClerkProvider>['appearance']>;

const focusRing = '0 0 0 2px var(--background), 0 0 0 4px var(--focus)';

const controlHeight = '2.75rem';

const sansStack = 'var(--font-geist), ui-sans-serif, system-ui, sans-serif';

// Text fields show focus on click too, not only from the keyboard.
const fieldFocus = { borderColor: 'var(--focus)', boxShadow: focusRing };

export const clerkAppearance = {
  theme: 'simple',
  options: {
    elevation: 'flush',
    logoPlacement: 'none',
    socialButtonsPlacement: 'top',
    socialButtonsVariant: 'blockButton',
  },
  variables: {
    colorBackground: 'var(--surface)',
    colorBorder: 'var(--border)',
    colorDanger: 'var(--destructive)',
    colorForeground: 'var(--foreground)',
    colorInput: 'var(--surface)',
    colorInputForeground: 'var(--foreground)',
    colorMuted: 'var(--muted)',
    colorMutedForeground: 'var(--muted-foreground)',
    colorNeutral: 'var(--foreground)',
    colorPrimary: 'var(--primary)',
    colorPrimaryForeground: 'var(--primary-foreground)',
    colorRing: 'var(--focus)',
    colorShadow: 'var(--foreground)',
    colorSuccess: 'var(--success)',
    colorWarning: 'var(--warning)',
    borderRadius: 'var(--radius-control)',
    fontFamily: sansStack,
    fontFamilyButtons: sansStack,
    fontSize: '0.875rem',
  },
  elements: {
    rootBox: { width: '100%' },
    cardBox: { boxShadow: 'none', width: '100%' },
    card: {
      background: 'transparent',
      border: 'none',
      boxShadow: 'none',
      padding: '0',
      width: '100%',
    },
    header: { alignItems: 'flex-start', textAlign: 'left' },
    headerTitle: {
      color: 'var(--foreground)',
      fontFamily: 'var(--font-fraunces), Georgia, serif',
      fontSize: 'var(--type-heading-2)',
      fontWeight: 400,
      letterSpacing: '-0.02em',
      lineHeight: 1.15,
    },
    headerSubtitle: { color: 'var(--muted-foreground)' },
    socialButtonsBlockButton: {
      '&:focus-visible': { boxShadow: focusRing },
      '&:hover': { background: 'var(--muted)' },
      background: 'transparent',
      border: '1px solid var(--border-strong)',
      boxShadow: 'none',
      color: 'var(--foreground)',
      minHeight: controlHeight,
    },
    socialButtonsBlockButtonText: { color: 'var(--foreground)', fontWeight: 500 },
    dividerLine: { background: 'var(--border)' },
    dividerText: {
      color: 'var(--muted-foreground)',
      fontSize: 'var(--type-label)',
      letterSpacing: '0.08em',
      textTransform: 'uppercase',
    },
    formFieldLabel: { color: 'var(--foreground)', fontWeight: 500 },
    formFieldInput: {
      '&:focus': fieldFocus,
      '&:hover': { borderColor: 'var(--border-strong)' },
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      boxShadow: 'none',
      color: 'var(--foreground)',
      minHeight: controlHeight,
    },
    formButtonPrimary: {
      '&:focus-visible': { boxShadow: focusRing },
      '&:hover': { background: 'var(--primary-hover)' },
      background: 'var(--primary)',
      boxShadow: 'none',
      color: 'var(--primary-foreground)',
      fontWeight: 600,
      minHeight: controlHeight,
    },
    otpCodeFieldInput: {
      '&:focus': fieldFocus,
      border: '1px solid var(--border)',
      minHeight: controlHeight,
    },
    formFieldErrorText: { color: 'var(--destructive)' },
    alert: {
      background: 'var(--destructive-surface)',
      border: '1px solid var(--destructive-border)',
      borderRadius: 'var(--radius-card)',
    },
    alertIcon: { color: 'var(--destructive)' },
    alertText: { color: 'var(--foreground)' },
    footer: { background: 'transparent' },
    footerActionText: { color: 'var(--muted-foreground)' },
    footerActionLink: {
      '&:focus-visible': { borderRadius: 'var(--radius-sm)', boxShadow: focusRing },
      '&:hover': { color: 'var(--primary-hover)', textDecoration: 'underline' },
      color: 'var(--primary)',
      fontWeight: 600,
      textUnderlineOffset: '4px',
    },
    identityPreview: { background: 'var(--muted)', border: '1px solid var(--border)' },
    identityPreviewText: { color: 'var(--foreground)' },
    identityPreviewEditButton: { color: 'var(--primary)' },
    formResendCodeLink: { '&:focus-visible': { boxShadow: focusRing }, color: 'var(--primary)' },
  },
} as const satisfies ClerkAppearance;
