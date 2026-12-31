import {
  MISSION_CATEGORY_LABELS, categoryKey, missionCategoryValue,
  missionCategoryGroups, matchesMissionCategory,
} from '../数据/任务分类.js?v=1';

const PAGE_SIZE = 30;
const SUPPORTED_SNAPSHOT_PAGE_SIZES = new Set([30, 200]);
const NO_DATA = '未知';
const MISSION_PLACEHOLDER_PATTERN = /^(?:\[[^\]\r\n]+\]|<\s*=.*?=\s*>|<(?:none|unknown)>)$/i;
const SNAPSHOT_LOCAL_CACHE_TTL = 24 * 60 * 60 * 1000;
const SNAPSHOT_MANIFEST_TTL = SNAPSHOT_LOCAL_CACHE_TTL;
const SNAPSHOT_LOCAL_DB_NAME = 'sc-mission-snapshot-cache-v3';
const SNAPSHOT_LOCAL_STORE = 'entries';
const SEARCH_PAGE_CONCURRENCY = 4;
const TERM_INDEX_TIMEOUT_MS = 15_000;
const SNAPSHOT_BASE_URL = '/脚本/数据/静态快照/v1/任务';
const SNAPSHOT_SOURCE_LABEL = 'GitHub 静态快照';
const TERM_INDEX_URL = '/脚本/数据/任务翻译词库.json?v=terms-5';
const MISSION_TRANSLATION_URL = '/脚本/数据/任务预翻译.json?v=mission-pretranslation-7';
const MISSION_LOCATION_TRANSLATION_URL = '/脚本/数据/任务地点预翻译.json?v=mission-locations-1';
const RUN_STYLE_ID = 'mission-tool-styles';
let missionLocationTranslationsPromise;
let missionLocationTranslations = Object.create(null);
const MISSION_DETAIL_TERM_TRANSLATIONS = new Map([
  ['associate', '合作成员'],
  ['dedicated racer', '专注赛车手'],
  ['elite contractor', '精英承包商'],
  ['experienced racer', '资深赛车手'],
  ['factionreputation', '阵营声望'],
  ['faction reputation', '阵营声望'],
  ['faction_reputation', '阵营声望'],
  ['faction standing', '阵营声望'],
  ['guildreputation', '公会声望'],
  ['guild reputation', '公会声望'],
  ['guild_reputation', '公会声望'],
  ['head contractor', '首席承包商'],
  ['jr. contractor', '初级承包商'],
  ['missiongiverreputation', '任务发布者声望'],
  ['mission giver reputation', '任务发布者声望'],
  ['mission_giver_reputation', '任务发布者声望'],
  ['personalcooldown', '个人冷却'],
  ['missioncooldown', '任务冷却'],
  ['missionitem', '任务物品'],
  ['mission item', '任务物品'],
  ['novice racer', '初级赛车手'],
  ['not eligible', '不符合资格'],
  ['none', '无'],
  ['no cooldown', '无冷却'],
  ['once', '仅一次'],
  ['package', '包裹'],
  ['practiced racer', '进阶赛车手'],
  ['prestige 1', '威望等级 1'],
  ['prestige 2', '威望等级 2'],
  ['prestige 3', '威望等级 3'],
  ['prospective associate', '预备合作成员'],
  ['racer', '赛车手'],
  ['racing enthusiast', '赛车爱好者'],
  ['resource', '指定货物'],
  ['rookie racer', '新手赛车手'],
  ['senior contractor', '资深承包商'],
  ['sr. contractor', '资深承包商'],
  ['tagmatch', '标签匹配'],
  ['tag match', '标签匹配'],
  ['trusted associate', '可信赖的合作成员'],
  ['veteran contractor', '老练承包商'],
  ['weekly', '每周刷新'],
  ['daily', '每日刷新'],
  ['cooldown', '冷却'],
  ['personal cooldown', '个人冷却'],
  ['mission cooldown', '任务冷却'],
  ['specificitem', '指定物品'],
  ['specific item', '指定物品'],
  ['commodity', '商品'],
  ['cargo', '货物'],
  ['never', '无冷却'],
  ['unknown', '未知'],
  ['n/a', '未知'],
]);
const MISSION_PREREQUISITE_TAG_TRANSLATIONS = new Map([
  ['adagioholdings', '阿达吉奥控股'],
  ['bhg_fps_intro', '赏金猎人公会步兵引导'],
  ['citizensforprosperity', '繁荣公民'],
  ['collections', '收集任务'],
  ['courier_easy', '简单快递任务'],
  ['courier_intro', '快递引导任务'],
  ['deadsaints', '死圣徒'],
  ['defense', '防守任务'],
  ['deliverypilot_hard', '困难配送任务'],
  ['deliverypilot_medium', '中等配送任务'],
  ['deliverypilot_veryhard', '极难配送任务'],
  ['easy', '简单难度'],
  ['initialinvite', '初次邀请任务'],
  ['intersecdefensesolutions', 'InterSec 防务解决方案'],
  ['intro', '引导任务'],
  ['introduction', '引导任务'],
  ['introdone', '已完成引导任务'],
  ['lingfamilyhauling', '凌家货运'],
  ['medium', '中等难度'],
  ['rayari', '瑞亚里'],
  ['refueling', '加油服务'],
  ['shubininterstellar', '舒宾星际'],
  ['siegeinprogress', '围攻进行中'],
  ['super', '最高难度'],
  ['transport', '运输任务'],
  ['very easy', '极易难度'],
  ['very hard', '极难难度'],
  ['veryeasy', '极易难度'],
  ['veryhard', '极难难度'],
  ['hard', '困难难度'],
]);
const MISSION_GIVER_FILTERS = [
  { key: 'giver:wikelo', match: 'wikelo', label: '维洛克' },
  { key: 'giver:battaglia', match: 'battaglia', label: '巴塔利亚' },
];
const MISSION_GIVER_CHILD_CATEGORIES = {
  wikelo: [
    { name: 'wikelo - other items', label: '物品' },
    { name: 'wikelo - vehicles', label: '载具' },
  ],
  battaglia: [
    { name: 'battaglia', label: '巴塔利亚任务' },
  ],
};
let glossaryPromise;
let missionTranslationsPromise;
let missionTranslationBundlePromise;
let missionSnapshotCache = null;
let missionSnapshotTask = null;
let missionSnapshotPendingRequest = null;
const missionSnapshotNetworkListeners = new Set();
let localMissionDbPromise = null;
let runSequence = 0;
let activeLifecycle;
const missionFilterCache = new WeakMap();

