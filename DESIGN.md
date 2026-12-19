---
name: Mantis
description: A hologram of a list of 1,000 rows, for a framework an agent reads whole. Dark only.
colors:
  mantis: "oklch(0.88 0.2 128)"
  orchid: "oklch(0.78 0.17 350)"
  cost: "oklch(0.66 0.21 35)"
  holo: "oklch(0.7 0.08 165)"
  vacuum: "oklch(0.14 0.02 165)"
  chamber: "oklch(0.18 0.028 165)"
  steel: "oklch(0.5 0.06 160)"
  steel-dim: "oklch(0.31 0.04 160)"
  haze: "oklch(0.82 0.03 140)"
  text: "oklch(0.95 0.02 120)"
typography:
  display: { fontFamily: "Overpass, system-ui, sans-serif", fontSize: "clamp(2.5rem, 1.3rem + 4vw, 4.25rem)",
    fontWeight: 800, lineHeight: 1.02, letterSpacing: "-0.025em" }
  headline: { fontFamily: "Overpass, system-ui, sans-serif", fontSize: "clamp(1.75rem, 1.2rem + 1.9vw, 2.75rem)",
    fontWeight: 700, lineHeight: 1.08, letterSpacing: "-0.02em" }
  title: { fontFamily: "Overpass, system-ui, sans-serif", fontSize: "1.1875rem", lineHeight: 1.55 }
  body: { fontFamily: "Overpass, system-ui, sans-serif", fontSize: "1.0625rem", lineHeight: 1.55 }
  label: { fontFamily: "Martian Mono, ui-monospace, Menlo, Consolas, monospace", fontSize: "0.8125rem" }
  label-small: { fontFamily: "Martian Mono, ui-monospace, Menlo, Consolas, monospace", fontSize: "0.75rem",
    lineHeight: 1.6 }
rounded: { none: "0px", prompt: "1.75rem", pill: "999px" }
spacing: { gutter: "clamp(1rem, 4vw, 3.5rem)", section: "clamp(3.5rem, 8vw, 6.5rem)" }
components:
  button-primary: { backgroundColor: "{colors.mantis}", textColor: "{colors.vacuum}", rounded: "{rounded.pill}" }
  button: { textColor: "{colors.text}", rounded: "{rounded.pill}" }
  field: { backgroundColor: "{colors.vacuum}", rounded: "{rounded.pill}" }
  card: { backgroundColor: "{colors.chamber}", rounded: "{rounded.none}" }
  prompt-bar: { backgroundColor: "{colors.chamber}", rounded: "{rounded.prompt}" }
---

# Design System: Mantis
## Overview
**Creative North Star: "The Hologram"**

The page is a dark room with one hologram in it: the task list as a sphere of points, one per row, wound on a thread
of light and turning slowly. A point lights up when the list writes to its row. Everything else stays quiet, so the
only bright things on a screen are the hologram, a measurement or the one action. Dark only; there is no light theme.

Controls are mantis-ui, themed through its `--m-*` tokens. This file records only what `site/site.css` sets; the rest
(control heights, the `--m-space-*` scale, how tabs, alert and checkbox are drawn) is the library's default.

**Key Characteristics:**
- Flat everywhere but the hologram: depth is two tones and 1px steel lines; only the sphere glows.
- Square surfaces, capsule controls.
- Signal colour only on data and on the primary action.
- Mono type wherever something is measured or literal, and one movement on the whole page.

## Colors
One green-black family (hue 160 to 165) for ground and structure, and three lights: the green of a mantis, the pink
of an orchid mantis, and a hot orange for cost.

- **Mantis Green** (primary, `mantis`): Mantis itself. The primary button, the Mantis bar in every chart,
  `bindClass` and `bindAttr` writes on the sphere and their labels, link underline on hover, selection, caret.
- **Orchid Pink** (secondary, `orchid`): `bindText` writes (the core of the sphere) and their labels, the focus outline.
- **Cost Orange** (tertiary, `cost`): cost. The rows React and Vue render again (every point of their spheres) and the
  bars of the other frameworks.
- **Holo Green** (`holo`): the points and the thread of the sphere that nothing wrote to.
- **Vacuum** (neutral, `vacuum`): page ground, field background, text on green.
- **Chamber** (`chamber`): the one raised tone: card, prompt bar, code blocks, hovered table row.
- **Steel** (`steel`): borders of controls and of the prompt bar, link underlines, chevrons.
- **Steel Dim** (`steel-dim`): dividers: section rules, table lines, card border.
- **Haze** (`haze`): running prose, captions, table values, nav links.
- **Text** (`text`): headings, emphasised values and `bindList` writes on the sphere.

