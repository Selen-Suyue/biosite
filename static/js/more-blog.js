(() => {
  'use strict';
  const root = document.getElementById('more-blog');
  if (!root) return;

  const $ = (s, e = root) => e.querySelector(s);
  const $$ = (s, e = root) => Array.from(e.querySelectorAll(s));
  const DATA = JSON.parse($('#more-data').textContent);
  const { results, models, weights, ablations, rank_spec } = DATA;
  const tipEl = $('#mo-tip');

  // Exclude d1024 G=128 from main sweeps/charts per author decision (keep d1024 focused on G=8,16,32)
  const isExcluded = (d, name) => Number(d) === 1024 && name === 'G=128';
  const trackResults = d => results[d].filter(x => !isExcluded(d, x.name));
  const result = (d, name) => trackResults(d).find(x => x.name === name);
  const baseline = d => result(d, 'iHC');
  const groups = d => trackResults(d).filter(x => x.g);
  const model = (d, name) => models[d + '/' + name];

  const bGain = (d, a) => (baseline(d).bpb - a.bpb) * 1e4;
  const cGain = (d, a) => a.core - baseline(d).core;
  const joint = (d, a) => {
    const gs = groups(d);
    const maxB = Math.max(...gs.map(x => bGain(d, x)));
    const maxC = Math.max(...gs.map(x => cGain(d, x)));
    return 0.5 * (bGain(d, a) / maxB + cGain(d, a) / maxC);
  };

  const fmt = (n, i = 2) => (+n).toFixed(i).replace(/^-0(\.0+)?$/, '0$1').replace('-', '−');
  const signed = (n, i = 2) => (Number((+n).toFixed(i)) > 0 ? '+' : '') + fmt(n, i);
  const num = (n, i = 2) => n == null ? '—' : fmt(n, i);
  const seq = n => Array.from({ length: n }, (_, i) => i);

  let lang = 'zh';
  let copy = null;
  let timer = null;
  let kernelObs = null;
  let spyObs = null;
  const tr = (zh, en) => (lang === 'en' ? en : zh);
  const plotters = new Map();
  const figures = {};

  const state = {
    kernels: { view: '1d', g: 2, step: 0, side: 'r', play: false, visible: false, visited: false, until: 0 },
    results: { track: 'all', sort: 'order' },
    trend: { width: 768, y: 'joint' },
    probes: { width: 768, m: 'G=16', layer: 'avg', sort: 'corr' },
    phase: { width: 768, y: 'joint' },
    clusters: { m: 'G=16', weighted: 'no' },
    intervention: { m: 'G=16', source: 0, type: 'drop' },
  };

  const NAV_ITEMS = [
    ['moc', '01', '引子', 'Prologue'],
    ['intro', '02', '动机与方法', 'Method'],
    ['sweep', '03', '主实验与粒度', 'Results & G'],
    ['gates', '04', '有效组数与秩', 'Effective Groups'],
    ['write', '05', '写门与匹配', 'Write & Match'],
    ['tasks', '06', '下游与分工', 'Tasks & Roles'],
    ['conclusions', '07', '小结', 'Takeaways'],
  ];
  const nowID = id => id + (lang === 'en' ? '-en' : '');

  // ==================== Tooltip Helpers ====================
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
    const pad = 14, w = tipEl.offsetWidth || 250, h = tipEl.offsetHeight || 120;
    const x = ev.clientX + pad + w > window.innerWidth ? ev.clientX - w - pad : ev.clientX + pad;
    const y = ev.clientY + pad + h > window.innerHeight ? ev.clientY - h - pad : ev.clientY + pad;
    tipEl.style.left = Math.max(8, x) + 'px';
    tipEl.style.top = Math.max(8, y) + 'px';
  }
  function hideTip() { if (tipEl) tipEl.style.opacity = '0'; }

  // ==================== DOM / UI Builders ====================
  const seg = (name, items, current, cls = '', label = name) =>
    `<div class="mo-seg ${cls}" role="group" aria-label="${label}">${items.map(x => {
      const [v, t] = Array.isArray(x) ? x : [x, x];
      return `<button type="button" data-set="${name}" data-val="${v}" aria-pressed="${String(v) === String(current)}">${t}</button>`;
    }).join('')}</div>`;

  const select = (name, items, current, label) =>
    `<label class="mo-select"><span>${label}</span><select data-set="${name}">${items.map(x => {
      const [v, t] = Array.isArray(x) ? x : [x, x];
      return `<option value="${v}" ${String(v) === String(current) ? 'selected' : ''}>${t}</option>`;
    }).join('')}</select></label>`;

  const drawer = (title, body, open = false) =>
    `<details class="mo-drawer"${open ? ' open' : ''}><summary>${title}</summary><div class="mo-drawer-body">${body}</div></details>`;

  const card = (tag, tagCls, title, sub, controlsHtml, bodyHtml) => `
    <article class="mo-card">
      <div class="mo-card-head">
        <div class="mo-card-title-wrap">
          <span class="mo-tag ${tagCls}">${tag}</span><h4>${title}</h4>
          ${sub ? `<p class="mo-card-sub">${sub}</p>` : ''}
        </div>
        ${controlsHtml ? `<div class="mo-controls">${controlsHtml}</div>` : ''}
      </div>
      <div class="mo-card-body">${bodyHtml}</div>
    </article>`;

  const svgEl = (tag, attrs, text) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, String(v));
    if (text != null) n.textContent = text;
    return n;
  };
  const svgHaloText = (attrs, text, halo = '#FFFFFF', width = 3.4) => svgEl('text', {
    'paint-order': 'stroke fill',
    stroke: halo,
    'stroke-width': width,
    'stroke-linejoin': 'round',
    'stroke-linecap': 'round',
    ...attrs,
  }, text);
  function addArrowMarker(svg, id, color) {
    let defs = svg.querySelector('defs');
    if (!defs) { defs = svgEl('defs'); svg.appendChild(defs); }
    const mk = svgEl('marker', { id, viewBox: '0 0 10 10', refX: '6', refY: '5', markerWidth: '6.5', markerHeight: '6.5', orient: 'auto-start-reverse' });
    mk.appendChild(svgEl('path', { d: 'M 1 1.5 L 8.5 5 L 1 8.5 z', fill: color }));
    defs.appendChild(mk);
  }
  const diamondPath = (cx, cy, r) => `M${cx},${cy - r} L${cx + r},${cy} L${cx},${cy + r} L${cx - r},${cy} Z`;

  // ==================== 1. Group Conv Animation (2D <-> 1D Interleaved) ====================
  const STREAM_COLS = ['#5A7FAE', '#CA6F6F', '#9078A8', '#616B78'];
  const STREAM_TINTS = ['#F0F4F8', '#FBF2F3', '#F4F1F8', '#F4F5F7'];
  const GROUP_BGS = ['#F0F4F8', '#FBF2F3', '#F4F1F8', '#F4F5F7', '#EDF5F4', '#F8F2F6', '#EEF2F8', '#F5F3F1'];
  const GROUP_STROKES = ['#83A1C7', '#C89CA3', '#AAA1C2', '#9AA3AE', '#7EA8A4', '#C196A8', '#7C96BA', '#9C968F'];
  const DEMO_R = [
    [0.80, 0.20, 0.40, 0.10], [0.50, 0.60, 0.10, 0.30],
    [0.25, 0.15, 0.90, 0.20], [0.20, 0.10, 0.50, 0.80],
    [0.10, 0.65, 0.30, 0.15], [0.60, 0.40, 0.30, 0.70],
    [0.40, 0.20, 0.80, 0.50], [0.35, 0.80, 0.05, 0.30],
  ];
  const DEMO_W = [
    [0.30, 1.20, 0.40, 0.80], [1.00, 0.20, 1.30, 0.40],
    [0.90, 0.50, 0.60, 1.20], [0.60, 0.70, 0.20, 1.50],
    [1.10, 0.10, 0.90, 0.30], [0.40, 0.20, 1.60, 0.80],
    [0.30, 1.20, 0.40, 0.10], [0.70, 0.20, 0.10, 0.90],
  ];
  const SAMPLE_X = [
    [1.0, 2.0, 3.0, 4.0], [2.0, 1.0, 2.0, 3.0], [1.5, 3.0, 2.0, 1.0], [3.0, 1.0, 1.5, 2.0],
    [2.0, 2.5, 1.0, 3.0], [1.0, 3.0, 2.5, 1.5], [2.5, 1.5, 3.0, 1.0], [1.5, 2.0, 1.0, 3.5],
  ];
  const SAMPLE_Y = [2.0, 1.5, 2.5, 1.0, 2.0, 1.5, 2.0, 1.0];
  const kernelAt = (g, i) => Math.floor((i * g) / 8);

  figures.kernels = s => {
    const isR = s.side === 'r';
    const controls = [
      seg('view', [['1d', tr('一维拼接卷积 (1D)', '1D Interleaved')], ['2d', tr('流矩阵 (4 × C)', 'Stream Grid (4×C)')]], s.view, 'blue', tr('视角', 'View')),
      seg('g', [[1, 'G=1 (iHC)'], [2, 'G=2'], [4, 'G=4'], [8, tr('G=8 (逐维)', 'G=8 (Ch-wise)')]], s.g, '', 'G'),
      seg('side', [['r', tr('读 · Conv1d', 'Read · Conv1d')], ['w', tr('写 · Deconv1d', 'Write · Deconv1d')]], s.side, 'lav', tr('方向', 'Direction')),
    ].join('');

    const body = `
      <div class="conv-stage-wrap"><div class="conv-svg-host"></div></div>
      <div class="conv-readout ${isR ? '' : 'is-w'}">
        <div class="conv-status"></div>
        <div class="conv-eq"></div>
      </div>
      <div class="conv-bar">
        <div class="mo-controls">
          <button type="button" class="mo-btn primary" data-set="play" data-val="flip">${s.play ? tr('⏸ 暂停', '⏸ Pause') : tr('▶ 播放卷积', '▶ Play')}</button>
          <button type="button" class="mo-btn" data-set="step" data-val="-1">← ${tr('上一通道', 'Prev')}</button>
          <button type="button" class="mo-btn" data-set="step" data-val="1">${tr('下一通道', 'Next')} →</button>
          <span style="font-size:12px;color:var(--muted)">${tr('也可以直接点击任意通道块跳转', 'Or click any channel block directly')}</span>
        </div>
        <div class="conv-stream-key">
          ${seq(4).map(k => `<span><i style="background:${STREAM_COLS[k]}"></i>${tr('流 ', 'S')}${k + 1}</span>`).join('')}
        </div>
      </div>
      <div class="mo-caption ${isR ? 'blue' : ''}">
        ${s.view === '1d'
          ? tr('<b>一维拼接卷积视角：</b>把 4 条残差流按通道交错拼成长度 <code>4×C</code> 的一维向量，每 4 个相邻位置恰好是同一通道的 4 条流。<code>G = 1</code> 时整条向量共用 1 个长度为 4、步长为 4 的核（iHC）；增加到 <code>G</code> 组后，每 <code>C/G</code> 个通道块切换一套专属核（<code>G = C</code> 即逐通道）。',
               '<b>1D Interleaved View:</b> Interleaving 4 streams channel-by-channel yields a 1D vector of length <code>4×C</code>, where every 4 adjacent slots belong to one channel. At <code>G = 1</code> one kernel of size 4, stride 4 slides across all slots (iHC); with <code>G</code> groups, a distinct kernel handles each block of <code>C/G</code> channels (<code>G = C</code> is channel-wise).')
          : tr('<b>流矩阵视角（4 × C）：</b>同一 token 展开为 4 行（残差流）× C 列（通道）。虚线划分 <code>G</code> 个通道组，每组共享一套读/写核系数；子层输入 <code>u</code> 与输出 <code>y</code> 依然维持单流宽度 <code>C</code>，Attention/FFN 只计算一次。',
               '<b>Stream Grid View (4 × C):</b> One token laid out as 4 streams × C channels. Dashed boundaries separate <code>G</code> channel groups, each sharing its own read/write kernel while sublayer input <code>u</code> and output <code>y</code> stay at width <code>C</code>.')}
      </div>`;

    return card(
      tr('方法动图 · GROUP CONV', 'METHOD DEMO · GROUP CONV'),
      'blue',
      tr('多流残差的分段一维卷积：在「流矩阵」与「一维拼接」之间切换', 'Grouped 1D Convolution on Multi-Stream Residuals: 4×C Grid vs. 1D Interleaved View'),
      tr('以 4 条残差流、8 个通道作示意（数值为演示权重）；支持切换分组数 G 与读写方向', 'Illustrative 4-stream × 8-channel token; toggle group count G, view layout, and read/write direction'),
      controls,
      body
    );
  };

  function drawKernels(el, s) {
    const host = $('.conv-svg-host', el);
    if (!host) return;
    const isR = s.side === 'r';
    const step = s.step;
    const gIdx = kernelAt(s.g, step);
    const kChar = String.fromCharCode(65 + gIdx);
    const palette = isR ? DEMO_R : DEMO_W;
    const activeW = palette[gIdx];
    const accent = isR ? '#5A7FAE' : '#CA6F6F';
    const accentDeep = isR ? '#4A688A' : '#965C66';
    const accentBg = isR ? '#F0F4F8' : '#FBF2F3';
    const chansPerGroup = 8 / s.g;

    const W = 980, H = s.view === '1d' ? 316 : 332;
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': tr('分组卷积交互示意图', 'Grouped convolution animation') });
    svg.appendChild(svgEl('rect', { x: 0, y: 0, width: W, height: H, fill: '#FFFFFF' }));
    addArrowMarker(svg, 'conv-arr', accent);

    if (s.view === '1d') {
      // ===== 1D INTERLEAVED CONCATENATED VIEW =====
      const ml = 34, mr = 34;
      const usableW = W - ml - mr;
      const blockGap = 10;
      const blockW = (usableW - blockGap * 7) / 8;
      const slotGap = 2.5;
      const slotW = (blockW - slotGap * 3) / 4;
      const topY = 74;
      const slotH = 44;

      // Section label
      svg.appendChild(svgEl('text', { x: ml, y: 24, fill: '#23282D', 'font-size': 12.5, 'font-weight': 700 },
        tr('交错拼接后的一维残差向量 v ∈ ℝ^(4×C)（每 4 格 = 同一通道的 4 条流）', 'Interleaved 1D Residual Vector v ∈ ℝ^(4×C) (every 4 slots = 4 streams of 1 channel)')));
      svg.appendChild(svgEl('text', { x: W - mr, y: 24, 'text-anchor': 'end', fill: '#7A8288', 'font-size': 11.5 },
        tr('kernel = 4 · stride = 4 · 共 ' + s.g + ' 套核', 'kernel = 4 · stride = 4 · ' + s.g + ' kernel(s)')));

      // Group brackets on top
      for (let g = 0; g < s.g; g++) {
        const c0 = g * chansPerGroup, c1 = c0 + chansPerGroup - 1;
        const xL = ml + c0 * (blockW + blockGap) - 3;
        const xR = ml + c1 * (blockW + blockGap) + blockW + 3;
        const activeG = g === gIdx;
        svg.appendChild(svgEl('rect', {
          x: xL, y: 38, width: xR - xL, height: 90, rx: 9,
          fill: activeG ? accentBg : '#F7F9FC',
          stroke: activeG ? accent : '#DCE3EC',
          'stroke-width': activeG ? 1.8 : 1,
          'stroke-dasharray': activeG ? '' : '4 3',
        }));
        svg.appendChild(svgEl('text', {
          x: (xL + xR) / 2, y: 54, 'text-anchor': 'middle',
          fill: activeG ? accentDeep : '#616B78', 'font-size': 11.2, 'font-weight': 700,
        }, tr(`核 ${String.fromCharCode(65 + g)} · Ch ${c0 + 1}${chansPerGroup > 1 ? '–' + (c1 + 1) : ''}`,
              `Kernel ${String.fromCharCode(65 + g)} · Ch ${c0 + 1}${chansPerGroup > 1 ? '–' + (c1 + 1) : ''}`)));
      }

      // 8 blocks × 4 interleaved stream slots
      for (let c = 0; c < 8; c++) {
        const bx = ml + c * (blockW + blockGap);
        const isCur = c === step;
        const grp = svgEl('g', { style: 'cursor:pointer' });
        grp.addEventListener('click', () => set('kernels', 'col', c));

        // Channel label
        grp.appendChild(svgEl('text', {
          x: bx + blockW / 2, y: topY - 6, 'text-anchor': 'middle',
          fill: isCur ? accentDeep : '#7A8288', 'font-size': 10.5, 'font-weight': isCur ? 700 : 500,
        }, `c${c + 1}`));

        // 4 stream slots
        const kw = palette[kernelAt(s.g, c)];
        for (let k = 0; k < 4; k++) {
          const sx = bx + k * (slotW + slotGap);
          const alpha = Math.min(1, 0.22 + 0.78 * (kw[k] / (isR ? 1.0 : 1.8)));
          grp.appendChild(svgEl('rect', {
            x: sx, y: topY, width: slotW, height: slotH, rx: 4,
            fill: STREAM_COLS[k], opacity: isCur ? Math.max(0.45, alpha) : alpha * 0.65,
          }));
          grp.appendChild(svgEl('text', {
            x: sx + slotW / 2, y: topY + 17, 'text-anchor': 'middle',
            fill: '#FFFFFF', 'font-size': 9.2, 'font-weight': 700,
          }, `s${k + 1}`));
          grp.appendChild(svgEl('text', {
            x: sx + slotW / 2, y: topY + 34, 'text-anchor': 'middle',
            fill: '#FFFFFF', 'font-size': 8.6, opacity: 0.92,
          }, kw[k].toFixed(1)));
        }

        // Active sliding window frame
        if (isCur) {
          grp.appendChild(svgEl('rect', {
            x: bx - 3, y: topY - 3, width: blockW + 6, height: slotH + 6, rx: 6,
            fill: 'none', stroke: accent, 'stroke-width': 2.5,
          }));
        }
        svg.appendChild(grp);
      }

      // Sliding kernel badge in the middle
      const activeBx = ml + step * (blockW + blockGap);
      const activeCx = activeBx + blockW / 2;
      const kernelBoxW = 248, kernelBoxH = 38;
      const kernelBoxX = Math.max(ml, Math.min(W - mr - kernelBoxW, activeCx - kernelBoxW / 2));
      const kernelBoxY = 160;
      const outY = 236, outH = 44;

      // Wires between active 4 slots and kernel box, and kernel box to output channel
      for (let k = 0; k < 4; k++) {
        const sx = activeBx + k * (slotW + slotGap) + slotW / 2;
        const tx = kernelBoxX + 46 + k * 52;
        if (isR) {
          svg.appendChild(svgEl('path', {
            d: `M${sx},${topY + slotH + 4} C${sx},${topY + slotH + 22} ${tx},${kernelBoxY - 18} ${tx},${kernelBoxY - 3}`,
            fill: 'none', stroke: STREAM_COLS[k], 'stroke-width': 1.8, opacity: 0.8,
          }));
        } else {
          svg.appendChild(svgEl('path', {
            d: `M${tx},${kernelBoxY - 2} C${tx},${kernelBoxY - 18} ${sx},${topY + slotH + 22} ${sx},${topY + slotH + 6}`,
            fill: 'none', stroke: STREAM_COLS[k], 'stroke-width': 1.8, opacity: 0.85,
            'marker-end': 'url(#conv-arr)',
          }));
        }
      }

      // Kernel pill
      svg.appendChild(svgEl('rect', {
        x: kernelBoxX, y: kernelBoxY, width: kernelBoxW, height: kernelBoxH, rx: 9,
        fill: '#FFFFFF', stroke: accent, 'stroke-width': 2,
      }));
      svg.appendChild(svgEl('text', {
        x: kernelBoxX + 12, y: kernelBoxY + 23, fill: accentDeep, 'font-size': 11.5, 'font-weight': 750,
      }, `K_${kChar}:`));
      for (let k = 0; k < 4; k++) {
        const px = kernelBoxX + 48 + k * 48;
        svg.appendChild(svgEl('rect', { x: px, y: kernelBoxY + 8, width: 42, height: 22, rx: 5, fill: STREAM_TINTS[k], stroke: STREAM_COLS[k], 'stroke-width': 1 }));
        svg.appendChild(svgEl('text', { x: px + 21, y: kernelBoxY + 23, 'text-anchor': 'middle', fill: '#23282D', 'font-size': 10.6, 'font-weight': 700 }, activeW[k].toFixed(2)));
      }

      // Wire between kernel box and sublayer vector cell
      if (isR) {
        svg.appendChild(svgEl('line', {
          x1: activeCx, y1: kernelBoxY + kernelBoxH + 2, x2: activeCx, y2: outY - 7,
          stroke: accent, 'stroke-width': 2.2, 'marker-end': 'url(#conv-arr)',
        }));
      } else {
        svg.appendChild(svgEl('line', {
          x1: activeCx, y1: outY - 4, x2: activeCx, y2: kernelBoxY + kernelBoxH + 7,
          stroke: accent, 'stroke-width': 2.2, 'marker-end': 'url(#conv-arr)',
        }));
      }

      // Bottom 8-dim sublayer vector row
      svg.appendChild(svgEl('text', { x: ml, y: outY + outH + 22, fill: '#23282D', 'font-size': 12.2, 'font-weight': 700 },
        isR ? tr('子层输入向量 u ∈ ℝ^C（送入 Attention / FFN，宽度仍为 C）', 'Sublayer input vector u ∈ ℝ^C (fed into Attention / FFN at width C)')
            : tr('子层输出向量 y = F(u) ∈ ℝ^C（经反卷积写回 4 条残差流）', 'Sublayer output vector y = F(u) ∈ ℝ^C (expanded back to 4 streams via Deconv1d)')));

      for (let c = 0; c < 8; c++) {
        const bx = ml + c * (blockW + blockGap);
        const isCur = c === step;
        const w = palette[kernelAt(s.g, c)];
        const val = isR
          ? w.reduce((acc, wk, k) => acc + wk * SAMPLE_X[c][k], 0)
          : SAMPLE_Y[c];
        const grp = svgEl('g', { style: 'cursor:pointer' });
        grp.addEventListener('click', () => set('kernels', 'col', c));
        grp.appendChild(svgEl('rect', {
          x: bx + 8, y: outY, width: blockW - 16, height: outH, rx: 8,
          fill: isCur ? accent : '#F7F9FC',
          stroke: isCur ? accentDeep : '#CFD8E3',
          'stroke-width': isCur ? 2 : 1.1,
        }));
        grp.appendChild(svgEl('text', {
          x: bx + blockW / 2, y: outY + 18, 'text-anchor': 'middle',
          fill: isCur ? '#FFFFFF' : '#7A8288', 'font-size': 10.2, 'font-weight': 600,
        }, `${isR ? 'u' : 'y'}${c + 1}`));
        grp.appendChild(svgEl('text', {
          x: bx + blockW / 2, y: outY + 35, 'text-anchor': 'middle',
          fill: isCur ? '#FFFFFF' : '#23282D', 'font-size': 12, 'font-weight': 700,
        }, val.toFixed(2)));
        svg.appendChild(grp);
      }
    } else {
      // ===== 2D STREAM × CHANNEL MATRIX VIEW =====
      const ml = 88, mr = 28;
      const gridW = W - ml - mr;
      const colGap = 10;
      const colW = (gridW - colGap * 7) / 8;
      const rowH = 34, rowGap = 6;
      const topY = 60;

      svg.appendChild(svgEl('text', { x: ml, y: 22, fill: '#23282D', 'font-size': 12.5, 'font-weight': 700 },
        tr('残差流矩阵 X ∈ ℝ^(4×C)（4 条并行残差流 × 8 个通道，划分为 ' + s.g + ' 个通道组）',
           'Multi-Stream Matrix X ∈ ℝ^(4×C) (4 parallel streams × 8 channels, split into ' + s.g + ' group(s))')));

      // Group header pills & group dividers
      for (let g = 0; g < s.g; g++) {
        const c0 = g * chansPerGroup, c1 = c0 + chansPerGroup - 1;
        const xL = ml + c0 * (colW + colGap) - 3;
        const xR = ml + c1 * (colW + colGap) + colW + 3;
        const activeG = g === gIdx;
        svg.appendChild(svgEl('rect', {
          x: xL, y: 34, width: xR - xL, height: 22, rx: 6,
          fill: activeG ? accentBg : '#F4F6F9', stroke: activeG ? accent : '#DCE3EC', 'stroke-width': activeG ? 1.5 : 1,
        }));
        svg.appendChild(svgEl('text', {
          x: (xL + xR) / 2, y: 49, 'text-anchor': 'middle',
          fill: activeG ? accentDeep : '#616B78', 'font-size': 11, 'font-weight': 700,
        }, tr(`组 ${g + 1} · 核 ${String.fromCharCode(65 + g)}`, `Group ${g + 1} · K_${String.fromCharCode(65 + g)}`)));
        if (g > 0) {
          svg.appendChild(svgEl('line', {
            x1: xL - 2, y1: topY - 2, x2: xL - 2, y2: topY + 4 * rowH + 3 * rowGap + 2,
            stroke: '#B4BCC6', 'stroke-dasharray': '4 3', 'stroke-width': 1.4,
          }));
        }
      }

      // Row stream labels
      for (let k = 0; k < 4; k++) {
        const ry = topY + k * (rowH + rowGap);
        svg.appendChild(svgEl('rect', { x: 16, y: ry + 4, width: 62, height: rowH - 8, rx: 6, fill: STREAM_TINTS[k], stroke: STREAM_COLS[k], 'stroke-width': 1 }));
        svg.appendChild(svgEl('text', { x: 47, y: ry + rowH / 2 + 4, 'text-anchor': 'middle', fill: STREAM_COLS[k], 'font-size': 11.2, 'font-weight': 700 },
          tr(`流 ${k + 1}`, `Stream ${k + 1}`)));
      }

      // 4x8 matrix cells
      const matBottom = topY + 4 * rowH + 3 * rowGap;
      for (let c = 0; c < 8; c++) {
        const cx = ml + c * (colW + colGap);
        const isCur = c === step;
        const kw = palette[kernelAt(s.g, c)];
        const grp = svgEl('g', { style: 'cursor:pointer' });
        grp.addEventListener('click', () => set('kernels', 'col', c));
        for (let k = 0; k < 4; k++) {
          const ry = topY + k * (rowH + rowGap);
          const alpha = Math.min(1, 0.14 + 0.78 * (kw[k] / (isR ? 1.0 : 1.8)));
          grp.appendChild(svgEl('rect', {
            x: cx, y: ry, width: colW, height: rowH, rx: 6,
            fill: accent, opacity: isCur ? Math.max(0.28, alpha) : alpha * 0.55,
          }));
          grp.appendChild(svgEl('text', {
            x: cx + colW / 2, y: ry + rowH / 2 + 4, 'text-anchor': 'middle',
            fill: (isCur && alpha > 0.45) || alpha > 0.6 ? '#FFFFFF' : '#23282D',
            'font-size': 11.5, 'font-weight': isCur ? 700 : 550,
          }, kw[k].toFixed(2)));
        }
        if (isCur) {
          grp.appendChild(svgEl('rect', {
            x: cx - 3, y: topY - 3, width: colW + 6, height: matBottom - topY + 6, rx: 8,
            fill: 'none', stroke: accentDeep, 'stroke-width': 2.4,
          }));
        }
        grp.appendChild(svgEl('text', {
          x: cx + colW / 2, y: matBottom + 18, 'text-anchor': 'middle',
          fill: isCur ? accentDeep : '#7A8288', 'font-size': 10.8, 'font-weight': isCur ? 700 : 500,
        }, `Ch ${c + 1}`));
        svg.appendChild(grp);
      }

      // Arrow to/from bottom sublayer vector row
      const activeX = ml + step * (colW + colGap) + colW / 2;
      const vecY = matBottom + 48, vecH = 44;
      if (isR) {
        svg.appendChild(svgEl('line', {
          x1: activeX, y1: matBottom + 23, x2: activeX, y2: vecY - 6,
          stroke: accent, 'stroke-width': 2.2, 'marker-end': 'url(#conv-arr)',
        }));
      } else {
        svg.appendChild(svgEl('line', {
          x1: activeX, y1: vecY - 4, x2: activeX, y2: matBottom + 26,
          stroke: accent, 'stroke-width': 2.2, 'marker-end': 'url(#conv-arr)',
        }));
      }

      svg.appendChild(svgEl('text', { x: 47, y: vecY + vecH / 2 + 4, 'text-anchor': 'middle', fill: accentDeep, 'font-size': 11.5, 'font-weight': 700 },
        isR ? tr('输入 u', 'Input u') : tr('输出 y', 'Output y')));

      for (let c = 0; c < 8; c++) {
        const cx = ml + c * (colW + colGap);
        const isCur = c === step;
        const kw = palette[kernelAt(s.g, c)];
        const val = isR ? kw.reduce((acc, wk, k) => acc + wk * SAMPLE_X[c][k], 0) : SAMPLE_Y[c];
        const grp = svgEl('g', { style: 'cursor:pointer' });
        grp.addEventListener('click', () => set('kernels', 'col', c));
        grp.appendChild(svgEl('rect', {
          x: cx + 4, y: vecY, width: colW - 8, height: vecH, rx: 8,
          fill: isCur ? accent : '#F7F9FC', stroke: isCur ? accentDeep : '#CFD8E3', 'stroke-width': isCur ? 2 : 1.1,
        }));
        grp.appendChild(svgEl('text', {
          x: cx + colW / 2, y: vecY + 17, 'text-anchor': 'middle',
          fill: isCur ? '#FFFFFF' : '#7A8288', 'font-size': 10, 'font-weight': 600,
        }, `${isR ? 'u' : 'y'}${c + 1}`));
        grp.appendChild(svgEl('text', {
          x: cx + colW / 2, y: vecY + 34, 'text-anchor': 'middle',
          fill: isCur ? '#FFFFFF' : '#23282D', 'font-size': 12, 'font-weight': 700,
        }, val.toFixed(2)));
        svg.appendChild(grp);
      }
    }

    host.innerHTML = '';
    host.appendChild(svg);

    const xs = SAMPLE_X[step];
    const yv = SAMPLE_Y[step];
    const dp = activeW.reduce((acc, w, k) => acc + w * xs[k], 0);
    $('.conv-status', el).innerHTML = tr(
      `<strong>当前位置：通道 ${step + 1} · 核 ${kChar}</strong>（每 ${chansPerGroup} 列共享 1 套核，共 ${s.g} 组）`,
      `<strong>Active: Channel ${step + 1} · Kernel ${kChar}</strong> (${chansPerGroup} ch/kernel, ${s.g} group${s.g > 1 ? 's' : ''})`
    );
    $('.conv-eq', el).textContent = isR
      ? `u${step + 1} = ${activeW.map((w, k) => `${w.toFixed(2)}×${xs[k].toFixed(1)}`).join(' + ')} = ${dp.toFixed(2)}`
      : `Δx[:, ${step + 1}] = ${yv.toFixed(1)} × (${activeW.map(w => w.toFixed(2)).join(', ')}) = (${activeW.map(w => (w * yv).toFixed(2)).join(', ')})`;
  }
  plotters.set('kernels', drawKernels);

  function watchKernel() {
    if (kernelObs) kernelObs.disconnect();
    const el = $('[data-figure="kernels"]', copy);
    if (!el) return;
    kernelObs = new IntersectionObserver(es => {
      const s = state.kernels;
      s.visible = es[0].isIntersecting;
      if (s.visible && !s.visited && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        s.visited = true; s.play = true; s.until = 8;
        render('kernels');
      }
      syncTimer();
    }, { threshold: 0.25 });
    kernelObs.observe(el);
  }
  function syncTimer() {
    clearInterval(timer);
    const s = state.kernels;
    if (!s.visible || !s.play || document.hidden) return;
    timer = setInterval(() => {
      const el = $('[data-figure="kernels"]', copy);
      if (!el) return;
      s.step = (s.step + 1) % 8;
      if (s.until && --s.until === 0) {
        s.play = false; clearInterval(timer); render('kernels'); return;
      }
      drawKernels(el, s);
    }, 1150);
  }
  document.addEventListener('visibilitychange', syncTimer);

  // ==================== 2. Math & Protocol Drawers ====================
  figures.math = () => drawer(
    tr('展开查看 MoRE 门控计算公式与参数开销明细', 'Expand MoRE Gate Formulation & Parameter Details'),
    `<p>${tr('将四条残差流拼接并做 RMSNorm，经低秩矩阵投射至 2r 维隐向量，均分为读、写两部分 z。对任一侧、第 s 条流、第 g 组，先计算分组修正 logit：',
           'Concatenate the four streams, apply RMSNorm, and project to a 2r-dim latent split evenly into read and write vectors z. For stream s and group g:')}</p>
     <div class="mo-formula">ℓ<sub>s,g</sub> = m<sub>s</sub>(x) + b̃<sub>s,g</sub> + α · z(x)<sup>⊤</sup> ṽ<sub>s,g</sub></div>
     <p>${tr('其中 m<sub>s</sub>(x) 是 iHC 原有的输入相关标量 logit；带波浪线的静态偏置 b̃ 与低秩读出向量 ṽ 均在 sigmoid 前沿组维 G 做零均值中心化，并零初始化，确保训练起点与 iHC 严格一致。',
           'Here m<sub>s</sub>(x) is the input-dependent scalar logit from iHC; both the static preference b̃ and low-rank readout ṽ are mean-centered across G before the sigmoid and zero-initialized so training starts identically at iHC.')}</p>
     <div class="mo-formula">p = σ(ℓ<sup>read</sup>) + ε &nbsp; · &nbsp; q = 2σ(ℓ<sup>write</sup>) + ε &nbsp; &nbsp; | &nbsp; &nbsp; u<sub>c</sub> = ∑<sub>s</sub> p<sub>s,g(c)</sub> x<sub>s,c</sub>, &nbsp; x′<sub>s,c</sub> = x<sub>s,c</sub> + q<sub>s,g(c)</sub> F(u)<sub>c</sub></div>
     <p>${tr('最终输出头（LM Head）同样按 G 分组、只读不写。分多少组不改变 MoE 每 token 路由的专家数；门控参数由 Adam 单独更新，主干权重仍由 MuonH + Adam 训练。',
           'The final LM head follows the same G grouping (read-only). Grouping leaves MoE expert routing untouched; gate parameters are updated with Adam while backbone weights use MuonH + Adam.')}</p>`
  );

  figures.protocol = () => drawer(
    tr('展开查看实验协议、模型超参与全量评测口径', 'Expand Experiment Protocol, Model Shapes & Evaluation Metrics'),
    `<div class="mo-table-wrap"><table class="mo-tbl">
      <thead><tr><th>${tr('配置项', 'Setting')}</th><th>d768</th><th>d1024</th></tr></thead>
      <tbody>
        <tr><th>${tr('层数 / Q:KV 头', 'Layers / Q:KV Heads')}</th><td class="mo-mono">8 · 6 / 1</td><td class="mo-mono">11 · 8 / 2</td></tr>
        <tr><th>${tr('专家宽度 / 共享专家宽', 'Expert / Shared Width')}</th><td class="mo-mono">384 / 768</td><td class="mo-mono">512 / 1024</td></tr>
        <tr><th>${tr('路由专家数 / Top-k', 'Routed Experts / Top-k')}</th><td class="mo-mono">256 / Top-4</td><td class="mo-mono">256 / Top-4</td></tr>
        <tr><th>${tr('每步序列 / 总步数 / Warmup', 'Batch Seqs / Steps / Warmup')}</th><td class="mo-mono">64 · 53,686 · 536</td><td class="mo-mono">128 · 64,973 · 649</td></tr>
        <tr><th>${tr('总训练 Tokens', 'Total Tokens')}</th><td class="mo-mono">14.073B</td><td class="mo-mono">34.065B</td></tr>
      </tbody>
    </table></div>
    <p style="margin-top:10px">${tr('数据采用固定顺序读取的', 'Data uses')} <a href="https://huggingface.co/datasets/xjxyys/dolma3_hq_300B_shuffled_clean">Dolma 3 HQ</a>${tr(' 与 ', ' with ')}<a href="https://huggingface.co/allenai/dolma2-tokenizer">Dolma 2 Tokenizer</a>${tr('（4,096 序列长度，BF16，8 卡，seed 42）。全量验证 BPB 为网页、维基、数学、科学文档、arXiv 与代码六源等权平均；CORE 为统一口径的 11 项下游任务加权终评（STEM 21.0% / Knowledge 42.6% / General 31.2% / Long-SWDE 5.1%，表内乘以 100 展示）。',
      ' (4,096 context, BF16, 8 GPUs, seed 42). Full validation BPB averages six sources (web, Wikipedia, math, scientific PDFs, arXiv, code) equally; CORE is the 11-task weighted final benchmark (×100).')}</p>`
  );

  // ==================== 3. Main Results Table (Synced w/ Main Dashboard) ====================
  figures.results = s => {
    const mainRows = d => trackResults(d).filter(a => a.g || ['Standard', 'HC', 'mHC', 'SimpleHC', 'iHC'].includes(a.name));
    const sortRows = (d, arr) => {
      const copyArr = [...arr];
      if (s.sort === 'bpb') copyArr.sort((a, b) => a.bpb - b.bpb);
      else if (s.sort === 'core') copyArr.sort((a, b) => b.core - a.core);
      return copyArr;
    };

    const bestOf = d => {
      const rows = mainRows(d);
      const bestB = rows.reduce((a, b) => (b.bpb < a.bpb ? b : a));
      const bestC = rows.reduce((a, b) => (b.core > a.core ? b : a));
      return { bestB, bestC };
    };
    const b7 = bestOf(768), b10 = bestOf(1024);

    const highlights = `
      <div class="mo-highlights">
        <div class="mo-hi-card">
          <div class="mo-hi-top"><h5>d768 · 14.07B tokens</h5><span>${tr('5 基线 + 8 组 MoRE (r=8)', '5 baselines + 8 MoRE (r=8)')}</span></div>
          <div class="mo-hi-grid">
            <div><div class="mo-hi-k">${tr('最低全量 BPB ↓', 'Best Full BPB ↓')}</div><div class="mo-hi-v">${fmt(b7.bestB.bpb, 6)}</div><div class="mo-hi-s">MoRE · ${b7.bestB.name} (${signed(-bGain(768, b7.bestB), 2)}×10⁻⁴ vs iHC)</div></div>
            <div><div class="mo-hi-k">${tr('最高 11t CORE ↑', 'Best 11t CORE ↑')}</div><div class="mo-hi-v">${fmt(b7.bestC.core, 3)}</div><div class="mo-hi-s">MoRE · ${b7.bestC.name} (${signed(cGain(768, b7.bestC), 3)} vs iHC)</div></div>
          </div>
        </div>
        <div class="mo-hi-card d1024">
          <div class="mo-hi-top"><h5>d1024 · 34.06B tokens</h5><span>${tr('5 基线 + 3 组外推 MoRE (r=8)', '5 baselines + 3 MoRE (r=8)')}</span></div>
          <div class="mo-hi-grid">
            <div><div class="mo-hi-k">${tr('最低全量 BPB ↓', 'Best Full BPB ↓')}</div><div class="mo-hi-v">${fmt(b10.bestB.bpb, 6)}</div><div class="mo-hi-s">MoRE · ${b10.bestB.name} (${signed(-bGain(1024, b10.bestB), 2)}×10⁻⁴ vs iHC)</div></div>
            <div><div class="mo-hi-k">${tr('最高 11t CORE ↑', 'Best 11t CORE ↑')}</div><div class="mo-hi-v">${fmt(b10.bestC.core, 3)}</div><div class="mo-hi-s">MoRE · ${b10.bestC.name} (${signed(cGain(1024, b10.bestC), 3)} vs iHC)</div></div>
          </div>
        </div>
      </div>`;

    const tracks = s.track === 'all' ? [768, 1024] : [Number(s.track)];
    const bodies = tracks.map(d => {
      const rows = sortRows(d, mainRows(d));
      const bestB = Math.min(...rows.map(r => r.bpb));
      const bestC = Math.max(...rows.map(r => r.core));
      const bandTitle = d === 768
        ? `d768 <span>14.07B tokens · 53,686 ${tr('步', 'steps')} · ew = 384</span>`
        : `d1024 <span>34.06B tokens · 64,973 ${tr('步', 'steps')} · ew = 512</span>`;

      return `<tbody>
        <tr class="mo-band ${d === 1024 ? 'd1024' : ''}"><th colspan="7">${bandTitle}</th></tr>
        ${rows.map(r => {
          const isIhc = r.name === 'iHC';
          const isDef = r.name === 'G=16';
          const cls = isDef ? 'mo-row-main' : isIhc ? 'mo-row-ref' : '';
          const role = isDef
            ? `<span class="mo-role-pill rose">${tr('默认 ★', 'Default ★')}</span>`
            : r.g
              ? `<span class="mo-role-pill blue">d_g=${d / r.g}</span>`
              : `<span class="mo-role-pill">${tr('基线', 'Base')}</span>`;
          const db = -bGain(d, r);
          const dc = cGain(d, r);
          const cl = r.cl ? `${(r.cl.stem * 100).toFixed(1)} / ${(r.cl.knowledge * 100).toFixed(1)} / ${(r.cl.general * 100).toFixed(1)} / ${(r.cl.long * 100).toFixed(1)}` : '—';
          const spd = r.speed ? `${r.speed.toFixed(1)}k` : '—';
          const dispName = r.g ? `MoRE · ${r.name}` : r.name;
          return `<tr class="${cls}">
            <th scope="row">${dispName}${role}</th>
            <td class="mo-mono ${r.bpb === bestB ? 'mo-best' : ''}">${fmt(r.bpb, 6)}</td>
            <td class="mo-mono ${isIhc ? '' : db < 0 ? 'mo-good' : 'mo-bad'}">${isIhc ? '—' : signed(db, 2)}</td>
            <td class="mo-mono ${r.core === bestC ? 'mo-best' : ''}">${fmt(r.core, 3)}</td>
            <td class="mo-mono ${isIhc ? '' : dc > 0 ? 'mo-good' : 'mo-bad'}">${isIhc ? '—' : signed(dc, 3)}</td>
            <td class="mo-mono" style="color:var(--sub)">${cl}</td>
            <td class="mo-mono" style="color:var(--muted)">${spd}</td>
          </tr>`;
        }).join('')}
      </tbody>`;
    }).join('');

    const controls = [
      seg('track', [['all', tr('全部档位', 'Both')], ['768', 'd768'], ['1024', 'd1024']], s.track, 'blue', tr('档位', 'Width')),
      seg('sort', [['order', tr('默认顺序', 'Default')], ['bpb', tr('按 BPB ↑', 'By BPB ↑')], ['core', tr('按 CORE ↓', 'By CORE ↓')]], s.sort, '', tr('排序', 'Sort')),
    ].join('');

    return card(
      tr('表 1 · 主实验总表', 'TABLE 1 · MAIN RESULTS'),
      '',
      tr('两档规模终评对照（MoRE 均取 r = 8）', 'Final Evaluation across Model Scales (MoRE fixed at r = 8)'),
      tr('Δ BPB（×10⁻⁴，负值更优）与 Δ CORE（正值更优）均相对同档 iHC 计算；四簇依次为 STEM / Know / Gen / Long (%)', 'Δ BPB (×10⁻⁴, lower is better) and Δ CORE (higher is better) vs. same-width iHC; clusters show STEM / Know / Gen / Long (%)'),
      controls,
      `${highlights}
       <div class="mo-table-wrap"><table class="mo-tbl">
         <thead><tr>
           <th>${tr('方法', 'Method')}</th>
           <th>${tr('全量 BPB ↓', 'Full BPB ↓')}</th>
           <th>Δ BPB (×10⁻⁴)</th>
           <th>${tr('11t CORE ↑', '11t CORE ↑')}</th>
           <th>Δ CORE</th>
           <th>STEM / Know / Gen / Long</th>
           <th>${tr('H200 吞吐', 'H200 tok/s')}</th>
         </tr></thead>
         ${bodies}
       </table></div>
       <div class="mo-caption blue">${tr(
         '<b>读表提示：</b>豆沙红高亮行为工程默认配置 <code>MoRE G=16 / r=8</code>，浅灰行为多流标量基线 <code>iHC (G=1)</code>；吞吐仅列 8×H200 实测值（A800 节点运行标注 <code>—</code>）。',
         '<b>Table guide:</b> Rose-accented rows highlight the default <code>MoRE G=16 / r=8</code>; shaded rows mark the scalar baseline <code>iHC (G=1)</code>. Throughput shows 8×H200 measurements.'
       )}</div>`
    );
  };

  // ==================== 4. Fig 1: Group Granularity Frontier & Sweet Spot ====================
  figures.trend = s => {
    const d = s.width;
    const is10 = d === 1024;
    const controls = [
      seg('width', [[768, 'd768 (G=1..256)'], [1024, 'd1024 (G=1, 8, 16, 32)']], d, 'blue', tr('档位', 'Width')),
      seg('y', [['joint', tr('综合增益 ↑', 'Combined ↑')], ['bpb', tr('验证 BPB (越上越优 ↑)', 'Val BPB (better ↑)')], ['core', tr('11t CORE ↑', '11t CORE ↑')]], s.y, '', tr('纵轴', 'Metric')),
    ].join('');

    const pts = [baseline(d), ...groups(d)];
    const rawTable = `<div class="mo-table-wrap"><table class="mo-tbl">
      <thead><tr><th>${tr('方法', 'Method')}</th><th>G</th><th>d_g</th><th>BPB ↓</th><th>Δ BPB (×10⁻⁴)</th><th>CORE ↑</th><th>Δ CORE</th><th>${tr('综合增益', 'Combined')}</th></tr></thead>
      <tbody>${pts.map(a => {
        const gVal = a.g || 1;
        return `<tr>
          <th>${a.g ? 'MoRE ' + a.name : a.name}</th>
          <td class="mo-mono">${gVal}</td>
          <td class="mo-mono">${Math.round(d / gVal)}</td>
          <td class="mo-mono">${fmt(a.bpb, 6)}</td>
          <td class="mo-mono">${a.name === 'iHC' ? '—' : signed(-bGain(d, a), 2)}</td>
          <td class="mo-mono">${fmt(a.core, 3)}</td>
          <td class="mo-mono">${a.name === 'iHC' ? '—' : signed(cGain(d, a), 3)}</td>
          <td class="mo-mono">${fmt(joint(d, a), 3)}</td>
        </tr>`;
      }).join('')}</tbody></table></div>`;

    return card(
      tr('图 1 · 分组粒度与前沿区间', 'FIG. 1 · GROUP GRANULARITY & FRONTIER'),
      '',
      tr('分组数 G 与模型表现：多流基线之上的高表现平台', 'Group Count G vs. Performance: The Mid-Granularity Frontier Plateau'),
      is10
        ? tr('d1024（G = 1, 8, 16, 32 · r = 8）：纵轴统一向上为更优，G ∈ [16, 32] 在 BPB 与 CORE 上同步越过 iHC 与 mHC', 'd1024 (G = 1, 8, 16, 32 · r = 8): higher is better on all axes; G ∈ [16, 32] surpasses both iHC and mHC')
        : tr('d768（G = 1..256 · r = 8）：纵轴统一向上为更优，相比 SimpleHC / mHC / iHC，G ∈ [8, 64] 形成稳定前沿平台', 'd768 (G = 1..256 · r = 8): higher is better on all axes; G ∈ [8, 64] forms a stable frontier plateau above SimpleHC, mHC, and iHC'),
      controls,
      `<div class="mo-svg-stage" id="trend-main-stage"></div>
       <div class="mo-legend">
         <span><i class="sw-line" style="background:var(--rose)"></i>${tr('平滑趋势与单种子波动带', 'Smoothed trend & single-seed band')}</span>
         <span><i class="sw-dot" style="background:var(--rose)"></i>${tr('甜点前沿实测点', 'Frontier sweet-spot runs')}</span>
         <span><i class="sw-band"></i>${is10 ? tr('d1024 前沿甜点区 · G ∈ [16, 32] (d_g = 32–64)', 'd1024 frontier · G ∈ [16, 32] (d_g = 32–64)') : tr('d768 前沿甜点区 · G ∈ [8, 64] (d_g = 12–96)', 'd768 frontier · G ∈ [8, 64] (d_g = 12–96)')}</span>
       </div>
       <div class="mo-grid-2" style="margin-top:14px">
         <div class="mo-subpanel">
           <div class="mo-subhead"><h5>${tr('分轨 A · 全量验证 BPB（越上越低 / 越优 ↑）', 'Track A · Full Validation BPB (lower / better ↑)')}</h5><small>${is10 ? 'iHC 0.6909 → G=32 0.6900' : 'SimpleHC 0.7646 → iHC 0.7620 → MoRE 0.7607'}</small></div>
           <div class="mo-svg-stage" id="trend-mini-bpb"></div>
         </div>
         <div class="mo-subpanel">
           <div class="mo-subhead"><h5>${tr('分轨 B · 11 项下游 CORE（越上越高 / 越优 ↑）', 'Track B · 11-Task Final CORE (higher / better ↑)')}</h5><small>${is10 ? 'iHC 35.53% → G=16 36.00%' : 'SimpleHC 24.31% → iHC 24.76% → MoRE 25.12%'}</small></div>
           <div class="mo-svg-stage" id="trend-mini-core"></div>
         </div>
       </div>
       <div class="mo-caption">${tr(
         '<b>读图说明：</b>三项纵轴均统一为<b>越靠上表现越好</b>（BPB 轴已做倒置，上方代表更低 BPB）；圆点均为真实单种子实测值，浅色带示意相邻粒度的单种子波动范围，虚线标出同预算多流基线（SimpleHC / mHC / iHC）。',
         '<b>Chart note:</b> All Y-axes point <b>upward for better performance</b> (BPB is inverted so lower BPB sits higher). Dots show exact single-seed runs, the soft ribbon shows local single-seed spread, and dashed lines mark same-budget baselines.'
       )}</div>
       ${drawer(tr('展开各实测点精确数值表', 'Expand exact empirical values'), rawTable)}`
    );
  };

  function tipForResult(d, a) {
    const m = model(d, a.name);
    const gVal = a.g || (a.name === 'iHC' ? 1 : d);
    const rows = [
      [tr('粒度', 'Granularity'), `d${d} · G=${gVal} · d_g=${Math.round(d / gVal)}`],
      ['BPB', `${fmt(a.bpb, 6)} (${a.name === 'iHC' ? '0' : signed(-bGain(d, a), 2)}×10⁻⁴)`],
      ['11t CORE', `${fmt(a.core, 3)} (${a.name === 'iHC' ? '0' : signed(cGain(d, a), 3)})`],
      [tr('综合增益', 'Combined'), signed(joint(d, a), 3)],
    ];
    if (a.cl) rows.push(['Long (SWDE)', `${(a.cl.long * 100).toFixed(2)}%`]);
    if (m) {
      rows.push([tr('有效组数 r/w', 'Eff. groups r/w'), `${fmt(m.s.read_eff_groups, 2)} / ${fmt(m.s.write_eff_groups, 2)}`]);
      rows.push([tr('1 − 相关', '1 − corr'), fmt(1 - m.s.mean_corr, 3)]);
    }
    return rows;
  }

  // Smooth Gaussian-kernel trend + local single-seed spread band in log2(G)
  function buildSmoothCurve(ptsLogG, ptsPxY, uMax, bw, baseSpreadPx) {
    const steps = 72;
    const meanPts = [], upperPts = [], lowerPts = [];
    for (let s = 0; s <= steps; s++) {
      const u = (s / steps) * uMax;
      let wSum = 0, ySum = 0;
      for (let i = 0; i < ptsLogG.length; i++) {
        const z = (u - ptsLogG[i]) / bw;
        const w = Math.exp(-z * z);
        wSum += w;
        ySum += w * ptsPxY[i];
      }
      const muSmooth = ySum / wSum;
      // Smoothly anchor origin u = 0 at exact iHC without creating a mid-gap S-kink
      const pinSpan = uMax <= 5.5 ? 1.65 : 0.75;
      const pin = Math.exp(-Math.pow(u / pinSpan, 2));
      const mu = pin * (ptsPxY[0] - muSmooth) + muSmooth;

      let vSum = 0, vwSum = 0;
      for (let i = 1; i < ptsLogG.length; i++) {
        const z = (u - ptsLogG[i]) / (bw * 1.15);
        const w = Math.exp(-z * z);
        vwSum += w;
        vSum += w * Math.pow(ptsPxY[i] - mu, 2);
      }
      const rawSd = vwSum > 1e-6 ? Math.sqrt(vSum / vwSum) : baseSpreadPx;
      const ramp = 1 - Math.exp(-Math.pow(u / (uMax <= 5.5 ? 1.5 : 0.8), 2));
      const band = ramp * Math.max(baseSpreadPx, Math.min(19, rawSd * 1.15));
      meanPts.push([u, mu]);
      upperPts.push([u, mu - band]);
      lowerPts.push([u, mu + band]);
    }
    return { meanPts, upperPts, lowerPts };
  }

  function drawTrend(el, s) {
    const d = s.width, is10 = d === 1024;
    const moreArr = [baseline(d), ...groups(d)];
    const mhcRef = result(d, 'mHC'), shcRef = result(d, 'SimpleHC');
    const isSweet = gVal => is10 ? (gVal >= 16 && gVal <= 32) : (gVal >= 8 && gVal <= 64);

    // X coordinate mapping on log2(G)
    const maxLogG = is10 ? 5 : 8;
    const mapLogX = (u, x0, x1) => {
      const maxSlot = is10 ? 5.38 : 8.38;
      return x0 + ((u + 0.34) / (maxSlot + 0.34)) * (x1 - x0);
    };
    const mapX = (G, x0, x1) => mapLogX(Math.log2(G), x0, x1);

    // Main SVG
    const stage = $('#trend-main-stage', el);
    const W = 1000, H = 362;
    const ml = 76, mr = 38, mt = 44, mb = 58;
    const x0 = ml, x1 = W - mr, y0 = mt, y1 = H - mb;
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': tr('分组数实测走势图', 'Group sweep empirical trajectory') });
    svg.appendChild(svgEl('rect', { x: 0, y: 0, width: W, height: H, fill: '#FFFFFF' }));

    const valOf = (a, mode) => mode === 'joint' ? joint(d, a) : mode === 'bpb' ? a.bpb : a.core;
    const mode = s.y;

    // Include multi-stream baseline context (SimpleHC / mHC / iHC) & orient ALL axes UP = BETTER
    let yBottom, yTop, yTicks;
    if (mode === 'joint') {
      if (is10) { yBottom = -0.58; yTop = 1.16; yTicks = [-0.5, 0, 0.5, 1.0]; }
      else { yBottom = -1.68; yTop = 1.24; yTicks = [-1.5, -1.0, -0.5, 0, 0.5, 1.0]; }
    } else if (mode === 'bpb') {
      // Inverted: higher on chart = lower (better) BPB!
      if (is10) { yBottom = 0.69145; yTop = 0.68958; yTicks = [0.6912, 0.6908, 0.6904, 0.6900]; }
      else { yBottom = 0.76495; yTop = 0.75995; yTicks = [0.7645, 0.7635, 0.7625, 0.7615, 0.7605]; }
    } else {
      if (is10) { yBottom = 35.22; yTop = 36.22; yTicks = [35.3, 35.6, 35.9]; }
      else { yBottom = 24.16; yTop = 25.36; yTicks = [24.2, 24.5, 24.8, 25.1]; }
    }
    const yP = v => y1 - ((v - yBottom) / (yTop - yBottom)) * (y1 - y0);

    // Sweet-spot shaded frontier band + top accent cap
    const swL = mapX(is10 ? 16 : 8, x0, x1) - 28, swR = mapX(is10 ? 32 : 64, x0, x1) + 28;
    svg.appendChild(svgEl('rect', { x: swL, y: y0, width: swR - swL, height: y1 - y0, fill: '#FBF2F3', rx: 8 }));
    svg.appendChild(svgEl('rect', { x: swL, y: y0, width: swR - swL, height: 3.5, fill: '#CA6F6F', rx: 2, opacity: 0.75 }));
    svg.appendChild(svgEl('text', { x: (swL + swR) / 2, y: y0 - 12, 'text-anchor': 'middle', fill: '#965C66', 'font-size': 12, 'font-weight': 700 },
      is10 ? tr('d1024 前沿甜点区 · G ∈ [16, 32] (d_g = 32–64)', 'd1024 Frontier Sweet Spot · G ∈ [16, 32] (d_g = 32–64)')
           : tr('d768 前沿甜点区 · G ∈ [8, 64] (d_g = 12–96)', 'd768 Frontier Sweet Spot · G ∈ [8, 64] (d_g = 12–96)')));

    // Horizontal gridlines
    for (const tv of yTicks) {
      const yy = yP(tv);
      svg.appendChild(svgEl('line', { x1: x0, y1: yy, x2: x1, y2: yy, stroke: '#EEF1F6' }));
      const txt = mode === 'bpb' ? tv.toFixed(4) : mode === 'core' ? tv.toFixed(1) : (tv === 0 ? '0' : signed(tv, 1));
      svg.appendChild(svgEl('text', { x: x0 - 10, y: yy + 4, 'text-anchor': 'end', fill: '#7A8288', 'font-size': 11.4 }, txt));
    }

    const yTitle = mode === 'joint'
      ? tr(`综合增益指数 ↑ (d${d} iHC = 0)`, `Combined Gain ↑ (d${d} iHC = 0)`)
      : mode === 'bpb' ? tr('全量验证 BPB（越靠上越低 / 越优 ↑）', 'Full Validation BPB (lower / better ↑)')
      : tr('11 项下游 CORE ↑ (%)', '11-Task Final CORE ↑ (%)');
    svg.appendChild(svgEl('text', { x: 18, y: (y0 + y1) / 2, fill: '#494E52', 'font-size': 11.8, 'font-weight': 700, transform: `rotate(-90 18 ${(y0 + y1) / 2})`, 'text-anchor': 'middle' }, yTitle));

    // Context baseline reference lines (SimpleHC, mHC, iHC) — lines behind curve, labels in top foreground!
    const topLabels = svgEl('g');
    const haloAt = x => (x >= swL + 4 && x <= swR - 4) ? '#FBF2F3' : '#FFFFFF';
    const drawRefLine = (refObj, labelPrefix, stroke, dash, labelSide, dyText) => {
      if (!refObj) return;
      const v = valOf(refObj, mode);
      const yy = yP(v);
      if (yy < y0 + 6 || yy > y1 - 6) return;
      svg.appendChild(svgEl('line', { x1: x0, y1: yy, x2: x1, y2: yy, stroke, 'stroke-dasharray': dash, 'stroke-width': labelPrefix.startsWith('iHC') ? 1.35 : 1.1 }));
      const vStr = mode === 'joint' ? signed(v, 2) : mode === 'bpb' ? fmt(v, 4) : fmt(v, 2);
      const lx = labelSide === 'left' ? x0 + 10 : labelSide === 'mid' ? (swL + swR) / 2 : x1 - 8;
      const anc = labelSide === 'left' ? 'start' : labelSide === 'mid' ? 'middle' : 'end';
      topLabels.appendChild(svgHaloText({ x: lx, y: yy + dyText, 'text-anchor': anc, fill: '#7A8288', 'font-size': 10.6, 'font-weight': labelPrefix.startsWith('iHC') ? 650 : 500 },
        `${labelPrefix} (${vStr})`, haloAt(lx), 3.6));
    };
    drawRefLine(shcRef, 'SimpleHC', '#D5DCE6', '2 4', 'right', -6);
    if (!is10) {
      drawRefLine(mhcRef, 'mHC', '#C7D2E0', '4 4', mode === 'core' ? 'left' : 'right', -6);
    } else if (mode === 'bpb') {
      drawRefLine(mhcRef, 'mHC', '#B8C7DA', '4 4', 'left', -6);
    }
    drawRefLine(baseline(d), 'iHC · G=1', '#9AA5B4', '5 4', 'mid', is10 && mode === 'bpb' ? -7 : 15);

    // X-axis
    svg.appendChild(svgEl('line', { x1: x0, y1: y1, x2: x1, y2: y1, stroke: '#CFD6E0', 'stroke-width': 1.3 }));
    for (const a of moreArr) {
      const gVal = a.g || 1;
      const xx = mapX(gVal, x0, x1);
      const sw = isSweet(gVal);
      svg.appendChild(svgEl('line', { x1: xx, y1: y1, x2: xx, y2: y1 + 5, stroke: '#B4BCC6' }));
      svg.appendChild(svgEl('text', { x: xx, y: y1 + 20, 'text-anchor': 'middle', fill: sw ? '#965C66' : '#23282D', 'font-size': 11.8, 'font-weight': sw ? 750 : 650 },
        gVal === 1 ? '1 (iHC)' : String(gVal)));
      svg.appendChild(svgEl('text', { x: xx, y: y1 + 36, 'text-anchor': 'middle', fill: sw ? '#965C66' : '#8A929B', 'font-size': 10.6 }, `d_g=${Math.round(d / gVal)}`));
    }
    svg.appendChild(svgEl('text', { x: (x0 + x1) / 2, y: H - 5, 'text-anchor': 'middle', fill: '#7A8288', 'font-size': 11.5 },
      tr(`分组数 G（log₂ 刻度）与每组通道宽 d_g = ${d} / G`, `Groups G (log₂ scale) and group width d_g = ${d} / G`)));

    // Smooth non-parametric trend curve + soft variation envelope
    const ptsLogG = moreArr.map(a => Math.log2(a.g || 1));
    const ptsPxY = moreArr.map(a => yP(valOf(a, mode)));
    const { meanPts, upperPts, lowerPts } = buildSmoothCurve(ptsLogG, ptsPxY, maxLogG, is10 ? 1.55 : 1.32, is10 ? 6 : 8);

    const bandD = upperPts.map(([u, y], i) => `${i ? 'L' : 'M'}${mapLogX(u, x0, x1).toFixed(1)},${y.toFixed(1)}`).join(' ')
      + ' ' + [...lowerPts].reverse().map(([u, y]) => `L${mapLogX(u, x0, x1).toFixed(1)},${y.toFixed(1)}`).join(' ') + ' Z';
    svg.appendChild(svgEl('path', { d: bandD, fill: '#CA6F6F', opacity: 0.12 }));

    const smoothD = meanPts.map(([u, y], i) => `${i ? 'L' : 'M'}${mapLogX(u, x0, x1).toFixed(1)},${y.toFixed(1)}`).join(' ');
    svg.appendChild(svgEl('path', { d: smoothD, fill: 'none', stroke: '#CA6F6F', 'stroke-width': 2.7, 'stroke-linecap': 'round' }));

    const yIhcLine = yP(valOf(baseline(d), mode));

    // Empirical dots + clean non-zig-zagging labels
    moreArr.forEach(a => {
      const gVal = a.g || 1;
      const u = Math.log2(gVal);
      const xx = mapX(gVal, x0, x1), v = valOf(a, mode), yy = yP(v);
      const sw = isSweet(gVal);
      const col = gVal === 1 ? '#7A8288' : sw ? '#CA6F6F' : '#C58E95';

      // Subtle residual stem to smooth curve
      const nearMu = meanPts.reduce((best, cur) => (Math.abs(cur[0] - u) < Math.abs(best[0] - u) ? cur : best))[1];
      if (gVal > 1 && Math.abs(yy - nearMu) > 5) {
        svg.appendChild(svgEl('line', { x1: xx, y1: nearMu, x2: xx, y2: yy, stroke: '#CA6F6F', 'stroke-width': 1.1, 'stroke-dasharray': '2 2', opacity: 0.45 }));
      }
      if (sw) {
        svg.appendChild(svgEl('circle', { cx: xx, cy: yy, r: 9.2, fill: 'none', stroke: '#CA6F6F', 'stroke-width': 4, opacity: 0.18 }));
      }
      const dot = svgEl('circle', {
        cx: xx, cy: yy, r: sw ? 6.0 : 4.8,
        fill: gVal === 1 ? '#FFFFFF' : col,
        stroke: gVal === 1 ? col : '#FFFFFF',
        'stroke-width': gVal === 1 ? 2.3 : 1.6,
        style: 'cursor:pointer',
      });
      dot.addEventListener('mouseenter', ev => showTip(ev, `d${d} · ${a.g ? 'MoRE ' + a.name : 'iHC (G=1)'}`, tipForResult(d, a)));
      dot.addEventListener('mousemove', moveTip);
      dot.addEventListener('mouseleave', hideTip);
      svg.appendChild(dot);

      // Keep labels cleanly outside the smooth curve & away from the iHC dashed line
      let dx = 0, dy = -15;
      if (!is10 && mode === 'core' && gVal === 16) {
        dx = 24; dy = 11;
      } else if (gVal > 1 && yy > nearMu + 6 && Math.abs((yy + 22) - yIhcLine) > 6) {
        dy = 22;
      } else if (gVal === 256 && yy > nearMu + 4) {
        dx = 14; dy = -11;
      }
      const lbl = mode === 'joint' ? signed(v, 2) : mode === 'bpb' ? v.toFixed(4) : v.toFixed(2);
      topLabels.appendChild(svgHaloText({
        x: xx + dx, y: yy + dy, 'text-anchor': 'middle',
        fill: gVal === 1 ? '#7A8288' : sw ? '#965C66' : '#8C7B80',
        'font-size': sw ? 11.3 : 10.4,
        'font-weight': sw ? 750 : 600,
      }, lbl, haloAt(xx + dx), 3.6));
    });
    svg.appendChild(topLabels);

    stage.innerHTML = '';
    stage.appendChild(svg);

    // Draw the two synchronized mini strips (both UP = BETTER, smooth trend + baseline context!)
    const drawMini = (hostId, kind) => {
      const wrap = $('#' + hostId, el);
      if (!wrap) return;
      const mW = 470, mH = 156, mml = 54, mmr = 18, mmt = 14, mmb = 26;
      const mx0 = mml, mx1 = mW - mmr, my0 = mmt, my1 = mH - mmb;
      const msvg = svgEl('svg', { viewBox: `0 0 ${mW} ${mH}` });
      msvg.appendChild(svgEl('rect', { x: 0, y: 0, width: mW, height: mH, fill: '#FFFFFF', rx: 6 }));
      let mBot, mTop, mTicks;
      if (kind === 'bpb') {
        if (is10) { mBot = 0.69142; mTop = 0.68972; mTicks = [0.6912, 0.6906, 0.6900]; }
        else { mBot = 0.76495; mTop = 0.76015; mTicks = [0.7645, 0.7625, 0.7605]; }
      } else {
        if (is10) { mBot = 35.22; mTop = 36.16; mTicks = [35.3, 35.7, 36.1]; }
        else { mBot = 24.16; mTop = 25.30; mTicks = [24.2, 24.7, 25.2]; }
      }
      const myP = v => my1 - ((v - mBot) / (mTop - mBot)) * (my1 - my0);
      const col = kind === 'bpb' ? '#5A7FAE' : '#CA6F6F';
      const colSoft = kind === 'bpb' ? '#95AECB' : '#C998A0';

      const sL = mapX(is10 ? 16 : 8, mx0, mx1) - 12, sR = mapX(is10 ? 32 : 64, mx0, mx1) + 12;
      msvg.appendChild(svgEl('rect', { x: sL, y: my0, width: sR - sL, height: my1 - my0, fill: kind === 'bpb' ? '#F0F4F8' : '#FBF2F3', rx: 5 }));
      msvg.appendChild(svgEl('rect', { x: sL, y: my0, width: sR - sL, height: 2.5, fill: col, rx: 1.5, opacity: 0.7 }));

      for (const tv of mTicks) {
        msvg.appendChild(svgEl('line', { x1: mx0, y1: myP(tv), x2: mx1, y2: myP(tv), stroke: '#EEF1F6' }));
        msvg.appendChild(svgEl('text', { x: mx0 - 6, y: myP(tv) + 3.5, 'text-anchor': 'end', fill: '#7A8288', 'font-size': 9.8 },
          kind === 'bpb' ? tv.toFixed(4) : tv.toFixed(1)));
      }
      if (shcRef) {
        const yS = myP(kind === 'bpb' ? shcRef.bpb : shcRef.core);
        msvg.appendChild(svgEl('line', { x1: mx0, y1: yS, x2: mx1, y2: yS, stroke: '#DCE2EC', 'stroke-dasharray': '2 3' }));
      }
      const yB = myP(kind === 'bpb' ? baseline(d).bpb : baseline(d).core);
      msvg.appendChild(svgEl('line', { x1: mx0, y1: yB, x2: mx1, y2: yB, stroke: '#A6B0BE', 'stroke-dasharray': '4 3' }));

      const mPy = moreArr.map(a => myP(kind === 'bpb' ? a.bpb : a.core));
      const mCurve = buildSmoothCurve(ptsLogG, mPy, maxLogG, is10 ? 1.55 : 1.32, 4);
      const mBandD = mCurve.upperPts.map(([u, y], i) => `${i ? 'L' : 'M'}${mapLogX(u, mx0, mx1).toFixed(1)},${y.toFixed(1)}`).join(' ')
        + ' ' + [...mCurve.lowerPts].reverse().map(([u, y]) => `L${mapLogX(u, mx0, mx1).toFixed(1)},${y.toFixed(1)}`).join(' ') + ' Z';
      msvg.appendChild(svgEl('path', { d: mBandD, fill: col, opacity: 0.13 }));
      msvg.appendChild(svgEl('path', {
        d: mCurve.meanPts.map(([u, y], i) => `${i ? 'L' : 'M'}${mapLogX(u, mx0, mx1).toFixed(1)},${y.toFixed(1)}`).join(' '),
        fill: 'none', stroke: col, 'stroke-width': 2.2, 'stroke-linecap': 'round',
      }));

      moreArr.forEach(a => {
        const gVal = a.g || 1;
        const sw = isSweet(gVal);
        const xx = mapX(gVal, mx0, mx1), yy = myP(kind === 'bpb' ? a.bpb : a.core);
        msvg.appendChild(svgEl('circle', {
          cx: xx, cy: yy, r: sw ? 4.1 : 3.2,
          fill: gVal === 1 ? '#FFFFFF' : sw ? col : colSoft,
          stroke: gVal === 1 ? '#7A8288' : '#FFFFFF',
          'stroke-width': gVal === 1 ? 1.8 : 1.2,
        }));
        msvg.appendChild(svgEl('text', { x: xx, y: my1 + 14, 'text-anchor': 'middle', fill: sw ? '#23282D' : '#7A8288', 'font-size': 9.8, 'font-weight': sw ? 700 : 500 }, String(gVal)));
      });
      wrap.innerHTML = '';
      wrap.appendChild(msvg);
    };
    drawMini('trend-mini-bpb', 'bpb');
    drawMini('trend-mini-core', 'core');
  }
  plotters.set('trend', drawTrend);

  // ==================== 5. Diversity & Effective Group Count Explorer (Synced w/ Dashboard) ====================
  const probeNamesFor = d => trackResults(d)
    .filter(a => a.g || ['iHC', 'GC', 'GR', 'GR-RW'].includes(a.name))
    .map(a => a.name);

  figures.probes = s => {
    const d = s.width;
    const names = probeNamesFor(d);
    if (!names.includes(s.m) || s.m === 'iHC') s.m = 'G=16';
    const m = model(d, s.m);
    const ms = m.s;
    const isGr = s.m === 'GR';
    const isGrRw = s.m === 'GR-RW';
    const dispName = n => n === 'GC' ? 'MoRE G=C/r4' : n.startsWith('G=') ? 'MoRE ' + n : n;

    // Sublayer extremes for hero cards
    const subs = m.L.filter(x => x.label !== 'Head');
    const maxR = subs.reduce((a, b) => (b.read.range > a.read.range ? b : a), subs[0]);
    const minRc = subs.reduce((a, b) => ((b.read.corr ?? 1) < (a.read.corr ?? 1) ? b : a), subs[0]);
    const maxW = subs.reduce((a, b) => ((b.write?.range ?? 0) > (a.write?.range ?? 0) ? b : a), subs[0]);
    const minWc = subs.reduce((a, b) => ((b.write?.corr ?? 1) < (a.write?.corr ?? 1) ? b : a), subs[0]);

    const headTxt = m.head
      ? tr(`；输出头 Head 读门极差 <b>${fmt(m.head.range, 3)}</b>（相关 <b>${fmt(m.head.corr, 2)}</b>）`, `; LM head read range <b>${fmt(m.head.range, 3)}</b> (corr <b>${fmt(m.head.corr, 2)}</b>)`)
      : '';

    const heroCards = `
      <div class="mo-hero-grid">
        <div class="mo-hero-card read">
          <div class="mo-hero-head">
            <span class="mo-pill read">${tr('读门 Read · H_pre ∈ (0, 1)', 'Read Gate · H_pre ∈ (0, 1)')} · G_r=${m.read_groups || m.g}</span>
            <span class="mo-ihc-tag">iHC (G=1): 0 / 0 / 1.00</span>
          </div>
          <div class="mo-stat-row">
            <div class="mo-stat-box"><div class="mo-stat-k">${tr('跨组平均极差', 'Mean Range')}</div><div class="mo-stat-v">${fmt(ms.read_range, 3)}</div><div class="mo-stat-ref">${tr('占量程', 'of range')} ${(ms.read_range * 100).toFixed(1)}% · ${tr('有效组数', 'eff')} <b>${fmt(ms.read_eff_groups, 2)}</b>/${m.read_groups || m.g}</div></div>
            <div class="mo-stat-box"><div class="mo-stat-k">${tr('跨组标准差', 'Mean SD')}</div><div class="mo-stat-v">${fmt(ms.read_std, 4)}</div><div class="mo-stat-ref">${tr('iHC 基线 = 0.0000', 'iHC baseline = 0')}</div></div>
            <div class="mo-stat-box"><div class="mo-stat-k">${tr('组间平均相关', 'Mean Corr.')}</div><div class="mo-stat-v">${fmt(ms.read_corr, 2)}</div><div class="mo-stat-ref">${tr('最低', 'min')} ${fmt(minRc.read.corr ?? ms.read_corr, 2)} (${minRc.label})</div></div>
          </div>
          <div class="mo-hero-foot">${tr(
            `<b>读门观察：</b>极差峰值在 <b>${maxR.label}</b>（${fmt(maxR.read.range, 3)}），最独立在 <b>${minRc.label}</b>（相关 ${fmt(minRc.read.corr ?? ms.read_corr, 2)}）${headTxt}。`,
            `<b>Read summary:</b> Peak spread at <b>${maxR.label}</b> (${fmt(maxR.read.range, 3)}), lowest correlation at <b>${minRc.label}</b> (${fmt(minRc.read.corr ?? ms.read_corr, 2)})${headTxt}.`
          )}</div>
        </div>
        <div class="mo-hero-card write">
          <div class="mo-hero-head">
            <span class="mo-pill ${isGr ? 'gray' : 'write'}">${tr('写门 Write · H_post ∈ (0, 2)', 'Write Gate · H_post ∈ (0, 2)')} · G_w=${isGr ? '1 (' + tr('标量', 'Scalar') + ')' : (m.write_groups || m.g)}</span>
            <span class="mo-ihc-tag">iHC (G=1): 0 / 0 / 1.00</span>
          </div>
          <div class="mo-stat-row">
            <div class="mo-stat-box"><div class="mo-stat-k">${tr('跨组平均极差', 'Mean Range')}</div><div class="mo-stat-v">${isGr ? '0.000' : fmt(ms.write_range, 3)}</div><div class="mo-stat-ref">${isGr ? tr('全通道共享标量', 'Shared scalar') : `${tr('占量程', 'of range')} ${(ms.write_range / 2 * 100).toFixed(1)}% · ${tr('有效组数', 'eff')} <b>${fmt(ms.write_eff_groups, 2)}</b>/${m.write_groups || m.g}`}</div></div>
            <div class="mo-stat-box"><div class="mo-stat-k">${tr('跨组标准差', 'Mean SD')}</div><div class="mo-stat-v">${isGr ? '0.0000' : fmt(ms.write_std, 4)}</div><div class="mo-stat-ref">${tr('iHC 基线 = 0.0000', 'iHC baseline = 0')}</div></div>
            <div class="mo-stat-box"><div class="mo-stat-k">${tr('组间平均相关', 'Mean Corr.')}</div><div class="mo-stat-v">${isGr ? '1.00' : fmt(ms.write_corr, 2)}</div><div class="mo-stat-ref">${isGr ? tr('恒为 1.00（完全同步）', 'Constant 1.00') : `${tr('最低', 'min')} ${fmt(minWc.write?.corr ?? ms.write_corr, 2)} (${minWc.label})`}</div></div>
          </div>
          <div class="mo-hero-foot">${isGr
            ? tr('<b>写门观察：</b>GR 保留逐流标量写门（<code>G_w = 1</code>），写端无通道分化。', '<b>Write summary:</b> GR retains per-stream scalar writes (<code>G_w = 1</code>), zero channel spread.')
            : isGrRw
              ? tr(`<b>写门观察：</b>取消共享标量底座后，逐通道写门有效组数升至 <b>${fmt(ms.write_eff_groups, 2)}</b>（相关降至 <b>${fmt(ms.write_corr, 2)}</b>），同时验证 BPB 出现退化。`,
                   `<b>Write summary:</b> Without a shared scalar anchor, channel-wise write effective groups rise to <b>${fmt(ms.write_eff_groups, 2)}</b> (corr <b>${fmt(ms.write_corr, 2)}</b>), accompanied by BPB regression.`)
              : tr(`<b>写门观察：</b>极差峰值在 <b>${maxW.label}</b>（拉开 <b>${fmt(maxW.write.range, 3)}</b>，占满量程 ${(maxW.write.range / 2 * 100).toFixed(0)}%），有效独立组数稳定在 <b>${fmt(ms.write_eff_groups, 2)}</b>。`,
                   `<b>Write summary:</b> Peak spread at <b>${maxW.label}</b> (<b>${fmt(maxW.write.range, 3)}</b>, ${(maxW.write.range / 2 * 100).toFixed(0)}% of range), while effective groups remain stable at <b>${fmt(ms.write_eff_groups, 2)}</b>.`)}</div>
        </div>
      </div>`;

    // All-models sortable table (excluding r=4/r=16 per author draft; those live in rank card below)
    const rows = names.map(n => ({ name: n, m: model(d, n) })).filter(x => x.m);
    rows.sort((a, b) => {
      if ((a.name === 'iHC') !== (b.name === 'iHC')) return a.name === 'iHC' ? 1 : -1;
      if (s.sort === 'g') return (a.m.g || 1) - (b.m.g || 1);
      if (s.sort === 'read_corr') return a.m.s.read_corr - b.m.s.read_corr;
      if (s.sort === 'write_corr') return a.m.s.write_corr - b.m.s.write_corr;
      return a.m.s.mean_corr - b.m.s.mean_corr;
    });

    const thSort = (k, label) => `<th class="sortable ${s.sort === k ? 'sort-active' : ''}" data-set="sort" data-val="${k}">${label}${s.sort === k ? ' ↑' : ''}</th>`;
    const tableHtml = `
      <div class="mo-table-wrap"><table class="mo-tbl">
        <thead><tr>
          <th>${tr('模型（点击切换图表）', 'Model (click to inspect)')}</th>
          <th class="sortable ${s.sort === 'g' ? 'sort-active' : ''}" data-set="sort" data-val="g">${tr('读 / 写 G', 'R / W G')}${s.sort === 'g' ? ' ↑' : ''}</th>
          <th>${tr('读极差 ↑', 'R Range')}</th>
          <th>${tr('读 std', 'R SD')}</th>
          ${thSort('read_corr', tr('读相关 ↓', 'R Corr'))}
          <th>${tr('写极差 ↑', 'W Range')}</th>
          <th>${tr('写 std', 'W SD')}</th>
          ${thSort('write_corr', tr('写相关 ↓', 'W Corr'))}
          ${thSort('corr', tr('综合相关 ↓', 'Mean Corr'))}
          <th>${tr('有效组数 r / w', 'Eff. Groups r/w')}</th>
        </tr></thead>
        <tbody>${rows.map(({ name, m: mm }) => {
          const isIhc = name === 'iHC';
          const isActive = name === s.m;
          const rg = mm.read_groups || mm.g, wg = mm.write_groups || mm.g;
          const gStr = rg === wg ? String(rg) : `${rg} / ${wg}`;
          const cls = isIhc ? 'mo-row-ref' : isActive ? 'mo-row-active mo-row-click' : 'mo-row-click';
          return `<tr class="${cls}" ${isIhc ? '' : `data-pick-model="${name}"`}>
            <th><b>${dispName(name)}</b>${name === 'G=16' ? `<span class="mo-role-pill rose">${tr('默认', 'Def')}</span>` : ''}</th>
            <td class="mo-mono">${gStr}</td>
            <td class="mo-mono">${fmt(mm.s.read_range, 3)}</td>
            <td class="mo-mono">${fmt(mm.s.read_std, 4)}</td>
            <td class="mo-mono">${isIhc ? '1.000' : fmt(mm.s.read_corr, 3)}</td>
            <td class="mo-mono">${wg <= 1 ? '0.000' : fmt(mm.s.write_range, 3)}</td>
            <td class="mo-mono">${wg <= 1 ? '0.0000' : fmt(mm.s.write_std, 4)}</td>
            <td class="mo-mono">${wg <= 1 ? '1.000' : fmt(mm.s.write_corr, 3)}</td>
            <td class="mo-mono"><b>${isIhc ? '1.000' : fmt(mm.s.mean_corr, 3)}</b></td>
            <td class="mo-mono ${name === 'GR-RW' ? 'mo-bad' : ''}"><b>${fmt(mm.s.read_eff_groups, 2)} / ${fmt(mm.s.write_eff_groups, 2)}</b></td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>`;

    const modelOpts = names.filter(n => n !== 'iHC').map(n => [n, dispName(n)]);
    const layerOpts = [['avg', tr('全网平均（所有子层均值）', 'All-sublayer mean')], ...m.L.map(l => [l.label, l.label === 'Head' ? tr('Head（输出汇总读门）', 'Head (LM output read)') : l.label])];

    const cardOverview = card(
      tr('表 2 · 有效组数与多样性总览', 'TABLE 2 · EFFECTIVE GROUPS & DIVERSITY'),
      'blue',
      tr(`${dispName(s.m)}（d${d}）门控多样性与各模型有效组数对照`, `${dispName(s.m)} (d${d}) Gate Diversity & Effective Group Counts`),
      tr('每模型在 6 源验证集抽样 6,144 tokens 精确统计；点击下方任意行同步切换卡片与热图/逐层图', 'Measured over 6,144 stratified tokens per model; click any table row to inspect its heatmaps & layer bars'),
      [seg('width', [[768, 'd768'], [1024, 'd1024']], d, 'blue', tr('档位', 'Width')), select('m', modelOpts, s.m, tr('当前模型', 'Model'))].join(''),
      `${heroCards}
       <div class="mo-subpanel" style="margin-bottom:14px">
         <div class="mo-subhead">
           <h5>${tr('名义分组数 G vs 实际动态有效组数（读 / 写）', 'Nominal G vs. Effective Dynamic Group Count (Read / Write)')}</h5>
           <small style="display:inline-flex;align-items:center;gap:12px">
             <span><i class="sw-sq" style="background:var(--rose);vertical-align:-1px;margin-right:4px"></i>${tr('读门 Read', 'Read')}</span>
             <span><i class="sw-sq" style="background:var(--blue);vertical-align:-1px;margin-right:4px"></i>${tr('写门 Write', 'Write')}</span>
           </small>
         </div>
         <div class="mo-svg-stage" id="eff-bars-stage"></div>
       </div>
       ${tableHtml}
       <div class="mo-caption blue">${tr(
         '<b>有效组数计算定义：</b>将每层门控激活 <code>H ∈ ℝ^(N×4×G)</code> 减去各组跨 token 均值得到动态波动矩阵 <code>H_dyn</code>，由奇异值方差占比 <code>p_i = σ_i² / ∑ σ_j²</code> 计算香农谱熵有效秩 <code>exp(−∑ p_i ln p_i) ∈ [1, G]</code>（对全网子层取平均）。所有组完全同步起伏时为 <code>1</code>；<code>k</code> 个正交动态方向等方差独立变化时为 <code>k</code>。',
         '<b>Effective group count definition:</b> Subtract each group’s cross-token mean from gate activations <code>H ∈ ℝ^(N×4×G)</code> to form <code>H_dyn</code>, normalize singular-value variance shares <code>p_i = σ_i² / ∑ σ_j²</code>, and compute spectral-entropy effective rank <code>exp(−∑ p_i ln p_i) ∈ [1, G]</code> (averaged across sublayers): <code>1</code> for complete lockstep, <code>k</code> for <code>k</code> equal-variance orthogonal modes.'
       )}</div>`
    );

    const cardHeatmap = card(
      tr('图 2a · 组间相关性热图', 'FIG. 2a · GROUP CORRELATION HEATMAP'),
      '',
      tr(`${dispName(s.m)}：各通道组是否在各自独立工作？（读 vs 写）`, `${dispName(s.m)}: Do Channel Groups Move Independently? (Read vs. Write)`),
      tr('左侧附固定单组基线 iHC (G=1) ≡ 1.00 参照；相关越低甚至为负，说明不同组学出了更独立的门控分工', 'Compared against scalar iHC (G=1) ≡ 1.00; lower or negative correlation indicates stronger independent specialization'),
      select('layer', layerOpts, s.layer, tr('查看位置', 'Slice')),
      `<div class="mo-grid-2">
         <div class="mo-subpanel">
           <div class="mo-subhead"><h5>${tr('读门 H_pre 组间相关', 'Read Gate H_pre Correlation')}</h5><small id="hm-pre-sub"></small></div>
           <div class="mo-corr-wrap">
             <div class="mo-ihc-mini"><div class="lbl">iHC (G=1)<br>${tr('固定 1 组', 'Scalar')}</div><div class="mo-ihc-box">1.00</div></div>
             <div><canvas id="cv-hm-pre" width="310" height="310"></canvas></div>
           </div>
         </div>
         <div class="mo-subpanel">
           <div class="mo-subhead"><h5>${tr('写门 H_post 组间相关', 'Write Gate H_post Correlation')}</h5><small id="hm-post-sub"></small></div>
           <div class="mo-corr-wrap" id="hm-post-wrap">
             <div class="mo-ihc-mini"><div class="lbl">iHC (G=1)<br>${tr('固定 1 组', 'Scalar')}</div><div class="mo-ihc-box">1.00</div></div>
             <div><canvas id="cv-hm-post" width="310" height="310"></canvas></div>
           </div>
         </div>
       </div>
       <div class="mo-colorbar">
         <span>−1.0 ${tr('（反向分工）', '(Anti-corr)')}</span>
         <div class="mo-colorbar-bar"></div>
         <span>0 ${tr('（独立）', '(Indep.)')}</span>
         <span>+1.0 ${tr('（完全同步）', '(Sync)')}</span>
       </div>
       ${m.n < (m.read_groups || m.g) ? `<div class="mo-caption blue">${tr(`注：该模型有 ${m.read_groups || m.g} 组，热图按相邻 ${Math.round((m.read_groups || m.g) / m.n)} 组均分为 ${m.n} 连续块展示；上方统计数字与有效组数均为全通道精确计算。`, `Note: For ${m.read_groups || m.g} groups, heatmaps bin into ${m.n} contiguous blocks for legibility while all table statistics are exact.`)}</div>` : ''}`
    );

    const cardBars = card(
      tr('图 2b · 逐层跨组差异幅度', 'FIG. 2b · LAYER-BY-LAYER SPREAD'),
      'lav',
      tr(`${dispName(s.m)}：每一层的读与写各自拉开了多少？（极差 + 标准差叠条）`, `${dispName(s.m)}: Per-Sublayer Cross-Group Range & SD Overlay`),
      tr('浅色外条为跨组极差 (max − min)，深色内条为跨组标准差 (std)；虚线 0 为 iHC 基线；带 * 为长上下文层；点击任意行同步切换上方热图', 'Light outer bar = range (max−min), dark inner bar = SD; dashed 0 = iHC; * marks long-context layers; click any row to sync heatmap above'),
      '',
      `<div class="mo-grid-2">
         <div class="mo-subpanel">
           <div class="mo-subhead"><h5>${tr('读门 H_pre 逐层差异（量程 0~1，含 Head）', 'Read Gate H_pre (0–1, incl. Head)')}</h5><small>${tr('均值', 'Mean')}: ${fmt(ms.read_range, 3)} / std ${fmt(ms.read_std, 3)}</small></div>
           <div class="mo-svg-stage" id="layer-bar-pre"></div>
           <div class="mo-legend"><span><i class="sw-sq" style="background:var(--rose-bg);border:1px solid var(--rose-soft)"></i>${tr('极差 max−min', 'Range')}</span><span><i class="sw-sq" style="background:var(--rose)"></i>${tr('标准差 std', 'SD')}</span><span><i class="sw-sq" style="background:var(--lav)"></i>Head</span></div>
         </div>
         <div class="mo-subpanel">
           <div class="mo-subhead"><h5>${tr('写门 H_post 逐层差异（量程 0~2）', 'Write Gate H_post (0–2)')}</h5><small>${isGr ? tr('标量写 ≡ 0', 'Scalar write ≡ 0') : `${tr('均值', 'Mean')}: ${fmt(ms.write_range, 3)} / std ${fmt(ms.write_std, 3)}`}</small></div>
           <div class="mo-svg-stage" id="layer-bar-post"></div>
           <div class="mo-legend"><span><i class="sw-sq" style="background:var(--blue-bg);border:1px solid var(--blue-soft)"></i>${tr('极差 max−min', 'Range')}</span><span><i class="sw-sq" style="background:var(--blue)"></i>${tr('标准差 std', 'SD')}</span></div>
         </div>
       </div>`
    );

    return cardOverview + cardHeatmap + cardBars;
  };

  function corrColor(v) {
    v = Math.max(-1, Math.min(1, v));
    if (v >= 0) return `rgb(${Math.round(255 + (90 - 255) * v)},${Math.round(255 + (127 - 255) * v)},${Math.round(255 + (174 - 255) * v)})`;
    const k = -v;
    return `rgb(${Math.round(255 + (202 - 255) * k)},${Math.round(255 + (111 - 255) * k)},${Math.round(255 + (111 - 255) * k)})`;
  }

  function drawProbes(el, s) {
    const d = s.width;
    const m = model(d, s.m);
    if (!m) return;

    // Bind table row clicks & sortable column headers
    $$('[data-pick-model]', el).forEach(rowEl => {
      rowEl.onclick = () => set('probes', 'm', rowEl.dataset.pickModel);
    });
    $$('th.sortable', el).forEach(th => {
      th.onclick = () => set('probes', 'sort', th.dataset.val);
    });

    // 1. Visual Effective Group Count bar chart (Nominal G vs Read/Write Eff Groups)
    const effHost = $('#eff-bars-stage', el);
    if (effHost) {
      const list = probeNamesFor(d).filter(n => n !== 'iHC').map(n => ({ name: n, m: model(d, n) }));
      const W = 960, H = 26 + list.length * 26 + 24;
      const ml = 112, mr = 78, mt = 14, mb = 24;
      const x0 = ml, x1 = W - mr;
      const maxEff = Math.max(7.2, ...list.map(x => Math.max(x.m.s.read_eff_groups, x.m.s.write_eff_groups)));
      const xP = v => x0 + (v / maxEff) * (x1 - x0);
      const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}` });
      svg.appendChild(svgEl('rect', { x: 0, y: 0, width: W, height: H, fill: '#FFFFFF', rx: 6 }));

      // Shaded MoRE ~1.5-2.5 band
      svg.appendChild(svgEl('rect', { x: xP(1.4), y: mt, width: xP(2.6) - xP(1.4), height: list.length * 26, fill: '#F0F4F8', rx: 4 }));
      for (const tk of [1, 2, 3, 4, 5, 6, 7]) {
        if (tk > maxEff) break;
        svg.appendChild(svgEl('line', { x1: xP(tk), y1: mt, x2: xP(tk), y2: mt + list.length * 26, stroke: tk === 1 ? '#B4BCC6' : '#EEF1F6', 'stroke-dasharray': tk === 1 ? '3 3' : '' }));
        svg.appendChild(svgEl('text', { x: xP(tk), y: H - 5, 'text-anchor': 'middle', fill: '#7A8288', 'font-size': 10.5 }, tk === 1 ? '1 (iHC)' : String(tk)));
      }
      list.forEach(({ name, m: mm }, i) => {
        const y = mt + i * 26 + 4;
        const isSel = name === s.m;
        const lbl = name === 'GC' ? 'G=C/r4' : name;
        const grp = svgEl('g', { style: 'cursor:pointer' });
        grp.addEventListener('click', () => set('probes', 'm', name));
        if (isSel) grp.appendChild(svgEl('rect', { x: 4, y: y - 3, width: W - 8, height: 24, rx: 5, fill: '#FBF2F3' }));
        grp.appendChild(svgEl('text', { x: x0 - 10, y: y + 13, 'text-anchor': 'end', fill: name === 'GR-RW' ? '#965C66' : isSel ? '#965C66' : '#23282D', 'font-size': 11.4, 'font-weight': isSel || name === 'GR-RW' ? 700 : 600 }, lbl));
        const rW = Math.max(3, xP(mm.s.read_eff_groups) - x0);
        const wW = Math.max(3, xP(mm.s.write_eff_groups) - x0);
        grp.appendChild(svgEl('rect', { x: x0, y: y + 1, width: rW, height: 7.5, rx: 2.5, fill: '#CA6F6F' }));
        grp.appendChild(svgEl('rect', { x: x0, y: y + 10, width: wW, height: 7.5, rx: 2.5, fill: mm.write_groups <= 1 ? '#CBD5E1' : '#5A7FAE' }));
        grp.appendChild(svgHaloText({ x: Math.max(x0 + rW, x0 + wW) + 8, y: y + 13, fill: name === 'GR-RW' ? '#965C66' : '#494E52', 'font-size': 10.8, 'font-weight': 650 },
          `${fmt(mm.s.read_eff_groups, 2)} / ${fmt(mm.s.write_eff_groups, 2)}`, isSel ? '#FBF2F3' : '#FFFFFF', 3.2));
        svg.appendChild(grp);
      });
      effHost.innerHTML = '';
      effHost.appendChild(svg);
    }

    // 2. Heatmaps (Read + Write)
    drawProbeHeatmaps(el, s);

    // 3. Dual-layered Per-Sublayer Bars (SVG with outer range + inner std)
    const drawLayerSvg = (hostId, items, maxDom, colLight, colBorder, colDark, isRead) => {
      const host = $('#' + hostId, el);
      if (!host) return;
      const rowH = 21;
      const W = 490, H = 14 + items.length * rowH + 24;
      const ml = 70, mr = 42, mt = 8, mb = 22;
      const pw = W - ml - mr;
      const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}` });
      svg.appendChild(svgEl('rect', { x: 0, y: 0, width: W, height: H, fill: '#FFFFFF', rx: 6 }));

      const ticks = maxDom <= 1 ? [0, 0.25, 0.5, 0.75, 1.0] : [0, 0.5, 1.0, 1.5, 2.0];
      ticks.forEach((tv, idx) => {
        const x = ml + (tv / maxDom) * pw;
        svg.appendChild(svgEl('line', { x1: x, y1: mt, x2: x, y2: mt + items.length * rowH, stroke: idx === 0 ? '#9AA3AD' : '#EDF0F5', 'stroke-dasharray': idx === 0 ? '4 3' : '' }));
        svg.appendChild(svgEl('text', { x, y: H - 5, 'text-anchor': 'middle', fill: idx === 0 ? '#616B78' : '#7A8288', 'font-size': 10 }, idx === 0 ? '0 (iHC)' : tv.toFixed(tv === 1 || tv === 2 ? 0 : 2)));
      });

      items.forEach((it, idx) => {
        const y = mt + idx * rowH + 2;
        const bh = rowH - 5;
        const isHead = it.label === 'Head';
        const isSel = it.label === s.layer;
        const wRng = Math.min(1, it.range / maxDom) * pw;
        const wStd = Math.min(1, it.std / maxDom) * pw;
        const g = svgEl('g', { style: 'cursor:pointer' });
        g.addEventListener('click', () => {
          state.probes.layer = it.label;
          const sel = $('select[data-set="layer"]', el);
          if (sel) sel.value = it.label;
          drawProbeHeatmaps(el, state.probes);
        });
        g.addEventListener('mouseenter', ev => showTip(ev, `${it.label} · ${isRead ? tr('读门', 'Read') : tr('写门', 'Write')}`, [
          [tr('跨组极差 max−min', 'Range (max−min)'), fmt(it.range, 4)],
          [tr('跨组标准差 std', 'SD'), fmt(it.std, 4)],
          [tr('组间相关', 'Mean Corr.'), it.corr == null ? '—' : fmt(it.corr, 3)],
        ]));
        g.addEventListener('mousemove', moveTip);
        g.addEventListener('mouseleave', hideTip);

        if (isSel) g.appendChild(svgEl('rect', { x: 2, y: y - 2, width: W - 4, height: bh + 4, rx: 4, fill: '#F0F4F8' }));
        g.appendChild(svgEl('text', { x: ml - 6, y: y + bh * 0.78, 'text-anchor': 'end', fill: it.is_long ? '#23282D' : '#616B78', 'font-size': 10.6, 'font-weight': it.is_long ? 700 : 500 },
          it.label + (it.is_long ? ' *' : '')));
        if (it.range > 0) {
          g.appendChild(svgEl('rect', { x: ml, y, width: Math.max(2, wRng), height: bh, rx: 2.5, fill: isHead ? '#F4F1F8' : colLight, stroke: isHead ? '#AAA1C2' : colBorder, 'stroke-width': 1 }));
        }
        if (it.std > 0) {
          g.appendChild(svgEl('rect', { x: ml, y: y + bh * 0.22, width: Math.max(2, wStd), height: bh * 0.56, rx: 2, fill: isHead ? '#9078A8' : colDark }));
        }
        g.appendChild(svgHaloText({ x: ml + wRng + 5, y: y + bh * 0.78, fill: '#616B78', 'font-size': 10.2 }, it.range.toFixed(2), isSel ? '#F0F4F8' : '#FFFFFF', 3.2));
        svg.appendChild(g);
      });
      host.innerHTML = '';
      host.appendChild(svg);
    };

    const preItems = m.L.map(l => ({ label: l.label, is_long: l.is_long, range: l.read.range, std: l.read.std, corr: l.read.corr }));
    const postItems = m.L.filter(l => l.label !== 'Head').map(l => ({
      label: l.label, is_long: l.is_long,
      range: l.write ? l.write.range : 0, std: l.write ? l.write.std : 0, corr: l.write ? l.write.corr : 1,
    }));
    drawLayerSvg('layer-bar-pre', preItems, 1.0, '#FBF2F3', '#C89CA3', '#CA6F6F', true);
    drawLayerSvg('layer-bar-post', postItems, 2.0, '#F0F4F8', '#83A1C7', '#5A7FAE', false);
  }

  function drawProbeHeatmaps(el, s) {
    const m = model(s.width, s.m);
    if (!m) return;
    const n = m.n;
    const at = (arr, i, j) => i === j ? 1 : arr[(Math.max(i, j) * (Math.max(i, j) - 1)) / 2 + Math.min(i, j)] / 1000;

    const drawCanvas = (cv, mat, titlePrefix, rawG) => {
      if (!cv || !mat?.length) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const sizePx = 300;
      cv.width = sizePx * dpr; cv.height = sizePx * dpr;
      cv.style.width = sizePx + 'px'; cv.style.height = sizePx + 'px';
      const ctx = cv.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, sizePx, sizePx);

      const padL = 24, padT = 18, side = sizePx - padL - 8, cell = side / n;
      const binned = rawG > 32;
      const pref = binned ? 'b' : 'g';
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const v = at(mat, i, j);
          ctx.fillStyle = corrColor(v);
          ctx.fillRect(padL + j * cell, padT + i * cell, Math.ceil(cell), Math.ceil(cell));
          if (n <= 8) {
            ctx.fillStyle = Math.abs(v) > 0.45 ? '#FFFFFF' : '#494E52';
            ctx.font = `${n <= 4 ? 11.5 : 9}px ui-monospace,monospace`;
            ctx.textAlign = 'center';
            ctx.fillText(v.toFixed(2), padL + (j + 0.5) * cell, padT + (i + 0.5) * cell + 3);
          }
        }
        if (n <= 16 || i % 2 === 0) {
          ctx.fillStyle = '#7A8288';
          ctx.font = '9.5px ui-monospace,monospace';
          ctx.textAlign = 'right';
          ctx.fillText(pref + i, padL - 4, padT + (i + 0.5) * cell + 3);
          ctx.textAlign = 'center';
          ctx.fillText(String(i), padL + (i + 0.5) * cell, padT - 5);
        }
      }
      ctx.strokeStyle = '#E5E9F0';
      ctx.strokeRect(padL, padT, side, side);

      cv.onmousemove = ev => {
        const r = cv.getBoundingClientRect();
        const scale = sizePx / r.width;
        const j = Math.floor(((ev.clientX - r.left) * scale - padL) / cell);
        const i = Math.floor(((ev.clientY - r.top) * scale - padT) / cell);
        if (i >= 0 && i < n && j >= 0 && j < n) {
          const v = at(mat, i, j);
          showTip(ev, `${titlePrefix} · ${binned ? tr(`块 ${i} × 块 ${j}`, `Block ${i} × ${j}`) : `group ${i} × ${j}`}`, [
            [tr('相关系数 r', 'Correlation r'), fmt(v, 3)],
            ['iHC (G=1)', '1.000'],
          ]);
        } else hideTip();
      };
      cv.onmouseleave = hideTip;
    };

    const preMat = m.maps[0][s.layer] || m.maps[0].avg;
    const layerRow = m.L.find(x => x.label === s.layer);
    const preCorr = s.layer === 'avg' ? m.s.read_corr : (layerRow?.read?.corr ?? m.s.read_corr);
    const preSub = $('#hm-pre-sub', el);
    if (preSub) preSub.textContent = `${tr('均值', 'mean')} ${fmt(preCorr, 2)}`;
    drawCanvas($('#cv-hm-pre', el), preMat, tr('读门', 'Read'), m.read_groups || m.g);

    const postWrap = $('#hm-post-wrap', el);
    const postSub = $('#hm-post-sub', el);
    if (s.layer === 'Head' || (m.write_groups || m.g) <= 1) {
      if (postSub) postSub.textContent = s.layer === 'Head' ? tr('输出头只读', 'Read-only head') : tr('标量写门 ≡ 1.00', 'Scalar write ≡ 1.00');
      if (postWrap) {
        postWrap.innerHTML = `<div style="grid-column:1/-1;min-height:240px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:#FFFFFF;border:1px dashed var(--line);border-radius:8px;padding:18px;text-align:center;color:var(--muted);font-size:12.8px">
          <div class="mo-ihc-box">${s.layer === 'Head' ? '—' : '1.00'}</div>
          <div>${s.layer === 'Head' ? tr('输出端 Head 仅汇总读出残差流进词表头，无写回门控。', 'The LM head only reads out streams into logits; no write gate.') : tr('当前模型写门为每流 1 个标量（G_w = 1），无通道组相关性矩阵。', 'Scalar per-stream write gate (G_w = 1); no group correlation matrix.')}</div>
        </div>`;
      }
    } else {
      if (!$('#cv-hm-post', el) && postWrap) {
        postWrap.innerHTML = `<div class="mo-ihc-mini"><div class="lbl">iHC (G=1)<br>${tr('固定 1 组', 'Scalar')}</div><div class="mo-ihc-box">1.00</div></div><div><canvas id="cv-hm-post" width="310" height="310"></canvas></div>`;
      }
      const postMat = m.maps[1][s.layer] || m.maps[1].avg;
      const postCorr = s.layer === 'avg' ? m.s.write_corr : (layerRow?.write?.corr ?? m.s.write_corr);
      if (postSub) postSub.textContent = `${tr('均值', 'mean')} ${fmt(postCorr, 2)}`;
      drawCanvas($('#cv-hm-post', el), postMat, tr('写门', 'Write'), m.write_groups || m.g);
    }
  }
  plotters.set('probes', drawProbes);

  // ==================== 6. Fixed-G=16 Rank Ablation Card + Spectral Saturation Curve ====================
  figures.rankdata = () => {
    const specs = [
      { key: 'r4', cls: 'ok', pill: 'blue', tag: tr('d768 略优', 'd768 edge'), ew: '384', bpb: '0.760854 (−11.9)', core: '25.004 (+0.246)', swde: '63.73%' },
      { key: 'G=16', cls: 'def', pill: 'rose', tag: tr('默认配置 ★', 'Default ★'), ew: '384', bpb: '0.761278 (−7.6)', core: '24.858 (+0.100)', swde: '62.02%' },
      { key: 'r16', cls: 'warn', pill: 'lav', tag: tr('缩减专家宽', 'Reduced ew'), ew: '352 (−32)', bpb: '0.763934 (+18.9)', core: '24.194 (−0.564)', swde: '59.68%' },
    ];
    const cardsHtml = `<div class="mo-rank-grid">${specs.map(sp => {
      const m = model(768, sp.key), ms = m.s;
      return `<div class="mo-rank-card ${sp.cls}">
        <div class="mo-rank-head"><b>G=16 · r=${m.r}</b><span class="mo-role-pill ${sp.pill}">${sp.tag}</span></div>
        <dl class="mo-rank-dl">
          <dt>${tr('MoE 专家宽 ew', 'Expert width ew')}</dt><dd>${sp.ew}</dd>
          <dt>${tr('隐空间有效秩 z (上限 r)', 'Latent eff. rank z (max r)')}</dt><dd>${fmt(ms.read_eff_rank_z, 2)} / ${fmt(ms.write_eff_rank_z, 2)}</dd>
          <dt>${tr('输出有效组数 (上限 16)', 'Output eff. groups (max 16)')}</dt><dd>${fmt(ms.read_eff_groups, 2)} / ${fmt(ms.write_eff_groups, 2)}</dd>
          <dt>${tr('读门前 4 / 前 8 主方向', 'Read Top-4 / Top-8 var.')}</dt><dd>${(ms.read_spec_top4 * 100).toFixed(1)}% / ${(ms.read_spec_top8 * 100).toFixed(1)}%</dd>
          <dt>${tr('全量 BPB (Δ×10⁻⁴)', 'Full BPB (Δ×10⁻⁴)')}</dt><dd>${sp.bpb}</dd>
          <dt>${tr('11t Final CORE', '11t Final CORE')}</dt><dd>${sp.core}</dd>
          <dt>Long (SWDE)</dt><dd>${sp.swde}</dd>
        </dl>
      </div>`;
    }).join('')}</div>`;

    // Causal bias vs dynamic ablation mini table inside drawer
    const ablRows = ['G=4', 'G=8', 'r4', 'G=16', 'r16', 'G=32'].map(k => {
      const c = ablations[k].changes[0];
      const lbl = k === 'r4' ? 'G=16 · r=4' : k === 'r16' ? 'G=16 · r=16' : k;
      return `<tr><th>${lbl}</th><td class="mo-mono">${fmt(c[5] / 1e4, 4)}</td><td class="mo-mono mo-bad">${fmt(c[4] / 1e4, 4)}</td><td class="mo-mono">${fmt(c[6] / 1e4, 4)}</td><td class="mo-mono">${fmt(c[7] / 1e4, 4)}</td></tr>`;
    }).join('');

    return card(
      tr('图 2c · 固定 G=16 低秩 r 消融', 'FIG. 2c · FIXED G=16 RANK ABLATION'),
      'lav',
      tr('固定 G=16、改变低秩瓶颈 r：隐空间有效秩、动态方差累积解释率与专家宽度权衡', 'Varying Bottleneck r at G = 16: Latent Rank, Cumulative Gate Variance & Expert Width'),
      tr('放宽到 r=16 时前 4 个主方向已解释 >97% 的动态门控方差；为对齐预算把专家宽度从 384 缩到 352 反而导致 BPB 退化', 'Even at r = 16 the top 4 principal modes explain >97% of dynamic gate variance, while trimming expert width 384→352 degrades BPB'),
      '',
      `${cardsHtml}
       <div class="mo-subpanel white">
         <div class="mo-subhead"><h5>${tr('动态门控方差累积解释率曲线（前 k 个 PCA / SVD 主方向占比 · 读写均值）', 'Cumulative Dynamic Gate Variance Explained (Top-k PCA / SVD Modes, R/W Mean)')}</h5><small>${tr('k = 1 已解释 ~79%–84% · k = 4 已覆盖 97.1%–99.0%', 'k = 1 explains ~79%–84% · k = 4 covers 97.1%–99.0%')}</small></div>
         <div class="mo-svg-stage" id="rank-spec-stage"></div>
       </div>
       <div class="mo-caption blue">${tr(
         '<b>指标说明：</b>① <b>隐空间有效秩 z</b> 对 r 维瓶颈向量 <code>z(x) ∈ ℝ^r</code> 的跨 token 协方差求谱熵有效秩 <code>exp(−∑ q_i ln q_i) ∈ [1, r]</code>，衡量瓶颈层自身实际激活的维数（r=16 时仅用到 ~7.9 维）；② <b>上方累积曲线</b>对输出端去均值动态门控 <code>H_dyn</code> 做主成分/奇异值分解，绘制前 <code>k</code> 个正交主方向累计解释的动态方差比例 <code>∑_{i≤k} p_i</code>——前 4 个方向已占满 >97% 方差，因此输出有效组数始终稳定在 ~2。',
         '<b>Metric guide:</b> (1) <b>Latent eff. rank z</b> applies spectral-entropy effective rank <code>exp(−∑ q_i ln q_i) ∈ [1, r]</code> to the r-dim bottleneck <code>z(x)</code> across tokens (~7.9 active dims at r=16); (2) <b>The curve above</b> applies PCA/SVD to mean-centered output gates <code>H_dyn</code> and plots cumulative dynamic variance explained by the top-<code>k</code> orthogonal modes <code>∑_{i≤k} p_i</code>—over 97% sits in 4 modes, keeping effective groups near ~2.'
       )}</div>
       ${drawer(tr('展开查看 6 个检查点「去静态偏置 vs 去动态项」因果消融表', 'Expand 6-Checkpoint Bias-Off vs. Dynamic-Off Causal Ablation'),
         `<div class="mo-table-wrap"><table class="mo-tbl">
           <thead><tr><th>d768 ${tr('检查点', 'Checkpoint')}</th><th>${tr('去静态偏置 ΔBPB', 'Bias Off ΔBPB')}</th><th>${tr('去动态调制 ΔBPB', 'Dynamic Off ΔBPB')}</th><th>${tr('替换为跨词均值', 'Mean Only ΔBPB')}</th><th>${tr('全去掉分组修正', 'All Off ΔBPB')}</th></tr></thead>
           <tbody>${ablRows}</tbody>
         </table></div>
         <p style="margin-top:8px">${tr('6 个检查点一致：去掉动态项带来的 BPB 上升是去掉静态偏置的 2.5–3.5 倍。动态项维度虽低，对结果的影响却大得多。',
           'Across all 6 checkpoints, zeroing dynamic modulation hurts BPB 2.5–3.5× more than zeroing static bias.')}</p>`)}`
    );
  };

  function drawRankSpec(el) {
    const host = $('#rank-spec-stage', el);
    if (!host || !rank_spec) return;
    const W = 940, H = 195, ml = 54, mr = 148, mt = 18, mb = 32;
    const x0 = ml, x1 = W - mr, y0 = mt, y1 = H - mb;
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}` });
    svg.appendChild(svgEl('rect', { x: 0, y: 0, width: W, height: H, fill: '#FFFFFF' }));
    const xP = k => x0 + ((k - 1) / 9) * (x1 - x0);
    const yP = v => y1 - ((v - 76) / 25) * (y1 - y0);

    for (const tv of [80, 85, 90, 95, 100]) {
      svg.appendChild(svgEl('line', { x1: x0, y1: yP(tv), x2: x1, y2: yP(tv), stroke: tv === 95 ? '#E8C5C8' : '#EEF1F6', 'stroke-dasharray': tv === 95 ? '4 3' : '' }));
      svg.appendChild(svgEl('text', { x: x0 - 8, y: yP(tv) + 4, 'text-anchor': 'end', fill: '#7A8288', 'font-size': 10.5 }, tv + '%'));
    }
    for (let k = 1; k <= 10; k++) {
      svg.appendChild(svgEl('line', { x1: xP(k), y1: y0, x2: xP(k), y2: y1, stroke: k === 4 ? '#CFDDF0' : '#F4F6F9', 'stroke-dasharray': k === 4 ? '4 3' : '' }));
      svg.appendChild(svgEl('text', { x: xP(k), y: y1 + 16, 'text-anchor': 'middle', fill: k === 4 || k === 8 ? '#23282D' : '#7A8288', 'font-size': 10.5, 'font-weight': k === 4 || k === 8 ? 700 : 500 }, `k=${k}`));
    }
    const series = [
      { k: 'r4', lbl: 'r = 4 (ew=384)', col: '#5A7FAE', dash: '' },
      { k: 'r8', lbl: 'r = 8 (default)', col: '#CA6F6F', dash: '' },
      { k: 'r16', lbl: 'r = 16 (ew=352)', col: '#9078A8', dash: '5 3' },
    ];
    series.forEach((sr, idx) => {
      const vals = rank_spec[sr.k];
      const d = vals.map((v, i) => `${i ? 'L' : 'M'}${xP(i + 1).toFixed(1)},${yP(v).toFixed(1)}`).join(' ');
      svg.appendChild(svgEl('path', { d, fill: 'none', stroke: sr.col, 'stroke-width': 2.2, 'stroke-dasharray': sr.dash }));
      vals.forEach((v, i) => {
        const pt = svgEl('circle', { cx: xP(i + 1), cy: yP(v), r: 3.4, fill: sr.col, style: 'cursor:pointer' });
        pt.addEventListener('mouseenter', ev => showTip(ev, `G=16 · ${sr.lbl}`, [[tr('前 k 个主方向', 'Top-k modes'), `k = ${i + 1}`], [tr('累计解释动态方差', 'Cumul. var. explained'), `${v.toFixed(2)}%`]]));
        pt.addEventListener('mousemove', moveTip);
        pt.addEventListener('mouseleave', hideTip);
        svg.appendChild(pt);
      });
      svg.appendChild(svgEl('line', { x1: x1 + 14, y1: y0 + 20 + idx * 24, x2: x1 + 32, y2: y0 + 20 + idx * 24, stroke: sr.col, 'stroke-width': 2.4, 'stroke-dasharray': sr.dash }));
      svg.appendChild(svgEl('text', { x: x1 + 38, y: y0 + 24 + idx * 24, fill: '#494E52', 'font-size': 11, 'font-weight': 600 }, sr.lbl));
    });
    svg.appendChild(svgHaloText({ x: xP(4) + 6, y: y1 - 8, fill: '#4A688A', 'font-size': 10.2, 'font-weight': 650 }, tr('前 4 项 > 97%', 'Top-4 > 97%'), '#FFFFFF', 3.4));
    host.innerHTML = '';
    host.appendChild(svg);
  }
  plotters.set('rankdata', drawRankSpec);

  // ==================== 7. GR vs GR-RW Compact Table & Notes ====================
  figures.gr = () => {
    const mkRows = d => ['iHC', 'G=16', ...(d === 768 ? ['GC'] : []), 'GR', 'GR-RW'].map(n => {
      const a = result(d, n), m = model(d, n);
      const isBad = n === 'GR-RW', isDef = n === 'G=16';
      const lbl = n === 'GC' ? 'MoRE G=C/r4' : n === 'G=16' ? 'MoRE G=16 (r=8)' : n;
      const rTxt = n === 'iHC' ? '—' : n === 'GR' ? '40 (R)' : n === 'GR-RW' ? '40 / 40' : String(m.r);
      return `<tr class="${isDef ? 'mo-row-main' : n === 'iHC' ? 'mo-row-ref' : ''}">
        <th><b>${lbl}</b></th>
        <td class="mo-mono">${rTxt}</td>
        <td class="mo-mono ${isBad ? 'mo-bad' : ''}"><b>${fmt(m.s.read_eff_groups, 2)} / ${fmt(m.s.write_eff_groups, 2)}</b></td>
        <td class="mo-mono ${isBad ? 'mo-bad' : ''}">${fmt(a.bpb, 6)}</td>
        <td class="mo-mono">${fmt(a.core, 3)}</td>
        <td class="mo-mono">${a.cl ? (a.cl.long * 100).toFixed(2) + '%' : '—'}</td>
      </tr>`;
    }).join('');

    return card(
      tr('表 3 · 逐通道读写对照', 'TABLE 3 · CHANNEL-WISE FRONTIER'),
      '',
      tr('逐通道读写对比：GR、GR-RW 与 MoRE G=C', 'Channel-Wise Read/Write: GR, GR-RW & MoRE G=C'),
      tr('同样做到逐通道，无标量底座的 GR-RW (r=40) 在两档上均明显退化，保留底座的 MoRE G=C/r4 则维持在 0.761203', 'At channel-wise resolution, unanchored GR-RW (r=40) regresses at both scales while anchored MoRE G=C/r4 holds 0.761203 BPB'),
      '',
      `<div class="mo-grid-2">
         <div>
           <div class="mo-smallhead">d768 · 14.07B tokens</div>
           <div class="mo-table-wrap"><table class="mo-tbl">
             <thead><tr><th>${tr('方法', 'Method')}</th><th>r</th><th>${tr('有效组数 r/w', 'Eff. r/w')}</th><th>BPB ↓</th><th>CORE ↑</th><th>SWDE</th></tr></thead>
             <tbody>${mkRows(768)}</tbody>
           </table></div>
         </div>
         <div>
           <div class="mo-smallhead">d1024 · 34.06B tokens</div>
           <div class="mo-table-wrap"><table class="mo-tbl">
             <thead><tr><th>${tr('方法', 'Method')}</th><th>r</th><th>${tr('有效组数 r/w', 'Eff. r/w')}</th><th>BPB ↓</th><th>CORE ↑</th><th>SWDE</th></tr></thead>
             <tbody>${mkRows(1024)}</tbody>
           </table></div>
         </div>
       </div>`
    );
  };

  figures.grnotes = () => drawer(
    tr('展开查看 GR / GR-RW 实现差异与跨层直接耦合公式', 'Expand GR / GR-RW Architectural Differences & Direct Coupling Formula'),
    `<p>${tr('GR 在每条流内做 RMSNorm，将 4d 维投到 40 维、除以 4、过 SiLU 再投回 4d 并经 sigmoid 门控后求平均；写端将 4d 映到 4 个标量。GR-RW 新增第二条 40 维瓶颈输出逐通道写门（写端均乘 2×sigmoid）。在 d768 上，GR-RW 的训练 FLOPs 比普通残差高约 3.05%，超过主表的 1% 准入线。',
           'GR applies per-stream RMSNorm, projects 4d → 40 → SiLU → 4d → sigmoid for channel-wise reads, and keeps 4 scalar writes. GR-RW adds a symmetric 40-dim bottleneck for channel-wise writes (both writes scaled by 2×sigmoid), using ~3.05% extra FLOPs on d768.')}</p>
     <div class="mo-formula">A<sub>j,i</sub><sup>(g)</sup> = ∑<sub>s=1..4</sub> p<sub>j,s,g</sub> · q<sub>i,s,g</sub></div>
     <p>${tr('这是固定当次门值下，第 i 层写门向第 j 层读门沿恒等残差流传递的直接耦合系数（忽略中间子层非线性变换）。',
           'Direct coupling coefficient along identity residual streams from write layer i to read layer j for group g, holding observed gates fixed.')}</p>`
  );

  // ==================== 8. Fig 3: Side-by-Side Pareto Frontier + 2D Read/Write Phase Map (Synced w/ Dashboard!) ====================
  figures.phase = s => {
    const d = s.width, is10 = d === 1024;
    const controls = [
      seg('width', [[768, 'd768'], [1024, 'd1024']], d, 'blue', tr('左图档位', 'Left Track')),
      seg('y', [['joint', tr('联合指数 ↑', 'Combined ↑')], ['bpb', tr('BPB 增益 ↑', 'BPB Gain ↑')], ['core', tr('11t CORE ↑', '11t CORE ↑')], ['long', 'Long SWDE ↑']], s.y, '', tr('纵轴', 'Y Axis')),
    ].join('');

    const pts = trackResults(d).filter(a => a.g || ['iHC', 'GC', 'GR', 'GR-RW'].includes(a.name));
    const coordRows = pts.map(a => {
      const m = model(d, a.name);
      const rInd = 1 - m.s.read_corr, wInd = 1 - m.s.write_corr, avgInd = 1 - m.s.mean_corr;
      return `<tr>
        <th>${a.name === 'GC' ? 'MoRE G=C/r4' : a.g ? 'MoRE ' + a.name : a.name}</th>
        <td class="mo-mono">${fmt(rInd, 3)}</td>
        <td class="mo-mono">${fmt(wInd, 3)}</td>
        <td class="mo-mono"><b>${fmt(avgInd, 3)}</b></td>
        <td class="mo-mono">${fmt(m.s.read_eff_groups, 2)} / ${fmt(m.s.write_eff_groups, 2)}</td>
        <td class="mo-mono">${a.name === 'iHC' ? '—' : signed(-bGain(d, a), 2)}</td>
      </tr>`;
    }).join('');

    return card(
      tr('图 3 · 组间相关与读写分化', 'FIG. 3 · GROUP CORRELATION & READ–WRITE SPREAD'),
      'lav',
      tr('组间分化度（1 − corr）与读写分布对比', 'Group Differentiation (1 − corr) & 2D Read–Write Spread'),
      tr('左图：各组分化程度与模型表现的权衡；右图：两档模型读门与写门分化度的二维分布', 'Left: Group differentiation vs. performance; Right: Read vs. write differentiation across d768 and d1024'),
      controls,
      `<div class="mo-grid-2">
         <div class="mo-subpanel white">
           <div class="mo-subhead">
             <h5>${tr(`图 3A · d${d} 组间分化度 (1−corr) 与模型表现`, `Fig 3A · d${d} Differentiation (1−corr) vs. Performance`)}</h5>
             <small>${tr('↖ 越靠左上：相关性更高、表现更好', '↖ Upper-left: more aligned & higher score')}</small>
           </div>
           <div class="mo-svg-stage" id="phase-3a"></div>
           <div class="mo-legend">
             <span><i class="sw-line" style="background:${is10 ? 'var(--blue)' : 'var(--rose)'}"></i>${tr('帕累托前沿', 'Pareto frontier')}</span>
             <span><i class="sw-band ${is10 ? 'blue' : ''}"></i>${is10 ? tr('d1024 前沿甜点区 (0.12–0.18)', 'd1024 frontier (0.12–0.18)') : tr('d768 前沿甜点区 (0.20–0.30)', 'd768 frontier (0.20–0.30)')}</span>
             <span><i class="sw-dash" style="border-color:var(--rose-deep)"></i>GR → GR-RW</span>
           </div>
         </div>
         <div class="mo-subpanel white">
           <div class="mo-subhead">
             <h5>${tr('图 3B · 读门 vs 写门分化度（两档汇总）', 'Fig 3B · Read vs. Write Spread (Both Scales)')}</h5>
             <small>${tr('MoRE 读写分化大致接近 · GR-RW 写端大幅散开', 'MoRE stays near Read ≈ Write · GR-RW scatters on write')}</small>
           </div>
           <div class="mo-svg-stage" id="phase-3b"></div>
           <div class="mo-legend">
             <span><i class="sw-dot" style="background:var(--rose)"></i>d768 MoRE</span>
             <span><i class="sw-sq" style="background:var(--blue)"></i>d768 G=C/r4</span>
             <span><i class="sw-diamond" style="background:var(--blue)"></i>d1024 MoRE (G=8,16,32)</span>
             <span><i class="sw-hollow" style="border-color:var(--lav)"></i>GR (W=0)</span>
           </div>
         </div>
       </div>
       ${drawer(tr(`展开 d${d} 各点 1 − corr 数值表`, `Expand exact d${d} 1 − corr values`),
         `<div class="mo-table-wrap"><table class="mo-tbl">
           <thead><tr><th>${tr('模型', 'Model')}</th><th>${tr('读 1−r', 'Read 1−r')}</th><th>${tr('写 1−r', 'Write 1−r')}</th><th>${tr('均值 1−r', 'Mean 1−r')}</th><th>${tr('有效组数 r/w', 'Eff. r/w')}</th><th>Δ BPB (×10⁻⁴)</th></tr></thead>
           <tbody>${coordRows}</tbody>
         </table></div>`)}`
    );
  };

  function drawPhase(el, s) {
    const d = s.width, is10 = d === 1024;
    const mode = s.y;

    // ===== FIG 3A =====
    const hostA = $('#phase-3a', el);
    if (hostA) {
      const W = 540, H = 372, ml = 58, mr = 24, mt = 38, mb = 50;
      const x0 = ml, x1 = W - mr, y0 = mt, y1 = H - mb;
      const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}` });
      svg.appendChild(svgEl('rect', { x: 0, y: 0, width: W, height: H, fill: '#FFFFFF' }));
      addArrowMarker(svg, 'arr-3a', '#965C66');

      const yOf = a => mode === 'joint' ? joint(d, a) : mode === 'bpb' ? bGain(d, a) : mode === 'core' ? a.core : a.cl.long * 100;
      const pts = trackResults(d).filter(a => a.g || ['iHC', 'GC', 'GR', 'GR-RW'].includes(a.name)).map(a => {
        const m = model(d, a.name);
        const col = a.name === 'iHC' ? '#7A8288' : a.name === 'GR' ? '#9078A8' : a.name === 'GR-RW' ? '#965C66' : a.name === 'GC' ? '#5A7FAE' : is10 ? '#5A7FAE' : '#CA6F6F';
        const shape = a.name === 'iHC' || a.name === 'GR' ? (is10 && a.name === 'GR' ? 'hdiamond' : 'hollow') : a.name === 'GC' ? 'square' : is10 ? 'diamond' : 'circle';
        return { a, m, x: 1 - m.s.mean_corr, y: yOf(a), col, shape };
      });

      const xMin = -0.04, xMax = is10 ? 0.72 : 0.59;
      let yMin, yMax, yTicksA;
      if (is10) {
        if (mode === 'joint') { yMin = -2.6; yMax = 1.35; yTicksA = [-2, -1, 0, 1]; }
        else if (mode === 'bpb') { yMin = -38; yMax = 16; yTicksA = [-30, -20, -10, 0, 10]; }
        else if (mode === 'core') { yMin = 34.35; yMax = 36.35; yTicksA = [34.5, 35.0, 35.5, 36.0]; }
        else { yMin = 69.8; yMax = 77.4; yTicksA = [70, 72, 74, 76]; }
      } else {
        if (mode === 'joint') { yMin = -4.2; yMax = 1.55; yTicksA = [-4, -3, -2, -1, 0, 1]; }
        else if (mode === 'bpb') { yMin = -54; yMax = 24; yTicksA = [-50, -35, -20, -5, 10]; }
        else if (mode === 'core') { yMin = 23.0; yMax = 25.65; yTicksA = [23.2, 23.8, 24.4, 25.0]; }
        else { yMin = 57.2; yMax = 65.8; yTicksA = [58, 60, 62, 64]; }
      }
      const xP = v => x0 + ((v - xMin) / (xMax - xMin)) * (x1 - x0);
      const yP = v => y1 - ((v - yMin) / (yMax - yMin)) * (y1 - y0);

      // Sweet-spot upper-left frontier zone (clipped at iHC baseline so it frames ONLY the winning frontier!)
      const yIhcA = yP(yOf(baseline(d)));
      const zoneH = Math.max(60, Math.min(y1 - y0, yIhcA - y0 + 12));
      if (is10) {
        const zx = xP(0.112), zw = xP(0.192) - xP(0.112);
        svg.appendChild(svgEl('rect', { x: zx, y: y0, width: zw, height: zoneH, fill: '#F0F4F8', rx: 8 }));
        svg.appendChild(svgEl('rect', { x: zx, y: y0, width: zw, height: 3, fill: '#5A7FAE', rx: 1.5, opacity: 0.75 }));
        svg.appendChild(svgEl('text', { x: zx + zw / 2, y: y0 - 11, 'text-anchor': 'middle', fill: '#4A688A', 'font-size': 10.5, 'font-weight': 700 }, tr('d1024 前沿甜点区', 'd1024 Frontier Zone')));
      } else {
        const zx = xP(0.192), zw = xP(0.306) - xP(0.192);
        svg.appendChild(svgEl('rect', { x: zx, y: y0, width: zw, height: zoneH, fill: '#FBF2F3', rx: 8 }));
        svg.appendChild(svgEl('rect', { x: zx, y: y0, width: zw, height: 3, fill: '#CA6F6F', rx: 1.5, opacity: 0.75 }));
        svg.appendChild(svgEl('text', { x: zx + zw / 2, y: y0 - 11, 'text-anchor': 'middle', fill: '#965C66', 'font-size': 10.5, 'font-weight': 700 }, tr('MoRE 前沿甜点区 (0.20–0.30)', 'MoRE Frontier Zone (0.20–0.30)')));
      }
      svg.appendChild(svgEl('rect', { x: x1 - 112, y: y0 - 26, width: 110, height: 20, rx: 5, fill: '#F0F4F8', stroke: '#CFDDF0' }));
      svg.appendChild(svgEl('text', { x: x1 - 57, y: y0 - 12.5, 'text-anchor': 'middle', fill: '#4A688A', 'font-size': 10, 'font-weight': 700 }, tr('↖ 帕累托最优方向', '↖ Pareto Optimal')));

      // Grid & axes
      for (const tv of yTicksA) {
        svg.appendChild(svgEl('line', { x1: x0, y1: yP(tv), x2: x1, y2: yP(tv), stroke: '#EEF1F6' }));
        const txt = mode === 'bpb' ? (tv === 0 ? '0' : signed(tv, 0)) : mode === 'joint' ? (tv === 0 ? '0' : signed(tv, 0)) : mode === 'long' ? tv + '%' : tv.toFixed(1);
        svg.appendChild(svgEl('text', { x: x0 - 7, y: yP(tv) + 3.5, 'text-anchor': 'end', fill: '#7A8288', 'font-size': 10.6 }, txt));
      }
      for (const tx of (is10 ? [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7] : [0, 0.1, 0.2, 0.3, 0.4, 0.5])) {
        svg.appendChild(svgEl('line', { x1: xP(tx), y1: y0, x2: xP(tx), y2: y1, stroke: '#F4F6F9' }));
        svg.appendChild(svgEl('text', { x: xP(tx), y: y1 + 16, 'text-anchor': 'middle', fill: '#494E52', 'font-size': 10.6 }, tx.toFixed(1)));
      }
      svg.appendChild(svgEl('line', { x1: x0, y1: y1, x2: x1, y2: y1, stroke: '#CFD6E0' }));
      svg.appendChild(svgEl('line', { x1: x0, y1: y0, x2: x0, y2: y1, stroke: '#CFD6E0' }));
      svg.appendChild(svgEl('text', { x: (x0 + x1) / 2, y: H - 8, 'text-anchor': 'middle', fill: '#7A8288', 'font-size': 10.8 },
        tr('1 − 组间相关均值（左：各组更同步 → 右：各组更独立）', '1 − mean_corr (left: more synchronized → right: more independent)')));

      // Pareto frontier (min x, max y)
      const sorted = [...pts].sort((a, b) => a.x - b.x || b.y - a.y);
      const frontier = [];
      let bestY = -Infinity;
      for (const p of sorted) {
        if (p.y > bestY + 1e-9) { frontier.push(p); bestY = p.y; }
      }
      const frontNames = new Set(frontier.map(p => p.a.name));
      const fCol = is10 ? '#5A7FAE' : '#CA6F6F';
      if (frontier.length >= 2) {
        const fp = frontier.map(p => [xP(p.x), yP(p.y)]);
        const areaD = `M${fp[0][0].toFixed(1)},${y1.toFixed(1)} ` + fp.map(([x, y]) => `L${x.toFixed(1)},${y.toFixed(1)}`).join(' ') + ` L${x1.toFixed(1)},${fp.at(-1)[1].toFixed(1)} L${x1.toFixed(1)},${y1.toFixed(1)} Z`;
        svg.appendChild(svgEl('path', { d: areaD, fill: '#616B78', opacity: 0.04 }));
        svg.appendChild(svgEl('line', { x1: fp.at(-1)[0], y1: fp.at(-1)[1], x2: x1, y2: fp.at(-1)[1], stroke: fCol, 'stroke-dasharray': '4 4', opacity: 0.55 }));
        svg.appendChild(svgEl('path', { d: fp.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' '), fill: 'none', stroke: fCol, 'stroke-width': 2.5 }));
      }

      // GR -> GR-RW arrow
      const pGr = pts.find(p => p.a.name === 'GR'), pRw = pts.find(p => p.a.name === 'GR-RW');
      if (pGr && pRw) {
        const gx = xP(pGr.x), gy = yP(pGr.y), rx = xP(pRw.x), ry = yP(pRw.y);
        const dx = rx - gx, dy = ry - gy, len = Math.hypot(dx, dy) || 1;
        svg.appendChild(svgEl('line', {
          x1: gx + (dx / len) * 9, y1: gy + (dy / len) * 9, x2: rx - (dx / len) * 11, y2: ry - (dy / len) * 11,
          stroke: '#965C66', 'stroke-width': 2.1, 'stroke-dasharray': '5 4', 'marker-end': 'url(#arr-3a)',
        }));
        let mx, my;
        if (!is10 && mode === 'long') {
          mx = 420; my = 176;
        } else if (dy > 0) {
          mx = Math.min(x1 - 68, (gx + rx) / 2 + 34);
          const yLeft = gy + ((mx - 64 - gx) / dx) * dy;
          my = yLeft - 19;
        } else {
          mx = Math.min(x1 - 68, (gx + rx) / 2 + 24);
          const yLeft = gy + ((mx - 64 - gx) / dx) * dy;
          my = yLeft + 19;
        }
        svg.appendChild(svgEl('rect', { x: mx - 64, y: my - 11, width: 128, height: 20, rx: 5, fill: '#FBF2F3', stroke: '#E8C5C8' }));
        svg.appendChild(svgEl('text', { x: mx, y: my + 2.5, 'text-anchor': 'middle', fill: '#965C66', 'font-size': 9.8, 'font-weight': 700 },
          tr('放开逐通道写 (GR → RW)', 'Channel-wise write')));
      }

      // Non-overlapping label offsets tuned per track AND per metric mode
      const offsets = (is10 ? {
        joint: {
          iHC: [10, 15, 'start'], 'G=16': [-14, -14, 'end', 1], 'G=8': [-14, 18, 'end', 1],
          'G=32': [14, -10, 'start', 1], GR: [-12, 5, 'end'], 'GR-RW': [-10, 16, 'end'],
        },
        bpb: {
          iHC: [10, 15, 'start'], 'G=16': [-16, -14, 'end', 1], 'G=8': [-16, 18, 'end', 1],
          'G=32': [16, -10, 'start', 1], GR: [-12, 5, 'end'], 'GR-RW': [-10, 16, 'end'],
        },
        core: {
          iHC: [10, 15, 'start'], 'G=16': [-16, -12, 'end', 1], 'G=8': [-16, 4, 'end', 1],
          'G=32': [16, 12, 'start', 1], GR: [-12, 5, 'end'], 'GR-RW': [-12, -12, 'end'],
        },
        long: {
          iHC: [10, 15, 'start'], 'G=16': [-16, -10, 'end', 1], 'G=8': [-16, -10, 'end', 1],
          'G=32': [16, -8, 'start', 1], GR: [-12, 5, 'end'], 'GR-RW': [-12, -12, 'end'],
        },
      } : {
        joint: {
          iHC: [10, 15, 'start'], GC: [-24, 22, 'end', 1], 'G=128': [-24, -4, 'end', 1],
          'G=32': [-18, -28, 'end', 1], 'G=64': [16, -20, 'start', 1], 'G=256': [22, 18, 'start', 1],
          'G=16': [22, 4, 'start', 1], 'G=8': [14, -10, 'start', 1], 'G=4': [12, 4, 'start'],
          'G=2': [-12, -10, 'end'], GR: [-12, 5, 'end'], 'GR-RW': [-12, 16, 'end'],
        },
        bpb: {
          iHC: [10, 16, 'start'], 'G=128': [-32, -18, 'end', 1], 'G=32': [-38, -2, 'end', 1],
          GC: [-20, 22, 'end', 1], 'G=64': [-14, 44, 'end', 1], 'G=256': [14, 52, 'middle', 1],
          'G=8': [14, -18, 'start', 1], 'G=16': [24, 30, 'start', 1], 'G=4': [14, -8, 'start'],
          'G=2': [-12, -12, 'end'], GR: [-12, 4, 'end'], 'GR-RW': [-12, 14, 'end'],
        },
        core: {
          iHC: [10, 16, 'start'], 'G=64': [14, -20, 'start', 1], 'G=32': [-24, -22, 'end', 1],
          'G=8': [14, -14, 'start', 1], 'G=16': [16, 18, 'start', 1], 'G=4': [14, -8, 'start'],
          'G=128': [-26, -8, 'end', 1], GR: [-26, 2, 'end', 1], GC: [-24, 22, 'end', 1],
          'G=256': [0, 34, 'middle', 1], 'G=2': [-12, -10, 'end'], 'GR-RW': [-12, 16, 'end'],
        },
        long: {
          iHC: [10, 16, 'start'], GR: [-20, -8, 'end', 1], 'G=256': [-24, -4, 'end', 1],
          'G=32': [-24, 0, 'end', 1], 'G=64': [-34, 4, 'end', 1], GC: [-26, 20, 'end', 1],
          'G=128': [-20, 12, 'end', 1], 'G=16': [-8, 30, 'middle', 1], 'G=8': [16, 10, 'start', 1],
          'G=4': [-14, 16, 'end', 1], 'G=2': [12, -8, 'start'], 'GR-RW': [-12, 16, 'end'],
        },
      })[mode];

      const zxA = is10 ? xP(0.112) : xP(0.192), zwA = (is10 ? xP(0.192) : xP(0.306)) - zxA;
      const halo3A = (tx, ty) => (tx >= zxA + 3 && tx <= zxA + zwA - 3 && ty <= y0 + zoneH) ? (is10 ? '#F0F4F8' : '#FBF2F3') : '#FFFFFF';
      const labels3A = svgEl('g');

      pts.forEach(p => {
        const xx = xP(p.x), yy = yP(p.y);
        const isF = frontNames.has(p.a.name) && p.a.name !== 'iHC';
        if (isF) svg.appendChild(svgEl('circle', { cx: xx, cy: yy, r: 9, fill: 'none', stroke: p.col, 'stroke-width': 1.5, opacity: 0.32 }));
        let mk;
        if (p.shape === 'square') mk = svgEl('rect', { x: xx - 4.8, y: yy - 4.8, width: 9.6, height: 9.6, rx: 2, fill: p.col, stroke: '#FFFFFF', 'stroke-width': 1.4, style: 'cursor:pointer' });
        else if (p.shape === 'diamond' || p.shape === 'hdiamond') mk = svgEl('path', { d: diamondPath(xx, yy, 6.4), fill: p.shape === 'hdiamond' ? '#FFFFFF' : p.col, stroke: p.col, 'stroke-width': 2.2, style: 'cursor:pointer' });
        else mk = svgEl('circle', { cx: xx, cy: yy, r: isF ? 5.4 : 4.8, fill: p.shape === 'hollow' ? '#FFFFFF' : p.col, stroke: p.col, 'stroke-width': 2.2, style: 'cursor:pointer' });

        mk.addEventListener('mouseenter', ev => showTip(ev, `d${d} · ${p.a.name === 'GC' ? 'MoRE G=C/r4' : p.a.name}${isF ? tr(' · 帕累托最优', ' · Pareto') : ''}`, tipForResult(d, p.a)));
        mk.addEventListener('mousemove', moveTip);
        mk.addEventListener('mouseleave', hideTip);
        svg.appendChild(mk);

        const [dx, dy, anc, ldr] = offsets[p.a.name] || [10, -8, 'start', 0];
        if (ldr) svg.appendChild(svgEl('line', { x1: xx, y1: yy, x2: xx + dx + (anc === 'end' ? 3 : -3), y2: yy + dy + (dy < 0 ? 4 : -6), stroke: p.col, 'stroke-width': 0.85, opacity: 0.5 }));
        const shortName = p.a.name === 'GC' ? 'G=C/r4' : p.a.name;
        labels3A.appendChild(svgHaloText({ x: xx + dx, y: yy + dy, 'text-anchor': anc, fill: p.col, 'font-size': 10.2, 'font-weight': 700 }, shortName + (isF ? ' ★' : ''), halo3A(xx + dx, yy + dy), 3.4));
      });
      svg.appendChild(labels3A);

      hostA.innerHTML = '';
      hostA.appendChild(svg);
    }

    // ===== FIG 3B: UNIFIED 2D READ vs WRITE PHASE MAP =====
    const hostB = $('#phase-3b', el);
    if (hostB) {
      const W = 540, H = 372, ml = 54, mr = 22, mt = 38, mb = 50;
      const x0 = ml, x1 = W - mr, y0 = mt, y1 = H - mb;
      const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}` });
      svg.appendChild(svgEl('rect', { x: 0, y: 0, width: W, height: H, fill: '#FFFFFF' }));
      addArrowMarker(svg, 'arr-3b', '#965C66');

      const xMin = -0.04, xMax = 0.78, yMin = -0.05, yMax = 0.64;
      const xP = v => x0 + ((v - xMin) / (xMax - xMin)) * (x1 - x0);
      const yP = v => y1 - ((v - yMin) / (yMax - yMin)) * (y1 - y0);

      // 1. Background zone fills FIRST (under gridlines)
      svg.appendChild(svgEl('rect', { x: x0, y: y0, width: x1 - x0, height: yP(0.38) - y0, fill: '#FBF2F3' }));
      const poly = [[0.09, 0.165], [0.365, 0.42], [0.375, 0.315], [0.11, 0.065]].map(([rx, wy]) => `${xP(rx).toFixed(1)},${yP(wy).toFixed(1)}`).join(' ');
      svg.appendChild(svgEl('polygon', { points: poly, fill: '#F0F4F8' }));

      // 2. Grid & axes SECOND (behind all callouts, borders, markers & text!)
      for (const ty of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6]) {
        svg.appendChild(svgEl('line', { x1: x0, y1: yP(ty), x2: x1, y2: yP(ty), stroke: ty === 0 ? '#D5DCE6' : '#EAEFF5' }));
        svg.appendChild(svgEl('text', { x: x0 - 7, y: yP(ty) + 3.5, 'text-anchor': 'end', fill: '#7A8288', 'font-size': 10.5 }, ty.toFixed(1)));
      }
      for (const tx of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]) {
        svg.appendChild(svgEl('line', { x1: xP(tx), y1: y0, x2: xP(tx), y2: y1, stroke: '#F2F4F8' }));
        svg.appendChild(svgEl('text', { x: xP(tx), y: y1 + 16, 'text-anchor': 'middle', fill: '#494E52', 'font-size': 10.5 }, tx.toFixed(1)));
      }
      svg.appendChild(svgEl('line', { x1: x0, y1: y1, x2: x1, y2: y1, stroke: '#CFD6E0' }));
      svg.appendChild(svgEl('line', { x1: x0, y1: y0, x2: x0, y2: y1, stroke: '#CFD6E0' }));
      svg.appendChild(svgEl('text', { x: 15, y: (y0 + y1) / 2, fill: '#494E52', 'font-size': 10.8, 'font-weight': 700, transform: `rotate(-90 15 ${(y0 + y1) / 2})`, 'text-anchor': 'middle' }, tr('写门分化度 1 − write_corr ↑', 'Write Spread 1 − write_corr ↑')));
      svg.appendChild(svgEl('text', { x: (x0 + x1) / 2, y: H - 8, 'text-anchor': 'middle', fill: '#7A8288', 'font-size': 10.8 }, tr('读门分化度 1 − read_corr →', 'Read Spread 1 − read_corr →')));

      // 3. Zone borders & reference lines THIRD
      svg.appendChild(svgEl('line', { x1: x0, y1: yP(0.38), x2: x1, y2: yP(0.38), stroke: '#DFB2B8', 'stroke-dasharray': '5 4', 'stroke-width': 1.2 }));
      svg.appendChild(svgEl('polygon', { points: poly, fill: 'none', stroke: '#CFDDF0', 'stroke-width': 1.1 }));
      svg.appendChild(svgEl('line', { x1: xP(0), y1: yP(0), x2: xP(0.42), y2: yP(0.42), stroke: '#83A1C7', 'stroke-dasharray': '4 4', 'stroke-width': 1.2, opacity: 0.75 }));
      svg.appendChild(svgEl('line', { x1: xP(0.19), y1: yP(0.315), x2: xP(0.245), y2: yP(0.285), stroke: '#83A1C7', 'stroke-width': 1, opacity: 0.7 }));
      svg.appendChild(svgEl('rect', { x: xP(0.148), y: yP(0.018), width: xP(0.232) - xP(0.148), height: yP(-0.018) - yP(0.018), rx: 7, fill: '#F4F1F8', stroke: '#DDD4EA' }));

      // 4. Both-scale GR -> GR-RW arrows FOURTH
      for (const dd of [768, 1024]) {
        const mG = model(dd, 'GR'), mR = model(dd, 'GR-RW');
        const gx = xP(1 - mG.s.read_corr), gy = yP(0), rx = xP(1 - mR.s.read_corr), ry = yP(1 - mR.s.write_corr);
        const dx = rx - gx, dy = ry - gy, len = Math.hypot(dx, dy) || 1;
        svg.appendChild(svgEl('line', {
          x1: gx + (dx / len) * 9, y1: gy + (dy / len) * 9, x2: rx - (dx / len) * 11, y2: ry - (dy / len) * 11,
          stroke: '#965C66', 'stroke-width': dd === 1024 ? 2.1 : 1.7, 'stroke-dasharray': '5 4', opacity: dd === 1024 ? 0.92 : 0.68, 'marker-end': 'url(#arr-3b)',
        }));
      }

      // 5. Data markers + leader lines FIFTH
      const all2D = [
        ...trackResults(768).filter(a => a.g || ['iHC', 'GC', 'GR', 'GR-RW'].includes(a.name)).map(a => ({ dd: 768, a })),
        ...trackResults(1024).filter(a => a.g || ['GR', 'GR-RW'].includes(a.name)).map(a => ({ dd: 1024, a })),
      ];
      const lbl2D = {
        '768/iHC': [-2, -12, 'start', 'iHC'],
        '768/G=2': [12, 6, 'start', 'd768 G=2'],
        '768/G=4': [-12, -8, 'end', 'G=4'],
        '768/G=8': [12, -10, 'start', 'G=8'],
        '768/G=16': [14, 18, 'start', 'G=16', 1],
        '768/GC': [-12, -10, 'end', 'G=C/r4'],
        '768/GR': [16, 4, 'start', 'd768 GR'],
        '768/GR-RW': [-13, -8, 'end', 'd768 GR-RW'],
        '1024/G=16': [-12, -6, 'end', 'd1024 G=16'],
        '1024/G=32': [-6, 28, 'middle', 'd1024 G=32', 1],
        '1024/GR': [-15, -12, 'end', 'd1024 GR'],
        '1024/GR-RW': [-14, -6, 'end', 'd1024 GR-RW'],
      };

      const labels3B = svgEl('g');
      all2D.forEach(({ dd, a }) => {
        const m = model(dd, a.name);
        const rx = 1 - m.s.read_corr, wy = a.name === 'GR' ? 0 : 1 - m.s.write_corr;
        const xx = xP(rx), yy = yP(wy);
        const col = a.name === 'iHC' ? '#7A8288' : a.name === 'GR' ? '#9078A8' : a.name === 'GR-RW' ? '#965C66' : (a.name === 'GC' || dd === 1024) ? '#5A7FAE' : '#CA6F6F';
        let mk;
        if (a.name === 'GC') mk = svgEl('rect', { x: xx - 4.5, y: yy - 4.5, width: 9, height: 9, rx: 2, fill: col, stroke: '#FFFFFF', 'stroke-width': 1.4, style: 'cursor:pointer' });
        else if (dd === 1024) mk = svgEl('path', { d: diamondPath(xx, yy, 6), fill: a.name === 'GR' ? '#FFFFFF' : col, stroke: col, 'stroke-width': 2.1, style: 'cursor:pointer' });
        else mk = svgEl('circle', { cx: xx, cy: yy, r: 4.8, fill: a.name === 'iHC' || a.name === 'GR' ? '#FFFFFF' : col, stroke: col, 'stroke-width': 2.1, style: 'cursor:pointer' });

        mk.addEventListener('mouseenter', ev => showTip(ev, `d${dd} · ${a.name === 'GC' ? 'MoRE G=C/r4' : a.name}`, tipForResult(dd, a)));
        mk.addEventListener('mousemove', moveTip);
        mk.addEventListener('mouseleave', hideTip);
        svg.appendChild(mk);

        const cfg = lbl2D[`${dd}/${a.name}`];
        if (cfg) {
          if (cfg[4]) {
            const tx = xx + cfg[0], ty = yy + cfg[1] + (cfg[1] < 0 ? 4 : -8);
            const lx2 = cfg[2] === 'end' ? tx + 3 : cfg[2] === 'start' ? tx - 3 : tx;
            svg.appendChild(svgEl('line', { x1: xx, y1: yy, x2: lx2, y2: ty, stroke: col, 'stroke-width': 0.85, opacity: 0.5 }));
          }
          const ly = yy + cfg[1];
          const haloCol = ly < yP(0.38) ? '#FBF2F3' : (cfg[3] === 'G=4') ? '#F0F4F8' : '#FFFFFF';
          labels3B.appendChild(svgHaloText({ x: xx + cfg[0], y: ly, 'text-anchor': cfg[2], fill: col, 'font-size': 9.8, 'font-weight': 700 }, cfg[3], haloCol, 3.4));
        }
      });

      // 6. Foreground callout cards & zone labels LAST (100% on top of all gridlines!)
      svg.appendChild(svgHaloText({ x: x0 + 8, y: y0 + 16, fill: '#965C66', 'font-size': 10, 'font-weight': 700 }, tr('写门高分化区 (1 − write_corr > 0.38)', 'High Write-Spread Region (1 − write_corr > 0.38)'), '#FBF2F3', 4));
      svg.appendChild(svgEl('rect', { x: xP(0.01), y: yP(0.355), width: 118, height: 30, rx: 5, fill: '#FFFFFF', stroke: '#CFDDF0', 'stroke-width': 0.9 }));
      svg.appendChild(svgEl('text', { x: xP(0.022), y: yP(0.330), fill: '#4A688A', 'font-size': 10, 'font-weight': 700 }, tr('读写对称带', 'Balanced Band')));
      svg.appendChild(svgEl('text', { x: xP(0.022), y: yP(0.298), fill: '#5A7FAE', 'font-size': 9.4 }, 'Read ≈ Write'));
      svg.appendChild(svgHaloText({ x: xP(0.29), y: y1 - 3, 'text-anchor': 'middle', fill: '#6E5887', 'font-size': 9.4, 'font-weight': 600 }, tr('标量写门 (Write = 0 · GR)', 'Scalar Write (Write = 0 · GR)'), '#FFFFFF', 3.6));
      svg.appendChild(labels3B);

      hostB.innerHTML = '';
      hostB.appendChild(svg);
    }
  }
  plotters.set('phase', drawPhase);

  // ==================== 9. Fig 4: d1024 Four-Cluster Breakdown (G=8, 16, 32, GR, GR-RW) ====================
  const CLUSTER_NAMES = {
    stem: ['理工 (STEM)', 'STEM'],
    knowledge: ['知识 (Knowledge)', 'Knowledge'],
    general: ['通用 (General)', 'General'],
    long: ['网页抽取 (SWDE)', 'Web Extraction (SWDE)'],
  };

  figures.clusters = s => {
    const lines = trackResults(1024).filter(a => a.g || ['GR', 'GR-RW'].includes(a.name));
    if (!lines.some(q => q.name === s.m)) s.m = 'G=16';
    const a = result(1024, s.m), ref = baseline(1024), w = s.weighted === 'yes';
    const labels = Object.keys(weights);
    const diff = (item, k) => (item.cl[k] - ref.cl[k]) * 100 * (w ? weights[k] : 1);
    const lim = w ? 0.45 : 3.6;

    const bars = labels.map(k => {
      const v = diff(a, k), pct = Math.min(50, (Math.abs(v) / lim) * 50);
      const col = v < 0 ? 'var(--rose)' : 'var(--blue)';
      return `<div class="mo-hrow diverge">
        <span class="mo-hlbl">${tr(...CLUSTER_NAMES[k])}</span>
        <span class="mo-htrack"><i style="background:${col};width:${pct.toFixed(1)}%;left:${(v < 0 ? 50 - pct : 50).toFixed(1)}%"></i></span>
        <span class="mo-hval" style="color:${col}">${signed(v, w ? 3 : 2)}</span>
      </div>`;
    }).join('');

    const allTbl = `<div class="mo-table-wrap"><table class="mo-tbl">
      <thead><tr><th>d1024</th>${labels.map(k => `<th>${tr(...CLUSTER_NAMES[k])}</th>`).join('')}<th>Δ CORE</th></tr></thead>
      <tbody>${lines.map(q => `<tr class="${q.name === s.m ? 'mo-row-main' : ''}">
        <th>${q.g ? 'MoRE ' + q.name : q.name}</th>
        ${labels.map(k => `<td class="mo-mono">${signed(diff(q, k), w ? 3 : 2)}</td>`).join('')}
        <td class="mo-mono"><b>${signed(cGain(1024, q), 3)}</b></td>
      </tr>`).join('')}</tbody>
    </table></div>`;

    return card(
      tr('图 4 · 下游四簇拆解', 'FIG. 4 · DOWNSTREAM TASK CLUSTERS'),
      'blue',
      tr('d1024 四大任务簇相对 iHC 的变化（G = 8, 16, 32 与 GR 对照）', 'd1024 Four-Cluster Gains vs. iHC (G = 8, 16, 32 & GR)'),
      tr('切换「各类原始分」与「按 CORE 权重计入总分」查看哪类能力真正贡献了总分增益', 'Toggle between raw cluster points and CORE-weighted contributions'),
      [select('m', lines.map(q => [q.name, q.g ? 'MoRE ' + q.name : q.name]), s.m, tr('对比模型', 'Model')),
       seg('weighted', [['no', tr('各类原始分 (pp)', 'Raw Points (pp)')], ['yes', tr('计入 CORE 权重', 'CORE Weighted')]], s.weighted, '', tr('口径', 'Mode'))].join(''),
      `<div class="mo-hlist">${bars}</div>
       <div class="mo-hrange"><span></span><div><span>−${lim}</span><span>0</span><span>+${lim}</span></div><span></span></div>
       <div class="mo-caption blue"><b>${a.g ? 'MoRE ' + a.name : a.name} · Δ CORE ${signed(cGain(1024, a), 3)}</b> · ${tr('四簇权重依次为 STEM 21.0% · 知识 42.6% · 通用 31.2% · 网页抽取 5.1%。', 'Cluster weights: STEM 21.0% · Knowledge 42.6% · General 31.2% · SWDE 5.1%.')}</div>
       ${drawer(tr('展开 d1024 五组模型四簇得分并排对照', 'Expand all d1024 models side by side'), allTbl)}`
    );
  };

  // ==================== 10. Fig 5: Attention Read vs MoE FFN Write Specialization ====================
  const SOURCE_NAMES = [
    ['六源均值', 'Six-source mean'], ['网页', 'Common Crawl'], ['维基', 'Wikipedia'],
    ['数学', 'FineMath'], ['科学文档', 'Science PDFs'], ['arXiv', 'arXiv'], ['代码', 'Stack Edu'],
  ];
  const abLabel = k => k === 'r16' ? 'G=16 · r=16' : k === 'r4' ? 'G=16 · r=4' : k === 'GC' ? 'G=C · r=4' : 'MoRE ' + k;

  figures.intervention = s => {
    const drop = s.type === 'drop';
    const vals = drop ? ablations[s.m].changes[s.source].slice(0, 4).map(v => v / 1e4) : model(768, s.m).D;
    const maxV = Math.max(...vals) * 1.08;
    const mkBar = (lbl, v, col, prec) => `<div class="mo-hrow">
      <span class="mo-hlbl">${lbl}</span>
      <span class="mo-htrack"><i style="width:${Math.min(100, (v / maxV) * 100).toFixed(1)}%;background:var(--${col})"></i></span>
      <span class="mo-hval">${fmt(v, prec)}</span>
    </div>`;

    const all14 = Object.entries(models)
      .filter(([k, m]) => m.D && k !== '1024/G=128')
      .map(([, m]) => `<tr><th>d${m.d} · ${abLabel(m.name)}</th>${m.D.map(v => `<td class="mo-mono">${fmt(v, 3)}</td>`).join('')}</tr>`).join('');

    const choices = Object.keys(ablations).map(k => [k, abLabel(k)]);
    return card(
      tr('图 5 · 子层功能分工', 'FIG. 5 · SUBLAYER SPECIALIZATION'),
      '',
      tr('Attention 偏分组读，MoE FFN 偏分组写（14/14 模型 · 36/36 组对照一致）', 'Attention Leans on Grouped Reads, MoE FFN on Grouped Writes (14/14 · 36/36)'),
      drop ? tr('冻结已训好模型权重，每次仅将该类子层对应一侧的分组修正置零（退回每流共享标量），测量验证集 ΔBPB = BPB_屏蔽后 − BPB_原模型', 'Freeze trained weights and zero out group corrections on one sublayer side at a time (reverting to per-stream scalar gates); bars show ΔBPB = BPB_masked − BPB_intact')
           : tr('不改动模型参数，按 Attention 与 MoE FFN 子层分别统计读写两侧的组间分化度（1 − 组间平均相关系数）', 'Without modifying weights, average 1 − pairwise group correlation separately across Attention and MoE FFN sublayers'),
      [seg('type', [['drop', tr('单侧屏蔽敏感度 ΔBPB', 'Masking Sensitivity ΔBPB')], ['D', tr('自然分化度 1−corr', 'Natural Spread 1−corr')]], s.type, '', tr('指标', 'View')),
       select('m', choices, s.m, 'd768'),
       drop ? select('source', SOURCE_NAMES.map((n, i) => [i, tr(...n)]), s.source, tr('验证域', 'Domain')) : ''].join(''),
      `<div class="mo-grid-2">
         <div class="mo-subpanel">
           <div class="mo-subhead"><h5>Attention</h5><small>${drop ? tr('读门屏蔽损失增幅显著更高', 'Read masking hurts far more') : tr('读门组间分化度显著更高', 'Higher group spread on Read')}</small></div>
           <div class="mo-hlist">${mkBar(tr('读门 Read', 'Read'), vals[0], 'rose', drop ? 4 : 3)}${mkBar(tr('写门 Write', 'Write'), vals[1], 'blue', drop ? 4 : 3)}</div>
         </div>
         <div class="mo-subpanel">
           <div class="mo-subhead"><h5>MoE FFN</h5><small>${drop ? tr('写门屏蔽损失增幅显著更高', 'Write masking hurts far more') : tr('写门组间分化度显著更高', 'Higher group spread on Write')}</small></div>
           <div class="mo-hlist">${mkBar(tr('读门 Read', 'Read'), vals[2], 'rose', drop ? 4 : 3)}${mkBar(tr('写门 Write', 'Write'), vals[3], 'blue', drop ? 4 : 3)}</div>
         </div>
       </div>
       <div class="mo-caption blue">${drop
         ? tr('<b>敏感度计算方式：</b>四条横条对应 4 次独立验证集前向评测——每次仅将一处（如“全部 Attention 读门”）的分组修正项 <code>b̃_{s,g} + α·z(x)ᵀṽ_{s,g}</code> 置零而保留共享标量 <code>m_s(x)</code> 与其余三处分组不变。<code>ΔBPB</code> 越大，说明模型越依赖该处的分组路由。',
              '<b>Sensitivity definition:</b> Each bar comes from an independent validation forward pass that zeroes out group-specific corrections <code>b̃_{s,g} + α·z(x)ᵀṽ_{s,g}</code> on that single sublayer-side while leaving shared scalar <code>m_s(x)</code> and the other three gate sides intact. Larger <code>ΔBPB</code> indicates stronger reliance.')
         : tr('<b>分化度计算方式：</b>对各子层去跨 token 均值后的动态门控 <code>H_dyn</code> 计算组间相关系数均值 <code>corr</code>，取 <code>1 − corr</code> 后分别在全部 Attention 子层与全部 MoE FFN 子层内取平均。',
              '<b>Spread definition:</b> Compute mean pairwise cross-token correlation <code>corr</code> on centered dynamic gates <code>H_dyn</code>, then average <code>1 − corr</code> separately over Attention and MoE FFN sublayers.')}</div>
       ${drawer(tr('展开全部 14 个 MoRE 模型的 Attention / FFN 读写分化度明细', 'Expand Attention / FFN Spread across All 14 MoRE Models'),
         `<div class="mo-table-wrap"><table class="mo-tbl">
           <thead><tr><th>${tr('模型', 'Model')}</th><th>Attn · Read</th><th>Attn · Write</th><th>FFN · Read</th><th>FFN · Write</th></tr></thead>
           <tbody>${all14}</tbody>
         </table></div>`)}`
    );
  };

  // ==================== 11. Throughput & Subtraction Ablations ====================
  figures.speed = () => {
    const lines = trackResults(1024)
      .filter(a => a.speed && ['Standard', 'GR', 'SimpleHC', 'iHC', 'GR-RW', 'G=8', 'G=16', 'G=32', 'mHC', 'Sinkhorn', 'MuonH'].includes(a.name))
      .sort((a, b) => b.speed - a.speed);
    const maxS = Math.max(...lines.map(a => a.speed)) * 1.05;
    const lblOf = n => n === 'Sinkhorn' ? 'G=16 + Sinkhorn mix' : n === 'MuonH' ? 'G=16 (MuonH gates)' : n.startsWith('G=') ? 'MoRE ' + n : n;

    return drawer(
      tr('展开查看 d1024 8×H200 实测吞吐与 G=16 组件消融对照', 'Expand d1024 8×H200 Throughput & G=16 Component Ablations'),
      `<div class="mo-hlist">${lines.map(a => {
        const col = a.name === 'G=16' ? 'var(--rose)' : a.g ? 'var(--blue)' : 'var(--gray-soft)';
        return `<div class="mo-hrow">
          <span class="mo-hlbl">${lblOf(a.name)}</span>
          <span class="mo-htrack"><i style="width:${(a.speed / maxS * 100).toFixed(1)}%;background:${col}"></i></span>
          <span class="mo-hval">${a.speed.toFixed(1)}k</span>
        </div>`;
      }).join('')}</div>
      <div class="mo-table-wrap" style="margin-top:14px"><table class="mo-tbl">
        <thead><tr><th>d1024 · G=16 ${tr('变体', 'Variant')}</th><th>BPB ↓</th><th>11t CORE ↑</th><th>${tr('8×H200 吞吐', '8×H200 tok/s')}</th></tr></thead>
        <tbody>${[['G=16', tr('默认（无 mix · Adam 门控）', 'Default (no mix · Adam gates)')], ['Sinkhorn', tr('+ mHC Sinkhorn 流间混合', '+ mHC Sinkhorn mix')], ['MuonH', tr('门控改用 MuonH 优化', 'MuonH for gates')]].map(([k, name]) => {
          const x = result(1024, k);
          return `<tr class="${k === 'G=16' ? 'mo-row-main' : ''}"><th>${name}</th><td class="mo-mono">${fmt(x.bpb, 6)}</td><td class="mo-mono">${fmt(x.core, 3)}</td><td class="mo-mono">${x.speed.toFixed(1)}k</td></tr>`;
        }).join('')}</tbody>
      </table></div>`,
      true
    );
  };

  // ==================== 12. Redesigned Acknowledgements & References ====================
  figures.credits = () => `
    <section class="mo-credits-card" id="${nowID('credits')}">
      <div class="mo-credits-head">
        <h2>${tr('致谢', 'Acknowledgements')}</h2>
        <span>Credits &amp; Contributors</span>
      </div>
      <div class="mo-credits-grid">
        <div class="mo-credit-item">
          <span class="mo-credit-role">Core Contribution</span>
          <div class="mo-credit-names">Yue Su, Guian Fang</div>
        </div>
        <div class="mo-credit-item blue">
          <span class="mo-credit-role">Collaboration</span>
          <div class="mo-credit-names">Haotian Zheng, Xinye Li, Kuan Zhang, Xiangnan Wu, Xuyuan Xiong, Yi Ge</div>
        </div>
        <div class="mo-credit-item lav">
          <span class="mo-credit-role">Suggestions &amp; Guidance</span>
          <div class="mo-credit-names">Xiangdong Zhang</div>
        </div>
        <div class="mo-credit-item">
          <span class="mo-credit-role">Advisor</span>
          <div class="mo-credit-names">Prof. Xihui Liu</div>
        </div>
      </div>

      <div class="mo-refs">
        <h3>${tr('参考文献与相关笔记', 'References & Related Notes')}</h3>
        <ol class="mo-ref-list">
          <li><span>Yue Su. <a href="https://selen-suyue.github.io/biosite/post/multi-stream-residuals-convolution-view/?lang=${lang}">Multi-Stream Residuals as Low-Cost Widened Residuals from a Convolution View</a> &amp; <a href="https://iclr-blogposts.github.io/2027/blog/residual-dimensionality-expressivity/">Residual Expressivity</a>.</span></li>
          <li><span>Hyper-Connections (<a href="https://arxiv.org/abs/2409.19606">arXiv:2409.19606</a>) · mHC (<a href="https://arxiv.org/abs/2512.24880">arXiv:2512.24880</a>) · mHC-lite (<a href="https://arxiv.org/abs/2601.05732">arXiv:2601.05732</a>).</span></li>
          <li><span>${tr('iHC 知乎原帖：《<a href="https://zhuanlan.zhihu.com/p/2010852389670908320">你的 DeepSeek mHC 可能不需要 “m”</a>》', 'iHC original post: <a href="https://zhuanlan.zhihu.com/p/2010852389670908320">“你的 DeepSeek mHC 可能不需要 ‘m’” (Zhihu)</a>')} · Hy4 (<a href="https://huggingface.co/tencent/Hy4">huggingface.co/tencent/Hy4</a>) · On the Design of Hyper-Connections / SimpleHC (<a href="https://arxiv.org/abs/2611.05984">arXiv:2611.05984</a>).</span></li>
          <li><span>Qwen3.8-Next Technical Report — §2.2 Gated Residual (<a href="https://arxiv.org/html/2608.30320#S2.SS2">arXiv:2608.30320</a>).</span></li>
          <li><span>Grouped HC (GHC): Expanding Residual Interfaces in Hyper-Connections (<a href="https://arxiv.org/abs/2611.31350">arXiv:2611.31350</a>).</span></li>
          <li><span>Experimental codebase &amp; protocol: <a href="https://github.com/Interactive-Active-AI/NextTransformer">NextTransformer</a> · <a href="https://github.com/marin-community/marin/blob/cd0e932c780e0171c5612658faa0f180a851569e/experiments/grug/moe/README.md">Marin MoE 240 TPP</a>.</span></li>
        </ol>
      </div>

      <div class="mo-footer">
        <span>On the Design of Enriching Residuals · MoRE</span>
        <span>${tr('中英双语交互版', 'Bilingual Interactive Edition')}</span>
      </div>
    </section>`;

  // ==================== Core Render / State / Language Wiring ====================
  function render(k) {
    const el = $(`[data-figure="${k}"]`, copy);
    if (!el || !figures[k]) return;
    const opened = $$('details', el).map(d => d.open);
    el.innerHTML = figures[k](state[k]);
    $$('details', el).forEach((d, i) => { if (i < opened.length) d.open = opened[i]; });
    if (plotters.has(k)) plotters.get(k)(el, state[k]);
  }

  function set(k, field, v) {
    const s = state[k];
    if (!s) return;
    if (field === 'width') {
      s.width = Number(v);
      if (k === 'probes') { s.m = 'G=16'; s.layer = 'avg'; }
    } else if (field === 'g') {
      s.g = Number(v); s.step = 0;
    } else if (field === 'step') {
      s.step = (s.step + Number(v) + 8) % 8; s.play = false;
    } else if (field === 'col') {
      s.step = Number(v); s.play = false;
    } else if (field === 'play' || field === 'showEndpoints') {
      s[field] = !s[field];
      if (field === 'play') s.until = 0;
    } else if (field === 'source') {
      s.source = Number(v);
    } else if (field === 'layer' && k === 'probes') {
      s.layer = v;
      drawProbeHeatmaps($('[data-figure="probes"]', copy), s);
      return;
    } else {
      s[field] = v;
    }
    render(k);
    if (k === 'kernels') syncTimer();
  }

  function setupScrollSpy() {
    if (spyObs) spyObs.disconnect();
    const links = $$('#mo-nav a');
    const sections = NAV_ITEMS.map(([id]) => document.getElementById(nowID(id))).filter(Boolean);
    if (!sections.length) return;
    const setActive = id => {
      links.forEach(a => a.classList.toggle('is-active', a.getAttribute('href') === '#' + id));
    };
    setActive(nowID('moc'));
    spyObs = new IntersectionObserver(entries => {
      const vis = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis.length) setActive(vis[0].target.id);
    }, { rootMargin: '-15% 0px -68% 0px', threshold: 0 });
    sections.forEach(sec => spyObs.observe(sec));
  }

  function setLanguage(value, push = false) {
    lang = value === 'en' ? 'en' : 'zh';
    copy = $(`.mo-copy[lang="${lang}"]`);
    $$('.mo-copy').forEach(e => { e.hidden = e !== copy; });
    $$('.mo-lang button').forEach(e => e.setAttribute('aria-pressed', e.dataset.lang === lang));

    const nav = $('#mo-nav');
    nav.innerHTML = NAV_ITEMS.map(([id, idx, zh, en]) =>
      `<a href="#${nowID(id)}"><span>${idx}</span>${tr(zh, en)}</a>`
    ).join('');
    nav.setAttribute('aria-label', tr('文章目录', 'Contents'));

    const repoBanner = $('#mo-repo-banner');
    if (repoBanner) {
      repoBanner.innerHTML = tr(
        '<span class="mo-repo-badge">Code Available</span><span>官方代码与评测记录已并入 NextTransformer 主仓库：<a href="https://github.com/Interactive-Active-AI/NextTransformer/tree/main/moe/methods/more" target="_blank" rel="noopener">github.com/Interactive-Active-AI/NextTransformer</a>（<a href="https://github.com/Interactive-Active-AI/NextTransformer/tree/main/moe/methods/more" target="_blank" rel="noopener"><code>moe/methods/more</code></a> · <a href="https://interactive-active-ai.github.io/NextTransformer/#leaderboard?track=d768-240tpp" target="_blank" rel="noopener">d768 榜单</a> · <a href="https://interactive-active-ai.github.io/NextTransformer/#leaderboard?track=d1024-240tpp" target="_blank" rel="noopener">d1024 榜单</a>）</span>',
        '<span class="mo-repo-badge">Code Available</span><span>Code and audited records are available in the official NextTransformer repository: <a href="https://github.com/Interactive-Active-AI/NextTransformer/tree/main/moe/methods/more" target="_blank" rel="noopener">github.com/Interactive-Active-AI/NextTransformer</a> (<a href="https://github.com/Interactive-Active-AI/NextTransformer/tree/main/moe/methods/more" target="_blank" rel="noopener"><code>moe/methods/more</code></a> · <a href="https://interactive-active-ai.github.io/NextTransformer/#leaderboard?track=d768-240tpp" target="_blank" rel="noopener">d768 Leaderboard</a> · <a href="https://interactive-active-ai.github.io/NextTransformer/#leaderboard?track=d1024-240tpp" target="_blank" rel="noopener">d1024 Leaderboard</a>)</span>'
      );
    }

    const rtEl = document.querySelector('.post-reading-time');
    if (rtEl) {
      const mZh = rtEl.dataset.rtZh || '13';
      const mEn = rtEl.dataset.rtEn || mZh;
      rtEl.textContent = tr(`约 ${mZh} 分钟`, `${mEn} min read`);
    }
    const home = document.querySelector('.post-back-link');
    if (home) home.textContent = tr('← 返回博客首页', '← Back to the blog');

    const u = new URL(location.href);
    const baseAnchor = u.hash.slice(1).replace(/-en$/, '');
    if (NAV_ITEMS.some(([id]) => id === baseAnchor)) u.hash = nowID(baseAnchor);
    if (push) {
      if (lang === 'en') u.searchParams.set('lang', 'en');
      else u.searchParams.delete('lang');
      try { history.replaceState(null, '', u); } catch {}
    }
    $$('[data-figure]', copy).forEach(el => render(el.dataset.figure));
    watchKernel();
    setupScrollSpy();
  }

  root.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.lang) { setLanguage(b.dataset.lang, true); return; }
    const p = b.closest('[data-figure]');
    if (p && b.dataset.set) set(p.dataset.figure, b.dataset.set, b.dataset.val);
  });
  root.addEventListener('change', e => {
    const t = e.target;
    if (t.matches('select[data-set]')) set(t.closest('[data-figure]').dataset.figure, t.dataset.set, t.value);
  });

  const qp = new URL(location.href);
  setLanguage(qp.searchParams.get('lang') === 'en' || (!qp.searchParams.has('lang') && location.hash.endsWith('-en')) ? 'en' : 'zh');
  if (location.hash) requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView());
})();
