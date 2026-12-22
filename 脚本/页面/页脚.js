// 首页与教程页共用页脚，保留既有免责声明并展示舰队招募信息。
export function appendSiteFooter(container) {
    if (!container) return;

    const footer = document.createElement('footer');
    footer.className = 'site-footer';
    footer.innerHTML = `
        <div class="sf-layout">
            <section class="sf-legal-column" aria-label="免责声明与商标声明">
                <div class="sf-badge">
                    <img src="/社区徽标.avif" alt="Made by the Community" loading="lazy">
                    <div class="sf-badge-text">
                        <b>MADE BY THE COMMUNITY</b>
                        <span>由社区制作 · 本网站为非官方《星际公民》粉丝网站</span>
                        <em>This is an unofficial Star Citizen Fan Site.</em>
                    </div>
                </div>
                <div class="sf-section">
                    <span class="sf-label">免责声明 / Disclaimer</span>
                    <p class="sf-en">This is an unofficial Star Citizen fan site, not affiliated with the Cloud Imperium group of companies. All content on this site not authored by its host or users are property of their respective owners.</p>
                    <p class="sf-cn">本网站为非官方《星际公民》粉丝网站，与 Cloud Imperium 集团旗下公司无任何关联；除站长与用户原创内容外，本站其余内容版权归各自所有者所有。</p>
                </div>
                <div class="sf-section">
                    <span class="sf-label">商标声明 / Trademarks</span>
                    <p class="sf-en">Star Citizen®, Roberts Space Industries® and Cloud Imperium® are registered trademarks of Cloud Imperium Rights LLC.</p>
                    <p class="sf-cn">Star Citizen®、Roberts Space Industries® 与 Cloud Imperium® 是 Cloud Imperium Rights LLC 的注册商标。</p>
                </div>
                <div class="sf-official-link">
                    <span class="sf-label">官方入口 / Official Site</span>
                    <a href="https://robertsspaceindustries.com" target="_blank" rel="noopener noreferrer">robertsspaceindustries.com ↗</a>
                </div>
            </section>

            <aside class="sf-fleet-column" aria-label="讨口子神教舰队招募">
                <div class="sf-fleet-copy">
                    <span class="sf-fleet-eyebrow">站长所在舰队 · 社区招募中</span>
                    <h2>讨口子神教</h2>
                    <p class="sf-fleet-subtitle">RSI 官方组织档案：讨口子神教-Begger Gang</p>
                    <div class="sf-fleet-badges">
                        <span>RSI 组织编号 <b>517</b></span>
                        <span>QQ群 <b>853719849</b></span>
                    </div>
                    <div class="sf-fleet-actions">
                        <a class="sf-fleet-official" href="https://robertsspaceindustries.com/en/orgs/517" target="_blank" rel="noopener noreferrer">查看舰队官网档案 ↗</a>
                        <a class="sf-fleet-join" href="https://qm.qq.com/q/WAH28EGcEK" target="_blank" rel="noopener noreferrer">快速加入 QQ 群 ↗</a>
                    </div>
                    <p class="sf-fleet-note">玩家自建交流组织，与 RSI 官方无关；加入前请核对群名。</p>
                </div>
                <a class="sf-fleet-qr" href="https://qm.qq.com/q/WAH28EGcEK" target="_blank" rel="noopener noreferrer" aria-label="打开讨口子神教 QQ 群邀请">
                    <img src="/图片/舰队/讨口子神教群邀请.svg" alt="讨口子神教 QQ 群二维码" loading="lazy">
                    <span>扫码加入社区</span>
                </a>
            </aside>
        </div>`;

    container.appendChild(footer);
}
