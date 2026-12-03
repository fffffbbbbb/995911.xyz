// 生成网站页脚中的社区标识、免责声明和官方入口
export function appendSiteFooter(container) {
// 页面页脚：Fankit 合规声明区（官方标识 + 免责声明 + 商标声明 + 官网入口）
        // 顶部不放任何声明条，避免干扰浏览；此处字号、间距按"清晰可读、不拥挤"规划
        const siteFooter = document.createElement('footer');
        siteFooter.className = 'site-footer';
        siteFooter.innerHTML =
            // ① 官方「Made by the Community」标识
            '<div class="sf-badge">' +
                '<img src="mtbc-badge.png" alt="Made by the Community">' +
                '<div class="sf-badge-text">' +
                    '<b>MADE BY THE COMMUNITY</b>' +
                    '<span>由社区制作 · 本网站为非官方《星际公民》粉丝网站</span>' +
                    '<em>This is an unofficial Star Citizen Fan Site.</em>' +
                '</div>' +
            '</div>' +
            // ② 免责声明（官方要求原文，中英对照）
            '<div class="sf-section">' +
                '<span class="sf-label">免责声明 / Disclaimer</span>' +
                '<p class="sf-en" id="site-notice">This is an unofficial Star Citizen fan site, not affiliated with the Cloud Imperium group of companies. All content on this site not authored by its host or users are property of their respective owners.</p>' +
                '<p class="sf-cn">本网站为非官方《星际公民》粉丝网站，与 Cloud Imperium 集团旗下公司无任何关联；除站长与用户原创内容外，本站其余内容版权归各自所有者所有。</p>' +
            '</div>' +
            // ③ 商标声明
            '<div class="sf-section">' +
                '<span class="sf-label">商标声明 / Trademarks</span>' +
                '<p class="sf-en">Star Citizen&#174;, Roberts Space Industries&#174; and Cloud Imperium&#174; are registered trademarks of Cloud Imperium Rights LLC.</p>' +
                '<p class="sf-cn">Star Citizen&#174;、Roberts Space Industries&#174; 与 Cloud Imperium&#174; 是 Cloud Imperium Rights LLC 的注册商标。</p>' +
            '</div>' +
            // ④ 官方入口（政策要求：必须提供官网链接）
            '<div class="sf-section sf-link">' +
                '<span class="sf-label">官方入口 / Official Site</span>' +
                '<a href="https://robertsspaceindustries.com" target="_blank" rel="noopener">robertsspaceindustries.com &#8599;</a>' +
            '</div>';
        container.appendChild(siteFooter);
}
