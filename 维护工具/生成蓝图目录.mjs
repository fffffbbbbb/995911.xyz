import { writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { buildBlueprintCatalog, makeBlueprintPage } from '../云端任务/任务快照/蓝图目录.mjs';
import { updateBlueprintTranslations } from './生成蓝图预译.mjs';

const destination = fileURLToPath(new URL('../脚本/数据/蓝图目录.json', import.meta.url));
const catalog = await buildBlueprintCatalog();
await writeFile(destination + '.tmp', JSON.stringify(catalog), 'utf8');
await rename(destination + '.tmp', destination);
const home = fileURLToPath(new URL('../脚本/数据/蓝图首页.json', import.meta.url));
await writeFile(home + '.tmp', JSON.stringify(makeBlueprintPage(catalog, 1)), 'utf8');
await rename(home + '.tmp', home);
console.log('蓝图目录已生成，共 ' + catalog.total + ' 条。');
await updateBlueprintTranslations();
