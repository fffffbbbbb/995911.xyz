import {
  exactGlossaryTerm,
  loadMissionTranslationBundle,
  loadTermIndexes,
} from './任务查询.js?v=mission-query-44';

const BLUEPRINT_UUID = '280f47b7-8434-410c-b854-380768fdccec';
const STYLE_ID = 'blueprint-sample-styles';
const blueprintSample = {
  uuid: BLUEPRINT_UUID,
  outputName: 'Omnisky III Cannon',
  outputNameZh: '制空 III 加农炮',
  outputType: 'Weapon Gun',
  craftSeconds: 540,
  defaultAvailable: false,
  components: [
    { key: 'frame', slot: 'Frame', slotZh: '框架', material: 'Agricium', amount: '0.36 SCU', kind: 'resource', effect: 'Integrity', effectZh: '最大生命值', minMultiplier: 0.9, maxMultiplier: 1.1, minQuality: 1 },
    { key: 'emitter', slot: 'Emitter', slotZh: '发射器', material: 'Hadanite', amount: '× 7', kind: 'item', effect: 'Impact Force', effectZh: '冲击力', minMultiplier: 0.95, maxMultiplier: 1.05, minQuality: 1 },
    { key: 'iris', slot: 'Aperture Iris', slotZh: '光圈', material: 'Dolivine', amount: '× 7', kind: 'item', effect: 'Impact Force', effectZh: '冲击力', minMultiplier: 0.95, maxMultiplier: 1.05, minQuality: 1 },
  ],
  dismantle: { seconds: 15, efficiency: 0.5, returns: [{ name: 'Agricium', amount: '0.18 SCU' }] },
  missions: [{ title: 'Tactical Strike Group Needed', category: 'Assassination', chance: 1 }],
  webUrl: 'https://api.star-citizen.wiki/blueprints/omnisky-iii-cannon',
  apiUrl: `https://api.star-citizen.wiki/api/blueprints/${BLUEPRINT_UUID}`,
};

const qualitySample = {
  baseline: 500,
  inputs: blueprintSample.components,
  outputs: [
    { key: 'health', title: '最大生命值', rawTitle: 'Integrity', base: 550, inputKeys: ['frame'] },
    { key: 'impact', title: '冲击力', rawTitle: 'Impact Force', base: 97.2, inputKeys: ['emitter', 'iris'] },
  ],
};

const qualityRatings = [
  { min: 0, max: 299, text: '你做出来干嘛', color: '#f25f5c' },
  { min: 300, max: 499, text: '不如去商店买', color: '#f4a261' },
  { min: 500, max: 699, text: '能用了将就用', color: '#e9c46a' },
  { min: 700, max: 899, text: '这下好用多了', color: '#2a9d8f' },
  { min: 900, max: 1000, text: '建议当传家宝', color: '#c77dff' },
];

