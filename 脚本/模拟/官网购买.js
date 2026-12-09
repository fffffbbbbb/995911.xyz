// RSI 官网购买类别教学：卡片目录 + 重绘商店页面步骤动画。
// 卡片缩略图取自教程素材；弹窗页面为教学模拟，不连接 RSI，也不执行购买。

const purchaseTypes = [
  {
    id: 'ccu', title: 'CCU（舰船升级包）', category: '舰船升级', image: '官网购买1.avif',
    summary: '把符合条件的机库舰船升级到目标舰船。', kind: 'upgrade',
    source: { label: 'RSI 舰船升级说明', url: 'https://support.robertsspaceindustries.com/hc/en-us/articles/115010056848-Ship-Upgrades-CCUs' },
    steps: [
      { title: '先选升级起点', focus: 'source', copy: '在左侧选择账号机库里符合条件的来源舰船。升级工具会列出适用的起点；并非任意舰船都能套用同一张 CCU。' },
      { title: '再选目标舰船', focus: 'target', copy: '在右侧搜索或浏览目标舰船，核对准确型号和变体。升级只能向更高价值的目标进行，不能用来降级。' },
      { title: '检查差价与升级内容', focus: 'price', copy: '确认升级前后的舰船、应付差价及商品说明。标准升级通常只更换 pledge 中的基础舰船，目标船整船购买时附带的其他内容不会自动加入。' },
      { title: '应用前再确认一次', focus: 'apply', copy: '购买升级凭证后，还需在账号机库中应用才会改变舰船。RSI 说明升级应用后不能直接撤销；先确认路线和目标再操作。', caution: true }
    ]
  },
  {
    id: 'wbccu', title: 'WBCCU（战争债券升级）', category: 'Warbond 升级', image: '官网购买2.avif',
    summary: '限时升级优惠；折扣、付款和保险条件要看商品详情。', kind: 'catalog',
    source: { label: 'RSI 舰船升级说明', url: 'https://support.robertsspaceindustries.com/hc/en-us/articles/115010056848-Ship-Upgrades-CCUs' },
    steps: [
      { title: 'WBCCU 仍是舰船升级', focus: 'category', copy: '它仍然是一张从起点舰船升到目标舰船的升级凭证。“Warbond”表示它附带特定销售或付款条件，不是另一种整船。' },
      { title: '核对优惠和付款要求', focus: 'warbond', copy: '比较商品当前显示的价格和优惠说明。Warbond pledge 不能使用 Store Credit 付款；不要仅凭橙色标签推断折扣幅度或活动期限。' },
      { title: '逐项检查保险等附加内容', focus: 'insurance', copy: '部分 Warbond Upgrade 会写明额外保险等内容，具体以该升级条目的说明为准；普通升级不会自动继承目标舰船整船购买时的附加物品。' }
    ]
  },
  {
    id: 'standalone', title: '整船（Standalone Ship）', category: '独立舰船', image: '官网购买3.avif',
    summary: '独立购买一艘舰船；商品本身不等于游戏资格包。', kind: 'catalog',
    source: { label: 'RSI Pledges FAQ', url: 'https://support.robertsspaceindustries.com/hc/en-us/articles/115013194987-Pledges-FAQ' },
    steps: [
      { title: '这是单独舰船 pledge', focus: 'category', copy: '整船商品用于把一艘舰船加入账号机库。通过类别、搜索和筛选找到目标后，再打开商品详情核对包含内容。' },
      { title: '对照舰船与商品条目', focus: 'ship', copy: '检查具体型号、变体、价格、保险和额外物品。舰船主图相似不代表 pledge 内容相同，最终以商品详情为准。' },
      { title: '确认账号已有游戏资格', focus: 'access', copy: '单独购买舰船不等于获得 Star Citizen 游戏访问资格。若目标是开始游玩，应确认账号已经有符合要求的 Game Package。' }
    ]
  },
  {
    id: 'oc', title: 'OC（原始概念船）', category: '原始概念发售', image: '官网购买4.avif',
    summary: '舰船概念阶段的发售项目；交付、附加内容和保险依商品而定。', kind: 'catalog',
    source: { label: 'RSI 舰船保险 FAQ', url: 'https://support.robertsspaceindustries.com/hc/en-us/articles/360000093467-Ship-Insurance-FAQs' },
    steps: [
      { title: '先看清概念发售状态', focus: 'concept', copy: '原始概念船可能仍处在开发阶段。查看商品说明中的当前状态和包含项目，不要把概念图当成已经可在游戏中使用的成品。' },
      { title: '附加内容按当次商品为准', focus: 'contents', copy: '保险、涂装、装饰或其他奖励会因具体发售条目不同而变化；不要把过去另一艘船的发售待遇套用到当前商品。' },
      { title: '不要默认附带 LTI', focus: 'insurance', copy: '只有商品明确注明包含 LTI，才按含 LTI 理解。概念发售本身不保证永久保险；同时确认自己接受舰船仍在开发中的不确定性。', caution: true }
    ]
  },
  {
    id: 'package', title: '资格包（Game Package）', category: '游戏包', image: '官网购买5.avif',
    summary: '通常包含 Star Citizen 游戏访问资格、舰船及其他包内项目。', kind: 'packages',
    source: { label: 'RSI Pledges FAQ', url: 'https://support.robertsspaceindustries.com/hc/en-us/articles/115013194987-Pledges-FAQ' },
    steps: [
      { title: '先确认是否包含游戏资格', focus: 'access', copy: 'Game Package 是新玩家开始游玩的关键商品类型。购买前在详情中确认明确包含 Star Citizen 游戏访问资格；单独舰船 pledge 不能替代资格包。' },
      { title: '舰船只是包内的一部分', focus: 'ship', copy: '不同资格包可能搭配不同舰船、保险和数字物品。比较商品时展开包含内容清单，不要只按主图或标题判断。' },
      { title: '确认整包内容后再选择', focus: 'contents', copy: '检查包内项目、用途和账号已有资格。RSI 的 Game Package 通常包含游戏和舰船；实际内容仍以当前商品详情为准。' }
    ]
  },
  {
    id: 'extras', title: '组合包／外观装备／订阅', category: '其他商品', image: '官网购买6.avif',
    summary: '这类页面包含多项组合、外观装备和订阅方案，逐项核对内容。', kind: 'extras',
    source: { label: 'RSI Pledges FAQ', url: 'https://support.robertsspaceindustries.com/hc/en-us/articles/115013194987-Pledges-FAQ' },
    steps: [
      { title: '组合包先展开内容清单', focus: 'bundle', copy: '组合包可能包含多艘舰船和其他物品。确认整包组成、价格与限制；组合包中的舰船通常不能拆分成独立商品。' },
      { title: '外观与装备看适用项目', focus: 'cosmetics', copy: '涂装、护甲和装备等商品，重点核对适用对象、包含数量及是否已经拥有。它们与游戏资格包是不同的商品用途。' },
      { title: '订阅比较档位和周期', focus: 'subscription', copy: '查看订阅档位、周期选择和权益清单。页面中的金额、奖励和优惠会随时间变化，不把截图中的价格当作当前报价。' },
      { title: '最后核对结账信息', focus: 'checkout', copy: '下单前回看商品数量、包含内容、付款来源和总价。模拟页面只讲解如何辨认，不会提交订单或处理付款。', caution: true }
    ]
  }
];

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function shipArt(index) {
  return `<svg viewBox="0 0 180 94" aria-hidden="true" class="store-purchase-ship-art ship-variant-${index % 4}">
    <path d="M21 57 65 42l22-26 17 2 11 20 43 14-6 13-47 3-19 14-16-1-11-13-34 2z"/>
    <path d="m66 43 27 4 14-8-6-17M82 64l-9 15m42-16 15 10M34 56l16 8"/>
    <circle cx="96" cy="47" r="4"/>
  </svg>`;
}

