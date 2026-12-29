#!/usr/bin/env node
// Zero-dependency static validator for technical-docs (Tier 2 gate).
// Usage: node check-doc.mjs <doc-path> [--repo <root>] [--shorthand prefix=base]...

import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
let docArg = null;
let repoRoot = process.cwd();
const shorthands = [];

for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === "--repo" && args[i + 1]) {
    repoRoot = path.resolve(args[++i]);
  } else if (arg === "--shorthand" && args[i + 1]) {
    const val = args[++i];
    const eqIdx = val.indexOf("=");
    if (eqIdx > 0) {
      const prefix = val.slice(0, eqIdx);
      const base = val.slice(eqIdx + 1);
      if (prefix && base) shorthands.push([prefix, base]);
    }
  } else if (!arg.startsWith("--") && !docArg) {
    docArg = arg;
  }
}

if (!docArg) {
  console.error("Usage: node check-doc.mjs <doc-path> [--repo <root>] [--shorthand prefix=base]");
  process.exit(2);
}

const docPath = path.resolve(docArg);
if (!fs.existsSync(docPath) || !fs.statSync(docPath).isFile()) {
  console.error(`Document not found: ${docPath}`);
  process.exit(2);
}

const docDir = path.dirname(docPath);
const raw = fs.readFileSync(docPath, "utf8");
const lines = raw.split(/\r?\n/);

const errors = [];
const warnings = [];
const err = (line, msg) => errors.push(`L${line}: ${msg}`);
const warn = (line, msg) => warnings.push(`L${line}: ${msg}`);

// 1. YAML front matter check
let fmEndLine = -1;
if (lines[0]?.trim() !== "---") {
  err(1, "Missing YAML front matter opening '---'");
} else {
  const endIdx = lines.slice(1).findIndex((l) => l.trim() === "---");
  if (endIdx === -1) {
    err(1, "Unclosed YAML front matter");
  } else {
    fmEndLine = endIdx + 1;
    const fm = lines.slice(1, fmEndLine).join("\n");
    const requiredKeys = [
      ["status", "estado"],
      ["reviewed", "revisado"],
      ["commit"],
      ["uncommitted-changes", "cambios-sin-commit"],
    ];
    for (const aliases of requiredKeys) {
      const pattern = new RegExp(`^(?:${aliases.join("|")})\\s*:`, "m");
      if (!pattern.test(fm)) err(1, `Front matter missing '${aliases[0]}:'`);
    }
  }
}

// Track fences, headings, sections, anchors, and mermaid blocks
let inFence = false;
let fenceChar = "";
let fenceLen = 0;
let fenceLang = "";
let mermaidStart = -1;
let mermaidLines = [];
const mermaidBlocks = [];
const pendingAnchors = [];
const headingSlugs = new Set();
const headingCounts = new Map();
let currentSection = null;
const sec4Rules = new Map();
const sec4Retired = new Set();
const sec14Ids = new Set();
let hasSec4 = false;
let hasSec14 = false;

const addHeadingSlugs = (headingText) => {
  const cleaned = headingText
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .trim();

  const unicodeBase = cleaned
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");

  const asciiBase = cleaned
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

  for (const base of new Set([unicodeBase, asciiBase])) {
    if (!base) continue;
    const count = headingCounts.get(base) ?? 0;
    headingCounts.set(base, count + 1);
    headingSlugs.add(count === 0 ? base : `${base}-${count}`);
  }
};

const KNOWN_EXTS = new Set([
  "ts", "tsx", "js", "jsx", "mjs", "cjs", "mts", "cts",
  "json", "yaml", "yml", "toml", "sql", "md", "mdx",
  "py", "go", "rs", "java", "kt", "rb", "php", "sh", "bash",
  "css", "scss", "html", "vue", "svelte", "graphql", "prisma", "env"
]);

const fileLineCache = new Map();
const resolveCitedFile = (rawPath) => {
  const candidates = [path.resolve(repoRoot, rawPath)];
  for (const [prefix, base] of shorthands) {
    if (rawPath.startsWith(prefix)) {
      const rest = rawPath.slice(prefix.length).replace(/^\/+/, "");
      candidates.push(path.resolve(repoRoot, base, rest));
      candidates.push(path.resolve(repoRoot, base, rawPath.replace(/^\/+/, "")));
    }
  }
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
};

const getLineCount = (absFile) => {
  if (!fileLineCache.has(absFile)) {
    fileLineCache.set(absFile, fs.readFileSync(absFile, "utf8").split(/\r?\n/).length);
  }
  return fileLineCache.get(absFile);
};

