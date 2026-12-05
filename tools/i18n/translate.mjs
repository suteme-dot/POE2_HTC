// Translate tools/i18n/strings.en.json into tools/i18n/cache/ja.json.
//
// Standalone: paths are relative to this file, so a directory that contains
// only translate.mjs, strings.en.json, glossary.ja.json and cache/ is enough.
// No project dependencies. The API key is read from ANTHROPIC_API_KEY.
//
//   ANTHROPIC_API_KEY=... node translate.mjs
//   ANTHROPIC_API_KEY=... node tools/i18n/translate.mjs
//
// Already-cached strings are not sent again. A batch whose reply is not the
// JSON object of those source strings is sent again. After a well-formed
// reply, `{...}` and `#` counts are compared and mismatches are written to
// mismatches.json. Mismatched translations stay in the cache so a rerun does
// not loop on them; delete the cache entry to send that string again.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const stringsPath = join(here, 'strings.en.json');
const glossaryPath = join(here, 'glossary.ja.json');
const cachePath = join(here, 'cache', 'ja.json');
const mismatchesPath = join(here, 'mismatches.json');

const MODEL = 'claude-sonnet-5-5';
const API = 'https://api.anthropic.com/v1/messages';
const BATCH = 80;
const RETRIES = 3;

/** @param {string} s */
function countPlaceholders(s) {
  return (s.match(/\{[^{}]+\}/g) ?? []).length;
}

/** @param {string} s @param {string} ch */
function countChar(s, ch) {
  let n = 0;
  for (const c of s) if (c === ch) n++;
  return n;
}

/**
 * @param {string} en
 * @param {string} ja
 * @returns {string | null}
 */
function mismatchReason(en, ja) {
  const problems = [];
  const phEn = countPlaceholders(en);
  const phJa = countPlaceholders(ja);
  if (phEn !== phJa) problems.push(`{...} count ${phEn} → ${phJa}`);
  const hashEn = countChar(en, '#');
  const hashJa = countChar(ja, '#');
  if (hashEn !== hashJa) problems.push(`# count ${hashEn} → ${hashJa}`);
  return problems.length > 0 ? problems.join('; ') : null;
}

/** @param {string} text */
function parseJsonObject(text) {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('no JSON object in the reply');
  const value = JSON.parse(body.slice(start, end + 1));
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('reply JSON is not an object');
  return value;
}

/**
 * Glossary entries whose English appears in this batch, plus every fixed term.
 * Short keys match on a letter boundary so "base" does not need to be a substring
 * accident, and long keys match as a phrase.
 * @param {Record<string, unknown>} glossary
 * @param {string[]} batch
 */
function glossaryFor(glossary, batch) {
  const hay = batch.join('\n');
  /** @param {string} term */
  const mentioned = (term) => {
    if (term.length === 0) return false;
    if (term.length < 4) {
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu');
      return re.test(hay);
    }
    return hay.toLowerCase().includes(term.toLowerCase());
  };
  /** @type {Record<string, string>} */
  const terms = {};
  const fixed = glossary.fixed;
  if (fixed && typeof fixed === 'object') {
    for (const [en, ja] of Object.entries(fixed)) {
      if (typeof ja === 'string') terms[en] = ja;
    }
  }
  for (const group of ['currencies', 'itemClasses', 'bases', 'modTexts', 'tiers']) {
    const table = glossary[group];
    if (!table || typeof table !== 'object') continue;
    for (const [en, ja] of Object.entries(table)) {
      if (typeof ja !== 'string') continue;
      if (mentioned(en)) terms[en] = ja;
    }
  }
  /** @type {Record<string, string[]>} */
  const ambiguous = {};
  const amb = glossary.ambiguousTiers;
  if (amb && typeof amb === 'object') {
    for (const [en, jas] of Object.entries(amb)) {
      if (mentioned(en) && Array.isArray(jas)) ambiguous[en] = jas.filter((x) => typeof x === 'string');
    }
  }
  return { terms, ambiguous };
}

