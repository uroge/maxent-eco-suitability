import { describe, expect, it } from 'vitest';
import { clerkAppearance } from './clerk-appearance';

describe('Clerk appearance', () => {
  it('maps authentication surfaces and actions to semantic design tokens', () => {
    expect(clerkAppearance.variables.colorBackground).toBe('var(--surface)');
    expect(clerkAppearance.variables.colorPrimary).toBe('var(--primary)');
    expect(clerkAppearance.variables.colorDanger).toBe('var(--destructive)');
    expect(clerkAppearance.variables.borderRadius).toBe('var(--radius-control)');
    expect(clerkAppearance.elements.formButtonPrimary.background).toBe('var(--primary)');
    expect(clerkAppearance.elements.socialButtonsBlockButton.border).toBe(
      '1px solid var(--border-strong)'
    );
    expect(clerkAppearance.options.elevation).toBe('flush');
  });

  it('uses the brand fonts and the shared focus ring', () => {
    expect(clerkAppearance.variables.fontFamily).toContain('var(--font-geist)');
    expect(clerkAppearance.elements.headerTitle.fontFamily).toContain('var(--font-fraunces)');
    expect(clerkAppearance.elements.formFieldInput['&:focus'].boxShadow).toBe(
      '0 0 0 2px var(--background), 0 0 0 4px var(--focus)'
    );
    expect(clerkAppearance.elements.formButtonPrimary['&:focus-visible'].boxShadow).toBe(
      '0 0 0 2px var(--background), 0 0 0 4px var(--focus)'
    );
    expect(clerkAppearance.elements.footerActionLink['&:focus-visible'].boxShadow).toBe(
      '0 0 0 2px var(--background), 0 0 0 4px var(--focus)'
    );
  });

  it('gives inputs and primary actions the 44px control height', () => {
    expect(clerkAppearance.elements.formFieldInput.minHeight).toBe('2.75rem');
    expect(clerkAppearance.elements.formButtonPrimary.minHeight).toBe('2.75rem');
    expect(clerkAppearance.elements.otpCodeFieldInput.minHeight).toBe('2.75rem');
  });
});
