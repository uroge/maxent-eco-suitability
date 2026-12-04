# Design System

## Architecture

`@ecosuitability/ui` owns shared semantic tokens and reusable application
primitives. The web application imports `@ecosuitability/ui/styles.css` once
from its global CSS and consumes components through the package root export.

Tokens have three layers:

1. Primitive variables (`--palette-*`, `--suitability-*`, `--type-*`,
   `--radius-*`, `--z-*`, `--duration-*`) define raw values.
2. Semantic variables map those primitives to roles such as `background`,
   `surface`, `foreground`, `border`, `primary` and the status colours, once
   per theme.
3. Components use semantic Tailwind utilities such as `bg-surface`,
   `text-muted-foreground`, `border-border`, `bg-primary` and `ring-focus`.

Feature code must not introduce raw colour values or EcoSuitability-specific
colours; add or reuse a semantic role instead.

## Palette Roles

The default palette ("Field Journal") pairs a warm bone ground with forest ink
and a deep canopy hero. It is client-neutral: no deployment names appear in it.

| Role                                                         | Light                   | Dark                      | Use                                                     |
| ------------------------------------------------------------ | ----------------------- | ------------------------- | ------------------------------------------------------- |
| `background`                                                 | bone                    | night                     | Page ground                                             |
| `surface` / `surface-subtle` / `muted`                       | paper / warm / stone    | understory / bark / muted | Cards, inset areas, quiet fills                         |
| `foreground` / `muted-foreground`                            | ink / bark              | mist / fog                | Body text and secondary text                            |
| `border` / `border-strong`                                   | hairlines               | night hairlines           | Dividers; control outlines use `border-strong`          |
| `primary` / `primary-hover` / `primary-foreground`           | forest                  | sage                      | The main action and links                               |
| `secondary`, `accent`, `selected` (+ `-foreground`)          | stone, sprout           | night sprout              | Neutral buttons, selection and selected-state fills     |
| `eyebrow`                                                    | moss                    | night moss                | Uppercase section labels                                |
| `lichen` / `lichen-hover` / `lichen-foreground`              | lichen                  | night lichen              | The single bright accent: one call to action per screen |
| `hero` / `hero-foreground`                                   | canopy                  | night canopy              | Strong editorial panels (landing, auth, run splash)     |
| `inverse-foreground` / `inverse-muted` / `inverse-disabled*` | mist                    | mist                      | Text and outlined controls placed on `hero`             |
| `ember`                                                      | ember                   | night ember               | Map cutoff highlights and the legend threshold marker   |
| `focus`                                                      | deep lichen             | night lichen              | Focus rings                                             |
| `information`, `success`, `warning`, `destructive`           | lake, fern, ochre, rust | lighter tints             | Status, with `-foreground`, `-surface` and `-border`    |
| `disabled` / `disabled-foreground`                           | stone                   | night bark                | Disabled controls                                       |
| `overlay`                                                    | translucent ink         | translucent black         | Dialog and sheet scrims                                 |

Status hues are deliberately distinct from the brand forest so a success chip
never reads as a brand chip. The light theme's `focus` uses a deeper lichen so
the ring keeps 3:1 against the bone ground.

## Contrast Rules

`packages/ui/src/tokens.test.ts` resolves every pair below in both themes and
fails the UI test suite when one drops under its threshold:

- 4.5:1 for text pairs: `foreground` and `muted-foreground` on every surface,
  each `*-foreground` on its fill, `eyebrow` and `primary` on the page and
  surface, `inverse-foreground`, `inverse-muted`, `hero-foreground` and
  `lichen` on `hero`, and each status colour on its `-surface`.
- 3:1 for non-text marks: `focus` against `background` and `surface`, `ember`
  against `surface`, occurrence points (point or ring) against both ends of the
  suitability ramp, and each `--series-*` colour against `surface`.

Text set on a hero map or other imagery sits on a solid or floating surface,
never directly on the picture.

## Radii And Elevation

| Utility                     | Token              | Value | Use                                   |
| --------------------------- | ------------------ | ----- | ------------------------------------- |
| `rounded-sm`                | `--radius-sm`      | 6px   | Checkboxes and small marks            |
| `rounded-md` / `rounded-lg` | `--radius-control` | 10px  | Buttons, inputs, menu items           |
| `rounded-xl`                | `--radius-card`    | 16px  | Cards, alerts, hero map frames        |
| `rounded-2xl`               | `--radius-panel`   | 24px  | Floating panels, dialogs, hero panels |
| `rounded-pill`              | `--radius-pill`    | pill  | Badges, segmented tracks, dots        |

