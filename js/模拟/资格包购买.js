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
          '<div class="sim-checkout-sitebar"><span>ROBERTS SPACE INDUSTRIES®</span><span>首页 › 商店 › Pledge Store › 承诺 › 购物袋</span></div>' +
          '<div class="sim-checkout-nav"><b>RSI</b><strong>Pledge Store</strong><span>所有产品　⌄</span><span>船舶　⌄</span><span>齿轮　⌄</span><span>订阅者　⌄</span><span class="sim-checkout-cart">🛒 1</span><span>美元 / 英语</span></div>' +
          '<div class="sim-co-top">' +
            '<span class="sim-co-crumb">购物袋 / 结账流程</span>' +
            '<span class="sim-co-demo">🔒 教学演示：不会真的扣款</span>' +
          '</div>' +
          '<div class="sim-co-grid">' +
            '<div class="sim-co-col">' +

              '<div class="sim-flow-heading"><span class="sim-flow-check" id="sim-cart-check">✓</span><b>购物袋</b><em>1 个项目</em><span class="sim-flow-edit">编辑</span></div>' +
              '<section class="sim-panel on" id="sim-panel-cart">' +
                '<div class="sim-cart-heading"><b>购物车中的商品 [1]</b><span class="sim-remove-all">移除所有项目</span></div>' +
                '<div class="sim-cart-row" id="sim-cart-row">' +
                  '<span class="sim-cart-thumb" aria-hidden="true"><b>RSI</b><i>✦</i></span>' +
                  '<span class="sim-cart-name"><b>Star Citizen 游戏资格包</b><em>游戏资格 + 一艘基础飞船</em><small>游戏资格包</small></span>' +
                  '<span class="sim-quantity"><span>🗑</span><b>1</b><span>＋</span></span>' +
                  '<span class="sim-cart-price"><b>$45.00 USD</b></span>' +
                '</div>' +
              '</section>' +

              '<div class="sim-flow-heading"><span class="sim-flow-check" id="sim-address-check">✓</span><b>地址</b><span class="sim-flow-edit">编辑</span></div>' +
              '<section class="sim-panel" id="sim-panel-addr">' +
                '<div class="sim-addr" id="sim-addr-new">' +
                  '<div class="sim-addr-head"><b>账单信息</b><span class="sim-add-address">＋ 添加新地址</span></div>' +
                  '<div class="sim-addr-note">首次购买资格包需要先填写账单地址</div>' +
                  '<div class="sim-addr-grid">' +
                    addrField('名字', 'sim-addr-first', 'Ming') +
                    addrField('姓氏', 'sim-addr-last', 'Zhang') +
                    addrField('公司（可选）', 'sim-addr-company', '可选') +
                    addrField('街道地址', 'sim-addr-line', '1 Anvil 250000') +
                    addrField('城市', 'sim-addr-city', 'Beijing') +
                    addrField('省 / 州', 'sim-addr-state', 'Beijing') +
                    addrField('国家 / 地区', 'sim-addr-country', 'China') +
                    addrField('邮政编码', 'sim-addr-zip', '100000') +
                    addrField('电话', 'sim-addr-phone', '13800000000') +
                  '</div>' +
                  '<div class="sim-addr-btns"><span class="sim-ghost">取消</span><span class="sim-orange-sm">保存地址</span></div>' +
                '</div>' +
              '</section>' +

              '<div class="sim-flow-heading"><span class="sim-flow-check" id="sim-payment-check">✓</span><b>付款</b></div>' +
              '<section class="sim-panel" id="sim-panel-pay">' +
                '<div class="sim-pay-options" id="sim-pay-tabs">' +
                  '<div class="sim-pay-option on" id="sim-pay-alipay"><span class="sim-pay-icon">支</span><b>支付宝</b><span class="sim-radio on"></span><button type="button" class="sim-btn-orange" id="sim-pay-btn">使用支付宝付款</button></div>' +
                  '<div class="sim-pay-option"><span class="sim-pay-icon">微</span><b>微信支付</b><span class="sim-radio"></span></div>' +
                  '<div class="sim-pay-option"><span class="sim-pay-icon">▰</span><b>信用卡</b><span class="sim-radio"></span></div>' +
                  '<div class="sim-pay-option"><span class="sim-pay-icon">P</span><b>PayPal</b><span class="sim-radio"></span></div>' +
                '</div>' +
              '</section>' +

            '</div>' +
            '<aside class="sim-co-sum">' +
              '<div class="sim-summary-title">订单摘要</div>' +
              '<div class="sim-summary-subtotal"><span>小计 <em>[1 项]</em></span><b>$45.00 USD</b></div>' +
              '<div class="sim-summary-items"><div class="sim-summary-items-head"><b>您订单中的商品</b><span>⌃</span></div><div class="sim-summary-item"><span>Star Citizen 游戏资格包</span><b>$45.00 USD</b></div></div>' +
              '<div class="sim-coupon">添加优惠券 <span>⌄</span></div>' +
              '<div class="sim-summary-total"><b>总计</b><strong>$45.00 USD</strong></div>' +
              '<button type="button" class="sim-btn-orange sim-summary-action on" id="sim-continue-cart">继续结账</button>' +
              '<button type="button" class="sim-btn-orange sim-summary-action" id="sim-continue-address">继续付款</button>' +
              '<div class="sim-summary-terms" id="sim-summary-terms">下单即表示您接受我们的服务条款和承诺政策。</div>' +
              '<div class="sim-return-store">返回商店</div>' +
              '<div class="sim-gift-block on" id="sim-gift-block"><span class="sim-gift-icon">🎁</span><b>买来送人？</b><span class="sim-gift-arrow">›</span></div>' +
            '</aside>' +
          '</div>' +

          '<div class="sim-disc" id="sim-disc">' +
            '<div class="sim-disc-box">' +
              '<div class="sim-disc-head"><b>免责声明</b><span>✕</span></div>' +
              '<div class="sim-disc-jump" id="sim-disc-jump">⌄ 跳转到底部</div>' +
              '<div class="sim-disc-body">' +
                '<p class="sim-disc-lead">⚠ 以下为教学演示文本，不是官网原文。</p>' +
                '<p>本次认购将为你开通《星际公民》Alpha 测试资格。游戏仍在开发中，部分功能、内容与技术尚未完成，正式版可能与当前版本存在差异。</p>' +
                '<p>提交订单即表示你已阅读并同意服务条款与隐私政策。认购在法定期限内可申请退款，逾期后认购最终确认。</p>' +
                '<p>认购包含游戏资格与一艘基础飞船，付款后可在官网机库（My Hangar）中查看。</p>' +
              '</div>' +
              '<label class="sim-check sim-disc-agree" id="sim-agree-wrap">' +
                '<input type="checkbox" id="sim-agree" disabled><span class="sim-box"></span>' +
                '<span class="sim-check-text">我同意服务条款和隐私政策。</span>' +
              '</label>' +
              '<div class="sim-disc-btns">' +
                '<span class="sim-ghost">取消</span>' +
                '<button type="button" class="sim-btn-orange" id="sim-disc-agree-btn">我同意</button>' +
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
        hint: '分类选 Game Packages（资格包都在这个分类里）', duration: 2600,
        action: { type: 'tag', target: '#sim-cat-sel' } },

      { scene: 'store', label: '看卡片标签', target: '#sim-pkg-1',
        hint: 'Warbond = 打折包，Bonus Item = 额外赠品', duration: 2800,
        action: { type: 'tag', target: '.sim-tag-wb' } },

      { scene: 'store', label: '选最便宜的', target: '#sim-pkg-3',
        hint: '新手一般选最便宜的 45 USD 包（Citizen Starter Pack）', duration: 3000,
        action: { type: 'tag', target: '#sim-pkg-3' } },

      { scene: 'store', label: '节日折扣', target: '#sim-off-badge',
        hint: '官方节日活动会打折：45 → 40.50 USD', duration: 2600,
        action: { type: 'show', target: '#sim-off-badge' } },

      { scene: 'store', label: 'LTI 优先', target: '#sim-lti-badge',
        hint: '带 LTI（永久保险）标志的包优先选，保险不会过期', duration: 2800,
        action: { type: 'show', target: '#sim-lti-badge' } },

      { scene: 'store', label: '加入购物车', target: '#sim-cart-3',
        hint: '点橙色购物车按钮，把资格包加入购物车', duration: 2400,
        actions: [
          { type: 'press', target: '#sim-cart-3' },
          { type: 'text', target: '#sim-shop-cartnum', text: '1' },
          { type: 'tag', target: '#sim-shop-cart' }
        ] },

      { scene: 'checkout', label: '进入结算',
        hint: '加入购物袋后，点击“继续结账”进入流程', duration: 1800,
        actions: [
          { type: 'scene', to: 'checkout' },
          { type: 'show', targets: ['#sim-panel-cart', '#sim-continue-cart', '#sim-gift-block'] }
        ] },

      { scene: 'checkout', label: '核对购物车', target: '#sim-gift-block',
        hint: '核对资格包和金额。本篇按自用购买，保持默认即可，不要点“买来送人？”；赠礼机制后面单独讲。', duration: 3200 },

      { scene: 'checkout', label: '新增地址', target: '#sim-addr-new',
        hint: '首次购买资格包需要添加账单地址；按页面填写，格式合法即可（模拟不会核查）', duration: 3000,
        actions: [
          { type: 'show', target: '#sim-cart-check' },
          { type: 'hide', target: '#sim-panel-cart' },
          { type: 'show', target: '#sim-panel-addr' },
          { type: 'hide', target: '#sim-continue-cart' },
          { type: 'show', target: '#sim-continue-address' },
          { type: 'type', target: '#sim-addr-first', text: 'Ming' },
          { type: 'type', target: '#sim-addr-last', text: 'Zhang' },
          { type: 'type', target: '#sim-addr-line', text: '1 Anvil 250000' },
          { type: 'type', target: '#sim-addr-country', text: 'China' }
        ] },

      { scene: 'checkout', label: '查看免责声明', target: '#sim-disc-jump',
        hint: '点击继续付款后会显示免责声明，点“跳转到底部”查看并勾选同意', duration: 2600,
        action: { type: 'show', target: '#sim-disc' } },

      { scene: 'checkout', label: '同意条款', target: '#sim-agree-wrap',
        hint: '必须勾选同意服务条款才能继续', duration: 2400,
        actions: [
          { type: 'check', targets: ['#sim-agree'] },
          { type: 'arrow', from: '#sim-disc-jump', to: '#sim-agree-wrap' }
        ] },

      { scene: 'checkout', label: '关闭声明', target: '#sim-disc-agree-btn', hintPlace: 'top',
        hint: '勾选条款并点击“我同意”，进入付款方式选择', duration: 2200,
        actions: [
          { type: 'press', target: '#sim-disc-agree-btn' },
          { type: 'hide', target: '#sim-disc' },
          { type: 'hide', target: '#sim-arrow-layer' },
          { type: 'hide', target: '#sim-panel-addr' },
          { type: 'show', target: '#sim-address-check' },
          { type: 'show', target: '#sim-panel-pay' },
          { type: 'hide', target: '#sim-continue-address' },
          { type: 'show', target: '#sim-summary-terms' },
          { type: 'hide', target: '#sim-gift-block' }
        ] },

      { scene: 'checkout', label: '选支付方式', target: '#sim-pay-tabs',
        hint: '选择付款方式：支付宝、微信支付、信用卡或 PayPal', duration: 2600,
        action: { type: 'tag', target: '#sim-pay-alipay' } },

      { scene: 'checkout', label: '确认付款', target: '#sim-pay-btn',
        hint: '核对总价后点击所选付款方式的按钮（教学演示不会真实扣款）', duration: 2400,
        action: { type: 'press', target: '#sim-pay-btn' } },

      { scene: 'checkout', label: '购买成功', target: '#sim-panel-pay',
        hint: '付款后资格包进入机库，可在 My Hangar 查看', duration: 3000,
        actions: [
          { type: 'show', target: '#sim-payment-check' },
          { type: 'success' }
        ] }
    ]
  };
