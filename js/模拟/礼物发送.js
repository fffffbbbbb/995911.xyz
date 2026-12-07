// 礼物发送双流程教学模拟。页面由 HTML/CSS 自绘，不连接 RSI，也不提交订单。

const sendFlows = [
  {
    id: 'legacy',
    title: '旧规则：从机库发送',
    badge: '旧物品 · My Hangar',
    period: '适用于 2026-10-30 前购入的合资格物品',
    summary: '在 My Hangar 展开物品，点 Gift 并填写收件人信息。',
    scenes: [
      { id: 'hangar', title: '在机库物品上点 Gift', copy: '找到符合旧规则的机库物品，展开条目后点击 Gift。这里展示的是赠送者发起礼物，不是收礼步骤。' },
      { id: 'details', title: '填写收件人并确认赠送', copy: '在“赠送你的承诺”窗口填写收件人姓名和邮箱，再由赠送者本人点击 Gift 确认。不要把账号密码交给收件人或第三方。' },
      { id: 'sent', title: '看到绿色提示即表示已发出', copy: '机库中的 Gift 状态变绿，并提示礼物承诺已发送到收件人邮箱。收件人之后仍需按邮件指引接受礼物；领取后物品会绑定到对方账号。' }
    ]
  },
  {
    id: 'current',
    title: '新规则：结账时作为礼物购买',
    badge: '新购买 · 购物车结账',
    period: '适用于 2026-10-30 起购入的物品',
    summary: '先勾选礼物购买，再填写收件人，完成正常付款。',
    scenes: [
      { id: 'cart', title: '在购物车选择作为礼物购买', copy: '购物车默认是自用。确实要送人时，展开右侧订单摘要并选择“作为礼物购买？”。' },
      { id: 'add-recipient', title: '打开收件人信息', copy: '选中作为礼物购买后，原本的“继续结账”按钮会改为“添加收件人信息”，按钮样式保持不变；下方可取消赠送。' },
      { id: 'recipient', title: '填写邮箱或 RSI Handle', copy: '选择通过电子邮件发送，或填写 RSI Handle 查找已验证账号；可添加个人留言。确认信息后回到购物车。' },
      { id: 'checkout', title: '按正常流程完成结账', copy: '核对礼物与收件人后继续选择付款方式并下单。该模拟只演示页面，不会发起付款，也不会保存填写内容。' },
      { id: 'delivered', title: '付款完成后发送，30 天内领取', copy: '订单完成后，收件人通过邮件取得一次性兑换码并到 RSI 官网兑换。未在 30 天内领取的礼物会自动取消并退款给赠送者。' }
    ]
  }
];

