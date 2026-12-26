import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const readJson = async (relativePath) => JSON.parse(await readFile(path.join(root, relativePath), 'utf8'));

test('货舱目录纳入所有明确有 CargoGrids 的地面载具和对应模型', async () => {
  const [catalog, shipData] = await Promise.all([
    readJson('脚本/数据/货舱目录.json'),
    readJson('脚本/数据/舰船查询.json'),
  ]);
  const ground = catalog.ships.filter((item) => item.vehicleCategory === 'ground');
  assert.deepEqual(ground.map((item) => item.name).sort(), [
    'Argo CSV-SM', 'Drake Mule', 'Greycat UTV', 'Tumbril Cyclone',
  ]);
  assert.equal(catalog.ships.length, 106);

  const expectedScu = new Map([
    ['Tumbril Cyclone', 1], ['Argo CSV-SM', 4], ['Greycat UTV', 1], ['Drake Mule', 1],
  ]);
  for (const vehicle of ground) {
    assert.equal(vehicle.totalScu, expectedScu.get(vehicle.name), `${vehicle.name} 容量`);
    assert.equal(vehicle.racks.reduce((sum, rack) => sum + rack.capacityScu, 0), vehicle.totalScu);
    assert.equal(vehicle.needsVisualReview, true);
    assert.equal(vehicle.coordinateStatus, 'estimated');
    assert.ok(vehicle.calibration && vehicle.modelUrl, `${vehicle.name} 模型标定字段`);

    const model = shipData.ships.find((ship) => ship.name === vehicle.name);
    assert.equal(model?.model.key, vehicle.modelKey, `${vehicle.name} 关联模型`);
    const file = await readFile(path.join(root, decodeURIComponent(vehicle.modelUrl.slice(1))));
    assert.equal(file.readUInt32LE(0), 0x46546c67, `${vehicle.name} GLB 文件头`);
    assert.equal(file.readUInt32LE(4), 2, `${vehicle.name} GLB 版本`);
    assert.equal(file.readUInt32LE(8), file.byteLength, `${vehicle.name} GLB 长度`);
    const jsonLength = file.readUInt32LE(12);
    const gltf = JSON.parse(file.toString('utf8', 20, 20 + jsonLength));
    const primitive = gltf.meshes?.[0]?.primitives?.[0];
    const positions = gltf.accessors?.[primitive?.attributes?.POSITION];
    const indices = gltf.accessors?.[primitive?.indices];
    assert.equal(positions?.type, 'VEC3', `${vehicle.name} 顶点数据`);
    assert.equal(positions?.componentType, 5126, `${vehicle.name} 顶点类型`);
    assert.equal(indices?.type, 'SCALAR', `${vehicle.name} 索引数据`);
    assert.equal(indices?.componentType, 5125, `${vehicle.name} 索引类型`);
  }
});

test('货舱网格页面可以按飞船和地面载具分类筛选', async () => {
  const page = await readFile(path.join(root, '脚本/工具/货舱网格.js'), 'utf8');
  assert.match(page, /data-kind/);
  assert.match(page, /s\.vehicleCategory==='ground'\?'ground':'ship'/);
  assert.match(page, /地面载具':'飞船'/);
});
