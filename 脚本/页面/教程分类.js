import { taskContent } from '../数据/教程数据.js?v=avif-assets-2';

// The directory and its sidebar are generated from this single manifest.
// Article records in taskContent remain the source of every tutorial body.
export const GUIDE_GROUPS = [
    {
        id: 'guide-getting-started', number: '01', kicker: 'GETTING STARTED', title: '入门准备',
        description: '从注册与资格包开始，完成启动器安装和汉化准备。',
        landing: { title: '从这里开始', intro: '按准备顺序浏览账号、游戏资格、启动器和汉化教程。' },
        sections: [
            { id: 'account-and-access', title: '账号与资格', items: [
                { taskId: '注册账号', title: '注册 RSI 账号', description: '创建账号并了解注册时需要注意的事项。', icon: 'account' },
                { taskId: '购买资格包', title: '购买游戏资格', description: '了解游戏资格包和购买流程。', icon: 'store' },
            ] },
            { id: 'launcher-and-language', title: '启动器与汉化', items: [
                { taskId: '准备启动器', title: '安装启动器', description: '查看 RSI Launcher 的下载与安装说明。', icon: 'products' },
                { taskId: '认识启动器', title: '认识启动器', description: '了解游戏库、更新和常用设置。', icon: 'support' },
                { taskId: '汉化', title: '安装汉化', description: '查看汉化盒子的安装路径与操作步骤。', icon: 'products' },
            ] },
        ],
    },
    {
        id: 'guide-rsi-website', number: '02', kicker: 'RSI WEBSITE', title: 'RSI 官网与购买',
        description: '了解 RSI 官网的商店、订单处理、退款和其他官方功能。',
        landing: { title: 'RSI 官网与购买', intro: '从商店选购到订单处理，按实际使用流程查看官网教程。' },
        sections: [
            { id: 'store-and-orders', title: '商店与订单', items: [
                { taskId: '官网', title: '官网总览', description: '认识 RSI 官网的主要入口与常用页面。', icon: 'store' },
                { taskId: '官网购买', title: '官网购买流程', description: '查看商品选择、结算和付款步骤。', icon: 'store' },
                { taskId: '购物车入库', title: '购物车与入库', description: '了解购物车商品和机库入库状态。', icon: 'products' },
                { taskId: '官网退款', title: '申请退款', description: '查看订单退款入口和需要留意的条件。', icon: 'support' },
            ] },
            { id: 'official-site-features', title: '官网功能', items: [
                { taskId: '官网功能', title: '官网其他功能', description: '查找官网中常用的其他服务与功能。', icon: 'support' },
            ] },
        ],
    },
    {
        id: 'guide-rsi-account', number: '03', kicker: 'RSI ACCOUNT', title: '个人账号与机库',
        description: '集中查看个人资料、安全设置、消费账单与游戏机库。',
        landing: { title: '个人账号管理', intro: '按个人资料、安全管理和资产记录查找相关说明。' },
        sections: [
            { id: 'profile-and-security', title: '个人资料与安全', items: [
                { taskId: '官网个人', title: '个人中心', description: '认识 RSI 个人中心的主要信息与入口。', icon: 'account' },
                { taskId: '个人主页', title: '个人主页', description: '查看个人主页内容和可见信息。', icon: 'account' },
                { taskId: '个人账号', title: '账号资料', description: '管理账号资料和关联信息。', icon: 'account' },
                { taskId: '账号设置', title: '账号与安全设置', description: '查看账号偏好、安全选项及相关设置。', icon: 'support' },
            ] },
            { id: 'billing-and-hangar', title: '账单与机库', items: [
                { taskId: '消费账单', title: '消费记录与账单', description: '查找订单历史和消费记录。', icon: 'store' },
                { taskId: '个人机库', title: '个人机库', description: '查看已拥有的飞船、物品和游戏包。', icon: 'products' },
            ] },
        ],
    },
    {
        id: 'guide-community', number: '04', kicker: 'COMMUNITY', title: '社区与组织',
        description: '从社区交流和玩家交易，延伸到社区约定与舰队组织。',
        landing: { title: '社区与组织', intro: '按交流、交易、礼物、规则和舰队主题浏览社区指南。' },
        sections: [
            { id: 'community-overview', title: '社区概览', items: [
                { taskId: '社区', title: '社区入口', description: '了解官方社区空间及常见交流入口。', icon: 'account' },
            ] },
            { id: 'market-and-gifts', title: '市场与礼物', items: [
                { taskId: '市场', title: '市场与交易风险', description: '了解第三方交易信息与 RSI 对灰色市场的官方立场。', icon: 'market' },
                { taskId: '商品介绍', title: '商品与礼包', description: '认识 RSI 商店中的商品类型及相关信息。', icon: 'products' },
                { taskId: '礼物发送', title: '发送礼物', description: '了解符合条件时如何向其他玩家赠送物品。', icon: 'gift-send' },
                { taskId: '礼物领取', title: '领取礼物', description: '查看礼物接收和领取时的注意事项。', icon: 'gift-receive' },
            ] },
            { id: 'rules-and-fleets', title: '规则与舰队', items: [
                { taskId: '村规', title: '社区约定与风险', description: '查看常见游戏行为风险与玩家互助约定。', icon: 'rules' },
                { taskId: '舰队', title: '舰队目录', description: '浏览官方组织目录，寻找中文舰队与玩家组织。', icon: 'fleet' },
            ] },
        ],
    },
    {
        id: 'guide-star-citizen', number: '05', kicker: 'STAR CITIZEN', title: '星际公民',
        description: '浏览游戏介绍、官方手册、核心玩法及 UEC 与 REC。',
        landing: { title: '认识星际公民', intro: '按主题阅读同一篇游戏介绍中的关键段落。' },
        sections: [
            { id: 'universe-and-game', title: '游戏与宇宙', items: [
                { taskId: '星际公民', anchorId: 'guide-sc-overview', title: '游戏与宇宙', description: '了解星际公民的游戏定位与世界设定。', icon: 'products' },
            ] },
            { id: 'official-materials', title: '官方资料', items: [
                { taskId: '星际公民', anchorId: 'guide-sc-official', title: '官方资料', description: '查找宣传片、开发动态与游戏手册。', icon: 'support' },
            ] },
            { id: 'core-gameplay', title: '核心玩法', items: [
                { taskId: '星际公民', anchorId: 'guide-sc-gameplay', title: '核心玩法', description: '浏览战斗、贸易、探索与采矿等玩法。', icon: 'market' },
            ] },
            { id: 'game-currencies', title: '游戏货币', items: [
                { taskId: '星际公民', anchorId: 'guide-sc-currency', title: '游戏货币', description: '了解 UEC、REC 与游戏经济系统。', icon: 'account' },
            ] },
        ],
    },
    {
        id: 'guide-squadron-42', number: '06', kicker: 'SQUADRON 42', title: '42 中队',
        description: '查看 42 中队项目介绍、开发进展与实机演示。',
        landing: { title: '了解 42 中队', intro: '按项目定位、开发进度和实机演示浏览相关内容。' },
        sections: [
            { id: 'project-introduction', title: '项目介绍', items: [
                { taskId: '42中队', anchorId: 'guide-s42-overview', title: '项目介绍', description: '了解 42 中队与星际公民之间的关系。', icon: 'products' },
            ] },
            { id: 'development-progress', title: '开发进展', items: [
                { taskId: '42中队', anchorId: 'guide-s42-progress', title: '开发进展', description: '查看开发阶段与项目动态说明。', icon: 'support' },
            ] },
            { id: 'gameplay-preview', title: '实机演示', items: [
                { taskId: '42中队', anchorId: 'guide-s42-preview', title: '实机演示', description: '观看现有的实机演示入口。', icon: 'fleet' },
            ] },
        ],
    },
];

