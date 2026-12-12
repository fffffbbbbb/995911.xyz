import { fetchWithTimeout, finishToolLoading, setToolMessage } from '../公共/接口请求.js?v=loading-animation-6';

export function openCitizenTool(container) {
    container.innerHTML = `
        <div style="padding:20px 0;text-align:center;">
            <div style="font-size:42px;margin-bottom:12px;">👤</div>
            <div style="color:#fff;font-size:18px;font-weight:600;margin-bottom:16px;font-family:var(--font-display);letter-spacing:1px;">RSI 公民档案查询</div>
            <div style="display:flex;gap:10px;max-width:420px;margin:0 auto;">
                <input type="text" id="citizen-handle" placeholder="输入玩家ID" style="flex:1;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);color:#fff;padding:12px 16px;border-radius:8px;font-size:15px;outline:none;transition:border-color 0.3s;">
                <button id="citizen-search-btn" style="background:linear-gradient(135deg,#4CAF50,#00d4ff);color:#fff;border:none;padding:12px 24px;border-radius:8px;font-size:15px;font-weight:600;cursor:pointer;transition:transform 0.2s,box-shadow 0.2s;white-space:nowrap;">查询</button>
            </div>
            <div style="color:rgba(255,255,255,0.3);font-size:12px;margin-top:10px;">不区分大小写，每分钟限制查询6次</div>
        </div>
        <div id="citizen-result" style="display:none;"></div>
    `;

    const input = container.querySelector('#citizen-handle');
    const button = container.querySelector('#citizen-search-btn');
    const result = container.querySelector('#citizen-result');
    input.addEventListener('input', () => {
        input.style.borderColor = input.value ? 'rgba(0,212,255,0.3)' : 'rgba(255,255,255,0.1)';
    });
    input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') button.click();
    });
    button.addEventListener('mouseover', () => { button.style.transform = 'scale(1.05)'; });
    button.addEventListener('mouseout', () => { button.style.transform = 'scale(1)'; });
    button.addEventListener('click', async () => {
        const handle = input.value.trim();
        if (!handle) { input.style.borderColor = '#f44336'; input.focus(); return; }

        const now = Date.now();
        if (!window._citizenRateLimit) window._citizenRateLimit = [];
        window._citizenRateLimit = window._citizenRateLimit.filter((time) => now - time < 60000);
        if (window._citizenRateLimit.length >= 6) {
            result.style.display = 'block';
            setToolMessage(result, 'tool-error', '⏱ 查询过于频繁，请稍后再试（每分钟限制6次）');
            return;
        }
        window._citizenRateLimit.push(now);
        input.style.borderColor = 'rgba(0,212,255,0.3)';
        result.style.display = 'block';
        const loading = setToolMessage(result, 'tool-loading', '🔍 正在查询 ' + handle + '…');
        try {
            if (location.protocol === 'file:') throw new Error('请部署后使用');
            const response = await fetchWithTimeout('/api/citizen?handle=' + encodeURIComponent(handle), {}, 15000);
            if (!response.ok) {
                const error = await response.json().catch(() => ({}));
                throw new Error(error.error || ('请求失败: ' + response.status));
            }
            const html = await response.text();
            const citizenData = parseCitizenHtml(html, handle);
            const isStale = response.headers.get('X-Data-Stale') === '1';
            await finishToolLoading(result, loading, () => renderCitizenCard(citizenData, result, isStale));
        } catch (error) {
            setToolMessage(result, 'tool-error', '[错误] ' + error.message, loading);
        }
    });
}function parseCitizenHtml(html, fallbackHandle) {
        const data = {
            name: '', handle: fallbackHandle, rank: '',
            organization: '', sid: '', orgRank: '',
            enlisted: '', fluency: '', bio: '', ueeRecord: '',
            avatarUrl: '', orgLogoUrl: '',
            profileUrl: 'https://robertsspaceindustries.com/en/citizens/' + encodeURIComponent(fallbackHandle)
        };

        // 过滤掉非舰队名的通用后缀
        const nonOrgSuffixes = ['Roberts Space Industries', 'Follow the development of Star Citizen and Squadron 42'];

        // 1. 从 <title> 解析（注意 title 可能跨多行）
        const tm = html.match(/<title>([\s\S]*?)<\/title>/i);
        if (tm) {
            const t = tm[1].replace(/\s+/g, ' ').trim();
            const parts = t.split(' - ').filter(p => !nonOrgSuffixes.includes(p.trim()));
            const namePart = parts[0] || '';
            if (namePart.includes('|')) {
                const np = namePart.split('|');
                data.name = np[0]?.trim() || '';
                data.handle = np[1]?.trim() || fallbackHandle;
            } else {
                data.name = namePart.trim();
            }
            if (parts.length >= 2) {
                const sidMatch = parts[1]?.match(/^(\d+)\s*\(([^)]*)\)/);
                if (sidMatch) {
                    data.sid = sidMatch[1];
                    data.orgRank = sidMatch[2];
                } else {
                    data.organization = parts[1].trim();
                    if (parts.length >= 3) {
                        const sm = parts[2].match(/^(\d+)\s*\(([^)]*)\)/);
                        if (sm) { data.sid = sm[1]; data.orgRank = sm[2]; }
                    }
                }
            }
        }

        // 辅助：提取 <span class="label">xxx</span> 后的 <strong class="value">yyy</strong>
        function extractValue(label, tag) {
            tag = tag || 'strong';
            const esc = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const re = new RegExp('<span[^>]*class="label[^"]*"[^>]*>' + esc + '</span>\\s*<' + tag + '[^>]*>([\\s\\S]*?)<\\/' + tag + '>', 'i');
            const m = html.match(re);
            return m ? m[1].trim() : '';
        }

        // 2. 名称 — Profile 区 .info 内第一个 <strong class="value">
        const pInfo = html.match(/class="info[^>]*">([\s\S]*?)<\/div>\s*<\/div>\s*<\/div>/i);
        if (pInfo) {
            const nMatch = pInfo[1].match(/<strong[^>]*class="value"[^>]*>([^<]+)<\/strong>/);
            if (nMatch) data.name = nMatch[1].trim();
        }

        // 3. Handle name
        const hv = extractValue('Handle name');
        if (hv) data.handle = hv;

        // 4. 军衔 — Profile .info 区 <span class="value">xxx</span>
        const pInfo2 = html.match(/class="info[^>]*">([\s\S]*?)<\/div>\s*<\/div>\s*<\/div>/i);
        if (pInfo2) {
            const rM = pInfo2[1].match(/<span[^>]*class="value"[^>]*>([^<]+)<\/span>/i);
            if (rM) data.rank = rM[1].trim();
        }

        // 5. 舰队名
        const oM = html.match(/Main\s*organization[\s\S]*?<a[^>]*class="value[^"]*"[^>]*>([^<]*)<\/a>/i);
        if (oM) data.organization = oM[1].trim();
        // 过滤掉误抓的非舰队文本
        const junkPatterns = ['Roberts Space Industries', 'Follow the development', 'Star Citizen and Squadron 42'];
        if (junkPatterns.some(p => data.organization.includes(p))) data.organization = '';

        // 6. SID
        const sv = extractValue('Spectrum Identification (SID)') || extractValue('Spectrum Identification');
        if (sv) data.sid = sv;

        // 7. 舰队职位
        const ov = extractValue('Organization rank');
        if (ov) data.orgRank = ov;

        // 8. 注册日期
        const ev = extractValue('Enlisted');
        if (ev) data.enlisted = ev;

        // 9. 语言
        const fv = extractValue('Fluency');
        if (fv) data.fluency = fv;

        // 10. Bio — <div class="entry bio"> 下的 <div class="value">
        const bM = html.match(/<div[^>]*class="entry\s+bio[^>]*>[\s\S]*?<div[^>]*class="value"[^>]*>([\s\S]*?)<\/div>/i);
        if (bM) data.bio = bM[1].replace(/<br\s*\/?>/gi, '\n').trim();

        // 11. UEE Citizen Record
        const uv = extractValue('UEE Citizen Record');
        if (uv) data.ueeRecord = uv;

        // 12. 头像
        const thumbSection = html.match(/class="profile[^>]*>[\s\S]*?<div[^>]*class="thumb"[^>]*>([\s\S]*?)<\/div>/i);
        if (thumbSection) {
            const imgMatch = thumbSection[1].match(/<img[^>]*src="([^"]+)"[^>]*>/i);
            if (imgMatch) {
                const src = imgMatch[1];
                data.avatarUrl = src.startsWith('http') ? src : 'https://robertsspaceindustries.com' + src;
            }
        }

        // 13. 舰队头像
        const orgSection = html.match(/class="main-org[^>]*>[\s\S]*?<div[^>]*class="thumb"[^>]*>([\s\S]*?)<\/div>/i);
        if (orgSection) {
            const imgMatch = orgSection[1].match(/<img[^>]*src="([^"]+)"[^>]*>/i);
            if (imgMatch) {
                const src = imgMatch[1];
                data.orgLogoUrl = src.startsWith('http') ? src : 'https://robertsspaceindustries.com' + src;
            }
        }

        return data;
    }

    function renderCitizenCard(data, container, isStale = false) {
        const rankColors = {
            'Grand Admiral':'#FFD700', 'Admiral':'#FF6B35', 'Vice Admiral':'#FF6B35',
            'Rear Admiral':'#FF6B35', 'Commodore':'#0088CC',
            'Captain':'#0088CC', 'Commander':'#0088CC',
            'Lieutenant Commander':'#00AA44', 'Lieutenant':'#00AA44',
            'Marshal':'#8B5CF6', 'Commander Marshal':'#8B5CF6', 'Deputy Marshal':'#8B5CF6',
            'General':'#FF4444', 'Colonel':'#FF4444', 'Major':'#FF4444',
        };
        const rc = rankColors[data.rank] || 'var(--accent-cyan)';
        const no = '<span style="color:rgba(255,255,255,0.25);">无</span>';
        const isCyan = rc === 'var(--accent-cyan)';
        const hexRc = isCyan ? '#00d4ff' : rc;

        // 头像 — 用全息光环包围
        var avatarHtml = '<div class="holo-avatar-ring" style="width:60px;height:60px;display:flex;align-items:center;justify-content:center;flex-shrink:0;"><div style="width:54px;height:54px;border-radius:50%;background:linear-gradient(135deg,' + hexRc + '66,rgba(0,212,255,0.15));display:flex;align-items:center;justify-content:center;font-size:26px;overflow:hidden;">👤</div></div>';
        if (data.avatarUrl) {
            avatarHtml = '<div class="holo-avatar-ring" style="width:60px;height:60px;display:flex;align-items:center;justify-content:center;flex-shrink:0;"><img src="' + escHtml(data.avatarUrl) + '" style="width:54px;height:54px;border-radius:50%;object-fit:cover;display:block;" onerror="this.outerHTML=\'<div style=\\\'width:54px;height:54px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:26px;\\\'>👤</div>\'"></div>';
        }

        // 舰队头像
        var orgLogoHtml = '';
        if (data.orgLogoUrl) {
            orgLogoHtml = '<img src="' + escHtml(data.orgLogoUrl) + '" style="width:22px;height:22px;border-radius:4px;object-fit:contain;vertical-align:middle;margin-right:6px;" onerror="this.style.display=\'none\'">';
        }

        // 构建网格单元格
        function cell(label, value) {
            var v = value || no;
            return '<div class="holo-grid-cell" style="background:rgba(255,255,255,0.03);border-radius:10px;padding:12px;border:1px solid rgba(255,255,255,0.05);"><div style="color:rgba(255,255,255,0.55);font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:1px;font-family:var(--font-display);margin-bottom:5px;">' + label + '</div><div style="color:#ffffff;font-size:15px;font-weight:600;">' + v + '</div></div>';
        }

        var bioHtml = '';
        if (data.bio) {
            bioHtml = '<div class="holo-grid-cell" style="margin-top:12px;background:rgba(255,255,255,0.03);border-radius:10px;padding:12px;border:1px solid rgba(255,255,255,0.05);"><div style="color:rgba(255,255,255,0.55);font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:1px;font-family:var(--font-display);margin-bottom:5px;">简介</div><div style="color:rgba(255,255,255,0.8);font-size:14px;font-weight:500;line-height:1.6;">' + escHtml(data.bio) + '</div></div>';
        }

        container.className = '';
        var cardId = 'holo-card-' + Date.now();
        container.innerHTML = (isStale ? '<div role="status" style="margin:10px 0;padding:10px 14px;border-left:3px solid #f0ad4e;background:rgba(240,173,78,0.08);color:#ffd58a;">RSI 接口暂时不可用，当前显示缓存档案。</div>' : '')
            + '<div id="' + cardId + '" class="holo-card card-3d" style="perspective:800px;background:linear-gradient(145deg,rgba(10,14,26,0.85),rgba(15,21,40,0.9));border:1px solid rgba(0,212,255,0.15);border-radius:18px;padding:0;margin-top:12px;box-shadow:0 0 30px rgba(0,212,255,0.04),inset 0 0 30px rgba(0,212,255,0.02);">'
            // 四角装饰
            + '<div class="holo-corner" style="top:6px;left:6px;border-top:2px solid rgba(0,212,255,0.2);border-left:2px solid rgba(0,212,255,0.2);border-radius:4px 0 0 0;"></div>'
            + '<div class="holo-corner" style="top:6px;right:6px;border-top:2px solid rgba(0,212,255,0.2);border-right:2px solid rgba(0,212,255,0.2);border-radius:0 4px 0 0;"></div>'
            + '<div class="holo-corner" style="bottom:6px;left:6px;border-bottom:2px solid rgba(0,212,255,0.2);border-left:2px solid rgba(0,212,255,0.2);border-radius:0 0 0 4px;"></div>'
            + '<div class="holo-corner" style="bottom:6px;right:6px;border-bottom:2px solid rgba(0,212,255,0.2);border-right:2px solid rgba(0,212,255,0.2);border-radius:0 0 4px 0;"></div>'
            // 顶部装饰条
            + '<div style="height:3px;background:linear-gradient(90deg,transparent,' + hexRc + '44,transparent);border-radius:18px 18px 0 0;"></div>'
            // 头部
            + '<div style="display:flex;align-items:center;gap:16px;padding:20px 24px 14px;border-bottom:1px solid rgba(0,212,255,0.06);">'
                + '<div style="position:relative;flex-shrink:0;">'
                    + avatarHtml
                + '</div>'
                + '<div style="flex:1;min-width:0;">'
                    + '<div style="display:flex;align-items:center;gap:8px;">'
                        + '<span style="color:#ffffff;font-size:21px;font-weight:700;font-family:var(--font-display);letter-spacing:0.5px;">' + escHtml(data.name) + '</span>'
                        + '<span style="color:rgba(0,212,255,0.3);font-size:16px;font-weight:300;font-family:var(--font-display);">//</span>'
                    + '</div>'
                    + '<div style="color:rgba(255,255,255,0.35);font-size:12px;margin-top:1px;font-family:var(--font-mono);">@' + escHtml(data.handle) + '  <span style="color:rgba(255,255,255,0.12);">|</span>  <span style="color:rgba(0,212,255,0.3);font-size:10px;">CITIZEN DOSSIER</span></div>'
                + '</div>'
                + '<div style="text-align:right;flex-shrink:0;">'
                    + '<div style="color:rgba(255,255,255,0.35);font-size:10px;text-transform:uppercase;letter-spacing:1px;font-family:var(--font-display);margin-bottom:3px;">头衔</div>'
                    + '<div class="holo-badge" style="color:' + hexRc + ';font-size:13px;font-weight:600;">' + escHtml(data.rank) + '</div>'
                + '</div>'
            + '</div>'
            // 信息体
            + '<div style="padding:16px 24px 20px;">'
                + '<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;">'
                    + '<span class="holo-pulse-dot"></span>'
                    + '<span style="color:rgba(255,255,255,0.25);font-size:10px;text-transform:uppercase;letter-spacing:2px;font-family:var(--font-display);">公民档案数据</span>'
                    + '<div style="flex:1;height:1px;background:linear-gradient(90deg,rgba(0,212,255,0.1),transparent);"></div>'
                + '</div>'
                + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">'
                    + cell('舰队', orgLogoHtml + (data.organization ? escHtml(data.organization) : ''))
                    + cell('SID', data.sid || no)
                    + cell('舰队职位', data.orgRank || no)
                    + cell('注册日期', data.enlisted || no)
                    + cell('语言', data.fluency || no)
                    + cell('UEE 编号', data.ueeRecord || no)
                + '</div>'
                + '<div class="holo-divider"></div>'
                + bioHtml
                // 底部链接
                + '<div style="margin-top:16px;text-align:center;">'
                    + '<a href="' + escHtml(data.profileUrl) + '" target="_blank" style="display:inline-block;background:rgba(0,212,255,0.06);color:var(--accent-cyan);border:1px solid rgba(0,212,255,0.12);border-radius:8px;padding:8px 22px;font-size:12px;text-decoration:none;font-weight:500;transition:all 0.2s;font-family:var(--font-display);letter-spacing:1px;" onmouseover="this.style.background=\'rgba(0,212,255,0.15)\';this.style.borderColor=\'rgba(0,212,255,0.3)\'" onmouseout="this.style.background=\'rgba(0,212,255,0.06)\';this.style.borderColor=\'rgba(0,212,255,0.12)\'">'
                        + '◈ 查看 RSI 原始档案 ◈'
                    + '</a>'
                + '</div>'
                + '<div style="color:rgba(255,255,255,0.2);font-size:9px;text-align:center;margin-top:12px;font-family:var(--font-mono);letter-spacing:0.5px;">// DATA SOURCE: ROBERTS SPACE INDUSTRIES //</div>'
            + '</div>'
        + '</div>';

        // 3D 悬浮倾斜效果
        setTimeout(function() {
            var el = document.getElementById(cardId);
            if (!el) return;
            el.addEventListener('mousemove', function(e) {
                var rect = el.getBoundingClientRect();
                var x = e.clientX - rect.left;
                var y = e.clientY - rect.top;
                var cx = rect.width / 2;
                var cy = rect.height / 2;
                var rx = ((y - cy) / cy) * -6;
                var ry = ((x - cx) / cx) * 6;
                el.style.transform = 'rotateX(' + rx.toFixed(1) + 'deg) rotateY(' + ry.toFixed(1) + 'deg) translateZ(8px)';
                el.style.boxShadow = (ry > 0 ? (-ry * 2) : (ry * -2)) + 'px ' + (rx > 0 ? (rx * 2) : (rx * -2)) + 'px 30px rgba(0,212,255,0.06), 0 0 30px rgba(0,212,255,0.04), inset 0 0 30px rgba(0,212,255,0.02)';
            });
            el.addEventListener('mouseleave', function() {
                el.style.transform = 'rotateX(0deg) rotateY(0deg) translateZ(0px)';
                el.style.boxShadow = '0 0 30px rgba(0,212,255,0.04), inset 0 0 30px rgba(0,212,255,0.02)';
            });
        }, 50);
    }

    function escHtml(str) {
        if (!str) return '-';
        const d = document.createElement('div');
        d.textContent = str;
        return d.innerHTML;
    }
