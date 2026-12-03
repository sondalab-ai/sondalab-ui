# design-md-eval

Measures how well an agent builds a page from `packages/ui-kit/agent/DESIGN.md`
alone. It is opt-in: it starts the `claude` CLI, so `npm test` never runs it.

## Run

```sh
npm run eval:design-md
npm run eval:design-md -- --model <model-id>
```

`run.mjs` copies `DESIGN.md` and the kit CSS into a fresh temp dir, runs
`claude -p` there with `brief.md` only (and `--model` when given), splits the
answer into the HTML page and the `GAPS:` list, scores it, prints one JSON line
and appends it to `results.jsonl` with the date and the sha256 of `DESIGN.md`.
The temp dir is deleted afterwards.

## Reading the scores

`score({ html, gaps })` in `score.mjs` returns:

- `classes` — distinct class names in the HTML that are in any `classes` list of
  `packages/ui-kit/agent/catalog.json`. Higher means the agent used the kit
  rather than rebuilding components by hand. A class used many times counts once.
- `unknownSl` — distinct `sl-*` classes in the HTML that are not in the catalog,
  each listed once. These are made-up kit classes; the goal is `[]`.
- `audit: { R, A }` — R-violation and A-deviation counts from `sl-audit.mjs`
  run on the HTML with `--product spexr --substrate App`. Lower is better.
  `score()` writes the HTML to a temp file and runs sl-audit's own exported
  checks on it in-process (the ones its CLI runs), so the file exists for
  milliseconds and no child process is started. The temp dir
  (`.audit-tmp-*`) is made beside `score.mjs`, not in the OS temp dir, so
  test files running in parallel that watch the OS temp dir never see it.
- `gaps` — non-empty lines after `GAPS:`: the things the agent says DESIGN.md
  did not tell it. Lower is better; 0 when the answer has no `GAPS:` line.

Compare rows of `results.jsonl` with the same `designMd` hash to see run-to-run
noise, and across hashes to see the effect of a DESIGN.md change.

## Reference numbers (2026-11-27)

Reference only, not test thresholds:

| Run  | classes | gaps |
| ---- | ------: | ---: |
| #126 |       2 |   13 |
| #131 |      26 |    9 |
| #132 |      27 |    1 |

## Tests

`scripts/design-md-eval.cdr0017.test.mjs` covers `score()` only. The fixtures
in `fixtures/` are a kit-class page, a hand-built page and a gaps list for
trying the scorer by hand; no test starts an agent or uses the network.
