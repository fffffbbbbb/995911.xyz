// 礼物领取双流程卡片与弹窗动画。
// 所有画面均为自绘教学模拟，不连接 RSI，也不会兑换真实礼物。

const giftGuides = [
  {
    id: 'legacy',
    title: '旧规则：邮件接受礼物',
    period: '物品于 2026-10-30 前购入',
    badge: '旧物品 · 邮件领取',
    summary: '打开 RSI 赠礼邮件；点击领取链接后进入成功页面。',
    steps: [
      {
        scene: 'legacy-email',
        title: '打开旧规则赠礼邮件',
        copy: '旧规则邮件提供接受礼物的链接，不含兑换码。先确认当前登录的是准备收礼的账号，再点邮件链接；若尚未登录，登录后会继续进入领取结果页（登录过程略过演示）。'
      },
      {
        scene: 'legacy-success',
        title: '进入 RSI 礼物领取结果页',
        copy: '旧流程会直接显示领取成功确认。礼物归入当前登录账号，之后可前往 My Hangar 查看；全程不需要兑换码。'
      }
    ]
  },
  {
    id: 'code',
    title: '新规则：邮件兑换码',
    period: '物品于 2026-10-30 起购入',
    badge: '新购买 · 结账时选赠送',
    summary: '邮件提供兑换码与直达链接；链接自动填入，也可手动兑换。',
    steps: [
      {
        scene: 'code-email',
        title: '打开新规则赠礼邮件',
        copy: '新规则邮件包含一次性兑换码和直达 RSI 兑换页的链接。动画按参考邮件结构展示通知与入口，不展示商品名称或兑换码示例；若未登录，登录后会继续跳转（登录过程略过演示）。'
      },
      {
        scene: 'code-redeem',
        title: '邮件链接自动填好兑换码',
        copy: '打开邮件直达链接后会进入 RSI 兑换页面，兑换码自动填入。确认登录的是准备收礼的账号，再点击 REDEEM。'
      },
      {
        scene: 'code-redeem-manual',
        title: '也可手动前往兑换页面',
        copy: '也可以先登录准备收礼的账号，再打开 robertsspaceindustries.com/en/pledge/redeem-code，手动输入邮件里的兑换码。'
      },
      {
        scene: 'code-hangar-done',
        title: '兑换成功后检查 My Hangar',
        copy: '兑换成功后物品归入兑换代码的账号。礼物须在 30 天内领取；逾期会自动取消并退款，已领取物品不能再转赠。'
      }
    ]
  }
];

