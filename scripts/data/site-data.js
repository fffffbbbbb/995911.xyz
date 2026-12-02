    // =====================================================================
    // DATA
    // =====================================================================
    const taskCarouselImages = {
        '注册账号': ['注册账号1.avif', '注册账号2.avif'],
        '购买资格包': ['购买资格包1.avif','购买资格包2.avif'],
        '汉化': ['汉化1.avif', '汉化2.avif'],
        '42中队': ['42中队.avif'],
        '舰队': ['舰队.avif'],
        '官网购买': ['官网购买1.avif', '官网购买2.avif', '官网购买3.avif', '官网购买4.avif', '官网购买5.avif', '官网购买6.avif'],
        '官网功能': ['官网功能1.avif','官网功能2.avif','官网功能3.avif','官网功能4.avif','官网功能5.avif','官网功能6.avif','官网功能7.avif','官网功能8.avif','官网功能9.avif','官网功能10.avif','官网功能11.avif','官网功能12.avif','官网功能13.avif','官网功能14.avif','官网功能15.avif','官网功能16.avif','官网功能17.avif','官网功能18.avif','官网功能19.avif','官网功能20.avif'],
        '商家避雷表': ['商家避雷表.avif'],
        '商品介绍': ['商品介绍1.avif','商品介绍2.avif','商品介绍3.avif','商品介绍4.avif','商品介绍5.avif','商品介绍6.avif','商品介绍7.avif','商品介绍8.avif','商品介绍9.avif','商品介绍10.avif'],
        '购物车入库': ['购物车入库1.avif','购物车入库2.avif','购物车入库3.avif','购物车入库4.avif'],
        '个人主页': ['个人主页.avif'],
        '官网退款': ['官网退款.avif'],
        '礼物领取': ['礼物领取.avif'],
    };

    const shipIdToNameMap = {
        1:'极光 ES',
        3:'极光 LX',
        4:'极光 MR',
        5:'极光 CL',
        7:'300i',
        8:'315p',
        9:'325a',
        10:'350r',
        11:'大黄蜂 F7C Mk I',
        13:'大黄蜂幽灵 F7C-S Mk I',
        14:'大黄蜂追踪者 F7C-R Mk I',
        15:'超级大黄蜂 F7C-M Mk I',
        16:'自由枪骑兵',
        22:'M50',
        24:'毛虫',
        26:'死镰',
        28:'P-伊德里斯 P',
        31:'自由枪骑兵 DUR',
        32:'自由枪骑兵 MAX',
        33:'自由枪骑兵 MIS',
        35:'卡图',
        36:'巴商',
        41:'货C',
        45:'仙女座',
        46:'金牛座',
        47:'天鹰座',
        49:'凤凰座',
        51:'回收者',
        55:'890跃动',
        56:'黑弯刀',
        57:'红弯刀',
        58:'蓝弯刀',
        59:'救赎',
        60:'短剑',
        61:'信使',
        62:'克拉克',
        64:'角斗士',
        65:'野马阿尔法',
        66:'野马贝塔',
        67:'野马伽马',
        69:'野马德尔塔',
        70:'野马欧米伽',
        71:'猎户座',
        75:'先锋典狱长',
        84:'货A',
        85:'货B',
        86:'货D',
        87:'货E',
        88:'民油',
        89:'军油',
        90:'信使 Kore',
        91:'创世纪',
        92:'P-52 梅林',
        93:'长刀',
        95:'先锋先驱',
        96:'先锋哨兵',
        97:'奋进',
        98:'军刀',
        99:'圣盾 报复',
        100:'复仇追猎',
        101:'复仇术士',
        102:'复仇泰坦',
        103:'坩埚',
        104:'P-72 阿基米德',
        105:'信使 Mako',
        106:'信使 Sen',
        107:'信使 Tana',
        108:'刀锋',
        109:'勘探者',
        110:'掠夺者',
        111:'黄蜻蜓',
        112:'黑蜻蜓',
        113:'MPUV 载人',
        114:'MPUV 货运',
        115:'水龟',
        116:'北极星',
        117:'徘徊者',
        120:'军刀彗星',
        121:'短剑勇士',
        122:'大黄蜂野火 F7C Mk I',
        123:'85X',
        124:'复仇变节',
        125:'毛虫海盗',
        126:'剃刀',
        127:'先锋重装',
        128:'飓风',
        129:'巴卫',
        130:'日蚀',
        131:'Nox',
        132:'Nox Kue',
        134:'旋风',
        135:'旋风 TR',
        136:'旋风 RC',
        137:'旋风 RN',
        138:'旋风 AA',
        139:'大熊座',
        140:'600i 旅游',
        141:'600i 探索',
        143:'X1',
        145:'X1 竞速',
        147:'X1 武装',
        149:'开拓',
        150:'小鹰',
        151:'锤头鲨',
        154:'新星',
        155:'火神',
        156:'凤凰座 翡翠',
        157:'剃刀 EX',
        158:'剃刀 LX',
        159:'100i',
        160:'125a',
        161:'135c',
        162:'C2',
        163:'M2',
        164:'A2',
        165:'秃鹫',
        166:'阿波罗 分诊',
        167:'阿波罗 医疗',
        168:'水星',
        169:'女武神',
        171:'女武神解放者',
        172:'野马维和者',
        173:'箭头',
        174:'桑托起亚',
        176:'SRV',
        177:'超黄寻心者 F7C-M Mk I',
        178:'海盗船',
        179:'大熊座 翡翠',
        180:'游骑兵 RC',
        181:'游骑兵 TR',
        182:'游骑兵 CV',
        183:'弩炮',
        184:'弩炮雪盲',
        185:'弩炮沙丘',
        186:'鹦鹉螺',
        187:'鹦鹉螺夏至版',
        188:'海盗短剑',
        189:'螳螂',
        192:'C8X 双鱼座 远征',
        193:'黑色弯刀最佳展览版',
        194:'毛虫最佳展览版',
        195:'锤头鲨最佳展览版',
        196:'回收者最佳展览版',
        198:'战神 地狱',
        200:'战神 离子',
        201:'鼹鼠',
        202:'鼹鼠 炭黑',
        203:'鼹鼠 岩白',
        204:'克拉克（双鱼）版',
        205:'克拉克远征（双鱼）版',
        206:'克拉克远征',
        207:'P-72 阿基米德翡翠',
        208:'G12',
        209:'G12r',
        210:'G12a',
        211:'利爪',
        212:'利爪 伯劳鸟',
        214:'ROC',
        216:'游牧',
        217:'英仙座',
        218:'旋风 MT',
        219:'ROS DS',
        221:'天蝎座',
        222:'锐伦',
        223:'400i',
        224:'解放者',
        225:'斯巴达',
        226:'木筏',
        227:'奥德赛',
        228:'钢弯刀',
        229:'悬浮驷',
        230:'无垠',
        231:'骡子',
        232:'军团兵',
        233:'百夫长',
        234:'C1',
        237:'A1',
        239:'E1',
        240:'STV',
        241:'C8R 双鱼座',
        242:'小刀',
        243:'天蝎座 蝎心',
        244:'银河',
        245:'山猫',
        246:'狂怒',
        248:'狂怒 MX',
        249:'风暴',
        250:'狂怒 LX',
        251:'宙斯 Mk II ES',
        256:'宙斯 Mk II MR',
        257:'宙斯 Mk II CL',
        259:'小刀 侦察',
        260:'阿拉斯塔',
        261:'风暴 AA',
        262:'阿拉斯塔',
        263:'风暴 AA',
        265:'速伦',
        266:'小刀 漫步',
        267:'军刀 火鸟',
        268:'MPUV 拖车',
        270:'大黄蜂 F7C Mk II',
        271:'脉冲',
        272:'脉冲 LX',
        273:'大熊 医疗',
        274:'铁甲',
        275:'铁甲突袭',
        276:'军刀游隼',
        277:'ATLS',
        278:'星际枪骑兵 MAX',
        279:'星际枪骑兵 TAC',
        281:'CSV-SM',
        282:'帕拉丁',
        283:'水龟医疗',
        284:'F7C-R追踪者MK2',
        285:'F7C-S幽灵MK2',
        286:'未来守护者',
        287:'未来守护者 QI',
        288:'机遇',
        293:'超级大黄蜂mk2',
        295:'德雷克魔像',
        298:'守护者 MX',
        299:'阿斯加德',
        300:'徘徊多功能',
        301:'流星',
        302:'L21狼',
        303:'毒刺',
        304: '锈刀',
        305: '阿尔法狼L22',
        308: '快帆',
        310: '赫尔墨斯',
        311: '飞蛾',
        315: 'M80',
        316: '蒂伯龙',
        320: '特洛伊',
        322: '刺鳐',
        325: '半人马座',
        328: '黄貂鱼',
        329: '掠夺者',
        330: '混元'
    };

    // =====================================================================
    // TREE STRUCTURE
    // =====================================================================
    const treeData = [
        {
            name: '注册账号', id: '注册账号', children: [
                {
                    name: '购买资格包', id: '购买资格包', children: [
                        { name: '汉化', id: '汉化' },
                        { name: '常见错误码', id: '常见错误码' },
                        { name: '常用网站', id: '常用网站' },
                        {
                            name: '准备启动器', id: '准备启动器', children: [
                                {
                                    name: '社区', id: '社区', children: [
                                        {
                                            name: '市场', id: '市场', children: [
                                                { name: '商品介绍', id: '商品介绍', children: [
                                                    { name: '礼物领取', id: '礼物领取' }
                                                ] },
                                                { name: '商家避雷表', id: '商家避雷表' }
                                            ]
                                        },
                                        { name: '村规', id: '村规' },
                                        { name: '舰队', id: '舰队' }
                                    ]
                                },
                                { name: '星际公民', id: '星际公民' },
                                { name: '42中队', id: '42中队' },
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
                                }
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
    const taskContent = {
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
            action: { text: '下载启动器', url: 'https://install.robertsspaceindustries.com/rel/2/RSI%20Launcher-Setup-2.3.1.exe' }
        },
        '汉化': {
            title: '汉化',
            intro: '使用汉化补丁让游戏界面和文字显示为中文。',
            slides: [
                { image: '汉化1.avif', text: '新手推荐选择汉化组官网的&lt;sc汉化盒子&gt;来完成启动器和游戏本体的汉化。' },
                { image: '汉化2.avif', text: '如果网站抽风，直接在系统的微软商店里下载汉化工具即可。' }
            ],
            action: { text: '汉化组官网', url: 'https://citizenwiki.cn/Localization' }
        },
        '常见错误码': {
            title: '常见错误码',
            intro: '查询星际公民常见错误码及其解决方法。',
            slides: [
                { text: '<span class="highlight-red" style="font-size:18px;">⚠ 免责声明：</span>以下错误码信息由玩家社区整理，仅供参考。解决方法可能因游戏版本更新而发生变化，如遇问题建议优先查阅 <a href="https://robertsspaceindustries.com/en/telemetry" target="_blank" style="color:#4CAF50;">RSI 官网</a> 或 <a href="https://support.robertsspaceindustries.com/hc/en-us" target="_blank" style="color:#4CAF50;">官方支持中心</a> 获取最新信息。<br><br>' },
                { text: '<span class="highlight-red">错误码 10001 / 10002</span> — <span class="highlight-purple">网络连接超时</span>。检查网络连接，尝试重启路由器或使用加速器。如果持续出现，可能是服务器端问题，查看 RSI 官网状态。' },
                { text: '<span class="highlight-red">错误码 10004</span> — <span class="highlight-purple">令牌验证失败</span>。退出启动器，删除 %AppData%\\RSI Launcher 目录下的 cookies 文件，重新登录。' },
                { text: '<span class="highlight-red">错误码 10005</span> — <span class="highlight-purple">服务器拒绝连接</span>。启动器或游戏版本可能过旧，完全退出后重新打开启动器更新至最新版本。' },
                { text: '<span class="highlight-red">错误码 15003 / 15004</span> — <span class="highlight-purple">账号认证失败</span>。退出启动器，清除登录缓存后重新输入账号密码登录。' },
                { text: '<span class="highlight-red">错误码 16000 / 16001 / 16003</span> — <span class="highlight-purple">启动器更新失败</span>。完全退出启动器，结束后台 RSI Launcher 进程，以管理员身份重新运行启动器。' },
                { text: '<span class="highlight-red">错误码 16008</span> — <span class="highlight-purple">启动器组件损坏</span>。卸载 RSI Launcher，重新从官网下载安装最新版启动器。' },
                { text: '<span class="highlight-red">错误码 19000</span> — <span class="highlight-purple">Easy Anti-Cheat (EAC) 加载失败</span>。以管理员身份运行启动器，检查杀毒软件是否拦截 EAC，尝试关闭杀软或添加 EAC 到白名单。' },
                { text: '<span class="highlight-red">错误码 19001 / 20005</span> — <span class="highlight-purple">游戏文件损坏或缺失</span>。在启动器设置中点击 "Verify" 验证游戏文件完整性，等待自动修复。' },
                { text: '<span class="highlight-red">错误码 20006 / 20007</span> — <span class="highlight-purple">着色器缓存损坏</span>。删除 %LocalAppData%\\Star Citizen\\shaders 文件夹，重新启动游戏。' },
                { text: '<span class="highlight-red">错误码 20010 / 30000</span> — <span class="highlight-purple">显卡/驱动兼容问题</span>。更新显卡驱动至最新版本，检查显卡是否达到最低配置要求（最低 GTX 1060 / RX 580）。' },
                { text: '<span class="highlight-red">错误码 30001 / 30002</span> — <span class="highlight-purple">内存不足</span>。星际公民推荐 32GB 内存，至少需 16GB。关闭后台其他程序，检查虚拟内存设置（建议 1.5 倍物理内存）。' },
                { text: '<span class="highlight-red">错误码 40000 / 40001</span> — <span class="highlight-purple">PTU 版本访问受限</span>。确认您是否拥有 PTU 访问权限（订阅/活跃账号），检查启动器登录通道是否已切换至 PTU。' },
                { text: '<span class="highlight-red">错误 CODE 2 / CODE 3</span> — <span class="highlight-purple">游戏崩溃</span>。检查游戏日志文件（%USERPROFILE%\\AppData\\Local\\Star Citizen\\game.log），根据最后几行错误信息排查具体原因。' },
                { text: '<span class="highlight-red">无限加载/卡在加载界面</span> — <span class="highlight-purple">服务器排队或连接问题</span>。等待 2-3 分钟后强制退出，切到启动器设置中点击 "Verify" 验证后重进。可尝试切换服务器区域（EU/US/ASIA）。' }
            ]
        },
        '社区': {
            title: '社区',
            intro: '了解星际公民的玩家社区生态。',
            slides: [
                { text: '社区主要涉及三大板块➊：玩家间自发组织的游戏交易的二级市场' },
                { text: '➋玩家间通过长时间游戏实践总结的约定俗成的一些规则' },
                { text: '➌玩家间自发组织的舰队/聊天群/频道/比赛等交流' }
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
            intro: '了解星际公民二级交易市场的注意事项。',
            slides: [
                { text: '<span class="highlight-red">市场有风险！市场有风险！市场有风险！不要买金！</span>' },
                { text: '国内的星际公民二级市场规模较大的是<span class="highlight-red">咸鱼</span>（淘宝和贴吧也有，占比较少）' },
                { text: '<a href="https://www.goofish.com/search?q=%E6%98%9F%E9%99%85%E5%85%AC%E6%B0%91ccu" target="_blank">咸鱼星际公民市场示例（点击查看/仅做示例，无引导，注意甄别，防止被骗）</a>' }
            ]
        },
        '村规': {
            title: '村规',
            intro: '玩家社区约定俗成的规则。',
            slides: [
                { text: '<span class="highlight-rainbow">禁止在游戏内刷屏，发布政治/种族歧视/外挂/现金交易等相关信息，禁止堵星门或他人机库，以上行为可能会被他人报送客服从而对账号实施封禁</span>' },
                { text: '<span class="highlight-rainbow">禁止发布或买卖AUEC相关内容，可能会被他人报送客服从而对账号实施封禁</span>' },
                { text: '<span class="highlight-rainbow">由于目前官方新手引导缺失，一般情况下，新手可以从他所填的邀请码所属人处寻求游戏游玩教程（类似于该网站，其他形式还有:图文/系列视频/手把手教等，但此项村规约束力较弱，并非强制）</span>' }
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
            intro: '了解星际公民社区交易中常见的商品术语。',
            slides: [
                { image: '商品介绍1.avif', text: '<span class="highlight-red">CCU（舰船升级包）</span>: <span class="highlight-purple">除涨价外大多数情况无任何折扣的用于升级官网机库入库飞船的升级包</span>。可在商店中点击<span class="highlight-rainbow">OTHER（其他）——>Ship Upgrade（舰船升级）</span>购买。' },
                { image: '商品介绍2.avif', text: '<span class="highlight-red">WBCCU（省钱舰船升级包）</span>: <span class="highlight-purple">有明显折扣优惠的用于升级官网机库入库飞船的省钱升级包</span>。WBCCU通常在游戏官方节日时限时放出，选择<span class="highlight-rainbow">Warbond Edition（战争债券版）</span>进行购买。' },
                { image: '商品介绍3.avif', text: '<span class="highlight-red">链子</span>: <span class="highlight-purple">多个CCU或WBCCU组成的连续的升级组合</span>。部分链子可能不完全完美，可能需要现金和信用点的组合来完成升级。' },
                { image: '商品介绍4.avif', text: '<span class="highlight-red">CCU\'d / 直升机</span>: CCU\'d是使用多个连续CCU升级到的目标整船；直升机是直接现金无折扣购买的单个CCU升级到的目标整船。' },
                { image: '商品介绍5.avif', text: '<span class="highlight-red">信用点</span>: <span class="highlight-purple">可用于官网商店1：1等值抵扣美元进行消费的商店点数</span>。溶解购买的商品可转化为信用点，但不支持购买WBCCU。' },
                { image: '商品介绍6.avif', text: '<span class="highlight-red">资格包/组合包</span>: 资格包具有游戏资格的单船或多船组合包；组合包为多艘舰船捆绑售卖的舰船包，内舰船可单独升级但不可单独融化。' },
                { image: '商品介绍7.avif', text: '<span class="highlight-red">时尚小垃圾/邀请点数</span>: 包含护甲、武器、装饰、皮肤等物品。邀请点数通过新账号填写邀请码并消费40美元获得。' },
                { image: '商品介绍8.avif', text: '<span class="highlight-red">任务代肝/代抢</span>: 需要给他人账号和密码上号，有较高风险，推荐自行完成。' },
                { image: '商品介绍9.avif', text: '<span class="highlight-red">AUEC</span>: <span class="highlight-red">星际公民官方和玩家社区严禁交易的游戏内货币。市场上所有AUEC都是违规售卖，且绝大多数AUEC是由脚本/工作室/外挂等非正常渠道获取的"黑金"，购买大概率封号，切勿购买任何AUEC！</span>' },
                { image: '商品介绍10.avif', text: '<span class="highlight-red">OC</span>: <span class="highlight-purple">直接使用现金在舰船首次发售时购买的通常含有LTI(永久保险)的原始概念船</span>。原始概念相较正式售卖时附加物品更加丰富。' }
            ]
        },
        '商家避雷表': {
            title: '商家避雷表',
            intro: '注意防范市场中的骗局。',
            slides: [
                { image: '商家避雷表.avif', text: '星际公民市场骗局不少，擦亮眼睛。好多骗子会秽土转生，注意甄别。' }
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
            intro: '了解如何领取他人赠送的游戏物品。',
            slides: [
                { image: '礼物领取.avif', text: '<span class="highlight-rainbow">WBCCU/CCU/整船/资格包/组合包/时尚小垃圾</span>: 购买后只向商家提供注册星际公民账号的邮箱即可。随后查看邮箱中标题为Roberts Space Industries - Gift Received的邮件，点击蓝色的Redeem Gift（兑换礼物）按钮后登录账号即可收到礼物。' },
                { text: '<span class="highlight-rainbow">邀请点数</span>: 在主页资料页找到自己的邀请码，发送给商家就行了，完成后邀请点数会直接加到账号里，无需兑换。' },
                { text: '<span class="highlight-rainbow">代肝/代抢</span>: 需要给与对方账号密码以及验证码等相关信息上号，风险较高，推荐自行完成。' }
            ]
        },
        '常用网站': {
            title: '常用网站',
            intro: '收集整理国内外大神写的星际公民玩家常用的工具和资源网站（点击跳转）（好人一生平安.jpg）。',
            slides: [
                { text: '<span class="highlight-red">Wiki</span>: <a href="https://starcitizen.tools/" target="_blank">Wiki</a>或<a href="https://citizenwiki.cn/" target="_blank">中文Wiki</a> — 星际公民非官方百科' },
                { text: '<span class="highlight-red">计算装配</span>: <a href="https://www.erkul.games/live/calculator" target="_blank">DPScalculator</a> — 飞船配装模拟器/DPS计算器' },
                { text: '<span class="highlight-red">升级规划</span>: <a href="https://ccugame.app" target="_blank">ccugame</a> — CCU升级链规划工具' },
                { text: '<span class="highlight-red">舰船数据</span>: <a href="https://www.spviewer.eu" target="_blank">spviewer</a> — 全舰船性能参数/蓝图数据查询对比' },
                { text: '<span class="highlight-red">蓝图</span>: <a href="https://scm.flowcld.com/tools/blueprint" target="_blank">蓝图</a> — 蓝图制造查询' },
                { text: '<span class="highlight-red">跑商规划计算</span>: <a href="https://sc-trade.tools" target="_blank">trade</a> — 贸易路线规划与利润计算' },
                { text: '<span class="highlight-red">货舱规划</span>: <a href="https://sc-cargo.space" target="_blank">sc-cargo</a> — 货舱可视化布局规划' },
                { text: '<span class="highlight-red">查找物品</span>: <a href="https://finder.cstone.space" target="_blank">finder</a> — 全物品位置查找器' },
                { text: '<span class="highlight-red">路线导航</span>: <a href="https://verseguide.com" target="_blank">verseguide</a> — 全星球/空间站导航与路线规划' },
                { text: '<span class="highlight-red">挖矿</span>: <a href="https://regolith.rocks/" target="_blank">gallog.co</a> — 查询挖矿相关的矿物分布/价格/挖矿效率等数据' },
                { text: '<span class="highlight-red">捏脸</span>: <a href="https://www.star-citizen-characters.com/" target="_blank">捏脸</a> — 星际公民公共捏脸共享平台' }
            ]
        }
    };

