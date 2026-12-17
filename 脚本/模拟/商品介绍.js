// 商品类型卡片目录及单项动画讲解。
// 卡片截图来自项目现有教程图片；风险卡片和升级链用页面元素绘制示意图。
// 不连接 RSI，不执行购买，也不收集账号信息。

const productTypes = [
  {
    id: 'ccu', title: '舰船升级包 · CCU', label: '舰船升级', thumb: '商品介绍1.avif', image: '商品介绍1.avif',
    summary: '用升级凭证把符合条件的机库舰船换成目标舰船。',
    steps: [
      { title: 'CCU 是升级凭证', copy: '购买的是一项从起点舰船到目标舰船的升级，不是直接购买一艘新的完整舰船。', focus: '升级商品', box: [20, 4, 77, 13] },
      { title: '先核对起点和目标', copy: '查看升级适用的起点、目标舰船及商品限制；路线不匹配时，不能按预想完成升级。', focus: '起点 / 目标', box: [57, 18, 39, 18] },
      { title: '入库后还要应用', copy: '买下 CCU 后它会存入账号机库；之后还要在机库中应用升级，舰船才会改变。', focus: '应用升级', box: [55, 33, 17, 8] }
    ]
  },
  {
    id: 'wbccu', title: '活动升级包 · WBCCU', label: '活动优惠', thumb: '商品介绍-WBCCU.avif', image: '商品介绍-WBCCU.avif', badge: 'WB',
    summary: 'Warbond 版本的升级包，活动和付款条件要逐项确认。',
    steps: [
      { title: 'WBCCU 仍然是升级包', copy: '标题中的 WARBOND 标明这是 Warbond 升级版本。机库中的 Apply upgrade 用于应用升级。', focus: 'WARBOND 升级标识', box: [20, 7, 76, 8] },
      { title: '优惠伴随付款限制', copy: '这张机库截图没有显示付款条件。Warbond 商品可能要求新现金，能否使用信用点要看当期结账说明。', focus: '付款条件请查看当期商品说明', box: null },
      { title: '库存和规则会变化', copy: '机库截图没有当前活动的库存和期限信息。是否仍在售、何时结束，以 RSI 当期商品页为准。', focus: '截图未展示活动期限与库存', box: null }
    ]
  },
  {
    id: 'chain', title: '多段升级 · 升级链', label: '升级路线', art: 'chain',
    summary: '把多张升级凭证按顺序串成一条路线。',
    steps: [
      { title: '一条链由多段组成', copy: '每张 CCU 连接一个起点和目标；连续多段升级合在一起，就是玩家常说的“链子”。', focus: '第一段', box: [6, 37, 25, 28] },
      { title: '按顺序逐段应用', copy: '先确认当前舰船符合第一段，再逐段应用后续升级；跳过起点或顺序不符会让路线中断。', focus: '中间升级', box: [36, 37, 29, 28] },
      { title: '核对最终目标', copy: '完成所有有效环节后才会到达目标舰船。每段库存、付款要求和适用条件都要单独确认。', focus: '最终目标', box: [70, 37, 24, 28] }
    ]
  },
  {
    id: 'direct', title: 'CCU’d 与直升船', label: '获得方式', thumb: '商品介绍2.avif', image: '商品介绍2.avif',
    summary: '一个是通过升级得到，一个是直接购买目标舰船。',
    steps: [
      { title: 'CCU’d：升级得到', image: '商品介绍-CCUd.avif', copy: '舰船经过一张或多张 CCU 升级到当前形态，玩家会称它为 CCU’d。图中展示机库条目，单凭截图无法确认升级历史。', focus: '机库条目示例', box: null },
      { title: '直升船：直接购买', copy: '直接买下目标舰船，中间没有用升级链逐段变更。社区说“直升”通常指这种取得方式。', focus: '直接购买', box: [34, 2, 60, 14] },
      { title: '先看自己的用途', copy: '两种方式描述的是取得路径；实际价值、保险和可处理规则仍取决于账号机库里的具体商品。', focus: '机库中的实际商品', box: [8, 35, 83, 30] }
    ]
  },
  {
    id: 'package', title: '游戏资格包', label: '游戏资格', thumb: '商品介绍4.avif', image: '商品介绍4.avif',
    summary: '通常将游戏访问资格和一艘基础舰船放在同一包内。',
    steps: [
      { title: '先确认有没有游戏资格', copy: '资格包通常包含进入游戏所需的访问资格；商品名称相似也要检查“包含内容”一栏。', focus: '商品类别 / 资格', box: [67, 0, 32, 19] },
      { title: '舰船只是包内的一部分', copy: '资格包可能同时包含基础舰船、保险或其他项目；不要只看主图判断完整内容。', focus: '包含项目', box: [67, 58, 32, 39] },
      { title: '账户用途不同，选包不同', copy: '若账号还没有游戏资格，购买前要确认包内明确列出相应资格；最终以当前商品页面为准。', focus: '资格说明', box: [67, 89, 32, 9] }
    ]
  },
  {
    id: 'bundle', title: '舰船组合包', label: '多项组合', thumb: '商品介绍5.avif', image: '商品介绍5.avif',
    summary: '多个舰船或附加项目打包销售，逐项查看包含内容。',
    steps: [
      { title: '组合包会列出多项内容', copy: '主图常同时展示多艘舰船或附加物品；组合包不等同于“每一项都可单独购买”。', focus: '组合中的项目', box: [67, 34, 33, 44] },
      { title: '留意整包处理规则', copy: '升级、兑换或融化时，各项是否能单独处理取决于包的具体结构和规则。', focus: '包内结构', box: null },
      { title: '按项目清单做决定', copy: '确认目标舰船、附加内容和限制后再比较整包价值，不要只因折扣标识就下单。', focus: '包含内容清单', box: [67, 28, 33, 52] }
    ]
  },
  {
    id: 'credit', title: '商店信用点', label: '账户余额', thumb: '商品介绍3.avif', image: '商品介绍3.avif',
    summary: 'RSI 商店账户中的余额，不是可提现现金。',
    steps: [
      { title: '这是商店余额', copy: 'Store Credit 是账号内可用于官网商店消费的信用余额，不是现金，也不能理解为可提现的钱。', focus: 'STORE CREDIT', box: [2, 1, 96, 27] },
      { title: '不同商品有不同限制', copy: '这张素材没有展示付款选项。部分促销或 Warbond 商品对付款来源有限制，结账时以当前订单页面为准。', focus: '付款条件请看商品结账说明', box: null },
      { title: '使用前检查订单', copy: '这张素材只展示账号余额，不含购物车结算金额；结账时再核对信用点抵扣和剩余应付金额。', focus: '截图未展示订单金额', box: null }
    ]
  },
  {
    id: 'flair', title: '装饰与外观物品', label: '非舰船商品', thumb: '商品介绍6.avif', image: '商品介绍6.avif',
    summary: '护甲、皮肤、武器和装饰等，主要改变外观或收藏内容。',
    steps: [
      { title: '商店也卖非舰船物品', copy: '护甲、皮肤、武器和装饰项目都属于常见附加商品；购买前确认它适用的游戏与版本。', focus: '外观与装备', box: [1, 1, 24, 24] },
      { title: '看清是否已拥有', copy: '促销、套装或重复购买可能造成重复物品；下单前核对账号库存和商品描述。', focus: '商品清单', box: [26, 1, 24, 24] },
      { title: '它不等于游戏资格', copy: '外观物品本身通常不代表游戏访问资格；若账号尚无资格，需单独核对资格包。', focus: '物品类型', box: null }
    ]
  },
  {
    id: 'referral', title: '邀请奖励', label: '活动奖励', thumb: '商品介绍7.avif', image: '商品介绍7.avif',
    summary: '通过官方邀请活动和资格条件获得的奖励，规则会变化。',
    steps: [
      { title: '奖励依活动规则发放', copy: '邀请奖励受当期活动、注册条件和资格要求影响；不能只看一张旧图推断当前规则。', focus: '活动奖励', box: [59, 0, 38, 16] },
      { title: '核对官方活动页面', copy: '关注活动期限、有效消费条件和奖励发放方式，必要时以 RSI 当前公告为准。', focus: '当期条件', box: [8, 24, 84, 57] },
      { title: '不要交出账号控制权', copy: '领取或核对奖励应由本人账号操作，不要把密码、多因素验证码或邮箱控制权交给他人。', focus: '本人操作', box: null }
    ]
  },
  {
    id: 'oc', title: '原始概念 · OC', label: '早期发售', thumb: '商品介绍9.avif', image: '商品介绍9.avif',
    summary: '舰船早期发售阶段的商品，附带内容和完成时间都需核对。',
    steps: [
      { title: 'OC 指早期概念发售', copy: '原始概念船通常在舰船正式推出前销售；购买时需理解它可能仍在开发中。', focus: '概念商品', box: [15, 5, 75, 16] },
      { title: '附加内容并非固定', copy: '保险、命名权或其他附加项目以该次商品条目列出的内容为准，不要把别次发售的待遇套用过来。', focus: '商品包含内容', box: [12, 34, 76, 34] },
      { title: '接受开发与交付不确定性', copy: '舰船功能、性能和交付时间可能变化；购买前先确认自己接受开发阶段的不确定性。', focus: '开发阶段', box: [12, 72, 76, 18] }
    ]
  },
  {
    id: 'risk', title: '代肝、代抢、AUEC 的交易与账号风险', label: '安全提醒', art: 'risk',
    summary: '代肝、代抢和 AUEC 私下交易都可能带来账号、付款与交付风险。',
    steps: [
      { title: '代肝涉及账号授权', copy: '代肝可能要求他人登录账号。不要交出密码、邮箱控制权或多因素验证码，账号和个人资料可能因此受到影响。', focus: '保护账号凭证', box: null },
      { title: '代抢留意付款与交付', copy: '代抢可能出现付款后未交付、订单不符或退款争议。核对交易条件，避免向陌生人提供账号控制权。', focus: '核对付款与交付', box: null },
      { title: 'AUEC 私下交易有风险', copy: '来源不明的 AUEC 可能涉及违规交易，相关账号存在被调查或处理的风险。具体以 RSI 条款和调查结果为准。', focus: '留意货币来源', box: null }
    ]
  }
];

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function cardVisual(product) {
  if (product.art === 'chain') {
    return '<div class="sim-product-tile-art sim-product-chain-art" aria-hidden="true"><span>起点</span><i>→</i><b>CCU</b><i>→</i><b>CCU</b><i>→</i><span>目标</span></div>';
  }
  if (product.art === 'risk') {
    return '<div class="sim-product-tile-art sim-product-risk-art" aria-hidden="true"><span>代肝</span><i>·</i><b>代抢</b><i>·</i><strong>AUEC</strong></div>';
  }
  return '<div class="sim-product-tile-art"><img src="' + escapeHtml(product.thumb) + '" alt="" loading="lazy">' +
    (product.badge ? '<span class="sim-product-image-badge">' + escapeHtml(product.badge) + '</span>' : '') + '</div>';
}