function mockHeader(category) {
  return `<header class="store-purchase-mock-header"><div class="store-purchase-brand"><b>RSI</b><i></i><strong>Pledge Store</strong></div><nav><span>游戏包</span><span>船舶</span><span>涂料</span><span>周边商品</span><span class="is-current">其他</span></nav><span class="store-purchase-cart">🛒 <b>0</b></span></header>
    <div class="store-purchase-mock-toolbar"><div><small>按类别购物：</small><strong>${escapeHtml(category.category)}</strong><span class="store-purchase-chevron">⌄</span></div><div class="store-purchase-search">⌕　搜索舰船或商品</div></div>`;
}

function mockProductCard(label, index, focusKey, badge = '', partKey = label) {
  const emphasis = focusKey === partKey ? ' is-focus' : '';
  return `<article class="store-purchase-product${emphasis}" data-part="${escapeHtml(partKey)}">
    <div class="store-purchase-product-art">${shipArt(index)}${badge ? `<span class="store-purchase-product-badge">${escapeHtml(badge)}</span>` : ''}</div>
    <div class="store-purchase-product-info"><b>${escapeHtml(label)}</b><small>商品详情 · 包含内容以页面说明为准</small><span>价格以当前 RSI 页面为准</span></div>
    <button type="button" tabindex="-1" aria-hidden="true">🛒</button>
  </article>`;
}

