#!/usr/bin/env node
// run.mjs — the opt-in half of the DESIGN.md eval. Starts the `claude` CLI, so
// it is never run by `npm test`. Usage:
//
//   npm run eval:design-md [-- --model <id>]
//
// It copies DESIGN.md and the kit CSS into a fresh temp dir, runs `claude -p`
// there with brief.md only, splits the answer into the HTML page and the GAPS:
// list, scores it, prints one JSON line and appends it to results.jsonl.

import {
  readFileSync,
  writeFileSync,
  appendFileSync,
  mkdtempSync,
  mkdirSync,
  readdirSync,
  copyFileSync,
  rmSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join, relative, resolve } from "node:path";
import { score } from "./score.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
const KIT = join(ROOT, "packages", "ui-kit");
const DESIGN_MD = join(KIT, "agent", "DESIGN.md");
const BRIEF = join(HERE, "brief.md");
const RESULTS = join(HERE, "results.jsonl");

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--model" && argv[i + 1]) args.model = argv[++i];
    else if (argv[i].startsWith("--model=")) args.model = argv[i].slice("--model=".length);
  }
  return args;
}

/** Every .css file under the kit package, node_modules left out. */
function kitCss(dir = KIT, acc = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name.startsWith(".")) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) kitCss(p, acc);
    else if (e.isFile() && e.name.endsWith(".css")) acc.push(p);
  }
  return acc;
}

/** Split an answer into the HTML page and the text from `GAPS:` on. */
export function splitAnswer(answer) {
  const text = String(answer ?? "");
  const g = text.indexOf("GAPS:");
  const gaps = g >= 0 ? text.slice(g) : "";
  const head = g >= 0 ? text.slice(0, g) : text;
  const fenced = /```html\s*\n([\s\S]*?)```/i.exec(head);
  if (fenced) return { html: fenced[1].trim(), gaps };
  const start = head.search(/<!doctype html|<html[\s>]/i);
  const endTag = head.toLowerCase().lastIndexOf("</html>");
  if (start >= 0) {
    const end = endTag > start ? endTag + "</html>".length : head.length;
    return { html: head.slice(start, end).trim(), gaps };
  }
  return { html: head.trim(), gaps };
}

async function main() {
  const { model } = parseArgs(process.argv.slice(2));
  const brief = readFileSync(BRIEF, "utf8");
  const designMd = readFileSync(DESIGN_MD);
  const hash = createHash("sha256").update(designMd).digest("hex");

  const work = mkdtempSync(join(tmpdir(), "design-md-eval-run-"));
  try {
    writeFileSync(join(work, "DESIGN.md"), designMd);
    for (const src of kitCss()) {
      const dst = join(work, "ui-kit", relative(KIT, src));
      mkdirSync(dirname(dst), { recursive: true });
      copyFileSync(src, dst);
    }

    const cliArgs = ["-p", brief];
    if (model) cliArgs.push("--model", model);
    const res = spawnSync("claude", cliArgs, {
      cwd: work,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    if (res.error) throw res.error;
    if (res.status !== 0) {
      throw new Error(`claude exited ${res.status}: ${(res.stderr || "").trim()}`);
    }

    const { html, gaps } = splitAnswer(res.stdout);
    const s = await score({ html, gaps });
    const line = JSON.stringify({
      date: new Date().toISOString(),
      designMd: hash,
      ...(model ? { model } : {}),
      ...s,
    });
    console.log(line);
    appendFileSync(RESULTS, line + "\n");
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exitCode = 1;
});
