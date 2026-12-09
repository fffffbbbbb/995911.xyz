// 注册与资格包模拟共同使用的图标、商品卡片和表单片段
export const LOGO =
    '<svg class="sim-logo" viewBox="0 0 132 44" aria-hidden="true">' +
    '<text x="0" y="35" font-family="Arial Black, Arial, sans-serif" font-size="36" font-style="italic" ' +
      'font-weight="900" fill="#ffffff" letter-spacing="0.5">RSI</text>' +
    '<g fill="#f0a91c">' +
      '<rect x="86" y="4" width="34" height="6" transform="skewX(-20)"/>' +
      '<rect x="82" y="18" width="38" height="6" transform="skewX(-20)"/>' +
      '<rect x="78" y="32" width="42" height="6" transform="skewX(-20)"/>' +
    '</g>' +
    '<text x="122" y="12" font-family="Arial, sans-serif" font-size="10" fill="#c9d6e4">&#174;</text>' +
    '</svg>';

  // Google 四色 G
  export const GOOGLE_ICON =
    '<svg class="sim-oauth-svg" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/>' +
    '<path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/>' +
    '<path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/>' +
    '<path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"/>' +
    '</svg>';

  // Twitch 紫色图标
  export const TWITCH_ICON =
    '<svg class="sim-oauth-svg" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path fill="#9146FF" d="M2.15 0 .75 3.72v16.5h5.8V24h3.5l3.15-3.78h4.9L24 14.4V0H2.15zm19.6 13.2-3.15 3.15h-5.6L10.9 19.5v-3.15H5.25V2.25h16.5V13.2z"/>' +
    '<path fill="#fff" d="M17.3 5.9h-1.8v6h1.8v-6zm-4.9 0H10.6v6h1.8v-6z"/>' +
    '</svg>';

export const CART_ICON =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7.2 18.2a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8Zm9.6 0a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8ZM2.4 2.6h2.5l.7 3.1h14.6l-2.4 8.1a1.8 1.8 0 0 1-1.7 1.3H7.4a1.8 1.8 0 0 1-1.7-1.3L3.6 5.4 3 2.9 2.4 2.6Z"/></svg>';

  // 卡片「飞船图」：渐变底 + 俯视剪影（纯 SVG 示意，不使用官网原图）
  export const SHIP_ART =
    '<svg class="sim-card-svg" viewBox="0 0 200 92" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
      '<path fill="rgba(214,234,252,.9)" d="M100 8 L112 34 L188 50 L188 58 L112 58 L104 84 L96 84 L88 58 L12 58 L12 50 L88 34 Z"/>' +
      '<path fill="rgba(150,196,240,.45)" d="M100 88 L108 58 L92 58 Z"/>' +
      '<path fill="rgba(130,190,245,.6)" d="M100 20 L107 40 L93 40 Z"/>' +
      '<circle cx="86" cy="70" r="3.4" fill="rgba(120,205,255,.95)"/>' +
      '<circle cx="114" cy="70" r="3.4" fill="rgba(120,205,255,.95)"/>' +
    '</svg>';

  // 商店列表的 8 个包（价格与标签按官网常见排布，Citizen Starter Pack = 45 USD 最便宜）
  export const PACKAGES = [
    { key: 1, name: "Dualist 'Pirate Week' Starter P...", price: '$60.00', tags: ['Game Packages', 'Warbond', 'Bonus Item'], hue: 12 },
    { key: 2, name: "Privateer 'Pirate Week' Starter...", price: '$100.00', tags: ['Game Packages', 'Warbond', 'Bonus Item'], hue: 330 },
    { key: 3, name: 'Citizen Starter Pack', price: '$45.00', tags: ['Game Packages'], hue: 205 },
    { key: 4, name: 'Seeker Starter Pack', price: '$60.00', tags: ['Game Packages'], hue: 195 },
    { key: 5, name: 'Generalist Starter Pack', price: '$60.00', tags: ['Game Packages'], hue: 28 },
    { key: 6, name: 'Miner Starter Pack', price: '$75.00', tags: ['Game Packages'], hue: 20 },
    { key: 7, name: 'Hauler Starter Pack', price: '$80.00', tags: ['Game Packages'], hue: 210 },
    { key: 8, name: 'Outsider Starter Pack', price: '$65.00', tags: ['Game Packages'], hue: 250 }
  ];

  export function pkgCard(p) {
    var tags = '';
    for (var i = 0; i < p.tags.length; i++) {
      var t = p.tags[i];
      var cls = 'sim-tag';
      if (t === 'Warbond') cls += ' sim-tag-wb';
      if (t === 'Bonus Item') cls += ' sim-tag-bonus';
      tags += '<span class="' + cls + '">' + t + '</span>';
    }
    return '<article class="sim-card' + (p.key === 3 ? ' best' : '') + '" id="sim-pkg-' + p.key + '">' +
        '<div class="sim-card-img" style="--hue:' + p.hue + '">' + SHIP_ART +
          (p.key === 3 ? '<span class="sim-card-off" id="sim-off-badge">-10% 节日价 $40.50</span>' : '') +
          (p.key === 1 ? '<span class="sim-card-lti" id="sim-lti-badge">LTI 永久保险</span>' : '') +
        '</div>' +
        '<div class="sim-card-tags">' + tags + '</div>' +
        '<div class="sim-card-body">' +
          '<div class="sim-card-title">' + p.name + '</div>' +
          '<div class="sim-card-foot">' +
            '<span class="sim-card-price">' + p.price + ' USD</span>' +
            '<button type="button" class="sim-card-cart" id="sim-cart-' + p.key + '" aria-label="加入购物车">' + CART_ICON + '</button>' +
          '</div>' +
        '</div>' +
      '</article>';
  }

export function addrField(label, id, value) {
    return '<label class="sim-addr-field"><span>' + label + '</span>' +
      '<input class="sim-addr-input" id="' + id + '" type="text" value="" placeholder="' + value + '" disabled></label>';
  }