function giftScene(scene) {
  const header = '<div class="sim-gift-window-bar"><span class="sim-gift-window-mark">RSI</span><b>STAR CITIZEN · 教学界面</b><span>示意页面</span></div>';
  const siteNav = '<div class="sim-gift-site-nav"><b>账户中心</b><span>商店</span><span>机库</span><span>支持</span><i>My RSI</i></div>';
  const hangarItem = '<div class="sim-gift-item-icon">SHIP</div><div class="sim-gift-item-info"><b>数字商品 · 示例</b><small>虚构物品，不对应具体商品</small></div><span class="sim-gift-state">可赠送示意</span>';

  function emailScene(isCode) {
    const subject = 'You’ve received a gift';
    const description = isCode
      ? 'A Star Citizen player has sent you a gift. Open the link below to go to the RSI redemption page and claim it.'
      : 'A Star Citizen player has sent you a gift. Open the link below to accept it with the RSI account you want to receive it on.';
    const action = isCode ? 'REDEEM YOUR GIFT' : 'ACCEPT GIFT';
    const focusNote = isCode ? '邮件直达链接 · 前往兑换页面' : '邮件领取链接 · 接受这份礼物';
    return '<div class="sim-gift-screen sim-gift-email-screen"><article class="sim-gift-email-card">' +
      '<div class="sim-gift-email-brand"><b>RSI<span>///</span></b><small>ROBERTS SPACE INDUSTRIES</small></div>' +
      '<div class="sim-gift-email-rule"></div><small class="sim-gift-email-kicker">STAR CITIZEN · GIFT NOTIFICATION</small>' +
      '<h4>' + subject + '</h4><p>Hello,</p><p>' + description + '</p>' +
      '<div class="sim-gift-focus sim-gift-email-action"><button type="button" tabindex="-1">' + action + '</button></div><small class="sim-gift-email-action-note">' + focusNote + '</small>' +
      '</article></div>';
  }

  function redeemScene(autoFilled) {
    const mode = autoFilled ? '邮件链接已自动填入' : '手动输入兑换码';
    const code = autoFilled ? '•••• - •••• - •••• - ••••' : 'XXXX - XXXX - XXXX - XXXX';
    const route = 'robertsspaceindustries.com/en/pledge/redeem-code';
    return '<div class="sim-gift-screen sim-gift-redeem-screen"><section class="sim-gift-redeem-page">' +
      '<div class="sim-gift-redeem-logo">RSI<span>///</span></div><h4>You’ve got an item to redeem?</h4>' +
      '<p>Enter your code in order to add the item to your cart</p><div class="sim-gift-redeem-mode">' + mode + '</div>' +
      '<div class="sim-gift-redeem-input' + (autoFilled ? ' is-filled' : '') + '"><span>' + code + '</span></div>' +
      '<div class="sim-gift-focus sim-gift-redeem-action"><button type="button" tabindex="-1">REDEEM</button></div><small class="sim-gift-redeem-action-note">教学演示，不会兑换真实物品</small>' +
      '<div class="sim-gift-redeem-route"><small>也可直接打开兑换页面：</small><a href="https://' + route + '" target="_blank" rel="noopener noreferrer"><code>' + route + '</code></a></div>' +
      (autoFilled ? '<small class="sim-gift-redeem-code-note">已自动填入邮件中的兑换码；教学画面不显示实际码值。</small>' : '<small class="sim-gift-redeem-code-note">在此处手动输入邮件中的兑换码，再点击 REDEEM。</small>') +
      '</section></div>';
  }

  if (scene === 'legacy-email') {
    return emailScene(false);
  }
  if (scene === 'legacy-success') {
    return '<div class="sim-gift-screen sim-gift-legacy-claim-screen"><div class="sim-gift-legacy-claim-masthead"><span>☰</span><b>ROBERTS SPACE INDUSTRIES<sup>®</sup></b><strong>RSI<sup>®</sup></strong><i></i></div>' +
      '<section class="sim-gift-legacy-claim-content"><header><span>▷</span><h4>GIFT CLAIM SUCCESS</h4></header>' +
      '<div class="sim-gift-legacy-claim-message"><p>Your gift has been successfully claimed.</p><p>The pledge is now linked to your RSI account and can be viewed in My Hangar.</p><div></div></div></section></div>';
  }
  if (scene === 'code-email') {
    return emailScene(true);
  }
  if (scene === 'code-redeem') {
    return redeemScene(true);
  }
  if (scene === 'code-redeem-manual') {
    return redeemScene(false);
  }
  return '<div class="sim-gift-screen sim-gift-success-screen">' + header + siteNav +
    '<section class="sim-gift-receive-success"><span class="sim-gift-success-mark">✓</span><small>CODE REDEEMED</small>' +
    '<h4>礼物兑换成功</h4><p>物品已加入兑换代码所对应的账号；前往 My Hangar 确认。</p>' +
    '<div class="sim-gift-mock-row is-complete">' + hangarItem + '<span class="sim-gift-success-mark">✓</span></div>' +
    '<div class="sim-gift-screen-note">新规则：兑换成功后，礼物转入当前登录账号。</div></section></div>';
}