const stripInlineCode = (s) => s.replace(/`[^`]*`/g, "");

for (let i = fmEndLine + 1; i < lines.length; i++) {
  const lineNum = i + 1;
  const line = lines[i];

  if (!inFence) {
    const openMatch = line.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
    if (openMatch) {
      inFence = true;
      fenceChar = openMatch[1][0];
      fenceLen = openMatch[1].length;
      fenceLang = openMatch[2].trim().split(/\s+/)[0].toLowerCase();
      if (fenceLang === "mermaid") {
        mermaidStart = lineNum;
        mermaidLines = [];
      }
      continue;
    }
  } else {
    const closeRe = new RegExp(`^\\s{0,3}${fenceChar}{${fenceLen},}\\s*$`);
    if (closeRe.test(line)) {
      if (fenceLang === "mermaid") {
        mermaidBlocks.push({ start: mermaidStart, end: lineNum, body: mermaidLines });
      }
      inFence = false;
      fenceChar = "";
      fenceLen = 0;
      fenceLang = "";
      continue;
    }
    if (fenceLang === "mermaid") mermaidLines.push({ lineNum, text: line });
    continue;
  }

  // Headings & section tracking
  const hMatch = line.match(/^(#{1,6})\s+(.+)$/);
  if (hMatch) {
    addHeadingSlugs(hMatch[2]);
    if (hMatch[1] === "##") {
      if (/^4\.?\s/.test(hMatch[2])) {
        currentSection = 4;
        hasSec4 = true;
      } else if (/^14\.?\s/.test(hMatch[2])) {
        currentSection = 14;
        hasSec14 = true;
      } else {
        currentSection = null;
      }
    }
  }

  // 2. Rule IDs in Section 4 and Section 14
  const ruleRegex = /\b((?:RN|BR)-[A-Z0-9]{2,6}-\d{2,3})\b/g;
  if (currentSection === 4) {
    const defMatch = line.match(
      /^(?:[-*]\s+|\|\s*|#{3,6}\s+)?(?:\*\*|`)?((?:RN|BR)-[A-Z0-9]{2,6}-\d{2,3})(?:\*\*|`)?/
    );
    if (defMatch) {
      const id = defMatch[1];
      if (sec4Rules.has(id)) err(lineNum, `Duplicate rule ID '${id}' (first at L${sec4Rules.get(id)})`);
      else sec4Rules.set(id, lineNum);
      if (/retirad|retired/i.test(line)) sec4Retired.add(id);
    }
  } else if (currentSection === 14) {
    for (const m of line.matchAll(ruleRegex)) sec14Ids.add(m[1]);
  }

  // 3. Verify `path:line` (and `path:start-end`) citations against disk
  for (const m of line.matchAll(
    /`([A-Za-z0-9_@./$-]+\.[A-Za-z0-9]+):(\d+)(?:-(\d+))?(?:\s*\([^)]+\))?`/g
  )) {
    const [, citedPath, startStr, endStr] = m;
    if (citedPath.startsWith("path/to/") || /^\d+(?:\.\d+){3}$/.test(citedPath)) continue;
    const ext = path.extname(citedPath).slice(1).toLowerCase();
    if (!citedPath.includes("/") && !KNOWN_EXTS.has(ext)) continue;

    const resolved = resolveCitedFile(citedPath);
    if (!resolved) {
      err(lineNum, `Cited file not found on disk: '${citedPath}'`);
    } else {
      const total = getLineCount(resolved);
      const startLine = Number(startStr);
      const endLine = endStr ? Number(endStr) : startLine;
      if (startLine < 1 || startLine > total) {
        err(lineNum, `Cited line out of range: '${citedPath}:${startLine}' (file has ${total} lines)`);
      } else if (endLine < startLine || endLine > total) {
        err(lineNum, `Cited line range out of range: '${citedPath}:${startLine}-${endLine}' (file has ${total} lines)`);
      }
    }
  }

  // 4. Relative links & internal anchors (outside inline code)
  const lineNoCode = stripInlineCode(line);
  for (const m of lineNoCode.matchAll(/\[[^\]]+\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const target = m[1];
    if (/^(https?:|mailto:|tel:|file:|data:|javascript:)/i.test(target)) continue;
    const hashIdx = target.indexOf("#");
    const filePart = hashIdx === -1 ? target : target.slice(0, hashIdx);
    const anchorPart = hashIdx === -1 ? "" : target.slice(hashIdx + 1);

    if (filePart) {
      let decodedFile = filePart;
      try {
        decodedFile = decodeURIComponent(filePart);
      } catch {
        // keep raw path if malformed escape
      }
      const absTarget = path.resolve(docDir, decodedFile);
      if (!fs.existsSync(absTarget)) err(lineNum, `Broken relative link: '${target}'`);
    } else if (anchorPart) {
      let decodedAnchor = anchorPart;
      try {
        decodedAnchor = decodeURIComponent(anchorPart);
      } catch {
        // keep raw anchor
      }
      pendingAnchors.push({ lineNum, anchor: decodedAnchor.toLowerCase() });
    }
  }

  // 5. Anti-patterns: legacy spec refs & unanchored temporal drift (outside inline code)
  if (/\b(?:see|ver)\s+(?:rule|regla)\s+\d+/i.test(lineNoCode) || /\bold spec rule\b/i.test(lineNoCode)) {
    err(lineNum, "Legacy spec rule number reference detected (must be self-contained)");
  }
  if (
    /\b(?:recently added|recientemente|currently|actualmente|soon|pr[oó]ximamente)\b/i.test(lineNoCode) &&
    !/\b20\d{2}-\d{2}-\d{2}\b|\b[0-9a-f]{7,40}\b/.test(line)
  ) {
    warn(lineNum, "Possible unanchored temporal wording (add date/commit or rephrase in present tense)");
  }
}

if (inFence) err(lines.length, "Unclosed code fence at end of file");

// Deferred same-file anchor validation
for (const { lineNum, anchor } of pendingAnchors) {
  if (!headingSlugs.has(anchor)) err(lineNum, `Broken internal anchor '#${anchor}'`);
}

// Rule traceability S4 <-> S14
if (hasSec4 && hasSec14) {
  for (const [id, lineNum] of sec4Rules) {
    if (!sec4Retired.has(id) && !sec14Ids.has(id)) {
      err(lineNum, `Rule '${id}' from Section 4 is missing in Section 14 traceability matrix`);
    }
  }
}

// 6. Mermaid Tier 2 static validation
for (const block of mermaidBlocks) {
  const texts = block.body.map((b) => b.text);
  const firstIdx = texts.findIndex((t) => t.trim() !== "");

  // Check quoted title front matter
  if (firstIdx === -1 || texts[firstIdx].trim() !== "---") {
    err(block.start, "Mermaid block missing YAML front matter '--- title: \"...\" ---'");
  } else {
    const closeOffset = texts.slice(firstIdx + 1).findIndex((t) => t.trim() === "---");
    const fmBody = closeOffset > -1 ? texts.slice(firstIdx + 1, firstIdx + 1 + closeOffset).join("\n") : "";
    if (!/^\s*title:\s*".+"\s*$/m.test(fmBody)) {
      err(block.start, "Mermaid front matter must contain a double-quoted title: \"...\"");
    }
  }

  const diagramLine = block.body.find((b) =>
    /^\s*(flowchart|sequenceDiagram|erDiagram|stateDiagram-v2|C4Context|C4Component|C4Container)\b/.test(b.text)
  );
  if (!diagramLine) {
    err(block.start, "Mermaid block missing valid diagram type (flowchart, sequenceDiagram, erDiagram, stateDiagram-v2)");
  } else if (/C4(Context|Component|Container)/.test(diagramLine.text)) {
    err(diagramLine.lineNum, "Forbidden Mermaid C4* syntax; use flowchart with C4 classDef styling");
  }

  const isFlowchart = diagramLine && /^\s*flowchart\b/.test(diagramLine.text);
  const isSequence = diagramLine && /^\s*sequenceDiagram\b/.test(diagramLine.text);
  let usesClassDef = false;
  for (const { lineNum, text } of block.body) {
    if (/^\s*classDef\b/.test(text)) usesClassDef = true;
    if (isFlowchart) {
      if (/\b[A-Za-z0-9_]+\[(?!")[^\]"]*[():/][^\]"]*\]/.test(text)) {
        err(lineNum, "Unquoted flowchart node label contains punctuation; wrap in double quotes");
      }
      if (/(?:-->|-\.->|==>)\|(?!")[^|"]*[():/][^|"]*\|/.test(text)) {
        err(lineNum, "Unquoted flowchart edge label contains punctuation; wrap in double quotes");
      }
    }
  }

  const trailing = lines.slice(block.end, block.end + 8).join("\n");
  if (usesClassDef && !/(legend|leyenda)/i.test(trailing)) {
    warn(block.end, "Styled Mermaid diagram has no Legend within 8 lines after fence");
  }
  if (
    (isFlowchart || isSequence) &&
    !/(text equivalent|equivalente (?:textual|en texto)|resumen textual)/i.test(trailing)
  ) {
    warn(block.end, "Diagram has no plain-text equivalent within 8 lines after fence");
  }
}

// Output report
console.log(`check-doc: ${path.relative(repoRoot, docPath) || docPath}`);
console.log(
  `  Mermaid blocks: ${mermaidBlocks.length} | S4 rules: ${sec4Rules.size} | Errors: ${errors.length} | Warnings: ${warnings.length}`
);
for (const e of errors) console.log(`  [ERROR] ${e}`);
for (const w of warnings) console.log(`  [WARN]  ${w}`);
process.exit(errors.length > 0 ? 1 : 0);
