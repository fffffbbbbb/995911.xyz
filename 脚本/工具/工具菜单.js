import { openCitizenTool } from './公民查询.js?v=loading-animation-7';
import { cancelMissionTool, openMissionTool } from './任务查询.js?v=mission-query-53';
import { cancelBlueprintTool, openBlueprintTool } from './蓝图查询.js?v=blueprint-query-30';
import { openExchangeRateTool } from './汇率查询.js?v=live-snapshot-10';
import { openToolModal } from './弹窗.js?v=4b362bf-111';
import { openErrorCodeLookup, openWebsiteLookup, openMerchantReportLookup } from './内容查询.js?v=error-bank-full-20261220-2';
import { cancelExecutiveHangarTool, openExecutiveHangarTool } from './行政机库.js?v=avif-assets-1';
import { cancelCargoTool, openCargoTool } from './货舱网格.js?v=cargo-cache-4';
import { openMerchantCalculator } from './奸商计算器.js?v=merchant-2';
import { cancelStarMapTool, openStarMapTool } from './星图新版入口.js?v=starmap-v2-site-20';
import { cancelShipQueryTool, openShipQueryTool } from './舰船查询.js?v=ship-query-3';
import { cancelItemLookupTool, openItemLookupTool } from './物品查询.js?v=item-query-8';
import { setToolMessage } from '../公共/接口请求.js?v=loading-animation-7';

const toolTitles = {
    errors: '常见错误码查询',
    websites: '常用网站查询',
    'merchant-reports': '交易避雷表',
    exchange: '汇率查询',
    invoice: '发票下载器',
    'merchant-calculator': '奸商计算器',
    citizen: '玩家查询',
    missions: '任务查询',
    blueprints: '蓝图查询',
    cargo: '货物网格',
    starmap: '星际星图',
    ships: '舰船信息查询',
    items: '物品查询',
    'executive-hangar': '行政机库',
};

const invoiceContent = '<div style="text-align:center;padding:30px 16px;">'
    + '<div style="font-size:48px;margin-bottom:10px;">📄</div>'
    + '<div style="color:#FFC107;font-size:18px;font-weight:bold;margin-bottom:12px;">星际公民账单发票下载器</div>'
    + '<div style="color:rgba(255,255,255,0.7);font-size:14px;margin-bottom:20px;line-height:1.6;">点击下方按钮下载发票 PDF<br>解压密码: <strong style="color:#FFC107;">Tkz02</strong></div>'
    + '<a href="https://wwaor.lanzout.com/iGYZt3pdsira" target="_blank" rel="noopener" style="display:inline-block;background:linear-gradient(135deg,#4CAF50,#45a049);color:#fff;font-size:18px;font-weight:bold;padding:14px 40px;border-radius:8px;text-decoration:none;box-shadow:0 4px 12px rgba(76,175,80,0.3);">⬇ 下载发票</a>'
    + '<div style="color:rgba(255,255,255,0.3);font-size:11px;margin-top:14px;">文件来自蓝奏云</div></div>';

export function initToolMenu() {
    document.querySelectorAll('#right-sidebar .tool-item, .modal-tool-list .modal-tool-item, .portal-tool-card[data-tool]').forEach((item) => {
        item.addEventListener('click', () => {
            const tool = item.dataset.tool;
            cancelMissionTool();
            cancelExecutiveHangarTool();
            cancelCargoTool();
            cancelStarMapTool();
            cancelShipQueryTool();
            cancelItemLookupTool();
            cancelBlueprintTool();
            document.querySelector('#modal-overlay .modal-content')?.classList.remove('mission-modal');
            document.querySelector('#modal-overlay .modal-content')?.classList.remove('executive-hangar-modal');
            document.querySelector('#modal-overlay .modal-content')?.classList.remove('blueprint-sample-modal');
            document.querySelector('#modal-overlay .modal-content')?.classList.remove('blueprint-query-modal');
            document.querySelector('#modal-overlay .modal-content')?.classList.remove('merchant-calc-modal');
            document.querySelector('#modal-overlay .modal-content')?.classList.remove('starmap-modal');
            document.querySelector('#modal-overlay .modal-content')?.classList.remove('starmap-v2-modal');
            document.querySelector('#modal-overlay .modal-content')?.classList.remove('ship-query-modal');
            document.querySelector('#modal-overlay .modal-content')?.classList.remove('item-query-modal');
            const body = openToolModal(toolTitles[tool] || '工具箱', '');
            if (!body) return;

            if (tool === 'errors') {
                openErrorCodeLookup(body);
                return;
            }
            if (tool === 'websites') {
                openWebsiteLookup(body);
                return;
            }
            if (tool === 'merchant-reports') {
                openMerchantReportLookup(body);
                return;
            }
            if (tool === 'missions') {
                openMissionTool(body);
                return;
            }
            if (tool === 'blueprints') {
                openBlueprintTool(body);
                return;
            }
            if (tool === 'cargo') { openCargoTool(body); return; }
            if (tool === 'starmap') { void openStarMapTool(body); return; }
            if (tool === 'ships') { openShipQueryTool(body); return; }
            if (tool === 'items') { openItemLookupTool(body); return; }
            if (tool === 'executive-hangar') {
                openExecutiveHangarTool(body);
                return;
            }
            if (tool === 'invoice') {
                body.innerHTML = invoiceContent;
                return;
            }
            if (tool === 'merchant-calculator') {
                openMerchantCalculator(body);
                return;
            }
            if (tool === 'exchange') openExchangeRateTool(body);
            else if (tool === 'citizen') openCitizenTool(body);
            else setToolMessage(body, 'tool-error', '未找到此工具');
        });
    });
}
