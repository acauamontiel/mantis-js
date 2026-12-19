---
name: Mantis
description: A collider event display for a framework an agent reads whole. Dark only.
colors:
  yellow: "oklch(0.9 0.17 100)"
  cyan: "oklch(0.85 0.13 200)"
  red: "oklch(0.64 0.22 25)"
  vacuum: "oklch(0.14 0.02 255)"
  chamber: "oklch(0.18 0.028 255)"
  steel: "oklch(0.5 0.06 250)"
  steel-dim: "oklch(0.32 0.045 250)"
  haze: "oklch(0.8 0.03 250)"
  text: "oklch(0.94 0.012 250)"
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
  button-primary: { backgroundColor: "{colors.yellow}", textColor: "{colors.vacuum}", rounded: "{rounded.pill}" }
  button: { textColor: "{colors.text}", rounded: "{rounded.pill}" }
  field: { backgroundColor: "{colors.vacuum}", rounded: "{rounded.pill}" }
  card: { backgroundColor: "{colors.chamber}", rounded: "{rounded.none}" }
  prompt-bar: { backgroundColor: "{colors.chamber}", rounded: "{rounded.prompt}" }
---

# Design System: Mantis
## Overview
**Creative North Star: "The Event Display"**

The page is a collider event display: a near-black vacuum, steel detector rings in concentric section, and thin tracks
that cross them when the real task list writes to the DOM. Structure stays quiet, so the only bright things on a
screen are a measurement or the one action. Dark only (`color-scheme: dark`); there is no light theme.

Controls are mantis-ui, themed through its `--m-*` tokens. This file records only what `site/site.css` sets; the rest
(control heights, the `--m-space-*` scale, how tabs, alert and checkbox are drawn) is the library's default.

**Key Characteristics:**
- Flat: depth is two tones and 1px steel lines, never a shadow.
- Square surfaces, capsule controls.
- Signal colour only on data and on the primary action.
- Mono type wherever something is measured or literal, and one movement on the whole page.

## Colors
One blue-black family (hue 250 to 255) for ground and structure, three signal colours for what crosses it.

- **Signal Yellow** (primary, `yellow`): Mantis itself. The primary button, the Mantis bar in every chart,
  `bindClass` and `bindAttr` tracks and their labels, link underline on hover, selection, caret.
- **Track Cyan** (secondary, `cyan`): `bindText` tracks and their labels, and the focus outline.
- **Deposit Red** (tertiary, `red`): cost. The rows React and Vue render again (hairline tracks at 0.55 opacity),
  the deposit each write leaves on the calorimeter, and the bars of the other frameworks.
- **Vacuum** (neutral, `vacuum`): page ground, field background, text on yellow.
- **Chamber** (`chamber`): the one raised tone: card, prompt bar, code blocks, hovered table row.
- **Steel** (`steel`): borders of controls and of the prompt bar, link underlines, chevrons, the calorimeter face.
- **Steel Dim** (`steel-dim`): dividers: section rules, table lines, card border, detector rings.
- **Haze** (`haze`): running prose, captions, table values, nav links.
- **Text** (`text`): headings, emphasised values, `bindList` tracks and the vertex.

**The One Meaning Rule.** A signal colour says one thing: yellow is Mantis, cyan is a text write, red is cost.

## Typography
**Display Font:** Overpass (variable 100 to 900, with system-ui). **Body Font:** Overpass.
**Label/Mono Font:** Martian Mono (variable 100 to 800, with ui-monospace, Menlo, Consolas). Both are local woff2.
- **Display** (800, fluid 2.5 to 4.25rem, 1.02): the hero headline. The closing headline repeats it at 2.25 to 3.75rem.
- **Headline** (700, fluid 1.75 to 2.75rem, 1.08): one per section, balanced, at most 15ch wide.
- **Title** (1.1875rem, 1.55): the hero lead, at most 34rem wide.
- **Body** (1.0625rem, 1.55): prose in Haze, at most 46rem wide; `strong`, links and code step up to Text.
- **Label** (mono, 0.8125rem; 0.75rem for the prompt, track labels, event caption and footer): code, captions, figures.

**The Mono Is Measurement Rule.** Mono carries what was measured or is literal: code, captions, outputs, numeric table
cells (right aligned, no wrap). Prose and headings never use it.

## Layout
Each section is a full-width band closed by a 1px Steel Dim rule, padded `section` by `gutter`. One column by default.
From 62rem it is two columns, 5fr and 9fr: the heading in the first, its proof in the second. The hero is 5fr and 6fr
and at least one screen tall; the close is 8fr and 5fr. At 40rem and below the prompt bar stacks and the nav keeps its
name and last two links. From 48rem track labels are pinned on the ring; below, they wrap under it.

## Elevation & Depth
No shadows, blurs or gradients. Depth is Chamber on Vacuum plus a 1px line.
**The Steel Line Rule.** Steel outlines what can be operated; Steel Dim divides what is read. Lines are 1px.

## Shapes
**The Capsule Rule.** What is pressed or typed in is a capsule (`pill`): buttons, fields, nav links. Everything else
is square (`none`). The prompt bar is the one large rounded container (`prompt`; 1.25rem when stacked).

## Components
- **Buttons:** capsule, 1px Steel border, weight 600, 1.25rem inline padding. Primary: yellow border, and the library
  fills it from `--m-accent` with `--m-on-accent` text. One primary action per view.
- **Fields:** capsule, Steel border, Vacuum background, 1.125rem inline padding. Unchecked checkbox: Steel border.
- **Card:** square, Chamber, Steel Dim border. **Alert:** Steel border.
- **Navigation:** Steel Dim rule; the name is uppercase at 0.08em; links in Haze, Text on hover, pushed to the end.
- **Prompt bar:** Chamber capsule with Steel border, the prompt in mono 0.75rem, the primary button at its end.
- **Tables:** Steel Dim lines; headers 0.875rem in Haze; values in mono Haze, the winner in bold Text; hover is Chamber.
- **Bars:** 1.25rem tall, square, value in mono after the bar, length as a share of the longest. Red; Mantis yellow.
- **Source disclosure:** mono summary row with a two-line Steel chevron, file text in a Chamber block of 0.75rem mono.
- **Event display:** concentric Steel Dim rings on an 800 unit drawing, tracks curving from the centre to the
  calorimeter face, red deposits outside it. Past 12 writes the tracks thin to hairlines (a shower).

**The One Movement Rule.** The only animation is the tracks of a new event being drawn from the beamline in the main
display (450ms), their deposits appearing as they arrive. The other displays stay still. Skipped under reduced motion.

## Do's and Don'ts
### Do:
- **Do** theme mantis-ui through its `--m-*` tokens and border colours, and leave the rest to the library.
- **Do** keep yellow for Mantis and the primary action, and separate with a 1px Steel Dim rule or the Chamber tone.

### Don't:
- **Don't** add a light theme, a shadow, a gradient or a second animation.
- **Don't** use yellow, cyan or red as decoration, or red for anything that is not a cost.
- **Don't** round a surface that is neither pressed nor typed in.