const MISSION_STYLES = `
  .mission-modal { width: min(96vw, 1280px) !important; max-width: 1280px !important; max-height: 91vh !important; padding: 18px !important; }
  .mission-tool { color: #d7e7ed; font-family: inherit; }
  .mission-intro { margin: 0 0 14px; color: #a9c5d0; font-size: 14px; line-height: 1.65; }
  .mission-search { display: flex; flex-wrap: nowrap; align-items: center; gap: 10px; margin: 10px 0 8px; padding: 14px; border: 1px solid #254454; border-radius: 12px; background: #102532; }
  .mission-search-entry { position: relative; flex: 1 1 280px; min-width: 190px; }
  .mission-search-entry input[type="search"] { box-sizing: border-box; width: 100%; min-height: 42px; padding: 8px 12px; border: 1px solid #315267; border-radius: 8px; outline: 0; color: #e4f3f6; background: #0b1c29; font: inherit; font-size: 16px; }
  .mission-search-entry input[type="search"]::placeholder { color: #91aeb9; }
  .mission-search-entry input[type="search"]:focus { border-color: #55c7e3; box-shadow: 0 0 0 3px rgba(85, 199, 227, .12); }
  .mission-search-toggle-list { display: flex; flex: 0 0 auto; align-items: center; flex-wrap: nowrap; gap: 6px; }
  .mission-search-mode { position: relative; display: inline-flex; align-items: center; gap: 7px; padding: 4px 8px; border: 1px solid rgba(113, 194, 221, .2); border-radius: 999px; color: #7999a6; background: rgba(5, 19, 31, .72); font-size: 12px; font-weight: 700; cursor: pointer; user-select: none; }
  .mission-search-mode.illegal { border-color: rgba(248, 121, 111, .28); }
  .mission-search-mode.illegal .mission-search-mode-label { color: #e8b0ac; }
  .mission-search-mode-label { color: #c7e7ee; white-space: nowrap; }
  .mission-search-mode input { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; clip-path: inset(50%); }
  .mission-search-switch { position: relative; width: 34px; height: 19px; border: 1px solid rgba(100, 182, 204, .38); border-radius: 99px; background: #152b3b; transition: background .2s ease, border-color .2s ease; }
  .mission-search-switch::before { position: absolute; top: 2px; left: 2px; width: 13px; height: 13px; border-radius: 50%; content: ''; background: #91aeb9; box-shadow: 0 1px 4px rgba(0,0,0,.35); transition: transform .2s cubic-bezier(.2,.75,.25,1), background .2s ease; }
  .mission-search-mode input:checked + .mission-search-switch { border-color: #49cde7; background: rgba(26, 135, 160, .65); }
  .mission-search-mode input:checked + .mission-search-switch::before { background: #e6fbff; transform: translateX(15px); }
  .mission-search-mode:focus-within { outline: 2px solid rgba(77, 211, 237, .72); outline-offset: 2px; }
  .mission-filter-panel { margin: 0 0 8px; padding: 9px 11px; border: 1px solid rgba(105, 183, 208, .2); border-radius: 11px; background: linear-gradient(145deg, rgba(13, 32, 47, .78), rgba(4, 15, 24, .45)); }
  .mission-category-select, .mission-type-select { box-sizing: border-box; flex: 0 1 190px; width: 190px; min-width: 150px; min-height: 42px; padding: 7px 10px; border: 1px solid #315267; border-radius: 8px; color: #e4f3f6; background: #0b1c29; font: inherit; font-size: 15px; }
  .mission-category-select:focus, .mission-type-select:focus { border-color: #55c7e3; outline: 2px solid rgba(85, 199, 227, .16); }
  .mission-filter-note { margin: 6px 0 0; color: #91aeb8; font-size: 13px; line-height: 1.55; }
  .mission-reward-filters { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 8px; margin-top: 8px; }
  .mission-range-filter { display: grid; gap: 5px; min-width: 0; padding: 8px 10px; border: 1px solid rgba(105, 183, 208, .15); border-radius: 9px; background: rgba(4, 15, 24, .3); }
  .mission-range-heading { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 10px; color: #cfe2e8; font-size: 14px; font-weight: 700; }
  .mission-range-heading .mission-range-cap { display: inline-flex; align-items: center; gap: 5px; color: #9bbbc5; font-size: 12px; }
  .mission-range-heading .mission-range-cap input { box-sizing: border-box; width: 102px; min-height: 30px; padding: 4px 7px; border: 1px solid rgba(84, 199, 224, .25); border-radius: 6px; outline: 0; color: #dffaff; background: rgba(3, 15, 25, .8); font: inherit; font-size: 12px; text-align: right; }
  .mission-range-value { display: inline-flex; align-items: center; gap: 6px; color: #83e4f2; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .mission-range-number { box-sizing: border-box; width: 112px; min-height: 34px; padding: 5px 8px; border: 1px solid rgba(84, 199, 224, .36); border-radius: 7px; outline: 0; color: #dffaff; background: rgba(3, 15, 25, .8); font: inherit; font-size: 14px; font-weight: 750; text-align: right; font-variant-numeric: tabular-nums; }
  .mission-range-number:focus { border-color: #55c7e3; box-shadow: 0 0 0 2px rgba(85, 199, 227, .13); }
  .mission-range-filter input[type="range"] { width: 100%; margin: 2px 0 0; accent-color: #52cce5; cursor: pointer; }
  .mission-range-ticks { display: flex; justify-content: space-between; gap: 4px; color: #7899a6; font-size: 11px; font-variant-numeric: tabular-nums; }
  .mission-range-ticks > span { display: grid; justify-items: center; gap: 3px; }
  .mission-range-ticks > span::before { width: 1px; height: 5px; content: ''; background: rgba(126, 180, 196, .52); }
  .mission-action, .mission-page-button, .mission-original-button { border: 1px solid rgba(96, 190, 218, .35); border-radius: 8px; color: #bdeaf4; background: rgba(30, 91, 116, .34); font: inherit; font-weight: 650; cursor: pointer; }
  .mission-action { min-height: 44px; padding: 0 16px; font-size: 14px; }
  .mission-action:hover, .mission-page-button:hover:not(:disabled), .mission-original-button:hover:not(:disabled) { border-color: #55c7e3; background: rgba(42, 132, 160, .38); }
  .mission-action.secondary { color: #afc3cc; background: rgba(255,255,255,.035); }
  .mission-hint { margin: 0 0 8px; color: #819eaa; font-size: 12px; line-height: 1.6; }
  .mission-status { min-height: 27px; margin: 0 0 8px; color: #9ec8d5; font-size: 13px; line-height: 1.6; }
  .mission-status.error { color: #ff8e91; }
  .mission-status.warn { color: #ffd08d; }
  .mission-results { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; gap: 10px; min-width: 0; }
  .mission-results > .mission-loader, .mission-results > .mission-empty { grid-column: 1 / -1; }
  .mission-empty { padding: 34px 16px; border: 1px dashed rgba(115, 184, 205, .24); border-radius: 12px; color: #9bb5bf; text-align: center; }
  .mission-loader { position: relative; min-height: 270px; overflow: hidden; padding: 0; border: 1px solid rgba(116, 201, 221, .24); border-radius: 14px; isolation: isolate; background: radial-gradient(ellipse at 70% 50%, rgba(29, 75, 103, .36), transparent 40%), linear-gradient(105deg, #050d17 0%, #081624 46%, #100e1d 100%); box-shadow: inset 0 1px rgba(230, 250, 255, .045), 0 15px 36px rgba(0, 0, 0, .2); }
  .mission-loader::before, .mission-loader::after { position: absolute; z-index: 2; inset: 0; pointer-events: none; content: ''; }
  .mission-loader::before { background: linear-gradient(90deg, rgba(3, 9, 17, .25), transparent 49%, rgba(4, 8, 18, .12)), linear-gradient(0deg, rgba(3, 8, 15, .82), transparent 50%), radial-gradient(ellipse at 50% 46%, transparent 35%, rgba(1, 5, 11, .35) 100%); }
  .mission-loader::after { opacity: .3; background: linear-gradient(105deg, transparent 35%, rgba(147, 227, 243, .1) 49%, transparent 60%); transform: translateX(-100%); animation: mission-loader-scan 8s ease-in-out infinite; }
  .mission-loader-scene { position: absolute; inset: 0; overflow: hidden; }
  .mission-loader-scene-art { position: absolute; inset: 0; overflow: visible; }
  .mission-loader-nebula { position: absolute; width: 58%; height: 120%; top: -20%; left: 32%; border-radius: 50%; background: radial-gradient(ellipse at 50% 50%, rgba(52, 136, 171, .2), rgba(54, 93, 139, .12) 34%, rgba(89, 48, 106, .08) 57%, transparent 74%); filter: blur(25px); animation: mission-nebula-breathe 10s ease-in-out infinite alternate; }
  .mission-loader-starfield { position: absolute; inset: -20%; opacity: .75; background-image: radial-gradient(1px 1px at 8% 22%, #effcff 98%, transparent), radial-gradient(1.5px 1.5px at 24% 75%, #93e7ff 98%, transparent), radial-gradient(1px 1px at 36% 17%, #d7e9ff 98%, transparent), radial-gradient(2px 2px at 49% 62%, #fff0ce 98%, transparent), radial-gradient(1px 1px at 67% 28%, #dffaff 98%, transparent), radial-gradient(1.5px 1.5px at 81% 81%, #9acfff 98%, transparent), radial-gradient(1px 1px at 92% 46%, #effcff 98%, transparent), radial-gradient(1px 1px at 15% 89%, #b5d9ff 98%, transparent); background-size: 310px 190px; animation: mission-star-drift 38s linear infinite; }
  .mission-loader-planet { position: absolute; top: 1%; left: 44%; width: clamp(190px, 24vw, 320px); aspect-ratio: 1; overflow: hidden; border: 1px solid rgba(165, 226, 242, .18); border-radius: 50%; background: radial-gradient(circle at 31% 30%, rgba(128, 194, 210, .45), rgba(42, 96, 123, .75) 24%, rgba(17, 44, 69, .96) 61%, #07101d 80%); box-shadow: inset -36px -18px 64px rgba(0, 0, 0, .8), inset 13px 8px 28px rgba(181, 240, 255, .15), 0 0 60px rgba(66, 167, 205, .14); animation: mission-planet-breathe 12s ease-in-out infinite alternate; }
  .mission-loader-planet::before { position: absolute; inset: 7% -20%; content: ''; opacity: .24; background: repeating-linear-gradient(168deg, transparent 0 17px, rgba(173, 225, 237, .22) 19px, transparent 22px 39px); transform: rotate(-19deg); }
  .mission-loader-moon { position: absolute; top: 18%; left: 59%; width: 11px; height: 11px; border-radius: 50%; background: radial-gradient(circle at 32% 28%, #eaf9ff, #83abc2 48%, #304c66 76%); box-shadow: 0 0 20px rgba(187, 227, 255, .38); }
  .mission-loader-orbit { position: absolute; top: -22%; left: 34%; width: 42%; height: 94%; border: 1px solid rgba(144, 218, 238, .17); border-left-color: transparent; border-bottom-color: rgba(144, 218, 238, .07); border-radius: 50%; transform: rotate(-15deg); animation: mission-orbit-turn 42s linear infinite; }
  .mission-loader-orbit::before { position: absolute; top: 13%; left: 15%; width: 5px; height: 5px; border-radius: 50%; content: ''; background: #d8faff; box-shadow: 0 0 13px 3px rgba(111, 225, 255, .65); }
  .mission-loader-route { position: absolute; top: 52%; left: 22%; width: 64%; height: 1px; opacity: .72; background: linear-gradient(90deg, rgba(107, 208, 232, .06), rgba(111, 223, 246, .48), rgba(236, 163, 131, .3), transparent); }
  .mission-loader-route::before, .mission-loader-route::after { position: absolute; top: -3px; width: 7px; height: 7px; border: 1px solid #84e7fb; border-radius: 50%; content: ''; box-shadow: 0 0 12px rgba(94, 226, 250, .6); }
  .mission-loader-route::before { left: 14%; }.mission-loader-route::after { right: 2%; width: 4px; height: 4px; top: -2px; border-color: #ffbf97; box-shadow: 0 0 12px rgba(255, 134, 118, .55); }
  .mission-loader-javelin { position: absolute; z-index: 1; left: 1.5%; top: 14%; width: min(43%, 515px); height: 56%; color: #9addeb; filter: drop-shadow(0 7px 13px rgba(44, 156, 188, .24)); animation: mission-javelin-drift 7s ease-in-out infinite alternate; }
  .mission-loader-javelin svg { display: block; width: 100%; height: 100%; overflow: visible; }
  .mission-loader-kingship { position: absolute; z-index: 1; top: -4%; right: -6%; width: min(42%, 520px); height: 96%; color: #bf9dbd; filter: drop-shadow(0 5px 16px rgba(156, 61, 98, .24)); transform-origin: 74% 52%; }
  .mission-loader-kingship svg { display: block; width: 100%; height: 100%; overflow: visible; }
  .mission-loader-kingship-hull { display: block; width: 100%; height: 100%; transform-origin: 68% 52%; }
  .mission-loader-torpedo { position: absolute; z-index: 4; top: calc(52% - 16px); left: 23%; width: 64px; height: 32px; opacity: 1; transform: translateX(-50%); filter: drop-shadow(0 0 13px rgba(255, 190, 112, .95)) brightness(1.3); animation: mission-torpedo-glow 1.15s ease-in-out infinite alternate; }
  .mission-loader-torpedo svg { display: block; width: 100%; height: 100%; overflow: visible; }
  .mission-loader-torpedo-trail { position: absolute; z-index: 3; top: 52%; left: 38%; width: 5%; height: 4px; opacity: 1; border-radius: 99px; background: linear-gradient(90deg, transparent, #ff864e 35%, #ffe3a7 100%); box-shadow: 0 0 13px 3px rgba(255, 145, 71, .9); transform: translateY(-50%); }
  .mission-loader-engine { position: absolute; top: 52%; left: 18%; z-index: 3; width: 7%; height: 3px; border-radius: 50%; background: linear-gradient(90deg, transparent, #ffcb8d); filter: blur(2px); opacity: .75; }
  .mission-loader-impact-flash { position: absolute; z-index: 5; top: 52%; right: 17%; width: 20px; height: 20px; opacity: 0; border: 2px solid rgba(255, 239, 205, .95); border-radius: 50%; background: radial-gradient(circle, #fff 0 4%, #ffd6a2 10%, rgba(255, 117, 106, .7) 28%, transparent 71%); box-shadow: 0 0 35px 20px rgba(255, 116, 101, .43), 0 0 95px 35px rgba(255, 188, 128, .2); transform: translate(50%,-50%) scale(.1); }
  .mission-loader-debris { position: absolute; z-index: 4; top: 52%; right: 17%; width: 5px; height: 5px; opacity: 0; border-radius: 1px; background: #ffc28f; box-shadow: 0 0 9px rgba(255, 151, 115, .9); }
  .mission-loader-debris.d1 { --dx: -76px; --dy: -53px; }.mission-loader-debris.d2 { --dx: 42px; --dy: -63px; width: 3px; height: 3px; }.mission-loader-debris.d3 { --dx: -42px; --dy: 58px; width: 4px; height: 3px; }.mission-loader-debris.d4 { --dx: 74px; --dy: 39px; }.mission-loader-debris.d5 { --dx: -102px; --dy: 7px; width: 3px; height: 3px; }.mission-loader-debris.d6 { --dx: 17px; --dy: -91px; width: 3px; height: 3px; }
  .mission-impact-active .mission-loader-impact-flash { animation: mission-impact-flare 1.12s cubic-bezier(.1,.66,.24,1) both; }
  .mission-impact-active .mission-loader-kingship-hull { animation: mission-kingship-break 1.08s ease-in both; }
  .mission-impact-active .mission-loader-debris { animation: mission-debris-burst .96s cubic-bezier(.15,.6,.25,1) both; }
  .mission-impact-active .mission-loader-torpedo, .mission-impact-active .mission-loader-engine { opacity: 0; transition: opacity .08s; }
  .mission-loader-glint { position: absolute; z-index: 2; color: #e9fbff; font-size: 16px; text-shadow: 0 0 14px #70dfff; animation: mission-glint 3s ease-in-out infinite; }
  .mission-loader-glint.one { top: 16%; left: 52%; }.mission-loader-glint.two { top: 69%; left: 45%; color: #ffdca3; font-size: 11px; animation-delay: 1.3s; }
  .mission-loader-readout { position: absolute; top: 13px; left: 15px; z-index: 3; color: rgba(174, 218, 231, .66); font: 600 8px/1.4 ui-monospace, Consolas, monospace; letter-spacing: .16em; text-shadow: 0 0 12px rgba(108, 202, 227, .2); }
  .mission-loader-readout span { display: block; margin-top: 3px; color: rgba(116, 211, 234, .78); font-size: 8px; }
  .mission-loader-copy { position: absolute; z-index: 6; left: 23px; bottom: 17px; width: min(48%, 520px); min-width: 260px; }
  .mission-loader-eyebrow { display: flex; align-items: center; gap: 8px; margin-bottom: 7px; color: #88dff0; font-size: 10px; font-weight: 750; letter-spacing: .18em; text-transform: uppercase; }
  .mission-loader-eyebrow::before { width: 6px; height: 6px; border-radius: 50%; content: ''; background: #78edc1; box-shadow: 0 0 11px rgba(120, 237, 193, .8); }
  .mission-loader-message { margin: 0 0 4px; color: #f0f8fc; font-size: 20px; font-weight: 700; letter-spacing: .015em; line-height: 1.35; text-shadow: 0 2px 18px rgba(0, 0, 0, .8); }
  .mission-loader-detail { color: #a7bfcc; font-size: 13px; line-height: 1.55; text-shadow: 0 1px 12px #06111c; }
  .mission-loader-percent { display: block; margin-top: 7px; color: rgba(167, 205, 218, .9); font: 600 12px/1 ui-monospace, Consolas, monospace; letter-spacing: .08em; }
  .mission-loader.compact { display: grid; grid-template-columns: minmax(0,1fr); align-items: end; min-height: clamp(120px,15vw,170px); padding: 10px 16px; border-radius: 9px; }
  .mission-loader.compact .mission-loader-scene { position: absolute; inset: 0; width: auto; height: auto; }
  .mission-loader.compact .mission-loader-scene-art { inset: auto; top: 0; left: 0; width: 1000px; height: 270px; transform-origin: top left; }
  .mission-loader.compact .mission-loader-planet { top: 1%; left: 44%; width: 26%; }
  .mission-loader.compact .mission-loader-javelin { left: 1.5%; top: 14%; width: 43%; height: 56%; }
  .mission-loader.compact .mission-loader-kingship { top: 0; right: 1%; width: 40%; height: 96%; }
  .mission-loader-ship { position: absolute; top: 8px; left: 2px; width: 43px; height: 32px; color: #74dff1; }
  .mission-loader-ship svg { display: block; width: 100%; height: 100%; }
  .mission-loader.compact .mission-loader-ship { display: none; }
  .mission-loader.compact .mission-loader-copy { position: relative; left: auto; bottom: auto; justify-self: center; width: min(100%,900px); min-width: 0; padding: 8px 12px; border-radius: 8px; background: linear-gradient(0deg, rgba(4,12,22,.88), rgba(4,12,22,.68) 72%, rgba(4,12,22,.38)); text-align: center; }
  .mission-loader.compact .mission-loader-eyebrow { display: none; }
  .mission-loader.compact .mission-loader-message { margin: 0; font-size: 14px; }
  .mission-loader.compact .mission-loader-detail { font-size: 11px; }
  .mission-loader.compact .mission-loader-percent { margin-top: 5px; font-size: 11px; }
  .mission-loader.compact.inline { display: inline-grid; grid-template-columns: 52px; width: 52px; min-height: 32px; gap: 0; padding: 0; border: 0; border-radius: 0; vertical-align: middle; background: transparent; box-shadow: none; }
  .mission-loader.compact.inline .mission-loader-scene { width: 52px; height: 32px; }
  .mission-loader.compact.inline .mission-loader-copy { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
  .mission-loader.compact.inline::before, .mission-loader.compact.inline::after { display: none; }
  .tool-loading.has-mission-loader { padding: 8px 0; }
  @media (max-width: 480px) {
    .mission-loader.compact { min-height: 120px; padding: 8px; }
    .mission-loader.compact .mission-loader-copy { width: 100%; padding: 6px 8px; }
    .mission-loader.compact .mission-loader-message { font-size: 12px; }
    .mission-loader.compact .mission-loader-detail { font-size: 10px; }
  }
  @keyframes mission-javelin-drift { from { transform: translate3d(0,0,0); } to { transform: translate3d(-3px,-2px,0); } }
  @keyframes mission-loader-float { 0%,100% { transform: translateY(0) rotate(-5deg); } 50% { transform: translateY(-4px) rotate(1deg); } }
  @keyframes mission-torpedo-glow { from { filter: drop-shadow(0 0 9px rgba(255, 176, 96, .75)) brightness(1.1); } to { filter: drop-shadow(0 0 18px rgba(255, 207, 131, 1)) brightness(1.65); } }
  @keyframes mission-loader-scan { 0%,30% { transform: translateX(-100%); } 72%,100% { transform: translateX(100%); } }
  @keyframes mission-star-drift { to { transform: translate3d(4%,2%,0); } }
  @keyframes mission-planet-breathe { from { transform: translate3d(0,0,0) scale(1); } to { transform: translate3d(-7px,5px,0) scale(1.035); } }
  @keyframes mission-nebula-breathe { from { opacity: .55; transform: scale(.94) rotate(-7deg); } to { opacity: 1; transform: scale(1.06) rotate(4deg); } }
  @keyframes mission-orbit-turn { to { transform: rotate(343deg); } }
  @keyframes mission-engine-pulse { to { opacity: .35; transform: rotate(-12deg) scaleX(.65); } }
  @keyframes mission-glint { 0%,100% { opacity: .25; transform: scale(.72); } 45% { opacity: .95; transform: scale(1.08); } }
  @keyframes mission-impact-flare { 0% { opacity: 0; transform: translate(50%,-50%) scale(.1); } 12% { opacity: 1; } 52% { opacity: .88; transform: translate(50%,-50%) scale(4.8); } 100% { opacity: 0; transform: translate(50%,-50%) scale(8); } }
  @keyframes mission-kingship-break { 0%,12% { opacity: 1; filter: brightness(1); transform: translate(0,0) rotate(0); } 21% { filter: brightness(3.4) saturate(.2); } 45% { opacity: .96; filter: brightness(1.8) sepia(.2); transform: translate(5px,-1px) rotate(.5deg); } 100% { opacity: .18; filter: brightness(.45) blur(2px); transform: translate(12px,5px) rotate(1.4deg); } }
  @keyframes mission-debris-burst { 0%,14% { opacity: 0; transform: translate(0,0) scale(.5) rotate(0); } 25% { opacity: 1; } 100% { opacity: 0; transform: translate(var(--dx),var(--dy)) scale(.2) rotate(150deg); } }
  @media (prefers-reduced-motion: reduce) { .mission-loader::after, .mission-loader-nebula, .mission-loader-starfield, .mission-loader-planet, .mission-loader-orbit, .mission-loader-javelin, .mission-loader-kingship, .mission-loader-torpedo, .mission-loader-engine, .mission-loader-glint, .mission-card-expand, .mission-card-chevron, .mission-search-switch, .mission-search-switch::before, .mission-impact-active .mission-loader-impact-flash, .mission-impact-active .mission-loader-kingship-hull, .mission-impact-active .mission-loader-debris { animation: none !important; transition: none !important; } }
  .mission-card { position: relative; display: block; width: 100%; min-width: 0; box-sizing: border-box; margin: 0; overflow: hidden; border: 1px solid rgba(105, 183, 208, .24); border-radius: 14px; background: linear-gradient(150deg, rgba(23, 46, 65, .96), rgba(9, 23, 37, .96)); box-shadow: 0 8px 24px rgba(0, 0, 0, .16); transition: border-color .2s ease, box-shadow .2s ease; }
  .mission-card:not(.is-expanded):hover { border-color: rgba(82, 211, 235, .55); box-shadow: 0 12px 30px rgba(0, 0, 0, .23), 0 0 20px rgba(42, 173, 202, .08); }
  .mission-card.is-expanded { grid-column: 1 / -1; z-index: 1; border-color: rgba(83, 203, 226, .42); }
  .mission-card-head { display: block; width: 100%; box-sizing: border-box; padding: 10px 13px 11px; border: 0; color: inherit; background: rgba(3, 17, 29, .28); text-align: left; font: inherit; cursor: pointer; }
  .mission-card-head:focus-visible { outline: 2px solid #55c7e3; outline-offset: -3px; }
  .mission-card-heading { display: grid; grid-template-columns: 42px minmax(0,1fr) 22px; align-items: center; gap: 9px; }
  .mission-card-heading-copy { min-width: 0; }
  .mission-mark { display: grid; width: 42px; height: 42px; place-items: center; border: 1px solid rgba(73, 212, 233, .34); border-radius: 12px; color: #57d7ec; background: rgba(30, 151, 174, .11); font-size: 21px; }
  .mission-kicker { margin-bottom: 4px; color: #9ad8e5; font-size: 14px; font-weight: 700; letter-spacing: .025em; }
  .mission-title { margin: 0; color: #f2f8fa; font-size: 21px; line-height: 1.34; overflow-wrap: anywhere; }
  .mission-title-source { margin-top: 4px; color: #a8bec7; font-size: 14px; line-height: 1.45; overflow-wrap: anywhere; }
  .mission-card-chevron { color: #55d3e9; font-size: 22px; line-height: 1; transition: transform .32s ease; }
  .mission-card.is-expanded .mission-card-chevron { transform: rotate(90deg); }
  .mission-card-expand { display: grid; grid-template-rows: 0fr; visibility: hidden; opacity: 0; transition: grid-template-rows .42s cubic-bezier(.2,.75,.25,1), opacity .22s ease, visibility 0s linear .42s; }
  .mission-card-expand-clip { min-height: 0; overflow: hidden; }
  .mission-card.is-expanded .mission-card-expand { grid-template-rows: 1fr; visibility: visible; opacity: 1; transition: grid-template-rows .42s cubic-bezier(.2,.75,.25,1), opacity .22s ease, visibility 0s; }
  .mission-card-body { padding: 9px 12px 11px; }
  .mission-tags { display: flex; flex-wrap: wrap; gap: 5px; margin: 0 0 7px; }
  .mission-tag { display: inline-flex; align-items: center; min-height: 31px; padding: 4px 12px; border: 1px solid rgba(106, 183, 204, .3); border-radius: 999px; color: #d0e8ef; background: rgba(27, 108, 130, .18); font-size: 14px; font-weight: 700; }
  .mission-tag.category.tone-0 { border-color: rgba(80, 202, 232, .42); color: #93e8f6; background: rgba(25, 133, 161, .18); }
  .mission-tag.category.tone-1 { border-color: rgba(176, 137, 244, .42); color: #d1b8ff; background: rgba(103, 70, 160, .2); }
  .mission-tag.category.tone-2 { border-color: rgba(235, 174, 95, .42); color: #ffd29b; background: rgba(145, 93, 37, .2); }
  .mission-tag.category.tone-3 { border-color: rgba(92, 211, 155, .4); color: #a0e7bf; background: rgba(37, 125, 83, .2); }
  .mission-tag.category.tone-4 { border-color: rgba(239, 126, 150, .4); color: #ffb3c2; background: rgba(149, 54, 83, .2); }
  .mission-tag.blueprint { border-color: rgba(244, 182, 91, .48); color: #ffe0a4; background: rgba(145, 93, 37, .24); }
  .mission-tag.good { border-color: rgba(91, 202, 146, .42); color: #a7edc5; background: rgba(40, 138, 87, .19); }
  .mission-tag.warn { border-color: rgba(246, 113, 102, .48); color: #ffaaa2; background: rgba(162, 54, 43, .2); }
  .mission-tag.conflict { border-color: rgba(246, 185, 91, .52); color: #ffda9f; background: rgba(151, 99, 24, .2); }
  .mission-tag.neutral { border-color: rgba(141, 167, 181, .3); color: #c0d0d7; background: rgba(100, 121, 137, .14); }
  .mission-summary { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 6px; margin: 0; }
  .mission-summary-item, .mission-fact, .mission-rep, .mission-standing { min-width: 0; padding: 6px 8px; border: 1px solid rgba(123, 166, 185, .11); border-radius: 9px; background: rgba(4, 15, 24, .30); }
  .mission-label { display: block; margin-bottom: 4px; color: #a5c0ca; font-size: 13px; }
  .mission-value { display: block; color: #edf7fa; font-size: 16px; font-weight: 750; line-height: 1.42; overflow-wrap: anywhere; }
  .mission-details { margin-top: 7px; border: 1px solid rgba(105, 183, 208, .22); border-radius: 10px; background: rgba(3, 14, 24, .25); }
  .mission-details-inner { padding: 10px; }
  .mission-section { margin: 0 0 10px; }
  .mission-section:last-child { margin-bottom: 0; }
  .mission-section-heading { display: flex; align-items: center; justify-content: space-between; gap: 9px; margin: 0 0 6px; color: #eff8fb; font-size: 17px; }
  .mission-section-heading::before { content: ''; width: 3px; height: 16px; margin-right: -4px; border-radius: 4px; background: #4dd1e8; }
  .mission-section-heading span { margin-right: auto; }
  .mission-description { min-height: 36px; padding: 9px 11px; border: 1px solid rgba(109, 171, 193, .14); border-radius: 9px; color: #d5e3e8; background: rgba(3, 13, 21, .35); font-size: 16px; line-height: 1.72; white-space: pre-wrap; overflow-wrap: anywhere; }
  .mission-original-button { flex: 0 0 auto; padding: 6px 10px; font-size: 12px; }
  .mission-original-button:disabled { opacity: .5; cursor: default; }
  .mission-location-list { display: inline-flex; flex-wrap: wrap; justify-content: flex-end; gap: 0; }
  .mission-location-term { display: inline; }
  .mission-facts, .mission-reps { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 5px; }
  .mission-hauling-order-list { display: grid; gap: 6px; }
  .mission-hauling-order { min-width: 0; padding: 8px; border: 1px solid rgba(123, 166, 185, .14); border-radius: 9px; background: rgba(4, 15, 24, .24); }
  .mission-hauling-order-heading { margin: 0 0 5px; color: #9fe1ed; font-size: 15px; }
  .mission-hauling-matches { margin-top: 6px; color: #9fc7d1; font-size: 14px; }
  .mission-hauling-matches > summary { cursor: pointer; }
  .mission-hauling-match-list { display: flex; flex-wrap: wrap; gap: 5px; max-height: 190px; margin-top: 6px; overflow: auto; }
  .mission-hauling-match { padding: 3px 8px; border: 1px solid rgba(105, 183, 208, .17); border-radius: 999px; color: #c8dfe5; background: rgba(15, 40, 55, .5); }
  .mission-fact { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
  .mission-fact .mission-label { flex: 0 0 auto; margin: 0; font-size: 14px; }
  .mission-fact .mission-value { text-align: right; font-size: 15px; }
  .mission-rep { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; color: #abc1ca; font-size: 15px; }
  .mission-rep strong { color: #edf7fa; white-space: nowrap; }
  .mission-standings { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 6px; }
  .mission-standing-name { display: block; margin-bottom: 4px; color: #b5cbd3; font-size: 14px; line-height: 1.42; overflow-wrap: anywhere; }
  .mission-standing-value { display: block; color: #edf7fa; font-size: 15px; font-weight: 750; }
  .mission-data-note { margin: 8px 0 0; color: #ffd08d; font-size: 14px; line-height: 1.6; }
  .mission-card-foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 12px; padding: 8px 12px; border-top: 1px solid rgba(105, 183, 208, .15); color: #91aab4; font-size: 13px; }
  .mission-card-foot a, .mission-credit a { color: #69d8e9; text-decoration: none; }
  .mission-card-foot a:hover, .mission-credit a:hover { text-decoration: underline; }
  .mission-pages { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 7px; margin: 15px 0 4px; }
  .mission-page-button { min-height: 36px; padding: 6px 11px; font-size: 13px; }
  .mission-page-button:disabled { opacity: .38; cursor: default; }
  .mission-page-indicator { padding: 0 5px; color: #c5dbe2; font-size: 13px; }
  .mission-credit { margin: 14px 0 0; color: #819ba6; font-size: 11px; line-height: 1.6; }
  @media (max-width: 980px) {
    .mission-search { flex-wrap: wrap; }
    .mission-search-entry { flex: 1 1 100%; }
  }
  @media (max-width: 760px) {
    .mission-modal { width: 96vw !important; max-height: 94vh !important; padding: 14px !important; }
    .mission-search { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 7px; padding: 10px; }
    .mission-search-entry, .mission-search-toggle-list, .mission-category-select, .mission-type-select { grid-column: 1 / -1; }
    .mission-search-entry { min-width: 0; }
    .mission-category-select, .mission-type-select { flex: none; width: 100%; min-width: 0; }
    .mission-search .mission-action { width: 100%; }
    .mission-search button[type="submit"] { grid-column: 1; }
    .mission-search [data-action="clear"] { grid-column: 2; }
    .mission-results { grid-template-columns: minmax(0,1fr); gap: 9px; }
    .mission-reward-filters { grid-template-columns: minmax(0,1fr); }
    .mission-loader { min-height: 236px; }
    .mission-loader-planet { top: -29%; left: 44%; width: 250px; }
    .mission-loader-javelin { left: -4%; top: 11%; width: 51%; height: 48%; }
    .mission-loader-kingship { top: 0; right: -10%; width: 49%; height: 82%; }
    .mission-loader-copy { left: 20px; bottom: 18px; width: 63%; min-width: 220px; }
    .mission-loader-readout { top: 15px; right: 16px; left: auto; text-align: right; }
    .mission-summary { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .mission-standings { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .mission-card-head { padding: 9px 11px; }
    .mission-card-heading { grid-template-columns: 36px minmax(0,1fr) 20px; gap: 8px; }
    .mission-mark { width: 36px; height: 36px; }
    .mission-card-body { padding: 8px 10px 10px; }
    .mission-details-inner { padding: 8px; }
  }
  @media (max-width: 760px), (pointer: coarse) {
    #modal-overlay.mission-overlay { box-sizing: border-box; height: 100vh; height: 100dvh; min-height: 100dvh; align-items: flex-start; overflow-y: auto; padding: max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom)); }
    #modal-overlay.mission-overlay .mission-modal { box-sizing: border-box; width: 100% !important; max-width: none !important; max-height: calc(100vh - 32px); max-height: calc(100dvh - 32px - env(safe-area-inset-top) - env(safe-area-inset-bottom)); margin: 0 auto; padding: 12px !important; border-radius: 12px; overscroll-behavior: contain; }
    #modal-overlay.mission-overlay .modal-header { position: sticky; z-index: 5; top: 0; margin: -2px 0 12px; padding: 5px 0 9px; background: linear-gradient(145deg, #0f1528, #0a0f1f); }
    #modal-overlay.mission-overlay .modal-header h2 { font-size: 18px; }
    #modal-overlay.mission-overlay #modal-close-btn { display: grid; flex: 0 0 44px; width: 44px; height: 44px; place-items: center; border: 1px solid rgba(105, 190, 218, .36); border-radius: 8px; color: #d8f6ff; }
    #modal-overlay.mission-overlay .mission-pages:not(:empty) { position: sticky; z-index: 6; bottom: -12px; margin: auto -12px -12px; padding: 9px 8px calc(9px + env(safe-area-inset-bottom)); border-top: 1px solid rgba(87, 176, 203, .22); background: linear-gradient(180deg, rgba(9, 20, 35, .92), #0b1424 28%); backdrop-filter: blur(12px); }
    .mission-page-button { min-height: 40px; padding: 6px 10px; }
    .mission-page-indicator { flex: 1 0 100%; order: -1; text-align: center; font-size: 13px; }
  }
  @media (max-width: 480px) {
    .mission-search { padding: 8px; }
    .mission-search-toggle-list { gap: 4px; }
    .mission-search .mission-action { min-height: 38px; padding: 0 9px; font-size: 12px; }
    .mission-search-entry input[type="search"] { font-size: 14px; }
    .mission-search-mode { gap: 5px; padding: 4px 5px; font-size: 11px; }
    .mission-search-switch { flex: 0 0 30px; width: 30px; height: 18px; }
    .mission-search-switch::before { width: 12px; height: 12px; }
    .mission-search-mode input:checked + .mission-search-switch::before { transform: translateX(11px); }
    .mission-facts, .mission-reps { grid-template-columns: minmax(0,1fr); }
    .mission-loader { min-height: 218px; }
    .mission-loader-planet { top: -42%; left: 46%; width: 190px; }
    .mission-loader-orbit { top: 5%; right: -15%; width: 78%; height: 70%; }
    .mission-loader-route { top: 47%; left: 28%; width: 68%; }
    .mission-loader-javelin { left: -8%; top: 13%; width: 59%; height: 43%; }
    .mission-loader-kingship { top: 2%; right: -14%; width: 56%; height: 76%; }
    .mission-loader-torpedo { top: calc(47% - 12px); width: 48px; height: 24px; }
    .mission-loader-torpedo-trail { top: 47%; }
    .mission-loader-impact-flash, .mission-loader-debris { top: 47%; right: 14%; }
    .mission-loader-copy { left: 15px; bottom: 15px; width: calc(100% - 30px); min-width: 0; }
    .mission-loader-message { font-size: 17px; }
    .mission-loader-detail { max-width: 82%; font-size: 12px; }
    .mission-loader-readout { top: 12px; right: 12px; left: auto; font-size: 8px; text-align: right; }
    .mission-fact { align-items: flex-start; flex-direction: column; gap: 4px; }
    .mission-fact .mission-value { text-align: left; }
    .mission-section-heading { align-items: flex-start; flex-wrap: wrap; }
    .mission-title { font-size: 21px; }
  }
`;