function renderUpgrade(category, step) {
  return `${mockHeader(category)}<main class="store-purchase-upgrade">
    <div class="store-purchase-upgrade-heading"><div><small>SHIP UPGRADE</small><h4>舰船升级</h4></div><span>搜索并选择升级路线</span></div>
    <div class="store-purchase-upgrade-columns">
      <section class="store-purchase-picker${step.focus === 'source' ? ' is-focus' : ''}" data-part="source"><header><b>来源舰船</b><span>FROM</span></header><div class="store-purchase-search">⌕　搜索已拥有的舰船</div>${mockProductCard('账号机库中的来源舰船', 1, '')}${mockProductCard('符合条件的另一艘舰船', 2, '')}<small>仅列出当前升级工具可用的选项</small></section>
      <span class="store-purchase-route-arrow">→</span>
      <section class="store-purchase-picker${step.focus === 'target' ? ' is-focus' : ''}" data-part="target"><header><b>目标舰船</b><span>TO</span></header><div class="store-purchase-search">⌕　搜索目标舰船</div>${mockProductCard('目标舰船示例 A', 3, '')}${mockProductCard('目标舰船示例 B', 0, '')}<small>核对型号、变体和可用性</small></section>
    </div>
    <footer class="store-purchase-upgrade-footer"><div class="store-purchase-upgrade-price${step.focus === 'price' ? ' is-focus' : ''}" data-part="price"><small>升级差价</small><b>以商品详情和购物车为准</b></div><button type="button" tabindex="-1" class="store-purchase-orange${step.focus === 'apply' ? ' is-focus' : ''}" data-part="apply">加入购物车</button></footer>
  </main>`;
}

function renderCatalog(category, step) {
  const productNames = ['示例舰船 A', '示例舰船 B', '示例舰船 C', '示例舰船 D', '示例舰船 E', '示例舰船 F'];
  const badge = category.id === 'wbccu' ? 'Warbond Edition' : category.id === 'oc' ? '概念发售' : '';
  return `${mockHeader(category)}<main class="store-purchase-catalog">
    <div class="store-purchase-catalog-controls"><button type="button" tabindex="-1">⌕ 筛选器</button><button type="button" tabindex="-1">排序方式：相关性　⌄</button><span>示例界面 · 商品名称与金额已省略</span></div>
    <div class="store-purchase-product-grid">${productNames.map((name, index) => mockProductCard(name, index, step.focus === 'ship' && index === 2 ? 'ship' : '', badge && (index === 1 || index === 4) ? badge : '', step.focus === 'ship' && index === 2 ? 'ship' : `product-${index}`)).join('')}</div>
    <div class="store-purchase-category-note${['category', 'access', 'insurance', 'warbond', 'concept', 'contents'].includes(step.focus) ? ' is-focus' : ''}" data-part="${escapeHtml(step.focus)}">${category.id === 'wbccu' ? 'Warbond 升级：检查付款条件和升级说明' : category.id === 'oc' ? '概念商品：查看交付状态、保险和包含内容' : category.id === 'package' ? 'Game Package：在商品详情核对游戏访问资格与包内项目' : '商品详情：核对类型、价格、库存和包含内容'}</div>
  </main>`;
}