function sceneMarkup(sceneId) {
  const top = '<div class="sim-gift-send-top"><span class="sim-gift-send-logo">RSI</span><b>STAR CITIZEN · 账户中心</b><span>教学模拟</span></div>';
  const storeTop = '<div class="sim-gift-send-top"><span class="sim-gift-send-logo">RSI</span><b>ROBERTS SPACE INDUSTRIES</b><span>模拟画面</span></div>';
  const productArt = '<span class="sim-gift-send-product-art" aria-hidden="true"><i></i><b></b><em></em></span>';
  const item = '<div class="sim-gift-send-item">' + productArt + '<span><b>独立载具 · 示例</b><small>数字商品 · 此画面仅模拟布局</small></span><strong>$XX.XX</strong></div>';
  const cartHeading = '<div class="sim-gift-send-cart-heading"><div><span class="sim-gift-send-cart-check">✓</span><b>购物袋</b><small>1 件商品</small></div><a>编辑</a></div>';
  const cartProduct = '<section class="sim-gift-send-cart-products"><div class="sim-gift-send-cart-products-head"><b>购物车中的商品 [1]</b><button tabindex="-1">删除所有项目</button></div><div class="sim-gift-send-cart-row">' + productArt + '<div class="sim-gift-send-cart-description"><b>独立载具 · 示例型号</b><small>✦　独立舰船</small><span>飞行准备就绪</span></div><div class="sim-gift-send-quantity"><span>▤</span><b>1</b><span>＋</span></div><div class="sim-gift-send-cart-price"><small>礼物商品</small><b>$XX.XX</b></div></div></section>';

  function hangarPage() {
    const title = '<div class="sim-gift-send-hangar-profile"><div class="sim-gift-send-profile-art">' + productArt + '</div><div class="sim-gift-send-profile-copy"><h4>STANDALONE SHIP · 示例载具</h4><small class="sim-gift-send-attributed">ATTRIBUTED</small><div><span>Created: 2026-10-10（示意）</span><span>Contains: 示例载具和附属物品</span></div></div><b class="sim-gift-send-expand">▼</b></div>';
    const actions = '<div class="sim-gift-send-hangar-actions"><h4>Items</h4><div><button tabindex="-1" class="sim-gift-send-exchange">⊘　Exchange</button><span class="sim-gift-send-focus"><button tabindex="-1" class="sim-gift-send-gift-button">♧　Gift</button><em>点击 Gift 开始赠送</em></span></div></div>';
    return '<div class="sim-gift-send-screen sim-gift-send-hangar-screen">' + top + '<div class="sim-gift-send-account-nav"><span>MY ACCOUNT</span><span>飞船</span><span>机库</span><span>支持</span><i>示例账号</i></div>' + title + actions + '<div class="sim-gift-send-items-list"><article>' + productArt + '<div><b>示例载具</b><i>Ship</i><small>Example Manufacturer</small></div></article><article class="sim-gift-send-insurance"><span class="sim-gift-send-shield">＋</span><div><b>6 MONTH INSURANCE</b><i>Insurance</i></div></article><h5>ALSO CONTAINS</h5><div class="sim-gift-send-contains"><span>▪</span> Self-Land Hangar</div></div><div class="sim-gift-send-hangar-disclaimer">此示意物品仅用于说明礼物按钮位置，不代表真实物品资格。</div></div>';
  }

  function promisePage(isSent) {
    const sentNotice = isSent ? '<div class="sim-gift-send-promise-sent-notice"><span class="sim-gift-send-promise-sent-icon">✓</span><span><b>赠送承诺已发送至 p***@example.net</b><small>注意：您可以在领取礼物之前随时取消礼物。</small></span></div>' : '';
    return '<div class="sim-gift-send-screen sim-gift-send-promise-screen">' + top + '<div class="sim-gift-send-promise-frame"><div class="sim-gift-send-promise"><header><b>▷　赠送你的承诺</b><span>×</span></header><div class="sim-gift-send-promise-rule"></div>' + sentNotice + '<p>你即将通过电子邮件将你的 <strong>独立载具 · 示例</strong> 承诺赠送给另一位公民。一旦承诺被接受，物品将转移到收件人的账号。在此之前，你可以随时取消这份礼物。</p><p class="sim-gift-send-red">一旦礼物被领取，它将绑定在收礼人的账户中，无法再次赠送。</p><label>请输入您的密码以确认：<span class="sim-gift-send-input sim-gift-send-password">••••••••••</span></label><div class="sim-gift-send-recipient-prompt">我们该把这份礼物送给谁？</div><label>收件人姓名<span class="sim-gift-send-input">示例玩家</span></label><label>收件人邮箱<span class="sim-gift-send-input">pilot@example.net</span></label><button tabindex="-1" class="sim-gift-send-legacy-submit' + (isSent ? ' is-sent' : '') + '"><span>◴</span>　礼物</button><div class="sim-gift-send-promise-rule is-bottom"></div></div></div></div>';
  }

  function cartScreen(giftState) {
    const isRecipientStep = giftState === 'recipient';
    const gift = isRecipientStep
      ? '<div class="sim-gift-send-cancel">×　取消赠送 <span>›</span></div>'
      : '<div class="sim-gift-send-focus sim-gift-send-gift-choice"><div><span class="sim-gift-send-gift-icon">♧</span><b>作为礼物购买？</b></div><span class="sim-gift-send-chevron">›</span><em>默认自用；要送人时点这里</em></div>';
    const actionText = isRecipientStep ? '添加收件人信息' : '继续结账';
    return '<aside class="sim-gift-send-summary"><h4>订单摘要</h4><div class="sim-gift-send-summary-line"><b>小计 <small>[1 件]</small></b><strong>$XX.XX</strong></div><div class="sim-gift-send-coupon">添加优惠券 <span>⌄</span></div><div class="sim-gift-send-summary-total"><b>总计</b><strong>$XX.XX</strong></div><button tabindex="-1" class="sim-gift-send-orange">' + actionText + '</button><a class="sim-gift-send-return">返回商店</a>' + gift + '</aside>';
  }

  if (sceneId === 'hangar') return hangarPage();
  if (sceneId === 'details') return promisePage(false);
  if (sceneId === 'sent') return promisePage(true);

  if (sceneId === 'cart') return '<div class="sim-gift-send-screen sim-gift-send-cart-screen">' + storeTop + '<div class="sim-gift-send-cart-layout"><main>' + cartHeading + cartProduct + '<div class="sim-gift-send-cart-spacer"></div></main>' + cartScreen('self') + '</div></div>';
  if (sceneId === 'add-recipient') return '<div class="sim-gift-send-screen sim-gift-send-cart-screen">' + storeTop + '<div class="sim-gift-send-cart-layout"><main>' + cartHeading + cartProduct + '<div class="sim-gift-send-cart-spacer"></div></main>' + cartScreen('recipient') + '</div></div>';

  if (sceneId === 'recipient') return '<div class="sim-gift-send-screen sim-gift-send-recipient-screen">' + storeTop + '<div class="sim-gift-send-checkout-progress"><b>✓　购物袋 <small>1 件商品</small></b><a>编辑</a></div><section class="sim-gift-send-recipient"><div class="sim-gift-send-recipient-title"><h4>收件人信息</h4><div></div></div><h5>你想怎么送这份礼物？</h5><div class="sim-gift-send-methods"><div class="is-selected"><b>◉　通过电子邮件</b><small>发送至任意电子邮件地址</small></div><div><b>◯　作者：RSI Handle</b><small>查找已验证的 RSI 账号</small></div></div><div class="sim-gift-send-form-field"><span>收件人邮箱</span><div class="is-empty">输入收件人邮箱</div></div><small class="sim-gift-send-info">ⓘ　出于安全原因，我们无法确认此邮件是否与现有 RSI 账户关联。</small><div class="sim-gift-send-form-field sim-gift-send-message"><span>个人留言 <small>（可选）</small></span><div class="is-empty">添加一条留言</div></div><button tabindex="-1" class="sim-gift-send-recipient-confirm" disabled>确认收件人信息</button></section><div class="sim-gift-send-next-checkout"><h4>地址</h4><div></div><h4>付款</h4><div></div></div></div>';

  if (sceneId === 'checkout') return '<div class="sim-gift-send-screen sim-gift-send-cart-screen">' + storeTop + '<div class="sim-gift-send-cart-layout"><main>' + cartHeading + '<section class="sim-gift-send-payment-section"><h4>付款</h4><div class="sim-gift-send-payment-option is-selected"><b>◉　支付宝</b><span>使用支付宝付款</span></div><div class="sim-gift-send-payment-option"><b>◯　微信支付</b></div><div class="sim-gift-send-payment-option"><b>◯　信用卡</b></div><div class="sim-gift-send-payment-option"><b>◯　PayPal</b></div><small>教学示意：选择付款方式后，订单完成才会发送礼物。</small></section></main><aside class="sim-gift-send-summary"><h4>订单摘要</h4><div class="sim-gift-send-summary-line"><b>小计 <small>[1 件]</small></b><strong>$XX.XX</strong></div><div class="sim-gift-send-coupon">您的订单中的商品 <span>⌃</span></div><div class="sim-gift-send-summary-total"><b>总计</b><strong>$XX.XX</strong></div><small>下单即表示您接受服务条款和承诺政策。</small></aside></div></div>';

  return '<div class="sim-gift-send-screen sim-gift-send-delivered-screen">' + storeTop + '<div class="sim-gift-send-complete"><span>✓</span><small>ORDER COMPLETE · 模拟订单完成</small><h4>礼物已发送</h4><p>兑换码与领取链接已发送给 <b>pilot@example.net</b></p><div class="sim-gift-send-code">DEMO-CODE-ONLY</div><div class="sim-gift-send-expiry"><b>30 天领取期限</b><div><i></i></div><small>未在期限内领取 → 自动取消并退款给赠送者</small></div><p class="sim-gift-send-warning">示例兑换码不可用。真实兑换码应只交给指定收件人，并妥善保管。</p></div></div>';
}

