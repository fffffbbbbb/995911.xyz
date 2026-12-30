// Bounded, resumable reader for scene containers referenced by star-map roots.
// One dotnet process handles one container so a pathological city/hub container can be
// timed out and marked deferred without losing the rest of the audit.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(HERE, '..', '..');
const AUDIT = path.join(WORKSPACE, '星图引擎', '审计');
const ROOT = 'D:/StarCitizen_P4K_Extract_2026-12-27/extracted';
const DOTNET = 'D:/cargo-grid-research/dotnet/dotnet.exe';
const DLL = path.join(WORKSPACE, '星图引擎', '工具', 'StarmapAudit', 'bin', 'Release', 'net10.0', 'StarmapAudit.dll');
const SUMMARY_DIR = path.join(AUDIT, '容器摘要');
const INDEX_PATH = path.join(AUDIT, '容器摘要索引.json');

const argv = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = argv.indexOf('--' + name);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : fallback;
};
const stage = opt('stage', 'priority');
const timeoutMs = Number(opt('timeout', '25000'));
const concurrency = Number(opt('concurrency', '4'));
const force = argv.includes('--force');
const limit = Number(opt('limit', '0'));
const retryTimeout = argv.includes('--retry-timeout');

if (!fs.existsSync(DLL)) throw new Error('StarmapAudit.dll missing; build the Release configuration first: ' + DLL);
if (!fs.existsSync(path.join(AUDIT, '容器清单.json'))) throw new Error('Run StarmapAudit scan first');
fs.mkdirSync(SUMMARY_DIR, { recursive: true });

const scan = JSON.parse(fs.readFileSync(path.join(AUDIT, '容器清单.json'), 'utf8'));
const targetSet = new Set();
for (const r of scan.Roots || []) {
  const own = r.Name;
  if (own && own.startsWith('Data/')) targetSet.add(own.replaceAll('\\', '/'));
  for (const c of r.Children || []) {
    if (c.Name && c.Name.startsWith('Data/')) targetSet.add(c.Name.replaceAll('\\', '/'));
  }
}
const DEFERRED_RE = /^Data\/objectcontainers\/(pu\/system\/|pu\/loc\/flagship\/|ea\/|test|pu\/design\/markup\/)/i;
const isDeferred = (name) => DEFERRED_RE.test(name);
let targets = [...targetSet].filter((name) => {
  if (stage === 'all') return true;
  if (stage === 'deferred') return isDeferred(name);
  return !isDeferred(name);
});
targets.sort((a, b) => {
  const sa = fs.existsSync(path.join(ROOT, a)) ? fs.statSync(path.join(ROOT, a)).size : 0;
  const sb = fs.existsSync(path.join(ROOT, b)) ? fs.statSync(path.join(ROOT, b)).size : 0;
  return sa - sb || a.localeCompare(b);
});
if (limit > 0) targets = targets.slice(0, limit);

let index = { generatedAt: new Date().toISOString(), extractedRoot: ROOT, timeoutMs, concurrency, items: {} };
if (fs.existsSync(INDEX_PATH)) {
  try {
    const old = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8'));
    if (old.items && typeof old.items === 'object') index = { ...old, items: old.items };
  } catch (e) {
    console.error('warning: previous index unreadable; starting a new one');
  }
}
// 只重试此前超时/出错的条目；已成功、已确认缺失的条目不动。需配合 --stage all 使用。
if (retryTimeout) {
  targets = targets.filter((name) => {
    const e = index.items[name.toLowerCase()];
    return !e || e.status === 'timeout' || e.status === 'error';
  });
}
const saveIndex = () => {
  index.generatedAt = new Date().toISOString();
  index.timeoutMs = timeoutMs;
  index.concurrency = concurrency;
  const tmp = INDEX_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(index));
  fs.renameSync(tmp, INDEX_PATH);
};
const slugOf = (name) => crypto.createHash('sha1').update(name.toLowerCase()).digest('hex').slice(0, 16);