function renderExtras(category, step) {
  const tabForFocus = step.focus === 'bundle' ? '组合包' : step.focus === 'cosmetics' ? '涂装与装备' : step.focus === 'subscription' ? '订阅' : '购物车';
  if (step.focus === 'subscription') {
    return `${mockHeader(category)}<main class="store-purchase-subscriptions"><div class="store-purchase-subscription-title"><small>RSI SUBSCRIBERS</small><h4>成为订阅者</h4><span>每月享受订阅权益</span></div><div class="store-purchase-cycle${step.focus === 'checkout' ? ' is-focus' : ''}" data-part="checkout"><span>循环计划</span><b class="store-purchase-switch"><i></i></b><span>一次性购买</span></div><div class="store-purchase-plans"><article><small>CENTURION</small><h5>基础档位</h5><p>查看此档包含的订阅权益</p><div>权益项目　＋</div><div>奖励内容　＋</div></article><article class="is-focus" data-part="subscription"><small>IMPERATOR</small><h5>进阶档位</h5><p>比较权益后再决定周期</p><div>权益项目　＋</div><div>奖励内容　＋</div></article></div><button class="store-purchase-orange" type="button" tabindex="-1">购买订阅</button></main>`;
  }
  if (step.focus === 'checkout') {
    return `${mockHeader(category)}<main class="store-purchase-checkout"><section><h4>您的订单中的商品</h4><article><div class="store-purchase-checkout-art">▱</div><div><b>组合包示例</b><small>物品数量与包含内容以商品页为准</small></div><span>商品价格</span></article><article><div class="store-purchase-checkout-art">◇</div><div><b>外观装备示例</b><small>确认适用对象及已拥有项目</small></div><span>商品价格</span></article><div class="store-purchase-checkout-coupon">添加优惠券　⌄</div></section><aside><h4>订单摘要</h4><p><span>小计</span><b>金额以 RSI 当前页面为准</b></p><p class="is-total"><span>总计</span><b>结账前再次核对</b></p><button class="store-purchase-orange is-focus" type="button" tabindex="-1">继续结账</button><small>演示按钮不可用，不会创建订单或扣款</small></aside></main>`;
  }
  return `${mockHeader(category)}<main class="store-purchase-extras"><div class="store-purchase-tabs">${['舰船组合包', '涂装与装备', '订阅'].map(tab => `<span class="${tab === tabForFocus ? 'is-current' : ''}">${tab}</span>`).join('')}</div><div class="store-purchase-product-grid">${['组合项目 A', '组合项目 B', '外观项目 C', '装备项目 D'].map((name, index) => {
    const part = step.focus === 'bundle' && index < 2 ? 'bundle' : step.focus === 'cosmetics' && index > 1 ? 'cosmetics' : `product-${index}`;
    return mockProductCard(name, index, part === step.focus ? step.focus : '', '', part);
  }).join('')}</div><div class="store-purchase-category-note${step.focus === 'bundle' || step.focus === 'cosmetics' ? ' is-focus' : ''}" data-part="${step.focus}">${step.focus === 'bundle' ? '展开清单，检查组合包包含的舰船和物品' : '查看适用对象、数量及商品说明'}</div></main>`;
}

function renderMockup(category, step) {
  const body = category.kind === 'upgrade' ? renderUpgrade(category, step)
    : category.kind === 'extras' ? renderExtras(category, step)
    : renderCatalog(category, step);
  return `<div class="store-purchase-mock" data-focus="${escapeHtml(step.focus)}"><div class="store-purchase-mock-caption"><span>RSI 商店界面重绘示意</span><span>${escapeHtml(category.category)}</span></div>${body}<div class="store-purchase-mock-bottom"><span>教学模拟 · 不会连接 RSI 或提交订单</span></div></div>`;
}