function ensureStyles() {
  if (document.getElementById(RUN_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = RUN_STYLE_ID;
  style.textContent = MISSION_STYLES;
  document.head.append(style);
}

function node(tag, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined && text !== null) element.textContent = String(text);
  return element;
}

function asText(value, fallback = '') {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map((item) => asText(item)).filter(Boolean).join('、');
  return asText(value.display_name || value.name || value.title || value.label || value.value, fallback);
}

function missionSourceText(value) {
  const text = asText(value, '').trim();
  return text && !MISSION_PLACEHOLDER_PATTERN.test(text) ? text : NO_DATA;
}

function booleanText(value) {
  if (value === true) return '是';
  if (value === false) return '否';
  return NO_DATA;
}

function formatNumber(value) {
  return Number.isFinite(value) ? new Intl.NumberFormat('zh-CN').format(value) : '';
}

function rewardText(mission) {
  const low = Number(mission.reward_min);
  const high = Number(mission.reward_max);
  const rawCurrency = asText(mission.reward_currency, NO_DATA);
  const currency = /^auec$/i.test(rawCurrency) ? 'aUEC' : /^uec$/i.test(rawCurrency) ? 'UEC' : rawCurrency;
  const hasLow = Number.isFinite(low) && low > 0;
  const hasHigh = Number.isFinite(high) && high > 0;
  const amount = hasLow && hasHigh && low !== high
    ? `${formatNumber(low)}–${formatNumber(high)}`
    : hasLow ? formatNumber(low) : hasHigh ? formatNumber(high) : '';
  const value = node('strong', 'mission-value mission-no-translate');
  value.setAttribute('translate', 'no');
  value.lang = 'en';
  if (!amount) {
    value.textContent = NO_DATA;
    value.removeAttribute('translate');
    value.removeAttribute('lang');
    value.classList.remove('mission-no-translate');
    return value;
  }
  value.append(document.createTextNode(`${amount} `));
  const currencyLabel = node('span', 'mission-currency', currency);
  currencyLabel.setAttribute('translate', 'no');
  currencyLabel.lang = 'en';
  value.append(currencyLabel);
  return value;
}

function getDescription(mission) {
  if (typeof mission.description_html === 'string' && mission.description_html.trim()) {
    const parsed = new DOMParser().parseFromString(mission.description_html, 'text/html');
    parsed.querySelectorAll('script, style, iframe, object').forEach((element) => element.remove());
    const blockTags = new Set(['ADDRESS', 'ARTICLE', 'BLOCKQUOTE', 'DIV', 'H1', 'H2', 'H3', 'H4', 'LI', 'OL', 'P', 'SECTION', 'UL']);
    const pieces = [];
    const walk = (element) => {
      for (const child of element.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          pieces.push(child.nodeValue || '');
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          if (child.tagName === 'BR' || child.tagName === 'HR') {
            pieces.push('\n');
          } else {
            walk(child);
            if (blockTags.has(child.tagName)) pieces.push('\n\n');
          }
        }
      }
    };
    walk(parsed.body);
    return missionSourceText(pieces.join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim());
  }
  return missionSourceText(mission.description);
}

function getNames(values) {
  if (!Array.isArray(values)) return [];
  return values.map((value) => asText(value)).filter(Boolean);
}

function collectTermPairs(rows, version = '') {
  const englishTargets = new Map();
  const chineseTargets = new Map();
  const blueprintTargets = new Map();
  const englishCandidates = new Map();
  const protectedChineseTerms = new Set();
  const add = (map, source, target) => {
    const text = String(source || '').trim();
    const translation = String(target || '').trim();
    if (!text || !translation || text === translation) return;
    const key = text.toLocaleLowerCase('en-US');
    if (!map.has(key)) map.set(key, { source: text, targets: new Set() });
    map.get(key).targets.add(translation);
  };
  const addCandidate = (source, target) => {
    const text = String(source || '').trim();
    const translation = String(target || '').trim();
    if (!text || !translation || text === translation) return;
    const key = text.toLocaleLowerCase('en-US');
    if (!englishCandidates.has(key)) englishCandidates.set(key, new Set());
    englishCandidates.get(key).add(translation);
  };

  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const [english, chinese, aliases, scope] = row;
    // 制造部位的通用英文词只在蓝图语境中使用。
    if (scope === 'blueprint') {
      add(blueprintTargets, english, chinese);
      for (const alias of Array.isArray(aliases) ? aliases : []) add(blueprintTargets, alias, chinese);
      continue;
    }
    add(englishTargets, english, chinese);
    addCandidate(english, chinese);
    add(chineseTargets, chinese, english);
    if (typeof chinese === 'string' && /[\u3400-\u9fff]/.test(chinese)) protectedChineseTerms.add(chinese.trim());
    if (Array.isArray(aliases)) {
      for (const alias of aliases) {
        add(englishTargets, alias, chinese);
        addCandidate(alias, chinese);
        add(chineseTargets, alias, english);
      }
    }
  }

  const unique = (map) => [...map.values()]
    .filter((entry) => entry.targets.size === 1)
    .map((entry) => [entry.source, [...entry.targets][0]]);
  return {
    english: makeTrie(unique(englishTargets)),
    englishCandidates,
    blueprint: new Map(unique(blueprintTargets).map(([name, label]) => [name.toLocaleLowerCase('en-US'), label])),
    chinese: makeTrie(unique(chineseTargets)),
    protectedChinese: makeTrie([...protectedChineseTerms].map((term) => [term, term])),
    version,
  };
}

function makeTrie(entries) {
  const root = Object.create(null);
  for (const [source, target] of entries) {
    const normalized = source.toLocaleLowerCase('en-US');
    let cursor = root;
    for (const character of normalized) {
      cursor.next ||= Object.create(null);
      cursor.next[character] ||= Object.create(null);
      cursor = cursor.next[character];
    }
    cursor.target = target;
    cursor.source = source;
  }
  return root;
}

export function loadTermIndexes() {
  if (!glossaryPromise) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TERM_INDEX_TIMEOUT_MS);
    glossaryPromise = fetch(TERM_INDEX_URL, { cache: 'force-cache', signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('术语表暂时无法载入');
        return response.json();
      })
      .then((data) => collectTermPairs(data.terms || [], data.sourceSha256 || ''))
      .finally(() => clearTimeout(timeout))
      .catch((error) => {
        clearTimeout(timeout);
        glossaryPromise = null;
        throw error;
      });
  }
  return glossaryPromise;
}

export function loadMissionTranslationBundle() {
  if (!missionTranslationBundlePromise) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    missionTranslationBundlePromise = fetch(MISSION_TRANSLATION_URL, { cache: 'force-cache', signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('任务预译文件暂时无法载入');
        return response.json();
      })
      .then((data) => {
        if (data.schemaVersion !== 1 || !data.tasks || typeof data.tasks !== 'object') {
          throw new Error('任务预译文件格式不正确');
        }
        if (data.blueprints !== undefined && (!data.blueprints || typeof data.blueprints !== 'object')) {
          throw new Error('蓝图预译数据格式不正确');
        }
        return data;
      })
      .finally(() => clearTimeout(timeout))
      .catch(() => {
        clearTimeout(timeout);
        missionTranslationBundlePromise = null;
        throw new Error('任务与蓝图预译文件暂时无法载入');
      });
  }
  return missionTranslationBundlePromise;
}

function loadMissionLocationTranslations() {
  if (!missionLocationTranslationsPromise) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    missionLocationTranslationsPromise = fetch(MISSION_LOCATION_TRANSLATION_URL, { cache: 'force-cache', signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('任务地点译名暂时无法载入');
        return response.json();
      })
      .then((data) => {
        if (data.schemaVersion !== 1 || !data.terms || typeof data.terms !== 'object') {
          throw new Error('任务地点译名文件格式不正确');
        }
        return data.terms;
      })
      .finally(() => clearTimeout(timeout))
      .catch(() => {
        clearTimeout(timeout);
        missionLocationTranslationsPromise = null;
        return Object.create(null);
      });
  }
  return missionLocationTranslationsPromise;
}

function loadMissionTranslations() {
  if (!missionTranslationsPromise) {
    missionTranslationsPromise = loadMissionTranslationBundle()
      .then((data) => data.tasks)
      .catch(() => {
        missionTranslationsPromise = null;
        return null;
      });
  }
  return missionTranslationsPromise;
}

function isAsciiWord(character) {
  return Boolean(character && /[A-Za-z0-9]/.test(character));
}

function matchTerm(text, start, trie, asciiBoundary) {
  if (!trie) return null;
  let cursor = trie;
  let best = null;
  for (let end = start; end < text.length; end += 1) {
    const character = text[end].toLocaleLowerCase('en-US');
    cursor = cursor.next?.[character];
    if (!cursor) break;
    if (!cursor.target) continue;
    const before = text[start - 1];
    const after = text[end + 1];
    const startsWord = isAsciiWord(cursor.source[0]);
    const endsWord = isAsciiWord(cursor.source.at(-1));
    if (asciiBoundary && ((startsWord && isAsciiWord(before)) || (endsWord && isAsciiWord(after)))) continue;
    best = { end: end + 1, target: cursor.target };
  }
  return best;
}

function protectKnownTerms(root, indexes) {
  if (!root || !indexes) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) {
    const textNode = walker.currentNode;
    if (textNode.nodeValue && !textNode.parentElement?.closest('[translate="no"]')) textNodes.push(textNode);
  }

  for (const textNode of textNodes) {
    const text = textNode.nodeValue;
    const fragment = document.createDocumentFragment();
    let cursor = 0;
    let plainStart = 0;
    let found = false;
    while (cursor < text.length) {
      const english = matchTerm(text, cursor, indexes.english, true);
      const chinese = matchTerm(text, cursor, indexes.protectedChinese, false);
      const match = !english ? chinese : (!chinese || english.end >= chinese.end ? english : chinese);
      if (!match) {
        cursor += 1;
        continue;
      }
      found = true;
      if (cursor > plainStart) fragment.append(document.createTextNode(text.slice(plainStart, cursor)));
      const protectedTerm = document.createElement('span');
      protectedTerm.setAttribute('translate', 'no');
      protectedTerm.textContent = text.slice(cursor, match.end);
      fragment.append(protectedTerm);
      cursor = match.end;
      plainStart = cursor;
    }
    if (!found) continue;
    if (plainStart < text.length) fragment.append(document.createTextNode(text.slice(plainStart)));
    textNode.replaceWith(fragment);
  }
}

function protectText(text, trie, asciiBoundary) {
  const saved = [];
  const markers = new Map();
  const save = (value) => {
    const marker = `\uE000${saved.length.toString(36)}\uE001`;
    saved.push(value);
    markers.set(marker, value);
    return marker;
  };

  const withPlaceholders = String(text || '').replace(/\[[^\]\r\n]{1,90}\]/g, save);
  let output = '';
  for (let index = 0; index < withPlaceholders.length;) {
    if (withPlaceholders[index] === '\uE000') {
      const markerEnd = withPlaceholders.indexOf('\uE001', index + 1);
      if (markerEnd !== -1) {
        output += withPlaceholders.slice(index, markerEnd + 1);
        index = markerEnd + 1;
        continue;
      }
    }
    const match = matchTerm(withPlaceholders, index, trie, asciiBoundary);
    if (match) {
      output += save(match.target);
      index = match.end;
    } else {
      output += withPlaceholders[index];
      index += 1;
    }
  }

  return {
    text: output,
    restore(value) {
      return String(value || '').replace(/\uE000([0-9a-z]+)\uE001/g, (marker, key) => {
        const index = Number.parseInt(key, 36);
        return saved[index] ?? markers.get(marker) ?? marker;
      });
    },
  };
}

export function exactGlossaryTerm(value, trie) {
  const text = asText(value);
  if (!text) return text;
  const match = matchTerm(text, 0, trie, false);
  return match && match.end === text.length ? match.target : text;
}

function exactLocationTerm(value, glossary, isSystem = false) {
  const source = asText(value);
  if (!source) return source;
  const savedTranslation = missionLocationTranslations[source];
  const translated = typeof savedTranslation === 'string' && savedTranslation.trim()
    ? savedTranslation.trim() : (glossary ? exactGlossaryTerm(source, glossary.english) : source);
  if (translated !== source) return isSystem && /[\u3400-\u9fff]/.test(translated) && !/星系$/.test(translated)
    ? `${translated}星系` : translated;
  if (!glossary) return source;
  const candidates = glossary.englishCandidates?.get(source.toLocaleLowerCase('en-US'));
  if (candidates?.size) {
    const choices = [...candidates];
    const preferred = isSystem
      ? choices.find((candidate) => /星系$/.test(candidate)) || choices.find((candidate) => /星系/.test(candidate))
      : choices.find((candidate) => !/星系$/.test(candidate));
    if (preferred) return preferred;
  }
  return source;
}

function appendFact(grid, label, value) {
  const item = node('div', 'mission-fact');
  const displayValue = value === null || value === undefined || value === '' ? NO_DATA : value;
  const valueElement = displayValue instanceof Node ? displayValue : node('strong', 'mission-value', displayValue);
  item.append(node('span', 'mission-label', label), valueElement);
  grid.append(item);
}

function section(title, content) {
  const wrapper = node('section', 'mission-section');
  const heading = node('h4', 'mission-section-heading');
  heading.append(node('span', '', title));
  wrapper.append(heading, content);
  return wrapper;
}

function factGrid(entries) {
  const grid = node('div', 'mission-facts');
  for (const [label, value] of entries) appendFact(grid, label, value);
  return grid;
}

function localizedMissionTerm(value, glossaryTrie) {
  const source = asText(value).trim();
  if (!source) return source;
  const fixed = MISSION_DETAIL_TERM_TRANSLATIONS.get(source.toLocaleLowerCase('en-US'));
  if (fixed) return fixed;
  return exactGlossaryTerm(source, glossaryTrie) || source;
}

function formatStanding(value, fallbackName, glossary) {
  const standing = value && typeof value === 'object' ? value : {};
  const rawName = asText(typeof value === 'string' ? value : standing.name || standing.display_name || fallbackName, NO_DATA);
  const name = /PLACEHOLDER/i.test(rawName)
    ? NO_DATA
    : localizedMissionTerm(rawName, glossary?.english);
  const points = Number.isFinite(standing.min_reputation) ? formatNumber(standing.min_reputation) : NO_DATA;
  if (name === NO_DATA && points === NO_DATA) return NO_DATA;
  return points === NO_DATA ? name : `${name}（${points} 点）`;
}

function localizedCooldownLabel(value, glossaryTrie) {
  const source = asText(value).trim();
  if (!source) return NO_DATA;
  if (/^(?:none|n\/a|not applicable)$/i.test(source)) return '无冷却';
  const known = localizedMissionTerm(source, glossaryTrie);
  if (known !== source) return known;
  const duration = source.match(/^(?:(?:personal|mission|player)\s+)?cooldown\s*(?:of|:)?\s*(\d+(?:\.\d+)?)\s*(seconds?|minutes?|hours?|days?)$/i)
    || source.match(/^(\d+(?:\.\d+)?)\s*(seconds?|minutes?|hours?|days?)(?:\s*cooldown)?$/i);
  if (duration) {
    return formatCooldownDuration(duration[1], duration[2]);
  }
  const recurrence = source.match(/^(?:once\s+)?(?:every|per)\s+(\d+(?:\.\d+)?)\s*(seconds?|minutes?|hours?|days?)$/i);
  if (recurrence) {
    return `每${formatCooldownDuration(recurrence[1], recurrence[2])}一次`;
  }
  return source;
}

function formatCooldownDuration(amount, unit) {
  const normalizedUnit = String(unit || 'seconds').toLowerCase().replace(/s$/, '');
  const unitSeconds = { second: 1, minute: 60, hour: 3600, day: 86400 }[normalizedUnit] || 1;
  const totalSeconds = Number(amount) * unitSeconds;
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return NO_DATA;
  if (totalSeconds === 0) return '无冷却';
  if (!Number.isInteger(totalSeconds)) return `${formatNumber(totalSeconds)} 秒`;

  let remaining = totalSeconds;
  const parts = [];
  for (const [size, label] of [[86400, '天'], [3600, '小时'], [60, '分钟'], [1, '秒']]) {
    const count = Math.floor(remaining / size);
    if (count > 0) {
      parts.push(`${formatNumber(count)}${label}`);
      remaining -= count * size;
    }
    if (parts.length === 2) break;
  }
  return parts.join('') || '无冷却';
}