/** @param {string[]} batch @param {Record<string, unknown>} glossary */
function systemPrompt(batch, glossary) {
  const { terms, ambiguous } = glossaryFor(glossary, batch);
  return [
    'Path of Exile 2 のクラフト計算ツールのUI文言を、自然で簡潔な日本語に訳す。',
    'ボタンは短く（体言止め、または「〜する」）。説明文は「です・ます」調。',
    '{n} のようなプレースホルダ、#、%、HTML タグ、Markdown 記法、コードの部分は一切変えない。プレースホルダの名前と個数を原文と揃える。',
    '下の用語集にある語は必ずその訳語を使う。用語集にないゲーム用語（Mod名・ベース名・通貨名など）は英語のまま残す。訳を作らない。',
    'ambiguous に挙がった語は、訳が一つに定まらないので英語のまま残す。',
    '返答は JSON オブジェクトだけにする。キーは入力の英語原文と一文字も違えない。値は日本語訳。説明やコードフェンスは付けない。',
    '',
    '用語集:',
    JSON.stringify(terms, null, 2),
    '',
    'ambiguous（英語のまま）:',
    JSON.stringify(ambiguous, null, 2),
  ].join('\n');
}

/**
 * @param {string} key
 * @param {string} system
 * @param {string[]} batch
 */
async function requestBatch(key, system, batch) {
  // A stalled connection used to hang the whole run. 120s is long enough for a
  // batch of 80, and aborting throws so the retry loop sends that batch again.
  const res = await fetch(API, {
    method: 'POST',
    signal: AbortSignal.timeout(120_000),
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 16000,
      system,
      messages: [{
        role: 'user',
        content: JSON.stringify(Object.fromEntries(batch.map((s) => [s, ''])), null, 2),
      }],
    }),
  });
  const raw = await res.text();
  if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}: ${raw.slice(0, 500)}`);
  const body = JSON.parse(raw);
  const text = (body.content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  if (!text) throw new Error('reply had no text');
  return text;
}

/**
 * @param {string} key
 * @param {Record<string, unknown>} glossary
 * @param {string[]} batch
 * @returns {Promise<Record<string, string>>}
 */
async function translateBatch(key, glossary, batch) {
  const system = systemPrompt(batch, glossary);
  let last = '';
  for (let attempt = 1; attempt <= RETRIES; attempt++) {
    try {
      const text = await requestBatch(key, system, batch);
      last = text;
      const obj = parseJsonObject(text);
      /** @type {Record<string, string>} */
      const out = {};
      for (const en of batch) {
        const ja = obj[en];
        if (typeof ja !== 'string' || ja === '') throw new Error(`missing translation for ${JSON.stringify(en)}`);
        out[en] = ja;
      }
      return out;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`batch failed (attempt ${attempt}/${RETRIES}): ${message}`);
      if (attempt === RETRIES) throw new Error(`batch still malformed after ${RETRIES} attempts: ${message}\n${last.slice(0, 400)}`, { cause: err });
    }
  }
  throw new Error('unreachable');
}

async function main() {
  const dry = process.argv.includes('--dry-run');
  const stringsDoc = JSON.parse(readFileSync(stringsPath, 'utf8'));
  const glossary = JSON.parse(readFileSync(glossaryPath, 'utf8'));
  /** @type {Record<string, string>} */
  const cache = JSON.parse(readFileSync(cachePath, 'utf8'));
  const strings = stringsDoc.strings;
  if (!Array.isArray(strings)) throw new Error('strings.en.json has no strings array');

  const pending = strings.filter((s) => typeof s === 'string' && !Object.prototype.hasOwnProperty.call(cache, s));
  console.log(`${strings.length} strings, ${strings.length - pending.length} cached, ${pending.length} to send`);
  if (dry) return;

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    console.error('ANTHROPIC_API_KEY is not set');
    process.exit(1);
  }

  mkdirSync(dirname(cachePath), { recursive: true });
  for (let i = 0; i < pending.length; i += BATCH) {
    const batch = pending.slice(i, i + BATCH);
    console.log(`sending ${batch.length} (${i + 1}–${i + batch.length} of ${pending.length})`);
    const translated = await translateBatch(key, glossary, batch);
    Object.assign(cache, translated);
    writeFileSync(cachePath, JSON.stringify(cache, null, 2) + '\n');
  }

  /** @type {{ source: string, translation: string, problem: string }[]} */
  const mismatches = [];
  for (const en of strings) {
    if (typeof en !== 'string') continue;
    const ja = cache[en];
    if (typeof ja !== 'string') continue;
    const problem = mismatchReason(en, ja);
    if (problem) mismatches.push({ source: en, translation: ja, problem });
  }
  writeFileSync(mismatchesPath, JSON.stringify(mismatches, null, 2) + '\n');
  console.log(`cache ${Object.keys(cache).length} entries, ${mismatches.length} mismatches → ${mismatchesPath}`);
  if (mismatches.length > 0) process.exitCode = 2;
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
