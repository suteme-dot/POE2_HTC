// Collect every static t() source string under src/ into strings.en.json.
//
// Run from a checkout: `node tools/i18n/extract.mjs`
// The first argument of t() has to be a string literal, or a conditional of
// string literals. Dynamic t(variable) calls are not collected. Test files are
// skipped. tools/i18n/static.en.json (index.html copy, which cannot call t())
// is merged in.

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const srcDir = join(root, 'src');
const outPath = join(here, 'strings.en.json');
const staticPath = join(here, 'static.en.json');

/** @param {string} dir @param {string[]} acc */
function walk(dir, acc) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name === 'i18n') continue;
      walk(p, acc);
      continue;
    }
    if (!/\.(ts|tsx)$/.test(name)) continue;
    if (/\.test\.(ts|tsx)$/.test(name)) continue;
    if (name === 'translateGuard.ts') continue;
    acc.push(p);
  }
}

/** @param {import('typescript').Node | undefined} node @param {string[]} out */
function collect(node, out) {
  if (!node) return;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    if (node.text !== '') out.push(node.text);
    return;
  }
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isTypeAssertionExpression(node)) {
    collect(node.expression, out);
    return;
  }
  if (ts.isConditionalExpression(node)) {
    collect(node.whenTrue, out);
    collect(node.whenFalse, out);
  }
}

/** @param {import('typescript').Node} node */
function isTCall(node) {
  if (!ts.isCallExpression(node)) return false;
  const e = node.expression;
  return ts.isIdentifier(e) && (e.text === 't' || e.text === 'tx' || e.text === 'i18nT');
}

const files = [];
walk(srcDir, files);
/** @type {Set<string>} */
const strings = new Set();
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(relative(root, file), text, ts.ScriptTarget.Latest, true, kind);
  /** @param {import('typescript').Node} node */
  const visit = (node) => {
    if (isTCall(node)) {
      /** @type {string[]} */
      const found = [];
      collect(node.arguments[0], found);
      for (const s of found) strings.add(s);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

if (existsSync(staticPath)) {
  const extra = JSON.parse(readFileSync(staticPath, 'utf8'));
  if (!Array.isArray(extra)) throw new Error('static.en.json must be a JSON array of strings');
  for (const s of extra) {
    if (typeof s !== 'string' || s === '') throw new Error('static.en.json contains a non-string');
    strings.add(s);
  }
}

const list = [...strings].sort((a, b) => a.localeCompare(b));
writeFileSync(outPath, JSON.stringify({ strings: list }, null, 2) + '\n');
console.log(`extracted ${list.length} strings from ${files.length} files → ${relative(root, outPath)}`);
