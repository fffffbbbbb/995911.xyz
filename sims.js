// 「注册账号」教学模拟 —— 场景模板 + 时间轴脚本
//
// 说明：
//   1. 页面按官网原貌还原（RSI 标识 / 域名 / 邮件主题），顶部有醒目的「非官方网站」提示条
//   2. 场景 A = 注册表单（对应原图 注册账号1.avif）
//      场景 B = 邮箱验证 + 邮件预览同屏（对应原图 注册账号2.avif）
//   3. 时间轴里每一步的 target 都是场景内的 CSS 选择器，由 sim-player.js 负责高亮与定位
//   4. {code} 占位符在播放时替换为本次随机生成的验证码
//   5. 全流程约 31 秒；提示词为短句，详细说明保留在文章底部的红色警示中

(function () {
  'use strict';

  // RSI 风格标识：白色斜体 RSI + 三道橙色斜条
  var LOGO =
    '<svg class="sim-logo" viewBox="0 0 132 44" aria-hidden="true">' +
    '<text x="0" y="35" font-family="Arial Black, Arial, sans-serif" font-size="36" font-style="italic" ' +
      'font-weight="900" fill="#ffffff" letter-spacing="0.5">RSI</text>' +
    '<g fill="#f0a91c">' +
      '<rect x="86" y="4" width="34" height="6" transform="skewX(-20)"/>' +
      '<rect x="82" y="18" width="38" height="6" transform="skewX(-20)"/>' +
      '<rect x="78" y="32" width="42" height="6" transform="skewX(-20)"/>' +
    '</g>' +
    '<text x="122" y="12" font-family="Arial, sans-serif" font-size="10" fill="#c9d6e4">&#174;</text>' +
    '</svg>';

  // Google 四色 G
  var GOOGLE_ICON =
    '<svg class="sim-oauth-svg" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/>' +
    '<path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/>' +
    '<path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/>' +
    '<path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"/>' +
    '</svg>';

  // Twitch 紫色图标
  var TWITCH_ICON =
    '<svg class="sim-oauth-svg" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path fill="#9146FF" d="M2.15 0 .75 3.72v16.5h5.8V24h3.5l3.15-3.78h4.9L24 14.4V0H2.15zm19.6 13.2-3.15 3.15h-5.6L10.9 19.5v-3.15H5.25V2.25h16.5V13.2z"/>' +
    '<path fill="#fff" d="M17.3 5.9h-1.8v6h1.8v-6zm-4.9 0H10.6v6h1.8v-6z"/>' +
    '</svg>';

  function sceneRegister() {
    return '' +
      '<div class="sim-scene" data-scene="register">' +
        '<div class="sim-stars" aria-hidden="true"></div>' +
        '<div class="sim-reg-wrap" id="sim-reg-wrap">' +
          '<div class="sim-brand">' + LOGO + '</div>' +
          '<h3 class="sim-h1">开始你的冒险吧！</h3>' +
          '<p class="sim-sub">您的第一次宇宙之旅正在等待着您。</p>' +
          '<p class="sim-sub2">已有账户？<a class="sim-link">立即登录</a>。</p>' +
          '<div class="sim-oauth">' +
            '<button type="button" class="sim-oauth-btn" id="sim-oauth-a" aria-label="使用 Google 登录">' + GOOGLE_ICON + '</button>' +
            '<button type="button" class="sim-oauth-btn" id="sim-oauth-b" aria-label="使用 Twitch 登录">' + TWITCH_ICON + '</button>' +
          '</div>' +
          '<div class="sim-or"><span>或者</span></div>' +
          '<div class="sim-field">' +
            '<input class="sim-input" id="sim-username" type="text" placeholder="帐户名称" autocomplete="off" spellcheck="false" disabled>' +
            '<div class="sim-help">您唯一的公开昵称和显示名称。</div>' +
          '</div>' +
          '<div class="sim-field">' +
            '<input class="sim-input" id="sim-email" type="text" placeholder="电子邮件" autocomplete="off" spellcheck="false" disabled>' +
          '</div>' +
          '<div class="sim-field">' +
            '<input class="sim-input" id="sim-password" type="text" placeholder="密码" autocomplete="off" spellcheck="false" disabled>' +
          '</div>' +
          '<div class="sim-field">' +
            '<input class="sim-input" id="sim-birthday" type="text" placeholder="出生日期" autocomplete="off" spellcheck="false" disabled>' +
            '<div class="sim-help">您必须年满 <b class="sim-red">13</b> 岁才能入伍。</div>' +
          '</div>' +
          '<div class="sim-checks" id="sim-checks">' +
            '<label class="sim-check"><input type="checkbox" id="sim-check-news" disabled><span class="sim-box"></span>' +
              '<span class="sim-check-text">通过电子邮件接收有关《星际公民》和《第 42 中队》的最新消息和更新。</span></label>' +
            '<label class="sim-check"><input type="checkbox" id="sim-check-terms" disabled><span class="sim-box"></span>' +
              '<span class="sim-check-text">我同意服务条款和隐私政策。</span></label>' +
          '</div>' +
          '<div class="sim-actions">' +
            '<button type="button" class="sim-btn-primary" id="sim-submit">立即入伍</button>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function sceneVerify() {
    return '' +
      '<div class="sim-scene" data-scene="verify">' +
        '<div class="sim-stars" aria-hidden="true"></div>' +
        '<div class="sim-verify-grid">' +
          '<div class="sim-verify-panel" id="sim-verify-panel">' +
            '<h3 class="sim-h2">验证您的电子邮件</h3>' +
            '<p class="sim-sent">代码已发送至 <b id="sim-sent-to">你的常用邮箱</b></p>' +
            '<input class="sim-input sim-code-input" id="sim-code-input" type="text" placeholder="输入您的验证码" autocomplete="off" spellcheck="false" disabled>' +
            '<button type="button" class="sim-btn-blue" id="sim-verify-btn">验证电子邮件</button>' +
            '<div class="sim-foot">' +
              '<p>还没有收到我们的电子邮件？</p>' +
              '<p>检查您的垃圾邮件文件夹或重新发送代码(<span class="sim-count">60</span>)。<a class="sim-link">邮箱错误？请联系客服。</a></p>' +
            '</div>' +
          '</div>' +
          '<div class="sim-mail-card" id="sim-mail-card">' +
            '<div class="sim-mail-head">' +
              '<span class="sim-mail-from">RSI</span>' +
              '<div class="sim-mail-meta">' +
                '<div class="sim-mail-subject" id="sim-mail-subject">Roberts Space Industries - Account activation</div>' +
                '<div class="sim-mail-addr">no-reply@robertsspaceindustries.com · 刚刚</div>' +
              '</div>' +
              '<span class="sim-mail-dot" aria-hidden="true"></span>' +
            '</div>' +
            '<div class="sim-mail-body">' +
              '<p>Hello!</p>' +
              '<p>Welcome to Roberts Space Industries!</p>' +
              '<p>To complete your account creation, please enter the following verification code on the RSI platform:</p>' +
              '<p class="sim-mail-label">Your verification code:</p>' +
              '<div class="sim-mail-code" id="sim-mail-code">- - - - - -</div>' +
              '<p class="sim-mail-note">This code is valid for 10 minutes.</p>' +
              '<p class="sim-mail-small">This step helps us keep your account secure.<br>' +
                'If you did not attempt to create an account, please ignore this message.</p>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<svg class="sim-arrow-layer" id="sim-arrow-layer" aria-hidden="true">' +
          '<path id="sim-arrow-path" d=""></path>' +
          '<path id="sim-arrow-head" d=""></path>' +
        '</svg>' +
        '<div class="sim-success" id="sim-success">' +
          '<div class="sim-success-ic">✓</div>' +
          '<div class="sim-success-t">账户已激活，注册完成</div>' +
          '<div class="sim-success-s">接下来去官网登录，即可下载启动器开始游戏</div>' +
          '<a class="sim-success-btn" href="https://robertsspaceindustries.com/en/enlist?referral=STAR-9KWF-Y7CS" target="_blank" rel="noopener">去官网注册</a>' +
        '</div>' +
      '</div>';
  }

  window.SIM_TUTORIALS = window.SIM_TUTORIALS || {};

  window.SIM_TUTORIALS.register = {
    id: 'register',
    firstScene: 'register',
    scenes: {
      register: sceneRegister,
      verify: sceneVerify
    },
    steps: [
      { scene: 'register', label: '进入注册页',
        hint: '这是账号注册页（模拟演示，不是官网）', duration: 1400 },

      { scene: 'register', label: '帐户名称', target: '#sim-username',
        hint: '① 帐户名称：注册后改名要花钱，想好再填',
        duration: 2000, action: { type: 'type', target: '#sim-username', text: '你的游戏昵称' } },

      { scene: 'register', label: '电子邮件', target: '#sim-email',
        hint: '② 电子邮件：推荐 Gmail / Outlook，别用 163，必须是本人邮箱',
        duration: 2800, action: { type: 'type', target: '#sim-email', text: '你的常用邮箱（切勿用163）' } },

      { scene: 'register', label: '密码', target: '#sim-password',
        hint: '③ 密码：字母＋数字＋符号',
        duration: 1800, action: { type: 'type', target: '#sim-password', text: '••••••••••' } },

      { scene: 'register', label: '出生日期', target: '#sim-birthday',
        hint: '④ 必须年满 13 岁',
        duration: 1800, action: { type: 'type', target: '#sim-birthday', text: '2000-01-01' } },

      { scene: 'register', label: '勾选条款', target: '#sim-checks',
        hint: '⑤ 服务条款必须勾选',
        duration: 2000, action: { type: 'check', targets: ['#sim-check-news', '#sim-check-terms'] } },

      { scene: 'register', label: '立即注册', target: '#sim-submit',
        hint: '⑥ 填完后点「立即入伍」',
        duration: 2200, action: { type: 'press', target: '#sim-submit', loading: true } },

      { scene: 'register', label: '跳转验证',
        hint: '提交后自动跳到邮箱验证…',
        duration: 1400, action: { type: 'scene', to: 'verify' } },

      { scene: 'verify', label: '验证邮件', target: '#sim-verify-panel',
        hint: '注册完成后会跳到这一步', duration: 1800 },

      { scene: 'verify', label: '邮件到达', target: '#sim-mail-card',
        hint: '你的邮箱收到一封激活邮件', duration: 1800, action: { type: 'email' } },

      { scene: 'verify', label: '邮件主题', target: '#sim-mail-subject',
        hint: '主题：Account activation', duration: 1500 },

      { scene: 'verify', label: '验证码', target: '#sim-mail-code',
        hint: '找到最新的那个验证码',
        duration: 1900, action: { type: 'code' } },

      { scene: 'verify', label: '一分钟一刷', target: '#sim-code-input',
        hint: '验证码一分钟一刷，旧码会失效',
        duration: 2200, action: { type: 'arrow' } },

      { scene: 'verify', label: '填入验证码', target: '#sim-code-input',
        hint: '把验证码填到这里',
        duration: 1800, action: { type: 'type', target: '#sim-code-input', text: '{code}' } },

      { scene: 'verify', label: '点击验证', target: '#sim-verify-btn',
        hint: '点「验证电子邮件」',
        duration: 1800, action: { type: 'press', target: '#sim-verify-btn', loading: true } },

      { scene: 'verify', label: '注册成功', target: '#sim-verify-panel',
        hint: '验证完成才算注册成功', duration: 2600, action: { type: 'success' } }
    ]
  };

  // =====================================================================
  //  「购买资格包」教学模拟
  //   场景 A = Pledge Store 游戏包列表（对应原图 购买资格包1.avif）
  //   场景 B = 购物车 → 地址 → 免责声明 → 支付（对应原图 购买资格包2.avif 的流程图）
  //   全流程约 37 秒，16 步
  // =====================================================================

  var CART_ICON =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7.2 18.2a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8Zm9.6 0a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8ZM2.4 2.6h2.5l.7 3.1h14.6l-2.4 8.1a1.8 1.8 0 0 1-1.7 1.3H7.4a1.8 1.8 0 0 1-1.7-1.3L3.6 5.4 3 2.9 2.4 2.6Z"/></svg>';

  // 卡片「飞船图」：渐变底 + 俯视剪影（纯 SVG 示意，不使用官网原图）
  var SHIP_ART =
    '<svg class="sim-card-svg" viewBox="0 0 200 92" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
      '<path fill="rgba(214,234,252,.9)" d="M100 8 L112 34 L188 50 L188 58 L112 58 L104 84 L96 84 L88 58 L12 58 L12 50 L88 34 Z"/>' +
      '<path fill="rgba(150,196,240,.45)" d="M100 88 L108 58 L92 58 Z"/>' +
      '<path fill="rgba(130,190,245,.6)" d="M100 20 L107 40 L93 40 Z"/>' +
      '<circle cx="86" cy="70" r="3.4" fill="rgba(120,205,255,.95)"/>' +
      '<circle cx="114" cy="70" r="3.4" fill="rgba(120,205,255,.95)"/>' +
    '</svg>';

  // 商店列表的 8 个包（价格与标签按官网常见排布，Citizen Starter Pack = 45 USD 最便宜）
  var PACKAGES = [
    { key: 1, name: "Dualist 'Pirate Week' Starter P...", price: '$60.00', tags: ['Game Packages', 'Warbond', 'Bonus Item'], hue: 12 },
    { key: 2, name: "Privateer 'Pirate Week' Starter...", price: '$100.00', tags: ['Game Packages', 'Warbond', 'Bonus Item'], hue: 330 },
    { key: 3, name: 'Citizen Starter Pack', price: '$45.00', tags: ['Game Packages'], hue: 205 },
    { key: 4, name: 'Seeker Starter Pack', price: '$60.00', tags: ['Game Packages'], hue: 195 },
    { key: 5, name: 'Generalist Starter Pack', price: '$60.00', tags: ['Game Packages'], hue: 28 },
    { key: 6, name: 'Miner Starter Pack', price: '$75.00', tags: ['Game Packages'], hue: 20 },
    { key: 7, name: 'Hauler Starter Pack', price: '$80.00', tags: ['Game Packages'], hue: 210 },
    { key: 8, name: 'Outsider Starter Pack', price: '$65.00', tags: ['Game Packages'], hue: 250 }
  ];

  function pkgCard(p) {
    var tags = '';
    for (var i = 0; i < p.tags.length; i++) {
      var t = p.tags[i];
      var cls = 'sim-tag';
      if (t === 'Warbond') cls += ' sim-tag-wb';
      if (t === 'Bonus Item') cls += ' sim-tag-bonus';
      tags += '<span class="' + cls + '">' + t + '</span>';
    }
    return '<article class="sim-card' + (p.key === 3 ? ' best' : '') + '" id="sim-pkg-' + p.key + '">' +
        '<div class="sim-card-img" style="--hue:' + p.hue + '">' + SHIP_ART +
          (p.key === 3 ? '<span class="sim-card-off" id="sim-off-badge">-10% 节日价 $40.50</span>' : '') +
          (p.key === 1 ? '<span class="sim-card-lti" id="sim-lti-badge">LTI 永久保险</span>' : '') +
        '</div>' +
        '<div class="sim-card-tags">' + tags + '</div>' +
        '<div class="sim-card-body">' +
          '<div class="sim-card-title">' + p.name + '</div>' +
          '<div class="sim-card-foot">' +
            '<span class="sim-card-price">' + p.price + ' USD</span>' +
            '<button type="button" class="sim-card-cart" id="sim-cart-' + p.key + '" aria-label="加入购物车">' + CART_ICON + '</button>' +
          '</div>' +
        '</div>' +
      '</article>';
  }

  function sceneStore() {
    var cards = '';
    for (var i = 0; i < PACKAGES.length; i++) cards += pkgCard(PACKAGES[i]);
    return '' +
      '<div class="sim-scene" data-scene="store">' +
        '<div class="sim-stars" aria-hidden="true"></div>' +
        '<div class="sim-shop">' +
          '<div class="sim-shop-top">' +
            '<span class="sim-shop-logo">' + LOGO + '</span>' +
            '<span class="sim-shop-sep">/</span>' +
            '<span class="sim-shop-store">Pledge Store</span>' +
            '<nav class="sim-shop-nav">' +
              '<span class="sim-shop-navitem on" id="sim-nav-pkg">GAME PACKAGES</span>' +
              '<span class="sim-shop-navitem">SHIPS</span>' +
              '<span class="sim-shop-navitem">PAINTS</span>' +
              '<span class="sim-shop-navitem">MERCHANDISE</span>' +
              '<span class="sim-shop-navitem">OTHER ▾</span>' +
            '</nav>' +
            '<span class="sim-shop-right">' +
              '<span class="sim-shop-cartbtn" id="sim-shop-cart">' + CART_ICON + '<b id="sim-shop-cartnum">0</b></span>' +
              '<span>USD / EN</span>' +
              '<span>SIGN IN</span>' +
            '</span>' +
          '</div>' +
          '<div class="sim-shop-cat">' +
            '<div class="sim-shop-catlabel">Shop by Category :</div>' +
            '<div class="sim-shop-catsel" id="sim-cat-sel">⬦ Game Packages <i>▾</i></div>' +
          '</div>' +
          '<div class="sim-shop-tools">' +
            '<span class="sim-shop-sort" id="sim-sort">Sort by: <b>RELEVANCE</b> ▾</span>' +
            '<span class="sim-shop-search">🔍 Search</span>' +
          '</div>' +
          '<div class="sim-shop-grid" id="sim-shop-grid">' + cards + '</div>' +
        '</div>' +
      '</div>';
  }

  function addrField(label, id, value) {
    return '<label class="sim-addr-field"><span>' + label + '</span>' +
      '<input class="sim-addr-input" id="' + id + '" type="text" value="" placeholder="' + value + '" disabled></label>';
  }

  function sceneCheckout() {
    return '' +
      '<div class="sim-scene" data-scene="checkout">' +
        '<div class="sim-stars" aria-hidden="true"></div>' +
        '<div class="sim-co">' +
          '<div class="sim-co-top">' +
            '<span class="sim-co-crumb">PLEDGE STORE / CHECKOUT</span>' +
            '<span class="sim-co-demo">🔒 教学演示：不会真的扣款</span>' +
          '</div>' +
          '<div class="sim-co-grid">' +
            '<div class="sim-co-col">' +

              '<section class="sim-panel on" id="sim-panel-cart">' +
                '<div class="sim-panel-title">Your cart <em>(1 item)</em></div>' +
                '<div class="sim-cart-row" id="sim-cart-row">' +
                  '<span class="sim-cart-thumb"></span>' +
                  '<span class="sim-cart-name">Citizen Starter Pack<em>游戏资格 + 一艘基础飞船</em></span>' +
                  '<span class="sim-cart-price">$45.00 USD</span>' +
                  '<span class="sim-cart-x">✕</span>' +
                '</div>' +
                '<div class="sim-subtotal"><span>SubTotal</span><b>$45.00 USD</b></div>' +
                '<button type="button" class="sim-btn-orange" id="sim-checkout-btn">CHECKOUT</button>' +
              '</section>' +

              '<section class="sim-panel" id="sim-panel-addr">' +
                '<div class="sim-panel-title">1. Address</div>' +
                '<div class="sim-addr" id="sim-addr-new">' +
                  '<div class="sim-addr-head">Create new address <span>✕</span></div>' +
                  '<div class="sim-addr-grid">' +
                    addrField('First Name', 'sim-addr-first', 'Ming') +
                    addrField('Last Name', 'sim-addr-last', 'Zhang') +
                    addrField('Company', 'sim-addr-company', '可选') +
                    addrField('Address', 'sim-addr-line', '1 Anvil 250000') +
                    addrField('City', 'sim-addr-city', 'Beijing') +
                    addrField('State / Province', 'sim-addr-state', 'Beijing') +
                    addrField('Country', 'sim-addr-country', 'China') +
                    addrField('ZIP / Postal Code', 'sim-addr-zip', '100000') +
                    addrField('Phone', 'sim-addr-phone', '13800000000') +
                  '</div>' +
                  '<div class="sim-addr-btns"><span class="sim-ghost">Cancel</span><span class="sim-orange-sm">Save</span></div>' +
                '</div>' +
              '</section>' +

              '<section class="sim-panel" id="sim-panel-pay">' +
                '<div class="sim-panel-title">2. Payment</div>' +
                '<div class="sim-pay-num">Your order number is <b>#HC048WT4WGFQ</b></div>' +
                '<div class="sim-pay-tabs" id="sim-pay-tabs">' +
                  '<span class="sim-pay-tab on" id="sim-pay-alipay">◆ Alipay</span>' +
                  '<span class="sim-pay-tab">WeChat Pay</span>' +
                  '<span class="sim-pay-tab">Credit Card</span>' +
                  '<span class="sim-pay-tab">PayPal</span>' +
                '</div>' +
                '<div class="sim-pay-foot">' +
                  '<span class="sim-pay-total">Total <b>$45.00 USD</b></span>' +
                  '<button type="button" class="sim-btn-orange" id="sim-pay-btn">PAY WITH ALIPAY</button>' +
                '</div>' +
              '</section>' +

            '</div>' +
            '<aside class="sim-co-sum">' +
              '<div class="sim-panel-title">Order summary</div>' +
              '<div class="sim-sum-row"><span>Citizen Starter Pack</span><b>$45.00</b></div>' +
              '<div class="sim-sum-row"><span>Tax</span><b>$0.00</b></div>' +
              '<div class="sim-sum-row sim-sum-total"><span>Total</span><b>$45.00 USD</b></div>' +
            '</aside>' +
          '</div>' +

          '<div class="sim-disc" id="sim-disc">' +
            '<div class="sim-disc-box">' +
              '<div class="sim-disc-head"><b>Disclaimer</b><span>✕</span></div>' +
              '<div class="sim-disc-jump" id="sim-disc-jump">⌄ JUMP TO BOTTOM</div>' +
              '<div class="sim-disc-body">' +
                '<p class="sim-disc-lead">⚠ 以下为教学演示文本，不是官网原文。</p>' +
                '<p>本次认购将为你开通《星际公民》Alpha 测试资格。游戏仍在开发中，部分功能、内容与技术尚未完成，正式版可能与当前版本存在差异。</p>' +
                '<p>提交订单即表示你已阅读并同意服务条款与隐私政策。认购在法定期限内可申请退款，逾期后认购最终确认。</p>' +
                '<p>认购包含游戏资格与一艘基础飞船，付款后可在官网机库（My Hangar）中查看。</p>' +
              '</div>' +
              '<label class="sim-check sim-disc-agree" id="sim-agree-wrap">' +
                '<input type="checkbox" id="sim-agree" disabled><span class="sim-box"></span>' +
                '<span class="sim-check-text">I agree to the Terms of Service and Privacy Policy</span>' +
              '</label>' +
              '<div class="sim-disc-btns">' +
                '<span class="sim-ghost">Cancel</span>' +
                '<button type="button" class="sim-btn-orange" id="sim-disc-agree-btn">I AGREE</button>' +
              '</div>' +
            '</div>' +
          '</div>' +

        '</div>' +
        '<svg class="sim-arrow-layer" id="sim-arrow-layer" aria-hidden="true">' +
          '<path id="sim-arrow-path" d=""></path>' +
          '<path id="sim-arrow-head" d=""></path>' +
        '</svg>' +
        '<div class="sim-success" id="sim-success">' +
          '<div class="sim-success-ic">✓</div>' +
          '<div class="sim-success-t">购买成功，资格包已入库</div>' +
          '<div class="sim-success-s">付款后到官网 My Hangar（机库）即可看到游戏资格与基础飞船</div>' +
          '<a class="sim-success-btn" href="https://robertsspaceindustries.com/en/store/pledge/browse/game-packages" target="_blank" rel="noopener">去官网买资格包</a>' +
        '</div>' +
      '</div>';
  }

  window.SIM_TUTORIALS.package = {
    id: 'package',
    firstScene: 'store',
    scenes: {
      store: sceneStore,
      checkout: sceneCheckout
    },
    steps: [
      { scene: 'store', label: '进入商店',
        hint: '官网顶部导航点 Pledge Store 进入商店（模拟演示，不是官网）', duration: 1600 },

      { scene: 'store', label: '选分类', target: '#sim-cat-sel',
        hint: '① 分类选 Game Packages（资格包都在这个分类里）', duration: 2600,
        action: { type: 'tag', target: '#sim-cat-sel' } },

      { scene: 'store', label: '看卡片标签', target: '#sim-pkg-1',
        hint: '② Warbond = 打折包，Bonus Item = 额外赠品', duration: 2800,
        action: { type: 'tag', target: '.sim-tag-wb' } },

      { scene: 'store', label: '选最便宜的', target: '#sim-pkg-3',
        hint: '③ 新手一般选最便宜的 45 USD 包（Citizen Starter Pack）', duration: 3000,
        action: { type: 'tag', target: '#sim-pkg-3' } },

      { scene: 'store', label: '节日折扣', target: '#sim-off-badge',
        hint: '④ 官方节日活动会打折：45 → 40.50 USD', duration: 2600,
        action: { type: 'show', target: '#sim-off-badge' } },

      { scene: 'store', label: 'LTI 优先', target: '#sim-lti-badge',
        hint: '⑤ 带 LTI（永久保险）标志的包优先选，保险不会过期', duration: 2800,
        action: { type: 'show', target: '#sim-lti-badge' } },

      { scene: 'store', label: '加入购物车', target: '#sim-cart-3',
        hint: '⑥ 点橙色购物车按钮，把资格包加入购物车', duration: 2400,
        actions: [
          { type: 'press', target: '#sim-cart-3' },
          { type: 'text', target: '#sim-shop-cartnum', text: '1' },
          { type: 'tag', target: '#sim-shop-cart' }
        ] },

      { scene: 'checkout', label: '进入结算',
        hint: '⑦ 加入购物车后点 CHECKOUT 进入结算', duration: 1800,
        actions: [
          { type: 'scene', to: 'checkout' },
          { type: 'show', target: '#sim-panel-cart' }
        ] },

      { scene: 'checkout', label: '核对购物车', target: '#sim-panel-cart',
        hint: '⑧ 核对商品与金额：新手只需要这一个包', duration: 2400 },

      { scene: 'checkout', label: '新增地址', target: '#sim-addr-new',
        hint: '⑨ 第一次购买要新增地址；随便填，格式合法即可（不核查）', duration: 3000,
        actions: [
          { type: 'show', target: '#sim-panel-addr' },
          { type: 'type', target: '#sim-addr-first', text: 'Ming' },
          { type: 'type', target: '#sim-addr-last', text: 'Zhang' },
          { type: 'type', target: '#sim-addr-line', text: '1 Anvil 250000' },
          { type: 'type', target: '#sim-addr-country', text: 'China' }
        ] },

      { scene: 'checkout', label: '拉到底部', target: '#sim-disc-jump', hintPlace: 'top',
        hint: '⑩ 结算前会弹免责声明，点 JUMP TO BOTTOM 拉到底', duration: 2600,
        action: { type: 'show', target: '#sim-disc' } },

      { scene: 'checkout', label: '同意条款', target: '#sim-agree-wrap', hintPlace: 'top',
        hint: '⑪ 必须勾选同意服务条款才能继续', duration: 2400,
        actions: [
          { type: 'check', targets: ['#sim-agree'] },
          { type: 'arrow', from: '#sim-disc-jump', to: '#sim-agree-wrap' }
        ] },

      { scene: 'checkout', label: '关闭声明', target: '#sim-disc-agree-btn', hintPlace: 'top',
        hint: '⑫ 点 I AGREE 关闭声明，进入支付', duration: 2200,
        actions: [
          { type: 'press', target: '#sim-disc-agree-btn' },
          { type: 'hide', target: '#sim-disc' },
          { type: 'hide', target: '#sim-arrow-layer' },
          { type: 'show', target: '#sim-panel-pay' }
        ] },

      { scene: 'checkout', label: '选支付方式', target: '#sim-pay-tabs',
        hint: '⑬ 支付方式任选：支付宝 / 微信 / 信用卡 / PayPal', duration: 2600,
        action: { type: 'tag', target: '#sim-pay-alipay' } },

      { scene: 'checkout', label: '确认付款', target: '#sim-pay-btn',
        hint: '⑭ 确认 Total 是 $45.00 USD 再付款', duration: 2400,
        action: { type: 'press', target: '#sim-pay-btn' } },

      { scene: 'checkout', label: '购买成功', target: '#sim-panel-pay',
        hint: '付款后资格包进入机库，可在 My Hangar 查看', duration: 3000,
        action: { type: 'success' } }
    ]
  };
})();
