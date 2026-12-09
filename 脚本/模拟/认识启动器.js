// RSI 启动器界面的教学重绘与分步说明。
// 这里只生成静态模拟界面，不连接 RSI、不接收账号信息，也不执行安装或更新。

function launcherTopbar(prefix) {
  return `
    <header class="sim-launcher-topbar" id="sim-launcher-${prefix}-topbar">
      <div class="sim-launcher-brand-wrap">
        <div class="sim-launcher-brand-mark">RSI<sup>®</sup></div><i class="sim-launcher-brand-caret"></i>
      </div>
      <div class="sim-panel sim-launcher-account-menu" id="sim-launcher-${prefix}-account-menu">
        <div class="sim-launcher-menu-item is-current" id="sim-launcher-${prefix}-menu-settings">Settings</div>
        <div class="sim-launcher-menu-item">Get Help <i>↗</i></div>
        <div class="sim-launcher-menu-item">Spectrum <i>↗</i></div>
        <div class="sim-launcher-menu-item">Issue Council <i>↗</i></div>
        <div class="sim-launcher-menu-item">Exit the app</div>
      </div>
      <div class="sim-launcher-audio" aria-hidden="true"><span>◖</span><i><b></b></i></div>
      <div class="sim-launcher-topbar-right">
        <div class="sim-launcher-service"><i>ⓘ</i> RSI Status</div>
        <div class="sim-launcher-avatar" aria-label="教学账号头像"><span>✦</span><i></i></div>
        <div class="sim-launcher-window-controls"><span>−</span><span>×</span></div>
      </div>
    </header>`;
}

function sceneLauncher() {
  return `
    <div class="sim-scene sim-launcher-scene" data-scene="launcher">
      <div class="sim-launcher-shell" id="sim-launcher-window">
        ${launcherTopbar('home')}

        <div class="sim-launcher-app">
          <nav class="sim-launcher-sidebar" aria-label="模拟启动器导航">
            <b class="sim-launcher-rail-label">GAME</b>
            <div class="sim-launcher-game-nav is-current" id="sim-launcher-library" aria-label="游戏库">
              <i class="sim-launcher-compass"><span></span></i>
            </div>
          </nav>

          <main class="sim-launcher-main">
            <section class="sim-launcher-hero" aria-label="Star Citizen 主视觉">
              <div class="sim-launcher-space" aria-hidden="true">
                <i class="sim-launcher-planet"></i>
                <i class="sim-launcher-rock sim-launcher-rock--left"></i>
                <i class="sim-launcher-rock sim-launcher-rock--mid"></i>
                <i class="sim-launcher-rock sim-launcher-rock--right"></i>
                <i class="sim-launcher-station"></i>
                <i class="sim-launcher-scout"></i>
              </div>
              <div class="sim-launcher-wordmark" aria-label="Star Citizen">
                <span class="sim-launcher-word-line"></span>
                <b>STAR</b><i class="sim-launcher-word-crest"><span></span></i><b>CITIZEN<sup>®</sup></b>
                <span class="sim-launcher-word-line"></span>
              </div>
            </section>

            <section class="sim-launcher-dashboard" aria-label="启动器首页内容">
              <div class="sim-launcher-dashboard-head">
                <h2>Get into the<br>Star Citizen Universe</h2>
                <nav class="sim-launcher-tabs" aria-label="社区内容分类">
                  <span class="is-current">Community</span><span>New Citizens</span><span>Comm-Links</span><span>Patch Notes</span>
                </nav>
              </div>

              <div class="sim-launcher-dashboard-grid">
                <section class="sim-launcher-controls" aria-label="游戏启动控制">
                  <div class="sim-launcher-environment-label">Game Environment</div>
                  <div class="sim-launcher-channel-wrap">
                    <div class="sim-launcher-channel-row" id="sim-launcher-channel" aria-label="当前游戏通道 LIVE">
                      <span><b>LIVE</b><small>当前正式通道 · 版本随更新变化</small></span><i>⌄</i>
                    </div>
                    <button class="sim-launcher-settings-button" id="sim-launcher-settings-button" type="button" aria-label="设置">⚙</button>
                    <div class="sim-panel sim-launcher-channel-menu" id="sim-launcher-channel-menu">
                      <div class="sim-launcher-channel-option is-selected"><b>LIVE</b><span>当前正式游戏版本</span><i>✓</i></div>
                      <div class="sim-launcher-channel-option"><b>PTU</b><span>公开测试版本 · 需以当期开放条件为准</span></div>
                      <p>测试通道是否可用、账号是否有权限，以 RSI 当期公告和启动器显示为准。</p>
                    </div>
                  </div>
                  <div class="sim-launcher-primary-action" id="sim-launcher-action"><i>▷</i> LAUNCH GAME</div>
                  <small class="sim-launcher-action-note">首次安装时，此处会显示安装或更新。</small>
                </section>

                <div class="sim-launcher-stories">
                  <article class="sim-launcher-story sim-launcher-story--battle">
                    <div class="sim-launcher-story-copy"><h3>Alpha Update:<br>Vanduul Incursion</h3><p>Vanduul forces are invading Nyx. InterSec Defense Solutions needs your help.</p><b>↗ Nyx Needs You</b></div>
                    <div class="sim-launcher-story-art" aria-hidden="true"><i></i><i></i><i></i></div>
                  </article>
                  <article class="sim-launcher-story sim-launcher-story--survey">
                    <div class="sim-launcher-story-copy"><h3>Star Citizen<br>Social Survey</h3><p>Help shape how you communicate, connect, and coordinate throughout the 'verse.</p><b>↗ Survey Form</b></div>
                    <div class="sim-launcher-story-art" aria-hidden="true"><i></i><i></i><i></i></div>
                  </article>
                  <article class="sim-launcher-story sim-launcher-story--community">
                    <div class="sim-launcher-story-copy"><h3>Explore<br>Community<br>Content</h3><p>Browse and share stories, follow creators, and build your own corner of the 'verse.</p><b>↗ Community Hub</b></div>
                    <div class="sim-launcher-story-art" aria-hidden="true"><i></i><i></i><i></i></div>
                  </article>
                </div>
              </div>
            </section>

          </main>
          <aside class="sim-launcher-guides" aria-label="指南">
            <b>GUIDES</b><span>♟ 807</span>
          </aside>
        </div>
        <footer class="sim-launcher-footer"><span>界面重绘 · 非 RSI 官方界面</span><span>模拟内容不会执行真实操作</span></footer>
      </div>
    </div>`;
}

