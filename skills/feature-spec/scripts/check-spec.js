#!/usr/bin/env node
// Zero-dependency static validator for feature-spec.
// Usage: node check-spec.js <spec-path>

const fs = require("node:fs");
const path = require("node:path");

const docArg = process.argv.slice(2).find((arg) => !arg.startsWith("-"));
if (!docArg) {
  console.error("Usage: node check-spec.js <spec-path>");
  process.exit(2);
}

const docPath = path.resolve(docArg);
if (!fs.existsSync(docPath) || !fs.statSync(docPath).isFile()) {
  console.error(`Specification not found: ${docPath}`);
  process.exit(2);
}

const raw = fs.readFileSync(docPath, "utf8");
const lines = raw.split(/\r?\n/);
const errors = [];
const warnings = [];
const error = (lineNum, message) => errors.push(`L${lineNum}: ${message}`);
const warn = (lineNum, message) => warnings.push(`L${lineNum}: ${message}`);

// ---------------------------------------------------------------------------
// Front matter
// ---------------------------------------------------------------------------
let fmEnd = -1;
if (lines[0]?.trim() !== "---") {
  error(1, "Missing YAML front matter opening '---'");
} else {
  const closeIndex = lines.slice(1).findIndex((line) => line.trim() === "---");
  if (closeIndex === -1) {
    error(1, "Unclosed YAML front matter");
  } else {
    fmEnd = closeIndex + 1;
    const fm = lines.slice(1, fmEnd).join("\n");
    for (const key of ["title", "status", "version", "date", "author", "owner"]) {
      const keyPattern = new RegExp(`^${key}\\s*:`, "m");
      const valuePattern = new RegExp(`^${key}\\s*:\\s*\\S`, "m");
      if (!keyPattern.test(fm)) {
        error(1, `Front matter missing '${key}:'`);
      } else if (!valuePattern.test(fm)) {
        error(1, `Front matter key '${key}:' has no value`);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------
const sections = new Map();
const sectionHeadingLines = [];
for (let i = fmEnd + 1; i < lines.length; i++) {
  const match = lines[i].match(/^##\s+(\d+)\b/);
  if (match) {
    const num = Number(match[1]);
    if (sections.has(num)) {
      error(i + 1, `Duplicate section heading for Section ${num}`);
    } else {
      sections.set(num, { start: i, end: lines.length });
      sectionHeadingLines.push({ num, index: i });
    }
  }
}
for (let i = 0; i < sectionHeadingLines.length; i++) {
  const current = sectionHeadingLines[i];
  const next = sectionHeadingLines[i + 1];
  const section = sections.get(current.num);
  if (section) section.end = next ? next.index : lines.length;
}
for (let n = 1; n <= 10; n++) {
  if (!sections.has(n)) error(1, `Missing required Section ${n} heading ('## ${n}. ...')`);
}
const sectionText = (n) => {
  const section = sections.get(n);
  return section ? lines.slice(section.start, section.end).join("\n") : "";
};
const sectionStartLine = (n) => {
  const section = sections.get(n);
  return section ? section.start + 1 : 1;
};

// ---------------------------------------------------------------------------
// Global export cleanliness: placeholders, TODOs, em/en-dashes
// ---------------------------------------------------------------------------
const allowedHtmlTag =
  /^<\/?(?:br|a|p|span|div|strong|em|code|pre|table|thead|tbody|tr|td|th|ul|ol|li|sub|sup|blockquote|hr)\b[^<>]*>$/i;
for (let i = 0; i < lines.length; i++) {
  const lineNum = i + 1;
  const line = lines[i];
  if (/\u2014|\u2013/.test(line)) {
    error(lineNum, "Contains an em-dash or en-dash; use an ASCII hyphen, colon, or period");
  }
  if (/\b(?:TODO|TBD)\b/i.test(line)) {
    error(lineNum, "Contains unresolved TODO/TBD marker");
  }
  for (const match of line.matchAll(/<([^<>\n]+)>/g)) {
    const full = match[0];
    if (/^https?:\/\/|^mailto:/i.test(match[1])) continue;
    if (allowedHtmlTag.test(full)) continue;
    if (/^[A-Za-z][A-Za-z0-9 _./-]*$/.test(match[1])) {
      error(lineNum, `Contains unresolved angle-bracket placeholder '${full}'`);
    }
  }
}

// ---------------------------------------------------------------------------
// Code fences and Mermaid blocks
// ---------------------------------------------------------------------------
let inFence = false;
let fenceChar = "";
let fenceLength = 0;
let fenceLang = "";
let fenceStart = -1;
let fenceBody = [];
const fencedRanges = [];
const mermaidBlocks = [];

for (let i = fmEnd + 1; i < lines.length; i++) {
  const lineNum = i + 1;
  const line = lines[i];
  if (!inFence) {
    const open = line.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
    if (open) {
      inFence = true;
      fenceChar = open[1][0];
      fenceLength = open[1].length;
      fenceLang = open[2].trim().split(/\s+/)[0].toLowerCase();
      fenceStart = lineNum;
      fenceBody = [];
      continue;
    }
  } else {
    const close = new RegExp(`^\\s{0,3}${fenceChar}{${fenceLength},}\\s*$`);
    if (close.test(line)) {
      fencedRanges.push({ start: fenceStart, end: lineNum });
      if (fenceLang === "mermaid") {
        mermaidBlocks.push({ start: fenceStart, end: lineNum, body: fenceBody });
      }
      inFence = false;
      fenceChar = "";
      fenceLength = 0;
      fenceLang = "";
      fenceBody = [];
      continue;
    }
    fenceBody.push({ lineNum, text: line });
  }
}
if (inFence) error(lines.length, "Unclosed code fence at end of file");

const isInsideFence = (lineNum) =>
  fencedRanges.some((range) => lineNum > range.start && lineNum < range.end);

const flowchartNodeCount = (body) => {
  const ids = new Set();
  for (const { text } of body) {
    const trimmed = text.trim();
    if (!trimmed || trimmed.startsWith("%%")) continue;
    if (
      /^(?:flowchart|graph|subgraph|end|direction|classDef|class|style|linkStyle|click)\b/.test(trimmed)
    ) {
      continue;
    }
    const withoutQuoted = trimmed.replace(/"[^"]*"/g, "");
    for (const match of withoutQuoted.matchAll(/\b([A-Za-z_][A-Za-z0-9_]*)\s*(?:\[|\(|\{)/g)) {
      ids.add(match[1]);
    }
    const parts = withoutQuoted.split(/\s*(?:-->|---|-\.->|==>|-\.-)\s*/);
    for (let p = 0; p < parts.length; p++) {
      let part = parts[p].trim();
      part = part.replace(/^\|[^|]*\|\s*/, "").replace(/\s*\|[^|]*\|$/, "").trim();
      if (!part) continue;
      const edgeLabel = part.match(/^\|[^|]*\|\s*(.*)$/);
      if (edgeLabel) part = edgeLabel[1].trim();
      const first = part.match(/^([A-Za-z_][A-Za-z0-9_]*)/);
      if (first) ids.add(first[1]);
      const last = part.match(/([A-Za-z_][A-Za-z0-9_]*)$/);
      if (last) ids.add(last[1]);
    }
  }
  return ids.size;
};

const sequenceMessageCount = (body) =>
  body.filter(
    ({ text }) =>
      /(?:-->>|->>|-->|->|--x|-x|--\)|-\))/.test(text) &&
      !/^\s*(?:%%|participant|actor|note)\b/.test(text)
  ).length;

const erEntityCount = (body) => {
  const entities = new Set();
  for (const { text } of body) {
    const match = text.match(/^\s*([A-Za-z_][A-Za-z0-9_-]*)\s*\{/);
    if (match && match[1] !== "erDiagram") entities.add(match[1]);
  }
  return entities.size;
};

const stateCount = (body) => {
  const states = new Set();
  for (const { text } of body) {
    const trimmed = text.trim();
    if (
      !trimmed ||
      /^(?:stateDiagram-v2|stateDiagram|direction|note|classDef|class)\b/.test(trimmed)
    ) {
      continue;
    }
    const alias = trimmed.match(/^state\s+.*\bas\s+([A-Za-z_][A-Za-z0-9_]*)/);
    if (alias) {
      states.add(alias[1]);
      continue;
    }
    const arrows = trimmed.match(
      /^([A-Za-z_][A-Za-z0-9_]*|\*)\s*-->\s*([A-Za-z_][A-Za-z0-9_]*|\*)/
    );
    if (arrows) {
      if (arrows[1] !== "*") states.add(arrows[1]);
      if (arrows[2] !== "*") states.add(arrows[2]);
    }
  }
  return states.size;
};

for (const block of mermaidBlocks) {
  const texts = block.body.map((b) => b.text);
  const firstIndex = texts.findIndex((t) => t.trim() !== "");
  if (firstIndex === -1 || texts[firstIndex].trim() !== "---") {
    error(block.start, "Mermaid block missing YAML front matter '--- title: \"...\" ---'");
  } else {
    const closeOffset = texts.slice(firstIndex + 1).findIndex((t) => t.trim() === "---");
    if (closeOffset === -1) {
      error(block.start, "Unclosed Mermaid YAML front matter");
    } else {
      const fmBody = texts.slice(firstIndex + 1, firstIndex + 1 + closeOffset).join("\n");
      if (!/^\s*title:\s*".+"\s*$/m.test(fmBody)) {
        error(block.start, 'Mermaid front matter must contain a double-quoted title: "..."');
      }
    }
  }

  const diagramEntry = block.body.find((b) =>
    /^\s*(?:flowchart|sequenceDiagram|erDiagram|stateDiagram-v2|C4\w+)/.test(b.text)
  );
  if (!diagramEntry) {
    error(
      block.start,
      "Mermaid block missing allowed diagram type (flowchart LR, flowchart TD, sequenceDiagram, erDiagram, stateDiagram-v2)"
    );
  } else if (/^\s*C4/.test(diagramEntry.text)) {
    error(diagramEntry.lineNum, "Forbidden Mermaid C4 diagram type; use an allowed diagram type");
  } else if (
    !/^\s*(?:flowchart\s+(?:LR|TD)|sequenceDiagram|erDiagram|stateDiagram-v2)\b/.test(
      diagramEntry.text
    )
  ) {
    error(
      diagramEntry.lineNum,
      "Unsupported Mermaid diagram type; use flowchart LR, flowchart TD, sequenceDiagram, erDiagram, or stateDiagram-v2"
    );
  }

  const isFlowchart = diagramEntry && /^\s*flowchart\s+/.test(diagramEntry.text);
  const isSequence = diagramEntry && /^\s*sequenceDiagram\b/.test(diagramEntry.text);
  let usesClassDef = false;
  for (const { lineNum, text } of block.body) {
    if (/^\s*classDef\b/.test(text)) usesClassDef = true;
    if (isFlowchart) {
      if (/\b[A-Za-z0-9_]+\s*\[(?!")[^\]"]*[():/][^\]"]*\]/.test(text)) {
        error(lineNum, "Unquoted flowchart node label contains punctuation; wrap in double quotes");
      }
      if (/(?:-->|-\.->|==>)\|(?!")[^|"]*[():/][^|"]*\|/.test(text)) {
        error(lineNum, "Unquoted flowchart edge label contains punctuation; wrap in double quotes");
      }
    }
    for (const html of text.matchAll(/<(?!\/?br\s*\/?>)[/A-Za-z][^>\n]*>/g)) {
      error(lineNum, `Mermaid blocks allow only <br/> HTML; found '${html[0]}'`);
    }
  }

  let count = null;
  if (isFlowchart) count = flowchartNodeCount(block.body);
  else if (isSequence) count = sequenceMessageCount(block.body);
  else if (diagramEntry && /^\s*erDiagram\b/.test(diagramEntry.text)) count = erEntityCount(block.body);
  else if (diagramEntry && /^\s*stateDiagram-v2\b/.test(diagramEntry.text)) count = stateCount(block.body);
  if (count !== null && count > 12) {
    error(block.start, `Mermaid diagram has ${count} nodes/messages; split it to 12 or fewer`);
  }

  const trailing = lines.slice(block.end, block.end + 8).join("\n");
  if (usesClassDef && !/(legend|leyenda)/i.test(trailing)) {
    warn(block.end, "Styled Mermaid diagram has no Legend within 8 lines after fence");
  }
  if (!/(text equivalent|equivalente textual|equivalente en texto|resumen textual)/i.test(trailing)) {
    error(block.end, "Mermaid diagram has no 'Text equivalent:' paragraph within 8 lines after fence");
  }
}

// ---------------------------------------------------------------------------
// Traceability blocks
// ---------------------------------------------------------------------------
const parseBlocks = (sectionNum, definitionRegex) => {
  const section = sections.get(sectionNum);
  if (!section) return [];
  const results = [];
  const seen = new Map();
  for (let i = section.start + 1; i < section.end; i++) {
    const lineNum = i + 1;
    if (isInsideFence(lineNum)) continue;
    const match = lines[i].match(definitionRegex);
    if (!match) continue;
    const id = match[1];
    const headingMatch = lines[i].match(/^(#{2,6})\s+/);
    const level = headingMatch ? headingMatch[1].length : null;
    let end = section.end;
    for (let j = i + 1; j < section.end; j++) {
      const ln = j + 1;
      if (isInsideFence(ln)) continue;
      const nextHeading = lines[j].match(/^(#{1,6})\s+/);
      if (nextHeading && (level === null || nextHeading[1].length <= level)) {
        end = j;
        break;
      }
    }
    if (seen.has(id)) {
      error(lineNum, `Duplicate definition of '${id}' (first at L${seen.get(id)})`);
    } else {
      seen.set(id, lineNum);
    }
    results.push({ id, lineNum, heading: lines[i], text: lines.slice(i, end).join("\n") });
  }
  return results;
};

const cujBlocks = parseBlocks(3, /^(?:#{2,6}\s+|\s*[-*]\s+\*\*)(CUJ-\d+)\b/);
const screenBlocks = parseBlocks(4, /^(?:#{2,6}\s+|\s*[-*]\s+\*\*)(SCR-\d+)\b/);
const reqBlocks = parseBlocks(
  5,
  /^(?:#{2,6}\s+|\s*[-*]\s+\*\*|\*\*)((?:FR|RF)-[A-Z][A-Z0-9]{1,4}-\d+)\b/
);

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hasId = (text, id) => new RegExp(`\\b${escapeRegExp(id)}\\b`).test(text);

if (cujBlocks.length === 0) {
  error(sectionStartLine(3), "Section 3 defines no CUJ-* critical user journeys");
}
if (screenBlocks.length === 0) {
  error(sectionStartLine(4), "Section 4 defines no SCR-* screens or surfaces");
}
if (reqBlocks.length === 0) {
  error(sectionStartLine(5), "Section 5 defines no FR-* or RF-* functional requirements");
}

for (const cuj of cujBlocks) {
  if (!screenBlocks.some((screen) => hasId(screen.text, cuj.id))) {
    error(cuj.lineNum, `'${cuj.id}' is not traced to any SCR-* screen block in Section 4`);
  }
  if (!reqBlocks.some((req) => hasId(req.text, cuj.id))) {
    error(cuj.lineNum, `'${cuj.id}' is not traced to any FR-*/RF-* requirement block in Section 5`);
  }
}

const uiStates = [
  ["Default / Populated", /default\s*\/\s*populated|predeterminado\s*\/\s*poblado/i],
  ["Empty", /\bempty\b|\bvac[ií]o\b/i],
  ["Loading", /\bloading\b|\bcargando\b/i],
  ["Error", /\berror\b/i],
  [
    "Disabled / Unauthorized",
    /disabled\s*\/\s*unauthorized|deshabilitado\s*\/\s*(?:no autorizado|sin autorizaci[oó]n)/i,
  ],
];

for (const screen of screenBlocks) {
  if (!cujBlocks.some((cuj) => hasId(screen.text, cuj.id))) {
    error(screen.lineNum, `Screen '${screen.id}' is not traced to any CUJ-* journey`);
  }
  for (const [label, pattern] of uiStates) {
    if (!pattern.test(screen.text)) {
      error(screen.lineNum, `Screen '${screen.id}' 5-State UI Matrix is missing '${label}'`);
    }
  }
}

for (const req of reqBlocks) {
  if (!cujBlocks.some((cuj) => hasId(req.text, cuj.id))) {
    error(req.lineNum, `Functional requirement '${req.id}' is not traced to any CUJ-* journey`);
  }
  const englishCriteria =
    /\bGiven\b/i.test(req.text) && /\bWhen\b/i.test(req.text) && /\bThen\b/i.test(req.text);
  const spanishCriteria =
    /\bDado\b/i.test(req.text) && /\bCuando\b/i.test(req.text) && /\bEntonces\b/i.test(req.text);
  if (!englishCriteria && !spanishCriteria) {
    error(
      req.lineNum,
      `Functional requirement '${req.id}' is missing Given/When/Then (or Dado/Cuando/Entonces) acceptance criteria`
    );
  }
}

// Section 4 requires a Mermaid flowchart wireflow.
const section4 = sections.get(4);
if (section4) {
  const hasFlowchart = mermaidBlocks.some(
    (block) =>
      block.start > section4.start + 1 &&
      block.start <= section4.end &&
      block.body.some(({ text }) => /^\s*flowchart\s+(?:LR|TD)\b/.test(text))
  );
  if (!hasFlowchart) {
    error(section4.start + 1, "Section 4 is missing a Mermaid flowchart wireflow");
  }
}

// Section 10 traceability matrix and sign-off table.
if (sections.has(10)) {
  const traceText = sectionText(10);
  const allIds = [
    ...cujBlocks.map((block) => block.id),
    ...screenBlocks.map((block) => block.id),
    ...reqBlocks.map((block) => block.id),
  ];
  for (const id of [...new Set(allIds)]) {
    if (!hasId(traceText, id)) {
      error(sectionStartLine(10), `Section 10 traceability matrix is missing '${id}'`);
    }
  }
  if (!/\b(?:sign[\s-]?off|aprobaci[oó]n)\b/i.test(traceText)) {
    error(sectionStartLine(10), "Section 10 is missing a Stakeholder Sign-Off table");
  }
  if (!/^\s*\|\s*:?-{3,}/m.test(traceText)) {
    error(sectionStartLine(10), "Section 10 is missing Markdown traceability/sign-off tables");
  }
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------
const displayPath = path.relative(process.cwd(), docPath) || docPath;
console.log(`check-spec: ${displayPath}`);
console.log(
  `  Sections: ${sections.size}/10 | CUJs: ${cujBlocks.length} | Screens: ${screenBlocks.length} | FRs: ${reqBlocks.length} | Mermaid: ${mermaidBlocks.length} | Errors: ${errors.length} | Warnings: ${warnings.length}`
);
for (const e of errors) console.log(`  [ERROR] ${e}`);
for (const w of warnings) console.log(`  [WARN]  ${w}`);
process.exit(errors.length > 0 ? 1 : 0);