const LEGACY_GUIDE_IDS = new Map([['guide-preparation', 'guide-getting-started']]);

export function getGuideGroup(id) {
    const canonicalId = LEGACY_GUIDE_IDS.get(id) || id;
    return GUIDE_GROUPS.find((group) => group.id === canonicalId) || null;
}

export function getGuideEntries(group) {
    if (!group) return [];
    return group.sections.flatMap((section) => section.items)
        .filter((entry) => Boolean(taskContent[entry.taskId]));
}

export function getGuideEntryCount(group) {
    return getGuideEntries(group).length;
}

export function getGuideTaskIds(group) {
    return [...new Set(getGuideEntries(group).map((entry) => entry.taskId))];
}

export function findGuideForTask(taskId) {
    return GUIDE_GROUPS.find((group) => getGuideEntries(group).some((entry) => entry.taskId === taskId)) || null;
}

export function guidePageUrl(groupId, taskId = '', anchorId = '') {
    const params = new URLSearchParams({ guide: getGuideGroup(groupId)?.id || groupId });
    if (taskId) params.set('task', taskId);
    if (anchorId) params.set('anchor', anchorId);
    return `/index.html?${params.toString()}`;
}

export function guideTreeForGroup(group) {
    return group.sections.map((section, index) => ({
        id: `__guide-section-${group.id}-${index + 1}`,
        name: section.title,
        type: 'category',
        children: section.items
            .filter((entry) => Boolean(taskContent[entry.taskId]))
            .map((entry) => ({
                id: entry.taskId,
                name: entry.title,
                ...(entry.anchorId ? { anchorId: entry.anchorId } : {}),
            })),
    })).filter((section) => section.children.length > 0);
}