function sceneLauncherLogin() {
  return `
    <div class="sim-scene sim-launcher-scene" data-scene="launcher-login">
      <div class="sim-launcher-shell sim-launcher-shell--login">
        ${launcherTopbar('login')}
        <main class="sim-launcher-login-page">
          <section class="sim-launcher-login-brand" aria-label="RSI 标志">
            <div class="sim-launcher-login-logo">RSI<sup>®</sup></div>
            <span>ROBERTS SPACE INDUSTRIES</span>
          </section>
          <section class="sim-launcher-login-form" id="sim-launcher-login-form" aria-label="RSI Launcher 登录示意">
            <h2>Sign in to the RSI Launcher</h2>
            <div class="sim-launcher-login-field" aria-label="邮箱或 Login ID 示例">Email</div>
            <div class="sim-launcher-login-field" aria-label="密码输入示意">Password <i>◉</i></div>
            <div class="sim-launcher-login-options"><span>□　Remember me</span><u>Forgot password?</u></div>
            <div class="sim-launcher-login-providers" role="img" aria-label="Google、Twitch、Steam 登录图标示意">
              <span class="sim-launcher-login-provider" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.78-.07-1.53-.2-2.25H12v4.26h6.44a5.5 5.5 0 0 1-2.39 3.61v2.77h3.87c2.26-2.08 3.57-5.14 3.57-8.39z"/><path fill="#34A853" d="M12 24c3.24 0 5.96-1.08 7.95-2.94l-3.87-2.99c-1.08.72-2.46 1.15-4.08 1.15-3.14 0-5.8-2.12-6.75-4.97H1.25v3.09A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.25 14.25a7.2 7.2 0 0 1 0-4.5V6.66H1.25a12 12 0 0 0 0 10.68l4-3.09z"/><path fill="#EA4335" d="M12 4.78c1.77 0 3.36.61 4.61 1.82l3.45-3.45C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.25 6.66l4 3.09c.95-2.85 3.61-4.97 6.75-4.97z"/></svg>
              </span>
              <span class="sim-launcher-login-provider sim-launcher-login-provider--twitch" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 2h19v13l-5 5h-4l-3 3v-3H6v-3H3V5l1-3zm2 2v11h4v3l3-3h4l4-4V4H6z"/><path fill="#fff" d="M10 7h2v5h-2zm5 0h2v5h-2z"/></svg>
              </span>
              <span class="sim-launcher-login-provider sim-launcher-login-provider--steam" aria-hidden="true">
                <svg viewBox="0 0 24 24"><circle cx="15.5" cy="7.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.6"/><circle cx="15.5" cy="7.5" r="2.1" fill="currentColor"/><circle cx="6.2" cy="17.5" r="3.4" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="m8.7 15.6 3.2-3.1m-6.1 1.7 3.8 1.7" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.7"/></svg>
              </span>
            </div>
            <div class="sim-launcher-login-bottom"><span>No account?<br><u>Create one!</u></span><b>SIGN IN</b></div>
            <p>示意界面：请勿在此输入账号、密码或验证码。</p>
          </section>
        </main>
        <footer class="sim-launcher-footer"><span>登录界面重绘 · 不会收集账号信息</span><span>RSI Launcher 教学模拟</span></footer>
      </div>
    </div>`;
}

