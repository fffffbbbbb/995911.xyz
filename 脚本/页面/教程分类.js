import { treeData, taskContent } from '../数据/教程数据.js?v=avif-assets-2';

export const GUIDE_GROUPS = [
    {
        id: 'guide-preparation', number: '01', kicker: 'GETTING STARTED', title: '前置准备指南',
        description: '从注册账号、购买资格包与安装启动器，到完成游戏汉化和官网账户设置。',
        tasks: ['注册账号', '购买资格包', '准备启动器', '认识启动器', '汉化', '官网', '官网购买', '购物车入库', '官网退款', '官网功能', '官网个人', '个人主页', '个人账号', '账号设置', '消费账单', '个人机库'],
        landing: {
            title: '前置准备导航',
            intro: '选择你要进行的准备步骤，快速进入账号、资格包、启动器、汉化或官网教程。',
            items: [
                { taskId: '注册账号', title: '注册 RSI 账号', description: '创建账号并了解注册时需要注意的事项。', icon: 'account' },
                { taskId: '购买资格包', title: '购买游戏资格', description: '了解游戏资格包和购买流程。', icon: 'store' },
                { taskId: '准备启动器', title: '安装启动器', description: '查看 RSI Launcher 的下载与安装说明。', icon: 'products' },
                { taskId: '认识启动器', title: '认识启动器', description: '了解游戏库、更新和常用设置。', icon: 'support' },
                { taskId: '汉化', title: '安装汉化', description: '查看汉化盒子的安装路径与操作步骤。', icon: 'products' },
                { taskId: '官网', title: 'RSI 官网与账号', description: '进入商店、账号、个人机库等官网功能说明。', icon: 'account' }
            ]
        }
    },
    {
        id: 'guide-community', number: '02', kicker: 'COMMUNITY', title: '社区指南',
        description: '社区交流、市场与礼物、玩家约定和舰队入口。',
        tasks: ['社区', '市场', '商品介绍', '礼物发送', '礼物领取', '村规', '舰队'],
        landing: {
            title: '社区导航',
            intro: '选择社区市场、玩家约定或舰队入口，查看对应资料。',
            items: [
                { taskId: '市场', title: '市场与交易风险', description: '了解第三方交易信息与 RSI 对灰色市场的官方立场。', icon: 'market' },
                { taskId: '村规', title: '社区约定与风险', description: '查看常见游戏行为风险与玩家互助约定。', icon: 'rules' },
                { taskId: '舰队', title: '舰队目录', description: '浏览官方组织目录，寻找中文舰队与玩家组织。', icon: 'fleet' }
            ]
        }
    },
    {
        id: 'guide-star-citizen', number: '03', kicker: 'STAR CITIZEN', title: '星际公民操作指南',
        description: '浏览游戏介绍、官方手册、核心玩法及 UEC 与 REC。',
        tasks: ['星际公民'],
        landing: {
            title: '星际公民导航',
            intro: '从游戏介绍、官方资料、核心玩法和游戏货币几个方向开始了解星际公民。',
            items: [
                { taskId: '星际公民', anchorId: 'guide-sc-overview', title: '游戏与宇宙', description: '了解星际公民的游戏定位与世界设定。', icon: 'products' },
                { taskId: '星际公民', anchorId: 'guide-sc-official', title: '官方资料', description: '查找宣传片、开发动态与游戏手册。', icon: 'support' },
                { taskId: '星际公民', anchorId: 'guide-sc-gameplay', title: '核心玩法', description: '浏览战斗、贸易、探索与采矿等玩法。', icon: 'market' },
                { taskId: '星际公民', anchorId: 'guide-sc-currency', title: '游戏货币', description: '了解 UEC、REC 与游戏经济系统。', icon: 'account' }
            ]
        }
    },
    {
        id: 'guide-squadron-42', number: '04', kicker: 'SQUADRON 42', title: '42中队操作指南',
        description: '查看 42 中队项目介绍、开发进展与实机演示。',
        tasks: ['42中队'],
        landing: {
            title: '42 中队导航',
            intro: '按项目定位、开发进度和实机演示，快速查看 42 中队相关内容。',
            items: [
                { taskId: '42中队', anchorId: 'guide-s42-overview', title: '项目介绍', description: '了解 42 中队与星际公民之间的关系。', icon: 'products' },
                { taskId: '42中队', anchorId: 'guide-s42-progress', title: '开发进展', description: '查看开发阶段与项目动态说明。', icon: 'support' },
                { taskId: '42中队', anchorId: 'guide-s42-preview', title: '实机演示', description: '观看现有的实机演示入口。', icon: 'fleet' }
            ]
        }
    }
];

export function getGuideGroup(id) {
    return GUIDE_GROUPS.find((group) => group.id === id) || null;
}

export function getGuideTaskIds(group) {
    return group.tasks.filter((taskId) => Boolean(taskContent[taskId]));
}

export function findGuideForTask(taskId) {
    return GUIDE_GROUPS.find((group) => group.tasks.includes(taskId)) || null;
}

export function guidePageUrl(groupId, taskId = '') {
    const params = new URLSearchParams({ guide: groupId });
    if (taskId) params.set('task', taskId);
    return `/index.html?${params.toString()}`;
}

export function guideTreeForGroup(group) {
    const allowed = new Set(getGuideTaskIds(group));
    function prune(nodes) {
        const result = [];
        for (const node of nodes) {
            const children = prune(node.children || []);
            if (allowed.has(node.id)) {
                result.push({ ...node, ...(children.length ? { children } : {}) });
            } else {
                // 扁平化不属于当前分类的上层节点，让分类目录从本类内容开始。
                result.push(...children);
            }
        }
        return result;
    }
    const filteredTree = prune(treeData);
    const detachChildren = (node) => {
        const { children, ...standaloneNode } = node;
        return standaloneNode;
    };

    // 把分类入口之前的单链导航层提升为同级条目，保留真正分组内部的层级。
    const independentEntries = filteredTree.flatMap((root) => {
        const entries = [detachChildren(root)];
        const rootChildren = root.children || [];
        if (rootChildren.length === 1) {
            let current = rootChildren[0];
            while (true) {
                const children = current.children || [];
                if (children.length === 1) {
                    entries.push(detachChildren(current));
                    current = children[0];
                    continue;
                }
                entries.push(current);
                break;
            }
        } else if (rootChildren.length > 1) {
            entries.push(...rootChildren);
        }
        return entries;
    });
    // 社区总览由分类落地页承载，目录直接列出可进入的具体板块。
    return group.id === 'guide-community'
        ? independentEntries.filter((node) => node.id !== '社区')
        : independentEntries;
}
