// 教程导航结构和全部教程正文集中维护于此
export const treeData = [
        {
            name: '注册账号', id: '注册账号', children: [
                {
                    name: '购买资格包', id: '购买资格包', children: [
                        {
                            name: '准备启动器', id: '准备启动器', children: [
                                { name: '认识启动器', id: '认识启动器' },
                                { name: '汉化', id: '汉化' },
                                {
                                    name: '社区', id: '社区', children: [
                                        {
                                            name: '市场', id: '市场', children: [
                                                { name: '商品介绍', id: '商品介绍' },
                                                { name: '礼物发送', id: '礼物发送' },
                                                { name: '礼物领取', id: '礼物领取' }
                                            ]
                                        },
                                        { name: '村规', id: '村规' },
                                        { name: '舰队', id: '舰队' }
                                    ]
                                },
                                {
                                    name: '官网', id: '官网', children: [
                                        {
                                            name: '官网购买', id: '官网购买', children: [
                                                { name: '购物车入库', id: '购物车入库', children: [
                                                    { name: '官网退款', id: '官网退款' }
                                                ] }
                                            ]
                                        },
                                        { name: '官网功能', id: '官网功能' },
                                        {
                                            name: '官网个人', id: '官网个人', children: [
                                                { name: '个人主页', id: '个人主页' },
                                                { name: '个人账号', id: '个人账号', children: [
                                                    { name: '账号设置', id: '账号设置' },
                                                    { name: '消费账单', id: '消费账单' }
                                                ] },
                                                { name: '个人机库', id: '个人机库' }
                                            ]
                                        }
                                    ]
                                },
                                { name: '星际公民', id: '星际公民' },
                                { name: '42中队', id: '42中队' }
                            ]
                        },
                    ]
                }
            ]
        }
    ];

    // =====================================================================
    // ARTICLE CONTENT DATA
    // =====================================================================
