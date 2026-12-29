// 从 2026-12-20 的“星际公民问题库_分享版”中筛选的错误码关联记录。
// 内容经过人工摘要，保留来源链接。社区个案不作为 RSI 官方结论。
export const snapshotDate = '2026-12-20';

export const records = [
    {
        id: 'spectrum:51473:565079',
        codes: ['19000'],
        kind: 'spectrum',
        dateLabel: '2026-07-30 · 社区讨论',
        title: '19000 登录失败的排查讨论',
        symptom: '启动器登录后进入 PU 时出现 19000，无法连接游戏。',
        cause: '原帖没有确认根因。回复提到启动器状态、系统时间同步、DNS、VPN 或安全软件等排查方向。',
        resolution: '社区回复建议先重置 RSI Launcher 缓存、重新启动启动器、核对游戏安装路径并执行文件验证。',
        caution: '这是社区排查建议，不能据此判断账号被封或服务器故障。',
        url: 'https://robertsspaceindustries.com/spectrum/community/SC/forum/51473/thread/error-code-19000-11'
    },
    {
        id: 'spectrum:51473:520995',
        codes: ['5009'],
        kind: 'spectrum',
        dateLabel: '2025-11-20 · 社区讨论',
        title: '5009 更新失败的社区讨论',
        symptom: '游戏补丁发布后，启动器更新或启动游戏时出现 5009。',
        cause: '回复提出安装目录权限或安全软件拦截的可能性，也有玩家称问题在热修复后自行消失。原帖没有确认统一根因。',
        resolution: '先确认 RSI 服务状态、安装盘空间和启动器对游戏目录的写入权限，再检查安全软件拦截。',
        caution: '原帖里也出现注册表修改建议，本页面不将其列为推荐步骤。',
        url: 'https://robertsspaceindustries.com/spectrum/community/SC/forum/51473/thread/cannot-update-or-play-the-game-since-the-patch-dro'
    },
    {
        id: 'spectrum:51473:446544',
        codes: ['5010'],
        kind: 'spectrum',
        dateLabel: '2024-10-19 · 社区讨论',
        title: '5010 与 Data.p4k 文件错误的讨论',
        symptom: '启动器更新或验证时提示 5010，社区回复将部分个案与 Data.p4k 文件联系起来。',
        cause: '这是玩家对个案的判断，原帖没有证明每次 5010 都由同一个文件问题引起。',
        resolution: '优先使用启动器的 Verify 验证并修复文件，再检查磁盘空间、下载稳定性和启动器写入权限。',
        caution: '原帖还提到删除文件、关闭实时扫描等操作，这里不把这些高影响做法列为默认方案。',
        url: 'https://robertsspaceindustries.com/spectrum/community/SC/forum/51473/thread/does-anyone-know-how-to-fix-error-code-5010'
    },
    {
        id: 'spectrum:51473:545892',
        codes: ['732823385'],
        kind: 'spectrum',
        dateLabel: '2026-04-19 · 社区讨论',
        title: '732823385 启动崩溃的 DX11 个案',
        symptom: '玩家报告启动时崩溃并出现 732823385。',
        cause: '原帖没有确认根因。讨论集中在特定版本下 Vulkan 启动崩溃。',
        resolution: '一位回复者建议临时切换到 DX11，另一位玩家称该办法对自己的个案有效。',
        caution: '这是特定版本和设备环境下的玩家反馈，不能视为所有 732823385 的通用修复。',
        url: 'https://robertsspaceindustries.com/spectrum/community/SC/forum/51473/thread/error-code-732823385-1'
    },
    {
        id: 'spectrum:51473:518018',
        codes: ['3221225477'],
        kind: 'spectrum',
        dateLabel: '2025-10-31 · 社区讨论',
        title: '3221225477 的显卡驱动与 DX11 个案',
        symptom: '玩家报告游戏启动或运行时崩溃，出现 3221225477。',
        cause: '错误码本身不能确定单一根因。原帖回复提到某一玩家的显卡驱动和 Vulkan 使用经历。',
        resolution: '一位玩家称重新安装显卡驱动并暂时使用 DX11 后可以启动，另一位回复者仍未找到解决办法。',
        caution: '个案结果不一致，切换图形 API 或驱动前应记录原设置，并一次只改一项。',
        url: 'https://robertsspaceindustries.com/spectrum/community/SC/forum/51473/thread/error-code-3221225477-2'
    },
    {
        id: 'ic:STARC-198908',
        codes: ['3221225477'],
        kind: 'issue_council',
        dateLabel: 'PTU 4.7.0 · Issue Council 标记已修复',
        title: '奥里森出生场景的特定崩溃报告',
        symptom: '该报告描述选择奥里森作为主居住地后，从加载画面进入 PU 时崩溃，并记录了 3221225477。',
        cause: 'Issue Council 记录没有公布具体根因。',
        resolution: '问题库记录该报告于 2026-03-11 标记为已修复，并建议更新到包含修复的构建。',
        caution: '这是 PTU 4.7.0 的历史个案，状态不能用于判断当前版本的同码崩溃。',
        url: 'https://issue-council.robertsspaceindustries.com/issues/63de6e40-837b-4796-a441-c15dc18d7374'
    }
];