let next = 0;
let finished = 0;
const counts = { complete: 0, cached: 0, timeout: 0, missing: 0, error: 0 };
const startedAt = Date.now();

function runContainer(name) {
  const slug = slugOf(name);
  const outFile = path.join(SUMMARY_DIR, slug + '.json');
  const relativeOut = path.join('容器摘要', slug + '.json').replaceAll('\\', '/');
  const cached = () => {
    if (force) return null;
    try {
      const s = JSON.parse(fs.readFileSync(outFile, 'utf8'));
      return s && s.Container === name ? s : null;
    } catch { return null; }
  };
  const hit = cached();
  if (hit) {
    counts.cached++;
    return Promise.resolve({ status: 'complete', container: name, slug, file: relativeOut, cached: true,
      exists: hit.Exists, placementCount: hit.PlacementCount, distinctModels: hit.DistinctModels,
      warningCount: hit.WarningCount, error: hit.Error || null });
  }
  return new Promise((resolve) => {
    const started = Date.now();
    let timedOut = false, settled = false;
    let child;
    const timer = setTimeout(() => { timedOut = true; try { child.kill(); } catch {} }, timeoutMs);
    const settle = (status, code, signal, errMsg) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      let parsed = null;
      if (status === 'complete') {
        try {
          parsed = JSON.parse(fs.readFileSync(outFile, 'utf8'));
          if (parsed.Container !== name) throw new Error('container mismatch');
        } catch (e) { status = 'error'; errMsg = String(e.message || e); }
      }
      if (status !== 'complete' && fs.existsSync(outFile)) { try { fs.unlinkSync(outFile); } catch {} }
      resolve({ status, container: name, slug, file: status === 'complete' ? relativeOut : null,
        durationMs: Date.now() - started, exitCode: code ?? null, signal: signal ?? null,
        exists: parsed?.Exists ?? null, placementCount: parsed?.PlacementCount ?? null,
        distinctModels: parsed?.DistinctModels ?? null, warningCount: parsed?.WarningCount ?? null,
        error: errMsg || parsed?.Error || null });
    };
    try {
      child = spawn(DOTNET, [DLL, 'one', ROOT, name, outFile], { stdio: 'ignore', windowsHide: true });
    } catch (e) { settle('error', null, null, String(e.message || e)); return; }
    child.once('error', (e) => settle('error', null, null, String(e.message || e)));
    child.once('exit', (code, signal) => {
      if (timedOut) settle('timeout', code, signal, 'timeout after ' + timeoutMs + ' ms');
      else if (code === 0) settle('complete', code, signal, null);
      else if (code === 3) settle('missing', code, signal, 'container not found');
      else settle('error', code, signal, 'exit code ' + code);
    });
  });
}

async function worker() {
  while (true) {
    const i = next++;
    if (i >= targets.length) return;
    const name = targets[i];
    const result = await runContainer(name);
    finished++;
    index.items[name.toLowerCase()] = result;
    if (result.status === 'complete') counts.complete++;
    else if (result.status === 'timeout') counts.timeout++;
    else if (result.status === 'missing') counts.missing++;
    else counts.error++;
    saveIndex();
    if (finished % 25 === 0 || finished === targets.length) {
      const sec = ((Date.now() - startedAt) / 1000).toFixed(0);
      console.log(JSON.stringify({ progress: `${finished}/${targets.length}`, sec, ...counts }));
    }
  }
}

console.log(JSON.stringify({ stage, targets: targets.length, timeoutMs, concurrency, totalIndexed: Object.keys(index.items).length }));
await Promise.all(Array.from({ length: Math.max(1, concurrency) }, () => worker()));
saveIndex();
const summary = { stage, targets: targets.length, ...counts, elapsedSec: Math.round((Date.now() - startedAt) / 1000), index: INDEX_PATH };
console.log(JSON.stringify(summary));
