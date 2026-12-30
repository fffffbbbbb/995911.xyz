let activeFrame = null;
let styleReady = false;

function ensureStyles() {
  if (styleReady || document.querySelector('[data-starmap-v2-site-style]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('../../样式/星图新版入口.css?v=starmap-v2-site-5', import.meta.url).href;
  link.dataset.starmapV2SiteStyle = 'true';
  document.head.append(link);
  styleReady = true;
}

function onEmbeddedMessage(event) {
  if (!activeFrame || event.origin !== location.origin || event.source !== activeFrame.contentWindow) return;
  if (event.data?.type === 'starmap-v2:close') {
    document.getElementById('modal-close-btn')?.click();
  }
}

window.addEventListener('message', onEmbeddedMessage);

export function cancelStarMapTool() {
  activeFrame?.remove();
  activeFrame = null;
  document.querySelector('#modal-overlay .modal-content')?.classList.remove('starmap-v2-modal');
}

export function openStarMapTool(body) {
  cancelStarMapTool();
  if (!body) return;
  ensureStyles();

  const modal = body.closest('.modal-content');
  modal?.classList.add('starmap-v2-modal');

  const frame = document.createElement('iframe');
  frame.className = 'starmap-v2-frame';
  frame.title = '星际星图';
  frame.allow = 'fullscreen';
  frame.referrerPolicy = 'same-origin';
  const runtime = new URL('../../星图重建/构建-v2/运行时/index.html', import.meta.url);
  runtime.searchParams.set('embed', '1');
  runtime.searchParams.set('v', 'starmap-v2-site-10');
  frame.src = runtime.href;
  activeFrame = frame;
  body.replaceChildren(frame);
}

document.addEventListener('toolmodal:closed', cancelStarMapTool);
document.addEventListener('toolmodal:content-replaced', cancelStarMapTool);
