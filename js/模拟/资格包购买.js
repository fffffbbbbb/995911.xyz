import { LOGO, CART_ICON, SHIP_ART, PACKAGES, pkgCard, addrField } from './场景素材.js';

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

export const packageFlow = {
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