export function mountGiftGuide(host) {
  const root = document.createElement('section');
  root.className = 'sim-gift-guide';
  root.setAttribute('aria-label', '新旧礼物领取方式');
  root.innerHTML =
    '<div class="sim-gift-guide-top"><b>规则分界：2026-10-30</b><span>按物品最初购入日期选择流程</span></div>' +
    '<div class="sim-gift-guide-mail-hint" role="note"><b>收礼提示</b><span>礼物领取邮件请到注册 RSI 账号时使用的邮箱中查找。</span></div>' +
    '<div class="sim-gift-card-grid"></div>' +
    '<div class="sim-gift-guide-warning"><b>交易提醒</b><span>RSI 不支持第三方交易；新条款禁止以礼物换取款项、商品、服务或其他价值。欺诈或盗号来源的物品可能被追回，相关交易纠纷官方不代为处理。</span></div>' +
    '<div class="sim-gift-guide-links"><a href="https://support.robertsspaceindustries.com/hc/en-us/articles/115010056868-Gift-a-Ship-or-Game-Package-to-a-Friend" target="_blank" rel="noopener noreferrer">RSI 礼物领取说明 ↗</a><a href="https://support.robertsspaceindustries.com/hc/en-us/articles/115013325608-Gifting-FAQs" target="_blank" rel="noopener noreferrer">RSI 礼物 FAQ ↗</a><a href="https://robertsspaceindustries.com/en/tos/" target="_blank" rel="noopener noreferrer">RSI 服务条款 ↗</a></div>' +
    '<div class="sim-gift-viewer" hidden>' +
      '<div class="sim-gift-viewer-backdrop" data-close="true"></div>' +
      '<section class="sim-gift-dialog" role="dialog" aria-modal="true" aria-labelledby="sim-gift-dialog-title" tabindex="-1">' +
        '<header class="sim-gift-dialog-head"><div><small class="sim-gift-dialog-label"></small><h3 id="sim-gift-dialog-title"></h3></div><button type="button" class="sim-gift-close" aria-label="关闭礼物领取演示">×</button></header>' +
        '<div class="sim-gift-dialog-date"></div>' +
        '<div class="sim-gift-dialog-content"><div class="sim-gift-stage" aria-live="polite"></div><aside class="sim-gift-explanation"><span class="sim-gift-step-count"></span><h4 class="sim-gift-step-title"></h4><p class="sim-gift-step-copy"></p><div class="sim-gift-step-dots"></div></aside></div>' +
        '<footer class="sim-gift-controls"><div><button type="button" data-action="previous">上一步</button><button type="button" data-action="toggle">暂停</button><button type="button" data-action="next">下一步</button><button type="button" data-action="restart">重播</button></div><span class="sim-gift-player-status"></span></footer>' +
        '<p class="sim-gift-dialog-footnote">教学模拟页面，非官网。邮箱、账号和兑换码均为虚构示意；演示不连接 RSI，代码不能兑换真实物品。</p>' +
      '</section>' +
    '</div>';
  host.appendChild(root);

  const grid = root.querySelector('.sim-gift-card-grid');
  const viewer = root.querySelector('.sim-gift-viewer');
  document.body.appendChild(viewer);
  const label = viewer.querySelector('.sim-gift-dialog-label');
  const title = viewer.querySelector('#sim-gift-dialog-title');
  const date = viewer.querySelector('.sim-gift-dialog-date');
  const stage = viewer.querySelector('.sim-gift-stage');
  const count = viewer.querySelector('.sim-gift-step-count');
  const stepTitle = viewer.querySelector('.sim-gift-step-title');
  const stepCopy = viewer.querySelector('.sim-gift-step-copy');
  const dots = viewer.querySelector('.sim-gift-step-dots');
  const status = viewer.querySelector('.sim-gift-player-status');
  const toggleButton = viewer.querySelector('[data-action="toggle"]');
  const previousButton = viewer.querySelector('[data-action="previous"]');
  const nextButton = viewer.querySelector('[data-action="next"]');
  const closeButton = viewer.querySelector('.sim-gift-close');
  let selected = null;
  let stepIndex = 0;
  let playing = false;
  let timer = 0;

  grid.innerHTML = giftGuides.map(guide =>
    '<button type="button" class="sim-gift-card sim-gift-card--' + guide.id + '" data-guide="' + guide.id + '" aria-label="打开' + guide.title + '动画">' +
      '<span class="sim-gift-card-art" aria-hidden="true"><i></i><b>' + (guide.id === 'legacy' ? 'MY HANGAR' : 'REDEEM CODE') + '</b><em>' + (guide.id === 'legacy' ? 'GIFT' : 'CODE') + '</em></span>' +
      '<span class="sim-gift-card-copy"><small>' + guide.period + '</small><b>' + guide.title + '</b><span>' + guide.summary + '</span><i>点击查看弹窗动画 →</i></span>' +
    '</button>'
  ).join('');

  function stopTimer() {
    window.clearTimeout(timer);
    timer = 0;
  }

  function renderStep() {
    if (!selected) return;
    const step = selected.steps[stepIndex];
    label.textContent = selected.badge;
    title.textContent = selected.title;
    date.textContent = selected.period;
    count.textContent = '步骤 ' + (stepIndex + 1) + ' / ' + selected.steps.length;
    stepTitle.textContent = step.title;
    stepCopy.textContent = step.copy;
    stage.innerHTML = giftScene(step.scene);
    stage.dataset.scene = step.scene;
    dots.innerHTML = selected.steps.map((item, index) =>
      '<button type="button" class="sim-gift-dot' + (index === stepIndex ? ' is-current' : '') + '" aria-label="播放第 ' + (index + 1) + ' 步" data-step-index="' + index + '"></button>'
    ).join('');
    toggleButton.textContent = playing ? '暂停' : '播放';
    previousButton.disabled = stepIndex === 0;
    nextButton.disabled = stepIndex === selected.steps.length - 1;
    status.textContent = playing ? '自动演示中' : '可逐步查看';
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
    }, 4200);
  }

  function openGuide(guide, card) {
    stopTimer();
    selected = guide;
    stepIndex = 0;
    playing = true;
    grid.querySelectorAll('.sim-gift-card').forEach(button => button.setAttribute('aria-pressed', String(button === card)));
    viewer.hidden = false;
    document.body.classList.add('sim-gift-modal-open');
    renderStep();
    scheduleNext();
    closeButton.focus();
  }

  function closeViewer() {
    stopTimer();
    playing = false;
    viewer.hidden = true;
    document.body.classList.remove('sim-gift-modal-open');
    if (selected) {
      const card = grid.querySelector('[data-guide="' + selected.id + '"]');
      if (card) card.focus();
    }
  }

  grid.addEventListener('click', event => {
    const card = event.target.closest('[data-guide]');
    if (!card) return;
    const guide = giftGuides.find(item => item.id === card.dataset.guide);
    if (guide) openGuide(guide, card);
  });

  viewer.addEventListener('click', event => {
    if (event.target.closest('[data-close="true"]') || event.target.closest('.sim-gift-close')) {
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
