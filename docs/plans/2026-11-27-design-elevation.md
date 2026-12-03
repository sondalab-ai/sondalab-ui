---
slug: 2026-11-27-design-elevation
title: Design elevation from external references
status: active
createdAt: 2026-11-27
---

# Design elevation from external references

> **What this file is:** the plan to raise the quality of `@sondalab/ui-kit` with four external references, without losing the brand traits the kit already has.
> **Owner:** marcellobarile.
> **Companion files:** `docs/design-language.md` (the grammar, L1–L6), `docs/specs/2027-improve-aesthetics.md` (reference cards, method), `packages/ui-kit/agent/` (catalog, workflows, `sl-audit`).

## Principle

The references give **method**, not **style**. Every borrowed pattern goes through the flavour filter below. A pattern that survives is redrawn in the Sondalab idiom: pixel cells, dither, hairlines, Geist Pixel, depth as lightness.

## Sources

| Source | Take | Status in this repo |
|---|---|---|
| https://github.com/Jakubantalik/transitions.dev | Usage-keyed motion tokens (duration, ease, distance, scale), decision rules per UI element, an audit that maps a hard-coded value to a token by usage, not by number. | New. L4 has curves and three speeds, no per-component recipes, no distance or scale tokens. |
| https://github.com/Jakubantalik/Libraries.dev | Thinking orbs, img-fx (pixel mosaic settles into the photo), voice glow, "every library ships as a prompt". | Partly known. L6 already cites it for scale. Metal, border beam and gooey already have cards in `2027-improve-aesthetics.md`. |
| https://academy.claude.com/use-cases/elevate-claudes-design-using-skills | Method: interrogate each choice, show functional then elevated, apply 1–2 techniques strongly, check restraint, check uniqueness. | New. The page does not publish its technique catalog. Do not depend on it. |
| https://github.com/VoltAgent/awesome-claude-design | The `DESIGN.md` format (token, rule and reason in one agent-readable file). The 68 brand files act as negative references. | New. |

## Licence constraints

- transitions.dev forbids redistribution of its library as a competing kit. Take the method only. Derive every value and recipe again. Copy no snippet.
- Libraries.dev packages are MIT. Its models and Pro presets are not. Cite public pages only.

## Flavour filter

| Borrowed pattern | Verdict | Rule |
|---|---|---|
| Usage-keyed motion tokens, decision rules, usage-based audit | Keep (method) | Gap in L4 |
| Cross-blur in text swap, icon swap, panel reveal, skeleton reveal | Adapt: dither dissolve on the 2px cell (owner, 2026-11-27) | Direction D identity |
| Modal and dropdown scale-in, toast rise | Adapt: `--sl-motion-enter`, `--sl-motion-spring` | L4 |
| Avatar-group hover lift, card hover tilt | Reject | L2: hover never lifts |
| Texts reveal, hero stagger | Reject in the kit. A product may own it. | L4: no page-load choreography |
| Bot avatars with faces | Reject | Owner ruling: no figurative art |
| "Agent is generating" skeleton | Adapt: dither-threshold reveal | `dither-core.js` |
| img-fx mosaic → photo | Adapt: Bayer or halftone settle | `dither-core.js`, `halftone-core.js` |
| Thinking orbs | Adapt: pixel matrix in Geist Pixel cells, bound to `aria-busy` | L6: the aurora renders state |
| Generic dev-tool looks in DESIGN.md files | Reject. Use as the "do not converge" list. | DS direction: dev-tool-first |

## Owner decisions (2026-11-27)

1. The dither dissolve replaces the blur in every motion recipe.
2. New motion tokens live in ui-kit CSS only. `sondalab.tokens.json` does not change, so no palette-py release.
3. The "agent is working" family is in scope, after phases 1–4.
4. No copy-prompt button on showcase cards.
5. The plan aims at the resting look too, not only motion and tooling. A trait from the references that conflicts with the pixel and dither direction (Direction D) is dropped, not adapted.

## Process

- Every visual phase opens with a lab page on a real consumer page, with 1–2 alternatives. The owner picks.
- Work runs through `ads work`. One integration branch, one short PR per slice, one merge to `main`.
- Opus writes each slice. Sonnet reviews each slice, once.
- Any new skill is self-contained and names no other skill.

## Phases

### Phase 0 — Look study (1 slice)

1. Capture https://transitions.dev/, https://libraries.dev/ and the showcase in Chrome, both themes, at the same zoom.
2. Name the 2–3 resting-look traits that make the references feel crafted (for example: light, material, density, scale of detail). Mark each trait as verified from a capture.
3. Drop each trait that conflicts with Direction D. Record the rule it conflicts with.
4. Build one lab page that applies the remaining traits to a real Sondalab page, with one alternative. The owner picks. The pick feeds phases 1 and 3.

