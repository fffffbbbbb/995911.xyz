// 用 HTML/CSS 仿制教程截图中的 SC 汉化盒子首页与“汉化管理”页。
// 播放器只移动教学提示和高亮框，不连接汉化工具，也不执行安装操作。

function sceneHome() {
  return '' +
    '<div class="sim-scene" data-scene="home">' +
      '<div class="sim-loc-shell sim-loc-shell-home">' +
        '<header class="sim-loc-titlebar"><span class="sim-loc-appmark">✣</span><b>SC汉化盒子 V2.14.3</b><span class="sim-loc-window-actions">⇩　－　□　×</span></header>' +
        '<div class="sim-loc-home-workspace">' +
          '<nav class="sim-loc-sidenav">' +
            '<span class="sim-loc-nav-item"><i>⌂</i>首页</span>' +
            '<span class="sim-loc-nav-item"><i>▣</i>工具</span>' +
            '<span class="sim-loc-nav-item"><i>◇</i>导航</span>' +
            '<span class="sim-loc-nav-item" id="sim-han-home-settings"><i>⚙</i>设置</span>' +
            '<span class="sim-loc-nav-item"><i>ⓘ</i>关于</span>' +
          '</nav>' +
          '<main class="sim-loc-home-main">' +
            '<section class="sim-loc-shortcuts">' +
              '<div class="sim-loc-shortcut"><b class="sim-shortcut-rsi">RSI</b><span><strong>星际公民官网汉化</strong><small>罗伯茨太空工业公司，万物的起源</small></span><i>›</i></div>' +
              '<div class="sim-loc-shortcut"><b class="sim-shortcut-uex">UEX</b><span><strong>UEX 汉化</strong><small>采矿、精炼、贸易计算器、价格、船舶信息</small></span><i>›</i></div>' +
              '<div class="sim-loc-shortcut"><b class="sim-shortcut-dps">◈</b><span><strong>DPS计算器汉化</strong><small>在线数据，查询伤害数值和配件购买地点</small></span><i>›</i></div>' +
              '<div class="sim-loc-browser-links"><b>外部浏览器拓展：</b><span>◉　◉　◉　◉</span></div>' +
            '</section>' +
            '<div class="sim-loc-home-emblem"><span>✦</span><b>STAR<br>CITIZEN</b></div>' +
            '<aside class="sim-loc-news">' +
              '<div class="sim-loc-news-poster"><small>星际公民 官方周刊 #293</small><strong>物品制作玩法取得进展</strong><b>4.3.1版本开启测试</b><strong>医疗玩法更新</strong><b>货运R飞船开始制作</b></div>' +
              '<div class="sim-loc-news-row">贴｜每周抢先看｜全副武装，强势出击　›</div>' +
              '<div class="sim-loc-news-row">贴｜Live 4.3.1 更新说明　›</div>' +
              '<div class="sim-loc-news-row">贴｜Q&amp;A问答｜RSI 阿波罗　›</div>' +
              '<div class="sim-loc-news-row">贴｜设计简报｜4.3.1 医疗玩法　›</div>' +
              '<div class="sim-loc-news-row">贴｜Alpha 4.3.1　›</div>' +
            '</aside>' +
            '<div class="sim-loc-festival"><span>🔴</span><div><b>火红节 Red Festival</b><small>148天　12:35:30</small></div></div>' +
            '<div class="sim-loc-install-row" id="sim-han-home-path">' +
              '<b>安装位置：</b><div class="sim-loc-path-value">E:\\RSI\\StarCitizen\\LIVE <i>⌄</i></div>' +
              '<button type="button" class="sim-loc-icon-button play">▶</button><button type="button" class="sim-loc-icon-button">▤</button><button type="button" class="sim-loc-icon-button refresh">↻</button>' +
            '</div>' +
            '<div class="sim-loc-scan-status">扫描完毕，找到 1 个有效安装目录</div>' +
            '<section class="sim-loc-home-tiles">' +
              '<button type="button" class="sim-loc-home-tile"><i>▣</i><span><b>一键诊断</b><small>一键诊断星际公民常见问题</small></span><em>›</em></button>' +
              '<button type="button" class="sim-loc-home-tile sim-loc-home-tile-han" id="sim-han-home-manage"><i>文<br>字</i><span><b>汉化管理</b><small>快捷安装汉化资源</small></span><em>›</em></button>' +
              '<button type="button" class="sim-loc-home-tile"><i>⚙</i><span><b>性能优化</b><small>调整引擎配置文件，优化游戏性能</small></span><em>›</em></button>' +
            '</section>' +
          '</main>' +
        '</div>' +
      '</div>' +
    '</div>';
}