**The One Meaning Rule.** A signal colour says one thing: green is Mantis, pink is a text write, orange is cost.

## Typography
**Display Font:** Overpass (variable 100 to 900, with system-ui). **Body Font:** Overpass.
**Label/Mono Font:** Martian Mono (variable 100 to 800, with ui-monospace, Menlo, Consolas). Both are local woff2.
- **Display** (800, fluid 2.5 to 4.25rem, 1.02): the hero headline. The closing headline repeats it at 2.25 to 3.75rem.
- **Headline** (700, fluid 1.75 to 2.75rem, 1.08): one per section, balanced, at most 15ch wide.
- **Title** (1.1875rem, 1.55): the hero lead, at most 34rem wide.
- **Body** (1.0625rem, 1.55): prose in Haze, at most 46rem wide; `strong`, links and code step up to Text.
- **Label** (mono, 0.8125rem; 0.75rem for the prompt, sphere labels, event caption and footer): code, captions, figures.

**The Mono Is Measurement Rule.** Mono carries what was measured or is literal: code, captions, outputs, numeric table
cells (right aligned, no wrap). Prose and headings never use it.

## Layout
Each section is a full-width band closed by a 1px Steel Dim rule, padded `section` by `gutter`. One column by default.
From 62rem it is two columns, 5fr and 9fr: the heading in the first, its proof in the second. The hero is 5fr and 6fr
and at least one screen tall; the close is 8fr and 5fr. At 40rem and below the prompt bar stacks and the nav keeps its
name and last two links. From 48rem the labels are pinned beside the sphere; below, they wrap under it.

## Elevation & Depth
No shadows, blurs or gradients outside the hologram. Depth is Chamber on Vacuum plus a 1px line.
**The Steel Line Rule.** Steel outlines what can be operated; Steel Dim divides what is read. Lines are 1px.

## Shapes
**The Capsule Rule.** What is pressed or typed in is a capsule (`pill`): buttons, fields, nav links. Everything else
is square (`none`). The prompt bar is the one large rounded container (`prompt`; 1.25rem when stacked).

## Components
- **Buttons:** capsule, 1px Steel border, weight 600, 1.25rem inline padding. Primary: green border, and the library
  fills it from `--m-accent` with `--m-on-accent` text. One primary action per view.
- **Fields:** capsule, Steel border, Vacuum background, 1.125rem inline padding. Unchecked checkbox: Steel border.
- **Card:** square, Chamber, Steel Dim border. **Alert:** Steel border.
- **Navigation:** Steel Dim rule; the name is uppercase at 0.08em; links in Haze, Text on hover, pushed to the end.
- **Prompt bar:** Chamber capsule with Steel border, the prompt in mono 0.75rem, the primary button at its end.
- **Tables:** Steel Dim lines; headers 0.875rem in Haze; values in mono Haze, the winner in bold Text; hover is Chamber.
- **Bars:** 1.25rem tall, square, value in mono after the bar, length as a share of the longest. Cost Orange; Mantis green.
- **Source disclosure:** mono summary row with a two-line Steel chevron, file text in a Chamber block of 0.75rem mono.
- **Sphere:** a canvas. One point per row from the top pole to the bottom, in Holo Green, joined in row order by a
  hairline thread; the far half is fainter. A written row is a larger point in the colour of its binding, with a
  glow and a ring; a write outside the rows lights the core. A line runs from each to its label. The spheres of
  React and Vue are all Cost Orange. Light comes from a soft green glow behind the sphere and a drop shadow on it.

**The One Movement Rule.** Every sphere turns once in 90 seconds, all at the same angle and only while on screen,
and the ring of a write opens once when its event arrives (700ms). Nothing else moves. Under reduced motion the
spheres stand still.

## Do's and Don'ts
### Do:
- **Do** theme mantis-ui through its `--m-*` tokens and border colours, and leave the rest to the library.
- **Do** keep green for Mantis and the primary action, and separate with a 1px Steel Dim rule or the Chamber tone.

### Don't:
- **Don't** add a light theme, a second animation, or a glow or gradient on anything but the sphere.
- **Don't** use green, pink or orange as decoration, or orange for anything that is not a cost.
- **Don't** round a surface that is neither pressed nor typed in.