#### Phase 0 findings (2026-11-27, measured in Chrome)

Both sites share one card recipe (same author). Captures: `docs/references/assets/librariesdev-bezel-cards.png`, `docs/references/assets/librariesdev-blueprint-hero.png`.

| Trait | Measured | Verdict |
|---|---|---|
| Bezel card | Frame r24 `#181818`, 12px inset, stage r14 `#131313`, page `#121212`. | Keep. Redrawn on kit radii: stage r6 + inset 8 = frame r14. |
| Edge as alpha hairlines | No border. Five inset shadows: 1px top at 4% white, 1px rings at 6–7%, 1px bottom at 6% black. | Keep. Same idea as L2 "depth is lightness". |
| Caption row | 13px/500 title, 13px muted line, 32px icon tile. | Keep. Icon tile carries a Geist Pixel index. |
| Blueprint overlay | Dot lattice, crop marks, mono note `130 × 130 t+1.20s`. | Keep. The note prints live measurements (L5). |
| Pill chips | Radius 40–999px. | Drop. L2: tags and chips are r6. |
| Inter, Saans | Fonts. | Drop. L1: Geist family. |
| Soft colour glow, blur | Hero and effect stages. | Drop. Owner decision 1. |

Lab page: `lab/look-bezel.html` (Today, A Bezel, B Bezel + blueprint, both themes).

**Owner pick (2026-11-27): A, Bezel.** The blueprint overlay is not adopted. Phase 1 records the bezel in `flavour.md`. The kit implementation of the bezel card is a new slice after phase 1. It rewrites the probe under the kit gates (lab/README.md) and does not copy it.

### Phase 1 — Flavour contract (1 slice)

Write `packages/ui-kit/agent/flavour.md`: about 12 brand traits (wordmark with accent period, mono eyebrows, hairline grid, depth as lightness, inversion band, dither hover, checker disabled, pixel controls, Geist Pixel numerals, four effect families with one meaning each, per-product accent, precise voice), and a "do not converge" list derived from the generic DESIGN.md files. Every later phase is gated on this file.

### Phase 2 — Generated DESIGN.md (2 slices)

1. Write a script that generates `packages/ui-kit/agent/DESIGN.md` from `sondalab.tokens.json`, `design-language.md` and `flavour.md`. Add a drift test.
2. Load the file into Claude Design. Diff the scaffold against the showcase. Add a rule for each place the scaffold looks generic.

### Phase 3 — Motion vocabulary (3 slices)

1. Lab page: dialog, toast, tooltip, tabs and segmented slide, disclosure, skeleton → content, each with the dither dissolve.
2. Add usage-keyed tokens (duration, distance, scale) to ui-kit CSS. Add the recipes for shipped components. A dropdown or menu is not shipped, so it is out of this slice. Extend L4 and `catalog.md`.
3. Add a usage-based motion check to `sl-audit`. Verified on 2026-11-27: about 10 ambient loops use literal durations. The other timings read `--sl-motion-*`.

### Phase 4 — Sondalab elevation procedure (2 slices)

Extend `workflows/author.md` with: interrogation questions keyed to L1–L6, a technique catalog of the kit's own families only, references from the showcase and the cards in `2027-improve-aesthetics.md`, and the steps functional → elevated → restraint check (effect budget) → uniqueness check (`flavour.md`).

### Phase 5 — "Agent is working" family (3 slices, new features)

1. Lab page with the three states.
2. Dither reveal for generated content, pixel thinking matrix bound to `aria-busy`.
3. Pixel-mosaic image loader on `dither-core.js` or `halftone-core.js`.

## Estimate

12 slices, about 24 agents. Phase 0 is a study. Phases 1–4 are restyling and tooling. Phase 5 is new features. Re-confirm if the estimate grows by more than 50%.

## Status (2026-12-02)

Phases 0–5 are on `main`. The exact ads text of each change, and its outcome, is in `2026-11-27-design-elevation.ads-texts.md`.

