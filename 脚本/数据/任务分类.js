// 分类名称对应快照中的 MissionType.Name。筛选仍使用原始分类标识。
export const MISSION_CATEGORY_LABELS = new Map([
  ['mercenary', '雇佣兵行动'], ['bounty hunter', '赏金猎人'],
  ['assassination', '暗杀行动'], ['combat', '战斗行动'], ['dark ops', '暗影行动'],
  ['security', '安保'], ['patrol', '巡逻'], ['pvp missions', '玩家对战任务'],
  ['delivery', '配送'], ['courier', '快递'], ['collection', '收集'],
  ['hauling', '货运'], ['hauling - local', '本地货运'], ['hauling - planetary', '行星货运'],
  ['hauling - stellar', '星系内货运'], ['hauling - interstellar', '跨星系货运'],
  ['mining', '采矿'], ['ship mining', '舰船采矿'],
  ['ground vehicle mining', '地面载具采矿'], ['hand mining', '手持采矿'],
  ['salvage', '打捞'], ['recovery', '回收'], ['investigation', '调查'], ['search', '搜寻'],
  ['maintenance', '维修'], ['refueling', '燃料补给'], ['transport', '运输'],
  ['racing', '竞速'], ['research', '研究'], ['priority', '优先任务'],
  ['service beacon', '求救信标'], ['service beacons', '服务信标'], ['ecn alert', 'ECN 警报'],
  ['wikelo - other items', '维洛克 · 其他物品'], ['wikelo - vehicles', '维洛克 · 载具'],
  ['battaglia', '巴塔利亚'], ['rsi discovery event', 'RSI 探索活动'],
  ['appointment', '预约任务'], ['job', '工作'], ['other', '其他'],
  ['contractgeneratorhandler_career', '职业任务'], ['contractgeneratorhandler_list', '任务列表'],
  ['local', '本地任务'],
]);

export const UNCLASSIFIED_CATEGORY = '__unclassified__';

export function categoryKey(value) {
  return typeof value === 'string' ? value.trim().toLocaleLowerCase('en-US') : '';
}

export function missionCategoryValue(mission) {
  for (const value of [mission?.reward_scope, mission?.category, mission?.category_name, mission?.mission_type, mission?.type]) {
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const name = value.display_name || value.name || value.title || value.label || value.value;
      if (typeof name === 'string' && name.trim()) return name.trim();
    }
  }
  return '';
}

export function summarizeMissionCategories(missions) {
  const counts = new Map();
  const giverCounts = { wikelo: 0, battaglia: 0 };
  for (const mission of missions) {
    const key = categoryKey(missionCategoryValue(mission));
    counts.set(key, (counts.get(key) || 0) + 1);
    const giver = [mission.mission_giver, mission.faction?.name, mission.faction?.code]
      .map(categoryKey).join(' ');
    for (const name of Object.keys(giverCounts)) if (giver.includes(name)) giverCounts[name]++;
  }
  return {
    categoryCounts: [...counts].map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en-US')),
    giverCounts,
  };
}

export function missionCategoryOptions(counts) {
  if (!Array.isArray(counts)) {
    return [...MISSION_CATEGORY_LABELS].map(([name, label]) => ({ name, label }));
  }
  const available = new Map();
  for (const entry of counts) {
    const name = categoryKey(entry?.name);
    const count = Number(entry?.count);
    if (Number.isInteger(count) && count > 0) available.set(name, (available.get(name) || 0) + count);
  }
  const options = [];
  for (const [name, label] of MISSION_CATEGORY_LABELS) {
    if (available.has(name)) {
      options.push({ name, label, count: available.get(name) });
      available.delete(name);
    }
  }
  const unknownCount = [...available.values()].reduce((sum, count) => sum + count, 0);
  if (unknownCount) options.push({ name: UNCLASSIFIED_CATEGORY, label: '未分类', count: unknownCount });
  return options;
}

export function matchesMissionCategory(mission, selection) {
  const actual = categoryKey(missionCategoryValue(mission));
  const expected = categoryKey(selection);
  if (expected === UNCLASSIFIED_CATEGORY) return !MISSION_CATEGORY_LABELS.has(actual);
  return actual === expected;
}