function sceneLocalizationManager() {
  return '' +
    '<div class="sim-scene" data-scene="manager">' +
      '<div class="sim-loc-shell sim-loc-shell-manager">' +
        '<header class="sim-manager-header" id="sim-han-manager-head">' +
          '<span class="sim-manager-back">‹</span><b>汉化管理</b><span class="sim-manager-path">E:\\RSI\\StarCitizen\\LIVE</span>' +
          '<span class="sim-manager-language-label">语言：</span><button type="button" class="sim-manager-language">简体中文⌄</button><button type="button" class="sim-manager-refresh">↻</button>' +
        '</header>' +
        '<section class="sim-manager-tools">' +
          '<h3>汉化工具</h3>' +
          '<div class="sim-manager-tool-row">' +
            '<button type="button" id="sim-han-launcher-entry"><i>⊞</i><b>RSI 启动器汉化</b><em>›</em></button>' +
            '<button type="button"><i>♧</i><b>高级汉化</b><em>›</em></button>' +
            '<button type="button"><i>▧</i><b>安装自定义文件</b><em>›</em></button>' +
          '</div>' +
        '</section>' +
        '<section class="sim-manager-game">' +
          '<h3>游戏汉化</h3>' +
          '<div class="sim-manager-enable" id="sim-han-game-toggle"><b>启用（简体中文）：</b><span class="sim-manager-toggle on"><i></i></span></div>' +
          '<div class="sim-manager-installed" id="sim-han-installed-version">' +
            '<span><b>已安装版本：</b>4.2.1(PU)_CN_V1</span><span><b>社区输入法支持：</b>0.0.1</span>' +
            '<button type="button">♧ 汉化反馈</button><button type="button">▤ 卸载汉化</button>' +
          '</div>' +
          '<div class="sim-manager-packages">' +
            '<article class="sim-loc-package-card" id="sim-han-package-full">' +
              '<h4>[汉化组] 简中全汉化</h4><button type="button" class="sim-loc-install-button" id="sim-han-package-install"><i>↓</i> 安装　›</button>' +
              '<p>版本号：4.3.1(PU)_CN_V1.2</p><p>通道：PU</p><p>更新时间：2025-09-19 14:30</p><small>该版本由星际公民汉化组提供，纯中文汉化</small>' +
            '</article>' +
            '<article class="sim-loc-package-card">' +
              '<h4>[汉化组] 简中地点双语版</h4><button type="button" class="sim-loc-install-button"><i>↓</i> 安装　›</button>' +
              '<p>版本号：4.3.1(PU)_CN_SEARCH_V1.2</p><p>通道：PU</p><p>更新时间：2025-09-19 14:30</p><small>保留地点英文对照，便于查找游戏中的星图名称</small>' +
            '</article>' +
            '<article class="sim-loc-package-card">' +
              '<h4>[社区] 简中双语增强汉化</h4><button type="button" class="sim-loc-install-button"><i>↓</i> 安装　›</button>' +
              '<p>版本号：4.3.1(PU)_CNRSUI_V1</p><p>通道：PU</p><p>更新时间：2025-09-19 21:20</p><small>社区制作的双语增强版本</small>' +
            '</article>' +
            '<article class="sim-loc-package-card">' +
              '<h4>[汉化组] 简中半汉化</h4><button type="button" class="sim-loc-install-button"><i>↓</i> 安装　›</button>' +
              '<p>版本号：4.3.1(PU)_CNE_V1.2</p><p>通道：PU</p><p>更新时间：2025-09-19 14:30</p><small>保留部分英文内容的汉化版本</small>' +
            '</article>' +
            '<article class="sim-loc-package-card">' +
              '<h4>[汉化组] 简中双语汉化</h4><button type="button" class="sim-loc-install-button"><i>↓</i> 安装　›</button>' +
              '<p>版本号：4.3.1(PU)_CNEN_V1.2</p><p>通道：PU</p><p>更新时间：2025-09-19 14:30</p><small>中英文并列显示</small>' +
            '</article>' +
            '<article class="sim-loc-package-card">' +
              '<h4>[汉化组] 简中拼音搜索汉化</h4><button type="button" class="sim-loc-install-button"><i>↓</i> 安装　›</button>' +
              '<p>版本号：4.3.1(PU)_CN_PINYIN_V1.2</p><p>通道：PU</p><p>更新时间：2025-09-19 14:30</p><small>支持拼音搜索的汉化方案</small>' +
            '</article>' +
          '</div>' +
        '</section>' +
        '<div class="sim-manager-scrollbar"><i></i></div>' +
      '</div>' +
    '</div>';
}