Elevation has three steps. `shadow-card` is near invisible and only separates a
card from the ground; `shadow-panel` lifts sidebars and sticky panels;
`shadow-overlay` is reserved for content that floats over other content:
dialogs, menus, tooltips and floating map panels. Stacking uses the `--z-*`
tokens through the variable shorthand (`z-(--z-overlay)`); Tailwind v4 has no
z-index theme namespace, so named `z-overlay` classes generate nothing.

## Typography

Three families carry distinct jobs:

- **Fraunces** (`font-serif`) is the editorial voice. Use it only for page
  titles and editorial section headings, the landing and auth heroes, the wordmark, and species names (in
  italic). Never use it for controls, labels, tables, or body copy.
- **Geist** (`font-sans`) sets every interface string.
- **Geist Mono** (`font-mono`) sets technical values: coordinates, metrics,
  identifiers, checksums, and filenames.

Use the named scale instead of arbitrary sizes: `text-display` (72/76),
`text-heading-1` (44/50), `text-heading-2` (28/34), `text-heading-3` (18/26),
`text-body` (16/26), `text-small` (14/22), `text-label` (12/16, semibold, wide
tracking; pair with `uppercase` for eyebrows), and `text-data` (13/20, for mono
values). Tailwind's `text-xs` and `text-sm` remain available for dense UI.
Fonts are self-hosted with `font-display: swap`; Geist falls back to a
size-adjusted local Arial face so the swap does not shift layout.

## Theme And Brand

The root HTML element owns theme state:

```html
<html data-brand="client-42" data-theme="light" data-appearance="system"></html>
```

`data-brand` selects a client theme; `data-theme` selects the resolved light or
dark tokens. An inline script applies the stored `light`, `dark`, or `system`
appearance before paint. System appearance continues to track operating-system
changes only when the stored mode is `system`.

`CLIENT_BRAND` is an optional build-time, server-only identifier. It accepts
any lowercase kebab-case slug; no registry exists in application code. When it
is absent or invalid, the neutral token theme applies and `data-brand` is
omitted.

```sh
# Deployment-selected identifier
CLIENT_BRAND=client-42
```

For Docker builds, provide `CLIENT_BRAND` as a build argument. It is not a
secret and must not be prefixed with `NEXT_PUBLIC_`. Browser-safe API settings
remain `NEXT_PUBLIC_*` values.

## Client Overrides

The shared package provides neutral default tokens only. A client deployment
may add a separate stylesheet with selectors such as
`[data-brand='client-42'][data-theme='light']` and
`[data-brand='client-42'][data-theme='dark']`, then set `CLIENT_BRAND` during
its image build. That stylesheet belongs to the deployment, not this repository
or a TypeScript registry.

Override semantic roles only, never `--palette-*` primitives or component
classes. Themeable roles:

- Ground and text: `background`, `surface`, `surface-subtle`, `muted`,
  `foreground`, `muted-foreground`, `border`, `border-strong`.
- Actions: `primary`, `primary-hover`, `primary-foreground`, `secondary`,
  `secondary-foreground`, `accent`, `accent-foreground`, `selected`,
  `selected-foreground`, `focus`, `disabled`, `disabled-foreground`.
- Brand accents: `eyebrow`, `lichen`, `lichen-hover`, `lichen-foreground`,
  `hero`, `hero-foreground`, `inverse-foreground`, `inverse-muted`,
  `inverse-disabled`, `inverse-disabled-foreground`.
- Status: `information`, `success`, `warning`, `destructive`, each with
  `-foreground`, `-surface` and `-border`.
- Map highlight: `ember`; scrim: `overlay`.
- Charts and maps: `chart-primary`, `chart-secondary`, `chart-grid`,
  `chart-axis`, the `series-*` predictor colours, `map-occurrence`,
  `map-occurrence-ring`, `map-background-point`,
  `exploration-overlay`, `exploration-area`, `exploration-area-halo`, and the
  `map-hero-*` illustration colours.
- Elevation: `--shadow-card`, `--shadow-panel`, `--shadow-overlay`.

Keep the suitability ramp (`--suitability-*`) unchanged: it is mirrored in the
contracts package and the tile service. Before release, check the override in
both themes:

1. Every 4.5:1 text pair and 3:1 mark pair listed under Contrast Rules.
2. `ember` and `exploration-overlay` stay distinguishable from every
   suitability stop, and occurrence points keep 3:1 on both ramp ends.