export const taskContent = {
        '注册账号': {
            title: '注册账号',
            intro: '前往官网注册星际公民账号，开启你的太空之旅。下面是可交互的模拟演示，跟着红字提示走一遍就懂了（进度条可跳转、💡 可隐藏提示）。',
            slides: [
                { type: 'sim', sim: 'register' }
            ],
            action: { text: '前往官方注册（已填入推荐码）', url: 'https://robertsspaceindustries.com/en/enlist?referral=STAR-9KWF-Y7CS' },
            actionNote: '本链接仅为分享官方入口，你可以自行决定是否使用该推荐码。注册后可获得官方新人奖励。',
            warnings: ['慎重选择163邮箱注册，易被撞库洗号', '初始邮箱权重大，勿用非本人邮箱注册']
        },
        '购买资格包': {
            title: '购买资格包',
            intro: '购买游戏资格包，获取星际公民游戏资格。下面是可交互的模拟演示，跟着红字提示走一遍就懂了（进度条可跳转、💡 可隐藏提示）。',
            slides: [
                { type: 'sim', sim: 'package' }
            ],
            action: { text: '购买资格包', url: 'https://robertsspaceindustries.com/en/store/pledge/browse/game-packages' },
            warnings: [
                '一般选最便宜的 45 USD 包；遇到节日打折（约 40.50 USD）或带 LTI 永久保险标志的优先选',
                '资格包 = 游戏资格 + 一艘最基础的飞船，购买后在官网机库（My Hangar）可查看'
            ]
        },
        '准备启动器': {
            title: '准备启动器',
            intro: '下载并安装星际公民启动器，这是进入游戏的第一步。',
            slides: [],
            action: { text: '前往 RSI 官网下载启动器', url: 'https://robertsspaceindustries.com/en/download' }
        },
        '认识启动器': {
            title: '认识启动器',
            intro: '通过模拟界面认识 RSI 启动器的主要区域，了解游戏库、LIVE/PTU 通道、安装与更新、文件校验和下载设置。此动画是教学示意，不连接真实启动器，不需要输入账号，也不会下载或修改游戏文件；实际界面可能随启动器版本更新。',
            slides: [
                { type: 'sim', sim: 'launcher' }
            ],
            action: { text: '查看 RSI 官方启动器安装说明', url: 'https://support.robertsspaceindustries.com/hc/en-us/articles/115013373508-Install-the-RSI-Star-Citizen-Launcher' }
        },
        '汉化': {
            title: '汉化',
            intro: '跟随动画查看 SC 汉化盒子中的安装路径、汉化管理和游戏汉化包安装步骤。',
            slides: [
                { type: 'sim', sim: 'localization' },
                { type: 'warning', text: '此汉化由非官方的伟大的第三方汉化组制作（盒子官方网站：<a href="https://scbox.org/" target="_blank" rel="noopener noreferrer">https://scbox.org/</a>），属于灰色地带，请自行判断是否使用。' }
            ],
            action: { text: 'SC 汉化盒子官网', url: 'https://scbox.org/' }
        },
        '常见错误码': {
            title: '常见错误码',
            intro: '速查 RSI 官方资料和玩家报告中的常见错误。错误码通常有多种可能原因；先看完整提示，再按低风险步骤排查。个别账号错误尚无专属官方定义，页面会标明不确定性。',
            slides: [
                { type: 'warning', text: '截图标注“RSI 官方截图”时，图片来自对应 RSI 支持文章；标注“模拟示意 · 非实拍”时，窗口是本站重绘，仅帮助辨认报错类型。RSI 说明中的原因多为排查方向，不一定是唯一根因。' },
                {
                    type: 'error', code: '1031', product: 'RSI 账号登录', title: '账号未确认或账号暂时无法访问',
                    dialogTitle: 'Your account is not confirmed',
                    dialogMessage: 'Please check your email for a confirmation link. (1031)',
                    cause: '社区报告中的 1031 常见提示是账号未确认；个别案例也出现账号因疑似盗号、风控或付款风险（包括黑金争议）进入临时保护/调查并暂时无法访问。此关联未获 RSI 公开确认，最终由 RSI 人工复核决定解封或永久封禁，不能由错误码直接判断。',
                    actions: ['先检查注册邮箱的收件箱、垃圾邮件和 RSI 官方通知，确认账号是否需要完成邮箱验证。', '若网页和启动器都提示账号暂时关闭，停止反复尝试登录，向 RSI Support 提交账号访问工单，并附上错误截图、出现时间和相关通知。', '等待 RSI 人工核实；不要把密码或验证代码发给任何人，也不要仅凭 1031 自行认定账号已永久封禁。'],
                    sourceLabel: 'RSI 登录与账号恢复指南（1031 无专属官方说明）',
                    sourceUrl: 'https://support.robertsspaceindustries.com/hc/en-us/articles/115013172127-I-can-t-login-what-should-I-do',
                    additionalSources: [{ label: '玩家个案（非官方）', url: 'https://www.reddit.com/r/starcitizen/comments/1ictu79/cant_login_my_account/' }]
                },
                {
                    type: 'error', code: '1032', product: 'RSI Launcher 登录', title: '登录凭证或账号激活提示',
                    dialogTitle: 'Sign in failed',
                    dialogMessage: 'You may have entered the wrong credentials, or the account does not exist, or has not been activated. (1032)',
                    cause: 'RSI 表示该提示有时会在账号和密码正确时误报。原因可能与启动器登录会话或网站验证状态有关，不要因此直接判断账号不存在。',
                    actions: ['清空启动器中的 Login ID 和密码，手动重新输入并注意账号是否拼错。', '若仍报错，完全退出启动器；在浏览器退出 RSI 账号后，用隐私/无痕窗口重新登录 RSI 网站，保持窗口打开，再重试启动器。', '持续失败时清理浏览器缓存与 Cookie、尝试账号恢复或联系 RSI Support；工单中不要提供密码。'],
                    sourceLabel: 'RSI 错误码 1032 官方说明',
                    sourceUrl: 'https://support.robertsspaceindustries.com/hc/en-us/articles/41432483468951-Error-Code-1032'
                },
                {
                    type: 'error', code: '1034', product: 'RSI 账号登录', title: '短时间内登录失败次数过多',
                    dialogTitle: 'Error Code 1034 — Maximum number of failed login attempts exceeded',
                    dialogMessage: 'You have exceeded the maximum number of failed login attempts. Please try again later.',
                    cause: 'RSI 说明，该错误通常由短时间内连续登录失败触发，限制一般是临时的；收到提示后继续尝试可能再次触发限制。',
                    actions: ['先停止登录尝试，等待约一小时后再试。', '重试前核对邮箱或 Login ID、密码及双重验证代码；若信息已保存，先清空再手动输入。', '如果忘记密码，使用 RSI Account Recovery；持续无法访问时联系 RSI Support。'],
                    sourceLabel: 'RSI 错误码 1034 官方说明',
                    sourceUrl: 'https://support.robertsspaceindustries.com/hc/en-us/articles/360055136614-Error-Code-1034-Maximum-number-of-failed-login-attempts-exceeded'
                },
                {
                    type: 'error', code: '10002', product: '连接错误', title: '连接服务失败',
                    dialogTitle: 'Connection Error — 10002', dialogMessage: 'Unable to connect to the game service. Check your connection and try again.',
                    cause: 'RSI 将 10002 列为连接错误。官方资料指出，网络配置、运营商线路或端口限制都可能影响连接；单凭错误码不能断定是“超时”或服务器故障。',
                    actions: ['查看 RSI 服务状态，确认是否有已知故障。', '检查代理、VPN、防火墙或安全软件是否拦截 RSI Launcher.exe 与 StarCitizen.exe。', '若持续发生，按 RSI 网络配置说明检查所需出站端口；不要盲目设置端口转发。'],
                    sourceLabel: 'RSI 启动器排障与网络配置说明',
                    sourceUrl: 'https://support.robertsspaceindustries.com/hc/en-us/articles/360000161747-Troubleshoot-the-RSI-Launcher'
                },
                {
                    type: 'error', code: '19000 / 19005', product: 'CIG 服务', title: '账号登录认证失败',
                    image: '/图片/错误码/错误码19000-官方截图.png', imageAlt: 'RSI 官方错误 19000 登录认证失败窗口截图',
                    cause: '这不是双重验证（MFA）错误。RSI 列出的可能原因包括账号没有游戏资格包、网络或运营商问题、安全软件拦截、文件损坏，以及服务器负载过高。',
                    actions: ['先检查 RSI 服务状态；刚更新或活动期间也可以稍后重试。', '确认启动的是 RSI Launcher.exe，并确保没有同时运行多个启动器。', '仍无法登录时，在启动器设置中验证游戏文件；避免先删除账号缓存或重装。'],
                    sourceLabel: 'RSI 错误码 19000 / 19005 说明',
                    sourceUrl: 'https://support.robertsspaceindustries.com/hc/en-us/articles/36547864392471-Error-Code-19000-19005'
                },
                {
                    type: 'error', code: '30000', product: '游戏连接', title: '与游戏服务器的连接中断',
                    image: '/图片/错误码/错误码30000-官方截图.jpg', imageAlt: 'RSI 官方错误 30000 连接中断窗口截图',
                    cause: 'RSI 将 30000 定义为通用超时：玩家可能与游戏服务器断开，或连接游戏服务器超时但仍连着 Hub。它不是显卡驱动错误。',
                    actions: ['先检查 RSI 服务状态，并重新尝试进入游戏。', '完全退出 RSI Launcher 后重新登录，确认没有多个启动器实例。', '持续发生时再验证游戏文件；若使用 VPN，可临时关闭后对比。'],
                    sourceLabel: 'RSI 错误码 30000 说明',
                    sourceUrl: 'https://support.robertsspaceindustries.com/hc/en-us/articles/360053608633-Error-Code-30000'
                },
                {
                    type: 'error', code: '30003', product: '网络错误', title: '网络数据包异常',
                    image: '/图片/错误码/错误码30003-官方截图.png', imageAlt: 'RSI 官方错误 30003 网络数据包异常窗口截图',
                    cause: 'RSI 表示该问题仍在调查。报告多指向网络问题及可能随之出现的文件损坏；管理网络流量的软件也可能造成干扰，因此不应简单归结成某一种原因。',
                    actions: ['先在启动器设置中验证游戏文件。', '检查 cFosSpeed、Gigabyte Speed、XFast LAN 等网络流量管理功能是否干扰连接。', '排查网络或防火墙；如需检查端口，只配置必要的出站规则，不做端口转发。'],
                    sourceLabel: 'RSI 错误码 30003 说明',
                    sourceUrl: 'https://support.robertsspaceindustries.com/hc/en-us/articles/360002285233-Error-Code-30003'
                },
                {
                    type: 'error', code: '4000', product: 'RSI Launcher', title: '无法获取更新清单',
                    dialogTitle: 'RSI Launcher — Error Code 4000',
                    dialogMessage: 'Something went wrong when downloading the Manifest, please try again.',
                    cause: '启动器无法获取更新清单，RSI 将其列为访问问题。网络、路由器/防火墙规则或运营商端口限制都可能相关。',
                    actions: ['重开启动器后重试，并确认安装目录所在磁盘仍有可用空间。', '检查防火墙或安全软件是否允许 RSI Launcher.exe 与 StarCitizen.exe 联网。', '若同一网络持续失败，参考 RSI 的网络配置说明联系运营商排查。'],
                    sourceLabel: 'RSI 启动器排障（错误码 4000）',
                    sourceUrl: 'https://support.robertsspaceindustries.com/hc/en-us/articles/360000161747-Troubleshoot-the-RSI-Launcher'
                },
                {
                    type: 'error', code: '2000 / 50XX', product: 'RSI Launcher', title: '启动器操作失败（通用错误）',
                    dialogTitle: 'RSI Launcher — Error 2000 / 50XX',
                    dialogMessage: 'The launcher encountered an error while processing this operation. Restart it and try again. Check the logs if the issue persists.',
                    cause: 'RSI 将这类错误描述为通用故障：启动器尝试执行某项操作时失败，代码本身不足以指出单一原因。具体线索可能记在 log.log 或游戏日志中。',
                    actions: ['完全退出 RSI Launcher（包括系统托盘中的实例）后重新打开。', '如果发生在下载、更新或启动游戏时，可先验证游戏文件。', '记录出现错误的操作和日志内容；问题持续时提交 RSI Issue Council 或支持工单。'],
                    sourceLabel: 'RSI 错误码 2000 / 50XX 说明',
                    sourceUrl: 'https://support.robertsspaceindustries.com/hc/en-us/articles/22514899089431-Error-2000-or-50XX'
                },
                {
                    type: 'error', code: '15006 / 30007', product: '连接错误', title: '连接或会话中断',
                    dialogTitle: 'Connection Error — 15006 / 30007',
                    dialogMessage: 'Unable to connect to the game service. Check the server status and try again later.',
                    cause: 'RSI 将 15006 和 30007 列入启动器的连接错误类别。代码本身不能确定是服务器暂时不可用还是连接路径问题。',
                    actions: ['先查看 RSI 服务状态，稍后重新连接。', '暂时关闭 VPN 或网络代理后重试，并确认防火墙允许 RSI Launcher.exe 与 StarCitizen.exe 联网。', '问题持续时记录完整报错文字并提交 Issue Council，避免只凭代码改动路由器设置。'],
                    sourceLabel: 'RSI 启动器排障与连接错误列表',
                    sourceUrl: 'https://support.robertsspaceindustries.com/hc/en-us/articles/360000161747-Troubleshoot-the-RSI-Launcher'
                },
                {
                    type: 'error', code: '3004 / 3005', product: '安装与更新', title: '游戏文件损坏或下载中断',
                    dialogTitle: 'Install Error — 3004 / 3005',
                    dialogMessage: 'Game files may be corrupted, or a network issue occurred during the download.',
                    cause: 'RSI 指出，3004 / 3005 常与损坏的游戏文件或下载期间的网络问题有关；不一定是硬件故障。',
                    actions: ['在 Settings > Games 选中出错通道，核对安装路径后运行 Verify 并等待完成。', '若错误发生在下载或更新期间，可降低并发下载数和限速后重试。', '先检查网络与 RSI 服务状态；不要一开始就删除整个游戏目录。'],
                    sourceLabel: 'RSI 错误 3004 / 3005 说明',
                    sourceUrl: 'https://support.robertsspaceindustries.com/hc/en-us/articles/22531092903319-Error-3004-3005'
                },
                {
                    type: 'error', code: '8001 / 8004', product: '安装权限', title: '游戏目录权限不足',
                    dialogTitle: 'Install Error — 8001 / 8004',
                    dialogMessage: 'The launcher cannot verify, install, or write to the Star Citizen game directory.',
                    cause: 'RSI 将 8001 / 8004 与游戏安装目录权限问题关联；可能导致验证或安装失败，甚至安装完成后启动即崩溃。',
                    actions: ['确认启动器设置中的游戏路径指向实际安装位置。', '检查 StarCitizen 文件夹的 Windows 写入权限和安全软件拦截。', '完全退出启动器后，可尝试以管理员身份重新打开；仍失败时再查官方权限步骤。'],
                    sourceLabel: 'RSI 错误码 8001 / 8004 说明',
                    sourceUrl: 'https://support.robertsspaceindustries.com/hc/en-us/articles/360012273294-Error-Code-8001-8004'
                },
                {
                    type: 'error', code: '5009 / 5010 / 5015–5018', product: 'RSI Launcher 更新器', title: '写入、游戏文件或网络错误',
                    dialogTitle: 'RSI Launcher — Error 5009 / 5010 / 5015–5018',
                    dialogMessage: 'The updater could not write a target file, detected a P4K issue, or failed to download files.',
                    cause: 'RSI 将 5009 描述为 I/O 写入问题，5010 为 P4K 文件错误，5015–5018 为网络类错误。它们属于不同故障类型，不能用同一原因解释。',
                    actions: ['5009：核对安装目录是否可写、磁盘是否有空间；确认安全软件没有拦截。', '5010：先用启动器 Verify 检查并修复游戏文件。', '5015–5018：检查 RSI 服务与网络连接后重试；若持续发生，查看 log.log 并提交 Issue Council。'],
                    sourceLabel: 'RSI 错误码 2000 / 50XX 说明',
                    sourceUrl: 'https://support.robertsspaceindustries.com/hc/en-us/articles/22514899089431-Error-2000-or-50XX'
                },
                {
                    type: 'error', code: '3221225477 / 732823385 / 732823393', product: 'Star Citizen game.log', title: '崩溃日志中的访问、显卡或内存代码',
                    dialogTitle: 'Star Citizen has Stopped Running Unexpectedly',
                    dialogMessage: 'Crash codes: 0xC0000005 · 0x2BADFF59 · 0x2BADFF61',
                    cause: '这些数字出现在 game.log，不是启动器弹窗错误。RSI 将它们分别关联到访问冲突、GPU 崩溃和系统内存不足；代码提供线索，但不单独证明根因。',
                    actions: ['崩溃后尽快打开游戏安装目录中的 game.log，查看文件末尾的错误信息。', '0x2BADFF59 可先确认显卡驱动状态；0x2BADFF61 则检查系统和显卡内存占用。', '保留 game.log 与系统信息；持续崩溃时附上日志联系 RSI 支持或 Issue Council。'],
                    sourceLabel: 'RSI 启动器排障：查找 game.log 崩溃码',
                    sourceUrl: 'https://support.robertsspaceindustries.com/hc/en-us/articles/360000161747-Troubleshoot-the-RSI-Launcher'
                },
                {
                    type: 'error', code: '732823392 / 732819469', product: 'Star Citizen game.log', title: '引擎看门狗或致命错误',
                    dialogTitle: 'Star Citizen has Stopped Running Unexpectedly',
                    dialogMessage: 'Crash codes: 0x2BADFF60 · 0x2BADF00D',
                    cause: 'RSI 将其对应为 WATCH_DOG 与 FATAL_ERROR。它们通常是引擎崩溃线索，有时与网络有关，但不能仅凭代码判断根因。',
                    actions: ['崩溃后立即打开安装目录中的 game.log，查看文件末尾及 crash 附近的内容。', '确认游戏已更新；若近期版本多人遇到同类问题，先查看 RSI 服务状态和 Issue Council 已知报告。', '记录复现步骤并附上 game.log 提交 Issue Council 或 RSI 支持。'],
                    sourceLabel: 'RSI 启动器排障：查找 game.log 崩溃码',
                    sourceUrl: 'https://support.robertsspaceindustries.com/hc/en-us/articles/360000161747-Troubleshoot-the-RSI-Launcher'
                },
                {
                    type: 'error', code: '2147483651 / 3489660927', product: 'Star Citizen game.log', title: '程序中断或冻结后关闭',
                    dialogTitle: 'Star Citizen has Stopped Running Unexpectedly',
                    dialogMessage: 'Crash codes: 0x80000003 · 0xCFFFFFFF',
                    cause: 'RSI 将 2147483651 记为 EXCEPTION_BREAKPOINT（0x80000003）；3489660927（0xCFFFFFFF）通常表示程序冻结后被关闭。这些代码本身没有指出具体故障部件。',
                    actions: ['立即保存最新 game.log，并检查文件末尾的错误详情。', '记录关闭前的操作、是否冻结以及当时运行的程序，便于区分偶发退出和可复现崩溃。', '持续发生时将日志和复现步骤提交 RSI 支持或 Issue Council。'],
                    sourceLabel: 'RSI 启动器排障：查找 game.log 崩溃码',
                    sourceUrl: 'https://support.robertsspaceindustries.com/hc/en-us/articles/360000161747-Troubleshoot-the-RSI-Launcher'
                },
                {
                    type: 'error', code: '206 / 207', product: 'Easy Anti-Cheat · game.log', title: '可能与反作弊组件有关',
                    dialogTitle: 'Star Citizen — Easy Anti-Cheat',
                    dialogMessage: 'Easy Anti-Cheat encountered an issue. Check the game log for more information.',
                    cause: '这是日志里的关联提示，不足以单独证明反作弊组件损坏；需结合完整报错文字和发生场景判断。',
                    actions: ['在游戏安装目录的 game.log 中查看代码附近的 EAC 错误详情。', '先通过启动器 Verify 核对游戏文件，再重新启动电脑和 RSI Launcher。', '若仍出现，保留日志并联系 RSI 支持；不要下载来源不明的 EAC 修复文件。'],
                    sourceLabel: 'RSI 启动器排障：game.log 与 Easy Anti-Cheat',
                    sourceUrl: 'https://support.robertsspaceindustries.com/hc/en-us/articles/360000161747-Troubleshoot-the-RSI-Launcher'
                }
            ]
        },
        '社区': {
            title: '社区',
            intro: '星际公民社区以玩家之间的交流与协作为主，常见内容包括：',
            slides: [
                { text: '① 二级市场：玩家间会出现非官方交易信息。这不属于 RSI 官方商店；RSI 提醒玩家不要从二级或灰色市场购买虚拟物品。' },
                { text: '② 玩家约定：玩家在长期交流中形成的习惯和约定；不同舰队、群组的要求可能不同，不等同于 RSI 官方规则。' },
                { text: '③ 舰队与交流：玩家自发组建的舰队、聊天群、频道，以及活动和比赛，方便组队游玩、分享信息和协作。' }
            ]
        },
        '官网': {
            title: '官网',
            intro: '介绍官网三大板块的功能。',
            slides: [
                { text: '购买飞船等各类物品' },
                { text: '获取游戏相关的资讯数据和社区内容，硬件测试以及发送问题工单客服支持等' },
                { text: '管理个人资料数据以及个人机库所拥有的飞船和物品' }
            ]
        },
        '星际公民': {
            title: '星际公民',
            intro: '深入了解游戏本身的内容和玩法。',
            slides: [
                { text: '观看游戏宣传片和开发者直播（Round the Verse）。' },
                { text: '阅读游戏手册（Starmap, Jump Point 杂志）。' },
                { text: '了解游戏核心玩法：飞船战斗、贸易、探索、挖矿等。' },
                { text: '熟悉游戏内货币（UEC, REC）和经济系统。' }
            ],
            warnings: ['游戏内容庞大，需要时间学习。']
        },
        '42中队': {
            title: '42中队',
            intro: '了解42中队的定位和进展。',
            slides: [
                { image: '42中队.avif', text: '42中队是CIG真正的开发目标，星际公民是为42中队筹集资金的项目。' },
                { text: '42中队已经基本完成，进入打磨优化阶段，预计26年发售。' },
                { text: '观看 <a href="https://www.bilibili.com/video/BV1dSyeYkE4w/" target="_blank">42中队实机演示（点击查看）</a>' }
            ]
        },
        '官网功能': {
            title: '官网功能',
            intro: '探索官网提供的各项功能和服务。',
            slides: [
                { image: '官网功能1.avif', text: '<span class="highlight-red">帮助中心（Help Center）（Support）</span>: <span class="highlight-purple">提交问题工单获取官方帮助与查找常见问题解决办法</span>。遇到账号、技术、购买、Bug等各类问题时，可通过官网的 <a href="https://support.robertsspaceindustries.com/hc/en-us" target="_blank">支持（Support）</a> 链接提交工单。' },
                { image: '官网功能2.avif', text: '<span class="highlight-red">光谱（Spectrum）</span>: <span class="highlight-purple">官方社区论坛和玩家交流平台</span>。可在 <a href="https://robertsspaceindustries.com/spectrum/community/SC" target="_blank">Spectrum</a> 中讨论游戏话题。' },
                { image: '官网功能3.avif', text: '<span class="highlight-red">路线图（Roadmap）</span>: <span class="highlight-purple">查看游戏开发进度和未来计划</span>。可在官网 <a href="https://robertsspaceindustries.com/roadmap/release-view" target="_blank">Roadmap</a> 页面了解当前开发中的功能。' },
                { image: '官网功能4.avif', text: '<span class="highlight-red">推荐项目（Referral Program）</span>: <span class="highlight-purple">通过邀请码邀请新玩家获取奖励</span>。在官网个人页面找到自己的专属邀请码，分享给新玩家注册。' },
                { image: '官网功能5.avif', text: '<span class="highlight-red">商店（Store）</span>: <span class="highlight-purple">购买各类虚拟物品的官方商店</span>。可在 <a href="https://robertsspaceindustries.com/en/pledge" target="_blank">商店</a> 中浏览和购买CCU、整船、资格包等商品。' },
                { image: '官网功能6.avif', text: '<span class="highlight-red">订阅（Subscriptions）</span>: <span class="highlight-purple">订阅官方服务获取专属福利</span>。每月可获得时尚小垃圾、PTU测试资格等福利。' },
                { image: '官网功能7.avif', text: '<span class="highlight-red">遥测（Telemetry）</span>: <span class="highlight-purple">记录个人设备游玩帧数及性能表现与游戏数据统计</span>。可在 <a href="https://robertsspaceindustries.com/en/telemetry" target="_blank">遥测页面</a> 查看。' },
                { image: '官网功能8.avif', text: '<span class="highlight-red">通讯链接（Comm-Links）</span>: <span class="highlight-purple">获取最新的游戏资讯和更新信息</span>。可在官网 <a href="https://robertsspaceindustries.com/en/comm-link" target="_blank">新闻</a> 页面查看。' },
                { image: '官网功能9.avif', text: '<span class="highlight-red">社区（Community Hub）</span>: <span class="highlight-purple">参与社区互动和查看社区产出内容</span>。<a href="https://robertsspaceindustries.com/community-hub" target="_blank">社区</a>包含全球玩家的特色帖子与实况直播。' },
                { image: '官网功能10.avif', text: '<span class="highlight-red">欢迎中心（Welcome Hub）</span>: <span class="highlight-purple">官方的游戏内容最初级的指引</span>。<a href="https://robertsspaceindustries.com/en/playstarcitizen" target="_blank">欢迎中心</a>通过列举视频图文等，帮助玩家熟悉操作。' },
                { image: '官网功能11.avif', text: '<span class="highlight-red">星图（StarMap）</span>: <span class="highlight-purple">查看游戏宇宙的星系和星球信息</span>。可在官网 <a href="https://robertsspaceindustries.com/en/starmap" target="_blank">星图</a> 中浏览各个恒星系统。' },
                { image: '官网功能12.avif', text: '<span class="highlight-red">银河系百科全书（galactapedia）</span>: <span class="highlight-purple">官方的数字杂志和深度报道</span>。可在 <a href="https://robertsspaceindustries.com/galactapedia" target="_blank">银河系百科全书</a> 页面查询具体游戏内容。' },
                { image: '官网功能13.avif', text: '<span class="highlight-red">补丁说明（Patch-Notes）</span>: <span class="highlight-purple">查询各版本更新内容和修复</span>。可在官网 <a href="https://robertsspaceindustries.com/en/patch-notes" target="_blank">补丁说明</a> 查看。' },
                { image: '官网功能14.avif', text: '<span class="highlight-red">开发者追踪器（Devtracker）</span>: <span class="highlight-purple">汇集CIG工作人员对于游戏开发规划的问答</span>。可在官网 <a href="https://robertsspaceindustries.com/en/community/devtracker" target="_blank">活动页面</a> 查看。' },
                { image: '官网功能15.avif', text: '<span class="highlight-red">船舶矩阵（Ship Matrix）</span>: <span class="highlight-purple">查看船舶数据并横向对比</span>。可在官网 <a href="https://robertsspaceindustries.com/en/ship-matrix" target="_blank">船舶矩阵</a> 进行比较。' },
                { image: '官网功能16.avif', text: '<span class="highlight-red">议题委员会（Issue Council）</span>: <span class="highlight-purple">玩家上报遇到的bug的平台</span>。可在登录状态下的官网 <a href="https://issue-council.robertsspaceindustries.com" target="_blank">议题委员会</a> 报告Bug。' }
            ]
        },
        '官网个人': {
            title: '官网个人',
            intro: '管理个人资料数据以及个人机库所拥有的飞船和物品。',
            slides: [
                { text: '管理个人资料数据' },
                { text: '查看个人机库所拥有的飞船和物品' },
                { text: '管理账号设置、查看购买历史、管理支付方式' }
            ]
        },
        '个人主页': {
            title: '个人主页',
            intro: '查看和编辑个人资料页面的各项信息。',
            slides: [
                { image: '个人主页.avif', text: '<span class="highlight-purple">【基础信息】</span>头像、所属主要舰队的图标、游戏名、公民档案、社区handle（@臭企鹅）——代表你的唯一标识符，<span class="highlight-red">注册时默认无，有一次免费设置机会，后续改一次需5美元，且不能重名</span>' },
                { text: '<span class="highlight-purple">【三种货币】</span><span class="highlight-blue">商店信用（Store Credit）</span>：用于官网商店消费；<span class="highlight-blue">UEC</span>：游戏正式版货币；<span class="highlight-rainbow">推荐点（REC）</span>：竞技场指挥官货币' },
                { text: '<span class="highlight-purple">【账户管理】</span>我的公民档案 / 账户管理——管理个人资料、检查账单详情并访问您的机库' },
                { text: '<span class="highlight-purple">【组织与舰队】</span>组织 / 所属舰队页面——查看您所在舰队的具体信息' },
                { text: '<span class="highlight-purple">【奖励系统】</span>兑换代码——使用兑换码换取奖励' },
                { text: '<span class="highlight-purple">【推荐与邀请】</span>推荐项目——查看邀请奖励的页面' }
            ],
            action: { text: '进入官网个人主页', url: 'https://robertsspaceindustries.com/en/account' }
        },
        '个人账号': {
            title: '个人账号',
            intro: '管理您的个人账号设置和安全选项。',
            slides: [
                { text: '账号安全：修改邮箱、密码、开启两步验证等' },
                { text: '隐私设置：管理个人资料可见性、好友请求、消息通知偏好' },
                { text: '关联账号：管理Twitch等第三方平台绑定' }
            ],
            action: { text: '进入官网账号设置', url: 'https://robertsspaceindustries.com/en/account/settings' }
        },
        '个人机库': {
            title: '个人机库（Hangar）',
            intro: '查看和管理账号拥有的所有飞船、载具和物品。',
            slides: [
                { text: '查看和管理账号拥有的所有飞船、载具和物品' },
                { text: '查看飞船详情：保险类型、升级路径、赠送/融化/回购操作' },
                { text: '飞船升级：在机库选中飞船，点击Ship Upgrade进入CCU升级页面' }
            ],
            action: { text: '进入官网个人机库', url: 'https://robertsspaceindustries.com/en/account/hangar' }
        },
        '账号设置': {
            title: '账号设置',
            intro: '详细设置您的账号安全与隐私选项。',
            slides: [
                { text: '<span class="highlight-red">邮箱</span>: 修改注册邮箱，需验证新邮箱（初始邮箱权重大，谨慎更换）' },
                { text: '<span class="highlight-red">密码</span>: 修改登录密码，建议使用强密码并定期更换' },
                { text: '<span class="highlight-red">两步验证</span>: 开启双因素认证（推荐），支持APP验证器/FIDO安全密钥等方式' },
                { text: '<span class="highlight-red">隐私与通知</span>: 管理个人资料可见性、好友请求权限、邮件/推送通知偏好' }
            ],
            action: { text: '进入官网账号设置', url: 'https://robertsspaceindustries.com/en/account/settings' }
        },
        '消费账单': {
            title: '消费账单',
            intro: '查看您的购买历史和消费记录。',
            slides: [
                { text: '购买历史：查看所有官网购买的订单记录，包括日期、金额、支付方式' },
                { text: '消费统计：了解信用点余额、消费总额、邀请奖励等财务信息' },
                { text: '退款记录：查看历史退款的订单状态和金额' }
            ],
            action: { text: '进入官网消费账单', url: 'https://robertsspaceindustries.com/en/account/billing' }
        },
        '市场': {
            title: '市场',
            intro: 'RSI 将玩家间第三方交易称为 Grey Market（灰色市场，玩家也常称“黑市”）。官方不授权、不支持也不认可此类交易，并强烈建议玩家不要参与。',
            slides: [
                { text: '<span class="highlight-red">⚠ 高风险提醒：RSI 不授权、不支持也不认可第三方灰色市场交易。通过第三方买卖虚拟物品可能违反 RSI 条款；若涉及欺诈或失窃，物品可能被追回，相关账号也存在被暂停或终止服务的风险。请勿通过第三方市场买卖虚拟物品或账号。</span>' },
                { text: 'RSI 官方说明：第三方交易获得的虚拟物品可能来自欺诈或被盗账号；核实为失窃的 pledge 可能会被追回。若第三方交易失败或涉及未授权方式，RSI 不会代为处理。<a href="https://support.robertsspaceindustries.com/hc/en-us/articles/115013325608-Gifting-FAQs" target="_blank" rel="noopener noreferrer">查看 RSI 礼物 FAQ ↗</a>　<a href="https://robertsspaceindustries.com/en/tos/57" target="_blank" rel="noopener noreferrer">查看 RSI 国际版服务条款 ↗</a>' },
                { text: '社区有买家通过工单求助后，买卖双方账号均被处理的个案反馈。RSI 官方没有公布“提交工单就自动双方封号”的统一规则；具体是否追回物品或处理账号，以官方调查结果为准。' }
            ]
        },
        '村规': {
            title: '村规',
            intro: '这里整理常见的游戏行为风险与社区互助习惯。RSI 会结合证据和具体情节逐案调查；舰队、聊天群等社区也可能有各自的规定。',
            slides: [
                {
                    type: 'community-rule-cards',
                    rules: [
                        {
                            category: '游戏行为风险',
                            title: '不要故意妨碍他人游玩',
                            text: '恶意堵路、堵他人机库，持续跟踪或反复干扰他人正常游玩，可能引来 RSI 调查。遇到此类情况，可保存能看清前后经过的视频，并记下发生时间与玩家 Handle 后向 RSI 支持提交。证据有助官方核实；若认定构成违规，处罚可能从警告到账号暂停不等，是否封禁由官方逐案决定。',
                            sources: [
                                { label: 'RSI 举报玩家不当行为', url: 'https://support.robertsspaceindustries.com/hc/en-us/articles/360008048994-Reporting-Player-Misconduct' },
                                { label: 'RSI 服务条款：行为规范', url: 'https://robertsspaceindustries.com/en/tos' }
                            ]
                        },
                        {
                            category: 'RSI 官方行为规范',
                            title: '尊重其他玩家',
                            text: '避免威胁、持续骚扰、歧视性言论、刷屏、泄露他人个人信息或冒充他人。若行为发生在游戏或 RSI 官方服务中，可整理证据后向 RSI 支持举报；处罚由官方根据情节决定。',
                            sources: [
                                { label: 'RSI 服务条款：行为规范', url: 'https://robertsspaceindustries.com/en/tos' },
                                { label: '举报玩家不当行为', url: 'https://support.robertsspaceindustries.com/hc/en-us/articles/360008048994-Reporting-Player-Misconduct' }
                            ]
                        },
                        {
                            category: 'RSI 官方行为规范',
                            title: '不要作弊或利用漏洞',
                            text: '不要使用外挂、作弊程序或未经授权的修改工具，也不要利用游戏漏洞获取不正当优势。发现疑似违规时，保留相关信息并通过官方渠道反馈，不要自行下载来历不明的“修复工具”。',
                            sources: [
                                { label: 'RSI 服务条款：行为规范', url: 'https://robertsspaceindustries.com/en/tos' }
                            ]
                        },
                        {
                            category: '社区互助约定',
                            title: '新人求助可以从邀请人开始',
                            text: '可以向邀请码提供者或其他玩家询问入门问题，也可以查阅图文、视频教程。是否提供指导由对方自愿决定；邀请码本身不代表强制教学承诺。',
                            sources: []
                        }
                    ],
                    note: 'RSI 对第三方平台（例如 Discord）上的纠纷不一定直接处理；相关骚扰请同时向对应平台或群组管理员举报。舰队和群组的内部规定以其管理员公布的版本为准。',
                    noteSource: { label: 'RSI 关于玩家举报与第三方平台的说明', url: 'https://support.robertsspaceindustries.com/hc/en-us/articles/360008048994-Reporting-Player-Misconduct' }
                }
            ]
        },
        '舰队': {
            title: '舰队',
            intro: '寻找和加入适合自己的玩家舰队。',
            slides: [
                { image: '舰队.avif', text: '在登录状态下的官网<a href="https://robertsspaceindustries.com/en/community/orgs/listing?sort=size_desc&search=&language[]=zh&pagesize=12&page=1&" target="_blank">舰队</a>列表中选择中意的舰队加入' },
                { text: '亦可以在社区平台寻找舰队相关的讨论和推荐（如贴吧/频道等）' },
                { text: '同时可以在各视频网站搜索各个舰队宣传视频来了解不同舰队的特点和氛围，选择适合自己的舰队加入' }
            ]
        },
        '官网购买': {
            title: '官网购买',
            intro: '了解官网商店中可以购买的各种商品类型。',
            slides: [
                { image: '官网购买1.avif', text: '<span class="highlight-red">CCU（舰船升级包）</span>: <span class="highlight-purple">用于升级官网购买/社区赠送/活动奖励等在官网机库入库的飞船</span>。CCU可在登录状态下的官网 <a href="https://robertsspaceindustries.com/en/pledge" target="_blank">商店</a> 中点击导航栏<span class="highlight-rainbow">OTHER（其他）——>Ship Upgrade（舰船升级）</span>购买。' },
                { image: '官网购买2.avif', text: '<span class="highlight-red">WBCCU（省钱舰船升级包）</span>: <span class="highlight-purple">有明显折扣优惠的舰船升级包</span>。WBCCU通常在游戏官方节日时限时放出，可在商店中找到带有<span class="highlight-rainbow">Warbond Edition（战争债券版）</span>标志的进行购买。' },
                { image: '官网购买3.avif', text: '<span class="highlight-red">整船</span>: <span class="highlight-purple">使用现金或信用点购买的舰船</span>。可在登录状态下的官网<a href="https://robertsspaceindustries.com/en/store/pledge/browse/extras/standalone-ships" target="_blank">整船商店</a>直接购买。' },
                { image: '官网购买4.avif', text: '<span class="highlight-red">OC（原始概念船）</span>: <span class="highlight-purple">直接使用现金在舰船首次发售时购买的通常含有LTI(永久保险)的原始概念船</span>。原始概念通常相较正式售卖时附加物品更加丰富。' },
                { image: '官网购买5.avif', text: '<span class="highlight-red">资格包</span>: <span class="highlight-purple">具有星际公民或42中队游戏资格的单船或多船组合包</span>。可在 <a href="https://robertsspaceindustries.com/en/store/pledge/browse/game-packages" target="_blank">游戏包</a> 直接购买。' },
                { image: '官网购买6.avif', text: '<span class="highlight-red">组合包/时尚小垃圾/订阅</span>: <span class="highlight-purple">多艘舰船捆绑包、护甲武器皮肤等物品、订阅服务</span>。可在官网商店各分类中浏览购买。' }
            ]
        },
        '商品介绍': {
            title: '商品介绍',
            intro: '点选商品卡片播放对应的图片与动画讲解。图片是教程素材示例；具体商品、价格和规则以 RSI 当前页面为准。',
            slides: [
                { type: 'product-catalog' }
            ]
        },
        '交易避雷表': {
            title: '交易避雷表',
            intro: '以下内容根据你提供的闲鱼社区避雷图拆成单商家卡片。昵称和反馈按原图整理，来源时间未注明，所有个案均未经本站或 RSI 独立核实。',
            slides: [
                {
                    type: 'merchant-report-cards',
                    warning: '⚠ 社区用户整理 · 非 RSI 官方名单 · 个案未经独立核实。卡片展示的是原图中的社区说法，仅作交易风险线索，不代表已证实事实；请自行核对证据。',
                    reports: [
                        { seller: '大青山', report: '原图反馈“坑蒙拐骗”，并称信用点被找回。' },
                        { seller: '旅途优选（星际公民交易中心）', report: '原图记录“黑卡找回”，未注明具体交易经过。' },
                        { seller: '星际贸易战（壹号造船厂）', report: '原图记录“找回封号”，未注明具体交易经过。' },
                        { seller: 'FLEM（摸鱼的键盘侠）', report: '原图记录“黑卡找回”，未注明具体交易经过。' },
                        { seller: '椰莲星人', report: '原图记录“黑卡找回”。' },
                        { seller: 'Rambler（星际公民LJ）', report: '原图称不愿签合同，并指称标注低折扣、实际售价较高。' },
                        { seller: '上善若水（星际公民小馆）', report: '原图称收号时发生换绑、盗号争议，并指称在群内以退坑名义出物、实际倒卖；原图标注为潜在风险。', meta: ['会员名：x****B', 'QQ：1668631980 / 961019004（希刻劳）', 'IP：河北保定'] },
                        { seller: '琉璃摸湛', report: '原图称卖号后被找回，并备注“应该是小号”。' },
                        { seller: '讨厌鸡蛋（琦子v）', report: '原图记录“黑卡找回信用点”。' },
                        { seller: '金金金151', report: '原图称多次找回信用点。' },
                        { seller: '阿木木77777', report: '原图记录“找回信用点”。' },
                        { seller: '未来日记（fkkkq）', report: '原图称 F7a2 找回后未赔偿。' },
                        { seller: '无聊电玩', report: '原图称信用点被找回，且损失未获赔偿。' },
                        { seller: '祝君遇到BigT是条狗', report: '原图称曾有收船后被找回的争议，并指称其后出号离开；具体情况未附证据。' },
                        { seller: '是成熟蜜桃丸哇', report: '原图称不愿签合同，并要求买家先确认收货再发货。' },
                        { seller: '星际公民（老约翰中医铺）', report: '原图指称盗号并售卖信用点。' },
                        { seller: '星际点数专售', report: '原图称疑似售卖黑号信用点，并标注为潜在风险。' },
                        { seller: '梦是她方晓空', report: '原图称多次发生找回争议，备注涉及黑卡或退款；具体描述不清。' },
                        { seller: '北极星A', report: '原图称发货后另向买家收取 20 元机库日志费用。', meta: ['会员名：阿****8'] },
                        { seller: '不死苍蝇', report: '原图指称盗号卖船，并称礼物后来被找回。', meta: ['会员名：故*****5'] },
                        { seller: 'UEE__Max', report: '原图称因舰船内含收来的 CCU，物品找回后未赔偿，并指称其拒签合同。', meta: ['会员名：x****x'] },
                        { seller: 'Natsuki', report: '原图指称在资格包交易中向新人发送假礼物，之后使用新人账号及游戏币转卖船只；原图标注“疑为黑卡”，未附独立证据。', meta: ['会员名：t****B', 'IP：浙江衢州'] },
                        { seller: '星际公民商店（正猿电玩）', report: '原图称多次发生信用点找回，涉及金额被标注为超过万元。', meta: ['会员名：x****6', 'IP：河南'] },
                        { seller: 'ccc来了', report: '原图指称盗号售卖信用点，之后信用点被找回。', meta: ['IP：上海'] },
                        { seller: '输了炖辅助', report: '原图记录“信用点找回”。' },
                        { seller: 'Limerick', report: '原图称黑卡相关信用点被找回并导致封号，并备注已签合同。', meta: ['IP：爱尔兰'] },
                        { seller: '中间介绍人', report: '原图称其为黑卡交易中间人；该说法未经核实。', meta: ['QQ 昵称：GernOo', 'QQ 号：1083241808'] },
                        { seller: '闪光皮皮虾', report: '原图称卖号后被找回。', meta: ['会员名：h****n', 'IP：天津'] }
                    ],
                    note: '商家昵称和反馈描述按用户提供的图片整理；个案说法未经独立核实。',
                    officialText: 'RSI 不授权、不支持也不认可 Grey Market（灰色市场）交易，并强烈建议玩家不要参与。涉及欺诈或盗窃的物品可能被追回；第三方交易失败或涉及未经授权方式的纠纷，RSI 不代为处理。',
                    sourceUrl: 'https://support.robertsspaceindustries.com/hc/en-us/articles/115013325608-Gifting-FAQs',
                    sourceLabel: 'RSI 礼物常见问题'
                }
            ]
        },
        '购物车入库': {
            title: '购物车入库',
            intro: '官网购物车结算流程详解。',
            slides: [
                { image: '购物车入库1.avif', text: '加入购物车后点击右上角订单弹窗的<span class="highlight-rainbow">checkout（收银台）</span>或头像旁边的<span class="highlight-rainbow">购物车图标</span>跳转到<a href="https://robertsspaceindustries.com/en/store/pledge/cart" target="_blank">购物车结算页面</a>。' },
                { image: '购物车入库2.avif', text: '检查加入购物车的物品是否正确，确认数量和金额无误，点击橙色按钮<span class="highlight-rainbow">继续</span>。如果使用信用点购买，在右侧订单摘要中添加商店积分框内输入想使用的信用点数量或点击MAX。' },
                { image: '购物车入库3.avif', text: '进入地址确认步骤。地址不核查，可以随便填，但确保省份和邮编对的上号。手机号地区和手机号位数对得上号。勾选<span class="highlight-rainbow">我同意服务条款以及隐私政策</span>然后点击<span class="highlight-rainbow">我同意</span>。' },
                { image: '购物车入库4.avif', text: '选择合适的付款方式付款，支持支付宝（有单笔上限）、微信（有单笔上限）、银行卡（支持国内信用卡/借记卡）、PayPal支付。' }
            ]
        },
        '官网退款': {
            title: '官网退款',
            intro: '了解官网退款政策和流程。',
            slides: [
                { image: '官网退款.avif', text: '<span class="highlight-red">退款政策</span>: 官网购买的商品通常在<span class="highlight-rainbow">14天内</span>可以申请退款。<span class="highlight-red">注意</span>: 退款有概率会破坏叠好的舰船路径。通过官网客服支持提交退款工单。' }
            ]
        },
        '礼物领取': {
            title: '礼物领取',
            intro: '按物品最初购入日期区分新旧赠礼流程。规则分界点是 2026-10-30：此前购入的符合条件物品仍走机库转赠；当天及之后购买的礼物要在结账时选择赠送。点击卡片后会弹窗播放对应动画。',
            slides: [
                { type: 'gift-guide' },
                { text: '<span class="highlight-rainbow">邀请点数</span>: 在主页资料页找到自己的邀请码，发送给商家就行了，完成后邀请点数会直接加到账号里，无需兑换。' },
                { text: '<span class="highlight-rainbow">代肝/代抢</span>: 通常需要向他人提供账号密码、多因素验证码或邮箱权限，风险较高，建议自行操作，不要交出账号控制权。' }
            ]
        },
        '礼物发送': {
            title: '礼物发送',
            intro: '赠送流程按物品购入时间区分：2026-10-30 前购入的合资格旧物品仍从 My Hangar 发起赠送；当天及之后购入的物品要在购物车选择作为礼物购买。点击卡片可弹窗播放模拟动画。',
            slides: [
                { type: 'gift-send-guide' }
            ]
        },
        '常用网站': {
            title: '常用网站',
            intro: '按用途整理 RSI 官方信息与玩家社区工具。除标注“RSI 官方”外，其余均为第三方网站；版本、价格、库存和地点数据可能有延迟，重要操作前请以官网或游戏内信息为准。',
            slides: [
                {
                    type: 'website-group', title: '官方信息', sites: [
                        { name: 'RSI 服务状态', url: 'https://status.robertsspaceindustries.com/', kind: 'official', description: '查看 RSI 平台、持续宇宙和竞技指挥官的服务状态；遇到登录或连接问题时，可先确认是否正在维护或发生服务故障。' },
                        { name: 'RSI 官方支持中心', url: 'https://support.robertsspaceindustries.com/hc/en-us', kind: 'official', description: '查找账号、启动器、游戏错误和网络问题的官方排查文章，也可从这里进入技术支持。' }
                    ]
                },
                {
                    type: 'website-group', title: '百科与版本资料', sites: [
                        { name: 'Star Citizen Wiki（英文）', url: 'https://starcitizen.tools/', kind: 'community', description: '社区维护的英文百科，适合查飞船、组件、装备、地点、任务、商品、背景设定和更新资料；页面可区分 LIVE 与 PTU 内容。', note: '非官方资料；涉及当前版本数值时，留意页面标注的游戏版本。' },
                        { name: '星际公民中文百科', url: 'https://citizenwiki.cn/', kind: 'community', description: '中文百科和本地化资料入口，包含游戏名词、已知问题、教程与社区资讯，适合先用中文了解概念。', note: '社区维护；补丁更新后，部分页面可能需要时间同步。' }
                    ]
                },
                {
                    type: 'website-group', title: '舰船配置与升级', sites: [
                        { name: 'Erkul DPS Calculator', url: 'https://erkul.games/calculator', kind: 'community', description: '为舰船搭配武器、护盾等组件，并对比伤害、防御和飞行数据；适合改装前模拟配置。', note: '计算结果用于方案比较，不代表游戏内实战表现。' },
                        { name: 'CCU Game', url: 'https://ccugame.app/', kind: 'community', description: '整理机库与回购项，规划 CCU 升级链和目标舰队，适合比较不同升级路线。', note: '导入 RSI 机库需要浏览器扩展；安装前查看扩展权限和隐私说明，不要向第三方提供账号密码。网站说明提供本地模式。' },
                        { name: 'SC Ships Performances Viewer', url: 'https://www.spviewer.eu/', kind: 'community', description: '查询并对比舰船性能、组件和版本数据，适合购船或改装前横向比较指标。', note: '不同游戏版本的数据可能不同，查看页面当前选择的 LIVE 或 PTU 版本。' }
                    ]
                },
                {
                    type: 'website-group', title: '交易、物品与探索', sites: [
                        { name: 'SC Trade Tools', url: 'https://sc-trade.tools/', kind: 'community', description: '规划贸易路线、查找最佳买家和顺路交易；也提供商品、商店、物品、蓝图与声望奖励查询。', note: '价格和库存依赖玩家报告并可能有延迟；大额贸易前建议在游戏内核实。' },
                        { name: 'CStone Universal Item Finder', url: 'https://finder.cstone.space/', kind: 'community', description: '按装备、武器或舰船组件名称查找可能的购买地点和价格，适合快速定位物品。', note: '商店库存和价格不一定实时；请核对页面数据后再前往游戏内购买。' },
                        { name: 'Cargo Grid Viewer', url: 'https://sc-cargo.space/', kind: 'community', description: '选择舰船并查看货舱格栅，帮助规划货物摆放和装载空间。' },
                        { name: 'VerseGuide', url: 'https://verseguide.com/', kind: 'community', description: '提供 Stanton、Pyro、Nyx 的地点搜索、探索资料、挑战和导航工具，适合查找目的地与探索信息。', note: '地点说明、截图和其他现场资料由玩家社区贡献。' }
                    ]
                },
                {
                    type: 'website-group', title: '制造、采矿与玩家创作', sites: [
                        { name: 'SCM 制造蓝图', url: 'https://scm.flowcld.com/search/blueprint', kind: 'community', description: '中文蓝图查询，可按物品查看制造材料、槽位和属性信息。' },
                        { name: 'SC-Toolbox', url: 'https://sc-toolbox.com/', kind: 'community', description: '综合查询工具，包含制造蓝图、任务、舰船数据库、采矿地点与矿物品质；公开网页工具无需账号。', note: '个人机库、游戏日志等同步功能属于可选账号功能；启用前阅读其隐私说明。' },
                        { name: 'Star Citizen Characters', url: 'https://www.star-citizen-characters.com/', kind: 'community', description: '浏览、搜索和分享玩家制作的角色预设，部分预设可下载为 CHF 文件导入游戏。', note: '内容由玩家上传；导入前确认文件来源可信，上传和点赞需要账号。' }
                    ]
                }
            ]
        }
    };