const blueprintStyle = `
  .modal-content.blueprint-sample-modal { width: min(96vw, 1120px); max-width: 1120px; max-height: 91vh; }
  .blueprint-sample-modal #modal-title { font-size: 24px; }
  .blueprint-sample { color: #d8e8ef; font-family: inherit; font-size: 18px; }
  .blueprint-sample-intro { margin: 0 0 16px; color: #9eb9c5; font-size: 15px; line-height: 1.65; }
  .blueprint-sample-card { overflow: hidden; border: 1px solid rgba(93, 194, 218, .25); border-radius: 16px; background: linear-gradient(145deg, rgba(19, 43, 59, .98), rgba(7, 20, 32, .98)); box-shadow: 0 18px 46px rgba(0, 0, 0, .24); }
  .blueprint-sample-head { display: grid; grid-template-columns: 58px minmax(0, 1fr) auto; align-items: center; gap: 16px; padding: 23px 25px; border-bottom: 1px solid rgba(109, 175, 194, .16); }
  .blueprint-sample-mark { display: grid; width: 56px; height: 56px; place-items: center; border: 1px solid rgba(83, 215, 241, .35); border-radius: 15px; color: #64d8ef; background: rgba(25, 103, 128, .2); font-size: 28px; }
  .blueprint-sample-eyebrow { color: #79ccdd; font-size: 14px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; }
  .blueprint-sample-title { margin: 5px 0 3px; color: #f2f8fa; font-size: clamp(28px, 3vw, 36px); line-height: 1.2; }
  .blueprint-sample-original { color: #a9c2cb; font-size: 18px; }
  .blueprint-sample-tags { display: flex; flex-wrap: wrap; gap: 8px; padding: 15px 25px 0; }
  .blueprint-sample-tag { padding: 5px 10px; border: 1px solid rgba(82, 202, 228, .3); border-radius: 999px; color: #9be7f3; background: rgba(36, 119, 142, .16); font-size: 16px; font-weight: 700; }
  .blueprint-sample-tag.gold { border-color: rgba(239, 190, 103, .4); color: #f1d39b; background: rgba(137, 91, 29, .17); }
  .blueprint-sample-tag.muted { border-color: rgba(161, 186, 196, .2); color: #b4c5cb; background: rgba(106, 130, 141, .12); }
  .blueprint-sample-section { margin: 0 25px 18px; padding: 16px; border: 1px solid rgba(102, 165, 185, .15); border-radius: 12px; background: rgba(5, 19, 30, .38); }
  .blueprint-sample-section h4 { display: flex; align-items: center; gap: 9px; margin: 0 0 13px; color: #dff6fa; font-size: 22px; }
  .blueprint-sample-section h4::before { width: 3px; height: 18px; border-radius: 9px; content: ''; background: #45c9e5; }
  .blueprint-materials { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .blueprint-material { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-width: 0; padding: 12px 13px; border: 1px solid rgba(89, 169, 191, .15); border-radius: 10px; background: rgba(15, 43, 58, .74); }
  .blueprint-material-copy { min-width: 0; }
  .blueprint-material-kind { margin-bottom: 4px; color: #83a7b4; font-size: 11px; }
  .blueprint-material-name { overflow-wrap: anywhere; color: #e7f4f7; font-size: 15px; font-weight: 750; }
  .blueprint-material-amount { flex: 0 0 auto; color: #77d9ec; font-size: 14px; font-weight: 750; }
  .blueprint-sample-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .blueprint-group { padding: 12px; border: 1px solid rgba(95, 170, 190, .15); border-radius: 10px; background: rgba(14, 39, 54, .68); }
  .blueprint-group-name { color: #f0f8fa; font-size: 20px; font-weight: 800; }
  .blueprint-group-row { display: flex; justify-content: space-between; gap: 10px; margin-top: 9px; color: #abc3cd; font-size: 17px; }
  .blueprint-group-row strong { color: #cbe1e7; font-weight: 650; text-align: right; }
  .blueprint-mission { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 13px; border: 1px solid rgba(89, 169, 191, .15); border-radius: 10px; background: rgba(14, 39, 54, .68); }
  .blueprint-mission-title { color: #e8f5f7; font-size: 20px; font-weight: 750; }
  .blueprint-mission-meta { margin-top: 5px; color: #abc3cd; font-size: 17px; }
  .blueprint-mission-chance { flex: 0 0 auto; color: #86e0b3; font-size: 17px; font-weight: 750; }
  .blueprint-sample-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 13px 25px 17px; color: #a3bcc7; font-size: 17px; }
  .blueprint-sample-foot a { color: #65d5ed; text-decoration: none; }
  .blueprint-sample-foot a:hover { text-decoration: underline; }
  .blueprint-sample-loading { padding: 28px 16px; border: 1px solid rgba(93, 194, 218, .2); border-radius: 12px; color: #a9c9d2; background: rgba(5, 19, 30, .5); text-align: center; }
  .blueprint-sample-section.blueprint-quality-panel { container-type: inline-size; overflow: hidden; margin: 0 25px 18px; padding: 0; border: 1px solid rgba(83, 205, 226, .28); border-radius: 12px; background: linear-gradient(145deg, #122c3d, #091a28); }
  .blueprint-quality-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; padding: 14px 16px 12px; border-bottom: 1px solid rgba(113, 196, 215, .14); }
  .blueprint-quality-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 12px; }
  .blueprint-quality-meta-item { display: inline-flex; align-items: baseline; gap: 5px; color: #abc5cf; font-size: 16px; white-space: nowrap; }
  .blueprint-quality-meta-item + .blueprint-quality-meta-item { padding-left: 12px; border-left: 1px solid rgba(113, 196, 215, .25); }
  .blueprint-quality-meta-item strong { color: #edf8fa; font-size: 20px; font-weight: 800; font-variant-numeric: tabular-nums; }
  .blueprint-quality-head .blueprint-quality-title { margin: 0; color: #ecf9fb; font-size: 24px; line-height: 1.25; }
  .blueprint-quality-subtitle { margin-top: 3px; color: #abc5cf; font-size: 17px; line-height: 1.45; }
  .blueprint-quality-summary { display: inline-flex; align-items: baseline; flex-wrap: wrap; padding: 5px 10px; border: 1px solid color-mix(in srgb, var(--quality-rating-color, #e9c46a) 42%, transparent); border-radius: 8px; color: #d7e8ed; background: color-mix(in srgb, var(--quality-rating-color, #e9c46a) 7%, transparent); font-size: 18px; font-weight: 700; }
  .blueprint-quality-score { color: var(--quality-rating-color, #e9c46a); font-size: 21px; font-weight: 900; font-variant-numeric: tabular-nums; }
  .blueprint-quality-evaluation { margin-left: 7px; color: var(--quality-rating-color, #e9c46a); font-weight: 800; }
  .blueprint-quality-layout { display: grid; gap: 14px; padding: 14px 16px 12px; }
  .blueprint-quality-body { display: grid; gap: 14px; }
  .blueprint-quality-slots { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9px; }
  .blueprint-quality-slot { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: 1fr auto; justify-items: center; gap: 6px; min-width: 0; padding: 11px 13px 7px; border: 1px solid rgba(105, 184, 202, .19); border-radius: 11px; background: rgba(5, 22, 34, .58); }
  .blueprint-quality-knob-wrap { display: grid; place-items: center; width: min(100%, 128px); }
  .quality-knob-face { position: relative; width: 100%; aspect-ratio: 1; }
  .blueprint-quality-knob-svg { display: block; width: 100%; height: auto; overflow: visible; touch-action: none; user-select: none; cursor: pointer; }
  .quality-knob-track { fill: none; stroke: rgba(120, 164, 178, .22); stroke-width: 7; stroke-linecap: round; }
  .quality-knob-progress { fill: none; stroke: var(--quality-input-color, #e9c46a); stroke-width: 7; stroke-linecap: round; }
  .quality-knob-handle { fill: var(--quality-input-color, #e9c46a); stroke: #061725; stroke-width: 3; filter: drop-shadow(0 0 3px var(--quality-input-color, #e9c46a)); cursor: grab; }
  .quality-knob-handle:focus { outline: none; stroke: #fff; stroke-width: 4; }
  .blueprint-quality-knob-svg text { fill: #e6f5f8; font-family: inherit; text-anchor: middle; pointer-events: none; }
  .quality-knob-presets { z-index: 1; display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; width: 100%; margin-top: -12px; }
  .quality-knob-preset { display: grid; place-items: center; min-width: 0; min-height: 28px; padding: 0; border: 1px solid transparent; border-radius: 6px; color: #b7cfd7; background: transparent; font: inherit; font-size: 19px; font-weight: 900; line-height: 1; cursor: pointer; }
  .quality-knob-preset:hover, .quality-knob-preset:focus-visible { border-color: rgba(104, 205, 228, .45); color: #e6f5f8; background: rgba(73, 176, 199, .15); }
  .quality-knob-preset[aria-pressed="true"] { color: var(--quality-input-color, #e9c46a); border-color: rgba(104, 205, 228, .28); }
  .quality-knob-number { position: absolute; top: 48.2%; left: 50%; display: flex; align-items: baseline; justify-content: center; transform: translate(-50%, -50%); color: #e6f5f8; font-size: 20px; font-weight: 900; font-variant-numeric: tabular-nums; line-height: 1; }
  .quality-knob-number input { box-sizing: content-box; width: 4ch; min-width: 0; padding: 2px 0; border: 0; border-bottom: 1px solid rgba(147, 208, 224, .48); border-radius: 0; outline: none; color: inherit; background: transparent; font: inherit; font-variant-numeric: tabular-nums; text-align: center; appearance: textfield; }
  .quality-knob-number input:focus { border-bottom-color: var(--quality-input-color, #e9c46a); }
  .quality-knob-number input::-webkit-inner-spin-button, .quality-knob-number input::-webkit-outer-spin-button { margin: 0; appearance: none; }
  .blueprint-quality-slot-details { width: 100%; min-width: 0; }
  .blueprint-quality-slot-name { color: #e6f5f8; font-size: 22px; font-weight: 850; line-height: 1.3; overflow-wrap: anywhere; }
  .blueprint-quality-slot-material { margin-top: 4px; color: #b7cfd7; font-size: 18px; line-height: 1.35; overflow-wrap: anywhere; }
  .blueprint-quality-slot-amount { margin-top: 3px; color: #a7c0ca; font-size: 16px; line-height: 1.3; }
  .blueprint-quality-slot-effect { margin-top: 7px; color: #9ddce7; font-size: 18px; font-weight: 700; line-height: 1.4; }
  .blueprint-quality-results { min-width: 0; }
  .blueprint-quality-results .blueprint-quality-results-title { display: flex; align-items: center; gap: 7px; margin: 0 0 7px; color: #dff6fa; font-size: 22px; }
  .blueprint-quality-results-title::before { width: 3px; height: 15px; border-radius: 4px; content: ''; background: #45c9e5; }
  .blueprint-quality-results-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
  .blueprint-quality-result { min-width: 0; padding: 9px 12px; border: 1px solid rgba(105, 184, 202, .16); border-radius: 9px; background: rgba(5, 21, 33, .52); }
  .blueprint-quality-result-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .blueprint-quality-result-name { color: #e4f5f7; font-size: 20px; font-weight: 800; }
  .blueprint-quality-result-value { display: flex; align-items: baseline; gap: 6px; margin-top: 3px; color: #abc3cd; font-size: 18px; font-weight: 650; font-variant-numeric: tabular-nums; }
  .blueprint-quality-result-value strong { color: #f1fbfc; font-size: 25px; font-weight: 850; }
  .blueprint-quality-result-percent { color: #a4bdc5; font-size: 18px; font-weight: 750; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .blueprint-quality-result-percent[hidden] { display: none; }
  .blueprint-quality-result-percent:not([data-tone="neutral"]) { font-size: clamp(22px, 2.6cqw, 28px); font-weight: 900; }
  .blueprint-quality-result-percent[data-tone="positive"] { color: #78e0b1; }
  .blueprint-quality-result-percent[data-tone="negative"] { color: #ff9b8f; }
  .blueprint-quality-result-sources { margin-top: 4px; color: #a7c0ca; font-size: 16px; line-height: 1.35; }
  .blueprint-quality-note { margin: 0 16px 12px; color: #abc3cd; font-size: 15px; line-height: 1.45; }
  @container (max-width: 760px) {
    .blueprint-quality-slots { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
    .blueprint-quality-slot { padding: 9px 10px 6px; }
    .blueprint-quality-layout, .blueprint-quality-body { gap: 11px; }
    .blueprint-quality-layout { padding: 11px 12px 9px; }
    .blueprint-quality-head { padding: 11px 12px 10px; }
    .blueprint-quality-note { margin: 0 12px 10px; }
  }
  @container (max-width: 480px) {
    .blueprint-quality-head { display: grid; grid-template-columns: 1fr; justify-items: start; }
    .blueprint-quality-head .blueprint-quality-title { font-size: 22px; }
    .blueprint-quality-subtitle, .blueprint-quality-summary { font-size: 16px; }
    .blueprint-quality-score { font-size: 19px; }
    .blueprint-quality-results-grid { grid-template-columns: 1fr; gap: 6px; }
    .blueprint-quality-slots { grid-template-columns: 1fr; }
    .blueprint-quality-knob-wrap { width: min(100%, 112px); }
    .quality-knob-number { font-size: 17px; }
  }
  [data-bp-source="true"] { color: #a8bdc5; }
  @media (max-width: 760px) {
    .blueprint-sample-head { grid-template-columns: 44px minmax(0, 1fr); gap: 12px; padding: 18px 16px; }
    .blueprint-sample-mark { width: 44px; height: 44px; font-size: 22px; }
    .blueprint-sample-tags { padding: 13px 16px 0; }
    .blueprint-sample-section { margin: 0 16px 14px; padding: 13px; }
    .blueprint-sample-section.blueprint-quality-panel { margin: 0 16px 14px; padding: 0; }
    .blueprint-materials, .blueprint-sample-grid { grid-template-columns: 1fr; }
    .blueprint-sample-foot { padding: 12px 16px 15px; }
  }
`;

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = blueprintStyle;
  document.head.append(style);
}

