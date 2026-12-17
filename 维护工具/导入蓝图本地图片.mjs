import { copyFile, lstat, mkdir, open, readFile, rename, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceRoot = process.argv[2] && path.resolve(process.argv[2]);
if (!sourceRoot) throw new Error('请传入 blueprint-avif-check 图片处理目录的绝对路径。');

const manifest = JSON.parse(await readFile(path.join(sourceRoot, 'manifest.json'), 'utf8'));
const report = JSON.parse(await readFile(path.join(sourceRoot, 'report.json'), 'utf8'));
if (!Array.isArray(manifest.images) || !Array.isArray(report.results)
    || manifest.images.length !== report.images || report.results.length !== report.images
    || report.failed !== 0 || manifest.images.length !== 1270) {
  throw new Error('图片清单或转换报告不完整，已停止导入。');
}

const reported = new Map();
for (const row of report.results) {
  if (!/^[a-f0-9]{24}\.avif$/i.test(row.file) || !Number.isSafeInteger(row.avifBytes) || row.avifBytes < 16
      || !Number.isSafeInteger(row.sourceBytes) || row.sourceBytes < row.avifBytes || reported.has(row.file)) {
    throw new Error('转换报告中有无效或重复的图片记录。');
  }
  reported.set(row.file.toLowerCase(), row);
}

const itemImages = Object.create(null);
const assets = [];
for (const entry of manifest.images) {
  const file = String(entry.file || '').toLowerCase();
  if (!reported.has(file)) throw new Error('清单图片缺少对应转换记录：' + file);
  const sourceUrl = new URL(entry.url);
  if (sourceUrl.protocol !== 'https:'
      || !['media.starcitizen.tools', 'cstone.space', 'cdn.star-citizen.wiki'].includes(sourceUrl.hostname)) {
    throw new Error('清单包含未认可的图片来源：' + sourceUrl.hostname);
  }
  if (!Array.isArray(entry.items) || !entry.items.length) throw new Error('清单图片没有关联物品 ID：' + file);
  for (const rawId of entry.items) {
    const id = String(rawId).toLowerCase();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) {
      throw new Error('清单包含无效的物品 ID。');
    }
    if (itemImages[id] && itemImages[id] !== file) throw new Error('同一物品关联了多张不同图片：' + id);
    itemImages[id] = file;
  }
  assets.push({ file, source: path.join(sourceRoot, 'avif', file), expectedBytes: reported.get(file).avifBytes });
}

const imageRoot = path.resolve(projectRoot, '图片', '蓝图成品');
if (!imageRoot.startsWith(projectRoot + path.sep)) throw new Error('图片输出目录超出项目目录。');
await mkdir(imageRoot, { recursive: true });
const imageRootStat = await lstat(imageRoot);
if (!imageRootStat.isDirectory() || imageRootStat.isSymbolicLink()) throw new Error('图片输出目录不能是目录链接。');

let copied = 0;
let unchanged = 0;
for (const asset of assets) {
  const sourceStat = await lstat(asset.source);
  if (!sourceStat.isFile() || sourceStat.isSymbolicLink() || sourceStat.size !== asset.expectedBytes) {
    throw new Error('源 AVIF 缺失或大小不符：' + asset.file);
  }
  const sourceHandle = await open(asset.source, 'r');
  const header = Buffer.alloc(12);
  try { await sourceHandle.read(header, 0, header.length, 0); }
  finally { await sourceHandle.close(); }
  if (header.toString('ascii', 4, 8) !== 'ftyp'
      || !['avif', 'avis'].includes(header.toString('ascii', 8, 12))) {
    throw new Error('源文件不是有效的 AVIF：' + asset.file);
  }

  const target = path.join(imageRoot, asset.file);
  try {
    const targetStat = await lstat(target);
    if (!targetStat.isFile() || targetStat.isSymbolicLink() || targetStat.size !== asset.expectedBytes) {
      throw new Error('项目中已有同名但内容不符的图片：' + asset.file);
    }
    const [sourceData, targetData] = await Promise.all([readFile(asset.source), readFile(target)]);
    if (!createHash('sha256').update(sourceData).digest().equals(createHash('sha256').update(targetData).digest())) {
      throw new Error('项目中已有同名但内容不符的图片：' + asset.file);
    }
    unchanged++;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await copyFile(asset.source, target);
    copied++;
  }
}

const index = {
  schemaVersion: 1,
  updatedAt: new Date().toISOString(),
  assets: assets.length,
  itemCount: Object.keys(itemImages).length,
  items: Object.fromEntries(Object.entries(itemImages).sort(([a], [b]) => a.localeCompare(b))),
};
const indexPath = path.join(imageRoot, '索引.json');
const temporaryIndex = indexPath + '.tmp';
await writeFile(temporaryIndex, JSON.stringify(index));
await rename(temporaryIndex, indexPath);
console.log(JSON.stringify({ assets: assets.length, itemCount: index.itemCount, copied, unchanged, bytes: assets.reduce((sum, asset) => sum + asset.expectedBytes, 0) }));
