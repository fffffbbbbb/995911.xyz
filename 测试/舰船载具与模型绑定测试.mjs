import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const readJson = async (relativePath) => JSON.parse(await readFile(new URL(relativePath, import.meta.url), 'utf8'));
const readText = (relativePath) => readFile(new URL(relativePath, import.meta.url), 'utf8');

test('舰船目录包含地面载具与22条有来源的补充记录', async () => {
  const [catalog, supplemental, html, page] = await Promise.all([
    readJson('../脚本/数据/舰船查询.json'),
    readJson('../维护工具/舰船查询/外部舰船数据补充.json'),
    readText('../舰船查询/index.html'),
    readText('../脚本/工具/舰船查询页面.js'),
  ]);
  const ground = catalog.ships.filter((entry) => entry.vehicleCategory === 'ground');
  const external = catalog.ships.filter((entry) => entry.dataSource?.kind === 'supplemental');
  assert.match(html, /id="filter-category"/);
  assert.match(page, /vehicleCategory === 'ground' \? '地面载具' : '星际舰船'/);
  assert.equal(catalog.stats.matchedGroundVehicleSourceRecords, 43);
  assert.equal(catalog.stats.unmatchedGroundVehicleSourceRecords, 7);
  assert.equal(ground.length, 49);
  assert.equal(external.length, 22);
  assert.ok(external.every((entry) => entry.model?.key && entry.dataSource.url && entry.dataSource.official.length));
  assert.equal(supplemental.vehicles.length, 22);
  const byClass = new Map(ground.map((entry) => [entry.className, entry]));
  assert.equal(byClass.get('XIAN_Nox')?.nameZh, '诺克斯');
  assert.equal(byClass.get('RSI_Lynx')?.nameZh, '猞猁');
  assert.equal(byClass.get('ARGO_ATLS_GEO')?.manufacturerZh, '阿尔戈宇航');
  assert.equal(byClass.get('ARGO_ATLS_GEO')?.careerZh, '地面载具');
  assert.equal(byClass.get('ARGO_ATLS_GEO_IKTI_NTLS')?.nameZh, 'ATLS IKTI·阿库玛');
});

test('现有官方 CTM 清单均可复现模型关联，600i 绑定正确', async () => {
  const [catalog, manifest, builder, processor] = await Promise.all([
    readJson('../脚本/数据/舰船查询.json'),
    readJson('../维护工具/舰船查询/官方舰船CTM清单.json'),
    readText('../维护工具/舰船查询/准备舰船数据.mjs'),
    readText('../维护工具/舰船查询/处理官方舰船CTM.mjs'),
  ]);
  const modelKeys = new Set(catalog.ships.map((entry) => entry.model?.key).filter(Boolean));
  const modelKey = (model) => crypto.createHash('sha256').update(model.url).digest('hex').slice(0, 24);
  const explorerKey = modelKey(manifest.models.find((model) => model.shipNames.includes('600i Explorer')));
  const touringKey = modelKey(manifest.models.find((model) => model.shipNames.includes('600i Touring')));
  const byName = new Map(catalog.ships.filter((entry) => /600i/.test(entry.name)).map((entry) => [entry.name, entry.model?.key]));
  assert.deepEqual([...modelKeys].sort(), manifest.models.map(modelKey).sort());
  assert.equal(catalog.stats.uniqueModels, manifest.models.length);
  assert.equal(byName.get('Origin 600i'), explorerKey);
  assert.equal(byName.get('Origin 600i 2951 BIS'), explorerKey);
  assert.equal(byName.get('Origin 600i Executive Edition'), explorerKey);
  assert.equal(byName.get('Origin 600i Touring'), touringKey);
  assert.match(builder, /createOfficialCtmMatcher\(manifest\)/);
  assert.match(processor, /createOfficialCtmMatcher\(manifest\)/);
  assert.match(builder, /officialModel \|\| oldModel \|\| cargoCtmModel/);
});

test('地面载具模型沿用直立坐标系，不套用舰船的轴向旋转', async () => {
  const page = await readText('../脚本/工具/舰船查询页面.js');
  assert.match(page, /const isGroundVehicle = ship\.vehicleCategory === 'ground'/);
  assert.match(page, /if \(!isGroundVehicle && longAxis === 'x'\)/);
  assert.match(page, /else if \(!isGroundVehicle && longAxis === 'z'\)/);
  assert.match(page, /root\.rotation\.x = isGroundVehicle \? 0 : -Math\.PI \/ 2/);
});