function node(tag, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function addRow(parent, label, value) {
  const row = node('div', 'blueprint-group-row');
  row.append(node('span', '', label), node('strong', '', value));
  parent.append(row);
}

function qualityLocalizedTerm(source, fallback, glossary, entry, counters) {
  const translated = translatedTerm(source, glossary, entry, counters, false);
  return translated === source ? fallback : translated;
}

function createQualityControl(input, glossary, entry, counters) {
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const card = node('article', 'blueprint-quality-slot');
  const knobWrap = node('div', 'blueprint-quality-knob-wrap');
  const svg = document.createElementNS(svgNamespace, 'svg');
  svg.classList.add('blueprint-quality-knob-svg');
  svg.setAttribute('viewBox', '0 0 112 112');
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', input.slotZh + ' 材料品质旋钮');

  const center = { x: 56, y: 54 };
  const radius = 41;
  const startAngle = 135 * Math.PI / 180;
  const sweepAngle = 270 * Math.PI / 180;
  const pointAt = (quality) => {
    const angle = startAngle + sweepAngle * quality / 1000;
    return {
      x: center.x + radius * Math.cos(angle),
      y: center.y + radius * Math.sin(angle),
    };
  };
  const pathAt = (quality) => {
    if (quality <= 0) return '';
    const start = pointAt(0);
    const end = pointAt(quality);
    const largeArc = sweepAngle * quality / 1000 > Math.PI ? 1 : 0;
    return 'M ' + start.x + ' ' + start.y + ' A ' + radius + ' ' + radius + ' 0 ' + largeArc + ' 1 ' + end.x + ' ' + end.y;
  };
  const make = (tag, attributes, text = '') => {
    const element = document.createElementNS(svgNamespace, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    if (text) element.textContent = text;
    return element;
  };

  const track = make('path', {
    d: pathAt(1000),
    class: 'quality-knob-track',
    'data-quality-interactive': '',
  });
  const progress = make('path', {
    d: pathAt(qualitySample.baseline),
    class: 'quality-knob-progress',
    'data-quality-interactive': '',
  });
  const initialPoint = pointAt(qualitySample.baseline);
  const handle = make('circle', {
    cx: initialPoint.x,
    cy: initialPoint.y,
    r: 7,
    class: 'quality-knob-handle',
    tabindex: '0',
    role: 'slider',
    'aria-label': input.slotZh + ' · ' + input.material,
    'aria-valuemin': '0',
    'aria-valuemax': '1000',
    'aria-valuenow': String(qualitySample.baseline),
    'aria-valuetext': '品质 ' + qualitySample.baseline,
    'data-quality-handle': input.key,
    'data-quality-interactive': '',
  });
  svg.append(track, progress, handle);

  const numberWrap = node('div', 'quality-knob-number');
  const numberInput = document.createElement('input');
  numberInput.type = 'number';
  numberInput.inputMode = 'numeric';
  numberInput.min = '0';
  numberInput.max = '1000';
  numberInput.step = '1';
  numberInput.value = String(qualitySample.baseline);
  numberInput.setAttribute('aria-label', input.slotZh + ' 材料品质，0 至 1000');
  numberWrap.append(node('span', '', 'Q'), numberInput);
  const face = node('div', 'quality-knob-face');
  face.append(svg, numberWrap);
  const presets = node('div', 'quality-knob-presets');
  const presetButtons = [];
  for (const [symbol, value, label] of [
    ['−', 0, '最小值'], ['=', qualitySample.baseline, '基准值'], ['+', 1000, '最大值'],
  ]) {
    const button = node('button', 'quality-knob-preset', symbol);
    button.type = 'button';
    button.title = `${label} Q${value}`;
    button.setAttribute('aria-label', `${input.slotZh}设为${label} ${value}`);
    presets.append(button);
    presetButtons.push({ button, value });
  }
  knobWrap.append(face, presets);

  const details = node('div', 'blueprint-quality-slot-details');
  const material = qualityLocalizedTerm(input.material, input.material, glossary, entry, counters);
  const kind = input.kind === 'resource' ? '资源' : '物品';
  const multiplier = `${Math.round(input.minMultiplier * 100)}%–${Math.round(input.maxMultiplier * 100)}%`;
  details.append(
    node('div', 'blueprint-quality-slot-name', material),
    node('div', 'blueprint-quality-slot-material', `${input.slotZh} · ${kind} · ${input.amount}`),
    node('div', 'blueprint-quality-slot-effect', `${input.effectZh} · ${multiplier}`),
    node('div', 'blueprint-quality-slot-amount', `最低品质 ${input.minQuality} · 范围 0–1000`),
  );
  card.append(details, knobWrap);

  return { input, card, svg, progress, handle, numberInput, presetButtons, center, radius, startAngle, sweepAngle, pathAt, pointAt };
}

function renderQualitySimulator(container, glossary, entry) {
  const counters = { glossary: 0, saved: 0 };
  const root = node('section', 'blueprint-sample-section blueprint-quality-panel');
  const header = node('header', 'blueprint-quality-head');
  const titleCopy = node('div');
  titleCopy.append(
    node('h4', 'blueprint-quality-title', '制造所需材料'),
    node('div', 'blueprint-quality-subtitle', '拖动圆环或输入品质数值'),
  );
  const meta = node('div', 'blueprint-quality-meta');
  for (const [label, value] of [
    ['制造时间', `${Math.round(blueprintSample.craftSeconds / 60)} 分钟`],
    ['投入材料', `${blueprintSample.components.length} 种`],
  ]) {
    const item = node('span', 'blueprint-quality-meta-item');
    item.append(document.createTextNode(label), node('strong', '', value));
    meta.append(item);
  }
  const qualityState = Object.fromEntries(qualitySample.inputs.map((input) => [input.key, qualitySample.baseline]));
  const layout = node('div', 'blueprint-quality-layout');
  const summary = node('div', 'blueprint-quality-summary');
  const scoreValue = node('strong', 'blueprint-quality-score', String(qualitySample.baseline));
  const evaluation = node('span', 'blueprint-quality-evaluation', '');
  summary.append(
    document.createTextNode('综合品质（'),
    scoreValue,
    document.createTextNode('）'),
    evaluation,
  );
  header.append(titleCopy, meta, summary);
  root.append(header);

  const body = node('div', 'blueprint-quality-body');
  const slots = node('div', 'blueprint-quality-slots');
  slots.dataset.slotCount = String(qualitySample.inputs.length);
  const controls = qualitySample.inputs.map((input) => createQualityControl(input, glossary, entry, counters));
  controls.forEach((control) => slots.append(control.card));

  const results = node('section', 'blueprint-quality-results');
  results.append(node('h4', 'blueprint-quality-results-title', '成品属性影响'));
  const resultsGrid = node('div', 'blueprint-quality-results-grid');
  const outputValues = new Map();
  const outputPercents = new Map();
  for (const stat of qualitySample.outputs) {
    const result = node('article', 'blueprint-quality-result');
    const head = node('div', 'blueprint-quality-result-head');
    const percent = node('strong', 'blueprint-quality-result-percent');
    percent.hidden = true;
    const value = node('div', 'blueprint-quality-result-value');
    const current = node('strong', '', String(stat.base));
    value.append(node('span', '', stat.base + ' →'), current);
    value.dataset.qualityOutputValue = stat.key;
    percent.dataset.qualityOutputPercent = stat.key;
    head.append(node('span', 'blueprint-quality-result-name', stat.title), percent);
    const sourceNames = stat.inputKeys.map((key) => qualitySample.inputs.find((input) => input.key === key)?.slotZh).filter(Boolean);
    const sources = node('div', 'blueprint-quality-result-sources', '影响材料 · ' + sourceNames.join('、'));
    result.append(head, value, sources);
    resultsGrid.append(result);
    outputValues.set(stat.key, current);
    outputPercents.set(stat.key, percent);
  }
  results.append(resultsGrid);
  body.append(slots, results);
  layout.append(body);
  root.append(layout);

  const note = node('p', 'blueprint-quality-note', '模拟估算 · 综合品质取材料平均值，属性按 Q500 基准线性计算。');
  root.append(note);

  function ratingFor(quality) {
    return qualityRatings.find((candidate) => quality <= candidate.max) || qualityRatings[qualityRatings.length - 1];
  }

  function refreshQualityView() {
    for (const control of controls) {
      const quality = qualityState[control.input.key];
      const rating = ratingFor(quality);
      const point = control.pointAt(quality);
      control.card.style.setProperty('--quality-input-color', rating.color);
      control.progress.setAttribute('d', control.pathAt(quality));
      control.handle.setAttribute('cx', String(point.x));
      control.handle.setAttribute('cy', String(point.y));
      control.handle.setAttribute('aria-valuenow', String(quality));
      control.handle.setAttribute('aria-valuetext', '品质 ' + quality);
      for (const { button, value } of control.presetButtons) button.setAttribute('aria-pressed', String(quality === value));
      if (document.activeElement !== control.numberInput) control.numberInput.value = String(quality);
    }

    const qualityScore = Math.round(qualitySample.inputs.reduce((sum, input) => sum + qualityState[input.key], 0) / qualitySample.inputs.length);
    const rating = ratingFor(qualityScore);
    scoreValue.textContent = String(qualityScore);
    evaluation.textContent = rating.text;
    summary.style.setProperty('--quality-rating-color', rating.color);

    for (const stat of qualitySample.outputs) {
      const modifier = stat.inputKeys.reduce((sum, key) => {
        const input = qualitySample.inputs.find((candidate) => candidate.key === key);
        const halfRange = (input.maxMultiplier - input.minMultiplier) * 50;
        return sum + ((qualityState[key] - qualitySample.baseline) / qualitySample.baseline) * halfRange;
      }, 0);
      const currentValue = Number((stat.base * (1 + modifier / 100)).toFixed(2));
      const value = outputValues.get(stat.key);
      const percent = outputPercents.get(stat.key);
      if (value) value.textContent = String(currentValue);
      if (percent) {
        const displayed = Number(modifier.toFixed(2));
        percent.hidden = displayed === 0;
        percent.textContent = displayed > 0 ? `+${displayed}%` : displayed < 0 ? `−${Math.abs(displayed)}%` : '';
        percent.dataset.tone = displayed > 0 ? 'positive' : displayed < 0 ? 'negative' : 'neutral';
        if (displayed === 0) percent.removeAttribute('aria-label');
        else percent.setAttribute('aria-label', displayed > 0 ? `增益 ${displayed}%` : `减效 ${Math.abs(displayed)}%`);
      }
    }
  }

  function qualityFromPointer(event, control) {
    const transform = control.svg.getScreenCTM();
    if (!transform) return qualityState[control.input.key];
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse());
    const dx = point.x - control.center.x;
    const dy = point.y - control.center.y;
    let angle = Math.atan2(dy, dx) * 180 / Math.PI;
    angle = (angle + 360) % 360;
    let progressDegrees;
    if (angle >= 135) progressDegrees = angle - 135;
    else if (angle <= 45) progressDegrees = angle + 225;
    else progressDegrees = angle < 90 ? 270 : 0;
    return Math.min(1000, Math.max(0, Math.round(progressDegrees / 270 * 1000)));
  }

  for (const control of controls) {
    let dragging = false;
    for (const { button, value } of control.presetButtons) {
      button.addEventListener('click', () => {
        qualityState[control.input.key] = value;
        refreshQualityView();
      });
    }
    control.numberInput.addEventListener('focus', () => control.numberInput.select());
    control.numberInput.addEventListener('input', () => {
      if (control.numberInput.value === '') return;
      const value = Number(control.numberInput.value);
      if (!Number.isFinite(value)) return;
      const quality = Math.min(1000, Math.max(0, Math.round(value)));
      qualityState[control.input.key] = quality;
      if (value < 0 || value > 1000) control.numberInput.value = String(quality);
      refreshQualityView();
    });
    control.numberInput.addEventListener('blur', () => {
      control.numberInput.value = String(qualityState[control.input.key]);
    });
    control.numberInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') control.numberInput.blur();
    });
    control.svg.addEventListener('pointerdown', (event) => {
      if (!event.target.closest('[data-quality-interactive]')) return;
      dragging = true;
      control.svg.setPointerCapture(event.pointerId);
      qualityState[control.input.key] = qualityFromPointer(event, control);
      refreshQualityView();
      event.preventDefault();
    });
    control.svg.addEventListener('pointermove', (event) => {
      if (!dragging) return;
      qualityState[control.input.key] = qualityFromPointer(event, control);
      refreshQualityView();
    });
    control.svg.addEventListener('pointerup', (event) => {
      dragging = false;
      if (control.svg.hasPointerCapture(event.pointerId)) control.svg.releasePointerCapture(event.pointerId);
    });
    control.svg.addEventListener('pointercancel', () => { dragging = false; });
    control.svg.addEventListener('keydown', (event) => {
      const handle = event.target.closest('[data-quality-handle]');
      if (!handle) return;
      const key = handle.dataset.qualityHandle;
      const steps = { ArrowRight: 10, ArrowUp: 10, ArrowLeft: -10, ArrowDown: -10, PageUp: 100, PageDown: -100 };
      if (event.key === 'Home') qualityState[key] = 0;
      else if (event.key === 'End') qualityState[key] = 1000;
      else if (steps[event.key]) qualityState[key] = Math.min(1000, Math.max(0, qualityState[key] + steps[event.key]));
      else return;
      refreshQualityView();
      event.preventDefault();
    });
  }

  refreshQualityView();
  container.append(root);
}
function translatedTerm(source, glossary, entry, counters, original) {
  if (original) return source;
  const fromGlossary = exactGlossaryTerm(source, glossary?.english);
  if (fromGlossary !== source) {
    counters.glossary += 1;
    return fromGlossary;
  }
  const saved = entry?.terms?.[source] || entry?.missions?.[source];
  if (saved) {
    counters.saved += 1;
    return saved;
  }
  return source;
}

