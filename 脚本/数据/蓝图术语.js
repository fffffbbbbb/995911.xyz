// 蓝图界面使用的分类与制造部位译名。
export const BLUEPRINT_TYPES = new Map([
  ['Weapon Gun', '舰船武器'], ['FPS Weapon', '个人武器'], ['Weapon Attachment', '武器配件'],
  ['Arms (Armor)', '护甲臂部'], ['Torso (Armor)', '护甲躯干'], ['Helmet (Armor)', '头盔'],
  ['Legs (Armor)', '护甲腿部'], ['Backpack (Armor)', '背包'], ['Undersuit (Armor)', '内衬服'],
  ['Weapon Mining', '采矿工具'], ['Mining Modifier', '采矿模块'], ['Salvage Head', '打捞头'],
  ['Salvage Modifier', '打捞模块'], ['Quantum Drive', '量子驱动器'], ['Power Plant', '发电机'],
  ['Shield', '护盾'], ['Radar', '雷达'], ['Cooler', '冷却器'], ['Shoes', '鞋靴'],
  ['Misc', '杂项'], ['Cargo', '货物'],
]);

export const BLUEPRINT_TERMS = new Map([
  ['Shell', '外壳'], ['Coolant', '冷却液'], ['Pump Impeller', '泵叶轮'],
  ['Integrity', '结构完整性'], ['Coolant Rating', '冷却效率'], ['Frame', '机架'],
  ['Impact Force', '冲击力'], ['Emitter', '发射器'], ['Aperture Iris', '虹膜光阑'],
  ['FRAME', '机架'], ['ASPECTS', '制造部位'],
]);

// 同一英文在 INI 中有多个译法时，按蓝图标识保留已选译名。
export const BLUEPRINT_NAME_OVERRIDES = new Map([
  ['a810d7d5-d4dc-4411-b038-fc99df3a0ee8', '冻原'],
]);