export function mountOfficialStoreGuide(host) {
  const root = document.createElement('section');
  root.className = 'store-purchase-guide';
  root.innerHTML = `
    <div class="store-purchase-disclaimer"><b>教学模拟页面，非官网</b><span>页面布局参考教程截图；商品、价格和库存以 RSI 当前页面为准</span></div>
    <header class="store-purchase-head"><div><small>RSI PLEDGE STORE / 商品指南</small><h3>选择商品类型，播放页面演示</h3><p>卡片中的图片用于识别原教程截图；弹窗会重绘商店界面并逐步讲解购买前要核对的内容。</p></div><span class="store-purchase-count">6 类商品</span></header>
    <div class="store-purchase-grid"></div>
    <p class="store-purchase-foot">模拟界面不会登录账号、加入真实购物车或提交付款。规则说明附有 RSI 官方资料入口。</p>
  `;
  host.appendChild(root);

  const grid = root.querySelector('.store-purchase-grid');
  const tilesMarkup = purchaseTypes.map(category => `
    <button class="store-purchase-tile" type="button" data-category="${category.id}" aria-pressed="false" aria-label="播放${escapeHtml(category.title)}动画讲解">
      <span class="store-purchase-tile-image"><img src="/${encodeURI(category.image)}" alt="${escapeHtml(category.title)}教程截图" loading="lazy"><span>${escapeHtml(category.category)}</span></span>
      <span class="store-purchase-tile-copy"><b>${escapeHtml(category.title)}</b><small>${escapeHtml(category.summary)}</small><i>点击播放讲解　›</i></span>
    </button>`).join('');
  grid.innerHTML = tilesMarkup;

  const viewer = document.createElement('div');
  viewer.className = 'store-purchase-viewer';
  viewer.hidden = true;
  viewer.innerHTML = `
    <div class="store-purchase-backdrop" data-close="true"></div>
    <section class="store-purchase-dialog" role="dialog" aria-modal="true" aria-labelledby="store-purchase-dialog-title">
      <header class="store-purchase-dialog-head"><div><small class="store-purchase-dialog-label"></small><h3 id="store-purchase-dialog-title"></h3></div><button class="store-purchase-close" type="button" aria-label="关闭讲解">×</button></header>
      <div class="store-purchase-dialog-content"><div class="store-purchase-stage" aria-label="重绘的 RSI 商店教学模拟页面"></div><div class="store-purchase-explanation" aria-live="polite"><span class="store-purchase-step-count"></span><h4 class="store-purchase-step-title"></h4><p class="store-purchase-step-copy"></p><a class="store-purchase-source" target="_blank" rel="noopener noreferrer"></a><div class="store-purchase-dots"></div></div></div>
      <footer class="store-purchase-controls"><div><button type="button" data-action="previous">上一步</button><button type="button" data-action="toggle">暂停</button><button type="button" data-action="next">下一步</button><button type="button" data-action="restart">重播</button></div><span class="store-purchase-status"></span></footer>
      <p class="store-purchase-dialog-note">这是教学模拟页面，非官网。不会连接 RSI、读取账号信息、加入购物车或提交订单。</p>
    </section>`;
  document.body.appendChild(viewer);

  const dialogTitle = viewer.querySelector('#store-purchase-dialog-title');
  const dialogLabel = viewer.querySelector('.store-purchase-dialog-label');
  const stage = viewer.querySelector('.store-purchase-stage');
  const stepCount = viewer.querySelector('.store-purchase-step-count');
  const stepTitle = viewer.querySelector('.store-purchase-step-title');
  const stepCopy = viewer.querySelector('.store-purchase-step-copy');
  const sourceLink = viewer.querySelector('.store-purchase-source');
  const dots = viewer.querySelector('.store-purchase-dots');
  const status = viewer.querySelector('.store-purchase-status');
  const toggle = viewer.querySelector('[data-action="toggle"]');
  const previous = viewer.querySelector('[data-action="previous"]');
  const next = viewer.querySelector('[data-action="next"]');
  const closeButton = viewer.querySelector('.store-purchase-close');
  let activeCategory = null;
  let activeTile = null;
  let stepIndex = 0;
  let playing = false;
  let timer = 0;
  let savedBodyOverflow = '';

  function stopTimer() {
    window.clearTimeout(timer);
    timer = 0;
  }

  function renderStep() {
    if (!activeCategory) return;
    const step = activeCategory.steps[stepIndex];
    dialogTitle.textContent = activeCategory.title;
    dialogLabel.textContent = activeCategory.category;
    stage.innerHTML = renderMockup(activeCategory, step);
    stage.dataset.step = String(stepIndex);
    stepCount.textContent = `讲解 ${stepIndex + 1} / ${activeCategory.steps.length}`;
    stepTitle.textContent = step.title;
    stepCopy.textContent = step.copy;
    stepCopy.classList.toggle('is-caution', Boolean(step.caution));
    sourceLink.href = activeCategory.source.url;
    sourceLink.textContent = `${activeCategory.source.label} ↗`;
    dots.innerHTML = activeCategory.steps.map((item, index) => `<button class="store-purchase-dot${index === stepIndex ? ' is-current' : ''}" type="button" data-step="${index}" aria-label="播放第 ${index + 1} 步：${escapeHtml(item.title)}"></button>`).join('');
    toggle.textContent = playing ? '暂停' : '播放';
    previous.disabled = stepIndex === 0;
    next.disabled = stepIndex === activeCategory.steps.length - 1;
    status.textContent = playing ? '动画演示中' : '可手动逐步查看';
  }

  function scheduleNext() {
    stopTimer();
    if (!playing || !activeCategory) return;
    timer = window.setTimeout(() => {
      if (stepIndex >= activeCategory.steps.length - 1) {
        playing = false;
        renderStep();
        return;
      }
      stepIndex += 1;
      renderStep();
      scheduleNext();
    }, Math.min(9000, Math.max(6500, 4800 + (activeCategory.steps[stepIndex]?.copy.length || 0) * 28)));
  }

  function openCategory(category, tile) {
    stopTimer();
    activeCategory = category;
    activeTile = tile;
    stepIndex = 0;
    playing = true;
    root.querySelectorAll('.store-purchase-tile').forEach(item => item.setAttribute('aria-pressed', String(item === tile)));
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    viewer.hidden = false;
    renderStep();
    scheduleNext();
    closeButton.focus();
  }

  function closeViewer() {
    stopTimer();
    playing = false;
    viewer.hidden = true;
    document.body.style.overflow = savedBodyOverflow;
    if (activeTile) activeTile.focus();
  }

  grid.addEventListener('click', event => {
    const tile = event.target.closest('.store-purchase-tile');
    if (!tile) return;
    const category = purchaseTypes.find(item => item.id === tile.dataset.category);
    if (category) openCategory(category, tile);
  });

  viewer.addEventListener('click', event => {
    if (event.target.closest('[data-close="true"]') || event.target.closest('.store-purchase-close')) {
      closeViewer();
      return;
    }
    const dot = event.target.closest('[data-step]');
    if (dot && activeCategory) {
      stepIndex = Number(dot.dataset.step);
      renderStep();
      if (playing) scheduleNext();
      return;
    }
    const button = event.target.closest('[data-action]');
    if (!button || !activeCategory) return;
    if (button.dataset.action === 'toggle') {
      playing = !playing;
      if (playing && stepIndex === activeCategory.steps.length - 1) stepIndex = 0;
      renderStep();
      if (playing) scheduleNext(); else stopTimer();
    } else if (button.dataset.action === 'restart') {
      stepIndex = 0;
      playing = true;
      renderStep();
      scheduleNext();
    } else if (button.dataset.action === 'previous' && stepIndex > 0) {
      stepIndex -= 1;
      renderStep();
      if (playing) scheduleNext();
    } else if (button.dataset.action === 'next' && stepIndex < activeCategory.steps.length - 1) {
      stepIndex += 1;
      renderStep();
      if (playing) scheduleNext();
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !viewer.hidden) closeViewer();
  });
}
