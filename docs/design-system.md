# Design System

## Architecture

`@ecosuitability/ui` owns shared semantic tokens and reusable application
primitives. The web application imports `@ecosuitability/ui/styles.css` once
from its global CSS and consumes components through the package root export.

Tokens have three layers:

1. Primitive variables define palettes, spacing, radii, shadows, motion, and
   stable visualization colors.
2. Semantic variables map those primitives to UI roles such as `background`,
   `surface`, `foreground`, `border`, `primary`, and status colors.
3. Components use semantic Tailwind utilities such as
   `bg-surface`, `text-muted-foreground`, `border-border`, `bg-primary`, and
   `ring-focus`.

The default palette (“Field Journal”) pairs a warm bone ground with forest ink
and a deep canopy hero. It remains client-neutral: no deployment names appear in
it, and client stylesheets may override every semantic role. Beyond the base
roles, the semantic layer provides `eyebrow` (moss label text), `selected`
(sprout selected-state fill), `lichen` / `lichen-hover` / `lichen-foreground`
(the single bright accent, reserved for the one primary action on strong
surfaces), and `ember` (map cutoff highlights). The light theme's `focus` uses a
deeper lichen so the ring keeps 3:1 contrast on the bone ground. Status roles use
their own hues — fern success, ochre warning, rust destructive, lake
information — so they never read as brand chips. Radii are `rounded-md` and
`rounded-lg` for controls (both 10px), `rounded-xl` for cards (16px),
`rounded-2xl` for floating panels and dialogs (24px), `rounded-sm` for
checkboxes, and `rounded-pill` for badges.
`shadow-card` is near invisible; `shadow-overlay` is reserved for floating panels
and dialogs. A token test checks WCAG AA contrast for the listed text pairs,
3:1 for focus and ember, in both themes.

Feature code must not introduce EcoSuitability-specific color values. Use
`font-mono` only for technical values such as identifiers, coordinates, and
filenames.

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
or a TypeScript registry. Verify contrast before release.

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

Don't:

- Don't add a second accent: the occurrence point is the only lichen element. On light surfaces it carries
  a thin ring in the stroke colour (`pointRing`).
- Keep clear space around the mark equal to at least one quarter of its width.
- Never redraw, rotate, stretch, recolour the contours individually, or add
  other imagery to the mark.

## Motion Tiers

Every loader is the same mark, scaled to how long the wait is:

| Tier         | Wait       | Component                       | Behaviour                                                                        |
| ------------ | ---------- | ------------------------------- | -------------------------------------------------------------------------------- |
| Inline pulse | under 0.5s | `InlinePulse`, `Button loading` | Favicon geometry; the point breathes                                             |
| Panel trace  | 0.5–10s    | `BrandedLoading`                | Contours loop as moving dashes around a faint leaf track                         |
| Full mark    | over 10s   | `AnimatedBrandMark`             | Stem and contours trace in, the point drops with two ripple rings, then breathes |

Reduced-motion mode shows the resolved mark immediately for every tier and
hides the ripple rings. The model-run splash places the full mark on the canopy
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

All variants retain a 44px default target (40px for `sm`, 52px for `lg`), visible keyboard focus, active and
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

## Authentication

The web application owns the product-specific `AuthShell`, while Clerk owns
the authentication state machine, validation, recovery, verification, SSO,
and CAPTCHA behavior. Clerk appearance is configured once at the root provider
and maps cards, fields, actions, links, messages, and disabled states to the
same semantic variables used by shared components.

Do not add per-route Clerk color overrides. Sign-in and sign-up must share the
same split editorial shell on desktop and the compact branded layout on mobile.