function cooldownFacts(cooldown, glossaryTrie) {
  const value = cooldown && typeof cooldown === 'object' ? cooldown : {};
  return [
    ['冷却说明', localizedCooldownLabel(typeof cooldown === 'string'
      ? cooldown : value.label || value.description || value.type || value.name, glossaryTrie)],
    ['正常接取后个人冷却', Number.isFinite(value.personal_seconds) ? formatCooldownDuration(value.personal_seconds, 'seconds') : NO_DATA],
    ['放弃任务后冷却', Number.isFinite(value.abandoned_seconds) ? formatCooldownDuration(value.abandoned_seconds, 'seconds') : NO_DATA],
  ];
}

function localizePrerequisiteTag(value, glossaryTrie) {
  const source = asText(value).trim();
  if (!source) return '';
  const glossaryTerm = localizedMissionTerm(source, glossaryTrie);
  if (glossaryTerm !== source) return glossaryTerm;
  const fixed = MISSION_PREREQUISITE_TAG_TRANSLATIONS.get(source.toLocaleLowerCase('en-US'));
  if (fixed) return fixed;
  const region = source.match(/^(CFP|HH)_Region([A-D])$/i);
  if (region) return `${region[1].toUpperCase() === 'CFP' ? '繁荣公民' : '猎头者'}区域 ${region[2].toUpperCase()}`;
  const storyMission = source.match(/^StoryMission[_ ]?0?(\d+)$/i);
  if (storyMission) return `故事任务 ${Number(storyMission[1])}`;
  const mission = source.match(/^Mission[_ ]?0?(\d+)$/i);
  if (mission) return `任务 ${Number(mission[1])}`;
  const training = source.match(/^UEETrainingExercise[_ ]?0?(\d+)$/i);
  if (training) return `UEE 训练演习 ${Number(training[1])}`;
  return '其他前置标签';
}

function prerequisiteMissionTitle(entry, glossaryTrie, missionTranslations) {
  const uuid = asText(entry?.UUID || entry?.uuid).trim();
  const translated = uuid
    ? missionTranslations?.[uuid]?.title || missionTranslations?.[uuid.toLocaleLowerCase('en-US')]?.title
    : '';
  if (translated) return translated;

  const source = asText(entry?.Title || entry?.title).trim();
  if (!source) return '指定前置任务';
  if (/^~mission\(/i.test(source)) {
    const key = source.match(/\|([^|)]+)\)$/)?.[1] || '';
    const bounty = key.match(/^BountyTitle(.*)$/i);
    if (bounty) {
      const difficulty = localizePrerequisiteTag(bounty[1], glossaryTrie);
      return difficulty === '其他前置标签' ? '悬赏任务' : `悬赏任务（${difficulty}）`;
    }
    if (/recover|blackbox|searchbody/i.test(key)) return '回收与搜索任务';
    return '指定前置任务';
  }

  const known = localizedMissionTerm(source, glossaryTrie);
  if (known !== source) return known;
  if (/^reclusive bounty:/i.test(source)) return '隐匿悬赏任务';
  if (/bounty|assassination|target/i.test(source)) return '悬赏任务';
  if (/courier|delivery/i.test(source)) return '快递与交付任务';
  if (/haul|cargo|hauler/i.test(source)) return '货运任务';
  if (/refuel/i.test(source)) return '加油任务';
  if (/salvage/i.test(source)) return '打捞任务';
  if (/defend|protect|security/i.test(source)) return '防守与安保任务';
  if (/setting a trap|ambush/i.test(source)) return '伏击任务';
  return '指定前置任务';
}

function formatReputationPrerequisite(value, glossaryTrie, missionTranslations) {
  if (value === null || value === undefined || value === '') return NO_DATA;
  let parsed = value;
  if (typeof value === 'string') {
    try { parsed = JSON.parse(value); } catch {
      const translated = localizedMissionTerm(value, glossaryTrie);
      return translated === value ? '有前置条件（源数据未结构化）' : translated;
    }
  }
  const rules = Array.isArray(parsed) ? parsed : [parsed];
  const descriptions = [];
  for (const rule of rules) {
    if (!rule || typeof rule !== 'object') continue;
    if (Number.isFinite(Number(rule.MinWantedLevel)) || Number.isFinite(Number(rule.MaxWantedLevel))) {
      const min = Number.isFinite(Number(rule.MinWantedLevel)) ? formatNumber(Number(rule.MinWantedLevel)) : '不限';
      const max = Number.isFinite(Number(rule.MaxWantedLevel)) ? formatNumber(Number(rule.MaxWantedLevel)) : '不限';
      descriptions.push(`通缉等级：${min} 至 ${max}`);
      continue;
    }
    const requiredTags = (Array.isArray(rule.RequiredTags) ? rule.RequiredTags : [])
      .map((tag) => localizePrerequisiteTag(tag?.Name || tag, glossaryTrie)).filter(Boolean);
    const excludedTags = (Array.isArray(rule.ExcludedTags) ? rule.ExcludedTags : [])
      .map((tag) => localizePrerequisiteTag(tag?.Name || tag, glossaryTrie)).filter(Boolean);
    const requiredMissions = (Array.isArray(rule.RequiredMissions) ? rule.RequiredMissions : [])
      .map((entry) => prerequisiteMissionTitle(entry, glossaryTrie, missionTranslations));
    const excludedMissions = (Array.isArray(rule.ExcludedMissions) ? rule.ExcludedMissions : [])
      .map((entry) => prerequisiteMissionTitle(entry, glossaryTrie, missionTranslations));
    const clauses = [];
    if (Number(rule.RequiredCount) > 0 && (requiredTags.length || requiredMissions.length)) {
      clauses.push(`满足 ${formatNumber(Number(rule.RequiredCount))} 项要求`);
    }
    if (requiredTags.length) clauses.push(`前置标签：${[...new Set(requiredTags)].join('、')}`);
    if (requiredMissions.length) clauses.push(`前置任务：${[...new Set(requiredMissions)].join('、')}`);
    if (excludedTags.length) clauses.push(`排除标签：${[...new Set(excludedTags)].join('、')}`);
    if (excludedMissions.length) clauses.push(`排除任务：${[...new Set(excludedMissions)].join('、')}`);
    if (clauses.length) descriptions.push(clauses.join('；'));
  }
  return descriptions.length ? descriptions.join('；') : '无明确前置条件';
}

function haulingOrderTitle(order, glossaryTrie) {
  const source = asText(order.display_name || order.name || order.title || order.label || order.summary || order.description || order.text || order.value).trim();
  if (!source) return '';
  const matching = source.match(/^items\s+matching\s+(.+?)\s*\((?:tag\s*match)\)$/i)
    || source.match(/^items\s+matching\s+(.+)$/i);
  if (matching) return `匹配货物：${matching[1].trim()}（标签匹配）`;
  return localizedMissionTerm(source, glossaryTrie);
}

function haulingRange(minValue, maxValue, unit) {
  const number = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
    ? Number(value) : null;
  const min = number(minValue);
  const max = number(maxValue);
  if (min === null && max === null) return '';
  if (min !== null && max !== null && min !== max && max > 0) return `${formatNumber(min)}–${formatNumber(max)} ${unit}`;
  if (min !== null && min > 0) return min === max ? `${formatNumber(min)} ${unit}` : `至少 ${formatNumber(min)} ${unit}`;
  if (max !== null && max > 0) return `至多 ${formatNumber(max)} ${unit}`;
  return '';
}

function getHaulingLocationRestriction(order, glossaryTrie) {
  const groups = [
    ['取货地点', ['pickup_location', 'pickup_locations', 'origin', 'origins']],
    ['交付地点', ['dropoff_location', 'dropoff_locations', 'destination', 'destinations']],
    ['地点池', ['location_pool', 'locations', 'location']],
  ];
  const result = [];
  for (const [label, keys] of groups) {
    const value = keys.map((key) => order?.[key]).find((item) => item !== null && item !== undefined && item !== '');
    if (value === undefined) continue;
    const values = Array.isArray(value) ? value : [value];
    const translated = values.map((item) => localizedMissionTerm(asText(item), glossaryTrie)).filter(Boolean);
    if (translated.length) result.push([label, translated.join('、')]);
  }
  return result;
}

function addHaulingOrdersSection(parent, mission, glossary) {
  const glossaryTrie = glossary.english;
  const rawOrders = mission.hauling_orders;
  const raw = Array.isArray(rawOrders) && !rawOrders.length
    ? mission.hauling_summary : (rawOrders || mission.hauling_summary);
  const orders = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw] : [];
  const list = node('div', 'mission-hauling-order-list');
  if (!orders.length) {
    appendFact(list, '数据', typeof raw === 'string' ? haulingOrderTitle({ summary: raw }, glossaryTrie) || NO_DATA : NO_DATA);
    parent.append(section('货运订单摘要', list));
    return;
  }

  orders.forEach((rawOrder, index) => {
    const order = rawOrder && typeof rawOrder === 'object' && !Array.isArray(rawOrder)
      ? rawOrder : { name: asText(rawOrder) };
    const entries = [];
    const kind = localizedMissionTerm(order.kind || order.type, glossaryTrie);
    const title = haulingOrderTitle(order, glossaryTrie);
    if (kind && kind !== NO_DATA) entries.push(['订单类型', kind]);
    if (title) entries.push(['货物 / 匹配规则', title]);
    else if (kind === '标签匹配') entries.push(['货物 / 匹配规则', '按标签匹配货物']);
    const cargoAmount = haulingRange(order.min_amount, order.max_amount, '件') || asText(order.quantity || order.amount);
    const cargoVolume = haulingRange(order.min_scu, order.max_scu, 'SCU');
    if (cargoAmount) entries.push(['货物数量', cargoAmount]);
    if (cargoVolume) entries.push(['货运量', cargoVolume]);
    const containerSize = order.max_container_size ?? order.min_container_size ?? order.required_container_size
      ?? order.container_size ?? order.container_type ?? order.box_size ?? order.box_type;
    if (containerSize !== null && containerSize !== undefined && containerSize !== '') {
      entries.push(['箱型 / 尺寸限制', localizedMissionTerm(asText(containerSize), glossaryTrie)]);
    }
    entries.push(...getHaulingLocationRestriction(order, glossaryTrie));
    const tagValues = order.tags || order.required_tags || order.matching_tags || order.tag;
    const tags = Array.isArray(tagValues) ? tagValues : tagValues ? [tagValues] : [];
    if (tags.length) entries.push(['匹配标签', tags.map((tag) => localizedMissionTerm(tag, glossaryTrie)).filter(Boolean).join('、')]);
    if (!entries.length) entries.push(['订单内容', localizedMissionTerm(asText(order.description || order.text), glossaryTrie) || NO_DATA]);

    const orderBlock = node('div', 'mission-hauling-order');
    orderBlock.append(node('h5', 'mission-hauling-order-heading', `订单 ${index + 1}`), factGrid(entries));
    const itemValues = order.items || order.matching_items || order.matched_items || order.item_candidates
      || order.candidates || order.possible_items || order.cargo_items;
    const items = Array.isArray(itemValues) ? itemValues : itemValues ? [itemValues] : [];
    if (items.length) {
      const disclosure = node('details', 'mission-hauling-matches');
      disclosure.open = true;
      disclosure.append(node('summary', '', `可匹配物品（${items.length}）`));
      const itemList = node('div', 'mission-hauling-match-list');
      for (const item of items) {
        const name = localizedMissionTerm(item, glossaryTrie);
        if (name) itemList.append(node('span', 'mission-hauling-match', name));
      }
      disclosure.append(itemList);
      orderBlock.append(disclosure);
    }
    list.append(orderBlock);
  });
  parent.append(section('货运订单', list));
}

function getLocations(mission) {
  return getLocationEntries(mission).map((entry) => entry.name);
}

function getLocationEntries(mission) {
  const byName = new Map();
  const add = (values, isSystem) => {
    for (const name of getNames(values)) {
      const key = name.toLocaleLowerCase('en-US');
      const current = byName.get(key);
      if (!current || (isSystem && !current.isSystem)) byName.set(key, { name, isSystem });
    }
  };
  add(mission.star_systems, true);
  add(mission.starmap_locations, false);
  add(mission.merged_locations, false);
  return [...byName.values()];
}

function createLocationValue(mission, glossary, state) {
  const entries = getLocationEntries(mission);
  if (!entries.length) return node('strong', 'mission-value mission-location-list', NO_DATA);
  const wrapper = node('strong', 'mission-value mission-location-list');
  for (const [index, entry] of entries.entries()) {
    if (index) wrapper.append(document.createTextNode('、'));
    const translated = exactLocationTerm(entry.name, glossary, entry.isSystem);
    const term = node('span', 'mission-location-term', translated);
    wrapper.append(term);
    if (translated !== entry.name) state.translatedMetadata.set(term, { source: entry.name, translated });
  }
  return wrapper;
}

function hasLegalityConflict(mission) {
  const label = asText(mission.legality_label).toLowerCase();
  return (label.includes('illegal') && mission.illegal === false)
    || ((label === 'legal' || label.includes('lawful')) && mission.illegal === true);
}

function addValue(parent, label, value) {
  const item = node('div', 'mission-summary-item');
  const valueElement = value instanceof Node ? value : node('strong', 'mission-value', value === null || value === undefined || value === '' ? NO_DATA : value);
  item.append(node('span', 'mission-label', label), valueElement);
  parent.append(item);
}

function addLinks(footer, mission) {
  const sourceUrl = /^https:\/\/github\.com\/StarCitizenWiki\/scunpacked-data\/blob\/[\da-f]{40}\/contracts\/[\da-f-]{36}\.json$/i.test(asText(mission.source_url || mission.link))
    ? asText(mission.source_url || mission.link) : '';
  footer.append(node('span', '', '资料来源：SCUnpacked 静态快照'));
  const links = node('span');
  if (sourceUrl) {
    const link = node('a', '', 'SCUnpacked 原始合约 ↗');
    link.href = sourceUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    links.append(link);
  }
  footer.append(links);
}

function addListSection(parent, title, values, glossaryTrie) {
  const names = getNames(values);
  const list = node('div', 'mission-facts');
  if (!names.length) appendFact(list, '数据', NO_DATA);
  else names.forEach((name, index) => appendFact(list, `项目 ${index + 1}`, exactGlossaryTerm(name, glossaryTrie)));
  parent.append(section(title, list));
}