function customVisual(product, stepIndex, focus) {
  if (product.art === 'risk') {
    const blocks = [
      ['代肝', '账号授权 · 凭证', 'risk-account'],
      ['代抢', '付款 · 交付', 'risk-market'],
      ['AUEC', '来源 · 交易风险', 'risk-penalty']
    ];
    return '<div class="sim-product-risk-visual">' + blocks.map((item, index) =>
      '<div class="sim-product-risk-node' + (index === stepIndex ? ' is-current' : '') + '"><b>' + item[0] + '</b><small>' + item[1] + '</small></div>' +
      (index < blocks.length - 1 ? '<span class="sim-product-risk-arrow">→</span>' : '')
    ).join('') + '</div>';
  }
  return '<div class="sim-product-chain-visual" data-step="' + stepIndex + '">' +
    '<div class="sim-product-chain-node"><small>机库起点</small><b>舰船 A</b></div><i>→</i>' +
    '<div class="sim-product-chain-node"><small>升级凭证</small><b>CCU</b></div><i>→</i>' +
    '<div class="sim-product-chain-node"><small>下一段</small><b>WBCCU</b></div><i>→</i>' +
    '<div class="sim-product-chain-node"><small>目标</small><b>舰船 B</b></div>' +
    '<div class="sim-product-chain-caption">示意路线 · 不对应具体舰船或当前报价</div></div>';
}

