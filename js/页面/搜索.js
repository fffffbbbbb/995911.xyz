import { treeData } from '../数据/教程数据.js';

export function initSearch() {
// =====================================================================
    // SEARCH
    // =====================================================================
    const searchInput = document.getElementById('search-input');
    const searchBtn = document.getElementById('search-btn');
    let searchResults = [];
    let currentSearchIndex = -1;

    // Find a node's full path string (used by tree) by searching treeData
    function findTreeNodePath(nodes, targetId, pathArr) {
        for (const n of nodes) {
            const cur = pathArr ? [...pathArr, n.name] : [n.name];
            if (n.id === targetId) return cur.join(' > ');
            if (n.children) {
                const found = findTreeNodePath(n.children, targetId, cur);
                if (found) return found;
            }
        }
        return null;
    }

    // Expand all tree nodes along a given path string (e.g. "注册 > 购买 > 准备")
    function expandTreePath(pathString) {
        // Split into parts and expand progressively
        const parts = pathString.split(' > ');
        let accumulated = '';
        for (let i = 0; i < parts.length; i++) {
            accumulated = accumulated ? accumulated + ' > ' + parts[i] : parts[i];
            // Find the tree-node-content with this exact data-path
            const el = document.querySelector(`.tree-node-content[data-path="${accumulated}"]`);
            if (el) {
                // Find its .tree-children sibling and open it (unless it's the leaf)
                const wrapper = el.closest('.tree-node');
                if (wrapper) {
                    const children = wrapper.querySelector('.tree-children');
                    const toggle = el.querySelector('.toggle');
                    if (children) {
                        children.classList.add('open');
                        if (toggle) { toggle.classList.add('expanded'); toggle.textContent = '▾'; }
                    }
                }
            }
        }
    }

    const taskModalContent = {
        '注册账号': '立即注册 跳转已自动填写邀请码的官网注册页面 慎重选择163邮箱注册 易被撞库洗号 初始邮箱权重大 勿用非本人邮箱注册',
        '购买资格包': '购买游戏资格包 一般选最便宜的45USD的包购买 运气好能碰到游戏节日打折40.50USD或者带有LTI永久保险标志的资格包 资格包包含游戏资格和一艘最基础的飞船 可在官网机库里查看',
        '准备启动器': '获取启动器 下载启动器',
        '汉化': '汉化补丁 汉化组官网 新手推荐选择汉化组官网的SC汉化盒子来完成启动器和游戏本体的汉化 网站抽风就直接在系统的微软商店里下载',
        '常见错误码': '错误码 10001 10002 10004 10005 15003 15004 16000 16001 16003 16008 19000 19001 20005 20006 20007 20010 30000 30001 30002 40000 40001 错误代码 无限加载 卡在加载界面 网络连接超时 令牌验证失败 认证失败 EAC 游戏文件损坏 着色器 显卡 驱动 内存不足 PTU 访问受限 游戏崩溃 加速器 解决方法 常见错误',
        '社区': '了解社区 社区主要涉及三大板块 玩家间自发组织的游戏交易的二级市场 玩家间通过长时间游戏实践总结的约定俗成的一些规则 玩家间自发组织的舰队聊天群频道比赛等交流',
        '官网': '介绍官网三大板块 购买飞船等各类物品 获取游戏相关的资讯数据和社区内容 硬件测试以及发送问题工单客服支持等 管理个人资料数据以及个人机库所拥有的飞船和物品',
        '星际公民': '深入了解游戏本身 观看游戏宣传片和开发者直播 Round the Verse 阅读游戏手册 Starmap Jump Point 杂志 了解游戏核心玩法 飞船战斗 贸易 探索 挖矿等 熟悉游戏内货币 UEC REC 和经济系统 游戏内容庞大 需要时间学习',
        '42中队': '42中队是CIG真正的开发目标 星际公民是为42中队筹集资金的项目 42中队已经基本完成 进入打磨优化阶段 预计26年发售 42中队实机演示',
        '市场': '市场有风险 市场有风险 市场有风险 不要买金 国内的星际公民二级市场规模较大的是咸鱼 淘宝和贴吧也有 占比较少 咸鱼星际公民市场示例',
        '村规': '禁止在游戏内刷屏 发布政治种族歧视外挂现金交易等相关信息 禁止堵星门或他人机库 以上行为可能会被他人报送客服从而对账号实施封禁 禁止发布或买卖AUEC相关内容 可能会被他人报送客服从而对账号实施封禁',
        '舰队': '在登录状态下的官网舰队列表中选择中意的舰队加入 亦可以在社区平台寻找舰队相关的讨论和推荐 如贴吧频道等 同时可以在各视频网站搜索各个舰队宣传视频',
        '官网购买': 'CCU舰船升级包 用于升级官网购买社区赠送活动奖励等在官网机库入库的飞船 WBCCU省钱舰船升级包 Warbond Edition战争债券版 整船 使用现金或信用点购买的舰船 OC',
        '官网功能': '帮助中心 Help Center Support 提交问题工单 光谱 Spectrum 路线图 Roadmap 推荐项目 Referral Program 商店 Store 订阅 Subscriptions 遥测 Telemetry 通讯链接 Comm-Links',
        '官网个人': '管理个人资料数据 查看个人机库所拥有的飞船和物品 管理账号设置 查看购买历史 管理支付方式 查看遥测数据 管理订阅服务 查看推荐项目奖励',
        '个人主页': '个人资料页面 展示账号基本信息 头像 背景 成就等 可查看自己的游戏进度和统计数据',
        '个人账号': '账号设置 修改邮箱 密码 安全问题 隐私设置 通知偏好 安全选项等账号管理功能',
        '账号设置': '账号设置 修改邮箱 密码 安全问题 隐私设置 通知偏好 安全选项等账号管理功能',
        '消费账单': '消费账单 查看购买历史 消费记录 退款记录 订单详情等账单信息',
        '个人机库': '机库 Hangar 查看和管理账号拥有的所有飞船和物品 可查看飞船详情 使用历史 升级路径等',
        '商品介绍': 'CCU舰船升级包 用于升级官网机库入库的飞船 WBCCU省钱舰船升级包 链子 多个CCU或WBCCU组成的连续的可衔接的升级组合 CCUd CCU升级到的目标整船 直升机 信用点',
        '商家避雷表': '商家避雷表 星际公民市场骗局不少 擦亮眼睛 好多骗子会秽土转生 注意甄别',
        '购物车入库': '加入购物车后点击checkout收银台或购物车图标跳转到购物车结算页面 检查物品是否正确 使用信用点购买 地址确认 选择合适的付款方式',
        '官网退款': '退款政策 Refund Policy 了解官网购买的物品退款规则 14天内可以申请退款 如何申请退款 通过官网客服支持提交退款工单',
        '礼物领取': 'WBCCU CCU 整船 资格包 组合包 时尚小垃圾 购买后只向商家提供注册星际公民账号的邮箱即可 查看邮箱中标题为Roberts Space Industries - Gift Received的邮件',
        '常用网站': 'Wiki 计算装配 DPScalculator 升级规划 ccugame 舰船数据 spviewer 蓝图 跑商规划计算 trade 货舱规划 sc-cargo 查找物品 路线导航'
    };

    function performSearch() {
        const term = searchInput.value.trim().toLowerCase();
        // Clear previous search highlights from directory tree
        document.querySelectorAll('.tree-node-content').forEach(el => el.classList.remove('search-active'));
        if (!term) { searchResults = []; currentSearchIndex = -1; return; }

        const mainContent = document.getElementById('main-content');
        const cards = Array.from(mainContent.querySelectorAll('.article-card'));
        const titleMatches = [];
        const contentMatches = [];

        cards.forEach(card => {
            const taskId = card.dataset.task;
            const title = card.querySelector('h2').textContent.toLowerCase();
            const modalText = (taskModalContent[taskId] || '').toLowerCase();
            if (title.includes(term) || taskId.toLowerCase().includes(term)) {
                titleMatches.push(card);
            } else if (modalText.includes(term)) {
                contentMatches.push(card);
            }
        });

        searchResults = [...titleMatches, ...contentMatches];
        if (searchResults.length === 0) {
            const hint = document.createElement('div');
            hint.id = 'search-result-hint';
            hint.textContent = '未找到匹配的内容';
            hint.style.cssText = 'position:fixed;top:70px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,0.85);color:#fff;padding:10px 20px;border-radius:20px;font-size:14px;z-index:10001;pointer-events:none;';
            document.body.appendChild(hint);
            setTimeout(() => { if (hint.parentNode) hint.remove(); }, 2000);
            return;
        }

        // For each found task, build path set
        const pathSet = new Set();
        searchResults.forEach(card => {
            const path = findTreeNodePath(treeData, card.dataset.task, null);
            if (path) pathSet.add(path);
        });

        // Expand all ancestor nodes in directory tree
        pathSet.forEach(p => expandTreePath(p));

        // Show the FIRST match's branch content
        const firstCard = searchResults[0];
        const firstPath = findTreeNodePath(treeData, firstCard.dataset.task, null);
        if (firstPath) {
            // Highlight ALL matched leaf nodes with yellow (no ancestor highlighting)
            searchResults.forEach(card => {
                const p = findTreeNodePath(treeData, card.dataset.task, null);
                if (p) {
                    const leaf = p.split(' > ').pop();
                    document.querySelectorAll('.tree-node-content').forEach(el => {
                        const elName = el.dataset.path ? el.dataset.path.split(' > ').pop() : '';
                        if (elName === leaf && el.dataset.path === p) el.classList.add('search-active');
                    });
                }
            });

            // Show only this branch content + all matches
            document.querySelectorAll('.article-card').forEach(card => {
                card.style.display = card.dataset.task === firstCard.dataset.task ? '' : 'none';
            });
        }

        currentSearchIndex = 0;
        highlightAndFocus(searchResults[0]);
    }

    function highlightAndFocus(card) {
        // No article card highlighting — search uses directory tree yellow highlights instead
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });

        if (searchResults.length > 1) {
            const hint = document.createElement('div');
            hint.id = 'search-result-hint';
            hint.textContent = '搜索结果: ' + (currentSearchIndex + 1) + ' / ' + searchResults.length;
            hint.style.cssText = 'position:fixed;top:70px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,0.85);color:#FFC107;padding:10px 20px;border-radius:20px;font-size:14px;z-index:10001;pointer-events:none;';
            document.body.appendChild(hint);
            setTimeout(() => { if (hint.parentNode) hint.remove(); }, 2500);
        }
    }

    searchBtn.addEventListener('click', (e) => { e.stopPropagation(); performSearch(); });
    searchInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') { e.stopPropagation(); performSearch(); } });
    searchInput.addEventListener('click', (e) => e.stopPropagation());

    document.addEventListener('keydown', (e) => {
        if (searchResults.length > 0 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && e.ctrlKey) {
            if (e.key === 'ArrowRight') currentSearchIndex = (currentSearchIndex + 1) % searchResults.length;
            else currentSearchIndex = (currentSearchIndex - 1 + searchResults.length) % searchResults.length;
            const card = searchResults[currentSearchIndex];
            // Switch branch to the navigated card
            const path = findTreeNodePath(treeData, card.dataset.task, null);
            if (path) {
                document.querySelectorAll('.tree-node-content').forEach(el => el.classList.remove('search-active'));
                document.querySelectorAll('.tree-node-content').forEach(el => {
                    if (el.dataset.path === path) el.classList.add('search-active');
                });
                expandTreePath(path);
                document.querySelectorAll('.article-card').forEach(c => {
                    c.style.display = c.dataset.task === card.dataset.task ? '' : 'none';
                });
            }
            highlightAndFocus(card);
            e.preventDefault();
        }
    });

    return function clearSearch() {
        searchInput.value = '';
        document.querySelectorAll('.tree-node-content').forEach(el => el.classList.remove('search-active'));
        searchResults = [];
        currentSearchIndex = -1;
    };
}
