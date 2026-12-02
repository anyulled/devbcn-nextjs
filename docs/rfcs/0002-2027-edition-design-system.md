# RFC 0002: DevBcn 2027 Edition Design System

## Summary

DevBcn 2027, **The Agentic Edition**, has its own visual language, layered on top of the shared site template. This document is the reference for anyone, human or agent, who continues the redesign: the principles, the tokens, the reusable pieces, the page anatomy, and the rules that keep new pages consistent with the home page and the sponsorship page.

Status: in progress. Home (`/2027`), sponsorship (`/2027/sponsorship`), pricing plan (`/2027/pricing-plan`), travel (`/2027/travel`), CFP (`/2027/cfp`), AMA (`/2027/ama`), mentoring (`/2027/mentoring`), diversity (`/2027/diversity`), and convince your boss (`/2027/convince-your-boss`) are done. Only `/2027/job-offers` (disabled in config) remains in the [Backlog](#backlog).

## Motivation

The 2027 redesign spans many sessions and agents. Without a written spec, each new page drifts: different heading styles, ad-hoc colours, new one-off components. This RFC records the decisions already made so new work extends the system instead of reinventing it.

## Detailed Design

### 1. Principles

1. **Barcelona as a system.** The visual motifs come from the city: the Eixample grid with its octagonal (chamfered) blocks, the Diagonal, and routes that converge on the venue (WTC Barcelona). Five conference tracks are drawn as five coloured "lines" that meet at one stop.
2. **Editorial, not template.** Big condensed display headings, mono eyebrows with section numbers, asymmetric layouts and generous whitespace. Avoid rows of identical cards and walls of equal-weight buttons.
3. **One primary action per view.** Pink is the primary action. Secondary actions are outlined or text links.
4. **Rhythm through contrast.** Alternate section surfaces (paper, pink tint, cyan tint, deep navy) so the page has a beat. Never put two dark sections next to each other.
5. **Motion with purpose, always optional.** Every animation respects `prefers-reduced-motion`, and content is never hidden if scripts or observers are missing.
6. **Truthful content.** Never invent facts (figures, prices, package contents, quotes, sponsor names). Placeholders are allowed only when marked in code and reported to the user.

### 2. Where things live

| Concern                                                 | Location                                                                                                                                                                                |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Edition config (dates, venue, theme, tickets, brochure) | `config/editions/2027.ts` (`theme: "The Agentic Edition"`)                                                                                                                              |
| Tokens (colour, surfaces, tracks)                       | `styles/editions/_2027.scss`                                                                                                                                                            |
| Fonts (Bricolage Grotesque, JetBrains Mono)             | `app/2027/layout.tsx` (CSS vars `--display-2027`, `--mono-2027`)                                                                                                                        |
| Home hero                                               | `components/sections/home8/section2027.tsx`, `EixampleGrid2027.tsx`, `styles/components/hero/_home8-2027.scss`                                                                          |
| Home sections                                           | `components/sections/home8/Home2027Content.tsx`, `styles/components/_home-2027*.scss`                                                                                                   |
| Sponsorship page                                        | `app/2027/sponsorship/page.tsx`, `components/sections/sponsorship2027/`, `config/sponsorship/sponsorship2027.ts`, `styles/components/_sponsorship-2027*.scss`                           |
| Pricing plan page                                       | `app/2027/pricing-plan/page.tsx`, `components/sections/pricingPlan2027/`, `styles/components/_pricing-plan-2027.scss`                                                                   |
| Travel page                                             | `app/2027/travel/page.tsx`, `components/sections/travel2027/`, `config/travel/travel2027.ts`, `styles/components/_travel-2027.scss`                                                     |
| CFP page                                                | `app/2027/cfp/page.tsx`, `components/sections/cfp2027/`, `config/cfp/cfpData2027.ts`, `styles/components/_cfp-2027.scss`                                                                |
| AMA & Mentoring pages                                   | `app/2027/ama/page.tsx`, `app/2027/mentoring/page.tsx`, `components/sections/amaMentoring2027/`, `config/ama-mentoring/experience2027.ts`, `styles/components/_experience-2027.scss`    |
| Diversity page                                          | `app/2027/diversity/page.tsx`, `components/sections/diversity2027/`, `config/diversity/diversity2027.ts`, `styles/components/_diversity-2027.scss`                                      |
| Convince your boss page                                 | `app/2027/convince-your-boss/page.tsx`, `components/sections/convince-your-boss/ConvinceYourBossForm.tsx`, `styles/components/_convince-your-boss.scss`                                 |
| About DevBcn page                                       | `app/(global)/about-devbcn/page.tsx`, `app/(global)/about-devbcn/layout.tsx`, `components/sections/about2027/`, `config/about/aboutDevbcn2027.ts`, `styles/components/_about-2027.scss` |
| Shared content                                          | `config/past-edition-figures.ts`, `config/cfp/cfpData2027.ts`, `config/parallax-photos.ts`                                                                                              |

#### Routing rule

Only routes under `app/2027/` receive the 2027 layout (fonts and the `edition-2027` wrapper). A URL like `/2027/travel` is served by `app/[year]/travel` unless `app/2027/travel/page.tsx` exists. To redesign a page:

1. Create `app/2027/<route>/page.tsx` that renders a component from `components/sections/<route>2027/`.
2. In `app/[year]/<route>/page.tsx`, pre-render only archived editions (`getArchivedEditions()`), as the sponsorship and schedule routes do.
3. Keep page metadata in the new route, with title `"<Page> - DevBcn 2027"` and a description that includes the theme.

Components must not import from `app/`, as AGENTS.md requires.

### 3. Tokens

All tokens are CSS custom properties defined under `.edition-2027` (and `.about-devbcn`) in `styles/editions/_2027.scss`. Use the **semantic** tokens in components. Reach for ramps only when no semantic token fits.

**Brand anchors**: `--edition-navy` `#002454`, `--edition-pink` `#ff67c5`, `--edition-cyan` `#8eeaff`, `--edition-paper` `#fff8ef`.

**Ramps (OKLCH)**: `--navy-50…900`, `--pink-50…900`, `--cyan-50…900`, plus `--amber-400`, `--violet-400`, `--lime-400`.

**Semantic tokens**

| Token                                            | Use                                                |
| ------------------------------------------------ | -------------------------------------------------- |
| `--surface-page`                                 | Default paper background                           |
| `--surface-raised`                               | Cards, tables, floating panels                     |
| `--surface-tint-pink` / `--surface-tint-cyan`    | Alternating light sections                         |
| `--surface-inverse`                              | Navy sections                                      |
| `--surface-deep`                                 | Darkest sections (hero, partners)                  |
| `--ink-strong` / `--ink-muted` / `--ink-inverse` | Text on light, secondary text, text on dark        |
| `--line-subtle` / `--line-inverse`               | Dividers on light / dark                           |
| `--accent` (pink)                                | Primary actions, highlights                        |
| `--accent-alt` (cyan)                            | Highlights on dark, hover state                    |
| `--focus-ring`                                   | 3px outline, 3px offset on every focusable element |

**Track colours**: `--track-1` amber, `--track-2` pink, `--track-3` violet, `--track-4` cyan, `--track-5` lime. Map tracks with `--track-${(index % 5) + 1}` and set them through a `--track-color` custom property.

**Contrast rules**: pink text on paper uses `--pink-700`, not `--pink-500`. On pink (`--accent`) backgrounds use navy text. On deep navy, use `--ink-inverse` for body text and `--cyan-200` for eyebrows.

### 4. Typography

| Role                      | Font                                               | Notes                                                                                                            |
| ------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Display (h1, h2, figures) | `var(--edition-font-display)`, Bricolage Grotesque | weight 800, `font-stretch` 75–85%, letter-spacing about -0.035em, line-height about 0.95–1, `text-wrap: balance` |
| Body                      | `var(--figtree)`                                   | 1–1.2rem, line-height 1.55, `max-width: 45ch` for paragraphs                                                     |
| Eyebrows, labels, data    | `var(--edition-font-mono)`, JetBrains Mono         | uppercase, letter-spacing 0.12–0.14em, 0.75–0.8rem                                                               |

Heading sizes use `clamp()`: h1 about `clamp(2.75rem, 7.5vw, 6.5rem)`, section h2 `clamp(2.25rem, 5.7vw, 5rem)`, h3 `clamp(1.5rem, 2.5vw, 2rem)`.

### 5. Motifs

- **Octagon / chamfer**: Eixample blocks. Use `clip-path` polygons for the video window, the venue photo, and the top corners of the closing section. In Sass keep the shape in a private variable (`$-octagon`), because public variables with the same name in two forwarded files break the build.
- **Eixample grid**: animated SVG map behind the home hero (`EixampleGrid2027`). Use it only in the home hero.
- **Track lines**: the five track colours as lines or "stations". Used in `TrackRoute2027` (the `L1–L5` route list) and `TrackConvergence2027` (lines converging on the WTC).
- **Lanyard badge**: the ticket is a conference badge (`LanyardBadge2027`), decorative and `aria-hidden`.
- **Mono eyebrow with index**: `01 —— Section name`, numbered in page order.

### 6. Motion

| Pattern             | Implementation                                                                                                                                                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Heading word reveal | `ScrollHeading2027`: words slide up from a mask (`translateY(108%) rotate(4deg)`, 950ms `cubic-bezier(0.16,1,0.3,1)`, 75ms stagger). It arms only for headings below 85% of the viewport, so on-screen headings are never hidden. |
| Scroll progress bar | `.home-2027__progress`, a track-colour gradient driven by `animation-timeline: scroll(root)`, shown only where supported                                                                                                          |
| Photo depth         | `ParallaxPhoto` (img-auto-parallax, WebGPU, depth maps generated at build by `scripts/generate-depth-maps.ts`). Falls back to `next/image`.                                                                                       |
| Line drawing        | SVG paths with `pathLength={1}` and an animated `stroke-dashoffset`                                                                                                                                                               |
| AOS                 | Still loaded globally by `ClientLayout` (re-initialised on route change). Do not use it in new 2027 components; prefer the patterns above.                                                                                        |

Rules: wrap every animation in `@media (prefers-reduced-motion: no-preference)`. Do not loop animations except tiny ambient ones (the venue pulse). Anything moving for more than 5 seconds needs a pause control.

### 7. Page anatomy

Every redesigned 2027 page follows this skeleton:

```tsx
<main className="home-2027 <page>-2027">
  <div className="home-2027__progress" aria-hidden="true" />
  <section aria-labelledby="…-title" className="<page>-2027__hero">
    …
  </section>{" "}
  {/* deep navy, h1, one primary action */}
  <section aria-labelledby="…" className="home-2027__section …">
    <div className="home-2027__inner">
      <p className="home-2027__eyebrow">
        <span aria-hidden="true">01</span>Name
      </p>
      <ScrollHeading2027 id="…">Heading</ScrollHeading2027>…
    </div>
  </section>
  … alternate surfaces …<section className="<page>-2027__closing">…</section> {/* pink band, final action */}
</main>
```

- `home-2027` provides the base: page background, section spacing (`--home-2027-section-space`), gutters (`--home-2027-gutter`), h2/h3/paragraph styles, focus rings, eyebrows, text links, FAQ `details`, figures, track route and the dark partner band.
- The hero needs top padding of about 8.5–11rem because the header floats over it.
- Use one `h1` per page, then `ScrollHeading2027` for section `h2`s. Every section has `aria-labelledby`.
- Reusable layout classes: `home-2027__intro` (heading on the left, copy on the right), `home-2027__faq` (sticky heading with a `details` list), `home-2027__figures`, `home-2027__tracks`, `home-2027__sponsors` (dark band), `home-2027__text-link`, `home-2027__photo`.
- Vary layouts: use asymmetric 7/5 grids, offset cards (`home-2027__venue-card`) and staggered columns. Don't repeat the same grid in two consecutive sections.
- Below 768px, grids collapse to one column. On long pages add a sticky bottom action (`sponsorship-2027__dock`) that leaves room for the back-to-top button.

### 8. Components

| Component                              | Purpose                                                                                         |
| -------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `home8/ScrollHeading2027`              | Section `h2` with the word reveal; keeps one accessible name                                    |
| `home8/TrackRoute2027`                 | Ordered list of tracks as coloured stations                                                     |
| `home8/PastEditionFigures2027`         | `dl` of attendees, speakers, sessions and sponsors from `config/past-edition-figures.ts`        |
| `home8/LanyardBadge2027`               | Decorative attendee badge                                                                       |
| `home8/EixampleGrid2027`               | Animated hero map                                                                               |
| `ui/ParallaxPhoto`                     | Photo with optional WebGPU depth effect                                                         |
| `sponsorship2027/TrackConvergence2027` | Five lines converging on the WTC                                                                |
| `sponsorship2027/PackageTable2027`     | Accessible comparison table (sticky first column, "Included"/"Not included" for screen readers) |
| `sponsorship2027/VideoFacade2027`      | YouTube thumbnail that loads `youtube-nocookie` only on click                                   |
| `sponsorship2027/SponsorContactLink`   | Link that records `sponsorship_contact_click` with a location                                   |
| `travel2027/MapFacade2027`             | Venue map preview that loads the Google Maps iframe only on click                               |
| `cfp2027/CfpCountdown2027`             | Mono CFP window countdown and opening/closing dates                                             |
| `amaMentoring2027/Experience2027`      | Shared editorial layout for AMA Sessions and Speaking Mentoring                                 |

Buttons: `.button-2027` (pill, 3rem minimum height, icon plus label) with the `--primary` variant, in the shared `styles/components/_buttons-2027.scss`. On a pink band, override the primary variant to navy as the closing sections do.

Put page content (copy lists, packages, FAQs, photos) in `config/<area>/<area>2027.ts`, not inline in JSX.

### 9. Accessibility checklist

- Landmarks: one `main`, sections labelled by their heading.
- Decorative SVG and badges get `aria-hidden="true"` and `focusable="false"`.
- Icon-only meaning gets visually hidden text. A horizontally scrolling container must be `position: relative`, otherwise Bootstrap's absolutely positioned `.visually-hidden` escapes it and widens the page on mobile.
- Scrollable regions get `role="region"`, a label and `tabIndex={0}`.
- No autoplaying carousels. Video plays only after the user asks.
- Check at 375px that `document.documentElement.scrollWidth === innerWidth`.

### 10. Performance

- Use `next/image` for every photo. Remote hosts must be listed in `next.config.mjs` `images.remotePatterns` (Flickr `live.staticflickr.com/65535/**` and `i.ytimg.com/vi/**` are already there).
- Prefer server components. Make only interactive leaves client components (`"use client"`).
- Load heavy embeds such as YouTube and maps behind a click.
- JetBrains Mono uses `preload: false`, because it is a small accent.

### 11. Engineering conventions and known gotchas

- SCSS only. New partials are forwarded from `styles/main.scss`. Stylelint caps files at **500 lines**, so split by area (`_x-2027.scss`, `_x-2027-blocks.scss`).
- Stylelint also enforces hue-degree notation in `oklch()` and empty lines before custom properties.
- ESLint forbids `let`, so use `const` and holder objects. Comments must be capitalised and explain _why_, never _what_. Do not disable rules. Avoid `obj[variable]` (security plugin warning); `.at(index)` works for arrays.
- Jest: `jest.mock` is **not hoisted** above static imports in this setup. Mock first, then load the module under test with `await import(...)` inside the test.
- Dev server: after changing `next.config.mjs`, or when the server shows stale errors, stop it, `rm -rf .next/dev` and start it again.
- `npm install` needs `--legacy-peer-deps`.
- Never bypass Git hooks. Pre-commit runs type-check and lint-staged.
- Data-handling rule: no customer names, account numbers or other personal data in copy, tests or fixtures. Use only sponsor or company names that have agreed to be shown.

### 12. Verification before claiming done

1. `npm run type-check`, `npm run lint` (no errors), stylelint on changed SCSS, `npx jest`, `npm run build`.
2. In the browser (preview `next-dev`, port 3027): desktop at 1280px and mobile at 375px, no horizontal overflow, no console errors, headings reveal, reduced motion respected.
3. Check the page `<meta name="description">` for leaked objects or wrong dates.

### Backlog

Pages still on the shared template (all served by `app/[year]/…`):

| Route              | Suggested direction                     |
| ------------------ | --------------------------------------- |
| `/2027/job-offers` | Disabled in config; design when enabled |

Open content items:

- Set `brochure` in `config/editions/2027.ts` when the 2027 brochure is published. The page switches automatically.
- Audience breakdown (roles, seniority) and sponsor testimonials are wanted for the sponsorship page once the team provides approved data.

## Drawbacks

- The 2027 styles sit alongside the legacy template CSS. Specificity conflicts with `homepage8` and Bootstrap appear from time to time and need `:where()` or scoped selectors.
- Per-edition routes under `app/2027/` duplicate some metadata logic from `app/[year]/`. When the next edition starts, decide whether to keep a per-year design or promote these components to the shared template.
