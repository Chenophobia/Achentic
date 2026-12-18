#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

git ls-files --cached --others --exclude-standard -- \
  '*.ts' '*.tsx' '*.mts' '*.cts' '*.js' '*.jsx' '*.mjs' '*.cjs' ':(exclude).claude' |
  node --input-type=module -e '
import { existsSync, readFileSync } from "node:fs";
import ts from "typescript";

function commentsIn(file) {
  const text = readFileSync(file, "utf8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const tokens = [];
  const collect = (node) => {
    const children = node.getChildren(source).filter((child) => !ts.isJSDoc(child));
    if (children.length === 0) tokens.push(node);
    else children.forEach(collect);
  };
  collect(source);
  const jsxText = tokens.filter((token) => token.kind === ts.SyntaxKind.JsxText);
  const insideJsxText = (pos) => jsxText.some((token) => token.pos <= pos && pos < token.end);
  const starts = new Set();
  for (const token of tokens) {
    if (token.kind === ts.SyntaxKind.JsxText) continue;
    const leading = ts.getLeadingCommentRanges(text, token.getFullStart()) ?? [];
    const trailing = ts.getTrailingCommentRanges(text, token.getEnd()) ?? [];
    for (const range of [...leading, ...trailing]) {
      if (!insideJsxText(range.pos)) starts.add(range.pos);
    }
  }
  return [...starts].map((pos) => {
    const line = source.getLineAndCharacterOfPosition(pos).line + 1;
    return `${file}:${line}: ${text.slice(pos).split("\n", 1)[0]}`;
  });
}

const files = readFileSync(0, "utf8").split("\n").filter((file) => file && existsSync(file));
const found = files.flatMap(commentsIn);
if (found.length > 0) {
  console.error("gate: comments found. There are no exceptions: no links, no lint or compiler");
  console.error("suppressions, no doc comments. Rename or restructure so the code explains itself,");
  console.error("and fix what a suppression was hiding.");
  console.error(found.join("\n"));
  process.exit(1);
}
'
