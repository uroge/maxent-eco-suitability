import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  Alert,
  AnimatedBrandMark,
  Badge,
  BrandLockup,
  BrandMark,
  BrandedLoading,
  Button,
  Card,
  EmptyState,
  FormField,
  IconButton,
  InfoHelp,
  Input,
  Progress,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from './index';

afterEach(cleanup);

describe('shared UI primitives', () => {
  it('renders button variants and disabled semantics', () => {
    render(
      <>
        <Button variant="primary">Primary action</Button>
        <Button disabled variant="destructive">
          Delete analysis
        </Button>
        <Button loading>Running analysis</Button>
      </>
    );

    expect(screen.getByRole('button', { name: 'Primary action' }).className).toContain(
      'bg-primary'
    );
    expect(
      (screen.getByRole('button', { name: 'Delete analysis' }) as HTMLButtonElement).disabled
    ).toBe(true);
    expect(screen.getByRole('button', { name: 'Running analysis' }).getAttribute('aria-busy')).toBe(
      'true'
    );
  });

  it.each([
    [
      'primary',
      'bg-primary',
      'hover:bg-primary-hover',
      'active:brightness-95',
      'disabled:bg-disabled',
    ],
    [
      'secondary',
      'bg-secondary',
      'hover:bg-accent',
      'active:brightness-95',
      'disabled:bg-disabled',
    ],
    [
      'outline',
      'border-border-strong',
      'hover:bg-muted',
      'active:bg-accent',
      'disabled:bg-disabled',
    ],
    [
      'inverse',
      'border-inverse-foreground/30',
      'hover:bg-inverse-foreground/10',
      'active:bg-inverse-foreground/15',
      'disabled:bg-inverse-disabled',
    ],
    [
      'accent',
      'bg-lichen',
      'hover:bg-lichen-hover',
      'active:brightness-95',
      'disabled:bg-disabled',
    ],
    ['ghost', 'bg-transparent', 'hover:bg-muted', 'active:bg-accent', 'disabled:bg-disabled'],
    [
      'destructive',
      'bg-destructive',
      'hover:brightness-95',
      'active:brightness-90',
      'disabled:bg-disabled',
    ],
  ] as const)(
    'renders the %s button variant',
    (variant, baseClass, hoverClass, activeClass, disabledClass) => {
      render(<Button variant={variant}>{variant}</Button>);

      const classes = screen.getByRole('button', { name: variant }).className;
      expect(classes).toContain(baseClass);
      expect(classes).toContain(hoverClass);
      expect(classes).toContain(activeClass);
      expect(classes).toContain('focus-visible:ring-2');
      expect(classes).toContain(disabledClass);
    }
  );

  it('passes button styling and disabled behavior to an asChild link', () => {
    const onClick = vi.fn();

    render(
      <Button asChild disabled onClick={onClick}>
        <a href="/analyses/new">Start analysis</a>
      </Button>
    );

    const link = screen.getByRole('link', { name: 'Start analysis' });
    fireEvent.click(link);

    expect(link.getAttribute('href')).toBe('/analyses/new');
    expect(link.getAttribute('aria-disabled')).toBe('true');
    expect(onClick).not.toHaveBeenCalled();
  });

  it('renders status badges, cards, and labelled icon controls', () => {
    render(
      <>
        <Badge variant="success">Validated</Badge>
        <Card aria-label="Analysis summary">Summary</Card>
        <IconButton label="Open map inspector">Map</IconButton>
      </>
    );

    expect(screen.getByText('Validated').className).toContain('bg-success-surface');
    expect(screen.getByRole('region', { name: 'Analysis summary' }).className).toContain(
      'shadow-card'
    );
    expect(screen.getByRole('button', { name: 'Open map inspector' })).toBeDefined();
  });

  it('gives buttons 44px targets by default and 52px when large', () => {
    render(
      <>
        <Button>Default</Button>
        <Button size="lg">Large</Button>
        <IconButton label="Zoom in">+</IconButton>
      </>
    );

    expect(screen.getByRole('button', { name: 'Default' }).className).toContain('min-h-11');
    expect(screen.getByRole('button', { name: 'Large' }).className).toContain('min-h-13');
    expect(screen.getByRole('button', { name: 'Zoom in' }).className).toContain('size-11');
  });

  it('renders pill badges with an optional decorative status dot', () => {
    render(
      <Badge dot variant="warning">
        3 duplicates
      </Badge>
    );

    const badge = screen.getByText('3 duplicates');
    expect(badge.className).toContain('rounded-pill');
    expect(badge.querySelector('[data-slot="badge-dot"]')?.getAttribute('aria-hidden')).toBe(
      'true'
    );
  });

  it.each(['information', 'success', 'warning', 'destructive'] as const)(
    'renders a %s alert with a tone icon, a title and a body',
    (variant) => {
      render(
        <Alert title="CRS mismatch" variant={variant}>
          Reproject the predictor before uploading.
        </Alert>
      );

      const alert = screen.getByRole('status');
      expect(alert.textContent).toContain('CRS mismatch');
      expect(alert.textContent).toContain('Reproject the predictor before uploading.');
      expect(alert.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    }
  );

  it('marks an active progress bar so it can animate, and bounds its value', () => {
    render(<Progress active aria-label="Uploading predictor" value={140} />);

    const progress = screen.getByRole('progressbar', { name: 'Uploading predictor' });
    expect(progress.getAttribute('aria-valuenow')).toBe('100');
    expect(progress.getAttribute('data-state')).toBe('active');
  });

  it('renders 44px inputs that expose their invalid state', () => {
    render(<Input aria-label="Species name" invalid />);

    const input = screen.getByRole('textbox', { name: 'Species name' });
    expect(input.className).toContain('min-h-11');
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });

  it('renders segmented tabs whose active trigger is raised', () => {
    render(
      <Tabs defaultValue="map">
        <TabsList aria-label="Result sections" variant="segmented">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="map">Map</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">Overview panel</TabsContent>
        <TabsContent value="map">Map panel</TabsContent>
      </Tabs>
    );

    expect(screen.getByRole('tablist', { name: 'Result sections' }).className).toContain(
      'bg-muted'
    );
    const active = screen.getByRole('tab', { name: 'Map' });
    expect(active.getAttribute('aria-selected')).toBe('true');
    expect(active.className).toContain('data-[state=active]:bg-surface');
  });

  it('offers a floating card variant with the panel radius and long shadow', () => {
    render(
      <Card aria-label="Layers" variant="floating">
        Layers
      </Card>
    );

    const card = screen.getByRole('region', { name: 'Layers' });
    expect(card.className).toContain('rounded-2xl');
    expect(card.className).toContain('shadow-overlay');
  });

  it('renders an empty state with an optional illustration', () => {
    render(
      <EmptyState
        description="Start an analysis to see results here."
        illustration={<svg aria-hidden="true" data-testid="leaf" />}
        title="No results yet"
      />
    );

    expect(screen.getByRole('heading', { name: 'No results yet' })).toBeDefined();
    expect(screen.getByTestId('leaf')).toBeDefined();
  });

  it('opens info help on focus and dismisses it with Escape', () => {
    render(<InfoHelp label="Threshold">A suitability cutoff.</InfoHelp>);

    const trigger = screen.getByRole('button', { name: 'About Threshold' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => trigger.focus());

    expect(screen.getByRole('tooltip').textContent).toBe('A suitability cutoff.');
    expect(trigger.getAttribute('aria-describedby')).toBe(screen.getByRole('tooltip').id);

    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('opens info help on pointer hover and dismisses it on an outside press', async () => {
    render(
      <>
        <InfoHelp label="Threshold">A suitability cutoff.</InfoHelp>
        <button type="button">Continue</button>
      </>
    );

    const trigger = screen.getByRole('button', { name: 'About Threshold' });
    fireEvent.pointerMove(trigger, { pointerType: 'mouse' });

    expect((await screen.findByRole('tooltip')).textContent).toBe('A suitability cutoff.');
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('closes activated help when another tooltip opens', () => {
    render(
      <>
        <InfoHelp label="Threshold">A suitability cutoff.</InfoHelp>
        <InfoHelp label="Coverage">The share of locations with data.</InfoHelp>
      </>
    );

    fireEvent.click(screen.getByRole('button', { name: 'About Threshold' }));
    expect(screen.getByRole('tooltip').textContent).toBe('A suitability cutoff.');

    act(() => screen.getByRole('button', { name: 'About Coverage' }).focus());
    expect(screen.getByRole('tooltip').textContent).toBe('The share of locations with data.');
  });

  it('toggles help on activation without submitting a form', () => {
    const submit = vi.fn();

    render(
      <form onSubmit={submit}>
        <FormField
          htmlFor="folds"
          label="Folds"
          description="Choose how many groups to make."
          help="Each group gets one turn as the test set."
        >
          {({ describedBy }) => <Input id="folds" aria-describedby={describedBy} />}
        </FormField>
      </form>
    );

    const trigger = screen.getByRole('button', { name: 'About Folds' });
    expect(
      screen.getByRole('textbox', {
        name: 'Folds',
        description: 'Choose how many groups to make.',
      })
    ).toBeDefined();

    fireEvent.click(trigger);
    expect(screen.getByRole('tooltip').textContent).toBe(
      'Each group gets one turn as the test set.'
    );
    fireEvent.pointerDown(trigger);
    fireEvent.click(trigger, { detail: 1 });
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(submit).not.toHaveBeenCalled();
  });

  it('renders accessible static and animated brand marks from the shared geometry', () => {
    const { container } = render(
      <>
        <BrandMark data-testid="decorative-mark" />
        <BrandMark title="EcoSuitability contour mark" />
        <AnimatedBrandMark title="Loading EcoSuitability" />
      </>
    );

    expect(screen.getByTestId('decorative-mark').getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('img', { name: 'EcoSuitability contour mark' })).toBeDefined();
    expect(screen.getByRole('img', { name: 'Loading EcoSuitability' })).toBeDefined();
    expect(container.querySelectorAll('svg path')).toHaveLength(9);
  });

  it('renders lockup tones and a branded live loading state', () => {
    render(
      <>
        <BrandLockup descriptor="Suitability analysis" />
        <BrandLockup descriptor="Inverse treatment" tone="inverse" />
        <BrandedLoading description="Retrieving result metadata." label="Loading analysis…" />
      </>
    );

    expect(screen.getByText('Suitability analysis').className).toContain('text-muted-foreground');
    expect(screen.getByText('Inverse treatment').className).toContain('text-inverse-muted');
    expect(screen.getByRole('status').getAttribute('aria-live')).toBe('polite');
    expect(screen.getByText('Loading analysis…')).toBeDefined();
  });
});