export function mountProductCatalog(host) {
  const root = document.createElement('section');
  root.className = 'sim-product-catalog';
  root.setAttribute('aria-label', '商品类型教学卡片');
  root.innerHTML = `
    <div class="sim-product-disclaimer"><b>教学模拟页面，非官网</b><span>图片是教程素材示例；商品、价格与规则可能变化</span></div>
    <header class="sim-product-catalog-head">
      <div><small>商品图鉴 / INTERACTIVE GUIDE</small><h3>点选一种商品，播放对应讲解</h3></div>
      <span class="sim-product-count">${productTypes.length} 个主题</span>
    </header>
    <div class="sim-product-card-grid"></div>
    <div class="sim-product-catalog-foot">商品图片仅作类型说明，不构成购买建议；具体包含内容和付款限制以 RSI 当前商品页及条款为准。</div>
    <div class="sim-product-viewer" hidden>
      <div class="sim-product-viewer-backdrop" data-close="true"></div>
      <section class="sim-product-dialog" role="dialog" aria-modal="true" aria-labelledby="sim-product-dialog-title">
        <header class="sim-product-dialog-head"><div><small class="sim-product-dialog-label"></small><h3 id="sim-product-dialog-title"></h3></div><button type="button" class="sim-product-close" aria-label="关闭商品讲解">×</button></header>
        <div class="sim-product-dialog-content">
          <div class="sim-product-viewer-media" data-step="0"></div>
          <div class="sim-product-explanation" aria-live="polite"><span class="sim-product-step-count"></span><h4 class="sim-product-step-title"></h4><p class="sim-product-step-copy"></p><div class="sim-product-step-dots"></div></div>
        </div>
        <footer class="sim-product-player-controls">
          <div class="sim-product-player-buttons"><button type="button" data-action="previous">上一步</button><button type="button" data-action="toggle">播放</button><button type="button" data-action="next">下一步</button><button type="button" data-action="restart">重播</button></div>
          <span class="sim-product-player-status"></span>
        </footer>
        <p class="sim-product-dialog-footnote">这是教学示意，不会连接 RSI 或执行购买。礼物领取步骤见“礼物领取”教程。</p>
      </section>
    </div>`;
  host.appendChild(root);

  const grid = root.querySelector('.sim-product-card-grid');
  const viewer = root.querySelector('.sim-product-viewer');
  // 放到 iframe 的 body 下，避免被教程正文的滚动容器裁切。
  document.body.appendChild(viewer);
  const media = viewer.querySelector('.sim-product-viewer-media');
  const title = viewer.querySelector('#sim-product-dialog-title');
  const label = viewer.querySelector('.sim-product-dialog-label');
  const count = viewer.querySelector('.sim-product-step-count');
  const stepTitle = viewer.querySelector('.sim-product-step-title');
  const stepCopy = viewer.querySelector('.sim-product-step-copy');
  const dots = viewer.querySelector('.sim-product-step-dots');
  const status = viewer.querySelector('.sim-product-player-status');
  const toggleButton = viewer.querySelector('[data-action="toggle"]');
  const previousButton = viewer.querySelector('[data-action="previous"]');
  const nextButton = viewer.querySelector('[data-action="next"]');
  const closeButton = viewer.querySelector('.sim-product-close');
  let selected = null;
  let stepIndex = 0;
  let playing = false;
  let timer = 0;
  let stageResizeObserver = null;

  grid.innerHTML = productTypes.map(product =>
    '<button type="button" class="sim-product-tile' + (product.art === 'risk' ? ' is-warning' : '') + '" data-product="' + product.id + '" aria-pressed="false" aria-label="播放 ' + escapeHtml(product.title) + ' 讲解">' +
      cardVisual(product) +
      '<span class="sim-product-tile-copy"><b>' + escapeHtml(product.title) + '</b><small>' + escapeHtml(product.summary) + '</small><i>' + (product.art === 'risk' ? '查看安全提醒 →' : '点击播放讲解 →') + '</i></span>' +
    '</button>'
  ).join('');

  function stopTimer() {
    window.clearTimeout(timer);
    timer = 0;
  }

  function renderStep() {
    if (!selected) return;
    const step = selected.steps[stepIndex];
    title.textContent = selected.title;
    label.textContent = selected.label;
    count.textContent = '讲解 ' + (stepIndex + 1) + ' / ' + selected.steps.length;
    stepTitle.textContent = step.title;
    stepCopy.textContent = step.copy;
    media.dataset.step = String(stepIndex);

    if (selected.image || step.image) {
      const src = step.image || selected.image;
      media.innerHTML = '<div class="sim-product-image-stage"><img class="sim-product-source-image" src="' + escapeHtml(src) + '" alt="商品类型示意素材：' + escapeHtml(selected.title) + '"><span class="sim-product-focus-frame" aria-hidden="true"></span></div><span class="sim-product-material-label">教程素材示例 · 非实时商品</span>';
      media.dataset.kind = 'image';
      media.dataset.focus = step.box ? 'box' : 'note';
      const stage = media.querySelector('.sim-product-image-stage');
      const sourceImage = media.querySelector('.sim-product-source-image');
      const frame = media.querySelector('.sim-product-focus-frame');
      if (step.box) {
        frame.style.left = step.box[0] + '%';
        frame.style.top = step.box[1] + '%';
        frame.style.width = step.box[2] + '%';
        frame.style.height = step.box[3] + '%';
      } else {
        frame.hidden = true;
      }
      if (stageResizeObserver) stageResizeObserver.disconnect();
      const fitImageStage = () => {
        if (!sourceImage.naturalWidth || !sourceImage.naturalHeight) return;
        const maxWidth = media.clientWidth;
        const maxHeight = media.clientHeight;
        const ratio = sourceImage.naturalWidth / sourceImage.naturalHeight;
        let width = maxWidth;
        let height = width / ratio;
        if (height > maxHeight) { height = maxHeight; width = height * ratio; }
        stage.style.width = width + 'px';
        stage.style.height = height + 'px';
      };
      if (window.ResizeObserver) {
        stageResizeObserver = new ResizeObserver(fitImageStage);
        stageResizeObserver.observe(media);
      }
      sourceImage.addEventListener('load', fitImageStage, { once: true });
      if (sourceImage.complete) fitImageStage();
    } else {
      if (stageResizeObserver) { stageResizeObserver.disconnect(); stageResizeObserver = null; }
      media.dataset.kind = selected.art;
      media.innerHTML = customVisual(selected, stepIndex, step.focus) + '<span class="sim-product-focus-label"></span>';
      media.querySelector('.sim-product-focus-label').textContent = step.focus;
    }

    dots.innerHTML = selected.steps.map((item, index) => '<button type="button" class="sim-product-dot' + (index === stepIndex ? ' is-current' : '') + '" aria-label="播放讲解第 ' + (index + 1) + ' 步" data-step-index="' + index + '"></button>').join('');
    toggleButton.textContent = playing ? '暂停' : '播放';
    previousButton.disabled = stepIndex === 0;
    nextButton.disabled = stepIndex === selected.steps.length - 1;
    status.textContent = playing ? '自动播放中' : '可逐步查看';
  }

  function scheduleNext() {
    stopTimer();
    if (!playing || !selected) return;
    timer = window.setTimeout(() => {
      if (stepIndex >= selected.steps.length - 1) {
        playing = false;
        renderStep();
        return;
      }
      stepIndex += 1;
      renderStep();
      scheduleNext();
    }, 3600);
  }

  function showProduct(product, tile) {
    stopTimer();
    selected = product;
    stepIndex = 0;
    playing = true;
    root.querySelectorAll('.sim-product-tile').forEach(button => {
      button.setAttribute('aria-pressed', String(button === tile));
    });
    viewer.hidden = false;
    renderStep();
    scheduleNext();
    closeButton.focus();
  }

  function closeViewer() {
    stopTimer();
    playing = false;
    viewer.hidden = true;
    if (selected) {
      const tile = grid.querySelector('[data-product="' + selected.id + '"]');
      if (tile) tile.focus();
    }
  }

  grid.addEventListener('click', event => {
    const tile = event.target.closest('.sim-product-tile');
    if (!tile) return;
    const product = productTypes.find(item => item.id === tile.dataset.product);
    if (product) showProduct(product, tile);
  });

  viewer.addEventListener('click', event => {
    if (event.target.closest('[data-close="true"]') || event.target.closest('.sim-product-close')) {
      closeViewer();
      return;
    }
    const dot = event.target.closest('[data-step-index]');
    if (dot && selected) {
      stepIndex = Number(dot.dataset.stepIndex);
      renderStep();
      if (playing) scheduleNext();
      return;
    }
    const button = event.target.closest('[data-action]');
    if (!button || !selected) return;
    const action = button.dataset.action;
    if (action === 'toggle') {
      playing = !playing;
      if (playing && stepIndex === selected.steps.length - 1) stepIndex = 0;
      renderStep();
      if (playing) scheduleNext(); else stopTimer();
    } else if (action === 'restart') {
      stepIndex = 0;
      playing = true;
      renderStep();
      scheduleNext();
    } else if (action === 'previous' && stepIndex > 0) {
      stepIndex -= 1;
      renderStep();
      if (playing) scheduleNext();
    } else if (action === 'next' && stepIndex < selected.steps.length - 1) {
      stepIndex += 1;
      renderStep();
      if (playing) scheduleNext();
    }
  });

  viewer.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeViewer();
    if (event.key === 'ArrowRight' && selected && stepIndex < selected.steps.length - 1) {
      stepIndex += 1;
      renderStep();
      if (playing) scheduleNext();
    }
    if (event.key === 'ArrowLeft' && selected && stepIndex > 0) {
      stepIndex -= 1;
      renderStep();
      if (playing) scheduleNext();
    }
  });
}
