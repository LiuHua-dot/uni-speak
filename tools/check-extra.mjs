import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const SRC = 'D:/软件/uni-speak/src/data/extra.ts';
let src = readFileSync(SRC, 'utf8');
src = src.replace(/^import type \{ Scenario \} from '\.\/scenarios';\r?\n/m, '');
src = src.replace('export const EXTRA_SCENARIOS: Scenario[] = [', 'export const EXTRA_SCENARIOS = [');
const out = process.env.TEMP + '/extra_check.mjs';
writeFileSync(out, src, 'utf8');

const { EXTRA_SCENARIOS } = await import(pathToFileURL(out).href);

const spec = {
  'cet4-campus-topic': ['四级·校园话题', 'campus', 'B1', 'cat'],
  'cet6-social-issue': ['六级·社会议题', 'social', 'B2', 'hero'],
  'internship-interview': ['实习面试', 'career', 'B2', 'mascot'],
  'phone-complaint': ['打电话投诉', 'life', 'B1', 'cat'],
};
const CJK = /[\u4e00-\u9fff]/g;
const cjkLen = (s) => (s.match(CJK) || []).length;
const words = (s) => s.trim().split(/\s+/).filter(Boolean);
const problems = [];
const warn = [];
const p = (m) => problems.push(m);

if (EXTRA_SCENARIOS.length !== 4) p(`scenario count = ${EXTRA_SCENARIOS.length}`);

const report = [];
for (const sc of EXTRA_SCENARIOS) {
  const want = spec[sc.id];
  if (!want) { p(`unexpected id ${sc.id}`); continue; }
  const [title, cat, level, cover] = want;
  if (sc.title !== title) p(`${sc.id}: title ${sc.title}`);
  if (sc.category !== cat) p(`${sc.id}: category ${sc.category}`);
  if (sc.level !== level) p(`${sc.id}: level ${sc.level}`);
  if (sc.cover !== cover) p(`${sc.id}: cover ${sc.cover}`);
  if (sc.minutes !== 4) p(`${sc.id}: minutes ${sc.minutes}`);
  if (typeof sc.titleEn !== 'string' || !sc.titleEn) p(`${sc.id}: titleEn missing`);
  const personaLen = sc.persona.replace(/[\s·]/g, '').length;
  if (personaLen < 6 || personaLen > 16) p(`${sc.id}: persona len ${personaLen} (${sc.persona})`);
  if (!Array.isArray(sc.goals) || sc.goals.length !== 3) p(`${sc.id}: goals ${sc.goals?.length}`);
  if (typeof sc.intro !== 'string' || cjkLen(sc.intro) < 8) p(`${sc.id}: intro too short`);
  if (sc.turns.length !== 6) p(`${sc.id}: turns ${sc.turns.length}`);

  let repeatAt = [];
  sc.turns.forEach((t, i) => {
    const tag = `${sc.id}#${i + 1}`;
    if (t.id !== `${sc.id}-${i + 1}`) p(`${tag}: id ${t.id}`);
    const wn = words(t.npcEn).length;
    if (wn < 11 || wn > 20) p(`${tag}: npcEn words ${wn}`);
    const wm = words(t.modelEn).length;
    if (wm < 11 || wm > 23) p(`${tag}: modelEn words ${wm}`);
    if (!t.npcZh || cjkLen(t.npcZh) < 3) p(`${tag}: npcZh weak`);
    if (t.task === 'repeat') {
      repeatAt.push(t.id);
      if (!t.targetEn) p(`${tag}: repeat without targetEn`);
      if (t.targetEn !== t.npcEn) p(`${tag}: targetEn != npcEn`);
      if (!Array.isArray(t.keywords) || t.keywords.length !== 0) p(`${tag}: repeat keywords must be []`);
    } else if (t.task !== 'reply') {
      p(`${tag}: bad task ${t.task}`);
    } else if (t.targetEn !== undefined) {
      warn.push(`${tag}: reply carries targetEn`);
    }
    if (!Array.isArray(t.hints) || t.hints.length < 2 || t.hints.length > 3) p(`${tag}: hints ${t.hints?.length}`);
    for (const h of t.hints ?? []) {
      const n = words(h).length;
      if (n < 3 || n > 7) p(`${tag}: hint "${h}" words ${n}`);
    }
    if (t.task === 'reply') {
      const k = t.keywords ?? [];
      if (k.length < 3 || k.length > 5) p(`${tag}: keywords ${k.length}`);
      for (const kw of k) if (kw !== kw.toLowerCase()) p(`${tag}: keyword not lowercase "${kw}"`);
    }
    const tl = cjkLen(t.tipZh);
    if (tl < 12 || tl > 30) p(`${tag}: tipZh cjk ${tl} (${t.tipZh})`);
    if (/多练习|注意发音/.test(t.tipZh)) p(`${tag}: generic tip`);
  });
  if (repeatAt.length !== 1) p(`${sc.id}: repeat turns ${repeatAt.length} (${repeatAt.join(',')})`);
  report.push({ id: sc.id, turns: sc.turns.length, repeat: repeatAt, npcWords: sc.turns.map((t) => words(t.npcEn).length), modelWords: sc.turns.map((t) => words(t.modelEn).length) });
}

console.log(JSON.stringify({ report, problems, warn }, null, 2));
if (problems.length) { console.log('\nFAILED: ' + problems.length); process.exit(1); }
console.log('\nALL CHECKS PASSED');
