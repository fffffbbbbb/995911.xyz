import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = resolve(root, '脚本/数据/游戏术语表.json');
const outputPath = resolve(root, '脚本/数据/任务翻译词库.json');
const source = await readFile(sourcePath);
const glossary = JSON.parse(source.toString('utf8'));
const terms = glossary.terms
  .filter((term) => typeof term.english === 'string' && term.english.trim()
    && typeof term.chinese === 'string' && term.chinese.trim())
  .map((term) => [term.english.trim(), term.chinese.trim(),
    Array.isArray(term.aliases) ? term.aliases.filter((alias) => typeof alias === 'string' && alias.trim()) : [],
    ...(term.category === '蓝图制造' ? ['blueprint'] : [])]);

const compactIndex = {
  schemaVersion: 1,
  sourceSha256: createHash('sha256').update(source).digest('hex'),
  terms,
};

await writeFile(outputPath, JSON.stringify(compactIndex), 'utf8');
console.log(`已生成 ${outputPath}（${terms.length} 条词目）`);
