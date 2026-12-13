const CONSENT_KEY = 'sc-site-mozilla-translation-consent-v1';
const ENGINE_URL = './任务查询Mozilla引擎.js?v=mozilla-local-primary-fallback-9';
const STYLE_ID = 'sc-local-translation-styles';
const COMPRESSED_SIZES = {
  'model.enzh.intgemm.alphas.bin': 33375922,
  'lex.50.50.enzh.s2t.bin': 2536039,
  'srcvocab.enzh.spm': 407784,
  'trgvocab.enzh.spm': 425748,
};

let enginePromise = null;
let sharedEngine = null;
const pairPromises = new Map();
const progressSubscribers = new Set();
const readyPairs = new Set();

function readConsent() {
  try { return localStorage.getItem(CONSENT_KEY) || ''; } catch { return ''; }
}

function saveConsent(value) {
  try { localStorage.setItem(CONSENT_KEY, value); } catch {}
}

function broadcastProgress(event) {
  for (const subscriber of progressSubscribers) {
    try { subscriber(event); } catch {}
  }
}

async function getEngine() {
  if (!enginePromise) {
    enginePromise = import(ENGINE_URL).then(({ MozillaBergamotTranslator }) => {
      sharedEngine = new MozillaBergamotTranslator(broadcastProgress);
      return sharedEngine;
    }).catch((error) => {
      enginePromise = null;
      throw error;
    });
  }
  return enginePromise;
}

function normalizePair(from, to) {
  const source = String(from || '').toLowerCase().split(/[-_]/)[0];
  const target = String(to || '').toLowerCase().split(/[-_]/)[0];
  if (source !== 'en' || target !== 'zh') {
    throw new Error('本站目前只下载英译简中模型；所有后续功能共用这一个方向。');
  }
  return 'en-zh';
}

async function loadPair(from, to) {
  const pair = normalizePair(from, to);
  if (pairPromises.has(pair)) {
    const wasReady = readyPairs.has(pair);
    const engine = await pairPromises.get(pair);
    if (wasReady) broadcastProgress({ status: 'pair-ready', pair, cached: true });
    return engine;
  }
  {
    const task = (async () => {
      broadcastProgress({ status: 'pair-start', pair });
      try {
        const engine = await getEngine();
        await engine.load('en', 'zh');
        readyPairs.add(pair);
        broadcastProgress({ status: 'pair-ready', pair });
        return engine;
      } catch (error) {
        broadcastProgress({ status: 'pair-error', pair, message: error?.message || String(error) });
        pairPromises.delete(pair);
        throw error;
      }
    })();
    pairPromises.set(pair, task);
  }
  return pairPromises.get(pair);
}

function addStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .sc-local-translation { display:grid; gap:8px; margin:0 0 13px; padding:11px 13px; border:1px solid rgba(86,190,216,.25); border-radius:10px; background:linear-gradient(110deg,rgba(8,36,53,.7),rgba(10,20,34,.72)); color:#c8e5ed; }
    .sc-local-translation-head { display:flex; align-items:center; justify-content:space-between; gap:10px; }
    .sc-local-translation-title { color:#b8edf5; font-size:13px; font-weight:750; }
    .sc-local-translation-state { color:#8faeb9; font-size:12px; }
    .sc-local-translation progress { width:100%; height:9px; accent-color:#58d5e8; }
    .sc-local-translation[aria-busy="false"] progress { display:none; }
    .sc-local-translation-status { color:#9bb8c2; font-size:12px; line-height:1.55; overflow-wrap:anywhere; }
    .sc-local-translation-button { justify-self:start; min-height:34px; padding:0 12px; border:1px solid rgba(84,199,222,.45); border-radius:7px; color:#c9f4fa; background:rgba(28,98,123,.35); font:inherit; font-size:12px; font-weight:700; cursor:pointer; }
    .sc-local-translation-button:hover { border-color:#75e4f5; background:rgba(31,125,148,.48); }
    .sc-local-translation-dialog { position:fixed; inset:0; box-sizing:border-box; width:min(92vw,560px); max-width:calc(100vw - 24px); max-height:88vh; margin:auto; overflow-y:auto; padding:0; border:1px solid rgba(111,211,234,.4); border-radius:14px; color:#e8f5f8; background:#102536; box-shadow:0 22px 80px rgba(0,0,0,.56); }
    .sc-local-translation-dialog::backdrop { background:rgba(1,6,12,.78); backdrop-filter:blur(3px); }
    .sc-local-translation-dialog-head { display:flex; justify-content:space-between; align-items:center; padding:18px 20px; border-bottom:1px solid rgba(113,194,221,.16); background:linear-gradient(110deg,#183b50,#14283b); }
    .sc-local-translation-dialog h2 { margin:0; font-size:20px; }
    .sc-local-translation-dialog-close { width:34px; height:34px; border:1px solid rgba(150,205,220,.3); border-radius:8px; color:#ccecf2; background:rgba(255,255,255,.04); font-size:22px; cursor:pointer; }
    .sc-local-translation-dialog-body { display:grid; gap:12px; padding:18px 20px; }
    .sc-local-translation-dialog-body p { margin:0; color:#bed3da; font-size:14px; line-height:1.7; }
    .sc-local-translation-dialog-body strong { color:#f1fbfd; }
    .sc-local-translation-dialog-actions { display:flex; justify-content:flex-end; flex-wrap:wrap; gap:9px; padding:14px 20px 18px; border-top:1px solid rgba(113,194,221,.14); }
    .sc-local-translation-dialog-actions button { min-height:42px; padding:0 15px; border:1px solid rgba(117,198,219,.34); border-radius:8px; color:#d7edf2; background:rgba(255,255,255,.04); font:inherit; font-weight:700; cursor:pointer; }
    .sc-local-translation-dialog-actions [data-action="download"] { border-color:rgba(69,200,225,.74); color:#042331; background:linear-gradient(110deg,#43c8db,#69dcdf); }
    .sc-local-translation-toast { position:fixed; z-index:2147483000; right:22px; bottom:22px; max-width:min(390px,calc(100vw - 32px)); padding:13px 17px; border:1px solid rgba(92,220,174,.46); border-radius:10px; color:#ddfff0; background:rgba(8,35,37,.96); box-shadow:0 12px 36px rgba(0,0,0,.38); font-size:14px; line-height:1.5; opacity:0; transform:translateY(10px); transition:opacity .22s ease,transform .22s ease; pointer-events:none; }
    .sc-local-translation-toast.visible { opacity:1; transform:translateY(0); }
    .sc-local-translation-toast.error { border-color:rgba(255,118,128,.55); color:#ffe3e4; background:rgba(48,18,27,.97); }
    @media (max-width:600px) { .sc-local-translation-dialog-head,.sc-local-translation-dialog-body { padding-left:15px; padding-right:15px; } .sc-local-translation-toast { right:12px; bottom:12px; } }
  `;
  document.head.append(style);
}

function pairFromFile(file) {
  if (String(file || '').includes('.enzh.')) return 'en-zh';
  return '';
}

function createLocalTranslationSession({ container, featureName = '本机翻译', host = null } = {}) {
  addStyles();
  const panel = document.createElement('section');
  panel.className = 'sc-local-translation';
  panel.setAttribute('aria-live', 'polite');
  panel.setAttribute('aria-busy', 'false');
  panel.innerHTML = `
    <div class="sc-local-translation-head"><span class="sc-local-translation-title">Mozilla 本机翻译 · ${featureName}</span><span class="sc-local-translation-state">可选</span></div>
    <progress max="100" value="0" hidden></progress>
    <div class="sc-local-translation-status">翻译模型尚未启用；你可以继续查看英文内容。</div>
    <button class="sc-local-translation-button" type="button">启用中文翻译</button>`;
  (host || container)?.replaceChildren(panel);

  const progress = panel.querySelector('progress');
  const status = panel.querySelector('.sc-local-translation-status');
  const state = panel.querySelector('.sc-local-translation-state');
  const button = panel.querySelector('.sc-local-translation-button');
  const loadedFiles = new Map();
  let consent = readConsent();
  let promptPromise = null;
  let destroyed = false;
  let sourceMode = 'pages';
  let activePair = 'en-zh';
  let toastTimer = 0;
  let activeDialog = null;
  let closePrompt = null;
  let usingCache = false;

  function setStatus(message, busy = false, isError = false) {
    if (destroyed) return;
    status.textContent = message;
    status.style.color = isError ? '#ff9b9d' : '';
    panel.setAttribute('aria-busy', busy ? 'true' : 'false');
    progress.hidden = !busy;
  }

  function showToast(message, isError = false) {
    if (destroyed || !document.body) return;
    let toast = document.getElementById('sc-local-translation-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'sc-local-translation-toast';
      toast.className = 'sc-local-translation-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.append(toast);
    }
    toast.textContent = message;
    toast.classList.toggle('error', isError);
    toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('visible'), 3600);
  }

  function expectedFileBytes(file, reportedTotal = 0) {
    if (sourceMode === 'mirror') return Number(reportedTotal) || 0;
    return COMPRESSED_SIZES[file] || Number(reportedTotal) || 0;
  }

  function updateAggregateProgress() {
    let loaded = 0;
    let total = 0;
    for (const part of loadedFiles.values()) {
      loaded += part.loaded;
      total += part.total;
    }
    const percent = total ? Math.min(99, Math.round(loaded / total * 100)) : 0;
    progress.value = percent;
    const sourceLabel = sourceMode === 'mirror' ? '备用源' : '本站资源';
    const amount = total ? ` · ${(loaded / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)} MiB` : '';
    setStatus(`正在下载英译简中模型 · ${sourceLabel} ${percent}%${amount}`, true);
  }

  function onEngineProgress(event) {
    if (destroyed) return;
    const direction = event.pair || pairFromFile(event.file);
    if (direction && direction !== activePair) return;
    if (event.status === 'pair-start') {
      activePair = event.pair || activePair;
      loadedFiles.clear();
      sourceMode = 'pages';
      usingCache = false;
      state.textContent = '正在准备';
      setStatus('正在连接本站模型资源…', true);
    } else if (event.status === 'source') {
      const label = String(event.file || '');
      if (/npmmirror|ZStatic/.test(label)) {
        usingCache = false;
        sourceMode = 'mirror';
        loadedFiles.clear();
        state.textContent = '正在使用备用源';
      } else if (/浏览器已缓存/.test(label)) {
        sourceMode = 'cache';
        usingCache = true;
        state.textContent = '使用本机缓存';
        setStatus('正在载入浏览器缓存的翻译模型…', true);
      } else {
        usingCache = false;
        sourceMode = 'pages';
        state.textContent = '正在下载';
      }
      if (sourceMode !== 'cache') setStatus(label, true);
    } else if (event.status === 'progress' && event.file) {
      const total = expectedFileBytes(event.file, event.total);
      const loaded = event.progress >= 100 && total ? total : Math.min(total || Number(event.loaded) || 0, Number(event.loaded) || 0);
      loadedFiles.set(event.file, { loaded, total });
      updateAggregateProgress();
    } else if (event.status === 'loading') {
      state.textContent = '载入中';
      setStatus(event.file ? `正在载入 ${event.file}…` : '正在启动 Mozilla Bergamot 本机引擎…', true);
    } else if (event.status === 'pair-ready') {
      activePair = event.pair || activePair;
      progress.value = 100;
      progress.hidden = false;
      state.textContent = '已就绪';
      button.hidden = true;
      button.textContent = '启用中文翻译';
      setStatus('英译简中模型已就绪；文字仅在当前设备翻译。', false);
      if (!usingCache && !event.cached) showToast('Mozilla 本机翻译已就绪，可以开始查看中文内容。');
      container?.dispatchEvent(new CustomEvent('sc-local-translation-ready', { detail: { direction: event.pair } }));
    } else if (event.status === 'pair-error') {
      state.textContent = '载入失败';
      button.hidden = false;
      button.textContent = '重试本机翻译';
      setStatus(`模型载入失败：${event.message || '请检查网络后重试。'}`, false, true);
      showToast('本机翻译模型没有载入，请检查网络后重试。', true);
    }
  }

  function openConsentDialog() {
    if (consent === 'enabled') return Promise.resolve(true);
    if (promptPromise) return promptPromise;
    promptPromise = new Promise((resolve) => {
      const dialog = document.createElement('dialog');
      dialog.className = 'sc-local-translation-dialog';
      dialog.setAttribute('aria-labelledby', 'sc-translation-dialog-title');
      dialog.innerHTML = `
        <div class="sc-local-translation-dialog-head">
          <h2 id="sc-translation-dialog-title">启用${featureName}的中文翻译？</h2>
          <button class="sc-local-translation-dialog-close" type="button" data-action="skip" aria-label="关闭并保留英文">×</button>
        </div>
        <div class="sc-local-translation-dialog-body">
          <p><strong>这个 Mozilla 模型会做什么：</strong>把当前功能中的英文资料翻译成简体中文；站内《星际公民》术语表会优先保护专有词。</p>
          <p><strong>隐私与下载：</strong>翻译在你的浏览器和设备本地完成，任务文本不会发送给 Google 或其他翻译服务。首次下载唯一需要的英译中模型约 42 MB，浏览器会缓存以便下次复用；首次中文搜索还会按需建立中文索引，并保存在当前浏览器。</p>
          <p>模型文件先从本站下载；只有本站资源加载或校验失败，才会尝试阿里云 npmmirror 和 ZStatic。若你习惯看英文，关闭此窗即可继续使用，之后仍可从此功能区重新启用。</p>
        </div>
        <div class="sc-local-translation-dialog-actions">
          <button type="button" data-action="skip">暂不下载，保留英文</button>
          <button type="button" data-action="download">下载并启用</button>
        </div>`;
      activeDialog = dialog;
      let finished = false;
      const finish = (accepted) => {
        if (finished) return;
        finished = true;
        consent = accepted ? 'enabled' : (consent || 'skipped');
        if (accepted) saveConsent('enabled');
        else if (!readConsent()) saveConsent('skipped');
        try { dialog.close(); } catch {}
        dialog.remove();
        if (activeDialog === dialog) activeDialog = null;
        closePrompt = null;
        promptPromise = null;
        button.hidden = accepted;
        state.textContent = accepted ? '正在准备' : '英文模式';
        setStatus(accepted ? '准备下载 Mozilla 英译简中模型…' : '已保留英文原文。要使用中文翻译时可再次启用。', accepted);
        resolve(accepted);
        if (accepted) void loadPair('en', 'zh').catch(() => {});
      };
      closePrompt = () => finish(false);
      dialog.querySelector('[data-action="skip"]').addEventListener('click', () => finish(false));
      dialog.querySelector('[data-action="download"]').addEventListener('click', () => finish(true));
      dialog.addEventListener('cancel', (event) => { event.preventDefault(); finish(false); });
      dialog.addEventListener('click', (event) => { if (event.target === dialog) finish(false); });
      document.body.append(dialog);
      dialog.showModal();
      dialog.querySelector('[data-action="download"]').focus();
    });
    return promptPromise;
  }

  async function getTranslator(from = 'en', to = 'zh', onProgress = null) {
    normalizePair(from, to);
    if (!consent) await openConsentDialog();
    if (consent !== 'enabled') return null;
    try {
      const engine = await loadPair('en', 'zh');
      return {
        translate: (text) => engine.translate(String(text ?? ''), 'en', 'zh'),
        translateMany: (texts) => engine.translateMany(texts.map(String), 'en', 'zh'),
        destroy() {},
      };
    } catch (error) {
      onProgress?.(`Mozilla 模型未能载入：${error?.message || error}`);
      throw error;
    }
  }

  async function requestTranslator(from = 'en', to = 'zh', onProgress = null) {
    normalizePair(from, to);
    const accepted = await openConsentDialog();
    if (!accepted) return null;
    return getTranslator('en', 'zh', onProgress);
  }

  button.addEventListener('click', () => {
    if (consent === 'enabled') {
      state.textContent = '正在准备';
      setStatus('正在重试加载 Mozilla 英译简中模型…', true);
      void loadPair('en', 'zh').catch(() => {});
    } else {
      void openConsentDialog();
    }
  });
  progressSubscribers.add(onEngineProgress);

  if (consent === 'enabled') {
    button.hidden = true;
    state.textContent = '已启用';
    setStatus('正在检查浏览器缓存的 Mozilla 英译简中模型…', true);
    void loadPair('en', 'zh').catch(() => {});
  } else if (!consent) {
    void openConsentDialog();
  } else {
    state.textContent = '英文模式';
    button.hidden = false;
  }

  return {
    getTranslator,
    requestTranslator,
    enable: openConsentDialog,
    destroy() {
      destroyed = true;
      progressSubscribers.delete(onEngineProgress);
      closePrompt?.();
      clearTimeout(toastTimer);
      if (activeDialog?.open) {
        try { activeDialog.close(); } catch {}
        activeDialog.remove();
      }
      activeDialog = null;
    },
  };
}

export { createLocalTranslationSession };