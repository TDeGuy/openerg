# OpenErg design

The single source of truth for how OpenErg looks, moves and speaks.

## Idea: painted blades
Rowing crews are recognised by the paint on their oar blades. OpenErg borrows that and nothing else from the river.

- Every workout has a **blade**. Its pattern is information, never ornament:
  - just row: plain blade
  - set distance: tip painted
  - set time: centre band
  - intervals: chevrons, one per rep up to four
- A **kit** (theme) is a crew's colours: ground, main paint, second paint.
- The blade is the one loud element. Everything near it stays quiet.

## Scene
A phone on a PM5 arm in a gym or garage, read at arm's length by someone out of breath. Later, the same phone in a hand on the sofa.
Live screen: huge numerals, few elements, high contrast. Everywhere else: calm, roomy, one job per screen.

## Colour
Grounds are properly coloured, not tinted black. Kits live in `src/ui/theme.ts`.
- Main paint (`accent`): the one primary action on a screen, the selected state, and the primary live number.
- Second paint (`paint2`): blade patterns and comparison marks only.
- `good`, `warn`, `bad` always come with words.
- Text contrast is at least 4.5:1 on ground and surface (tested in `src/ui/__tests__/theme.test.ts`).

## Type: Sofia Sans, one family in two widths
- Extra Condensed, heavy: numbers, screen titles, workout names. Tabular figures.
- Semi Condensed: everything you read.
- Sentence case. No all-caps labels, no small label above a heading.
- Weight is chosen by font file, so always use `Text` from the kit, never React Native's.

## Layout
- Content sits on the ground. Space separates sections (32), not boxes.
- `Card` is only for a group of controls or a self-contained result. Never a card in a card.
- Lists are rows with hairlines. One filled button per view.
- Side margin 20. Gaps inside a group 8 to 12. Touch targets at least 44, 48 for main controls.
- Radii: 6 for small marks, 12 for controls, 20 for panels.

## Motion
Fast and physical: press gives slightly (120 ms). Nothing loops. Nothing animates numbers while rowing. Reduced motion is respected.

## Voice: a good coxswain
Short, calm, specific. Says what to do next. Uses rowing words only where the meaning is plain to a beginner.
- Ready: "Sit ready" with "The clock starts on your first stroke."
- Error: what happened, then the fix. No apologies, no codes without words.
- No middle-dot chains, no exclamation marks.