function sceneLauncherSettings(section) {
  const suffix = section;
  const labels = { games: 'Games', downloads: 'Download', application: 'Application' };
  let content = '';

  if (section === 'games') content = `
    <div class="sim-launcher-settings-intro"><span>GAMES</span><h2>Star Citizen</h2><p>管理安装位置、游戏版本与文件完整性。</p></div>
    <section class="sim-launcher-settings-card">
      <h3>Install Location</h3>
      <p>如果路径与现有安装位置不一致，启动器会将游戏视为未安装。</p>
      <div class="sim-launcher-settings-path" id="sim-launcher-install-path-${suffix}"><b>C:\\Program Files\\Roberts Space Industries\\StarCitizen\\LIVE</b><span>CHANGE LOCATION</span></div>
    </section>
    <section class="sim-launcher-settings-card">
      <h3>Game Version</h3>
      <div class="sim-launcher-settings-version"><b>LIVE</b><span>正式游戏通道</span></div>
      <div class="sim-launcher-settings-version"><b>PTU</b><span>测试环境 · 仅在账号获准且开放时出现</span></div>
      <p>其他测试通道仅在 RSI 开放并授予账号访问权限时显示。</p>
    </section>
    <section class="sim-launcher-settings-card sim-launcher-settings-verify" id="sim-launcher-verify-${suffix}">
      <div><h3>Verify Game Files</h3><p>检查文件完整性；有缺失或损坏时，启动器会重新获取对应文件。</p></div><b>VERIFY</b>
    </section>`;
  else if (section === 'downloads') content = `
    <div class="sim-launcher-settings-intro"><span>DOWNLOAD</span><h2>Network Options</h2><p>按网络状况调整下载资源占用。</p></div>
    <section class="sim-launcher-settings-card sim-launcher-settings-downloads" id="sim-launcher-downloads-${suffix}">
      <div class="sim-launcher-settings-row"><span><b>Download Speed Limit</b><small>限制启动器使用的带宽</small></span><strong>Unlimited　⌄</strong></div>
      <div class="sim-launcher-settings-row"><span><b>Concurrent Downloads</b><small>同时下载文件的数量</small></span><strong>Max　⌄</strong></div>
      <p>官方默认值为不限速与最大并发数；网络吃紧时再按需调整。</p>
    </section>`;
  else content = `
    <div class="sim-launcher-settings-intro"><span>APPLICATION</span><h2>Launcher Behavior</h2><p>选择关闭启动器窗口时的处理方式。</p></div>
    <section class="sim-launcher-settings-card sim-launcher-settings-application" id="sim-launcher-close-setting-${suffix}">
      <div class="sim-launcher-settings-row"><span><b>Exit the app when window closes</b><small>默认关闭时最小化到系统托盘并在后台运行；启用此项后，关闭窗口时完全退出。</small></span><i class="sim-launcher-toggle"></i></div>
    </section>
    <section class="sim-launcher-settings-card"><h3>About</h3><p>在 About 页面查看启动器版本，并确认是否需要更新。</p></section>`;

  return `
    <div class="sim-scene sim-launcher-scene" data-scene="launcher-settings-${suffix}">
      <div class="sim-launcher-shell sim-launcher-shell--settings">
        ${launcherTopbar(`settings-${suffix}`)}
        <main class="sim-launcher-settings-page" id="sim-launcher-settings-page-${suffix}">
          <aside class="sim-launcher-settings-nav">
            <b>SETTINGS</b>
            <span class="${section === 'application' ? 'is-current' : ''}">Application</span>
            <span class="${section === 'games' ? 'is-current' : ''}">Games</span>
            <span class="${section === 'downloads' ? 'is-current' : ''}">Download</span>
            <span>About</span>
            <small>RSI Launcher</small>
          </aside>
          <section class="sim-launcher-settings-content">
            <header><div><small>RSI LAUNCHER SETTINGS</small><h1>${labels[section]}</h1></div><span>教学示意</span></header>
            ${content}
          </section>
        </main>
        <footer class="sim-launcher-footer"><span>设置页面重绘 · 选项可能随启动器版本变化</span><span>不会更改本机设置</span></footer>
      </div>
    </div>`;
}