function createTaskCard(mission, glossary, missionTranslations) {
  const card = node('article', 'mission-card');
  const cachedTranslation = missionTranslations?.[mission.uuid] || null;
  const cachedTitle = String(cachedTranslation?.title || '').trim();
  const cachedDescription = String(cachedTranslation?.description || '').trim();
  const sourceTitle = missionSourceText(mission.title);
  const sourceDescription = getDescription(mission);
  const state = {
    missionUuid: asText(mission.uuid).toLowerCase(),
    sourceTitle,
    translatedTitle: cachedTitle || exactGlossaryTerm(sourceTitle, glossary.english),
    hasPretranslatedTitle: Boolean(cachedTitle),
    sourceDescription,
    hasSourceDescription: sourceDescription !== NO_DATA,
    translatedDescription: cachedDescription,
    hasPretranslatedDescription: Boolean(cachedDescription),
    mode: 'translated',
    translatedMetadata: new Map(),
    glossary,
  };
  card._missionState = state;

  const head = node('button', 'mission-card-head');
  head.type = 'button';
  head.setAttribute('aria-expanded', 'false');
  const tags = node('div', 'mission-tags');
  const rawCategory = missionCategory(mission);
  const categoryLabel = missionCategoryLabel(rawCategory, glossary) || NO_DATA;
  const categoryTag = node('span', `mission-tag category ${categoryTone(rawCategory)}`, categoryLabel);
  categoryTag.title = rawCategory ? `任务分类：${rawCategory}` : '源数据未提供任务分类';
  tags.append(categoryTag);
  const legality = missionLegality(mission);
  const legalityTag = node('span', `mission-tag ${legality.kind}`, legality.label);
  legalityTag.title = legality.title;
  tags.append(legalityTag);
  if (missionHasBlueprint(mission)) {
    tags.append(node('span', 'mission-tag blueprint', '蓝图'));
  }
  head.append(tags);
  const heading = node('div', 'mission-card-heading');
  heading.append(node('div', 'mission-mark', '✦'));
  const titleBox = node('div', 'mission-card-heading-copy');
  const kickerText = `任务发布者 · ${exactGlossaryTerm(mission.mission_giver, glossary.english) || NO_DATA}`;
  const title = node('h3', 'mission-title', state.translatedTitle || state.sourceTitle);
  const titleSource = node('div', 'mission-title-source', `数据原文：${state.sourceTitle}`);
  titleBox.append(node('div', 'mission-kicker', kickerText), title, titleSource);
  heading.append(titleBox, node('span', 'mission-card-chevron', '›'));
  head.append(heading);

  const expand = node('div', 'mission-card-expand');
  expand.id = `mission-details-${String(mission.uuid || Math.random().toString(36).slice(2)).replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  head.setAttribute('aria-controls', expand.id);
  expand.setAttribute('aria-hidden', 'true');
  expand.inert = true;
  const expandClip = node('div', 'mission-card-expand-clip');
  const body = node('div', 'mission-card-body');

  const summary = node('div', 'mission-summary');
  addValue(summary, '奖励金额', rewardText(mission));
  addValue(summary, '星系 / 地点', createLocationValue(mission, glossary, state));
  addValue(summary, '最高玩家数', Number.isFinite(mission.max_players_per_instance) ? `${mission.max_players_per_instance} 人` : NO_DATA);
  body.append(summary);

  const details = node('div', 'mission-details');
  const detailsContent = node('div', 'mission-details-inner');
  const descriptionSection = node('section', 'mission-section');
  const descriptionHeading = node('h4', 'mission-section-heading');
  descriptionHeading.append(node('span', '', '任务说明'));
  const originalButton = node('button', 'mission-original-button', '查看原文');
  originalButton.type = 'button';
  originalButton.disabled = !state.translatedDescription;
  const description = node('div', 'mission-description', state.translatedDescription || state.sourceDescription);
  description.setAttribute('lang', state.translatedDescription ? 'zh' : 'en');
  const translationNote = node('div', 'mission-data-note', state.hasSourceDescription
    ? '此任务暂无项目预译，当前显示英文原文。' : '源数据未提供任务说明。');
  translationNote.setAttribute('aria-live', 'polite');
  translationNote.hidden = Boolean(state.translatedDescription) || !state.hasSourceDescription;
  descriptionHeading.append(originalButton);
  descriptionSection.append(descriptionHeading);
  descriptionSection.append(description, translationNote);
  detailsContent.append(descriptionSection);

  const conditions = [
    ['任务发布者', exactGlossaryTerm(mission.mission_giver, glossary.english)],
    ['关联阵营', exactGlossaryTerm(mission.faction?.name, glossary.english)],
    ['阵营总部', exactGlossaryTerm(mission.faction?.headquarters, glossary.english)],
    ['关联区域', exactGlossaryTerm(mission.faction?.area, glossary.english)],
    ['任务地点', createLocationValue(mission, glossary, state)],
    ['最低声望', formatStanding(mission.min_standing, mission.min_standing_name, glossary)],
    ['最高声望', formatStanding(mission.max_standing, mission.max_standing_name, glossary)],
    ['声望前置条件', formatReputationPrerequisite(mission.reputation_prerequisite, glossary.english, missionTranslations)],
    ['前置任务', typeof mission.has_prerequisites === 'boolean' ? booleanText(mission.has_prerequisites) : null],
    ['犯罪等级要求', Number.isFinite(mission.min_crime_stat) || Number.isFinite(mission.max_crime_stat)
      ? `${Number.isFinite(mission.min_crime_stat) ? mission.min_crime_stat : NO_DATA} – ${Number.isFinite(mission.max_crime_stat) ? mission.max_crime_stat : NO_DATA}` : NO_DATA],
  ];
  detailsContent.append(section('接取条件与地点', factGrid(conditions)));

  const propertyEntries = [
    ['发布状态', typeof mission.released === 'boolean' ? (mission.released ? '已发布' : '未发布') : null],
    ['一次性任务', typeof mission.once_only === 'boolean' ? booleanText(mission.once_only) : null],
    ['可分享', typeof mission.shareable === 'boolean' ? booleanText(mission.shareable) : null],
    ['包含战斗', typeof mission.has_combat === 'boolean' ? booleanText(mission.has_combat) : null],
    ['包含防守目标', typeof mission.has_defend_objective === 'boolean' ? booleanText(mission.has_defend_objective) : null],
  ];
  detailsContent.append(section('任务属性', factGrid(propertyEntries)));

  const gain = Array.isArray(mission.reputation_gained) ? mission.reputation_gained : [];
  const lost = Array.isArray(mission.reputation_lost) ? mission.reputation_lost : [];
  const reputationEntries = [...gain.map((entry) => ({ ...entry, direction: '获得' })),
    ...lost.map((entry) => ({ ...entry, direction: '损失' }))];
  {
    const repList = reputationEntries.length ? node('div', 'mission-reps') : node('div', 'mission-facts');
    if (!reputationEntries.length) appendFact(repList, '数据', NO_DATA);
    for (const entry of reputationEntries) {
      const row = node('div', 'mission-rep');
      const label = node('span', 'mission-rep-label');
      label.append(document.createTextNode(`${entry.direction} · `),
        node('span', '', localizedMissionTerm(entry.faction, glossary.english) || NO_DATA),
        document.createTextNode(' · '),
        node('span', '', localizedMissionTerm(entry.scope || entry.reputation_scope || entry.type, glossary.english) || NO_DATA));
      row.append(label);
      const amount = Number(entry.amount);
      row.append(node('strong', '', entry.amount !== null && entry.amount !== undefined && entry.amount !== '' && Number.isFinite(amount)
        ? `${amount > 0 && entry.direction === '获得' ? '+' : ''}${formatNumber(amount)} 点` : NO_DATA));
      repList.append(row);
    }
    detailsContent.append(section('声望变化', repList));
  }

  const standings = mission.faction?.reputation_ladder?.standings;
  {
    const standingGrid = node('div', 'mission-standings');
    for (const standing of Array.isArray(standings) ? standings : []) {
      const item = node('div', 'mission-standing');
      item.append(node('span', 'mission-standing-name', localizedMissionTerm(standing.display_name || standing.name, glossary.english) || NO_DATA));
      item.append(node('strong', 'mission-standing-value', Number.isFinite(standing.min_reputation) ? formatNumber(standing.min_reputation) : NO_DATA));
      standingGrid.append(item);
    }
    if (!standingGrid.childElementCount) {
      const missing = node('div', 'mission-standing');
      missing.append(node('span', 'mission-standing-name', NO_DATA), node('strong', 'mission-standing-value', NO_DATA));
      standingGrid.append(missing);
    }
    detailsContent.append(section('阵营声望等级', standingGrid));
  }

  const limitationEntries = [
    ['任务持续时间', Number.isFinite(mission.time_to_complete_minutes) ? `${mission.time_to_complete_minutes} 分钟` : asText(mission.lifetime)],
    ['放弃后可否重新接取', typeof mission.reaccept_after_abandoning === 'boolean' ? booleanText(mission.reaccept_after_abandoning) : null],
    ['失败后可否重新接取', typeof mission.reaccept_after_failing === 'boolean' ? booleanText(mission.reaccept_after_failing) : null],
    ['变为罪犯后任务失败', typeof mission.fail_if_became_criminal === 'boolean' ? booleanText(mission.fail_if_became_criminal) : null],
    ['监狱中可接取', typeof mission.available_in_prison === 'boolean' ? booleanText(mission.available_in_prison) : null],
    ['最多并行实例', Number.isFinite(mission.max_instances_per_player) ? (mission.max_instances_per_player < 0 ? '不设上限' : `${mission.max_instances_per_player}`) : null],
    ...cooldownFacts(mission.cooldown ?? mission.cooldown_label, glossary.english),
  ];
  const limitationGrid = factGrid(limitationEntries);
  const limitationSection = section('任务限制与周期数据', limitationGrid);
  if (hasLegalityConflict(mission)) {
    limitationSection.append(node('p', 'mission-data-note', '注意：源数据的合法性字段不一致；本卡分别照录，不据此推导其他结论。'));
  }
  detailsContent.append(limitationSection);

  addListSection(detailsContent, '任务奖励物品', mission.reward_items, glossary.english);
  addListSection(detailsContent, '相关蓝图', mission.blueprints, glossary.english);
  addHaulingOrdersSection(detailsContent, mission, glossary);

  details.append(detailsContent);
  body.append(details);

  const footer = node('footer', 'mission-card-foot');
  addLinks(footer, mission);
  body.append(footer);
  expandClip.append(body);
  expand.append(expandClip);
  card.append(head, expand);

  originalButton.addEventListener('click', () => {
    if (!state.translatedDescription) return;
    state.mode = state.mode === 'original' ? 'translated' : 'original';
    originalButton.textContent = state.mode === 'original' ? '查看中文译文' : '查看原文';
    title.textContent = state.mode === 'original' ? state.sourceTitle : (state.translatedTitle || state.sourceTitle);
    titleSource.textContent = state.mode === 'original'
      ? `预译中文：${state.translatedTitle || '尚未生成'}`
      : `数据原文：${state.sourceTitle}`;
    description.textContent = state.mode === 'original' ? state.sourceDescription : state.translatedDescription;
    title.lang = state.mode === 'original' ? 'en' : 'zh';
    description.lang = state.mode === 'original' ? 'en' : 'zh';
    for (const [element, values] of state.translatedMetadata) {
      element.textContent = state.mode === 'original' ? values.source : values.translated;
      element.lang = state.mode === 'original' ? 'en' : 'zh';
    }
    protectKnownTerms(card, state.glossary);
  });

  const applyTranslations = (translations = {}) => {
    const translatedTitle = String(translations.title || '').trim();
    const translatedDescription = String(translations.description || '').trim();
    if (translatedTitle && translatedTitle !== sourceTitle) {
      state.translatedTitle = translatedTitle;
      state.hasPretranslatedTitle = true;
    }
    if (translatedDescription && translatedDescription !== sourceDescription) {
      state.translatedDescription = translatedDescription;
      state.hasPretranslatedDescription = true;
      originalButton.disabled = false;
    }
    translationNote.hidden = Boolean(state.translatedDescription) || !state.hasSourceDescription;
    translationNote.textContent = state.hasSourceDescription
      ? '此任务暂无项目预译，当前显示英文原文。' : '源数据未提供任务说明。';
    title.textContent = state.mode === 'original' ? sourceTitle : (state.translatedTitle || sourceTitle);
    titleSource.textContent = state.mode === 'original'
      ? `预译中文：${state.translatedTitle || '尚未生成'}` : `数据原文：${sourceTitle}`;
    description.textContent = state.mode === 'original'
      ? sourceDescription : (state.translatedDescription || sourceDescription);
    description.lang = state.mode === 'original' ? 'en' : (state.translatedDescription ? 'zh' : 'en');
    if (state.translatedDescription) protectKnownTerms(description, state.glossary);
  };

  return { card, head, expand, state, title, titleSource, description, originalButton, applyTranslations };
}

function openLocalMissionCache() {
  if (localMissionDbPromise) return localMissionDbPromise;
  if (!globalThis.indexedDB) {
    localMissionDbPromise = Promise.resolve(null);
    return localMissionDbPromise;
  }
  localMissionDbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(SNAPSHOT_LOCAL_DB_NAME, 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(SNAPSHOT_LOCAL_STORE)) {
          database.createObjectStore(SNAPSHOT_LOCAL_STORE, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => database.close();
        resolve(database);
      };
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch (error) {
      resolve(null);
    }
  });
  return localMissionDbPromise;
}

async function readLocalMissionCache(key) {
  const database = await openLocalMissionCache();
  if (!database) return null;
  const record = await new Promise((resolve) => {
    try {
      const request = database.transaction(SNAPSHOT_LOCAL_STORE, 'readonly')
        .objectStore(SNAPSHOT_LOCAL_STORE).get(key);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => resolve(null);
    } catch (error) {
      resolve(null);
    }
  });
  if (!record || !Number.isFinite(record.cachedAt)) return null;
  const age = Date.now() - record.cachedAt;
  if (age < 0 || age >= SNAPSHOT_LOCAL_CACHE_TTL) {
    void deleteLocalMissionCache(key);
    return null;
  }
  return record;
}

async function writeLocalMissionCache(key, value) {
  const database = await openLocalMissionCache();
  if (!database) return false;
  return new Promise((resolve) => {
    try {
      const transaction = database.transaction(SNAPSHOT_LOCAL_STORE, 'readwrite');
      transaction.objectStore(SNAPSHOT_LOCAL_STORE).put({ key, cachedAt: Date.now(), value });
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = () => resolve(false);
      transaction.onabort = () => resolve(false);
    } catch (error) {
      resolve(false);
    }
  });
}

async function deleteLocalMissionCache(key) {
  const database = await openLocalMissionCache();
  if (!database) return;
  await new Promise((resolve) => {
    try {
      const transaction = database.transaction(SNAPSHOT_LOCAL_STORE, 'readwrite');
      transaction.objectStore(SNAPSHOT_LOCAL_STORE).delete(key);
      transaction.oncomplete = transaction.onerror = transaction.onabort = () => resolve();
    } catch (error) {
      resolve();
    }
  });
}

async function pruneLocalMissionCache(snapshotId) {
  const database = await openLocalMissionCache();
  if (!database) return;
  const pagePrefix = `page:${snapshotId}:`;
  const expiredBefore = Date.now() - SNAPSHOT_LOCAL_CACHE_TTL;
  await new Promise((resolve) => {
    try {
      const transaction = database.transaction(SNAPSHOT_LOCAL_STORE, 'readwrite');
      const request = transaction.objectStore(SNAPSHOT_LOCAL_STORE).openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        const record = cursor.value;
        const key = String(record.key);
        const oldPage = key.startsWith('page:') && !key.startsWith(pagePrefix);
        const obsoleteTranslations = key.startsWith('translation-bundle:') || key.includes('mission-translations');
        const expired = !Number.isFinite(record.cachedAt) || record.cachedAt > Date.now() || record.cachedAt <= expiredBefore;
        if (oldPage || obsoleteTranslations || expired) cursor.delete();
        cursor.continue();
      };
      transaction.oncomplete = transaction.onerror = transaction.onabort = () => resolve();
    } catch (error) {
      resolve();
    }
  });
}

function snapshotStateFromManifest(manifest, cachedAt = Date.now()) {
  return {
    snapshotId: manifest.snapshotId,
    updatedAt: manifest.updatedAt,
    total: manifest.total,
    pageCount: manifest.pageCount,
    pageSize: manifest.pageSize,
    categoryCounts: manifest.categoryCounts,
    giverCounts: manifest.giverCounts,
    pages: new Map(),
    pageFetchedAt: new Map(),
    pendingPages: new Map(),
    manifestFetchedAt: cachedAt,
    stale: false,
  };
}

function sameSnapshotShape(snapshot, manifest) {
  return snapshot?.snapshotId === manifest.snapshotId
    && snapshot.pageSize === manifest.pageSize
    && snapshot.pageCount === manifest.pageCount
    && snapshot.total === manifest.total;
}

function validSnapshotManifest(manifest) {
  return manifest && manifest.schemaVersion === 1
    && typeof manifest.snapshotId === 'string' && /^sc-[\da-f]{12}-c2$/i.test(manifest.snapshotId)
    && typeof manifest.updatedAt === 'string' && Number.isFinite(Date.parse(manifest.updatedAt))
    && Number.isInteger(manifest.pageCount) && manifest.pageCount > 0 && manifest.pageCount <= 5000
    && SUPPORTED_SNAPSHOT_PAGE_SIZES.has(manifest.pageSize)
    && Number.isInteger(manifest.total) && manifest.total > 0 && manifest.total <= 10000
    && manifest.pageCount === Math.ceil(manifest.total / manifest.pageSize);
}

function validSnapshotPage(payload, page, manifest) {
  return payload && Array.isArray(payload.data) && payload.data.length <= manifest.pageSize
    && payload.snapshot_id === manifest.snapshotId
    && payload.data.every((mission) => mission && typeof mission.uuid === 'string'
      && typeof mission.title === 'string' && mission.title.length <= 300)
    && payload.meta && payload.meta.current_page === page
    && payload.meta.last_page === manifest.pageCount && payload.meta.total === manifest.total;
}

async function fetchSnapshotJson(url, signal, label) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal,
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`${label}读取失败（HTTP ${response.status}）。`);
  const contentType = response.headers.get('Content-Type') || '';
  if (!/application\/json/i.test(contentType)) throw new Error(`${label}返回的不是 JSON。`);
  try {
    return await response.json();
  } catch {
    throw new Error(`${label}内容无法解析。`);
  }
}

async function loadMissionSnapshot(onNetwork) {
  if (missionSnapshotCache && Date.now() - missionSnapshotCache.manifestFetchedAt < SNAPSHOT_MANIFEST_TTL) {
    return missionSnapshotCache;
  }
  const cachedManifest = await readLocalMissionCache('manifest');
  if (cachedManifest && validSnapshotManifest(cachedManifest.value)
      && Array.isArray(cachedManifest.value.categoryCounts)) {
    if (sameSnapshotShape(missionSnapshotCache, cachedManifest.value)) {
      missionSnapshotCache = {
        ...missionSnapshotCache,
        updatedAt: cachedManifest.value.updatedAt,
        categoryCounts: cachedManifest.value.categoryCounts,
        giverCounts: cachedManifest.value.giverCounts,
        manifestFetchedAt: cachedManifest.cachedAt,
        stale: false,
      };
    } else {
      missionSnapshotCache = snapshotStateFromManifest(cachedManifest.value, cachedManifest.cachedAt);
    }
    void pruneLocalMissionCache(cachedManifest.value.snapshotId);
    return missionSnapshotCache;
  }
  const listener = typeof onNetwork === 'function' ? onNetwork : null;
  if (listener) missionSnapshotNetworkListeners.add(listener);
  if (missionSnapshotTask) {
    if (listener && missionSnapshotPendingRequest) {
      try { listener(missionSnapshotPendingRequest); } catch (error) {}
    }
    try { return await missionSnapshotTask; }
    finally { if (listener) missionSnapshotNetworkListeners.delete(listener); }
  }

  const task = (async () => {
    try {
      const manifestUrl = new URL(`${SNAPSHOT_BASE_URL}/latest.json`, location.origin);
      missionSnapshotPendingRequest = { kind: 'manifest' };
      for (const notify of missionSnapshotNetworkListeners) {
        try { notify(missionSnapshotPendingRequest); } catch (error) {}
      }
      const manifest = await fetchSnapshotJson(manifestUrl, null, '任务快照索引');
      if (!validSnapshotManifest(manifest)) throw new Error('任务快照索引格式不正确。');
      if (sameSnapshotShape(missionSnapshotCache, manifest)) {
        missionSnapshotCache = {
          ...missionSnapshotCache, updatedAt: manifest.updatedAt,
          categoryCounts: manifest.categoryCounts, giverCounts: manifest.giverCounts,
          manifestFetchedAt: Date.now(), stale: false,
        };
      } else {
        missionSnapshotCache = snapshotStateFromManifest(manifest);
      }
      await writeLocalMissionCache('manifest', manifest);
      void pruneLocalMissionCache(manifest.snapshotId);
      return missionSnapshotCache;
    } catch (error) {
      if (error?.name !== 'AbortError' && missionSnapshotCache) {
        return { ...missionSnapshotCache, stale: true };
      }
      if (error?.name !== 'AbortError' && cachedManifest && validSnapshotManifest(cachedManifest.value)) {
        missionSnapshotCache = snapshotStateFromManifest(cachedManifest.value, cachedManifest.cachedAt);
        return { ...missionSnapshotCache, stale: true };
      }
      throw error;
    }
  })();
  missionSnapshotTask = task;
  try { return await task; }
  finally {
    if (missionSnapshotTask === task) {
      missionSnapshotTask = null;
      missionSnapshotPendingRequest = null;
      missionSnapshotNetworkListeners.clear();
    } else if (listener) {
      missionSnapshotNetworkListeners.delete(listener);
    }
  }
}

async function loadSnapshotPage(snapshot, page, signal, onNetwork) {
  if (!Number.isInteger(page) || page < 1 || page > snapshot.pageCount) {
    throw new Error(`任务数据页码超出范围（1–${snapshot.pageCount}）。`);
  }
  if (snapshot.pages.has(page)) {
    const cachedAt = snapshot.pageFetchedAt?.get(page) || snapshot.manifestFetchedAt;
    if (Date.now() - cachedAt < SNAPSHOT_LOCAL_CACHE_TTL) return snapshot.pages.get(page);
    snapshot.pages.delete(page);
    snapshot.pageFetchedAt?.delete(page);
  }
  const pending = snapshot.pendingPages.get(page);
  if (pending && !pending.signal?.aborted) {
    try {
      return await pending.promise;
    } catch (error) {
      if (error?.name === 'AbortError' && !signal?.aborted) return loadSnapshotPage(snapshot, page, signal, onNetwork);
      throw error;
    }
  }
  if (pending) snapshot.pendingPages.delete(page);

  const task = (async () => {
    const cacheKey = `page:${snapshot.snapshotId}:${page}`;
    const cachedPage = await readLocalMissionCache(cacheKey);
    if (cachedPage && validSnapshotPage(cachedPage.value, page, snapshot)) {
      snapshot.pages.set(page, cachedPage.value);
      snapshot.pageFetchedAt.set(page, cachedPage.cachedAt);
      return cachedPage.value;
    }
    if (cachedPage) await deleteLocalMissionCache(cacheKey);
    onNetwork?.({ kind: 'page', page });
    const pageUrl = new URL(`${SNAPSHOT_BASE_URL}/snapshots/${snapshot.snapshotId}/page-${page}.json`, location.origin);
    const payload = await fetchSnapshotJson(pageUrl, signal, `任务数据第 ${page} 页`);
    if (!validSnapshotPage(payload, page, snapshot)) throw new Error(`任务数据第 ${page} 页格式或版本不匹配。`);
    snapshot.pages.set(page, payload);
    snapshot.pageFetchedAt.set(page, Date.now());
    await writeLocalMissionCache(cacheKey, payload);
    return payload;
  })();
  const pendingPage = { promise: task, signal };
  snapshot.pendingPages.set(page, pendingPage);
  try {
    return await task;
  } finally {
    if (snapshot.pendingPages.get(page) === pendingPage) snapshot.pendingPages.delete(page);
  }
}

async function loadAllSnapshotPages(snapshot, signal, onProgress, onNetwork) {
  const pages = new Array(snapshot.pageCount);
  let nextPage = 1;
  let completed = 0;
  const workers = Array.from({ length: Math.min(SEARCH_PAGE_CONCURRENCY, snapshot.pageCount) }, async () => {
    while (nextPage <= snapshot.pageCount) {
      if (signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError');
      const page = nextPage++;
      pages[page - 1] = await loadSnapshotPage(snapshot, page, signal, onNetwork);
      completed += 1;
      onProgress?.(completed, snapshot.pageCount);
    }
  });
  await Promise.all(workers);
  return pages.flatMap((payload) => payload.data);
}

function setStatus(element, message, state = '') {
  element.className = `mission-status${state ? ` ${state}` : ''}`;
  element.textContent = message;
}

export function createMissionLoader(message, detail, compact = false, options = {}) {
  ensureStyles();
  const tag = options.inline ? 'span' : 'div';
  const create = (className, text = '') => node(tag, className, text);
  const loader = create(`mission-loader${compact ? ' compact' : ''}${options.inline ? ' inline' : ''}`);
  loader.setAttribute('role', 'status');
  loader.setAttribute('aria-live', 'polite');
  loader.setAttribute('aria-busy', 'true');
  loader.setAttribute('aria-label', message);
  const scene = create('mission-loader-scene');
  scene.setAttribute('aria-hidden', 'true');
  const sceneArt = create('mission-loader-scene-art');
  scene.append(sceneArt);
  sceneArt.append(create('mission-loader-nebula'), create('mission-loader-starfield'),
    create('mission-loader-planet'), create('mission-loader-moon'),
    create('mission-loader-orbit'), create('mission-loader-route'),
    node('span', 'mission-loader-glint one', '✦'), node('span', 'mission-loader-glint two', '✧'));
  const readout = create('mission-loader-readout');
  const readoutState = node('span', '', 'SCAN IN PROGRESS  /  UEE SECTOR 07-32');
  readout.append(document.createTextNode('UEE NAVY · LONG RANGE SCAN'), readoutState);
  sceneArt.append(readout);

  const javelin = create('mission-loader-javelin');
  javelin.setAttribute('role', 'img');
  javelin.setAttribute('aria-label', 'Aegis Javelin 驱逐舰');
  javelin.innerHTML = '<svg viewBox="0 0 1000 290" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="M23 145 86 124 142 119 194 98 242 89 288 67 333 58 369 38 406 46 434 72 510 71 608 82 712 101 822 119 959 143 831 165 716 181 612 198 512 211 434 214 398 238 356 229 323 207 279 191 234 181 187 171 129 165 82 157Z" fill="#142c3d" stroke="#9bdcec" stroke-opacity=".82" stroke-width="2.2"/><path d="m117 123 120-25 45-20 76-20 47 17 91 9 105 4 107 17 134 24-137 11-110 15-118 12-86-5-59-19-91-5-85-8Z" fill="#24475a" stroke="#76bed0" stroke-opacity=".7" stroke-width="1.4"/><path d="m282 77 28-36 44 9 18 22m-12-17 39-30 44 21 18 27m-99-5 13 54m-82-37-20 74m215-79 84 2 32-21 35 24m-21-1 6 67m-45-67 43-22 35 26 12 66" fill="#1c3a4d" stroke="#a1d7e3" stroke-opacity=".65" stroke-width="1.5"/><path d="m383 46 15-27 18 4 17 34-15 17m-95 13 24-20 25 5-4 14-29 7m256-2 18-19 23 5 5 18-27 11m156 1 18-15 28 5 4 17-29 10m-328 78 18 21 44 5 26-27m81-9 18 26 51 4 25-38m40-7 20 28 55-4 17-34" fill="#102538" stroke="#81c4d4" stroke-opacity=".62" stroke-width="1.3"/><path d="M475 80 574 80m-99 8 150 2m-152 8 197 2m-194 8 240 3M476 181l100-7m-98-2 146-11m-145 19 196-19m-193 29 226-25" fill="none" stroke="#79c3d4" stroke-opacity=".38" stroke-width="1"/><path d="m185 110 35 3m-40 8 26 2m-17 21 36 3m-42 8 31 2m272-81 25 1m-27 8 34 1m-20 105 27-2m-17 9 23-2m89-113 34 4m-31 6 23 3m29 91 28-4m-25 10 22-3" fill="none" stroke="#d0faff" stroke-opacity=".72" stroke-width="2"/><path d="m23 145 51-12 22 12-22 12-51-12Zm34-20-13-21 39 8 24 13m-50 40-13 21 39-8 24-13" fill="#102b3d" stroke="#a8e8f2" stroke-width="1.7"/><path d="m86 133-24-27 5-18 39 21m-20 58-24 27 5 18 39-21" fill="#1a3648" stroke="#7dc5d6" stroke-opacity=".78" stroke-width="1.4"/><path d="m432 74 20-27 42-5 18 27-29 9m-63 128 19 25 42 4 22-25" fill="#244354" stroke="#b1e4ec" stroke-opacity=".72" stroke-width="1.5"/><g fill="#74e9f8" stroke="#d7fbff" stroke-width="1"><circle cx="68" cy="145" r="8"/><circle cx="92" cy="139" r="4"/><circle cx="92" cy="151" r="4"/><circle cx="944" cy="143" r="3"/><circle cx="756" cy="111" r="2.5"/><circle cx="762" cy="178" r="2.5"/><circle cx="463" cy="79" r="2"/><circle cx="464" cy="204" r="2"/></g><g fill="#091521" stroke="#8ecfe0" stroke-width="1.3"><path d="m242 88 13-19 18 4 4 15Z"/><path d="m338 65 14-21 17 3 5 22Z"/><path d="m560 79 11-17 17 4 3 15Z"/><path d="m687 96 13-16 18 5 2 15Z"/><path d="m350 192 12 22 18 3 8-20Z"/><path d="m561 190 12 20 18-2 6-22Z"/></g><path d="M92 137h337m-337 16h337" stroke="#baf4ff" stroke-opacity=".23" stroke-width="1" fill="none"/></g></svg>';
  sceneArt.append(javelin);

  const kingship = create('mission-loader-kingship');
  kingship.setAttribute('role', 'img');
  kingship.setAttribute('aria-label', 'Vanduul Kingship 战舰');
  const hull = create('mission-loader-kingship-hull');
  hull.innerHTML = '<svg viewBox="0 0 700 360" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round"><path d="m684 177-112-32-55-30-44-62-39 45-53-77-38 82-50-54-18 70-96-36 42 67-197 28 193 28-42 65 94-31 25 81 48-54 44 80 48-70 47 42 36-62 59-30Z" fill="#171521" stroke="#a98aa9" stroke-width="2.2"/><path d="m665 177-155-27-60-24-48-37-37 43-47-56-27 59-40-26-13 47-114 19 119 15 17 45 38-24 34 46 35-54 48 36 30-46 60-19Z" fill="#332333" stroke="#8e718c" stroke-opacity=".9" stroke-width="1.8"/><path d="m82 176 111-10 49-29 57 11 44-26 42 19 45-7 44 24-46 23-49-7-41 21-44-19-53 13-43-25-54 8Z" fill="#201a28" stroke="#c2a1bc" stroke-opacity=".78" stroke-width="1.4"/><path d="m155 163 31-73 24 47m22 0 21-99 28 80m45-39 19-47 25 63m42-9 15-44 25 58m-251 92 29 54 20-44m50 6 20 66 24-57m48 0 22 53 20-64m42-2 23 38 21-55" fill="#251d2c" stroke="#8b708d" stroke-opacity=".75" stroke-width="1.4"/><path d="m234 152 33-20 34 5 28-17 36 12 30-5 35 23-37 21-34-6-31 18-34-16-35 11Z" fill="#493044" stroke="#c49cb3" stroke-opacity=".74" stroke-width="1.4"/><path d="m117 176 92-7m-80 15 87 7m61-51 19 24m32-45 13 28m50-20 13 24m40 7 23-16m-50 38 20-20m-112 32 18-25m-90 15 17-23m155-42 23-15m-48 69 31 9" fill="none" stroke="#c5a0b9" stroke-opacity=".48" stroke-width="1.2"/><g fill="#ff766f" stroke="#ffc0a5" stroke-width=".8"><path d="m187 159 9-3 4 4-8 4Z"/><path d="m278 126 8-3 4 4-8 3Z"/><path d="m358 118 9-2 3 4-8 3Z"/><path d="m441 161 9-2 3 4-8 3Z"/><path d="m321 214 8-2 3 4-8 3Z"/><path d="m512 174 7-2 2 4-7 3Z"/></g><path d="m54 177 48-7-27 8 26 7Z" fill="#f3a285" fill-opacity=".72" stroke="#ffd5b7" stroke-width="1"/></g></svg>';
  kingship.append(hull);
  sceneArt.append(kingship);

  const engine = create('mission-loader-engine');
  const trail = create('mission-loader-torpedo-trail');
  const torpedo = create('mission-loader-torpedo');
  torpedo.setAttribute('aria-hidden', 'true');
  torpedo.innerHTML = '<svg viewBox="0 0 120 48" aria-hidden="true"><path d="M8 18 0 24l8 6 7-6Z" fill="#ff7045" stroke="#ffd797" stroke-width="1.4"/><path d="m9 21-7 3 7 3" fill="#fff4bd"/><path d="M4 24 23 12h46l25 7 18 5-18 5-25 7H23L4 24Z" fill="#a85b28" stroke="#ffe0a1" stroke-width="2" stroke-linejoin="round"/><path d="m26 14 13 10-13 10m20-20 13 10-13 10m20-19 12 9-12 9" fill="none" stroke="#fff0cf" stroke-opacity=".94" stroke-width="1.5"/><path d="M90 19 108 24 90 29" fill="#fff0c4" stroke="#fff" stroke-width="1.4"/><path d="M7 24h-6" stroke="#fff0b0" stroke-width="3" stroke-linecap="round"/></svg>';
  sceneArt.append(engine, trail, torpedo);
  const impact = create('mission-loader-impact-flash');
  sceneArt.append(impact);
  for (let index = 1; index <= 6; index += 1) sceneArt.append(create(`mission-loader-debris d${index}`));

  const compactShip = create('mission-loader-ship');
  compactShip.innerHTML = '<svg viewBox="0 0 120 80" aria-hidden="true"><path d="M7 47 40 28 91 9l22-5-11 22-36 29-31 18-7-17L7 47Z" fill="rgba(122,220,239,.16)" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="m40 28 5 28m20-2-8-22m-39 19 21-5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
  sceneArt.append(compactShip);
  const copy = create('mission-loader-copy');
  copy.append(create('mission-loader-eyebrow', 'MISSION CONTROL · UEE DATABASE'),
    create('mission-loader-message', message), create('mission-loader-detail', detail));
  const percent = create('mission-loader-percent', '0%');
  copy.append(percent);
  loader.append(scene, copy);
  let resizeObserver = null;
  if (compact) {
    const fitSceneArt = () => {
      const { width, height } = scene.getBoundingClientRect();
      if (!width || !height) return;
      const scale = Math.min(width / 1000, height / 270);
      const left = Math.max(0, (width - 1000 * scale) / 2);
      const top = Math.max(0, (height - 270 * scale) / 2);
      sceneArt.style.transform = `translate(${left}px, ${top}px) scale(${scale})`;
    };
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(fitSceneArt);
      resizeObserver.observe(scene);
    }
    requestAnimationFrame(fitSceneArt);
  }
  let animationStopped = false;
  let fastCompletion = false;
  let animationFrame = 0;
  let finishPromise = null;
  const cancelController = new AbortController();
  const animationStartedAt = performance.now();
  const minimumDurationMs = Math.max(0, Number(options.minimumDurationMs) || 0);
  const createRandomSpeedCurve = () => {
    const knotCount = 6;
    const sampleCount = 300;
    const speeds = Array.from({ length: knotCount + 1 }, () => .2 + Math.random() * 2.8);
    const slowIndex = Math.floor(Math.random() * (knotCount + 1));
    const fastIndex = (slowIndex + 1 + Math.floor(Math.random() * knotCount)) % (knotCount + 1);
    speeds[slowIndex] = .025 + Math.random() * .075;
    speeds[fastIndex] = 4 + Math.random() * 2;
    const totals = new Float64Array(sampleCount + 1);
    for (let index = 1; index <= sampleCount; index += 1) {
      const position = ((index - .5) / sampleCount) * knotCount;
      const segment = Math.min(knotCount - 1, Math.floor(position));
      const fraction = position - segment;
      const speed = speeds[segment] + (speeds[segment + 1] - speeds[segment]) * fraction;
      totals[index] = totals[index - 1] + speed;
    }
    const total = totals[sampleCount];
    return (ratio) => {
      const position = Math.max(0, Math.min(1, ratio)) * sampleCount;
      const lower = Math.min(sampleCount - 1, Math.floor(position));
      const fraction = position - lower;
      const value = totals[lower] + (totals[lower + 1] - totals[lower]) * fraction;
      return position >= sampleCount ? 1 : value / total;
    };
  };
  const initialSpeedCurve = createRandomSpeedCurve();
  const completionSpeedCurve = createRandomSpeedCurve();
  const renderProgress = (value) => {
    const progress = Math.max(0, Math.min(100, Number(value) || 0));
    const projectileLeft = 43 + progress * .41;
    torpedo.style.left = `${projectileLeft}%`;
    trail.style.width = `${Math.max(0, projectileLeft - 38)}%`;
    percent.textContent = `${Math.round(progress)}%`;
  };
  const progressFrame = (timestamp) => {
    if (animationStopped) return;
    const elapsed = Math.max(0, timestamp - animationStartedAt);
    let progress;
    if (elapsed < 3000) progress = initialSpeedCurve(elapsed / 3000) * 75;
    else if (elapsed < 4000) progress = 75 + completionSpeedCurve((elapsed - 3000) / 1000) * (fastCompletion ? 25 : 24);
    else progress = fastCompletion ? 100 : 99;
    renderProgress(progress);
    if (elapsed < 4000) animationFrame = requestAnimationFrame(progressFrame);
  };
  const cancel = () => {
    animationStopped = true;
    if (animationFrame) cancelAnimationFrame(animationFrame);
    if (!cancelController.signal.aborted) cancelController.abort();
    resizeObserver?.disconnect();
    loader.setAttribute('aria-busy', 'false');
  };
  const wait = (duration, signal) => new Promise((resolve) => {
    const signals = [signal, cancelController.signal].filter(Boolean);
    if (duration <= 0 || signals.some((item) => item.aborted)) { resolve(); return; }
    let settled = false;
    const complete = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signals.forEach((item) => item.removeEventListener('abort', complete));
      resolve();
    };
    const timer = setTimeout(complete, duration);
    signals.forEach((item) => item.addEventListener('abort', complete, { once: true }));
    if (signals.some((item) => item.aborted)) complete();
  });
  renderProgress(0);
  animationFrame = requestAnimationFrame(progressFrame);
  return {
    element: loader,
    update(nextMessage, nextDetail) {
      copy.querySelector('.mission-loader-message').textContent = nextMessage;
      copy.querySelector('.mission-loader-detail').textContent = nextDetail;
      loader.setAttribute('aria-label', nextMessage);
    },
    cancel,
    finish(signal) {
      if (finishPromise) return finishPromise;
      const elapsed = performance.now() - animationStartedAt;
      fastCompletion = minimumDurationMs > 0 || elapsed < 3000;
      finishPromise = (async () => {
        if (minimumDurationMs > 0) {
          await wait(Math.max(0, minimumDurationMs - 1000 - elapsed), signal);
        } else if (fastCompletion) {
          await wait(Math.max(0, 4000 - elapsed), signal);
        }
        if (signal?.aborted || cancelController.signal.aborted) { cancel(); return; }
        animationStopped = true;
        if (animationFrame) cancelAnimationFrame(animationFrame);
        renderProgress(100);
        readoutState.textContent = 'SCAN COMPLETE  /  RESULTS READY';
        loader.classList.add('mission-impact-active');
        await wait(fastCompletion ? 1000 : 500, signal);
        if (signal?.aborted || cancelController.signal.aborted) { cancel(); return; }
        loader.setAttribute('aria-busy', 'false');
        resizeObserver?.disconnect();
      })();
      return finishPromise;
    },
  };
}

async function translateFilterValue(value, indexes) {
  const text = String(value || '').trim();
  if (!text || !isChineseQuery(text)) return text;
  if (!indexes) return text;
  const prepared = protectText(text, indexes.chinese, false);
  return prepared.restore(prepared.text).slice(0, 80);
}

function isChineseQuery(text) {
  return /[\u3400-\u9fff]/.test(text);
}

function normalizedSearchText(value) {
  return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('en-US').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function editDistanceWithin(left, right, limit) {
  if (Math.abs(left.length - right.length) > limit) return false;
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    const current = [row];
    let minimum = row;
    for (let column = 1; column <= right.length; column += 1) {
      current[column] = Math.min(current[column - 1] + 1, previous[column] + 1,
        previous[column - 1] + (left[row - 1] === right[column - 1] ? 0 : 1));
      minimum = Math.min(minimum, current[column]);
    }
    if (minimum > limit) return false;
    previous = current;
  }
  return previous[right.length] <= limit;
}

function fuzzyWordMatch(word, candidates) {
  return candidates.some((candidate) => {
    if (candidate.includes(word)) return true;
    if (word.length < 5) return false;
    const limit = word.length >= 9 ? 2 : 1;
    return editDistanceWithin(word, candidate, limit);
  });
}

function cjkBigramMatch(query, text) {
  const queryRuns = query.match(/[\u3400-\u9fff]+/g) || [];
  if (!queryRuns.length) return true;
  const textRuns = text.match(/[\u3400-\u9fff]+/g) || [];
  if (!textRuns.length) return false;
  return queryRuns.every((run) => {
    if (textRuns.some((candidate) => candidate.includes(run))) return true;
    if (run.length < 4) return false;
    const queryCharacters = Array.from(run);
    const queryBigrams = Array.from({ length: run.length - 1 }, (_, index) => run.slice(index, index + 2));
    return textRuns.some((candidate) => {
      const availableCharacters = Array.from(candidate);
      const allCharactersPresent = queryCharacters.every((character) => {
        const index = availableCharacters.indexOf(character);
        if (index < 0) return false;
        availableCharacters.splice(index, 1);
        return true;
      });
      if (!allCharactersPresent) return false;
      const candidateBigrams = new Set(Array.from({ length: Math.max(0, candidate.length - 1) }, (_, index) => candidate.slice(index, index + 2)));
      const overlap = new Set(queryBigrams.filter((bigram) => candidateBigrams.has(bigram)));
      return overlap.size >= Math.ceil(queryBigrams.length * .6);
    });
  });
}

function fuzzyTextMatch(query, text) {
  const needle = normalizedSearchText(query);
  const haystack = normalizedSearchText(text);
  if (!needle || !haystack) return false;
  if (haystack.includes(needle)) return true;
  const hasCjk = isChineseQuery(needle);
  if (hasCjk && !cjkBigramMatch(needle, haystack)) return false;
  const wanted = needle.replace(/[\u3400-\u9fff]+/g, ' ').split(/\s+/).filter(Boolean);
  const candidates = haystack.split(/\s+/).filter(Boolean);
  return wanted.every((word) => fuzzyWordMatch(word, candidates));
}

function collectSearchText(value, depth = 0) {
  if (value === null || value === undefined || depth > 4) return [];
  if (typeof value === 'string' || typeof value === 'number') return [String(value)];
  if (Array.isArray(value)) return value.flatMap((item) => collectSearchText(item, depth + 1));
  if (typeof value !== 'object') return [];
  return Object.entries(value)
    .filter(([key]) => !/uuid|^id$|link|url|image|icon|thumbnail/i.test(key))
    .flatMap(([, item]) => collectSearchText(item, depth + 1));
}

function localizedSearchText(values, englishTrie) {
  const localized = values.flatMap((value) => collectSearchText(value)).flatMap((source) => {
    const prepared = protectText(source, englishTrie, true);
    const translated = prepared.restore(prepared.text);
    return translated && translated !== source ? [translated] : [];
  });
  return localized.join(' ');
}

function missionCategory(mission) {
  return missionCategoryValue(mission);
}

function missionCategoryLabel(category) {
  return MISSION_CATEGORY_LABELS.get(categoryKey(category)) || '未分类';
}

function missionGiverMatches(mission, filter) {
  const searchText = [mission.mission_giver, mission.faction?.name, mission.faction?.code]
    .map((value) => asText(value).toLocaleLowerCase('en-US'))
    .filter(Boolean)
    .join(' ');
  return searchText.includes(filter.match);
}

function missionHasBlueprint(mission) {
  return collectSearchText(mission.blueprints).some((value) => value.trim());
}

function missionAuecReward(mission) {
  const currency = asText(mission.reward_currency).trim().toLocaleLowerCase('en-US');
  if (currency !== 'uec' && currency !== 'auec') return null;
  const amount = Number(mission.reward_min);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function missionReputationReward(mission) {
  const values = (Array.isArray(mission.reputation_gained) ? mission.reputation_gained : [])
    .map((entry) => entry?.amount)
    .filter((amount) => amount !== null && amount !== undefined && amount !== '')
    .map(Number)
    .filter((amount) => Number.isFinite(amount) && amount > 0);
  return values.length ? Math.max(...values) : null;
}

function missionMatchesCategorySelection(mission, selection) {
  if (!selection) return true;
  if (selection === 'has:blueprint') return missionHasBlueprint(mission);
  if (selection.startsWith('giver-other:')) {
    const match = selection.slice('giver-other:'.length);
    const filter = MISSION_GIVER_FILTERS.find((item) => item.match === match);
    const childCategories = MISSION_GIVER_CHILD_CATEGORIES[match] || [];
    return Boolean(filter && missionGiverMatches(mission, filter)
      && !childCategories.some((item) => categoryKey(item.name) === categoryKey(missionCategory(mission))));
  }
  if (selection.startsWith('giver:')) {
    const filter = MISSION_GIVER_FILTERS.find((item) => item.key === selection);
    return filter ? missionGiverMatches(mission, filter) : false;
  }
  const expected = selection.startsWith('scope:') ? selection.slice('scope:'.length) : selection;
  return matchesMissionCategory(mission, expected);
}

function missionLegality(mission) {
  if (hasLegalityConflict(mission)) {
    return { label: '合法性冲突', kind: 'conflict', title: '合法性字段不一致，暂不推断合法性。' };
  }
  if (typeof mission.illegal === 'boolean') {
    return mission.illegal
      ? { label: '非法', kind: 'warn', title: '根据源合约字段显示。' }
      : { label: '合法', kind: 'good', title: '根据源合约字段显示。' };
  }
  const label = asText(mission.legality_label).toLocaleLowerCase('en-US');
  if (/illegal|unlawful|criminal/.test(label)) return { label: '非法', kind: 'warn', title: '根据源合约字段显示。' };
  if (/^legal$|lawful/.test(label)) return { label: '合法', kind: 'good', title: '根据源合约字段显示。' };
  return { label: NO_DATA, kind: 'neutral', title: '源数据未提供可确认的合法性字段。' };
}

function categoryTone(category) {
  let hash = 0;
  for (const character of String(category || '').toLocaleLowerCase('en-US')) {
    hash = (hash * 31 + character.charCodeAt(0)) | 0;
  }
  return `tone-${Math.abs(hash) % 5}`;
}

function searchableField(values, englishTrie) {
  const raw = values.flatMap((value) => collectSearchText(value)).filter(Boolean);
  const localized = localizedSearchText(raw, englishTrie);
  return normalizedSearchText([...raw, localized].join(' '));
}

function getMissionSearchIndex(mission, glossary, pretranslation) {
  const translatedTitle = String(pretranslation?.title || '').trim();
  const translatedDescription = String(pretranslation?.description || '').trim();
  const translationKey = `${translatedTitle}\n${translatedDescription}`;
  const cached = missionFilterCache.get(mission);
  if (cached?.translationKey === translationKey) return cached.searchData;
  const locations = getLocationEntries(mission);
  const description = asText(mission.description)
    || String(mission.description_html || '').replace(/<[^>]*>/g, ' ').replace(/&(?:nbsp|amp|lt|gt|quot|#39);/gi, ' ');
  const category = missionCategory(mission);
  const glossaryTitle = exactGlossaryTerm(mission.title, glossary?.english);
  const translatedLocations = locations.map((entry) => exactLocationTerm(entry.name, glossary, entry.isSystem));
  const rewardTerms = [...collectSearchText(mission.reward_items), asText(mission.reward_currency),
    Number.isFinite(Number(mission.reward_min)) ? String(mission.reward_min) : '',
    Number.isFinite(Number(mission.reward_max)) ? String(mission.reward_max) : ''];
  const searchData = {
    queryFields: [
      searchableField([mission.title, mission.search_titles, mission.debug_name, glossaryTitle, translatedTitle], glossary?.english),
      searchableField([mission.mission_giver, mission.faction?.name, mission.faction?.code], glossary?.english),
      searchableField([mission.mission_type, category, missionCategoryLabel(category), mission.reward_scope], glossary?.english),
      // search_locations 是静态快照生成的候选地点池，可能混入该任务不会实际使用的地点。
      // 搜索只使用任务实际关联的系统与地点，避免由候选池造成无关命中。
      searchableField([mission.star_systems, mission.starmap_locations, mission.merged_locations,
        locations.map((entry) => entry.name), translatedLocations], glossary?.english),
      searchableField([description, mission.search_descriptions, translatedDescription], glossary?.english),
      searchableField([mission.blueprints], glossary?.english),
      searchableField(rewardTerms, glossary?.english),
      searchableField([mission.reward_scope, mission.legality_label, mission.hauling_orders, mission.hauling_summary], glossary?.english),
    ].filter(Boolean),
  };
  missionFilterCache.set(mission, { translationKey, searchData });
  return searchData;
}

function missionSearchRelevanceScore(mission, filters, glossary, missionTranslations) {
  const terms = [filters.query, filters.queryOriginal].filter(Boolean);
  if (!terms.length) return 0;
  const searchData = getMissionSearchIndex(mission, glossary, missionTranslations?.[mission.uuid]);
  const weights = [1000, 760, 720, 680, 600, 520, 460, 380];
  let best = 0;
  for (const term of terms) {
    const needle = normalizedSearchText(term);
    if (!needle) continue;
    for (const [index, field] of searchData.queryFields.entries()) {
      if (best >= weights[index] + 100) break;
      if (!fuzzyTextMatch(term, field)) continue;
      const exact = field.includes(needle);
      best = Math.max(best, weights[index] + (exact ? 100 : 0));
    }
  }
  return best || -1;
}

function matchesMissionFilters(mission, filters, glossary, missionTranslations, relevanceScore = null) {
  if (!missionMatchesCategorySelection(mission, filters.category)) return false;
  if (!missionMatchesCategorySelection(mission, filters.categoryType)) return false;
  if (filters.onlyIllegal && missionLegality(mission).kind !== 'warn') return false;
  if (filters.onlyBlueprint && !missionHasBlueprint(mission)) return false;
  if (filters.minAuec > 0) {
    const reward = missionAuecReward(mission);
    if (reward === null || reward < filters.minAuec) return false;
  }
  if (filters.minReputation > 0) {
    const reward = missionReputationReward(mission);
    if (reward === null || reward < filters.minReputation) return false;
  }
  if (filters.maxAuec !== null && filters.maxAuec !== undefined) {
    const reward = missionAuecReward(mission);
    if (reward === null || reward > filters.maxAuec) return false;
  }
  const queryTerms = [filters.query, filters.queryOriginal].filter(Boolean);
  if (queryTerms.length) {
    if (relevanceScore !== null) {
      if (relevanceScore < 0) return false;
    } else {
      const searchData = getMissionSearchIndex(mission, glossary, missionTranslations?.[mission.uuid]);
      if (!queryTerms.some((term) => searchData.queryFields.some((field) => fuzzyTextMatch(term, field)))) return false;
    }
  }
  return true;
}

function hasMissionFilters(filters) {
  return Boolean(filters.query || filters.queryOriginal || filters.category || filters.categoryType || filters.onlyIllegal || filters.onlyBlueprint
    || filters.minAuec > 0 || filters.minReputation > 0
    || filters.maxAuec !== null && filters.maxAuec !== undefined);
}

function loadCachedPayload(cache, page, filters) {
  const key = `${page}\n${JSON.stringify(filters)}`;
  const cached = cache.get(key);
  if (!cached) return null;
  if (Date.now() - cached.cachedAt >= SNAPSHOT_LOCAL_CACHE_TTL) {
    cache.delete(key);
    return null;
  }
  return cached.payload;
}

function saveCachedPayload(cache, page, filters, payload) {
  cache.set(`${page}\n${JSON.stringify(filters)}`, { cachedAt: Date.now(), payload });
}

async function requestPage(page, filters, requestSignal, onProgress, glossary, getAllRecords, onNetwork, missionTranslations) {
  const snapshot = await loadMissionSnapshot(onNetwork);
  if (!hasMissionFilters(filters)) {
    onProgress?.(0, 1);
    const displayPageCount = Math.max(1, Math.ceil(snapshot.total / PAGE_SIZE));
    const currentPage = Math.min(Math.max(1, page), displayPageCount);
    const firstRecord = (currentPage - 1) * PAGE_SIZE;
    const lastRecord = Math.min(firstRecord + PAGE_SIZE, snapshot.total);
    const firstSourcePage = Math.floor(firstRecord / snapshot.pageSize) + 1;
    const lastSourcePage = Math.floor((lastRecord - 1) / snapshot.pageSize) + 1;
    const data = [];
    for (let sourcePage = firstSourcePage; sourcePage <= lastSourcePage; sourcePage += 1) {
      const payload = await loadSnapshotPage(snapshot, sourcePage, requestSignal, onNetwork);
      const sourceStart = (sourcePage - 1) * snapshot.pageSize;
      const from = Math.max(firstRecord, sourceStart) - sourceStart;
      const to = Math.min(lastRecord, sourceStart + payload.data.length) - sourceStart;
      data.push(...payload.data.slice(from, to));
    }
    onProgress?.(1, 1);
    return {
      data,
      meta: { current_page: currentPage, last_page: displayPageCount, total: snapshot.total },
      _updatedAt: snapshot.updatedAt,
      _dataStale: snapshot.stale,
    };
  }

  let missions;
  if (getAllRecords) {
    missions = await getAllRecords(onProgress, onNetwork);
  } else {
    missions = await loadAllSnapshotPages(snapshot, requestSignal, onProgress, onNetwork);
  }
  const matches = missions
    .map((mission, index) => ({
      mission,
      index,
      score: missionSearchRelevanceScore(mission, filters, glossary, missionTranslations),
    }))
    .filter(({ mission, score }) => matchesMissionFilters(mission, filters, glossary, missionTranslations, score))
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .map(({ mission }) => mission);
  const lastPage = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, page), lastPage);
  const start = (currentPage - 1) * PAGE_SIZE;
  return {
    data: matches.slice(start, start + PAGE_SIZE),
    meta: { current_page: currentPage, last_page: lastPage, total: matches.length },
    _updatedAt: snapshot.updatedAt,
    _dataStale: snapshot.stale,
  };
}

export async function openMissionTool(container) {
  const runId = ++runSequence;
  activeLifecycle?.abort();
  activeLifecycle = new AbortController();
  const lifecycleSignal = activeLifecycle.signal;
  const mobileMode = window.matchMedia?.('(max-width: 760px), (pointer: coarse)').matches ?? window.innerWidth <= 760;
  const overlay = document.getElementById('modal-overlay');
  ensureStyles();
  container.closest('.modal-content')?.classList.add('mission-modal');
  overlay?.classList.add('mission-overlay');

  container.innerHTML = `
    <section class="mission-tool" aria-label="任务查询">
      <form id="mission-search-form" class="mission-search" role="search">
        <div class="mission-search-entry">
          <input type="search" name="q" maxlength="80" autocomplete="off" placeholder="模糊搜索任务名、发布者、地点、说明、蓝图和奖励" aria-label="任务搜索">
        </div>
        <div class="mission-search-toggle-list" aria-label="任务属性筛选">
          <label class="mission-search-mode illegal" title="只显示源数据确认标记为非法的任务">
            <span class="mission-search-mode-label">非法任务</span>
            <input type="checkbox" name="onlyIllegal" aria-label="筛选非法任务">
            <span class="mission-search-switch" aria-hidden="true"></span>
          </label>
          <label class="mission-search-mode" title="只显示关联蓝图的任务">
            <span class="mission-search-mode-label">仅含蓝图</span>
            <input type="checkbox" name="onlyBlueprint" aria-label="只显示带蓝图的任务">
            <span class="mission-search-switch" aria-hidden="true"></span>
          </label>
        </div>
        <select class="mission-category-select" name="category" aria-label="任务分类"><option value="">全部分类</option></select>
        <select class="mission-type-select" name="categoryType" aria-label="任务类型"><option value="">全部类型</option></select>
        <button class="mission-action" type="submit">搜索</button>
        <button class="mission-action secondary" type="button" data-action="clear">清除条件</button>
      </form>
      <section class="mission-filter-panel" aria-label="奖励筛选">
        <div class="mission-reward-filters" aria-label="奖励数值筛选">
          <div class="mission-range-filter">
            <div class="mission-range-heading"><span>aUEC 奖励范围</span><span class="mission-range-value"><input class="mission-range-number" type="text" inputmode="numeric" autocomplete="off" maxlength="10" name="minAuec" form="mission-search-form" value="" placeholder="最低不限" aria-label="最低 aUEC 奖励数值"><span data-range-unit="auec">aUEC 起</span><label class="mission-range-cap">至<input type="text" inputmode="numeric" autocomplete="off" maxlength="10" name="maxAuec" form="mission-search-form" value="" placeholder="最高不限" aria-label="最高 aUEC 奖励数值"></label></span></div>
            <input type="range" data-range-slider="auec" min="0" max="5000000" step="1000" value="0" aria-label="拖动选择最低 aUEC 奖励">
            <span class="mission-range-ticks" aria-hidden="true"><span>0</span><span>100万</span><span>200万</span><span>300万</span><span>400万</span><span>500万</span></span>
          </div>
          <div class="mission-range-filter">
            <div class="mission-range-heading"><span>最低声望奖励</span><span class="mission-range-value"><input class="mission-range-number" type="text" inputmode="numeric" autocomplete="off" maxlength="7" name="minReputation" form="mission-search-form" value="" placeholder="不限" aria-label="最低声望奖励数值"><span data-range-unit="reputation">点起</span></span></div>
            <input type="range" data-range-slider="reputation" min="0" max="100000" step="1" value="0" aria-label="拖动选择最低声望奖励">
            <span class="mission-range-ticks" aria-hidden="true"><span>0</span><span>20,000</span><span>40,000</span><span>60,000</span><span>80,000</span><span>100,000</span></span>
          </div>
        </div>
      </section>
      <p class="mission-hint">可按任务名称、说明、发布者、类型、星系和地点搜索，并组合分类与奖励条件。中文优先使用项目预译与专有词表。</p>
      <div class="mission-status" role="status" aria-live="polite">准备读取每日任务快照…</div>
      <div class="mission-results"></div>
      <nav class="mission-pages" aria-label="任务结果分页"></nav>
      <p class="mission-credit">任务目录来自 <a href="https://github.com/StarCitizenWiki/scunpacked-data" target="_blank" rel="noopener noreferrer">SCUnpacked 数据仓库</a>，本站在上游仓库更新后生成静态快照并提交到项目；任务页面读取项目静态预译和术语表，访问过的快照页在浏览器缓存 24 小时。页面不连接游戏账号，也不会接取任务。</p>
    </section>`;

  const form = container.querySelector('.mission-search');
  const input = form.querySelector('input[name="q"]');
  const onlyIllegal = form.querySelector('input[name="onlyIllegal"]');
  const onlyBlueprint = form.querySelector('input[name="onlyBlueprint"]');
  const categorySelect = container.querySelector('[name="category"]');
  const typeSelect = container.querySelector('[name="categoryType"]');
  const auecInput = container.querySelector('input[name="minAuec"]');
  const maxAuecInput = container.querySelector('input[name="maxAuec"]');
  const reputationInput = container.querySelector('input[name="minReputation"]');
  const auecRange = container.querySelector('[data-range-slider="auec"]');
  const reputationRange = container.querySelector('[data-range-slider="reputation"]');
  const auecUnit = container.querySelector('[data-range-unit="auec"]');
  const reputationUnit = container.querySelector('[data-range-unit="reputation"]');
  const status = container.querySelector('.mission-status');
  const results = container.querySelector('.mission-results');
  const pages = container.querySelector('.mission-pages');
  const cancelOnClose = () => cancelMissionTool();
  const readRangeInput = (inputElement, maximum) => {
    const digits = String(inputElement.value || '').replace(/\D/g, '');
    if (!digits) return 0;
    const value = Number(digits);
    return Number.isFinite(value) ? Math.min(maximum, Math.max(0, value)) : maximum;
  };
  const readOptionalNumber = (inputElement, maximum) => {
    const source = String(inputElement?.value || '').replace(/[\s,]/g, '').trim();
    if (!source) return null;
    const number = Number(source);
    return Number.isFinite(number) ? Math.min(maximum, Math.max(0, number)) : null;
  };
  const updateRangeOutputs = () => {
    const auec = Number(auecRange.value);
    const reputation = Number(reputationRange.value);
    auecInput.value = auec > 0 ? formatNumber(auec) : '';
    reputationInput.value = reputation > 0 ? formatNumber(reputation) : '';
    auecUnit.hidden = auec <= 0;
    reputationUnit.hidden = reputation <= 0;
  };
  const syncRangeFromInput = (inputElement, rangeElement) => {
    rangeElement.value = String(readRangeInput(inputElement, Number(rangeElement.max)));
  };
  let categoryOptionsVersion;
  let categoryGroups = [];
  let availableGivers = [];
  const addCountedOption = (select, label, value, count) => {
    const suffix = Number.isInteger(count) ? `　${formatNumber(count)}` : '';
    select.append(new Option(`${label}${suffix}`, value));
  };
  const updateTypeOptions = () => {
    const selectedGroup = categorySelect.value;
    const selectedType = typeSelect.value;
    typeSelect.replaceChildren(new Option('全部类型', ''));
    if (selectedGroup.startsWith('giver:')) {
      const match = selectedGroup.slice('giver:'.length);
      const filter = availableGivers.find((item) => item.match === match);
      const categoryCounts = new Map((missionSnapshotCache?.categoryCounts || [])
        .map((entry) => [categoryKey(entry.name), Number(entry.count) || 0]));
      let childCount = 0;
      for (const child of MISSION_GIVER_CHILD_CATEGORIES[match] || []) {
        const count = categoryCounts.get(categoryKey(child.name)) || 0;
        if (count > 0) addCountedOption(typeSelect, child.label, `scope:${child.name}`, count);
        childCount += count;
      }
      const remainingCount = Math.max(0, Number(filter?.count || 0) - childCount);
      if (remainingCount > 0) addCountedOption(typeSelect, '其他', `giver-other:${match}`, remainingCount);
    } else {
      for (const group of categoryGroups) {
        if (selectedGroup && selectedGroup !== `group:${group.key}`) continue;
        for (const option of group.categories) {
          const label = selectedGroup ? option.label : `${group.label} · ${option.label}`;
          addCountedOption(typeSelect, label, `scope:${option.name}`, option.count);
        }
        for (const subgroup of group.subgroups) {
          const subgroupCount = subgroup.categories.reduce((sum, option) => sum + (option.count || 0), 0);
          const subgroupLabel = selectedGroup ? subgroup.label : `${group.label} · ${subgroup.label}`;
          addCountedOption(typeSelect, `${subgroupLabel}（全部）`, `family:${subgroup.key}`, subgroupCount);
          for (const option of subgroup.categories) {
            const label = selectedGroup
              ? `${subgroup.label} · ${option.label}`
              : `${group.label} · ${subgroup.label} / ${option.label}`;
            addCountedOption(typeSelect, label, `scope:${option.name}`, option.count);
          }
        }
      }
    }
    if ([...typeSelect.options].some((option) => option.value === selectedType)) typeSelect.value = selectedType;
  };
  const updateCategoryOptions = (snapshot) => {
    const version = snapshot ? JSON.stringify([snapshot.snapshotId, snapshot.categoryCounts, snapshot.giverCounts]) : '';
    if (categoryOptionsVersion === version) return;
    categoryOptionsVersion = version;
    const selected = categorySelect.value;
    categoryGroups = snapshot ? missionCategoryGroups(snapshot.categoryCounts) : [];
    availableGivers = snapshot?.giverCounts ? MISSION_GIVER_FILTERS
        .map((filter) => ({ ...filter, count: snapshot.giverCounts[filter.match] }))
        .filter((filter) => Number(filter.count) > 0) : [];
    categorySelect.replaceChildren(new Option('全部分类', ''));
    for (const group of categoryGroups) addCountedOption(categorySelect, group.label, `group:${group.key}`, group.count);
    for (const filter of availableGivers) addCountedOption(categorySelect, filter.label, filter.key, Number(filter.count));
    if ([...categorySelect.options].some((option) => option.value === selected)) categorySelect.value = selected;
    else categorySelect.value = '';
    updateTypeOptions();
  };
  updateCategoryOptions(missionSnapshotCache);
  categorySelect.addEventListener('change', () => {
    typeSelect.value = '';
    updateTypeOptions();
    form.requestSubmit();
  });
  typeSelect.addEventListener('change', () => form.requestSubmit());
  onlyIllegal.addEventListener('change', () => form.requestSubmit());
  onlyBlueprint.addEventListener('change', () => form.requestSubmit());
  for (const [range, inputElement] of [[auecRange, auecInput], [reputationRange, reputationInput]]) {
    range.addEventListener('input', updateRangeOutputs);
    range.addEventListener('change', () => form.requestSubmit());
    inputElement.addEventListener('input', () => {
      syncRangeFromInput(inputElement, range);
      const unit = range === auecRange ? auecUnit : reputationUnit;
      unit.hidden = readRangeInput(inputElement, Number(range.max)) <= 0;
    });
    inputElement.addEventListener('blur', () => {
      const value = readRangeInput(inputElement, Number(range.max));
      inputElement.value = value > 0 ? formatNumber(value) : '';
      const unit = range === auecRange ? auecUnit : reputationUnit;
      unit.hidden = value <= 0;
    });
  }
  updateRangeOutputs();
  document.getElementById('modal-close-btn')?.addEventListener('click', cancelOnClose, { signal: lifecycleSignal });
  overlay?.addEventListener('click', (event) => {
    if (event.target === overlay) cancelOnClose();
  }, { signal: lifecycleSignal });
  const cache = new Map();
  let requestSerial = 0;
  let activePage = 1;
  let activeFilters = emptyMissionFilters();
  let initialLoadAnimationPlayed = false;
  let activeFilterSummary = '';
  let activeEntries = [];
  let activeRequestController = null;
  let initialLoadAnimation = null;
  let glossaryIndexes = null;
  let missionTranslations = null;
  let allMissionRecords = null;
  let allMissionRecordsSnapshotId = '';
  let allMissionRecordsCachedAt = 0;
  let allMissionRecordsTask = null;
  let allMissionRecordsTaskSnapshotId = '';
  const allMissionProgressListeners = new Set();
  const allMissionNetworkListeners = new Set();

  const glossaryTask = loadTermIndexes().then((indexes) => {
    glossaryIndexes = indexes;
    return indexes;
  }).catch(() => null);
  const missionTranslationsTask = loadMissionTranslations().then((translations) => {
    missionTranslations = translations;
    return translations;
  });
  const missionLocationTranslationsTask = loadMissionLocationTranslations().then((translations) => {
    missionLocationTranslations = translations;
    return translations;
  });
  const isCurrentRun = () => runId === runSequence && container.contains(status);

  async function getAllMissionRecords(onProgress, onNetwork) {
    const listener = (loaded, total) => onProgress?.(loaded, total);
    const networkListener = (request) => onNetwork?.(request);
    allMissionProgressListeners.add(listener);
    allMissionNetworkListeners.add(networkListener);
    try {
      const snapshot = await loadMissionSnapshot((request) => {
        for (const listener of allMissionNetworkListeners) listener(request);
      });
      const recordsCacheFresh = Date.now() - allMissionRecordsCachedAt < SNAPSHOT_LOCAL_CACHE_TTL;
      if (allMissionRecords && allMissionRecordsSnapshotId === snapshot.snapshotId && recordsCacheFresh) return allMissionRecords;
      if (allMissionRecordsSnapshotId !== snapshot.snapshotId || !recordsCacheFresh) allMissionRecords = null;
      if (allMissionRecordsTask && allMissionRecordsTaskSnapshotId !== snapshot.snapshotId) {
        allMissionRecordsTask = null;
        allMissionRecordsTaskSnapshotId = '';
      }
      if (!allMissionRecordsTask) {
        const task = loadAllSnapshotPages(snapshot, lifecycleSignal, (loaded, total) => {
          for (const listener of allMissionProgressListeners) listener(loaded, total);
        }, (request) => {
          for (const listener of allMissionNetworkListeners) listener(request);
        }).then((records) => {
          if (allMissionRecordsTask === task) {
            allMissionRecords = records;
            allMissionRecordsSnapshotId = snapshot.snapshotId;
            allMissionRecordsCachedAt = Math.min(...snapshot.pageFetchedAt.values());
          }
          return records;
        }).finally(() => {
          if (allMissionRecordsTask === task) {
            allMissionRecordsTask = null;
            allMissionRecordsTaskSnapshotId = '';
          }
        });
        allMissionRecordsTask = task;
        allMissionRecordsTaskSnapshotId = snapshot.snapshotId;
      }
      return await allMissionRecordsTask;
    } finally {
      allMissionProgressListeners.delete(listener);
      allMissionNetworkListeners.delete(networkListener);
    }
  }

  function updatePagination(meta) {
    pages.replaceChildren();
    if (meta.total === 0) return;
    const lastPage = Math.max(1, meta.last_page);
    const controls = mobileMode ? [
      { label: '«', title: '跳到第一页', ariaLabel: '跳到第一页', target: 1, disabled: meta.current_page <= 1 },
      { label: '‹', title: '上一页', ariaLabel: '上一页', target: meta.current_page - 1, disabled: meta.current_page <= 1 },
      { label: `第 ${meta.current_page} / ${lastPage} 页 · 共 ${formatNumber(meta.total)} 项`, target: null },
      { label: '›', title: '下一页', ariaLabel: '下一页', target: meta.current_page + 1, disabled: meta.current_page >= lastPage },
      { label: '»', title: '跳到最后一页', ariaLabel: '跳到最后一页', target: lastPage, disabled: meta.current_page >= lastPage },
    ] : [
      { label: '« 首页', title: '跳到第一页', ariaLabel: '跳到第一页', target: 1, disabled: meta.current_page <= 1 },
      { label: '‹ 上一页', title: '上一页', ariaLabel: '上一页', target: meta.current_page - 1, disabled: meta.current_page <= 1 },
      { label: `第 ${meta.current_page} / ${lastPage} 页 · 共 ${formatNumber(meta.total)} 项`, target: null },
      { label: '下一页 ›', title: '下一页', ariaLabel: '下一页', target: meta.current_page + 1, disabled: meta.current_page >= lastPage },
      { label: '末页 »', title: '跳到最后一页', ariaLabel: '跳到最后一页', target: lastPage, disabled: meta.current_page >= lastPage },
    ];
    for (const control of controls) {
      if (control.target === null) {
        pages.append(node('span', 'mission-page-indicator', control.label));
        continue;
      }
      const button = node('button', 'mission-page-button', control.label);
      button.type = 'button';
      button.title = control.title;
      button.setAttribute('aria-label', control.ariaLabel);
      button.disabled = Boolean(control.disabled);
      button.addEventListener('click', () => void loadPage(control.target, activeFilters, activeFilterSummary));
      pages.append(button);
    }
  }

  async function renderPayload(payload, page, filters, filterSummary, serial) {
    if (!isCurrentRun() || serial !== requestSerial) return;
    updateCategoryOptions(missionSnapshotCache);
    const [indexes, translations, locationTranslations] = await Promise.all([
      glossaryTask, missionTranslationsTask, missionLocationTranslationsTask,
    ]);
    if (!isCurrentRun() || serial !== requestSerial) return;
    if (indexes) glossaryIndexes = indexes;
    if (translations) missionTranslations = translations;
    if (locationTranslations) missionLocationTranslations = locationTranslations;
    activePage = page;
    activeFilters = filters;
    activeFilterSummary = filterSummary;
    results.replaceChildren();
    activeEntries = payload.data.map((mission) => {
      const entry = createTaskCard(mission, glossaryIndexes || { english: Object.create(null) }, missionTranslations);
      results.append(entry.card);
      if (glossaryIndexes) protectKnownTerms(entry.card, glossaryIndexes);
      return entry;
    });
    for (const entry of activeEntries) {
      entry.head.addEventListener('click', () => {
        const before = new Map(activeEntries.map((item) => [item.card, item.card.getBoundingClientRect()]));
        const expanding = !entry.card.classList.contains('is-expanded');
        if (expanding) {
          for (const other of activeEntries) {
            if (other === entry) continue;
            other.card.classList.remove('is-expanded');
            other.head.setAttribute('aria-expanded', 'false');
            other.expand.setAttribute('aria-hidden', 'true');
            other.expand.inert = true;
          }
        }
        entry.card.classList.toggle('is-expanded', expanding);
        entry.head.setAttribute('aria-expanded', String(expanding));
        entry.expand.setAttribute('aria-hidden', String(!expanding));
        entry.expand.inert = !expanding;
        requestAnimationFrame(() => {
          if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
          for (const item of activeEntries) {
            const from = before.get(item.card);
            if (!from || !item.card.isConnected || typeof item.card.animate !== 'function') continue;
            const to = item.card.getBoundingClientRect();
            const dx = from.left - to.left;
            const dy = from.top - to.top;
            const scaleX = to.width ? from.width / to.width : 1;
            if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(scaleX - 1) < .01) continue;
            item.card.animate([
              { transform: `translate(${dx}px, ${dy}px) scaleX(${scaleX})`, transformOrigin: 'top left' },
              { transform: 'translate(0, 0) scaleX(1)', transformOrigin: 'top left' },
            ], { duration: 420, easing: 'cubic-bezier(.2,.75,.25,1)' });
          }
        });
      }, { signal: lifecycleSignal });
    }
    if (!activeEntries.length) {
      results.append(node('div', 'mission-empty', hasMissionFilters(filters) ? '没有找到符合条件的任务，可以调整关键词或筛选条件。' : '当前没有可显示的任务。'));
    }

    const updatedTime = payload._updatedAt
      ? new Date(payload._updatedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
      : '时间未知';
    const staleText = payload._dataStale ? ' · 暂用上次成功读取的快照' : '';
    const queryText = filterSummary ? ` · 筛选：${filterSummary}` : '';
    const pageCount = Math.max(1, payload.meta.last_page);
    setStatus(status, `共 ${formatNumber(payload.meta.total)} 项${queryText} · 第 ${payload.meta.current_page}/${pageCount} 页 · 每页 ${PAGE_SIZE} 条 · 数据更新于 ${updatedTime}${staleText}`);
    updatePagination(payload.meta);

    for (const entry of activeEntries) {
      entry.originalButton.title = entry.state.hasPretranslatedDescription
        ? '切换任务名称和任务说明的中文译文与英文原文。'
        : '此任务尚无项目预译，当前显示英文原文。';
    }
    setStatus(status, `共 ${formatNumber(payload.meta.total)} 项${queryText} · 第 ${payload.meta.current_page}/${pageCount} 页 · 每页 ${PAGE_SIZE} 条 · 数据更新于 ${updatedTime}${staleText}${missionTranslations ? ' · 标题与说明使用项目预译和术语表' : ' · 项目预译暂不可用'}`, missionTranslations ? '' : 'warn');
  }

  async function loadPage(page, filters = activeFilters, filterSummary = activeFilterSummary) {
    const serial = ++requestSerial;
    activeRequestController?.abort();
    activeRequestController = null;
    initialLoadAnimation?.cancel();
    initialLoadAnimation = null;
    const cleanFilters = {
      query: String(filters.query || '').trim().slice(0, 80),
      queryOriginal: String(filters.queryOriginal || '').trim().slice(0, 80),
      category: String(filters.category || '').trim(),
      categoryType: String(filters.categoryType || '').trim(),
      onlyIllegal: Boolean(filters.onlyIllegal),
      onlyBlueprint: Boolean(filters.onlyBlueprint),
      minAuec: Math.max(0, Number(filters.minAuec) || 0),
      minReputation: Math.max(0, Number(filters.minReputation) || 0),
      maxAuec: filters.maxAuec === null || filters.maxAuec === undefined || filters.maxAuec === ''
        ? null : Math.min(5_000_000, Math.max(0, Number(filters.maxAuec) || 0)),
    };
    const filtered = hasMissionFilters(cleanFilters);
    let loading = null;
    if (!initialLoadAnimationPlayed) {
      initialLoadAnimationPlayed = true;
      loading = createMissionLoader('正在建立任务档案连接', '正在读取第一批任务数据并整理筛选结果…', false, { minimumDurationMs: 5000 });
      initialLoadAnimation = loading;
      results.replaceChildren(loading.element);
    }
    const saved = loadCachedPayload(cache, page, cleanFilters);
    if (saved) {
      setStatus(status, '使用本机已读取的任务数据…');
      if (loading) {
        loading.update('任务数据已就绪 · 正在整理结果', '正在读取浏览器本地缓存…');
        await loading.finish(lifecycleSignal);
        loading.cancel();
        if (initialLoadAnimation === loading) initialLoadAnimation = null;
      }
      await renderPayload(saved, page, cleanFilters, filterSummary, serial);
      return;
    }

    const loadingTitle = filtered ? '正在扫描任务档案' : `正在载入第 ${page} 页任务`;
    const showNetworkLoader = (request) => {
      if (!isCurrentRun() || serial !== requestSerial) return;
      const detail = request.kind === 'page'
        ? `浏览器缓存缺少第 ${request.page} 页，正在从${SNAPSHOT_SOURCE_LABEL}读取…`
        : `浏览器缓存缺少快照索引，正在从${SNAPSHOT_SOURCE_LABEL}读取…`;
      if (!loading) {
        loading = createMissionLoader(loadingTitle, detail);
        results.replaceChildren(loading.element);
      } else {
        loading.update(loadingTitle, detail);
      }
      setStatus(status, detail);
    };
    if (!loading) results.replaceChildren();
    pages.replaceChildren();
    setStatus(status, filtered
      ? `正在检查本机 24 小时缓存并准备筛选${filterSummary ? `（${filterSummary}）` : ''}…`
      : `正在检查本机 24 小时缓存中的第 ${page} 页…`);
    const controller = new AbortController();
    activeRequestController = controller;
    const abortOnClose = () => controller.abort();
    lifecycleSignal.addEventListener('abort', abortOnClose, { once: true });
    try {
      const [loadedIndexes, loadedLocationTranslations] = await Promise.all([glossaryTask, missionLocationTranslationsTask]);
      const indexes = glossaryIndexes || loadedIndexes;
      if (loadedLocationTranslations) missionLocationTranslations = loadedLocationTranslations;
      const hasChineseFilter = [cleanFilters.query, cleanFilters.queryOriginal].some(isChineseQuery);
      const translationsForSearch = hasChineseFilter
        ? (missionTranslations || await missionTranslationsTask)
        : missionTranslations;
      const payload = await requestPage(page, cleanFilters, controller.signal, (loaded, total) => {
        if (isCurrentRun() && serial === requestSerial) {
          const detail = filtered
            ? `读取任务快照 ${loaded}/${total} 页；筛选完成后仍按每页 ${PAGE_SIZE} 条展示…`
            : `读取任务快照 ${loaded}/${total}…`;
          if (loading) loading.update(loadingTitle, detail);
          setStatus(status, loading ? detail : `正在读取本机缓存 ${loaded}/${total} 页…`);
        }
      }, indexes, getAllMissionRecords, showNetworkLoader, translationsForSearch);
      if (!isCurrentRun() || serial !== requestSerial) return;
      if (loading) {
        loading.update('任务数据已就绪 · 正在整理结果', `正在完成读取并展开 ${payload.data.length} 条任务记录…`);
        await loading.finish(controller.signal);
      } else {
        setStatus(status, '本机缓存读取完成，正在整理结果…');
      }
      if (!isCurrentRun() || serial !== requestSerial) return;
      saveCachedPayload(cache, page, cleanFilters, payload);
      await renderPayload(payload, page, cleanFilters, filterSummary, serial);
    } catch (error) {
      if (!isCurrentRun() || serial !== requestSerial) return;
      results.replaceChildren(node('div', 'mission-empty', error.name === 'AbortError' ? '任务查询超时，请稍后重试。' : error.message));
      pages.replaceChildren();
      setStatus(status, '任务列表暂时无法载入。', 'error');
    } finally {
      loading?.cancel();
      if (initialLoadAnimation === loading) initialLoadAnimation = null;
      lifecycleSignal.removeEventListener('abort', abortOnClose);
      if (activeRequestController === controller) activeRequestController = null;
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const rawTerm = input.value.trim().slice(0, 80);
    const rawFilters = {
      query: rawTerm,
      category: categorySelect.value,
      categoryType: typeSelect.value,
      onlyIllegal: onlyIllegal.checked,
      onlyBlueprint: onlyBlueprint.checked,
      minAuec: readRangeInput(auecInput, Number(auecRange.max)),
      minReputation: readRangeInput(reputationInput, Number(reputationRange.max)),
      maxAuec: readOptionalNumber(maxAuecInput, 5_000_000),
    };
    if (rawFilters.maxAuec !== null && rawFilters.minAuec > rawFilters.maxAuec) {
      setStatus(status, '最高 aUEC 奖励不能低于最低奖励。', 'warn');
      return;
    }
    const shortTerm = rawFilters.query && rawFilters.query.length < 2 ? rawFilters.query : '';
    if (shortTerm) {
      results.replaceChildren(node('div', 'mission-empty', '搜索词至少输入 2 个字符；也可以只选择任务分类或类型。'));
      pages.replaceChildren();
      setStatus(status, '搜索词至少输入 2 个字符；也可以只选择任务分类或类型。', 'warn');
      return;
    }
    if (!hasMissionFilters(rawFilters)) {
      await loadPage(1, emptyMissionFilters(), '');
      return;
    }

    const hasChinese = isChineseQuery(rawFilters.query);
    const indexes = glossaryIndexes || await glossaryTask;
    if (hasChinese) setStatus(status, '正在使用项目预译和术语表整理中文检索词…');
    if (hasChinese) await (missionTranslations || missionTranslationsTask);
    if (!isCurrentRun()) return;
    const filters = {
      query: await translateFilterValue(rawFilters.query, indexes),
      queryOriginal: isChineseQuery(rawFilters.query) ? rawFilters.query : '',
      category: rawFilters.category,
      categoryType: rawFilters.categoryType,
      onlyIllegal: rawFilters.onlyIllegal,
      onlyBlueprint: rawFilters.onlyBlueprint,
      minAuec: rawFilters.minAuec,
      minReputation: rawFilters.minReputation,
      maxAuec: rawFilters.maxAuec,
    };
    if (!isCurrentRun()) return;
    const labels = [];
    if (rawFilters.query) labels.push(`关键词“${rawFilters.query}”`);
    if (rawFilters.category) labels.push(`分类“${categorySelect.selectedOptions[0]?.textContent || rawFilters.category}”`);
    if (rawFilters.categoryType) labels.push(`类型“${typeSelect.selectedOptions[0]?.textContent || rawFilters.categoryType}”`);
    if (rawFilters.onlyIllegal) labels.push('非法任务');
    if (rawFilters.onlyBlueprint) labels.push('仅含蓝图');
    if (rawFilters.minAuec > 0) labels.push(`最低奖励 ${formatNumber(rawFilters.minAuec)} aUEC`);
    if (rawFilters.maxAuec !== null) labels.push(`最高奖励 ${formatNumber(rawFilters.maxAuec)} aUEC`);
    if (rawFilters.minReputation > 0) labels.push(`最低声望 ${formatNumber(rawFilters.minReputation)} 点`);
    await loadPage(1, filters, labels.join('、'));
  });

  container.querySelector('[data-action="clear"]')?.addEventListener('click', () => {
    input.value = '';
    onlyIllegal.checked = false;
    onlyBlueprint.checked = false;
    categorySelect.value = '';
    typeSelect.value = '';
    updateTypeOptions();
    maxAuecInput.value = '';
    auecRange.value = '0';
    reputationRange.value = '0';
    updateRangeOutputs();
    void loadPage(1, emptyMissionFilters(), '');
  });

  await loadPage(1, emptyMissionFilters(), '');
}

function emptyMissionFilters() {
  return {
    query: '', queryOriginal: '', category: '', categoryType: '', onlyIllegal: false, onlyBlueprint: false, minAuec: 0, minReputation: 0,
    maxAuec: null,
  };
}

export function cancelMissionTool() {
  runSequence += 1;
  activeLifecycle?.abort();
  activeLifecycle = null;
  document.getElementById('modal-overlay')?.classList.remove('mission-overlay');
  document.querySelector('#modal-overlay .modal-content')?.classList.remove('mission-modal');
}
