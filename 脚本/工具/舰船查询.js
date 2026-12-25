const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

let activeFrame = null;

export function cancelShipQueryTool() {
  if (activeFrame) {
    activeFrame.src = 'about:blank';
    activeFrame = null;
  }
  document.querySelector('#modal-overlay .modal-content')?.classList.remove('ship-query-modal');
}

document.addEventListener('toolmodal:closed', cancelShipQueryTool);
document.addEventListener('toolmodal:content-replaced', cancelShipQueryTool);

export function openShipQueryTool(body) {
  cancelShipQueryTool();
  const modal = body.closest('.modal-content');
  modal?.classList.add('ship-query-modal');
  const frame = document.createElement('iframe');
  frame.className = 'ship-query-frame';
  frame.title = '舰船信息查询';
  frame.src = '/舰船查询/index.html?v=ship-query-4';
  frame.setAttribute('allow', 'fullscreen');
  frame.referrerPolicy = 'same-origin';
  body.replaceChildren(frame);
  activeFrame = frame;
}
