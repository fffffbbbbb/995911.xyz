// 教学模拟播放器 —— 把「场景模板 + 时间轴脚本」渲染成一个可自动演示、可交互、可回看的播放器
//
// 能力：
//   · 自动演示：按时间轴逐步推进（进入视口才开始播，划出视口自动暂停）
//   · 用户接管：用户点击/输入立即暂停自动播放，可一键恢复
//   · 进度条：按步骤分段，可点击跳转到任意一步（会自动补齐该步之前的状态）
//   · 提示开关：关闭后所有提示词完全透明（opacity:0，不改变布局）
//   · 降级：系统开启"减少动态效果"时直接停在首屏，不自动播放
//
// 由教程卡片模块导入 createSimPlayer，并传入对应模拟流程配置

  var MASK = '••••••••••';

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function make(html) {
    var t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  function q(sel, root) { return (root || document).querySelector(sel); }

  function SimPlayer(host, cfg) {
    var self = this;
    this.host = host;
    this.cfg = cfg;
    this.steps = cfg.steps;
    this.index = -1;
    this.auto = true;          // 始终自动播放（不因系统"减少动画效果"而不播）
    this.playing = false;
    this.userPaused = false;   // 用户手动按过暂停；此状态下划走再回来不自动续播
    this.hintsOn = true;
    this.arrowOn = false;
    this.timer = null;
    this.token = 0;
    this.visible = false;
    this.code = this.makeCode();

    this.build();
    this.bind();
    this.watch();
    this.goto(0, { autoplay: false });
    // 看门狗：首屏加载过程中可能发生布局位移，导致 IntersectionObserver 判定"不可见"而暂停。
    // 前 ~21 秒内每隔 1.5 秒检查一次：只要确实在视口里且没在播，就主动启动。
    var ticks = 0;
    var timer = setInterval(function () {
      ticks++;
      self.kick();
      if (ticks >= 14) clearInterval(timer);
    }, 1500);
    setTimeout(function () { self.kick(); }, 1200);
  }

  // 元素确实在视口里却没开始播时，主动启动
  SimPlayer.prototype.kick = function () {
    if (this.playing || this.userPaused || !this.auto) return;
    if (this.index >= this.steps.length - 1) return;
    var r = this.window.getBoundingClientRect();
    var vh = window.innerHeight || document.documentElement.clientHeight;
    if (!r.height || r.bottom <= 0 || r.top >= vh) return;
    var shown = (Math.min(r.bottom, vh) - Math.max(r.top, 0)) / r.height;
    if (shown >= 0.03) {
      this.visible = true;
      this.playing = true;
      this.scheduleNext();
      this.updatePlayButton();
    }
  };

  SimPlayer.prototype.makeCode = function () {
    return String(Math.floor(100000 + Math.random() * 900000));
  };

  // ---------------------------------------------------------------- 构建 DOM
  SimPlayer.prototype.build = function () {
    var self = this;
    var scenes = '';
    Object.keys(this.cfg.scenes).forEach(function (k) { scenes += self.cfg.scenes[k](); });

    var wmTiles = '';
    for (var w = 0; w < 12; w++) wmTiles += '<span>非官方网站仅作教程使用</span>';

    this.window = make(
      '<div class="sim-window" tabindex="0">' +
        // 已按要求删除"浏览器伪装栏"（地址栏 + 红黄绿圆点），消除视觉钓鱼嫌疑
        '<div class="sim-warn">' +
          '<span class="sim-warn-ic">⚠</span>' +
          '<span class="sim-warn-text"><b>教学模拟页面，非官网</b>' +
            '<em class="sim-warn-en">This is a simulated tutorial page, NOT the official website.</em></span>' +
          '<a class="sim-warn-link" href="https://robertsspaceindustries.com" target="_blank" rel="noopener">打开真正的官网 ↗</a>' +
        '</div>' +
        '<div class="sim-stage">' + scenes +
          '<div class="sim-watermark" aria-hidden="true">' + wmTiles + '</div>' +
          '<div class="sim-hint-layer">' +
            '<div class="sim-hint" id="sim-hint">' +
              '<span class="sim-hint-badge">1</span>' +
              '<span class="sim-hint-text"></span>' +
              '<i class="sim-hint-tail"></i>' +
            '</div>' +
          '</div>' +
          '<div class="sim-takeover">已由你接管 · <button type="button" class="sim-takeover-btn">继续自动演示</button></div>' +
        '</div>' +
        '<div class="sim-controls">' +
          '<button type="button" class="sim-ctrl" data-act="toggle" title="播放 / 暂停">▶</button>' +
          '<button type="button" class="sim-ctrl" data-act="replay" title="从头重播">↺</button>' +
          '<button type="button" class="sim-ctrl" data-act="skip" title="跳到结束">⏭</button>' +
          '<button type="button" class="sim-ctrl sim-ctrl-hint" data-act="hints" title="显示 / 隐藏提示词">💡 提示</button>' +
          '<div class="sim-bar" role="progressbar"></div>' +
          '<span class="sim-counter"><b class="sim-step-label">准备中</b><em class="sim-count-num">0/0</em></span>' +
        '</div>' +
      '</div>');

    this.host.appendChild(this.window);

    this.stage = q('.sim-stage', this.window);
    this.hint = q('#sim-hint', this.window);
    this.hintBadge = q('.sim-hint-badge', this.window);
    this.hintText = q('.sim-hint-text', this.window);
    this.bar = q('.sim-bar', this.window);
    this.stepLabel = q('.sim-step-label', this.window);
    this.counterNum = q('.sim-count-num', this.window);
    this.takeoverEl = q('.sim-takeover', this.window);
    this.toggleBtn = q('[data-act="toggle"]', this.window);
    var hintBtn = q('[data-act="hints"]', this.window);
    if (hintBtn) hintBtn.classList.add('on');

    // 进度条分段
    this.segs = this.steps.map(function (s, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sim-seg';
      b.title = (i + 1) + '. ' + (s.label || '');
      b.addEventListener('click', function () { self.jumpTo(i); });
      self.bar.appendChild(b);
      return b;
    });
  };

  // ---------------------------------------------------------------- 事件绑定
  SimPlayer.prototype.bind = function () {
    var self = this;

    this.window.addEventListener('click', function (e) {
      var btn = e.target.closest('.sim-ctrl');
      if (btn) {
        var act = btn.getAttribute('data-act');
        if (act === 'toggle') self.togglePlay();
        else if (act === 'replay') self.replay();
        else if (act === 'skip') self.jumpTo(self.steps.length - 1);
        else if (act === 'hints') self.toggleHints();
        return;
      }
      if (e.target.closest('.sim-takeover-btn')) { self.resumeAuto(); return; }
    });

    // 用户动手 → 接管
    this.stage.addEventListener('pointerdown', function (e) {
      if (e.target.closest('input, button, label, a')) self.takeover();
    }, true);
    this.stage.addEventListener('input', function () { self.takeover(); });

    this.window.addEventListener('keydown', function (e) {
      if (e.key === ' ') { e.preventDefault(); self.togglePlay(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); self.jumpTo(self.index + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); self.jumpTo(self.index - 1); }
    });
  };

  // ---------------------------------------------------------------- 可见性 / 尺寸
  SimPlayer.prototype.watch = function () {
    var self = this;

    if ('IntersectionObserver' in window) {
      this.io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          // 判定放宽：只要还有 3% 露在视口里就算可见（避免布局位移瞬间把播放判成暂停）
          var shown = entry.isIntersecting && entry.intersectionRatio >= 0.03;
          self.visible = shown;
          if (shown) {
            self.reposition();
            // 可见就继续播（除非：关闭了自动、用户手动暂停、或已经播到结尾）
            if (self.auto && !self.userPaused && self.index < self.steps.length - 1) {
              self.playing = true;
              self.scheduleNext();
              self.updatePlayButton();
            }
          } else {
            // 划出可视区域 / 切换了别的区块 → 暂停，回来时从当前步接着播
            clearTimeout(self.timer);
            self.playing = false;
            self.updatePlayButton();
          }
        });
      }, { threshold: [0, 0.03, 0.3] });
      this.io.observe(this.window);
    } else {
      this.visible = true;
    }

    if ('ResizeObserver' in window) {
      this.ro = new ResizeObserver(function () { self.reposition(); });
      this.ro.observe(this.stage);
    }
    window.addEventListener('resize', function () { self.reposition(); });
  };

  SimPlayer.prototype.reposition = function () {
    var step = this.steps[this.index];
    if (step) this.positionHint(step.target);
    if (this.arrowOn) this.drawArrow();
  };

  // ---------------------------------------------------------------- 状态
  // 通用重置：不写死具体 ID，注册演示与购买演示共用同一套逻辑
  SimPlayer.prototype.resetState = function () {
    var st = this.stage;
    var i, n;

    // 所有文本输入清空
    var inputs = st.querySelectorAll('input[type="text"]');
    for (i = 0; i < inputs.length; i++) inputs[i].value = '';

    // 复选框全部取消勾选
    var boxes = st.querySelectorAll('input[type="checkbox"]');
    for (i = 0; i < boxes.length; i++) {
      boxes[i].checked = false;
      var wrap = boxes[i].closest('.sim-check');
      if (wrap) wrap.classList.remove('on');
    }

    // 逐步展开的面板 / 免责声明弹窗 / 价格与保险徽标
    var revealed = st.querySelectorAll('.sim-panel.on, .sim-disc.on, .sim-card-off.on, .sim-card-lti.on, .sim-flow-check.on, .sim-summary-action.on, .sim-summary-terms.on, .sim-gift-block.on');
    for (i = 0; i < revealed.length; i++) revealed[i].classList.remove('on');

    // 红笔圈注高亮
    var glows = st.querySelectorAll('.sim-glow');
    for (i = 0; i < glows.length; i++) glows[i].classList.remove('sim-glow');

    // 购物车角标、邮件卡、验证码、成功浮层、箭头、按钮按压态
    n = q('#sim-shop-cartnum', st); if (n) n.textContent = '0';
    n = q('#sim-mail-card', st); if (n) n.classList.remove('in');
    n = q('#sim-mail-code', st); if (n) n.textContent = '- - - - - -';
    n = q('#sim-success', st); if (n) n.classList.remove('on');
    n = q('#sim-arrow-layer', st); if (n) n.classList.remove('on');
    var pressed = st.querySelectorAll('.pressed, .loading');
    for (i = 0; i < pressed.length; i++) pressed[i].classList.remove('pressed', 'loading');

    this.arrowOn = false;
    this.setScene(this.cfg.firstScene);
  };

  SimPlayer.prototype.setScene = function (name) {
    var scenes = this.stage.querySelectorAll('.sim-scene');
    for (var i = 0; i < scenes.length; i++) {
      scenes[i].classList.toggle('on', scenes[i].getAttribute('data-scene') === name);
    }
    this.syncSentTo();
  };

  // 邮箱验证页的收件地址跟随第一步填入的邮箱
  SimPlayer.prototype.syncSentTo = function () {
    var out = q('#sim-sent-to', this.stage);
    if (!out) return;
    var input = q('#sim-email', this.stage);
    out.textContent = (input && input.value) ? input.value : '你的常用邮箱';
  };

  // 把第 0..i-1 步的「最终状态」瞬间补齐（用于进度条跳转 / 回看）
  SimPlayer.prototype.applyStateUpTo = function (i) {
    for (var k = 0; k < i; k++) {
      var step = this.steps[k];
      if (step.scene) this.setScene(step.scene);
      this.runStep(step, true);
    }
    var cur = this.steps[i];
    if (cur && cur.scene) this.setScene(cur.scene);
  };

  // ---------------------------------------------------------------- 播放控制
  SimPlayer.prototype.goto = function (i, opts) {
    opts = opts || {};
    i = Math.max(0, Math.min(i, this.steps.length - 1));
    this.token++;
    clearTimeout(this.timer);

    this.resetState();
    this.applyStateUpTo(i);
    this.index = i;

    var step = this.steps[i];
    this.runStep(step, false);
    this.updateHint();
    this.updateProgress();

    if (opts.autoplay === false) {
      this.playing = false;
    } else if (this.auto) {
      this.playing = true;
      this.scheduleNext();
    } else {
      this.playing = false;
    }
    this.updatePlayButton();
  };

  SimPlayer.prototype.next = function () {
    if (this.index >= this.steps.length - 1) {
      this.playing = false;
      clearTimeout(this.timer);
      this.updatePlayButton();
      return;
    }
    this.goto(this.index + 1, { autoplay: this.auto });
  };

  SimPlayer.prototype.scheduleNext = function () {
    var self = this;
    clearTimeout(this.timer);
    var step = this.steps[this.index];
    if (!step || !step.duration) return;
    if (!this.visible) return;   // 区块被隐藏时不推进，等重新可见后再继续
    this.timer = setTimeout(function () { self.next(); }, step.duration);
  };

  SimPlayer.prototype.jumpTo = function (i) {
    // 手动跳转视为想继续看演示
    this.auto = true;
    this.userPaused = false;
    this.window.classList.remove('taken');
    this.goto(i, { autoplay: true });
  };

  SimPlayer.prototype.replay = function () {
    this.code = this.makeCode();
    this.auto = true;
    this.userPaused = false;
    this.playing = true;
    this.window.classList.remove('taken');
    this.goto(0, { autoplay: true });
  };

  SimPlayer.prototype.togglePlay = function () {
    if (this.playing) {
      this.playing = false;
      this.userPaused = true;     // 用户主动暂停：划走再回来也不自动续播
      clearTimeout(this.timer);
    } else {
      this.auto = true;
      this.userPaused = false;
      this.window.classList.remove('taken');
      this.playing = true;
      if (this.index >= this.steps.length - 1) { this.goto(0, { autoplay: true }); return; }
      this.scheduleNext();
    }
    this.updatePlayButton();
  };

  SimPlayer.prototype.takeover = function () {
    if (!this.auto) return;
    this.auto = false;
    this.playing = false;
    clearTimeout(this.timer);
    this.window.classList.add('taken');
    this.updatePlayButton();
  };

  SimPlayer.prototype.resumeAuto = function () {
    this.auto = true;
    this.userPaused = false;
    this.playing = true;
    this.window.classList.remove('taken');
    this.scheduleNext();
    this.updatePlayButton();
  };

  SimPlayer.prototype.toggleHints = function () {
    this.hintsOn = !this.hintsOn;
    this.window.classList.toggle('no-hints', !this.hintsOn);
    var btn = q('[data-act="hints"]', this.window);
    if (btn) btn.classList.toggle('on', this.hintsOn);
    this.updateHint();
  };

  SimPlayer.prototype.updatePlayButton = function () {
    if (this.toggleBtn) this.toggleBtn.textContent = this.playing ? '⏸' : '▶';
    this.window.classList.toggle('playing', this.playing);
  };

  SimPlayer.prototype.updateProgress = function () {
    var self = this;
    this.segs.forEach(function (seg, i) {
      seg.classList.toggle('done', i < self.index);
      seg.classList.toggle('cur', i === self.index);
    });
    var step = this.steps[this.index];
    if (this.stepLabel) this.stepLabel.textContent = step ? (step.label || '') : '';
    if (this.counterNum) this.counterNum.textContent = (this.index + 1) + '/' + this.steps.length;
  };

  // 一步可以带多个动作（actions 数组）；单动作仍写作 action
  SimPlayer.prototype.runStep = function (step, instant) {
    if (!step) return;
    var list = (step.actions && step.actions.length) ? step.actions : (step.action ? [step.action] : []);
    for (var i = 0; i < list.length; i++) this.runAction({ action: list[i] }, instant);
  };

  // ---------------------------------------------------------------- 动作执行
  SimPlayer.prototype.runAction = function (step, instant) {
    if (!step || !step.action) return;
    var self = this;
    var token = this.token;
    var a = step.action;
    var node;

    switch (a.type) {
      case 'scene':
        this.setScene(a.to);
        break;

      case 'type':
        node = q(a.target, this.stage);
        if (!node) return;
        var text = String(a.text || '').replace('{code}', this.code);
        if (instant) { node.value = text; this.syncSentTo(); }
        else this.typeText(node, text, token);
        break;

      case 'check':
        (a.targets || []).forEach(function (sel, i) {
          var box = q(sel, this.stage);
          if (!box) return;
          var wrap = box.closest('.sim-check');
          if (instant) { box.checked = true; if (wrap) wrap.classList.add('on'); }
          else setTimeout(function () {
            if (token !== self.token) return;
            box.checked = true;
            if (wrap) wrap.classList.add('on');
          }, i * 380);
        }, this);
        break;

      case 'press':
        node = q(a.target, this.stage);
        if (!node) return;
        if (instant) { if (a.loading) node.classList.add('loading'); return; }
        node.classList.add('pressed');
        setTimeout(function () {
          if (token !== self.token) return;
          node.classList.remove('pressed');
          if (a.loading) node.classList.add('loading');
        }, 320);
        break;

      case 'email':
        var mail = q('#sim-mail-card', this.stage);
        if (mail) mail.classList.add('in');
        break;

      case 'code':
        var codeEl = q('#sim-mail-code', this.stage);
        if (!codeEl) return;
        if (instant) { codeEl.textContent = this.code; codeEl.classList.add('flash'); }
        else this.typeText(codeEl, this.code, token, 90, true);
        break;

      case 'arrow':
        this.showArrow(true, a.from, a.to);
        break;

      case 'success':
      case 'finish':
        var succ = q('#sim-success', this.stage);
        if (succ) succ.classList.add('on');
        break;

      // 展开/收起一个元素（面板、弹窗、徽标…）
      case 'show':
      case 'hide':
        var showList = a.targets || (a.target ? [a.target] : []);
        for (var si = 0; si < showList.length; si++) {
          var showEl = q(showList[si], this.stage);
          if (showEl) showEl.classList[a.type === 'show' ? 'add' : 'remove']('on');
        }
        break;

      // 改一段文字（例如购物车角标 0 → 1）
      case 'text':
        var textEl = q(a.target, this.stage);
        if (textEl) textEl.textContent = String(a.text == null ? '' : a.text);
        break;

      // 红笔圈注高亮（默认互斥：只圈当前这一步要看的元素）
      case 'tag':
        if (a.exclusive !== false) {
          var oldGlow = this.stage.querySelectorAll('.sim-glow');
          for (var gi = 0; gi < oldGlow.length; gi++) oldGlow[gi].classList.remove('sim-glow');
        }
        var glowEl = q(a.target, this.stage);
        if (glowEl) glowEl.classList.add('sim-glow');
        break;
    }
  };

  SimPlayer.prototype.typeText = function (node, text, token, speed, isText) {
    var self = this;
    if (isText) node.textContent = ''; else node.value = '';
    var chars = String(text).split('');
    var i = 0;
    function tick() {
      if (token !== self.token) return;
      if (i >= chars.length) {
        if (isText) node.classList.add('flash');
        self.syncSentTo();
        return;
      }
      if (isText) node.textContent += chars[i]; else node.value += chars[i];
      i++;
      self.timerTyping = setTimeout(tick, speed || 42);
    }
    tick();
  };

  // ---------------------------------------------------------------- 提示词
  SimPlayer.prototype.updateHint = function () {
    var step = this.steps[this.index];
    if (!step || !step.hint) { this.hint.classList.remove('on'); return; }
    this.hintText.textContent = step.hint;
    this.hintBadge.textContent = String(this.index + 1);
    this.hint.classList.add('on');
    this.positionHint(step.target, step.hintPlace);
  };

  SimPlayer.prototype.positionHint = function (targetSel, place) {
    var stageRect = this.stage.getBoundingClientRect();
    if (!stageRect.width) return;   // 容器被隐藏时测不到，等可见后由 ResizeObserver 补算
    var hint = this.hint;
    var hw = hint.offsetWidth, hh = hint.offsetHeight;
    var pad = 10;
    var target = targetSel ? q(targetSel, this.stage) : null;
    var top, left, below = true, tail = hw / 2, flat = false;
    // 窄屏下不做锚定，改成底部字幕条：避免气泡遮住目标下方的按钮
    var narrow = stageRect.width < 720;

    // 步骤可用 hintPlace 指定固定位置（弹窗类目标用 'top' 免得挡住内容）
    if (place === 'top' || place === 'bottom') {
      left = Math.max(8, Math.min((stageRect.width - hw) / 2, stageRect.width - hw - 8));
      top = place === 'top' ? 8 : Math.max(8, stageRect.height - hh - 8);
      hint.style.left = Math.round(left) + 'px';
      hint.style.top = Math.round(top) + 'px';
      hint.classList.remove('below', 'above');
      hint.classList.add('flat');
      hint.style.setProperty('--tail', Math.round(hw / 2) + 'px');
      return;
    }

    if (!narrow && target && target.offsetParent !== null && target.getBoundingClientRect().width) {
      var r = target.getBoundingClientRect();
      var tTop = r.top - stageRect.top;
      var tBottom = r.bottom - stageRect.top;
      var tCenter = r.left - stageRect.left + r.width / 2;
      if (tBottom + pad + hh + 14 <= stageRect.height) {
        top = tBottom + pad + 8;
        below = true;
      } else {
        top = Math.max(6, tTop - hh - pad - 8);
        below = false;
      }
      left = Math.max(8, Math.min(tCenter - hw / 2, stageRect.width - hw - 8));
      tail = Math.max(18, Math.min(tCenter - left, hw - 18));
    } else {
      left = Math.max(8, (stageRect.width - hw) / 2);
      top = Math.max(8, stageRect.height - hh - 16);
      below = true;
      tail = hw / 2;
      flat = true;   // 没有锚点元素时做成一枚居中的"字幕条"，不画小三角
    }

    hint.style.left = Math.round(left) + 'px';
    hint.style.top = Math.round(top) + 'px';
    hint.classList.toggle('below', !flat && below);
    hint.classList.toggle('above', !flat && !below);
    hint.classList.toggle('flat', flat);
    hint.style.setProperty('--tail', Math.round(tail) + 'px');
  };

  // ---------------------------------------------------------------- 箭头（还原图二那支红箭头）
  SimPlayer.prototype.showArrow = function (on, fromSel, toSel) {
    this.arrowOn = !!on;
    this.arrowFrom = fromSel || '#sim-code-input';
    this.arrowTo = toSel || '#sim-mail-code';
    var layer = q('#sim-arrow-layer', this.stage);
    if (layer) layer.classList.toggle('on', !!on);
    if (on) this.drawArrow();
  };

  SimPlayer.prototype.drawArrow = function () {
    var path = q('#sim-arrow-path', this.stage);
    var head = q('#sim-arrow-head', this.stage);
    var from = q(this.arrowFrom || '#sim-code-input', this.stage);
    var to = q(this.arrowTo || '#sim-mail-code', this.stage);
    if (!path || !head || !from || !to) return;
    if (this.stage.getBoundingClientRect().width < 720) return;   // 窄屏堆叠布局下不画箭头

    var s = this.stage.getBoundingClientRect();
    var fr = from.getBoundingClientRect();
    var tr = to.getBoundingClientRect();
    if (!fr.width || !tr.width) return;

    var x1 = fr.left - s.left + fr.width - 4;
    var y1 = fr.top - s.top + fr.height / 2;
    var x2 = tr.left - s.left - 14;
    var y2 = tr.top - s.top + tr.height / 2;
    var cx = (x1 + x2) / 2;
    var cy = Math.min(y1, y2) - 54;

    path.setAttribute('d', 'M' + x1 + ',' + y1 + ' Q' + cx + ',' + cy + ' ' + x2 + ',' + y2);
    head.setAttribute('d', 'M' + (x2 - 18) + ',' + (y2 - 10) + ' L' + x2 + ',' + y2 + ' L' + (x2 - 18) + ',' + (y2 + 10) + ' Z');

    var len = path.getTotalLength ? path.getTotalLength() : 400;
    path.style.transition = 'none';
    path.style.strokeDasharray = len;
    path.style.strokeDashoffset = len;
    head.style.transition = 'none';
    head.style.opacity = '0';
    requestAnimationFrame(function () {
      path.style.transition = 'stroke-dashoffset .68s ease-out';
      path.style.strokeDashoffset = '0';
      setTimeout(function () {
        head.style.transition = 'opacity .25s';
        head.style.opacity = '1';
      }, 620);
    });
  };

  export function createSimPlayer(host, cfg) {
    return new SimPlayer(host, cfg);
  }