| Phase | Result |
|---|---|
| 0–1 | Bezel card picked; `flavour.md` |
| 2 | Generated `DESIGN.md` (#126), fixes 1–8 from three scaffold tests (#131, #132) |
| 3 | Bezel card `sl-card--bezel` (#134), product mark `sl-header__mark` (#142), `motion.js` dither dissolve and motion tokens (#150), advisory motion audit in `sl-audit` (#157) |
| 4 | Elevate step in `workflows/author.md` (CDR-0010) |
| 5 | `mountThinking`, `revealBlocks`, `loadMosaic` (#159); open and close helpers for dialog, toast, tooltip (#162) |

Not released: `@sondalab/ui-kit` is still 0.45.0 on npm.

Lessons for briefs (each cost a stalled ads run):
- A lab page is gitignored, so ads agents cannot read it. Carry the measured recipe in the brief.
- Name every generated file the change will touch (`packages/ui-kit/agent/design-language.md`, `packages/ui-kit/agent/DESIGN.md`), and say tests read the kit copy, never a root `DESIGN.md`.
- Name the existing tests that pin behaviour the change must keep (for example `scripts/titlebar.test.mjs`, `scripts/components-token-scope.test.mjs`, `scripts/effects-js.test.mjs`).
- Start from an issue number when possible: a change started with `--text` is reachable only by its exact text.

## Phase 6 — Follow-on improvements (owner, 2026-12-02; next session)

Owner approved all four, about 6–7 slices and $30–60, in a fresh session. Run the two lab pages in parallel first, so the owner picks both at once; run 6.1 and 6.2 in ads meanwhile.

1. **Dissolve for swaps, and wire the remaining recipes** (1–2 ads runs, no lab: the look is the approved dissolve). A text swap (a label changing, a counter value) and an icon swap (copy to check) get the dither dissolve, from the flavour filter row "cross-blur in text swap, icon swap". The segmented, disclosure and skeleton recipes in `motion.js` get helpers that components call, as #162 did for dialog, toast and tooltip.
2. **DESIGN.md eval script** (1 ads run, tooling). Turn the manual scaffold test into a repeatable check: a fresh agent gets only `packages/ui-kit/agent/DESIGN.md` and the kit CSS, builds the fixed settings-screen brief, and the script scores the result: kit classes used, `sl-audit` findings, reported gaps. Baseline from 2026-11-27: 2 classes and 13 gaps (DESIGN.md of #126), 26 and 9 (#131), 27 and 1 (#132).
3. **Accent dot contrast in light** (lab page, owner pick, then 1 ads run). The accent dot of the title bar, `sl-header__dot` and the wordmark period measured 1.65:1 on the amber (default) product's light header, 2.80:1 on introspect, 3.37:1 on spexr; WCAG 1.4.11 asks 3:1 for a non-text mark. Fix per product without a new token where possible.
4. **Voice and input glow** (lab page, owner pick, then 1 ads run, new feature). From Libraries.dev "voice glow", kept by the flavour filter: an aurora reading bound to a live input level, since the aurora's one meaning is state (L6).

Follow-ups open on `main`: #143, #145, #158, #160.

### Phase 6 status (2026-12-03)

All four items are on `main`. Spend: $25.13 in the five landed ads changes, plus the stopped #165 and two lab agents.

| Item | Issue | Result |
|---|---|---|
| 6.1 swap | #163 | `swapContent()` on a separate `SWAP` timing (owner: keep the six-recipe list and its test unchanged). The showcase demos were not added: follow-up #173. |
| 6.1 helpers | #164 | `selectSegment`, `openDisclosure`, `closeDisclosure`, `toggleDisclosure`. The skeleton needs none: `revealBlocks` covers it. |
| 6.2 eval | #176 (refiled from #165) | `npm run eval:design-md`: opt-in runner, pure scorer, settings-screen brief. The runner still loads the operator's global `CLAUDE.md`. |
| 6.3 dot | #168 | Owner pick A: the three dots cap their oklch lightness at `--slc-edge-accent-lmax` in light. The wordmark period loses its 0.36.3 logo exemption. Light ratios: amber 3.44, spexr 3.54, introspect 3.13, roboemot 3.70. |
| 6.4 voice | #169 | Owner pick: a pixel meter `.sl-level` inside the mic button (`mountLevel()`), not the edge glow, so any button can reuse it. |

Lessons for briefs:
- Never name a test file in an issue. ads names frozen tests `<name>.cdr<NNNN>.test.mjs`. An implementer that follows the issue creates a second file, and the test-path guard refuses it on every try. An `--answer` reaches only the test author, so the fix is a refiled issue.
- Never ask a change to edit a test file of an earlier change. The guard refuses that too.
- A machine that sleeps during a run burns the time budget and can kill an agent mid-step.
- A high-risk change that waits for sign-off while other changes land is re-checked on the new `main` at sign-off, and can go back to work.

New follow-ups: #171 and #178 (`motion.d.ts`), #173 (swap demos), #175, #182 and #183 (`titlebar.test.mjs` dot colour), #180 and #181 (eval), #185 (forced colours for `.sl-level`).

Showcase review (2026-12-03): nine page-only mistakes landed in #188 (mic glyph, 390px scroll, disclosure overflow, motion demos outside §05, hand-built tooltip and dialog, empty thinking column, sticky header on phones, swap demos from #173). The review also measured control rest outlines at about 1.7:1. That is the owner's 2026-10-26 hairline (`--slc-edge-hairline`, `components.css:142`): the label identifies the control and hover restores 3:1. The owner kept it on 2026-12-03 after comparing it with darker options on `lab/control-outline-contrast.html`.

Not released: `@sondalab/ui-kit` is still 0.45.0 on npm.