export const launcherFlow = {
  id: 'launcher',
  firstScene: 'launcher-login',
  scenes: {
    'launcher-login': sceneLauncherLogin,
    launcher: sceneLauncher,
    'launcher-settings-games': () => sceneLauncherSettings('games'),
    'launcher-settings-downloads': () => sceneLauncherSettings('downloads'),
    'launcher-settings-application': () => sceneLauncherSettings('application')
  },
  steps: [
    {
      scene: 'launcher-login', label: '登录 RSI Launcher', target: '#sim-launcher-login-form',
      hint: '先确认账号有 Game Package，再从 RSI 官网 Download 页面安装启动器。登录使用注册邮箱或 Login ID 与密码；若提示 MFA，按所选方式验证。本模拟不收集凭证。', duration: 5000,
      action: { type: 'tag', target: '#sim-launcher-login-form' }
    },
    {
      scene: 'launcher', label: '打开左上角 RSI 菜单', target: '#sim-launcher-home-menu-settings',
      hint: '点左上角 RSI 下拉菜单可打开 Settings，也可进入帮助、Spectrum、Issue Council 或退出启动器。', duration: 4300,
      actions: [
        { type: 'show', target: '#sim-launcher-home-account-menu' },
        { type: 'tag', target: '#sim-launcher-home-menu-settings' }
      ]
    },
    {
      scene: 'launcher', label: '进入游戏库首页', target: '#sim-launcher-library',
      hint: '登录有 Game Package 的账号后，Star Citizen 会显示在游戏库。若没有显示，先核对账号和机库资格。', duration: 4300,
      actions: [
        { type: 'hide', target: '#sim-launcher-home-account-menu' },
        { type: 'tag', target: '#sim-launcher-library' }
      ]
    },
    {
      scene: 'launcher', label: '选择游戏通道', target: '#sim-launcher-channel',
      hint: 'LIVE 是正式游戏通道；PTU 用于测试版本。PTU 的开放时间和参与条件会变化，以 RSI 当期公告及启动器实际显示为准。', duration: 4400,
      actions: [
        { type: 'show', target: '#sim-launcher-channel-menu' },
        { type: 'tag', target: '#sim-launcher-channel' }
      ]
    },
    {
      scene: 'launcher', label: '安装、更新或启动', target: '#sim-launcher-action',
      hint: '首次安装时按“安装”；已有游戏时，按钮会按状态显示更新或启动。安装和更新由启动器完成，本模拟不会下载任何文件。', duration: 4300,
      actions: [
        { type: 'hide', target: '#sim-launcher-channel-menu' },
        { type: 'tag', target: '#sim-launcher-action' }
      ]
    },
    {
      scene: 'launcher-settings-games', label: '查看 Games 设置', target: '#sim-launcher-settings-page-games',
      hint: 'Settings 会切到独立页面，包含 Application、Games、Download 和 About。Games 管理游戏版本、安装位置与文件验证。', duration: 4200,
      action: { type: 'tag', target: '#sim-launcher-settings-page-games' }
    },
    {
      scene: 'launcher-settings-games', label: '核对安装路径与文件', target: '#sim-launcher-install-path-games',
      hint: '路径不匹配时，启动器会认为游戏未安装；遇到崩溃或文件异常时，可运行 Verify 检查并修复文件。路径可按本机安装位置调整。', duration: 4700,
      action: { type: 'tag', target: '#sim-launcher-install-path-games' }
    },
    {
      scene: 'launcher-settings-downloads', label: '调整 Download 设置', target: '#sim-launcher-downloads-downloads',
      hint: '这里可设下载限速和并发数。官方默认值为 Unlimited 与 Max；网络拥堵时再按需调整。', duration: 4100,
      action: { type: 'tag', target: '#sim-launcher-downloads-downloads' }
    },
    {
      scene: 'launcher-settings-application', label: '设置关闭行为', target: '#sim-launcher-close-setting-application',
      hint: '默认关闭窗口时最小化到系统托盘并在后台运行；打开此项后，关闭窗口会完全退出启动器。About 可查看版本信息。', duration: 4300,
      action: { type: 'tag', target: '#sim-launcher-close-setting-application' }
    },
    {
      scene: 'launcher', label: '安装、更新并启动', target: '#sim-launcher-action',
      hint: '回到游戏库选择通道，再按按钮安装、更新或启动。具体版本与账号可见的测试通道以 RSI 启动器显示为准。', duration: 4500,
      action: { type: 'tag', target: '#sim-launcher-action' }
    }
  ]
};
