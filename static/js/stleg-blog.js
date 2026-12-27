(() => {
  'use strict';
  const root = document.getElementById('stleg-blog');
  if (!root) return;

  const $ = (s, e = root) => e.querySelector(s);
  const $$ = (s, e = root) => Array.from(e.querySelectorAll(s));
  const DATA = JSON.parse($('#stleg-data').textContent);
  const tipEl = $('#sl-tip');

  let lang = 'en';
  let copy = null;
  let spyObs = null;
  const tr = (zh, en) => (lang === 'en' ? en : zh);

  const fmt = (n, d = 3) => (+n).toFixed(d).replace(/^-0(\.0+)?$/, '0$1').replace('-', '−');
  const signed = (n, d = 4) => (Number((+n).toFixed(d)) > 0 ? '+' : '') + fmt(n, d);
  const fmtInt = n => Math.round(n).toLocaleString('en-US');

  const isDark = () => document.documentElement.getAttribute('data-theme') === 'dark';
  const pal = () => isDark() ? {
    bg: '#202226', surface: '#272A30', grid: '#343841', axis: '#747E8C',
    ink: '#D4D7DC', strong: '#F0F2F5', muted: '#9AA2AD',
    blue: '#7D9EC7', blueDeep: '#A5C3E8', blueTint: 'rgba(125,158,199,0.14)',
    rose: '#D98484', roseDeep: '#EBB4BD', roseTint: 'rgba(217,132,132,0.15)',
    lav: '#B29AC8', lavDeep: '#D2C3E5', lavTint: 'rgba(178,154,200,0.14)',
    stone: '#9AA2AD',
  } : {
    bg: '#FFFFFF', surface: '#F7F9FC', grid: '#E6EAF2', axis: '#7E8794',
    ink: '#454B52', strong: '#23282D', muted: '#767E86',
    blue: '#5A7FAE', blueDeep: '#4A688A', blueTint: 'rgba(90,127,174,0.095)',
    rose: '#CA6F6F', roseDeep: '#965C66', roseTint: 'rgba(202,111,111,0.095)',
    lav: '#9078A8', lavDeep: '#6E5887', lavTint: 'rgba(144,120,168,0.095)',
    stone: '#6B747E',
  };

  const state = {
    mechanism: { k: 4, swapped: false, s: 0.42 },
    proxy: { group: 'block', narrowView: 'late' },
    matrix: { view: 'heatmap', scale: 'all' },
    reality: { tab: 'inversion', scale: 'S2' },
    cost: { tab: 'pareto', scale: 'S2', metric: 'ms' },
  };

  const NAV_ITEMS = [
    ['question', '01', '缘起', 'Idea'],
    ['method', '02', '具体做法', 'Method'],
    ['proxy', '03', '短训信号', 'Short Runs'],
    ['results', '04', '全量结果', 'Full Scale'],
    ['diagnostics', '05', '反证与开销', 'Checks & Cost'],
    ['takeaways', '06', '几点结论', 'Takeaways'],
  ];
  const nowID = id => id + (lang === 'en' ? '-en' : '');

  /* ==================== Tooltips & DOM Helpers ==================== */
  function showTip(ev, title, rows) {
    if (!tipEl) return;
    tipEl.innerHTML = `<div class="tt-h">${title}</div>` + rows.map(([k, v]) =>
      `<div class="tt-r"><span class="tt-k">${k}</span><span class="tt-v">${v}</span></div>`
    ).join('');
    tipEl.style.opacity = '1';
    moveTip(ev);
  }
  function moveTip(ev) {
    if (!tipEl || !ev || ev.clientX == null) return;
    const pad = 14, w = tipEl.offsetWidth || 220, h = tipEl.offsetHeight || 110;
    const x = ev.clientX + pad + w > window.innerWidth ? ev.clientX - w - pad : ev.clientX + pad;
    const y = ev.clientY + pad + h > window.innerHeight ? ev.clientY - h - pad : ev.clientY + pad;
    tipEl.style.left = Math.max(8, x) + 'px';
    tipEl.style.top = Math.max(8, y) + 'px';
  }
  function hideTip() { if (tipEl) tipEl.style.opacity = '0'; }

  function bindTip(el, title, rows) {
    el.style.cursor = 'pointer';
    el.addEventListener('mouseenter', ev => showTip(ev, title, rows));
    el.addEventListener('mousemove', moveTip);
    el.addEventListener('mouseleave', hideTip);
  }

  const seg = (fig, key, items, current, cls = '') =>
    `<div class="sl-seg ${cls}" role="group">${items.map(x => {
      const [v, t] = Array.isArray(x) ? x : [x, x];
      return `<button type="button" data-fig="${fig}" data-key="${key}" data-val="${v}" aria-pressed="${String(v) === String(current)}">${t}</button>`;
    }).join('')}</div>`;

  const card = (tag, tagCls, title, sub, controls, body) => `
    <article class="sl-card">
      <div class="sl-card-head">
        <div class="sl-card-title-wrap">
          <span class="sl-tag ${tagCls}">${tag}</span>
          <h4>${title}</h4>
          ${sub ? `<p class="sl-card-sub">${sub}</p>` : ''}
        </div>
        ${controls ? `<div class="sl-controls">${controls}</div>` : ''}
      </div>
      <div class="sl-card-body">${body}</div>
    </article>`;

  const svgEl = (tag, attrs, text) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, String(v));
    if (text != null) n.textContent = text;
    return n;
  };
  const haloText = (attrs, text, halo, width = 3.5) => svgEl('text', {
    'paint-order': 'stroke fill',
    stroke: halo || pal().bg,
    'stroke-width': width,
    'stroke-linejoin': 'round',
    'stroke-linecap': 'round',
    ...attrs,
  }, text);

  function addArrow(svg, id, color) {
    let defs = svg.querySelector('defs');
    if (!defs) { defs = svgEl('defs'); svg.appendChild(defs); }
    const mk = svgEl('marker', { id, viewBox: '0 0 10 10', refX: '7', refY: '5', markerWidth: '6.5', markerHeight: '6.5', orient: 'auto-start-reverse' });
    mk.appendChild(svgEl('path', { d: 'M 1 1.5 L 8.5 5 L 1 8.5 z', fill: color }));
    defs.appendChild(mk);
  }
  const diamond = (cx, cy, r) => `M${cx},${cy - r} L${cx + r},${cy} L${cx},${cy + r} L${cx - r},${cy} Z`;

  /* ==================== Figure 1: Mechanism Explorer ==================== */
  function renderMechanism(host) {
    const st = state.mechanism;
    const controls = [
      seg('mechanism', 'k', [
        [2, tr('k=2 (a, b)', 'k=2 (a, b)')],
        [4, tr('k=4 (2L 块)', 'k=4 (2L block)')],
        [8, tr('k=8 (4L 块)', 'k=8 (4L block)')],
      ], st.k),
      `<button type="button" class="sl-btn ${st.swapped ? 'active' : ''}" data-fig="mechanism" data-key="swapped" data-val="flip">${st.swapped ? tr('已调换顺序 (L → −L)', 'Order Swapped (L → −L)') : tr('⇄ 调换前后子层', '⇄ Swap Early ↔ Late')}</button>`,
    ].join('');

    const body = `
      <div class="sl-mech-grid">
        <div class="sl-panel">
          <div class="sl-panel-title">
            <span>${tr('块内线性趋势权重', 'Intra-Block Linear Trend Weights')}</span>
            <span class="mono">wᵢ = 2i − k − 1</span>
          </div>
          <div class="sl-svg-host" data-role="weights-svg"></div>
        </div>
        <div class="sl-panel">
          <div class="sl-panel-title">
            <span>${tr('去投影与等范数旋转', 'Orthogonal Split & Norm-Preserving Turn')}</span>
            <span class="mono">Y = √(1−ηs²)·S + s·R</span>
          </div>
          <div class="sl-svg-host" data-role="geom-svg"></div>
        </div>
      </div>
      <div class="sl-slider-bar">
        <label>
          <span>${tr('当前 token 门控 s', 'Token gate s')}</span>
          <input type="range" min="-0.65" max="0.65" step="0.01" value="${st.s}" data-fig="mechanism" data-key="s">
        </label>
        <button type="button" class="sl-btn" data-fig="mechanism" data-key="s" data-val="0">${tr('回到初始值 (s = 0)', 'Reset to Init (s = 0)')}</button>
        <div class="sl-readout" data-role="mech-readout"></div>
      </div>
      <p class="sl-caption">${tr(
        '左图是每个子层在一阶趋势 Lₖ 里分到的权重：靠前的取负、靠后的取正。点「调换前后子层」，原来的和 S 纹丝不动，但趋势 L 和正交分量 R 直接反号。右图是写回可见槽时的旋转：s = 0（初始化 q₀ = 0）时，Y 和原生 Block 的和 S 完全重合。',
        'Left: weights in the linear trend Lₖ (negative for earlier sublayers, positive for later ones). Clicking "Swap Early ↔ Late" leaves the Block sum S unchanged while flipping L and its orthogonal residual R to −R. Right: norm-preserving turn in the (S, R) plane; at s = 0 (zero-initialized q₀), Y collapses bit-for-bit back to plain Block AttnRes.'
      )}</p>`;

    host.innerHTML = card(
      tr('图 1 · 做法演示', 'Figure 1 · How It Works'), '',
      tr('把先后顺序转进原来的单个槽里', 'Folding Order into the Existing Single Slot'),
      tr('试着拖动门控滑块或调换前后子层，看普通和 S 和 Legendre-Block 写出的 Y 差在哪里。', 'Drag the gate slider or swap sublayer order to compare plain Block sum S against the rotated Legendre-Block vector Y.'),
      controls, body
    );
    drawMechanismSVGs(host);
  }

  function drawMechanismSVGs(host) {
    const st = state.mechanism;
    const p = pal();
    const wHost = host.querySelector('[data-role="weights-svg"]');
    const gHost = host.querySelector('[data-role="geom-svg"]');
    const rEl = host.querySelector('[data-role="mech-readout"]');
    if (!wHost || !gHost) return;

    // 1. Weights bar chart
    const W1 = 460, H1 = 248;
    const svg1 = svgEl('svg', { viewBox: `0 0 ${W1} ${H1}`, role: 'img', 'aria-label': 'Legendre weights' });
    const k = Number(st.k);
    const maxW = k - 1;
    const padL = 44, padR = 18, padT = 30, padB = 34;
    const midY = padT + (H1 - padT - padB) / 2;
    const halfH = (H1 - padT - padB) / 2 - 18;
    const plotW = W1 - padL - padR;

    svg1.appendChild(svgEl('rect', { x: padL, y: padT, width: plotW, height: midY - padT, fill: p.blueTint, rx: 4 }));
    svg1.appendChild(svgEl('rect', { x: padL, y: midY, width: plotW, height: H1 - padB - midY, fill: p.roseTint, rx: 4 }));

    for (const frac of [-1, -0.5, 0.5, 1]) {
      const y = midY - frac * halfH;
      svg1.appendChild(svgEl('line', { x1: padL, y1: y, x2: W1 - padR, y2: y, stroke: p.grid, 'stroke-width': 1 }));
    }
    svg1.appendChild(svgEl('line', { x1: padL, y1: midY, x2: W1 - padR, y2: midY, stroke: p.axis, 'stroke-width': 1.5 }));
    svg1.appendChild(haloText({ x: padL - 7, y: midY + 4, 'text-anchor': 'end', fill: p.muted, 'font-size': 11 }, '0', p.surface));
    svg1.appendChild(haloText({ x: padL - 7, y: midY - halfH + 4, 'text-anchor': 'end', fill: p.blueDeep, 'font-size': 11, 'font-weight': 600 }, '+' + maxW, p.surface));
    svg1.appendChild(haloText({ x: padL - 7, y: midY + halfH + 4, 'text-anchor': 'end', fill: p.roseDeep, 'font-size': 11, 'font-weight': 600 }, '−' + maxW, p.surface));

    const slotW = plotW / k;
    const barW = Math.min(44, slotW * 0.56);
    for (let i = 1; i <= k; i++) {
      const rawW = 2 * i - k - 1;
      const effW = st.swapped ? -rawW : rawW;
      const cx = padL + (i - 0.5) * slotW;
      const bh = (Math.abs(effW) / maxW) * halfH;
      const by = effW >= 0 ? midY - bh : midY;
      const col = effW >= 0 ? p.blue : p.rose;
      svg1.appendChild(svgEl('rect', { x: cx - barW / 2, y: by, width: barW, height: bh, rx: 4, fill: col, opacity: 0.9 }));
      const valY = effW >= 0 ? by - 6 : by + bh + 13;
      const signStr = effW > 0 ? `+${effW}` : `−${Math.abs(effW)}`;
      svg1.appendChild(haloText({ x: cx, y: valY, 'text-anchor': 'middle', fill: col, 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)' }, signStr, p.surface));
      const subName = k === 2 ? (i === 1 ? 'a' : 'b') : `x${i}`;
      const displaySub = st.swapped ? (k === 2 ? (i === 1 ? 'b' : 'a') : `x${k + 1 - i}`) : subName;
      svg1.appendChild(haloText({ x: cx, y: H1 - 12, 'text-anchor': 'middle', fill: p.ink, 'font-size': 11.5, 'font-weight': 600 }, displaySub, p.surface));
    }
    svg1.appendChild(haloText({ x: padL, y: 16, fill: p.blueDeep, 'font-size': 10.5, 'font-weight': 650 }, tr('■ 较晚子层 (+)', '■ Later (+)'), p.surface));
    svg1.appendChild(haloText({ x: W1 - padR, y: 16, 'text-anchor': 'end', fill: p.roseDeep, 'font-size': 10.5, 'font-weight': 650 }, tr('■ 较早子层 (−)', '■ Earlier (−)'), p.surface));
    wHost.replaceChildren(svg1);

    // 2. Geometry SVG
    const W2 = 460, H2 = 248;
    const svg2 = svgEl('svg', { viewBox: `0 0 ${W2} ${H2}`, role: 'img', 'aria-label': 'Orthogonal rotation geometry' });
    addArrow(svg2, 'arr-rose', p.rose);
    addArrow(svg2, 'arr-blue', p.blue);
    addArrow(svg2, 'arr-muted', p.muted);
    addArrow(svg2, 'arr-lav', p.lav);

    const ox = 115, oy = 126, rad = 92;
    const flip = st.swapped ? -1 : 1;
    const eta = 0.85;
    const sEff = st.s * flip;
    const cosF = Math.sqrt(Math.max(0, 1 - eta * sEff * sEff));
    const sinF = Math.sqrt(eta) * sEff;

    svg2.appendChild(svgEl('path', {
      d: `M ${ox + rad * Math.cos(-1.05)} ${oy - rad * Math.sin(-1.05)} A ${rad} ${rad} 0 0 0 ${ox + rad * Math.cos(1.05)} ${oy - rad * Math.sin(1.05)}`,
      fill: 'none', stroke: p.blue, 'stroke-width': 1.5, 'stroke-dasharray': '4 4', opacity: 0.55
    }));
    svg2.appendChild(svgEl('line', { x1: 30, y1: oy, x2: W2 - 30, y2: oy, stroke: p.grid, 'stroke-width': 1.2 }));
    svg2.appendChild(svgEl('line', { x1: ox, y1: 20, x2: ox, y2: H2 - 18, stroke: p.grid, 'stroke-width': 1.2 }));

    const mx = ox + rad * 0.42, my = oy - rad * 0.82 * flip;
    svg2.appendChild(svgEl('line', { x1: ox, y1: oy, x2: mx, y2: my, stroke: p.lav, 'stroke-width': 1.8, 'stroke-dasharray': '4 3', 'marker-end': 'url(#arr-lav)', opacity: 0.8 }));
    svg2.appendChild(svgEl('line', { x1: mx, y1: my, x2: ox, y2: my, stroke: p.muted, 'stroke-width': 1, 'stroke-dasharray': '2 2', opacity: 0.6 }));

    const rx = ox, ry = oy - rad * 0.82 * flip;
    svg2.appendChild(svgEl('line', { x1: ox, y1: oy, x2: rx, y2: ry, stroke: p.muted, 'stroke-width': 2.2, 'marker-end': 'url(#arr-muted)' }));

    const sx = ox + rad, sy = oy;
    svg2.appendChild(svgEl('line', { x1: ox, y1: oy, x2: sx, y2: sy, stroke: p.rose, 'stroke-width': 2.8, 'stroke-dasharray': '6 3', 'marker-end': 'url(#arr-rose)' }));

    const yx = ox + rad * cosF, yy = oy - rad * sinF;
    if (Math.abs(sinF) > 0.02) {
      svg2.appendChild(svgEl('path', {
        d: `M ${ox} ${oy} L ${sx} ${sy} A ${rad} ${rad} 0 0 ${sinF > 0 ? 0 : 1} ${yx} ${yy} Z`,
        fill: p.blueTint
      }));
    }
    svg2.appendChild(svgEl('line', { x1: ox, y1: oy, x2: yx, y2: yy, stroke: p.blue, 'stroke-width': 3.2, 'marker-end': 'url(#arr-blue)' }));
    svg2.appendChild(svgEl('circle', { cx: ox, cy: oy, r: 3.5, fill: p.strong }));

    svg2.appendChild(haloText({ x: sx + 10, y: sy + 4, fill: p.roseDeep, 'font-size': 12.2, 'font-weight': 700 }, 'S (Block)', p.surface));
    svg2.appendChild(haloText({ x: rx - 10, y: ry + (flip > 0 ? 5 : 4), 'text-anchor': 'end', fill: p.ink, 'font-size': 12, 'font-weight': 700 }, flip > 0 ? 'R = M − βS' : '−R', p.surface));
    svg2.appendChild(haloText({ x: mx + 8, y: my + (flip > 0 ? -4 : 13), fill: p.lavDeep, 'font-size': 11.5, 'font-weight': 650 }, flip > 0 ? 'M' : '−M', p.surface));
    const yLabelOffY = Math.abs(sinF) < 0.14 ? -15 : (sinF > 0 ? -10 : 16);
    svg2.appendChild(haloText({ x: yx + 10, y: yy + yLabelOffY, fill: p.blueDeep, 'font-size': 12.2, 'font-weight': 750 }, 'Y (Legendre)', p.surface));
    svg2.appendChild(haloText({ x: W2 - 14, y: 20, 'text-anchor': 'end', fill: p.muted, 'font-size': 11 }, tr('等范数圆弧 ‖Y‖ = ‖S‖', 'Constant-norm arc ‖Y‖ = ‖S‖'), p.surface));
    svg2.appendChild(haloText({ x: W2 - 14, y: H2 - 10, 'text-anchor': 'end', fill: p.muted, 'font-size': 11 }, st.swapped ? tr('调换顺序后，R 与偏转方向同时反号', 'Swapped order flips both R and turn direction') : tr('复用闲置 q₀：参数量不变', 'Reuses idle q₀: 0 added params'), p.surface));
    gHost.replaceChildren(svg2);

    if (rEl) {
      const sVal = st.s;
      const keep = Math.sqrt(Math.max(0, 1 - eta * sVal * sVal));
      rEl.textContent = Math.abs(sVal) < 0.005
        ? tr('s = 0.00 · 退回原生 Block AttnRes (Y = S)', 's = 0.00 · Exact Block AttnRes fallback (Y = S)')
        : `s = ${signed(sVal, 2)} · √(1−ηs²) = ${fmt(keep, 3)} · ‖Y‖/‖S‖ = 1.000`;
    }
  }

  /* ==================== Math Collapsible Drawer ==================== */
  function renderMath(host) {
    host.innerHTML = `<details class="sl-drawer">
      <summary>${tr('展开完整更新公式（含零初始化回退说明）', 'Show exact update equations & zero-init fallback')}</summary>
      <div class="sl-drawer-body">
        <p style="margin-top:0">${tr(
          '每个块包含 b 个完整 Transformer 层（2b 个子层，Attention 和 FFN 共用同一套写回规则）。读路径完全沿用 Block AttnRes：对词嵌入、已封存块和当前块唯一可见槽做 RMS 归一化点积注意力。写路径在块内只多留两个状态 Sₖ 和 Lₖ（从 S₀ = L₀ = 0 起步）：',
          'Each block contains b Transformer layers (2b sublayers; Attention and FFN use the same write rule). Reading is identical to Block AttnRes: RMS-normalized dot-product attention over the token embedding, sealed block vectors, and the current block’s single visible slot. Writing keeps two intra-block vectors starting from S₀ = L₀ = 0:'
        )}</p>
        <div class="sl-math-box">
Sₖ = Sₖ₋₁ + xₖ<br>
Lₖ = Lₖ₋₁ + (k − 1)·xₖ − Sₖ₋₁  =  ∑ᵢ₌₁ᵏ (2i − k − 1)·xᵢ<br>
Y₁ = x₁  ;  for k ≥ 2:<br>
M  = √(3 / (k² − 1)) · Lₖ<br>
D  = max(mean(Sₖ²) + 10⁻⁶, mean(M²))<br>
β  = mean(Sₖ · M) / D ,   R = M − β·Sₖ<br>
η  = mean(M²) / D − β²<br>
p  = √(512 / d) · q₀ ,   g = pᵀ(Sₖ + R) ,   s = g / √(D + 2g²)<br>
<strong>Yₖ = √(1 − η·s²) · Sₖ + s · R</strong>
        </div>
        <p style="margin-bottom:0">${tr(
          'mean 全部沿通道维 d 计算。Yₖ 直接覆盖当前块的可见槽；块封存时只留下最后一个 Y，清空 S 和 L。因为第 0 个子层只读词嵌入这一个槽（softmax 恒为 1），原生 Block 里 q₀ 本身就不起作用；拿它来做共享门控方向并零初始化，参数量就和原生 Block 完全相等，第 0 步的前向和 logits 也逐位一致。',
          'All means run over channel dimension d. Yₖ overwrites the current block’s visible slot; once sealed, only the final Y is kept and S, L are cleared. Because sublayer 0 only reads the single embedding slot (softmax ≡ 1), its query q₀ sits idle in standard Block AttnRes; recycling zero-initialized q₀ keeps parameter counts identical and makes step-0 activations and logits bit-identical to Block AttnRes.'
        )}</p>
      </div>
    </details>`;
  }

  /* ==================== Figure 2: Short-Horizon & Narrow Proxy ==================== */
  function renderProxy(host) {
    const st = state.proxy;
    const controls = [
      seg('proxy', 'group', [['block', tr('按块长看 (2L/4L/8L)', 'By Block (2L/4L/8L)')], ['scale', tr('按规模看 (S0/S1/S2)', 'By Scale (S0/S1/S2)')]], st.group),
      seg('proxy', 'narrowView', [['late', tr('后段 60–240 TPP', 'Late 60–240 TPP')], ['all', tr('全段 1–240 TPP', 'Full 1–240 TPP')]], st.narrowView, 'lav'),
    ].join('');

    const body = `
      <div class="sl-two-col">
        <div class="sl-panel">
          <div class="sl-panel-title">
            <span>${tr('全宽 400 步、3 种子对照（27 对）', 'Full-Width 400-Step, 3-Seed Check (27 Pairs)')}</span>
            <span class="mono">26/27 wins · −29.6% fade</span>
          </div>
          <div class="sl-svg-host" data-role="short-svg"></div>
          <div class="sl-legend" data-role="short-legend"></div>
        </div>
        <div class="sl-panel">
          <div class="sl-panel-title">
            <span>${tr('缩宽 S2-2L 跑满 240 TPP（d=128，2 种子）', 'Narrow S2-2L to 240 TPP (d=128, 2 Seeds)')}</span>
            <span class="mono">240 TPP: −0.00337</span>
          </div>
          <div class="sl-svg-host" data-role="narrow-svg"></div>
          <div class="sl-legend" data-role="narrow-legend"></div>
        </div>
      </div>
      <p class="sl-caption">${tr(
        'ΔBPB = Legendre-Block − 同种子 Block AttnRes，落在 0 以下（蓝底区）代表更好。左图：400 步时 26/27 组领先，8L 粗块拉开到 −0.026 至 −0.039，但 200→400 步之间已有 24/27 组优势在往回缩（均值少掉 29.6%）。右图：缩宽 32 层模型在 60 TPP 掉到零线上方后，120–240 TPP 又双种子回到了零线以下。',
        'ΔBPB = Legendre-Block − matched-seed Block AttnRes (below 0 / blue zone favors Legendre-Block). Left: 26/27 pairs lead at 400 steps, led by 8L blocks (−0.026 to −0.039), though 24/27 already shrink between steps 200 and 400 (−29.6% mean). Right: a narrow 32L proxy dips above zero at 60 TPP before rebounding to a 2/2 win from 120 through 240 TPP.'
      )}</p>`;

    host.innerHTML = card(
      tr('图 2 · 训前对照', 'Figure 2 · Pre-Scale Checks'), 'lav',
      tr('短训和缩宽代理都偏向 Legendre-Block', 'Both Short Runs and the Narrow Proxy Favored Legendre-Block'),
      tr('左图能看到 200→400 步领先在收窄，但右图后段的双种子反弹让人很难不把正式实验跑完。', 'The left panel already shows margins shrinking from step 200 to 400, yet the late rebound on the right made full-scale testing hard to skip.'),
      controls, body
    );
    drawProxySVGs(host);
  }

  function drawProxySVGs(host) {
    const st = state.proxy;
    const p = pal();
    const sHost = host.querySelector('[data-role="short-svg"]');
    const nHost = host.querySelector('[data-role="narrow-svg"]');
    const sLeg = host.querySelector('[data-role="short-legend"]');
    const nLeg = host.querySelector('[data-role="narrow-legend"]');

    const W = 500, H = 278;
    const pad = { l: 58, r: 22, t: 22, b: 38 };
    const svg1 = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': '400-step 3-seed confirmation' });
    const steps = [200, 300, 360, 400];
    const xMap1 = s => pad.l + ((s - 200) / 200) * (W - pad.l - pad.r);
    const yMin1 = -0.056, yMax1 = 0.006;
    const yMap1 = v => pad.t + ((yMax1 - v) / (yMax1 - yMin1)) * (H - pad.t - pad.b);

    svg1.appendChild(svgEl('rect', { x: pad.l, y: yMap1(0), width: W - pad.l - pad.r, height: H - pad.b - yMap1(0), fill: p.blueTint }));
    for (const yv of [0, -0.01, -0.02, -0.03, -0.04, -0.05]) {
      const y = yMap1(yv);
      svg1.appendChild(svgEl('line', { x1: pad.l, y1: y, x2: W - pad.r, y2: y, stroke: yv === 0 ? p.axis : p.grid, 'stroke-width': yv === 0 ? 1.5 : 1 }));
      svg1.appendChild(haloText({ x: pad.l - 7, y: y + 4, 'text-anchor': 'end', fill: p.muted, 'font-size': 10.5, 'font-family': 'var(--font-mono)' }, yv === 0 ? '0.000' : fmt(yv, 3), p.surface));
    }
    for (const s of steps) {
      const x = xMap1(s);
      svg1.appendChild(svgEl('line', { x1: x, y1: pad.t, x2: x, y2: H - pad.b, stroke: p.grid, 'stroke-width': 1, 'stroke-dasharray': '2 3' }));
      svg1.appendChild(haloText({ x, y: H - 14, 'text-anchor': 'middle', fill: p.muted, 'font-size': 11 }, s + ' ' + tr('步', 'st'), p.surface));
    }

    const keys = st.group === 'block' ? ['2L', '4L', '8L'] : ['S0', 'S1', 'S2'];
    const colors = [p.rose, p.lav, p.blue];
    const dashes = ['6 3', '2 2', ''];

    for (const row of DATA.short_400) {
      const gi = st.group === 'block' ? keys.indexOf(row.block) : keys.indexOf(row.tier);
      const pts = row.means.map((v, i) => `${xMap1(steps[i])},${yMap1(v)}`).join(' ');
      svg1.appendChild(svgEl('polyline', { points: pts, fill: 'none', stroke: colors[gi], 'stroke-width': 1.25, opacity: 0.34 }));
    }
    keys.forEach((k, gi) => {
      const subset = DATA.short_400.filter(r => (st.group === 'block' ? r.block === k : r.tier === k));
      const avg = steps.map((_, i) => subset.reduce((a, r) => a + r.means[i], 0) / subset.length);
      const pts = avg.map((v, i) => `${xMap1(steps[i])},${yMap1(v)}`).join(' ');
      svg1.appendChild(svgEl('polyline', {
        points: pts, fill: 'none', stroke: colors[gi], 'stroke-width': 2.8,
        ...(dashes[gi] ? { 'stroke-dasharray': dashes[gi] } : {})
      }));
      avg.forEach((v, i) => {
        const c = svgEl('circle', { cx: xMap1(steps[i]), cy: yMap1(v), r: 4.2, fill: colors[gi], stroke: p.surface, 'stroke-width': 1.5 });
        bindTip(c, `${k} · ${tr('第 ', 'Step ')}${steps[i]}${tr(' 步均值', ' mean')}`, [
          [tr('组均值 ΔBPB', 'Group mean ΔBPB'), signed(v, 5)],
          ...subset.map(r => [r.cell, signed(r.means[i], 5)]),
        ]);
        svg1.appendChild(c);
      });
      svg1.appendChild(haloText({ x: xMap1(400) - 6, y: yMap1(avg[3]) - 8, 'text-anchor': 'end', fill: colors[gi], 'font-size': 11, 'font-weight': 700 }, `${k} (${signed(avg[3], 3)})`, p.surface));
    });
    svg1.appendChild(haloText({ x: pad.l + 8, y: H - pad.b - 8, fill: p.blueDeep, 'font-size': 10.5, 'font-weight': 650 }, tr('Legendre-Block 更好 (ΔBPB < 0)', 'Legendre-Block better (ΔBPB < 0)'), p.surface));
    sHost.replaceChildren(svg1);
    sLeg.innerHTML = keys.map((k, i) => `<span><i style="background:${colors[i]}"></i>${k} ${tr('均值（细线为单格）', 'mean (thin = cells)')}</span>`).join('');

    // Right: Narrow proxy
    const svg2 = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Width-shrunk 240 TPP proxy' });
    const rows = st.narrowView === 'late' ? DATA.narrow_proxy.filter(d => d.tpp >= 60) : DATA.narrow_proxy;
    const yMin2 = st.narrowView === 'late' ? -0.0075 : -0.0135;
    const yMax2 = st.narrowView === 'late' ? 0.0045 : 0.0055;
    const yMap2 = v => pad.t + ((yMax2 - v) / (yMax2 - yMin2)) * (H - pad.t - pad.b);
    const xMap2 = tpp => st.narrowView === 'late'
      ? pad.l + ((tpp - 60) / 180) * (W - pad.l - pad.r)
      : pad.l + (Math.log2(tpp) / Math.log2(240)) * (W - pad.l - pad.r);

    svg2.appendChild(svgEl('rect', { x: pad.l, y: yMap2(0), width: W - pad.l - pad.r, height: H - pad.b - yMap2(0), fill: p.blueTint }));
    const yTicks2 = st.narrowView === 'late' ? [0.004, 0.002, 0, -0.002, -0.004, -0.006] : [0.004, 0, -0.004, -0.008, -0.012];
    for (const yv of yTicks2) {
      const y = yMap2(yv);
      svg2.appendChild(svgEl('line', { x1: pad.l, y1: y, x2: W - pad.r, y2: y, stroke: yv === 0 ? p.axis : p.grid, 'stroke-width': yv === 0 ? 1.5 : 1 }));
      svg2.appendChild(haloText({ x: pad.l - 7, y: y + 4, 'text-anchor': 'end', fill: p.muted, 'font-size': 10.5, 'font-family': 'var(--font-mono)' }, yv === 0 ? '0.000' : signed(yv, 3), p.surface));
    }
    const xTicks2 = st.narrowView === 'late' ? [60, 90, 120, 160, 200, 240] : [1, 4, 16, 60, 120, 240];
    for (const t of xTicks2) {
      const x = xMap2(t);
      svg2.appendChild(svgEl('line', { x1: x, y1: pad.t, x2: x, y2: H - pad.b, stroke: p.grid, 'stroke-width': 1, 'stroke-dasharray': '2 3' }));
      svg2.appendChild(haloText({ x, y: H - 14, 'text-anchor': 'middle', fill: p.muted, 'font-size': 10.5 }, t + ' TPP', p.surface));
    }

    const drawSeries = (key, color, dash, shape) => {
      const pts = rows.map(r => `${xMap2(r.tpp)},${yMap2(r[key])}`).join(' ');
      svg2.appendChild(svgEl('polyline', { points: pts, fill: 'none', stroke: color, 'stroke-width': 2.5, ...(dash ? { 'stroke-dasharray': dash } : {}) }));
      rows.forEach(r => {
        const cx = xMap2(r.tpp), cy = yMap2(r[key]);
        const node = shape === 'sq'
          ? svgEl('rect', { x: cx - 3.6, y: cy - 3.6, width: 7.2, height: 7.2, fill: p.surface, stroke: color, 'stroke-width': 2 })
          : svgEl('circle', { cx, cy, r: 4, fill: color, stroke: p.surface, 'stroke-width': 1.4 });
        bindTip(node, `${r.tpp} TPP (${fmtInt(r.steps)} ${tr('步', 'steps')})`, [
          [tr('种子 1 ΔBPB', 'Seed 1 ΔBPB'), signed(r.s1, 6)],
          [tr('种子 2 ΔBPB', 'Seed 2 ΔBPB'), signed(r.s2, 6)],
          [tr('均值', 'Mean'), signed(r.mean, 6)],
        ]);
        svg2.appendChild(node);
      });
    };
    drawSeries('s1', p.blue, '', 'circ');
    drawSeries('s2', p.rose, '6 3', 'sq');

    const r60 = rows.find(r => r.tpp === 60);
    if (r60) {
      svg2.appendChild(haloText({ x: xMap2(60) + (st.narrowView === 'late' ? 8 : 0), y: yMap2(r60.s2) - 8, 'text-anchor': st.narrowView === 'late' ? 'start' : 'middle', fill: p.roseDeep, 'font-size': 10.5, 'font-weight': 650 }, tr('60 TPP 双败', '60 TPP dip'), p.surface));
    }
    svg2.appendChild(haloText({ x: xMap2(240) - 4, y: H - pad.b - 8, 'text-anchor': 'end', fill: p.blueDeep, 'font-size': 10.5, 'font-weight': 700 }, tr('120–240 TPP 双胜', '120–240 TPP 2/2 wins'), p.surface));
    nHost.replaceChildren(svg2);
    nLeg.innerHTML = `
      <span><i style="background:${p.blue}"></i>${tr('种子 1（实线）', 'Seed 1 (solid)')}</span>
      <span><i class="dash" style="color:${p.rose}"></i>${tr('种子 2（虚线）', 'Seed 2 (dashed)')}</span>`;
  }

  /* ==================== Figure 3: Full 3x3 Scaling Grid ==================== */
  function renderMatrix(host) {
    const st = state.matrix;
    const controls = [
      seg('matrix', 'view', [['heatmap', tr('3×3 差值图', '3×3 Delta Grid')], ['table', tr('完整数值表', 'Full Table')]], st.view),
      st.view === 'table' ? seg('matrix', 'scale', [['all', tr('全部', 'All')], ['S0', 'S0'], ['S1', 'S1'], ['S2', 'S2']], st.scale, 'rose') : '',
    ].join('');

    const kpis = `
      <div class="sl-kpi-row">
        <div class="sl-kpi warn">
          <div class="k-label">${tr('全量 BPB 胜场 (vs Block)', 'Full BPB Wins (vs Block)')}</div>
          <div class="k-val">2 / 9</div>
          <div class="k-sub">${tr('均值 +0.00041 · S0-8L / S2-2L 胜', 'Mean +0.00041 · S0-8L & S2-2L')}</div>
        </div>
        <div class="sl-kpi warn">
          <div class="k-label">${tr('11 项 CORE 胜场', '11-Task CORE Wins')}</div>
          <div class="k-val">3 / 9</div>
          <div class="k-sub">${tr('均值 −0.091 · S2-8L +0.593', 'Mean −0.091 · S2-8L +0.593')}</div>
        </div>
        <div class="sl-kpi good">
          <div class="k-label">${tr('亮点格 (S2-2L)', 'Standout Cell (S2-2L)')}</div>
          <div class="k-val">0.7854</div>
          <div class="k-sub">${tr('低于 Full (0.7857) 且快 52%', 'Under Full (0.7857) at +52% TPS')}</div>
        </div>
        <div class="sl-kpi lav">
          <div class="k-label">${tr('融合后吞吐差', 'Fused Throughput Cost')}</div>
          <div class="k-val">−4.8%</div>
          <div class="k-sub">${tr('九格中位数（−3.2% 至 −6.0%）', '9-cell median (−3.2% to −6.0%)')}</div>
        </div>
      </div>`;

    const viewBody = st.view === 'heatmap'
      ? `<div class="sl-two-col">
           <div class="sl-panel">
             <div class="sl-panel-title"><span>${tr('全量验证 ΔBPB（负值 = Legendre-Block 更好）', 'Full Validation ΔBPB (negative = Legendre-Block better)')}</span><span class="mono">240 TPP</span></div>
             <div class="sl-svg-host" data-role="hm-bpb"></div>
           </div>
           <div class="sl-panel">
             <div class="sl-panel-title"><span>${tr('11 项下游 ΔCORE（正值 = Legendre-Block 更好）', '11-Task ΔCORE (positive = Legendre-Block better)')}</span><span class="mono">240 TPP</span></div>
             <div class="sl-svg-host" data-role="hm-core"></div>
           </div>
         </div>`
      : buildFullTable(st.scale);

    host.innerHTML = card(
      tr('图 3 · 全量 3×3 结果', 'Figure 3 · Full 3×3 Results'), '',
      tr('跑满 240 TPP 后，9 个格子的真实成绩单', 'The Full 240 TPP Scorecard Across All 9 Cells'),
      tr('S0 (154M / 12.3B tok)、S1 (250M / 29.3B tok)、S2 (381M / 54.4B tok)，每格和同块长 Block AttnRes 严格配对。', 'S0 (154M / 12.3B tok), S1 (250M / 29.3B tok), S2 (381M / 54.4B tok), paired against Block, Full, and Standard Residual.'),
      controls,
      kpis + viewBody + `<p class="sl-caption">${tr(
        '蓝色表示 Legendre-Block 优于同格 Block，豆沙红表示落后；悬停任意格子可看与 Full AttnRes、Standard Residual 的完整对比，也可切到表格看全部原值和吞吐。',
        'Blue marks cells where Legendre-Block beats same-block Block AttnRes; dusty rose marks regressions. Hover any cell for exact comparisons against Full and Standard Residual, or switch to the table for raw numbers.'
      )}</p>`
    );
    if (st.view === 'heatmap') drawHeatmaps(host);
  }

  function drawHeatmaps(host) {
    const p = pal();
    const dark = isDark();
    const tiers = ['S0', 'S1', 'S2'];
    const blocks = ['2L', '4L', '8L'];
    const metaLbl = { S0: 'S0 (12.3B)', S1: 'S1 (29.3B)', S2: 'S2 (54.4B)' };

    function renderOne(target, kind) {
      const W = 460, H = 266;
      const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': kind + ' heatmap' });
      const x0 = 96, y0 = 36, cw = 114, ch = 68, gap = 6;

      blocks.forEach((b, ci) => {
        svg.appendChild(haloText({ x: x0 + ci * (cw + gap) + cw / 2, y: 22, 'text-anchor': 'middle', fill: p.strong, 'font-size': 12.5, 'font-weight': 700 }, b, p.surface));
      });
      tiers.forEach((t, ri) => {
        svg.appendChild(haloText({ x: x0 - 12, y: y0 + ri * (ch + gap) + ch / 2 + 4, 'text-anchor': 'end', fill: p.strong, 'font-size': 11.8, 'font-weight': 650 }, metaLbl[t], p.surface));
        const sc = DATA.full_scale[t];
        blocks.forEach((b, ci) => {
          const d = sc.blocks[b];
          const val = kind === 'bpb' ? d.dbpb : d.dcore;
          const good = kind === 'bpb' ? val < -0.0001 : val > 0.02;
          const bad = kind === 'bpb' ? val > 0.0001 : val < -0.02;
          const scaleMax = kind === 'bpb' ? 0.003 : 0.70;
          const tAlpha = Math.min(0.88, 0.14 + 0.62 * Math.min(1, Math.abs(val) / scaleMax));
          let fill = dark ? '#2A2D34' : '#F4F5F7';
          let stroke = p.grid;
          let txtCol = p.strong;
          if (good) {
            fill = dark ? `rgba(125,158,199,${(0.18 + tAlpha * 0.34).toFixed(2)})` : `rgba(90,127,174,${(0.10 + tAlpha * 0.23).toFixed(2)})`;
            stroke = p.blue;
            txtCol = p.blueDeep;
          } else if (bad) {
            fill = dark ? `rgba(217,132,132,${(0.18 + tAlpha * 0.34).toFixed(2)})` : `rgba(202,111,111,${(0.10 + tAlpha * 0.22).toFixed(2)})`;
            stroke = p.rose;
            txtCol = p.roseDeep;
          }
          const x = x0 + ci * (cw + gap), y = y0 + ri * (ch + gap);
          const g = svgEl('g');
          g.appendChild(svgEl('rect', { x, y, width: cw, height: ch, rx: 8, fill, stroke, 'stroke-width': good || bad ? 1.4 : 1 }));
          const mainStr = kind === 'bpb' ? signed(val, 5) : signed(val, 3);
          const absStr = kind === 'bpb' ? fmt(d.stleg_bpb, 4) : fmt(d.stleg_core, 2);
          g.appendChild(svgEl('text', { x: x + cw / 2, y: y + 30, 'text-anchor': 'middle', fill: txtCol, 'font-size': 15, 'font-weight': 750, 'font-family': 'var(--font-mono)' }, mainStr));
          g.appendChild(svgEl('text', { x: x + cw / 2, y: y + 50, 'text-anchor': 'middle', fill: p.muted, 'font-size': 11, 'font-family': 'var(--font-mono)' }, absStr));
          if (kind === 'bpb' && t === 'S2' && b === '2L') {
            g.appendChild(svgEl('text', { x: x + cw - 7, y: y + 15, 'text-anchor': 'end', fill: p.blueDeep, 'font-size': 10, 'font-weight': 700 }, '★ < Full'));
          }
          bindTip(g, `${t}-${b} · 240 TPP`, [
            ['Legendre-Block BPB', fmt(d.stleg_bpb, 6)],
            ['Block BPB', fmt(d.block_bpb, 6) + ` (${signed(d.dbpb, 6)})`],
            ['Full / Residual BPB', `${fmt(sc.full.bpb, 4)} / ${fmt(sc.residual.bpb, 4)}`],
            ['Legendre-Block CORE', fmt(d.stleg_core, 3) + ` (${signed(d.dcore, 3)})`],
            ['Block CORE', fmt(d.block_core, 3)],
            [tr('8×H200 吞吐', '8×H200 TPS'), `${(d.stleg_tps / 1e3).toFixed(0)}k (${signed(d.tps_pct, 1)}%)`],
          ]);
          svg.appendChild(g);
        });
      });
      target.replaceChildren(svg);
    }
    renderOne(host.querySelector('[data-role="hm-bpb"]'), 'bpb');
    renderOne(host.querySelector('[data-role="hm-core"]'), 'core');
  }

  function buildFullTable(filter) {
    const tiers = filter === 'all' ? ['S0', 'S1', 'S2'] : [filter];
    const rows = [];
    for (const t of tiers) {
      const sc = DATA.full_scale[t];
      rows.push(`<tr class="is-ref">
        <td>${t} · Standard Residual</td><td>—</td><td>${fmt(sc.residual.bpb, 6)}</td><td>—</td><td>${fmt(sc.residual.core, 3)}</td><td>—</td><td>${(sc.residual.tps / 1e3).toFixed(0)}k</td><td>—</td>
      </tr>`);
      rows.push(`<tr class="is-ref">
        <td>${t} · Full AttnRes</td><td>1L</td><td>${fmt(sc.full.bpb, 6)}</td><td>—</td><td>${fmt(sc.full.core, 3)}</td><td>—</td><td>${(sc.full.tps / 1e3).toFixed(0)}k</td><td>—</td>
      </tr>`);
      for (const b of ['2L', '4L', '8L']) {
        const d = sc.blocks[b];
        const bCls = d.dbpb < -0.0001 ? 'pill-good' : (d.dbpb > 0.0001 ? 'pill-bad' : 'pill-flat');
        const cCls = d.dcore > 0.02 ? 'pill-good' : (d.dcore < -0.02 ? 'pill-bad' : 'pill-flat');
        rows.push(`<tr>
          <td>${t} · Block AttnRes</td><td>${b} (${d.num_blocks})</td><td>${fmt(d.block_bpb, 6)}</td><td>—</td><td>${fmt(d.block_core, 3)}</td><td>—</td><td>${(d.block_tps / 1e3).toFixed(0)}k</td><td>—</td>
        </tr>`);
        rows.push(`<tr class="is-leg">
          <td>${t} · <strong>Legendre-Block</strong></td><td>${b} (${d.num_blocks})</td><td><strong>${fmt(d.stleg_bpb, 6)}</strong></td><td><span class="${bCls}">${signed(d.dbpb, 6)}</span></td><td><strong>${fmt(d.stleg_core, 3)}</strong></td><td><span class="${cCls}">${signed(d.dcore, 3)}</span></td><td>${(d.stleg_tps / 1e3).toFixed(0)}k</td><td>${signed(d.tps_pct, 2)}%</td>
        </tr>`);
      }
    }
    return `<div class="sl-table-wrap"><table class="sl-table">
      <thead><tr>
        <th>${tr('规模与方法', 'Scale & Method')}</th>
        <th>${tr('块长 (块数)', 'Block (N)')}</th>
        <th>${tr('全量 BPB ↓', 'Full BPB ↓')}</th>
        <th>ΔBPB vs Block</th>
        <th>${tr('11 项 CORE ↑', '11-Task CORE ↑')}</th>
        <th>ΔCORE vs Block</th>
        <th>${tr('吞吐 (tok/s)', 'TPS (tok/s)')}</th>
        <th>${tr('相对 Block', 'vs Block')}</th>
      </tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table></div>`;
  }

  /* ==================== Figure 4: Short vs Full & Mid Checkpoints ==================== */
  function renderReality(host) {
    const st = state.reality;
    const controls = [
      seg('reality', 'tab', [
        ['inversion', tr('400 步 vs 240 TPP', '400-Step vs. 240 TPP')],
        ['trajectory', tr('训练中段变化', 'Mid-to-Final Path')],
      ], st.tab),
      st.tab === 'trajectory' ? seg('reality', 'scale', [['S0', 'S0'], ['S1', 'S1'], ['S2', 'S2']], st.scale, 'rose') : '',
    ].join('');

    const body = `
      <div class="sl-svg-host" data-role="reality-svg"></div>
      <div class="sl-legend" data-role="reality-legend"></div>
      <p class="sl-caption">${st.tab === 'inversion'
        ? tr('每一行把同一配置在「400 步 3 种子均值」（紫色空心圈）和「240 TPP 最终结果」（实心点）连了起来。几乎所有 4L/8L 大块在短训里领先一大截，跑满 240 TPP 后都一路缩回零线附近甚至反超为正，只有 S0-8L 和 S2-2L 把优势留到了终点。',
             'Each row links the same cell’s 400-step 3-seed mean ΔBPB (lavender ring) to its full 240 TPP final ΔBPB (filled dot). The big early leads on 4L/8L blocks slide back to or past zero at full scale; only S0-8L and S2-2L hold onto clear BPB gains.')
        : tr('按训练进度对齐各次中评和终评（S2 的 54% 处是与 S1 同 token 数的全量评测）。S0-8L 和 S2-2L 一路稳在零线以下，而 S1 三档到中段就已经落后于 Block。',
             'Protocol-matched intermediate and final ΔBPB checkpoints along full 240 TPP training (S2’s 54% point matches S1’s 29.3B token budget). S0-8L and S2-2L stay below zero throughout, while all three S1 cells already trail Block by mid-training.')
      }</p>`;

    host.innerHTML = card(
      tr('图 4 · 短训与全量对照', 'Figure 4 · Short vs. Full Scale'), 'rose',
      st.tab === 'inversion'
        ? tr('400 步的领先，到了 240 TPP 还剩多少？', 'How Much of the 400-Step Lead Survives to 240 TPP?')
        : tr('正式训练中段到终点的 ΔBPB 走势', 'How ΔBPB Moves from Mid-Training to the Finish'),
      tr('可以切到「训练中段变化」，看看各格是不是早在中途就分出了胜负。', 'Switch tabs to check whether cells already separated by mid-training.'),
      controls, body
    );
    drawRealitySVG(host);
  }

  function drawRealitySVG(host) {
    const st = state.reality;
    const p = pal();
    const sHost = host.querySelector('[data-role="reality-svg"]');
    const leg = host.querySelector('[data-role="reality-legend"]');

    if (st.tab === 'inversion') {
      const W = 940, H = 354;
      const pad = { l: 84, r: 96, t: 28, b: 36 };
      const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': '400-step vs 240 TPP inversion' });
      addArrow(svg, 'arr-fade', p.rose);
      addArrow(svg, 'arr-keep', p.blue);

      const xMin = -0.044, xMax = 0.006;
      const xMap = v => pad.l + ((v - xMin) / (xMax - xMin)) * (W - pad.l - pad.r);
      const rowH = (H - pad.t - pad.b) / 9;

      svg.appendChild(svgEl('rect', { x: pad.l, y: pad.t, width: xMap(0) - pad.l, height: H - pad.t - pad.b, fill: p.blueTint }));
      for (const xv of [-0.04, -0.03, -0.02, -0.01, 0, 0.005]) {
        const x = xMap(xv);
        svg.appendChild(svgEl('line', { x1: x, y1: pad.t, x2: x, y2: H - pad.b, stroke: xv === 0 ? p.axis : p.grid, 'stroke-width': xv === 0 ? 1.8 : 1 }));
        svg.appendChild(haloText({ x, y: H - 12, 'text-anchor': 'middle', fill: p.muted, 'font-size': 11, 'font-family': 'var(--font-mono)' }, xv === 0 ? '0.000' : signed(xv, 3)));
      }
      svg.appendChild(haloText({ x: pad.l + 8, y: pad.t + 14, fill: p.blueDeep, 'font-size': 11, 'font-weight': 650 }, tr('← Legendre-Block 领先', '← Legendre-Block ahead')));
      svg.appendChild(haloText({ x: xMap(0) + 8, y: pad.t + 14, fill: p.roseDeep, 'font-size': 11, 'font-weight': 650 }, tr('落后 →', 'Trails →')));

      DATA.short_400.forEach((sRow, idx) => {
        const fRow = DATA.full_scale[sRow.tier].blocks[sRow.block];
        const y = pad.t + (idx + 0.5) * rowH + 6;
        const xShort = xMap(sRow.means[3]);
        const xFinal = xMap(fRow.dbpb);
        const keptWin = fRow.dbpb < -0.0001;
        const col = keptWin ? p.blue : p.rose;

        if (idx > 0 && idx % 3 === 0) {
          svg.appendChild(svgEl('line', { x1: pad.l, y1: y - rowH / 2, x2: W - pad.r, y2: y - rowH / 2, stroke: p.grid, 'stroke-width': 1, 'stroke-dasharray': '3 3' }));
        }
        svg.appendChild(haloText({ x: pad.l - 12, y: y + 4, 'text-anchor': 'end', fill: p.strong, 'font-size': 12.2, 'font-weight': 650 }, sRow.cell));

        const stopX = xFinal - (xFinal > xShort ? 7 : -7);
        if (Math.abs(xFinal - xShort) > 12) {
          svg.appendChild(svgEl('line', {
            x1: xShort, y1: y, x2: stopX, y2: y,
            stroke: col, 'stroke-width': 2.2, opacity: 0.72,
            'marker-end': keptWin ? 'url(#arr-keep)' : 'url(#arr-fade)'
          }));
        }
        const cShort = svgEl('circle', { cx: xShort, cy: y, r: 5, fill: p.bg, stroke: p.lav, 'stroke-width': 2.2 });
        bindTip(cShort, `${sRow.cell} · ${tr('400 步 3 种子均值', '400-step 3-seed mean')}`, [
          ['400-step ΔBPB', signed(sRow.means[3], 5)],
          ['200→400 fade', `−${sRow.shrink_pct}%`],
          ['240 TPP ΔBPB', signed(fRow.dbpb, 6)],
        ]);
        svg.appendChild(cShort);

        const cFin = svgEl('circle', { cx: xFinal, cy: y, r: 5.5, fill: col, stroke: p.bg, 'stroke-width': 1.5 });
        bindTip(cFin, `${sRow.cell} · ${tr('240 TPP 终评', '240 TPP Final')}`, [
          ['240 TPP ΔBPB', signed(fRow.dbpb, 6)],
          ['400-step ΔBPB', signed(sRow.means[3], 5)],
          ['240 TPP ΔCORE', signed(fRow.dcore, 3)],
        ]);
        svg.appendChild(cFin);

        svg.appendChild(haloText({ x: W - pad.r + 12, y: y + 4, fill: col, 'font-size': 11.5, 'font-weight': 700, 'font-family': 'var(--font-mono)' }, signed(fRow.dbpb, 5)));
      });
      sHost.replaceChildren(svg);
      leg.innerHTML = `
        <span><i class="dot" style="background:transparent;border:2.2px solid ${p.lav}"></i>${tr('400 步 3 种子均值 ΔBPB', '400-step 3-seed mean ΔBPB')}</span>
        <span><i class="dot" style="background:${p.blue}"></i>${tr('240 TPP 终评仍领先', '240 TPP still ahead')}</span>
        <span><i class="dot" style="background:${p.rose}"></i>${tr('240 TPP 持平或落后', '240 TPP tied or behind')}</span>`;
      return;
    }

    const sc = DATA.full_scale[st.scale];
    const W = 940, H = 310;
    const pad = { l: 64, r: 100, t: 26, b: 40 };
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': st.scale + ' trajectory' });
    const blocks = ['2L', '4L', '8L'];
    const cols = [p.blue, p.lav, p.rose];
    const dashes = ['', '6 3', '2 2'];

    const allVals = blocks.flatMap(b => sc.blocks[b].milestones.map(m => m.dbpb));
    const yMin = Math.min(-0.0015, Math.min(...allVals) - 0.0008);
    const yMax = Math.max(0.0015, Math.max(...allVals) + 0.0008);
    const xMap = pct => pad.l + ((pct - 42) / 60) * (W - pad.l - pad.r);
    const yMap = v => pad.t + ((yMax - v) / (yMax - yMin)) * (H - pad.t - pad.b);

    svg.appendChild(svgEl('rect', { x: pad.l, y: yMap(0), width: W - pad.l - pad.r, height: Math.max(0, H - pad.b - yMap(0)), fill: p.blueTint }));
    const stepY = (yMax - yMin) > 0.006 ? 0.002 : 0.001;
    for (let v = Math.ceil(yMin / stepY) * stepY; v <= yMax + 1e-6; v += stepY) {
      const y = yMap(v);
      const isZ = Math.abs(v) < 1e-6;
      svg.appendChild(svgEl('line', { x1: pad.l, y1: y, x2: W - pad.r, y2: y, stroke: isZ ? p.axis : p.grid, 'stroke-width': isZ ? 1.6 : 1 }));
      svg.appendChild(haloText({ x: pad.l - 8, y: y + 4, 'text-anchor': 'end', fill: p.muted, 'font-size': 11, 'font-family': 'var(--font-mono)' }, isZ ? '0.000' : signed(v, 3)));
    }
    for (const pct of [50, 75, 100]) {
      const x = xMap(pct);
      svg.appendChild(svgEl('line', { x1: x, y1: pad.t, x2: x, y2: H - pad.b, stroke: p.grid, 'stroke-width': 1, 'stroke-dasharray': '2 3' }));
      svg.appendChild(haloText({ x, y: H - 14, 'text-anchor': 'middle', fill: p.muted, 'font-size': 11 }, `${pct}% ${tr('进度', 'progress')}`));
    }

    const endLabels = [];
    blocks.forEach((b, bi) => {
      const ms = sc.blocks[b].milestones;
      const pts = ms.map(m => `${xMap(m.pct)},${yMap(m.dbpb)}`).join(' ');
      svg.appendChild(svgEl('polyline', { points: pts, fill: 'none', stroke: cols[bi], 'stroke-width': 2.8, ...(dashes[bi] ? { 'stroke-dasharray': dashes[bi] } : {}) }));
      ms.forEach(m => {
        const cx = xMap(m.pct), cy = yMap(m.dbpb);
        const dot = svgEl('circle', { cx, cy, r: 5, fill: cols[bi], stroke: p.bg, 'stroke-width': 1.6 });
        bindTip(dot, `${st.scale}-${b} · ${m.pct}% (${m.tokens_b}B tok)`, [
          [tr('评测类型', 'Eval'), m.kind === 'final' ? tr('全量终评', 'Full Final') : (m.kind === 'cross' ? tr('等量全评', 'Cross Full') : tr('配对中评', 'Matched Mid'))],
          ['Legendre-Block BPB', fmt(m.stleg_bpb, 6)],
          ['Block BPB', fmt(m.block_bpb, 6)],
          ['ΔBPB', signed(m.dbpb, 6)],
          ['ΔCORE', m.dcore != null ? signed(m.dcore, 3) : '—'],
        ]);
        svg.appendChild(dot);
      });
      const last = ms[ms.length - 1];
      endLabels.push({ b, col: cols[bi], y: yMap(last.dbpb), val: last.dbpb });
    });
    endLabels.sort((a, b) => a.y - b.y);
    for (let i = 1; i < endLabels.length; i++) {
      if (endLabels[i].y - endLabels[i - 1].y < 16) endLabels[i].y = endLabels[i - 1].y + 16;
    }
    endLabels.forEach(l => {
      svg.appendChild(haloText({ x: xMap(100) + 12, y: l.y + 4, fill: l.col, 'font-size': 11.8, 'font-weight': 700, 'font-family': 'var(--font-mono)' }, `${l.b} ${signed(l.val, 4)}`));
    });
    sHost.replaceChildren(svg);
    leg.innerHTML = blocks.map((b, i) => `<span><i style="background:${cols[i]}"></i>${st.scale}-${b}</span>`).join('');
  }

  /* ==================== Figure 5: Pareto, Order-Shuffle & Fusion Cost ==================== */
  function renderCost(host) {
    const st = state.cost;
    const controls = [
      seg('cost', 'tab', [
        ['pareto', tr('吞吐 vs BPB', 'Speed vs. BPB')],
        ['shuffle', tr('打乱顺序对照', 'Order-Shuffle Test')],
        ['fusion', tr('算子融合开销', 'Kernel Fusion Cost')],
      ], st.tab),
      st.tab === 'pareto' ? seg('cost', 'scale', [['S0', 'S0'], ['S1', 'S1'], ['S2', 'S2']], st.scale, 'rose') : '',
      st.tab === 'fusion' ? seg('cost', 'metric', [['ms', tr('单步耗时 (ms)', 'Step Time (ms)')], ['gib', tr('峰值显存 (GiB)', 'Peak Memory (GiB)')]], st.metric, 'lav') : '',
    ].join('');

    const capMap = {
      pareto: tr('横轴是 8×H200 吞吐（越靠右越快），纵轴是全量 BPB（越靠下越好）；右下角最划算。S2-2L 的 Legendre-Block 比 Full AttnRes 更快也更低，但在 S1 三档上全线落在 Block 的左上方。',
                 'Horizontal axis: 8×H200 training throughput (further right is faster). Vertical axis: full validation BPB (lower is better; bottom-right wins). At S2-2L, Legendre-Block edges under Full AttnRes at +52% speed, while Block dominates across S1.'),
      shuffle: tr('保持参数量和每个前缀的权重集合完全一致，只打乱权重分配给哪个子层（120 步配对）。四组 2L 短块全是乱序赢，只有 S2-8L 粗块是有序赢。',
                  'Keeping exact parameter count and weight multiset fixed while permuting which sublayer gets which weight (120 full-width steps). Scrambled weights beat ordered weights in all 4 short-block (2L) pairs; only S2-8L favors ordered.'),
      fusion: tr('单张 80 GB GPU 完整训练步实测（第 4–10 步中位数）。融合内核把步时压掉 31.6%、显存压掉 15.1%，但比原生 Block 还是多出 +4.68% 步时和 +8.24% 显存。',
                 'Single 80 GB GPU full training step (median of steps 4–10). Fusion cuts −31.6% step time and −15.1% memory vs. eager PyTorch, yet still costs +4.68% median step time and +8.24% memory over Block AttnRes.'),
    };

    host.innerHTML = card(
      tr('图 5 · 乱序反证与速度账', 'Figure 5 · Checks & Runtime Cost'), 'lav',
      tr('效果值不值这点开销？收益又是不是顺序带来的？', 'Does the Speed Trade-off Pay Off—and Did Order Actually Cause It?'),
      tr('切换标签查看吞吐-质量前沿、120 步打乱顺序实验以及融合内核实测。', 'Switch tabs to inspect the speed–BPB frontier, 120-step order-shuffle test, and fused kernel microbenchmarks.'),
      controls,
      `<div class="sl-svg-host" data-role="cost-svg"></div><div class="sl-legend" data-role="cost-legend"></div><p class="sl-caption">${capMap[st.tab]}</p>`
    );
    drawCostSVG(host);
  }

  function drawCostSVG(host) {
    const st = state.cost;
    const p = pal();
    const sHost = host.querySelector('[data-role="cost-svg"]');
    const leg = host.querySelector('[data-role="cost-legend"]');

    if (st.tab === 'pareto') {
      const sc = DATA.full_scale[st.scale];
      const W = 940, H = 330;
      const pad = { l: 70, r: 44, t: 28, b: 44 };
      const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Throughput vs BPB Pareto' });

      const pts = [
        { name: 'Standard Residual', tps: sc.residual.tps, bpb: sc.residual.bpb, core: sc.residual.core, kind: 'res' },
        { name: 'Full AttnRes', tps: sc.full.tps, bpb: sc.full.bpb, core: sc.full.core, kind: 'full' },
        ...['2L', '4L', '8L'].map(b => ({ name: 'Block ' + b, b, tps: sc.blocks[b].block_tps, bpb: sc.blocks[b].block_bpb, core: sc.blocks[b].block_core, kind: 'block' })),
        ...['2L', '4L', '8L'].map(b => ({ name: 'Legendre ' + b, b, tps: sc.blocks[b].stleg_tps, bpb: sc.blocks[b].stleg_bpb, core: sc.blocks[b].stleg_core, kind: 'leg' })),
      ];
      const xVals = pts.map(d => d.tps), yVals = pts.map(d => d.bpb);
      const xPad = (Math.max(...xVals) - Math.min(...xVals)) * 0.10;
      const yPad = (Math.max(...yVals) - Math.min(...yVals)) * 0.14;
      const xMin = Math.min(...xVals) - xPad, xMax = Math.max(...xVals) + xPad;
      const yMin = Math.min(...yVals) - yPad, yMax = Math.max(...yVals) + yPad;
      const xMap = v => pad.l + ((v - xMin) / (xMax - xMin)) * (W - pad.l - pad.r);
      const yMapStd = v => H - pad.b - ((v - yMin) / (yMax - yMin)) * (H - pad.t - pad.b);

      for (let i = 0; i <= 4; i++) {
        const yv = yMin + (i / 4) * (yMax - yMin);
        const y = yMapStd(yv);
        svg.appendChild(svgEl('line', { x1: pad.l, y1: y, x2: W - pad.r, y2: y, stroke: p.grid, 'stroke-width': 1 }));
        svg.appendChild(haloText({ x: pad.l - 8, y: y + 4, 'text-anchor': 'end', fill: p.muted, 'font-size': 10.8, 'font-family': 'var(--font-mono)' }, fmt(yv, 4)));
      }
      for (let i = 0; i <= 4; i++) {
        const xv = xMin + (i / 4) * (xMax - xMin);
        const x = xMap(xv);
        svg.appendChild(svgEl('line', { x1: x, y1: pad.t, x2: x, y2: H - pad.b, stroke: p.grid, 'stroke-width': 1 }));
        svg.appendChild(haloText({ x, y: H - 14, 'text-anchor': 'middle', fill: p.muted, 'font-size': 10.8, 'font-family': 'var(--font-mono)' }, (xv / 1e3).toFixed(0) + 'k'));
      }
      svg.appendChild(haloText({ x: W - pad.r - 6, y: H - pad.b - 10, 'text-anchor': 'end', fill: p.blueDeep, 'font-size': 11, 'font-weight': 650 }, tr('右下角更好：BPB 更低 ↓ · 吞吐更快 →', 'Better: lower BPB ↓ & faster →')));

      const blkPts = pts.filter(d => d.kind === 'block');
      const slPts = pts.filter(d => d.kind === 'leg');
      svg.appendChild(svgEl('polyline', { points: blkPts.map(d => `${xMap(d.tps)},${yMapStd(d.bpb)}`).join(' '), fill: 'none', stroke: p.rose, 'stroke-width': 2.2, 'stroke-dasharray': '6 3' }));
      svg.appendChild(svgEl('polyline', { points: slPts.map(d => `${xMap(d.tps)},${yMapStd(d.bpb)}`).join(' '), fill: 'none', stroke: p.blue, 'stroke-width': 2.5 }));

      pts.forEach(d => {
        const cx = xMap(d.tps), cy = yMapStd(d.bpb);
        let node;
        if (d.kind === 'full') node = svgEl('path', { d: diamond(cx, cy, 6.5), fill: p.lav, stroke: p.bg, 'stroke-width': 1.5 });
        else if (d.kind === 'res') node = svgEl('rect', { x: cx - 5, y: cy - 5, width: 10, height: 10, fill: p.stone, stroke: p.bg, 'stroke-width': 1.5 });
        else if (d.kind === 'block') node = svgEl('rect', { x: cx - 4.8, y: cy - 4.8, width: 9.6, height: 9.6, fill: p.bg, stroke: p.rose, 'stroke-width': 2.3 });
        else node = svgEl('circle', { cx, cy, r: 5.5, fill: p.blue, stroke: p.bg, 'stroke-width': 1.6 });
        bindTip(node, `${st.scale} · ${d.name}`, [
          ['Full BPB ↓', fmt(d.bpb, 6)],
          ['11-Task CORE ↑', fmt(d.core, 3)],
          ['8×H200 TPS', `${(d.tps / 1e3).toFixed(1)}k tok/s`],
        ]);
        svg.appendChild(node);

        let dx = 0, dy = -11, anchor = 'middle';
        if (d.kind === 'full') { dx = 10; dy = 4; anchor = 'start'; }
        else if (d.kind === 'res') { dx = -10; dy = 4; anchor = 'end'; }
        else if (d.kind === 'block') { dx = 8; dy = 15; anchor = 'start'; }
        else { dx = -8; dy = -10; anchor = 'end'; }
        if (st.scale === 'S0' && d.b === '2L' && d.kind === 'leg') { dy = -12; dx = -6; }
        if (st.scale === 'S2' && d.b === '2L' && d.kind === 'leg') { dy = 16; dx = -6; }
        const lbl = d.kind === 'block' ? `Block-${d.b}` : (d.kind === 'leg' ? `Leg-${d.b}` : d.name);
        const col = d.kind === 'leg' ? p.blueDeep : (d.kind === 'block' ? p.roseDeep : (d.kind === 'full' ? p.lavDeep : p.stone));
        svg.appendChild(haloText({ x: cx + dx, y: cy + dy, 'text-anchor': anchor, fill: col, 'font-size': 11, 'font-weight': 680 }, lbl));
      });
      sHost.replaceChildren(svg);
      leg.innerHTML = `
        <span><i class="dot" style="background:${p.blue}"></i>Legendre-Block (2L / 4L / 8L)</span>
        <span><i class="dash" style="color:${p.rose}"></i>Block AttnRes (2L / 4L / 8L)</span>
        <span><i class="dot" style="background:${p.lav}"></i>Full AttnRes</span>
        <span><i class="dot" style="background:${p.stone}"></i>Standard Residual</span>`;
      return;
    }

    if (st.tab === 'shuffle') {
      const W = 940, H = 310;
      const pad = { l: 120, r: 44, t: 28, b: 38 };
      const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Order shuffle counterfactual' });
      const xMin = -0.042, xMax = 0.012;
      const xMap = v => pad.l + ((v - xMin) / (xMax - xMin)) * (W - pad.l - pad.r);
      const rowH = (H - pad.t - pad.b) / DATA.shuffle_test.length;

      svg.appendChild(svgEl('rect', { x: pad.l, y: pad.t, width: xMap(0) - pad.l, height: H - pad.t - pad.b, fill: p.blueTint }));
      for (const xv of [-0.04, -0.03, -0.02, -0.01, 0, 0.01]) {
        const x = xMap(xv);
        svg.appendChild(svgEl('line', { x1: x, y1: pad.t, x2: x, y2: H - pad.b, stroke: xv === 0 ? p.axis : p.grid, 'stroke-width': xv === 0 ? 1.6 : 1 }));
        svg.appendChild(haloText({ x, y: H - 12, 'text-anchor': 'middle', fill: p.muted, 'font-size': 11, 'font-family': 'var(--font-mono)' }, xv === 0 ? '0.000' : signed(xv, 3)));
      }
      svg.appendChild(haloText({ x: pad.l + 8, y: pad.t + 14, fill: p.blueDeep, 'font-size': 11, 'font-weight': 650 }, tr('← 相对 Block 降幅更大（更好）', '← Stronger BPB gain vs Block')));

      DATA.shuffle_test.forEach((r, idx) => {
        const yMid = pad.t + (idx + 0.5) * rowH + 4;
        const bh = 14;
        svg.appendChild(haloText({ x: pad.l - 12, y: yMid + 4, 'text-anchor': 'end', fill: p.strong, 'font-size': 11.8, 'font-weight': 650 }, `${r.cell} · ${r.seed}`));

        const drawBar = (val, y, col, label) => {
          const x0 = xMap(Math.min(0, val)), x1 = xMap(Math.max(0, val));
          const rect = svgEl('rect', { x: x0, y, width: Math.max(2, x1 - x0), height: bh, rx: 3, fill: col, opacity: 0.9 });
          bindTip(rect, `${r.cell} (${r.seed}) · ${label}`, [
            [tr('有序权重 − Block', 'Ordered − Block'), signed(r.ordered, 6)],
            [tr('打乱权重 − Block', 'Scrambled − Block'), signed(r.shuffled, 6)],
            [tr('有序 − 乱序', 'Ordered − Scrambled'), signed(r.diff, 6)],
          ]);
          svg.appendChild(rect);
          const lx = val < 0 ? x0 - 6 : x1 + 6;
          svg.appendChild(haloText({ x: lx, y: y + 11, 'text-anchor': val < 0 ? 'end' : 'start', fill: col, 'font-size': 10.5, 'font-weight': 700, 'font-family': 'var(--font-mono)' }, signed(val, 4)));
        };
        drawBar(r.ordered, yMid - bh - 1.5, p.blue, tr('有序权重 (Legendre-Block)', 'Ordered (Legendre-Block)'));
        drawBar(r.shuffled, yMid + 1.5, p.rose, tr('打乱顺序对照', 'Scrambled Order'));
      });
      sHost.replaceChildren(svg);
      leg.innerHTML = `
        <span><i style="background:${p.blue}"></i>${tr('有序 Legendre 权重', 'Ordered Legendre weights')}</span>
        <span><i style="background:${p.rose}"></i>${tr('等参等权集打乱对照', 'Iso-param scrambled control')}</span>`;
      return;
    }

    const isMs = st.metric === 'ms';
    const W = 940, H = 310;
    const pad = { l: 58, r: 24, t: 28, b: 44 };
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Kernel fusion benchmark' });
    const rows = DATA.kernel_bench;
    const maxV = isMs ? 1150 : 76;
    const yMap = v => H - pad.b - (v / maxV) * (H - pad.t - pad.b);
    const ticks = isMs ? [0, 250, 500, 750, 1000] : [0, 20, 40, 60, 75];
    for (const v of ticks) {
      const y = yMap(v);
      svg.appendChild(svgEl('line', { x1: pad.l, y1: y, x2: W - pad.r, y2: y, stroke: p.grid, 'stroke-width': 1 }));
      svg.appendChild(haloText({ x: pad.l - 8, y: y + 4, 'text-anchor': 'end', fill: p.muted, 'font-size': 10.8, 'font-family': 'var(--font-mono)' }, isMs ? `${v} ms` : `${v} G`));
    }
    const slotW = (W - pad.l - pad.r) / rows.length;
    const bw = Math.min(20, slotW * 0.25);
    rows.forEach((r, idx) => {
      const cx = pad.l + (idx + 0.5) * slotW;
      const vals = isMs ? [r.block_ms, r.eager_ms, r.fused_ms] : [r.block_gib, r.eager_gib, r.fused_gib];
      const cols = [p.rose, p.lav, p.blue];
      const names = ['Block', 'Legendre-Block eager', 'Legendre-Block fused'];
      vals.forEach((v, j) => {
        const bx = cx + (j - 1.5) * (bw + 2);
        const by = yMap(v);
        const rect = svgEl('rect', { x: bx, y: by, width: bw, height: H - pad.b - by, rx: 3, fill: cols[j], opacity: j === 1 ? 0.62 : 0.92 });
        bindTip(rect, `${r.cell} · ${names[j]}`, [
          ['Block', `${r.block_ms} ms / ${r.block_gib} GiB`],
          ['Legendre-Block eager', `${r.eager_ms} ms / ${r.eager_gib} GiB`],
          ['Legendre-Block fused', `${r.fused_ms} ms / ${r.fused_gib} GiB`],
          [tr('融合 vs Block', 'Fused vs Block'), `${signed(r.step_pct, 2)}% time · ${signed(r.mem_pct, 2)}% mem`],
        ]);
        svg.appendChild(rect);
      });
      const pctStr = isMs ? `+${r.step_pct.toFixed(1)}%` : `+${r.mem_pct.toFixed(1)}%`;
      svg.appendChild(haloText({ x: cx, y: yMap(vals[1]) - 6, 'text-anchor': 'middle', fill: p.blueDeep, 'font-size': 9.8, 'font-weight': 700, 'font-family': 'var(--font-mono)' }, pctStr));
      svg.appendChild(haloText({ x: cx, y: H - 15, 'text-anchor': 'middle', fill: p.strong, 'font-size': 11, 'font-weight': 650 }, r.cell));
    });
    sHost.replaceChildren(svg);
    leg.innerHTML = `
      <span><i style="background:${p.rose}"></i>Block AttnRes</span>
      <span><i style="background:${p.lav};opacity:0.72"></i>Legendre-Block eager</span>
      <span><i style="background:${p.blue}"></i>Legendre-Block fused (${tr('上方为相对 Block 增量', 'labels = overhead vs Block')})</span>`;
  }

  /* ==================== Appendix & Credits ==================== */
  function renderAppendix(host) {
    const devRows = DATA.short_400.map(r => `<tr>
      <td>${r.cell}</td>
      <td>${signed(r.means[0], 6)}</td>
      <td>${signed(r.means[1], 6)}</td>
      <td>${signed(r.means[2], 6)}</td>
      <td><strong>${signed(r.means[3], 6)}</strong></td>
      <td>${r.seeds_400.map(v => signed(v, 5)).join(' / ')}</td>
    </tr>`).join('');

    const benchRows = DATA.kernel_bench.map(r => `<tr>
      <td>${r.cell}</td><td>${r.block_ms.toFixed(2)}</td><td>${r.eager_ms.toFixed(2)}</td><td><strong>${r.fused_ms.toFixed(2)}</strong></td>
      <td>+${r.step_pct.toFixed(2)}%</td><td>${r.block_gib.toFixed(2)}</td><td>${r.eager_gib.toFixed(2)}</td><td><strong>${r.fused_gib.toFixed(2)}</strong></td><td>+${r.mem_pct.toFixed(2)}%</td>
    </tr>`).join('');

    host.innerHTML = `<details class="sl-drawer">
      <summary>${tr('附录：训练配置明细、400 步 3 种子原始数据与融合微基准', 'Appendix: Training Setup, 400-Step 3-Seed Table & Kernel Microbenchmarks')}</summary>
      <div class="sl-drawer-body">
        <p style="margin-top:0"><strong>${tr('正式训练配置（240 TPP）', 'Full-Scale Training Setup (240 TPP)')}</strong>：${tr(
          '三档稠密 Pre-Norm Transformer 统一用 4,096 上下文、每步 262,144 tokens、BF16、AdamW、2% 线性预热加余弦退火、相同数据顺序与种子 42。S0：16×512（总参数 154.2M，主干 51.4M，47,055 步 / 12.34B tokens）；S1：24×640（250.4M / 121.9M，111,629 步 / 29.26B tokens）；S2：32×768（380.7M / 226.5M，207,406 步 / 54.37B tokens）。终评看 6 来源全量宏平均 BPB 和 11 项下游加权 CORE，全规模每格均为单种子。',
          'All three dense Pre-Norm Transformer tiers use 4,096 context, 262,144 tokens/step, BF16, AdamW, 2% linear warmup + cosine decay, identical data order, and seed 42. S0: 16×512 (154.2M total / 51.4M trunk, 47,055 steps, 12.34B tok); S1: 24×640 (250.4M / 121.9M, 111,629 steps, 29.26B tok); S2: 32×768 (380.7M / 226.5M, 207,406 steps, 54.37B tok). Final scores are 6-source full macro BPB and 11-task weighted CORE; each full-scale cell is single-seed.'
        )}</p>
        <h5 style="margin:14px 0 8px;color:var(--ink-strong)">${tr('表 A1 · 400 步 3 种子复验明细（ΔBPB = Legendre-Block − Block）', 'Table A1 · 400-Step 3-Seed Breakdown (ΔBPB = Legendre-Block − Block)')}</h5>
        <div class="sl-table-wrap"><table class="sl-table">
          <thead><tr><th>${tr('配置', 'Cell')}</th><th>200</th><th>300</th><th>360</th><th>400 (${tr('均值', 'Mean')})</th><th>${tr('三颗种子第 400 步各自差值', 'Per-Seed ΔBPB at Step 400')}</th></tr></thead>
          <tbody>${devRows}</tbody>
        </table></div>
        <h5 style="margin:16px 0 8px;color:var(--ink-strong)">${tr('表 A2 · 单张 80 GB GPU 融合微基准（第 4–10 步中位数）', 'Table A2 · Single 80 GB GPU Kernel Microbenchmark (Median of Steps 4–10)')}</h5>
        <div class="sl-table-wrap"><table class="sl-table">
          <thead><tr><th>${tr('配置', 'Cell')}</th><th>Block ms</th><th>eager ms</th><th>fused ms</th><th>Δtime</th><th>Block GiB</th><th>eager GiB</th><th>fused GiB</th><th>Δmem</th></tr></thead>
          <tbody>${benchRows}</tbody>
        </table></div>
      </div>
    </details>`;
  }

  function renderCredits(host) {
    host.innerHTML = `
      <div class="sl-refs" id="${lang === 'en' ? 'refs-en' : 'refs'}">
        <h4>${tr('参考资料', 'References')}</h4>
        <ol>
          <li id="${lang === 'en' ? 'ref-1-en' : 'ref-1'}">Kimi Team / Moonshot AI (2026). <em>Attention Residuals (AttnRes &amp; Block AttnRes)</em>. <a href="https://arxiv.org/abs/2603.15031" target="_blank" rel="noopener">arXiv:2603.15031</a>.</li>
          <li id="${lang === 'en' ? 'ref-2-en' : 'ref-2'}">Gu, A., Dao, T., Ermon, S., Rudra, A., &amp; Ré, C. (2020). <em>HiPPO: Recurrent Memory with Optimal Polynomial Projections</em>. <a href="https://arxiv.org/abs/2008.07669" target="_blank" rel="noopener">arXiv:2008.07669</a>.</li>
        </ol>
      </div>
      <div class="sl-foot">
        <span>${tr('作者：Yue Su, Guian Fang · 研究笔记（2026 年 12 月）', 'Authors: Yue Su, Guian Fang · Research Note (December 2026)')}</span>
        <span>${tr('中英双语交互版', 'Interactive Bilingual Edition')}</span>
      </div>`;
  }

  const RENDERERS = {
    mechanism: renderMechanism,
    math: renderMath,
    proxy: renderProxy,
    matrix: renderMatrix,
    reality: renderReality,
    cost: renderCost,
    appendix: renderAppendix,
    credits: renderCredits,
  };

  function renderSlot(name) {
    if (!copy) return;
    const el = copy.querySelector(`.sl-slot[data-figure="${name}"]`);
    if (el && RENDERERS[name]) RENDERERS[name](el);
  }
  function renderAll() { Object.keys(RENDERERS).forEach(renderSlot); }

  function buildNav() {
    const nav = $('#sl-nav');
    if (!nav) return;
    nav.innerHTML = NAV_ITEMS.map(([id, num, zh, en]) =>
      `<a href="#${nowID(id)}" data-nav="${id}"><span>${num}</span>${tr(zh, en)}</a>`
    ).join('');
    setupSpy();
  }

  function setupSpy() {
    if (spyObs) spyObs.disconnect();
    const links = new Map($$('#sl-nav a').map(a => [a.dataset.nav, a]));
    const heads = NAV_ITEMS.map(([id]) => document.getElementById(nowID(id))).filter(Boolean);
    if (!heads.length) return;
    const setActive = id => links.forEach((a, k) => a.classList.toggle('is-active', k === id));
    setActive(NAV_ITEMS[0][0]);
    if (!('IntersectionObserver' in window)) return;
    spyObs = new IntersectionObserver(entries => {
      const vis = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis.length) setActive(vis[0].target.id.replace(/-en$/, ''));
    }, { rootMargin: '-18% 0px -70% 0px', threshold: 0 });
    heads.forEach(h => spyObs.observe(h));
  }

  function setLang(next, updateUrl = true) {
    lang = next === 'zh' ? 'zh' : 'en';
    $$('.sl-lang button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
    $$('.sl-copy').forEach(el => {
      const active = el.getAttribute('lang') === lang;
      el.hidden = !active;
      if (active) copy = el;
    });
    const kicker = $('#sl-kicker');
    if (kicker) kicker.textContent = tr('研究笔记 · Yue Su, Guian Fang', 'Research Note · Yue Su, Guian Fang');
    buildNav();
    renderAll();
    if (updateUrl && window.history && window.history.replaceState) {
      const u = new URL(window.location.href);
      u.searchParams.set('lang', lang);
      window.history.replaceState(null, '', u.toString());
    }
  }

  root.addEventListener('click', ev => {
    const langBtn = ev.target.closest('.sl-lang button');
    if (langBtn) { setLang(langBtn.dataset.lang, true); return; }

    const ctl = ev.target.closest('[data-fig][data-key]');
    if (ctl && ctl.tagName === 'BUTTON') {
      const fig = ctl.dataset.fig, key = ctl.dataset.key, val = ctl.dataset.val;
      if (val === 'flip') state[fig][key] = !state[fig][key];
      else if (key === 'k' || key === 's') state[fig][key] = Number(val);
      else state[fig][key] = val;
      renderSlot(fig);
    }
  });

  root.addEventListener('input', ev => {
    const el = ev.target.closest('input[type="range"][data-fig="mechanism"]');
    if (!el) return;
    state.mechanism.s = Number(el.value);
    const slot = copy && copy.querySelector('.sl-slot[data-figure="mechanism"]');
    if (slot) drawMechanismSVGs(slot);
  });

  new MutationObserver(() => renderAll()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  const urlLang = new URLSearchParams(window.location.search).get('lang');
  setLang(urlLang === 'zh' ? 'zh' : 'en', false);
})();