3. `series-*` colours keep 3:1 on `surface` and stay apart in lightness.
4. The visual suite passes with the brand stylesheet loaded; its axe pass
   catches contrast failures in rendered screens.

## Map Ramps And Overlays

Suitability uses the six-stop Terrain ramp (`--suitability-0` to
`--suitability-5`: sand, meadow, forest), which darkens monotonically so it
reads in greyscale. Viridis stays available as an alternative: the map's layer
panel switches the suitability tiles and legend between the two for the session.
The same stops live in `suitabilityRamps` in
`@ecosuitability/contracts` (used for API legends) and in the tile service's
colour map; change all three together. Charts use `--chart-primary`,
`--chart-secondary`, `--chart-grid` and `--chart-axis` rather than ramp stops,
and occurrence points use `--map-occurrence` with a `--map-occurrence-ring`
outline so they stay visible on every stop.

The landing hero draws an illustrative map, not real data, from the
`--map-hero-ground`, `--map-hero-topo`, `--map-hero-water`,
`--map-hero-water-line`, `--map-hero-road` and `--map-hero-contour` tokens with
Terrain ramp bands on top. Panels laid over a map (legend, inspector, layer
controls, the hero's example card) use `Card variant="floating"` so text always
sits on a surface; MapLibre's own zoom controls are restyled in the web app's
global CSS to the same surface, border and 44px size.

`--exploration-overlay` (ember) colors the cells that meet the exploratory cutoff;
the raster worker hatches them with diagonal stripes over a lighter tint so the
ramp beneath stays readable. `--exploration-area` is the drawn area's dashed ink
outline and `--exploration-area-halo` the wide paper line beneath it, so the area
reads on any ramp or basemap. All three accept any CSS color; a client override
must stay distinguishable from both suitability ramps (a contracts test checks
the default ember against every stop).

## Brand Identity

`BrandMark` draws the Contour Leaf: a leaf outline whose inner veins are
topographic contours (scaled 0.66 and 0.33 about the focal point) converging on
a single lichen occurrence point, with a short stem. All variants come from one
geometry source, and strokes scale with the mark — there are no hairline
non-scaling strokes.

| Variant   | Use at         | Drawn parts                                   |
| --------- | -------------- | --------------------------------------------- |
| `full`    | 48px+          | Stem, leaf, two contours, point               |
| `compact` | 24–47px        | Stem, leaf, one heavier contour, larger point |
| `favicon` | 32px and below | Leaf outline and an enlarged point            |

`BrandLockup` pairs the mark with the Fraunces wordmark in three layouts:
`horizontal` (with optional descriptor), `stacked` (mark above wordmark and an
uppercase descriptor), and `app-bar` (compact mark and wordmark only). Use the
default tone on normal surfaces and `inverse` on `hero` or other strong
surfaces. `AnimatedBrandMark` animates exactly the same geometry.

Never render the mark below 16px; use `favicon` from 16–32px, `compact` from
24–47px in interface chrome, and `full` at 48px and above.

Do:

- Use the default tone (forest strokes) on bone, paper and stone surfaces, and
  the inverse tone (mist strokes) on canopy and other strong surfaces.
- Let the lockup sit on plain backgrounds; on imagery, place it on a canopy
  tile.
- Keep clear space around the mark equal to at least one quarter of its width.

Don't:

- Don't add a second accent: the occurrence point is the only lichen element. On light surfaces it carries
  a thin ring in the stroke colour (`pointRing`).
- Don't redraw, rotate, stretch, recolour the contours individually, or add
  other imagery to the mark.

## Motion Tiers

Every loader is the same mark, scaled to how long the wait is:

| Tier         | Wait       | Component                       | Behaviour                                                                        |
| ------------ | ---------- | ------------------------------- | -------------------------------------------------------------------------------- |
| Inline pulse | under 0.5s | `InlinePulse`, `Button loading` | Favicon geometry; the point breathes                                             |
| Panel trace  | 0.5–10s    | `BrandedLoading`                | Contours loop as moving dashes around a faint leaf track                         |
| Full mark    | over 10s   | `AnimatedBrandMark`             | Stem and contours trace in, the point drops with two ripple rings, then breathes |

Interface transitions use `--duration-fast` (120ms) for hover, press and focus
feedback and `--duration-normal` (180ms) for panels and progress, both with
`--ease-standard`. Animate colour, opacity and shadow; reserve movement for the
loaders above and the hero `ContourTexture` drift.

Reduced-motion mode shows the resolved mark immediately for every tier and
hides the ripple rings. The global reduced-motion rule shortens every CSS
transition and animation to 1ms and stops the contour drift, and JavaScript
animations must honour `usePrefersReducedMotion` (charts pass it to
`isAnimationActive`). The model-run splash places the full mark on the canopy
hero over a slowly drifting `ContourTexture`, with a lichen contour-line
progress bar and copy driven by the run's reported stage.

The favicon (32px), app icon (512px) and Apple touch icon (180px) render the
mark on the canopy tile with fixed colours, because runtime client-brand CSS
does not affect generated images.

## Buttons

| Variant       | Intended use                                      | Surface requirement        |
| ------------- | ------------------------------------------------- | -------------------------- |
| `primary`     | Main action in a section                          | Normal application surface |
| `secondary`   | Supporting action with a filled neutral treatment | Normal application surface |
| `outline`     | Lower-emphasis bordered action                    | Normal application surface |
| `inverse`     | Outlined secondary action on a strong surface     | Inverse surface only       |
| `accent`      | The single lichen call to action per screen       | Hero or normal surface     |
| `ghost`       | Low-emphasis toolbar or navigation action         | Normal application surface |
| `destructive` | Irreversible or high-risk action                  | Normal application surface |

All variants keep a 44px minimum target (`sm` and `md` are 44px, `lg` 52px), visible keyboard focus, active and
disabled states, and the same semantics when composed with a link through
`asChild`. Feature code must not override button foreground or background
colors. Choose the appropriate variant instead.

`Alert` accepts an optional `title` and always shows its tone icon; `Badge`
accepts `dot` for a decorative status dot; `Progress` accepts `active` to show
an animated stripe while work is in flight (reduced motion stops it).

Form controls (`Input`, `SelectTrigger`) are 44px with a strong border and a
soft focus halo. `TabsList` takes `variant="segmented"` for pill-track section
switchers (route-level switchers, such as the results sections, use links with
the same pill-track styling because each section is its own page); the default remains the underline style. `Card` takes
`variant="floating"` for translucent, blurred, long-shadow panels laid over maps
or media, and `Button` has a matching `floating` variant for map controls.
`SheetContent` takes `side="bottom"` for phone bottom sheets.
`TableCell` takes `numeric` to set figures in tabular Geist Mono. `SegmentedControl` is a single-choice pill track built on Radix radio groups
(arrow keys move the choice); use it for short exclusive options such as the
map's colour ramp. `EmptyState` accepts an `illustration` slot. `DialogTitle` takes
`level="page"` for a Fraunces page-level title; the default is a heading-3
section title.

Audit every variant in light and dark themes in its normal, hover, active,
focus-visible, and disabled states. Icon-only actions must use `IconButton` or
provide an equivalent accessible name.

## Accessibility And The Visual Suite

- Every interactive control offers at least a 44×44px target. Small marks
  (checkboxes, radios, slider thumbs) keep their drawn size and extend the hit
  area with an absolutely positioned `::after` (`after:-inset-3`). Inline links
  inside prose are exempt.
- Every focusable element shows a visible focus ring (`ring-focus` with an
  offset in the surface colour); on `hero` use `ring-lichen` and
  `ring-offset-hero`.
- Destructive alerts announce with `role="alert"`; other alerts use
  `role="status"`.

`pnpm --filter @ecosuitability/web test:e2e:visual` walks every screen with reduced
motion emulated and a fixed clock. For each screen and theme it:

- compares screenshots at 390, 768 and 1440px against the baselines in
  `apps/web/e2e/__screenshots__` (the MapLibre canvas is hidden);
- checks horizontal overflow at every width, and axe WCAG 2.1 AA violations at
  390 and 1440px;
- checks undersized targets and focus without an indicator in the light theme
  at 390 and 1440px;
- checks for running animations that move or resize right after load at 1440px. After an intended visual
  change, refresh the baselines with `test:e2e:visual:update`, review the image
  diffs, and commit them with the change.

## Authentication

The web application owns the product-specific `AuthShell`, while Clerk owns
the authentication state machine, validation, recovery, verification, SSO,
and CAPTCHA behavior. Clerk appearance is configured once at the root provider
and maps cards, fields, actions, links, messages, and disabled states to the
same semantic variables used by shared components.

Do not add per-route Clerk color overrides. Sign-in and sign-up must share the
same split editorial shell on desktop and the compact branded layout on mobile.
