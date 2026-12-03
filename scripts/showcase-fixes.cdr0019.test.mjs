import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(resolve(HERE, p), "utf8");
const html = read("../showcase/index.html");

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const squash = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, "");

const styleCss = squash([...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n"));
const componentsCss = squash(read("../packages/ui-kit/components.css"));

// Whitespace-free declaration bodies of every rule with exactly this selector.
function ruleBodies(css, selector) {
  const re = new RegExp("(?:^|[}{,;])" + esc(squash(selector)) + "\\{([^}]*)\\}", "g");
  return [...css.matchAll(re)].map((m) => m[1]);
}

function mediaBlock(css, query) {
  const head = "@media" + squash(query) + "{";
  const out = [];
  let from = 0;
  for (;;) {
    const i = css.indexOf(head, from);
    if (i < 0) break;
    let depth = 1;
    let j = i + head.length;
    while (j < css.length && depth > 0) {
      if (css[j] === "{") depth++;
      else if (css[j] === "}") depth--;
      j++;
    }
    out.push(css.slice(i + head.length, j - 1));
    from = j;
  }
  return out;
}

// Declarations that style an element id: its own rule(s) plus its inline style.
function declsForId(id) {
  const parts = ruleBodies(styleCss, "#" + id);
  const tag = html.match(new RegExp("<[a-z]+\\b[^>]*\\bid=\"" + esc(id) + "\"[^>]*>"));
  assert.ok(tag, `#${id} exists`);
  const inline = tag[0].match(/\bstyle="([^"]*)"/);
  if (inline) parts.push(squash(inline[1]));
  return parts.join(";");
}

const decl = (body, prop) => {
  const m = body.match(new RegExp("(?:^|;)" + esc(prop) + ":([^;]*)"));
  return m ? m[1] : null;
};

test("#level-mic carries the capsule mic", () => {
  const i = html.indexOf('id="level-mic"');
  assert.ok(i > 0);
  const block = html.slice(i, html.indexOf("</button>", i));
  const rect = block.match(/<rect\b[^>]*>/);
  assert.ok(rect, "a rect in #level-mic");
  for (const [k, v] of [["x", "5.5"], ["y", "1.5"], ["width", "5"], ["height", "8"], ["rx", "2.5"]]) {
    assert.match(rect[0], new RegExp("\\b" + k + '="' + esc(v) + '"'), `rect ${k}=${v}`);
  }
  assert.ok(block.includes('d="M3 7.5a5 5 0 0 0 10 0M8 12.5v2"'));
  assert.ok(!block.includes("M8 2v7M5 7a3 3 0 0 0 6 0M8 12v2"));
});

test("390px rules stop horizontal scroll", () => {
  assert.ok(ruleBodies(styleCss, ".g-cell").some((b) => decl(b, "min-width") === "0"), ".g-cell min-width:0");
  assert.ok(ruleBodies(styleCss, ".g-demo--col").some((b) => decl(b, "flex-wrap") === "nowrap"), ".g-demo--col nowrap");
  assert.ok(
    ruleBodies(styleCss, ".art-heads").some((b) => (decl(b, "grid-template-columns") || "").includes("minmax(min(100%,34rem),1fr)")),
    ".art-heads minmax(min(100%, 34rem), 1fr)",
  );
  const media = mediaBlock(styleCss, "(max-width: 600px)");
  assert.ok(media.length > 0, "a max-width:600px media query");
  assert.ok(
    media.some((m) => ruleBodies(m, ".art-head").some((b) => decl(b, "grid-template-columns") === "1fr")),
    ".art-head 1fr under 600px",
  );
});

test("#motion-disc is styled with tokens that exist in the kit", () => {
  const body = declsForId("motion-disc");
  const font = decl(body, "font") || "";
  assert.ok(font.includes("var(--sl-text-sm)") && font.includes("var(--sl-font-mono)"), "font uses both tokens");
  assert.equal(decl(body, "white-space"), "pre-wrap");
  assert.equal(decl(body, "overflow-wrap"), "anywhere");
  assert.equal(decl(body, "margin"), "0");
  const tokens = squash(read("../packages/ui-kit/tokens.css"));
  assert.ok(tokens.includes("--sl-text-sm:"), "--sl-text-sm defined in the kit");
  assert.ok(tokens.includes("--sl-font-mono:"), "--sl-font-mono defined in the kit");
});

test("motion, agent and level demos live in section 05, and every id survives once", () => {
  const idx = html.indexOf('<span class="sec-idx">05</span>');
  assert.ok(idx > 0, "section 05 exists");
  const start = html.lastIndexOf("\n    <section", idx);
  const end = html.indexOf("\n    </section>", idx);
  const mainEnd = html.indexOf("</main>");
  assert.ok(start >= 0 && end > idx);
  const sec = html.slice(start, end);
  const headEnd = sec.indexOf("</div>", sec.indexOf("sec-head"));
  const capEnd = sec.indexOf("</p>", sec.indexOf('class="cap"', headEnd));
  assert.ok(capEnd > headEnd, "section 05 has a caption after its head");
  for (const id of ["motion-replay", "motion-dialog", "motion-toast", "motion-tooltip", "motion-seg", "motion-disc",
    "agent-replay", "agent-think-host", "agent-blocks", "agent-mosaic", "level-mic", "level-meter", "level-input"]) {
    const at = sec.indexOf(`id="${id}"`);
    assert.ok(at > capEnd, `#${id} sits in section 05 after its head and caption`);
    assert.ok(html.indexOf(`id="${id}"`) < mainEnd, `#${id} is before </main>`);
  }
  assert.ok(html.indexOf('id="motion-demo-title"') < mainEnd);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  for (const id of ["theme-seg", "accent-seg", "field", "demo-query", "demo-query-hint", "demo-accent", "demo-accent-error",
    "demo-mixed", "demo-kv", "art-field-cell", "art-field", "motion-demo-title", "motion-disc-btn", "motion-skel",
    "motion-content", "agent-think", "agent-working-title", "level-title", "motion-replay", "motion-dialog",
    "motion-toast", "motion-tooltip", "motion-seg", "motion-disc", "agent-replay", "agent-think-host", "agent-blocks",
    "agent-mosaic", "level-mic", "level-meter", "level-input"]) {
    assert.equal(ids.filter((x) => x === id).length, 1, `#${id} exactly once`);
  }
});

test("#motion-tooltip matches .sl-tooltip::after", () => {
  const after = ruleBodies(componentsCss, ".sl-tooltip::after").join(";");
  const bg = decl(after, "background") ?? decl(after, "background-color");
  const color = decl(after, "color");
  assert.ok(bg && color, "the kit rule has a background and a colour");
  const body = declsForId("motion-tooltip");
  assert.equal(decl(body, "background") ?? decl(body, "background-color"), bg);
  assert.equal(decl(body, "color"), color);
});

test("#motion-dialog is an open sl-dialog", () => {
  const m = html.match(/<dialog\b[^>]*\bid="motion-dialog"[^>]*>|<dialog\b(?=[^>]*\bid="motion-dialog")[^>]*>/);
  assert.ok(m, "#motion-dialog is a <dialog>");
  assert.match(m[0], /\bclass="[^"]*\bsl-dialog\b[^"]*"/);
  assert.match(m[0], /\sopen(\s|=|>)/);
  const from = html.indexOf(m[0]);
  const inner = html.slice(from, html.indexOf("</dialog>", from));
  assert.ok(inner.includes("sl-dialog__title"));
  assert.ok(inner.includes("sl-dialog__body"));
  const actions = inner.slice(inner.indexOf("sl-dialog__actions"));
  assert.ok(actions.includes("sl-dialog__actions"));
  assert.equal((actions.match(/<button\b/g) || []).length, 2, "two buttons");
  assert.equal((actions.match(/sl-btn--primary/g) || []).length, 1, "one primary");
  const body = declsForId("motion-dialog");
  assert.equal(decl(body, "position"), "static");
  assert.equal(decl(body, "margin"), "0");
});

test("the thinking matrix has its caption and mountThinking is unchanged", () => {
  const text = "Press Replay to run the three states.";
  const t = html.indexOf(text);
  const h = html.indexOf('id="agent-think-host"');
  assert.ok(t > 0, "caption text present");
  assert.ok(Math.abs(t - h) < 700, "caption is beside the thinking host");
  assert.ok(html.includes('mountThinking(byId("agent-think"));'));
});

test("header is static on a phone and the page reserves scroll padding", () => {
  const media = mediaBlock(styleCss, "(max-width: 600px)");
  assert.ok(
    media.some((m) => ruleBodies(m, "header.top").some((b) => decl(b, "position") === "static")),
    "header.top position:static under 600px",
  );
  assert.ok(ruleBodies(styleCss, "html").some((b) => decl(b, "scroll-padding-top")), "html scroll-padding-top");
});

test("a counter and an icon-button check swap use swapContent", () => {
  assert.match(
    html,
    /import\s*\{[^}]*\bswapContent\b[^}]*\}\s*from\s*["']\.\.\/packages\/ui-kit\/motion\.js["']/,
  );
  assert.ok((html.match(/swapContent\(/g) || []).length >= 2, "at least two swapContent calls");
  assert.ok(/addEventListener\(\s*["']click["']/.test(html.slice(html.indexOf("swapContent"))));
  assert.doesNotMatch(html, /copy[-\s]?prompt/i);
});