export function mountGiftSendGuide(host) {
  const root = document.createElement('section');
  root.className = 'sim-gift-send';
  root.setAttribute('aria-label', '新旧礼物发送方式');
  root.innerHTML = '<div class="sim-gift-send-boundary"><b>规则分界：2026-10-30</b><span>按物品购入时间选择流程；卡片会打开弹窗动画</span></div>' +
    '<div class="sim-gift-send-cards"></div>' +
    '<div class="sim-gift-send-links"><a href="https://support.robertsspaceindustries.com/hc/en-us/articles/115010056868-Gift-a-Ship-or-Game-Package-to-a-Friend" target="_blank" rel="noopener noreferrer">RSI 官方赠礼说明 ↗</a><a href="https://support.robertsspaceindustries.com/hc/en-us/articles/115013325608-Gifting-FAQs" target="_blank" rel="noopener noreferrer">RSI 赠礼 FAQ ↗</a></div>' +
    '<div class="sim-gift-send-viewer" hidden><div class="sim-gift-send-backdrop" data-close="yes"></div><section class="sim-gift-send-dialog" role="dialog" aria-modal="true" aria-labelledby="sim-gift-send-title" tabindex="-1"><header><div><small class="sim-gift-send-badge"></small><h3 id="sim-gift-send-title"></h3></div><button type="button" class="sim-gift-send-close" aria-label="关闭礼物发送动画">×</button></header><div class="sim-gift-send-period"></div><div class="sim-gift-send-content"><div class="sim-gift-send-stage" aria-live="polite"></div><aside><span class="sim-gift-send-count"></span><h4 class="sim-gift-send-step-title"></h4><p class="sim-gift-send-copy"></p><div class="sim-gift-send-dots"></div></aside></div><footer><div><button data-action="prev">上一步</button><button data-action="play">暂停</button><button data-action="next">下一步</button><button data-action="restart">重播</button></div><span class="sim-gift-send-status"></span></footer><p class="sim-gift-send-footnote">教学模拟页面，非官网。页面、账号、邮箱、物品和兑换码均为虚构示意；不会连接 RSI、保存资料或提交订单。</p></section></div>';
  host.appendChild(root);

  const cards = root.querySelector('.sim-gift-send-cards');
  const viewer = root.querySelector('.sim-gift-send-viewer');
  document.body.appendChild(viewer);
  const stage = viewer.querySelector('.sim-gift-send-stage');
  const badge = viewer.querySelector('.sim-gift-send-badge');
  const title = viewer.querySelector('#sim-gift-send-title');
  const period = viewer.querySelector('.sim-gift-send-period');
  const count = viewer.querySelector('.sim-gift-send-count');
  const stepTitle = viewer.querySelector('.sim-gift-send-step-title');
  const copy = viewer.querySelector('.sim-gift-send-copy');
  const dots = viewer.querySelector('.sim-gift-send-dots');
  const status = viewer.querySelector('.sim-gift-send-status');
  const playButton = viewer.querySelector('[data-action="play"]');
  const previousButton = viewer.querySelector('[data-action="prev"]');
  const nextButton = viewer.querySelector('[data-action="next"]');
  let selected = null;
  let index = 0;
  let playing = false;
  let timer = 0;

  cards.innerHTML = sendFlows.map(flow => '<button type="button" class="sim-gift-send-card sim-gift-send-card--' + flow.id + '" data-flow="' + flow.id + '"><span class="sim-gift-send-art"><i></i><b>' + (flow.id === 'legacy' ? 'MY HANGAR' : 'PLEDGE STORE') + '</b><em>' + (flow.id === 'legacy' ? 'GIFT' : 'SEND') + '</em></span><span class="sim-gift-send-card-copy"><small>' + flow.period + '</small><b>' + flow.title + '</b><span>' + flow.summary + '</span><i>点击播放发送流程 →</i></span></button>').join('');

  function stop() { window.clearTimeout(timer); timer = 0; }
  function render() {
    if (!selected) return;
    const step = selected.scenes[index];
    badge.textContent = selected.badge;
    title.textContent = selected.title;
    period.textContent = selected.period;
    count.textContent = '步骤 ' + (index + 1) + ' / ' + selected.scenes.length;
    stepTitle.textContent = step.title;
    copy.textContent = step.copy;
    stage.innerHTML = sceneMarkup(step.id);
    stage.dataset.scene = step.id;
    dots.innerHTML = selected.scenes.map((scene, i) => '<button type="button" class="sim-gift-send-dot' + (index === i ? ' is-current' : '') + '" data-index="' + i + '" aria-label="播放第 ' + (i + 1) + ' 步"></button>').join('');
    playButton.textContent = playing ? '暂停' : '播放';
    previousButton.disabled = index === 0;
    nextButton.disabled = index === selected.scenes.length - 1;
    status.textContent = playing ? '自动演示中' : '可逐步查看';
  }
  function schedule() {
    stop();
    if (!playing || !selected) return;
    timer = window.setTimeout(() => {
      if (index >= selected.scenes.length - 1) { playing = false; render(); return; }
      index += 1; render(); schedule();
    }, 4300);
  }
  function close() {
    stop(); playing = false; viewer.hidden = true; document.body.classList.remove('sim-gift-send-open');
    const card = selected && cards.querySelector('[data-flow="' + selected.id + '"]');
    if (card) card.focus();
  }
  cards.addEventListener('click', event => {
    const card = event.target.closest('[data-flow]');
    if (!card) return;
    selected = sendFlows.find(flow => flow.id === card.dataset.flow);
    index = 0; playing = true; viewer.hidden = false; document.body.classList.add('sim-gift-send-open');
    render(); schedule(); viewer.querySelector('.sim-gift-send-close').focus();
  });
  viewer.addEventListener('click', event => {
    if (event.target.closest('[data-close="yes"]') || event.target.closest('.sim-gift-send-close')) { close(); return; }
    const dot = event.target.closest('[data-index]');
    if (dot) { index = Number(dot.dataset.index); render(); if (playing) schedule(); return; }
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'play') { playing = !playing; if (playing && index === selected.scenes.length - 1) index = 0; render(); playing ? schedule() : stop(); }
    if (action === 'restart') { index = 0; playing = true; render(); schedule(); }
    if (action === 'prev' && index > 0) { index -= 1; render(); if (playing) schedule(); }
    if (action === 'next' && index < selected.scenes.length - 1) { index += 1; render(); if (playing) schedule(); }
  });
  viewer.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !viewer.hidden) close();
  });
}