function renderBlueprint(container, glossary, entry, original) {
  const counters = { glossary: 0, saved: 0 };
  const card = node('article', 'blueprint-sample-card');
  const head = node('header', 'blueprint-sample-head');
  head.append(node('div', 'blueprint-sample-mark', '⬡'));
  const titleBox = node('div');
  titleBox.append(
    node('div', 'blueprint-sample-eyebrow', 'CRAFTING BLUEPRINT · API SAMPLE'),
    node('h3', 'blueprint-sample-title', original ? blueprintSample.outputName : blueprintSample.outputNameZh),
    node('div', 'blueprint-sample-original', original ? '中文译名按术语表优先匹配，缺项读取共用预译文件' : `API 原文：${blueprintSample.outputName}`),
  );
  head.append(titleBox);
  card.append(head);

  const tags = node('div', 'blueprint-sample-tags');
  const typeLabel = translatedTerm(blueprintSample.outputType, glossary, entry, counters, original);
  tags.append(node('span', 'blueprint-sample-tag', typeLabel));
  tags.append(node('span', 'blueprint-sample-tag gold', original ? '未默认开放' : '需通过任务解锁'));
  tags.append(node('span', 'blueprint-sample-tag muted', `${blueprintSample.missions.length} 项关联任务`));
  card.append(tags);

  renderQualitySimulator(card, glossary, entry);

  const dismantleSection = node('section', 'blueprint-sample-section');
  dismantleSection.append(node('h4', '', original ? 'Dismantle Return' : '拆解返还'));
  const dismantleRows = node('div', 'blueprint-sample-grid');
  const dismantleInfo = node('div', 'blueprint-group');
  dismantleInfo.append(node('div', 'blueprint-group-name', original ? 'Dismantling' : '拆解参数'));
  addRow(dismantleInfo, original ? 'Time' : '耗时', `${blueprintSample.dismantle.seconds} 秒`);
  addRow(dismantleInfo, original ? 'Efficiency' : '返还效率', `${Math.round(blueprintSample.dismantle.efficiency * 100)}%`);
  dismantleRows.append(dismantleInfo);
  for (const returned of blueprintSample.dismantle.returns) {
    const item = node('div', 'blueprint-group');
    item.append(node('div', 'blueprint-group-name', original ? 'Returned material' : '返还材料'));
    addRow(item, original ? 'Resource' : '资源', translatedTerm(returned.name, glossary, entry, counters, original));
    addRow(item, original ? 'Quantity' : '返还量', returned.amount);
    dismantleRows.append(item);
  }
  dismantleSection.append(dismantleRows);
  card.append(dismantleSection);

  const missionSection = node('section', 'blueprint-sample-section');
  missionSection.append(node('h4', '', original ? 'Unlocking Mission' : '蓝图解锁任务'));
  for (const mission of blueprintSample.missions) {
    const row = node('div', 'blueprint-mission');
    const copy = node('div');
    const title = translatedTerm(mission.title, glossary, entry, counters, original);
    copy.append(node('div', 'blueprint-mission-title', title));
    copy.append(node('div', 'blueprint-mission-meta', `${original ? mission.category : translatedTerm(mission.category, glossary, entry, counters, original)} · ${original ? 'Reward chance' : '解锁概率'} ${Math.round(mission.chance * 100)}%`));
    row.append(copy, node('div', 'blueprint-mission-chance', original ? 'Guaranteed' : '必定解锁'));
    missionSection.append(row);
  }
  card.append(missionSection);

  const footer = node('footer', 'blueprint-sample-foot');
  const links = node('span');
  const apiLink = node('a', '', 'API 详情 ↗');
  apiLink.href = blueprintSample.apiUrl;
  apiLink.target = '_blank';
  apiLink.rel = 'noopener noreferrer';
  const webLink = node('a', '', '百科条目 ↗');
  webLink.href = blueprintSample.webUrl;
  webLink.target = '_blank';
  webLink.rel = 'noopener noreferrer';
  links.append(apiLink, document.createTextNode('　'), webLink);
  footer.append(links);
  card.append(footer);
  container.replaceChildren(card);
}

export async function openBlueprintSample(container) {
  ensureStyles();
  document.querySelector('#modal-overlay .modal-content')?.classList.add('blueprint-sample-modal');
  container.innerHTML = '<div class="blueprint-sample"><p class="blueprint-sample-intro">蓝图卡片视觉与翻译流程样例。当前只展示一条真实 API 记录，不启动全量查询，也不连接 R2。</p><div class="blueprint-sample-loading">正在读取任务共用的术语词典与预译文件…</div></div>';
  try {
    const [glossary, bundle] = await Promise.all([loadTermIndexes(), loadMissionTranslationBundle()]);
    if (!container.isConnected || !document.getElementById('modal-overlay')?.classList.contains('show')) return;
    const entry = bundle.blueprints?.[BLUEPRINT_UUID] || {};
    const shell = node('div', 'blueprint-sample');
    const cardSlot = node('div');
    shell.append(cardSlot);
    renderBlueprint(cardSlot, glossary, entry, false);
    container.replaceChildren(shell);
  } catch (error) {
    if (!container.isConnected) return;
    const message = node('div', 'mission-status mission-status-error', error.message || '蓝图样例载入失败');
    container.replaceChildren(message);
  }
}