export const localizationFlow = {
  id: 'localization',
  firstScene: 'home',
  scenes: {
    home: sceneHome,
    manager: sceneLocalizationManager
  },
  steps: [
    {
      scene: 'home', label: '核对游戏安装位置', target: '#sim-han-home-path',
      hint: '先看首页的安装位置是否指向你实际安装的 Star Citizen LIVE 目录。界面中的路径只是示例。', duration: 3400,
      action: { type: 'tag', target: '#sim-han-home-path' }
    },
    {
      scene: 'home', label: '路径异常时修正', target: '#sim-han-home-settings',
      hint: '如果没有扫描到安装位置或路径不对，按截图提示进入左侧“设置”修正，否则汉化可能失败。路径正常时可跳过此步。', duration: 3800,
      action: { type: 'tag', target: '#sim-han-home-settings' }
    },
    {
      scene: 'home', label: '打开汉化管理', target: '#sim-han-home-manage',
      hint: '确认安装位置正确后，点击首页标出的“汉化管理”。', duration: 3000,
      action: { type: 'tag', target: '#sim-han-home-manage' }
    },
    {
      scene: 'manager', label: '进入汉化管理页', target: '#sim-han-manager-head',
      hint: '进入后先核对顶部的游戏目录和语言。语言按需要选择简体中文；刷新按钮可重新读取状态。', duration: 3400,
      action: { type: 'tag', target: '#sim-han-manager-head' }
    },
    {
      scene: 'manager', label: '启动器汉化入口', target: '#sim-han-launcher-entry',
      hint: '顶部“RSI 启动器汉化”是启动器汉化入口。需要汉化启动器时使用它；游戏本体汉化继续看下方区域。', duration: 3400,
      action: { type: 'tag', target: '#sim-han-launcher-entry' }
    },
    {
      scene: 'manager', label: '确认游戏汉化开关', target: '#sim-han-game-toggle',
      hint: '在“游戏汉化”区域确认简体中文开关已启用。截图中的开关处于开启状态。', duration: 3200,
      action: { type: 'tag', target: '#sim-han-game-toggle' }
    },
    {
      scene: 'manager', label: '选择社区汉化版本', target: '#sim-han-package-full',
      hint: '列表中有不同方案，例如“简中全汉化”和“简中地点双语版”。看清汉化名称、游戏版本和通道，再按自己的偏好选择。', duration: 4200,
      action: { type: 'tag', target: '#sim-han-package-full' }
    },
    {
      scene: 'manager', label: '安装所选汉化包', target: '#sim-han-package-install',
      hint: '点击所选卡片右侧的“安装”，然后等待汉化盒子提示完成。演示只高亮步骤，不会执行真实安装。', duration: 3800,
      actions: [
        { type: 'tag', target: '#sim-han-package-install' },
        { type: 'press', target: '#sim-han-package-install' }
      ]
    },
    {
      scene: 'manager', label: '核对已安装版本', target: '#sim-han-installed-version',
      hint: '安装后在这里确认显示的版本。游戏更新后，先检查汉化包是否适配当前版本，再决定是否更新汉化。', duration: 3800,
      action: { type: 'tag', target: '#sim-han-installed-version' }
    }
  ]
};
