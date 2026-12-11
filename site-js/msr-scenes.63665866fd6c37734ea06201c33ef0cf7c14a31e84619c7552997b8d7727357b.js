'use strict';

(() => {
  const CANCEL = Symbol('cancel');
  const NS = 'http://www.w3.org/2000/svg';
  const STREAM = ['#3B82F6', '#F59E0B', '#10B981', '#8B5CF6'];
  const C_READ = '#2563EB';
  const C_WRITE = '#EA580C';
  const C_MIX = '#7C3AED';
  const C_ROUTE = '#DB2777';
  const C_WIRE = '#94a3b8';

  let EN = true;
  const tr = (zh, en) => (EN ? en : zh);

  const sub = (a, b) => `${a}<sub>${b}</sub>`;
  const ss = (a, sp, sb) => `${a}<span class="ss"><sup>${sp}</sup><sub>${sb}</sub></span>`;

  function mixBar(w) {
    const s = w.reduce((a, b) => a + b, 0) || 1;
    return '<span class="mixbar">' +
      w.map((v, j) => `<i style="flex:${(v / s).toFixed(3)};background:${STREAM[j]}"></i>`).join('') +
      '</span>';
  }

  function kernHTML(vals, max, cls = '') {
    return `<div class="kern ${cls}">` + vals.map((v, i) =>
      `<span style="background:${STREAM[i]};opacity:${(0.12 + 0.88 * Math.min(1, v / max)).toFixed(3)}"></span>`
    ).join('') + '</div>';
  }

  function matHTML(M, cls = '') {
    let max = 0;
    M.forEach(r => r.forEach(v => { max = Math.max(max, v); }));
    let h = `<div class="mat ${cls}">`;
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        h += `<span style="background:${STREAM[j]};opacity:${(0.07 + 0.93 * M[i][j] / max).toFixed(3)}"></span>`;
      }
    }
    return h + '</div>';
  }

  // ------------------------------------------------------------------ engine
  class Scene {
    constructor(fig, cfg) {
      this.fig = fig;
      this.W = cfg.width;
      this.H = cfg.height;
      this.build = cfg.build;
      this.stages = cfg.stages;
      this.gap = cfg.gap ?? 650;
      this.wrap = fig.querySelector('.stage-wrap');
      this.stage = document.createElement('div');
      this.stage.className = 'stage';
      this.stage.style.width = this.W + 'px';
      this.stage.style.height = this.H + 'px';
      this.wrap.appendChild(this.stage);
      this.capStep = fig.querySelector('.cap-step');
      this.capText = fig.querySelector('.cap-text');
      this.terms = [...fig.querySelectorAll('[data-term]')];
      this.index = 0;
      this.completed = false;
      this.fresh = true;
      this.playing = false;
      this.runId = 0;
      this.instant = false;
      this.lastW = 0;
      this.makeControls();
      this.fit();
      new ResizeObserver(() => this.fit()).observe(this.wrap);
    }

    fit() {
      const w = this.wrap.clientWidth;
      if (!w || w === this.lastW) return;
      this.lastW = w;
      const s = Math.min(1, w / this.W);
      this.stage.style.transform = `scale(${s})`;
      this.wrap.style.height = Math.ceil(this.H * s) + 'px';
    }

    sleep(ms) {
      if (this.instant) return Promise.resolve();
      const id = this.runId;
      return new Promise((resolve, reject) => {
        setTimeout(() => (id === this.runId ? resolve() : reject(CANCEL)), ms);
      });
    }

    // ---- element helpers
    el(cls, html, x, y, style) {
      const d = document.createElement('div');
      d.className = cls;
      if (html != null) d.innerHTML = html;
      if (style) Object.assign(d.style, style);
      this.stage.appendChild(d);
      this.move(d, x, y);
      return d;
    }

    // like el(), but positioned by its right edge
    elR(cls, html, xRight, y, style) {
      const d = this.el(cls, html, 0, y, style);
      d.style.transition = 'none';
      this.move(d, xRight - d.offsetWidth, y);
      this.reflow(d);
      d.style.transition = '';
      return d;
    }

    move(d, x, y, s = 1) {
      d._x = x; d._y = y; d._s = s;
      d.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
      return d;
    }

    reflow(d) { void d.getBoundingClientRect(); }

    pop(d, s = 1) {
      if (this.instant) { d.style.opacity = ''; this.move(d, d._x, d._y, s); return d; }
      d.style.opacity = 0;
      this.move(d, d._x, d._y, 0.4);
      this.reflow(d);
      d.style.opacity = '';
      this.move(d, d._x, d._y, s);
      return d;
    }

    hide(d) { d.style.opacity = 0; return d; }

    fade(d, o) { d.style.opacity = o; return d; }

    // create an element at (x0, y0) and glide it to (x1, y1)
    fly(cls, html, x0, y0, x1, y1, opt = {}) {
      const d = this.el(cls, html, x0, y0, opt.style);
      if (opt.t) d.style.setProperty('--t', opt.t + 'ms');
      if (this.instant) { this.move(d, x1, y1, opt.s ?? 1); if (opt.out) d.style.opacity = 0; return d; }
      if (opt.fadeIn !== false) d.style.opacity = 0;
      this.reflow(d);
      d.style.opacity = opt.out ? 0 : '';
      this.move(d, x1, y1, opt.s ?? 1);
      return d;
    }

    glide(d, x, y, s = 1, t) {
      if (t) d.style.setProperty('--t', t + 'ms');
      return this.move(d, x, y, s);
    }

    // ---- svg helpers
    makeSvg() {
      const s = document.createElementNS(NS, 'svg');
      s.setAttribute('width', this.W);
      s.setAttribute('height', this.H);
      s.classList.add('wires');
      this.stage.prepend(s);
      this.svg = s;
    }

    path(d, color = C_WIRE, width = 2, opt = {}) {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      p.setAttribute('stroke', color);
      p.setAttribute('stroke-width', width);
      p.classList.add('wire');
      if (opt.dash) p.setAttribute('stroke-dasharray', opt.dash);
      if (opt.opacity != null) p.style.opacity = opt.opacity;
      this.svg.appendChild(p);
      if (!this.instant && !opt.dash && opt.draw !== false) {
        const len = p.getTotalLength();
        p.style.strokeDasharray = len;
        p.style.strokeDashoffset = len;
        this.reflow(p);
        p.style.strokeDashoffset = 0;
      }
      return p;
    }

    line(x1, y1, x2, y2, color, width, opt) {
      return this.path(`M${x1},${y1} L${x2},${y2}`, color, width, opt);
    }

    hcurve(x1, y1, x2, y2, color, width, opt) {
      const mx = (x1 + x2) / 2;
      return this.path(`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`, color, width, opt);
    }

    vcurve(x1, y1, x2, y2, color, width, opt) {
      const my = (y1 + y2) / 2;
      return this.path(`M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`, color, width, opt);
    }

    // straight line ending in an arrowhead at (x2, y2)
    arrow(x1, y1, x2, y2, color = C_WIRE, width = 2.5) {
      const a = Math.atan2(y2 - y1, x2 - x1);
      const L = 10, H = 5.5;
      const bx = x2 - L * Math.cos(a), by = y2 - L * Math.sin(a);
      const nx = -Math.sin(a) * H, ny = Math.cos(a) * H;
      this.line(x1, y1, bx, by, color, width);
      const head = document.createElementNS(NS, 'path');
      head.setAttribute('d', `M${x2},${y2} L${bx + nx},${by + ny} L${bx - nx},${by - ny} Z`);
      head.setAttribute('fill', color);
      head.classList.add('ahead');
      this.svg.appendChild(head);
      if (!this.instant) {
        head.style.opacity = 0;
        this.reflow(head);
        head.style.opacity = '';
      }
      return head;
    }

    // ---- control flow
    makeControls() {
      const bar = this.fig.querySelector('.controls');
      bar.innerHTML =
        `<button class="btn" data-a="replay" title="${tr('从头播放', 'Play from the start')}">⟲ ${tr('重播', 'Replay')}</button>` +
        `<button class="btn" data-a="prev" title="${tr('上一步', 'Previous step')}">◀ ${tr('上一步', 'Prev')}</button>` +
        `<button class="btn primary" data-a="play" title="${tr('播放 / 暂停', 'Play / pause')}">▶ ${tr('播放', 'Play')}</button>` +
        `<button class="btn" data-a="next" title="${tr('下一步', 'Next step')}">${tr('下一步', 'Next')} ▶</button>` +
        '<div class="dots">' + this.stages.map((s, i) =>
          `<button class="dot" data-i="${i}" title="${s.title}"></button>`).join('') + '</div>';
      bar.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        this.autoPaused = false;
        this.autoStarted = true;
        if (b.dataset.i != null) { this.runFrom(+b.dataset.i, false); return; }
        const a = b.dataset.a;
        if (a === 'replay') this.runFrom(0, true);
        else if (a === 'prev') this.runFrom(Math.max(0, this.index - 1), false);
        else if (a === 'next') this.next();
        else if (a === 'play') { if (this.playing) this.pause(); else this.play(); }
      });
      this.btnPlay = bar.querySelector('[data-a=play]');
      this.dots = [...bar.querySelectorAll('.dot')];
    }

    async rebuild(k) {
      this.stage.classList.add('instant');
      this.instant = true;
      this.stage.innerHTML = '';
      this.makeSvg();
      this.ctx = this.build(this) || {};
      for (let i = 0; i <= k; i++) await this.stages[i].run(this, this.ctx);
      this.reflow(this.stage);
      this.stage.classList.remove('instant');
      this.instant = false;
    }

    setIndex(i) {
      this.index = i;
      this.completed = false;
      const st = this.stages[i];
      this.capStep.textContent = tr(`第 ${i + 1} / ${this.stages.length} 步 · ${st.title}`, `Step ${i + 1} / ${this.stages.length} · ${st.title}`);
      this.capText.innerHTML = st.text;
      this.dots.forEach((d, j) => {
        d.classList.toggle('on', j === i);
        d.classList.toggle('past', j < i);
      });
      const on = new Set(st.terms || []);
      this.terms.forEach(t => t.classList.toggle('on', t.dataset.term.split(' ').some(x => on.has(x))));
    }

    updatePlay() { this.btnPlay.textContent = this.playing ? `❚❚ ${tr('暂停', 'Pause')}` : `▶ ${tr('播放', 'Play')}`; }

    async show(k) {
      ++this.runId;
      this.playing = false;
      this.updatePlay();
      await this.rebuild(k);
      this.setIndex(Math.max(0, k));
      if (k < 0) this.terms.forEach(t => t.classList.remove('on'));
      this.completed = k >= 0;
      this.fresh = k < 0;
    }

    async runFrom(k, play) {
      const id = ++this.runId;
      this.playing = play;
      this.fresh = false;
      this.updatePlay();
      await this.rebuild(k - 1);
      try {
        for (let i = k; i < this.stages.length; i++) {
          this.setIndex(i);
          await this.stages[i].run(this, this.ctx);
          if (id !== this.runId) return;
          this.completed = true;
          if (!this.playing) return;
          if (i + 1 < this.stages.length) await this.sleep(this.gap);
          if (id !== this.runId) return;
        }
        this.playing = false;
        this.updatePlay();
      } catch (e) {
        if (e !== CANCEL) throw e;
      }
    }

    play() {
      let k = this.fresh ? 0 : (this.completed ? this.index + 1 : this.index);
      if (k >= this.stages.length) k = 0;
      this.runFrom(k, true);
    }

    pause() { this.show(this.index); }

    next() {
      const k = this.fresh ? 0 : this.index + 1;
      if (k < this.stages.length) this.runFrom(k, false);
    }

    observe() {
      const io = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (e.intersectionRatio >= 0.35) {
            if (!this.autoStarted) { this.autoStarted = true; this.play(); }
            else if (this.autoPaused) { this.autoPaused = false; this.play(); }
          } else if (e.intersectionRatio < 0.12 && this.playing) {
            this.autoPaused = true;
            this.pause();
          }
        }
      }, { threshold: [0, 0.12, 0.35, 0.6] });
      io.observe(this.wrap);
    }
  }

  // ------------------------------------------------------------------ shared example values
  const HPRE = [0.85, 0.35, 0.55, 0.25];
  const HPOST = [1.6, 0.6, 1.1, 0.8];
  const HRES = [[0.7, 0.1, 0.1, 0.1], [0.1, 0.6, 0.2, 0.1], [0.1, 0.2, 0.6, 0.1], [0.1, 0.1, 0.1, 0.7]];

  // ------------------------------------------------------------------ figure 1: one mHC step, stream view
  function sceneStreams(fig) {
    const C = 40, G = 6, RW = 4 * C + 3 * G;
    const XL = 160, XN = 702, TOP = 40;
    const RY = (i) => 172 + i * 58;
    const cx = (x0, ch) => x0 + ch * (C + G);
    const FB = { x: 465, y: TOP - 8, w: 110, h: 56 };
    const MB = { x: 483, y: 242 };
    const AX = (x0) => x0 + RW / 2;
    const A_TOP = TOP + C + 8, A_BOT = RY(0) - 8;
    const TAG_Y = (A_TOP + A_BOT) / 2 - 14;
    const BOT = RY(3) + C + 12;
    const tagHTML = (h, vals, max) => `<span>${h}</span>` + kernHTML(vals, max, 'xs');

    return new Scene(fig, {
      width: 980,
      height: 440,
      build(S) {
        const c = { d: [], m: [], xl: [], xn: [] };
        S.el('hdr', sub('<i>X</i>', '<i>l</i>') + `<span class="hdr cn">　${tr('当前状态：4 条流', 'current state: 4 streams')}</span>`, XL, BOT);
        S.el('hdr', sub('<i>X</i>', '<i>l</i>+1'), XN, BOT);
        for (let i = 0; i < 4; i++) {
          S.el('lbl rt', tr(`流 ${i + 1}`, `stream ${i + 1}`), XL - 92, RY(i) + 8);
          c.xl[i] = []; c.xn[i] = [];
          for (let ch = 0; ch < 4; ch++) {
            c.xl[i][ch] = S.el('cell', '', cx(XL, ch), RY(i), { background: STREAM[i], zIndex: 2 });
            c.xn[i][ch] = S.el('cell ghost', '', cx(XN, ch), RY(i), { borderColor: STREAM[i] });
          }
        }
        c.fbox = S.fade(S.el('fbox', '<i>F</i>', FB.x, FB.y, { width: FB.w + 'px', height: FB.h + 'px', zIndex: 3 }), 0.25);
        c.mat = S.fade(S.el('icon', matHTML(HRES, 'lg'), MB.x, MB.y, { zIndex: 3 }), 0.25);
        return c;
      },
      stages: [
        {
          title: tr('读', 'Read'),
          terms: ['read'],
          text: tr(
            '<b>读：</b><span class="m">H<sub class="up">pre</sub></span> 有 N 个权重。它把 4 条流逐个维度加权求和，合成一个 C 维的层输入 <span class="m">u</span>。',
            '<b>Read:</b> <span class="m">H<sub class="up">pre</sub></span> has N weights. It takes a weighted sum of the 4 streams, dimension by dimension, giving a C-dim layer input <span class="m">u</span>.'),
          async run(S, c) {
            S.arrow(AX(XL), A_BOT, AX(XL), A_TOP, C_READ);
            S.pop(S.el('tag read kt', tagHTML(sub('H', 'pre'), HPRE, 1), XL + RW + 14, TAG_Y));
            await S.sleep(650);
            const cl = [];
            for (let i = 0; i < 4; i++) {
              for (let ch = 0; ch < 4; ch++) {
                cl.push(S.fly('cell', '', cx(XL, ch), RY(i), cx(XL, ch), TOP, { style: { background: STREAM[i], zIndex: 1 }, fadeIn: false, s: 0.7 }));
              }
              await S.sleep(110);
            }
            await S.sleep(700);
            cl.forEach(d => S.hide(d));
            c.u = [0, 1, 2, 3].map(ch => S.pop(S.el('cell ucell', mixBar(HPRE), cx(XL, ch), TOP, { zIndex: 2 })));
            S.pop(S.el('hdr cn', tr('层输入 u', 'layer input u'), XL, TOP - 28));
            await S.sleep(500);
          },
        },
        {
          title: tr('经过层 F', 'Through layer F'),
          terms: ['f'],
          text: tr(
            '层输入 <span class="m">u</span> 送进 Attention 或 MLP，得到层输出 <span class="m">o</span>。',
            'The layer input <span class="m">u</span> goes through Attention or the MLP, giving the layer output <span class="m">o</span>.'),
          async run(S, c) {
            S.fade(c.fbox, 1);
            S.line(XL + RW + 4, TOP + 20, FB.x - 4, TOP + 20, C_WIRE, 2);
            await S.sleep(350);
            const cl = c.u.map((u, ch) => S.fly('cell ucell', u.innerHTML, cx(XL, ch), TOP, FB.x + 35, TOP, { style: { zIndex: 1 }, fadeIn: false, s: 0.5 }));
            await S.sleep(650);
            cl.forEach(d => S.hide(d));
            c.fbox.classList.add('lit');
            S.line(FB.x + FB.w + 4, TOP + 20, XN - 4, TOP + 20, C_WIRE, 2);
            c.o = [0, 1, 2, 3].map(ch => S.fly('cell ocell', '', FB.x + 35, TOP, cx(XN, ch), TOP, { style: { zIndex: 1 } }));
            S.pop(S.el('hdr cn', tr('层输出 o', 'layer output o'), XN, TOP - 28));
            await S.sleep(800);
            c.fbox.classList.remove('lit');
          },
        },
        {
          title: tr('写', 'Write'),
          terms: ['write'],
          text: tr(
            '<b>写：</b><span class="m">H<sub class="up">post</sub></span> 也有 N 个权重。层输出 <span class="m">o</span> 按这些权重加到每一条流上。',
            '<b>Write:</b> <span class="m">H<sub class="up">post</sub></span> also has N weights. The layer output <span class="m">o</span> is added to every stream with these weights.'),
          async run(S, c) {
            S.arrow(AX(XN), A_TOP, AX(XN), A_BOT, C_WRITE);
            S.pop(S.elR('tag write kt', tagHTML(sub('H', 'post'), HPOST, 2), XN - 14, TAG_Y));
            await S.sleep(650);
            for (let i = 3; i >= 0; i--) {
              c.d[i] = [];
              for (let ch = 0; ch < 4; ch++) {
                c.d[i][ch] = S.fly('cell dcell', '', cx(XN, ch), TOP, cx(XN, ch), RY(i), { style: { boxShadow: `inset 0 0 0 3px ${STREAM[i]}` }, fadeIn: false });
              }
              await S.sleep(160);
            }
            await S.sleep(800);
          },
        },
        {
          title: tr('混合并相加', 'Mix and add'),
          terms: ['mix', 'all'],
          text: tr(
            '<b>混：</b><span class="m">H<sub class="up">res</sub></span> 是 N×N 矩阵，让 4 条流互相混合。混合结果与写回的部分相加，得到下一层的状态 <span class="m">X<sub>l+1</sub></span>。',
            '<b>Mix:</b> <span class="m">H<sub class="up">res</sub></span> is an N×N matrix that mixes the 4 streams with each other. The mixed result plus the written-back part gives the next layer’s state <span class="m">X<sub>l+1</sub></span>.'),
          async run(S, c) {
            S.fade(c.mat, 1);
            c.mat.classList.add('lit');
            for (let i = 0; i < 4; i++) {
              S.hcurve(XL + RW + 4, RY(i) + 20, MB.x - 4, MB.y + 37, STREAM[i], 2);
              S.hcurve(MB.x + 78, MB.y + 37, XN - 6, RY(i) + 20, STREAM[i], 2);
            }
            S.pop(S.el('tag mix', sub('H', 'res') + tr('：N×N', ': N×N'), MB.x - 8, MB.y + 88));
            await S.sleep(650);
            const cl = [];
            for (let i = 0; i < 4; i++) {
              for (let ch = 0; ch < 4; ch++) {
                cl.push(S.fly('cell', '', cx(XL, ch), RY(i), MB.x + 18, MB.y + 18, { style: { background: STREAM[i], zIndex: 1 }, fadeIn: false, s: 0.45 }));
              }
            }
            await S.sleep(750);
            cl.forEach(d => S.hide(d));
            for (let i = 0; i < 4; i++) {
              c.m[i] = [];
              for (let ch = 0; ch < 4; ch++) {
                c.m[i][ch] = S.fly('cell mcell', mixBar(HRES[i]), MB.x + 18, MB.y + 18, cx(XN, ch), RY(i), { style: { background: STREAM[i], zIndex: 2 } });
              }
              await S.sleep(120);
            }
            await S.sleep(850);
            for (let i = 0; i < 4; i++) {
              for (let ch = 0; ch < 4; ch++) {
                S.hide(c.m[i][ch]);
                S.hide(c.d[i][ch]);
                S.hide(c.xn[i][ch]);
                S.pop(S.el('cell scell', '', cx(XN, ch), RY(i), { background: STREAM[i] }));
              }
            }
            S.pop(S.el('tag', tr('= 混合 + 写回', '= mix + write-back'), XN + 52, BOT - 3));
            c.mat.classList.remove('lit');
            await S.sleep(600);
          },
        },
      ],
    });
  }

  // ------------------------------------------------------------------ figure 2: the equivalence
  function sceneEquiv(fig) {
    const C = 40, G = 6, GG = 22, X0 = 150, GW = 4 * C + 3 * G;
    const px = (p) => X0 + p * (C + G) + Math.floor(p / 4) * GG;
    const gx = (g) => px(4 * g) + (GW - C) / 2;
    const Y = { v: 92, m: 186, u: 290, f: 354, o: 432, d: 526, s: 640 };
    const GX = 410, GY = 236;
    const BR_Y = Y.v + C + 14;
    const winStyle = (h = C + 14) => ({ width: GW + 14 + 'px', height: h + 'px' });

    return new Scene(fig, {
      width: 980,
      height: 700,
      build(S) {
        const c = { x: [], u: [], o: [], d: [], m: [], wires: [], rl: {} };
        c.gridHdr = S.el('hdr cn', tr('4 条流，每条 4 维（格子里的数字是维度编号）', '4 streams × 4 dims (the number in each cell is its dimension)'), GX - 70, GY - 46);
        c.streamLbl = [];
        for (let i = 0; i < 4; i++) {
          c.streamLbl[i] = S.el('lbl rt', tr(`流 ${i + 1}`, `stream ${i + 1}`), GX - 92, GY + i * 52 + 8);
          c.x[i] = [];
          for (let ch = 0; ch < 4; ch++) {
            c.x[i][ch] = S.el('cell', String(ch + 1), GX + ch * 46, GY + i * 52, { background: STREAM[i] });
          }
        }
        const rows = {
          v: tr('v（交错后）', 'v (interleaved)'),
          m: tr('混合结果 m', 'mixed m'),
          u: tr('层输入 u', 'layer input u'),
          o: tr('层输出 o', 'layer output o'),
          d: tr('写回 Δv', 'write-back Δv'),
          s: sub('v', 'l+1') + ' = m + Δv',
        };
        for (const k in rows) c.rl[k] = S.hide(S.el('rowlbl', rows[k], 6, Y[k] + 10));
        return c;
      },
      stages: [
        {
          title: tr('交错排布', 'Interleave'),
          terms: ['layout'],
          text: tr(
            '把 4 条流交错排成一个 16 维向量 <span class="m">v</span>：位置 <span class="m">c·N + i</span> 放第 <span class="m">i</span> 条流的第 <span class="m">c</span> 维。于是<b style="color:var(--s1)">流 1 落在位置 1、5、9、13</b>，流 2 落在 2、6、10、14……每 4 个相邻位置，正好是同一维度在 4 条流上的值。',
            'Interleave the 4 streams into a 16-dim vector <span class="m">v</span>: position <span class="m">c·N + i</span> holds dimension <span class="m">c</span> of stream <span class="m">i</span>. So <b style="color:var(--s1)">stream 1 lands at positions 1, 5, 9, 13</b>, stream 2 at 2, 6, 10, 14, and so on. Every 4 adjacent positions hold the same dimension across the 4 streams.'),
          async run(S, c) {
            S.hide(c.gridHdr);
            c.streamLbl.forEach(l => S.hide(l));
            for (let ch = 0; ch < 4; ch++) {
              for (let i = 0; i < 4; i++) {
                S.glide(c.x[i][ch], px(ch * 4 + i), Y.v);
                await S.sleep(90);
              }
            }
            await S.sleep(700);
            S.pop(c.rl.v);
            c.pos = [];
            for (let p = 0; p < 16; p++) c.pos[p] = S.pop(S.el('pos', String(p + 1), px(p), Y.v - 31));
            c.br = [];
            for (let g = 0; g < 4; g++) c.br[g] = S.pop(S.el('bracket', tr(`维度 ${g + 1}`, `dim ${g + 1}`), px(4 * g), BR_Y, { width: GW + 'px' }));
            await S.sleep(600);
            for (let ch = 0; ch < 4; ch++) {
              c.x[0][ch].classList.add('glow');
              c.pos[ch * 4].classList.add('hot');
            }
            await S.sleep(1500);
          },
        },
        {
          title: tr('读 = 卷积', 'Read = convolution'),
          terms: ['read'],
          text: tr(
            '<b>读就是一个卷积：</b>卷积核是 <span class="m">h<sub class="up">pre</sub></span> 的 4 个权重，kernel = stride = 4。窗口每次正好盖住同一维度的 4 条流，输出 <span class="m">u<sub>c</sub> = Σ<sub>i</sub> h<sub><span class="up">pre</span>,i</sub> · x<sub>i,c</sub></span>；滑动 4 次，得到 4 维的层输入。',
            '<b>Read is a convolution:</b> the kernel is the 4 weights of <span class="m">h<sub class="up">pre</sub></span>, with kernel = stride = 4. Each window covers exactly the 4 streams of one dimension and outputs <span class="m">u<sub>c</sub> = Σ<sub>i</sub> h<sub><span class="up">pre</span>,i</sub> · x<sub>i,c</sub></span>; sliding 4 times gives the 4-dim layer input.'),
          async run(S, c) {
            c.x[0].forEach(d => d.classList.remove('glow'));
            c.pos.forEach(p => S.hide(p));
            const kx = (g) => px(4 * g) + GW / 2 - 78;
            const win = S.pop(S.el('window', '', px(0) - 7, Y.v - 7, winStyle()));
            const ker = S.pop(S.el('kernel', `<b>${sub('h', 'pre')}</b>` + kernHTML(HPRE, 1), kx(0), Y.v - 66));
            S.pop(c.rl.u);
            await S.sleep(750);
            for (let g = 0; g < 4; g++) {
              if (g) {
                S.glide(win, px(4 * g) - 7, Y.v - 7);
                S.glide(ker, kx(g), Y.v - 66);
                await S.sleep(750);
              }
              for (let i = 0; i < 4; i++) c.x[i][g].classList.add('flash');
              const ws = [0, 1, 2, 3].map(k => S.line(px(4 * g + k) + 20, BR_Y + 24, gx(g) + 20, Y.u - 2, STREAM[k], 2));
              c.wires.push(...ws);
              await S.sleep(480);
              c.u[g] = S.pop(S.el('cell ucell', sub('u', g + 1) + mixBar(HPRE), gx(g), Y.u));
              await S.sleep(480);
              ws.forEach(w => S.fade(w, 0.16));
              for (let i = 0; i < 4; i++) c.x[i][g].classList.remove('flash');
            }
            S.hide(win);
            S.hide(ker);
            await S.sleep(300);
          },
        },
        {
          title: tr('经过层 F', 'Through layer F'),
          terms: ['f'],
          text: tr(
            '4 维的层输入 <span class="m">u</span> 送进 Attention 或 MLP，得到 4 维的层输出 <span class="m">o</span>。这一步与 mHC 完全相同。',
            'The 4-dim layer input <span class="m">u</span> goes through Attention or the MLP, giving the 4-dim layer output <span class="m">o</span>. This step is exactly the same as in mHC.'),
          async run(S, c) {
            c.fbox = S.pop(S.el('fbox', tr('<i>F</i>（Attention / MLP）', '<i>F</i> (Attention / MLP)'), X0, Y.f, { width: px(15) + C - X0 + 'px', height: '50px', zIndex: 3 }));
            await S.sleep(500);
            const cl = c.u.map((u, g) => S.fly('cell ucell', u.innerHTML, gx(g), Y.u, gx(g), Y.f + 5, { style: { zIndex: 1 }, fadeIn: false, s: 0.7 }));
            await S.sleep(650);
            cl.forEach(d => S.hide(d));
            c.fbox.classList.add('lit');
            await S.sleep(250);
            for (let g = 0; g < 4; g++) c.o[g] = S.fly('cell ocell', sub('o', g + 1), gx(g), Y.f + 5, gx(g), Y.o, { style: { zIndex: 1 } });
            S.pop(c.rl.o);
            await S.sleep(850);
            c.fbox.classList.remove('lit');
          },
        },
        {
          title: tr('写 = 反卷积', 'Write = deconvolution'),
          terms: ['write'],
          text: tr(
            '<b>写就是一个反卷积：</b>反卷积核是 <span class="m">h<sub class="up">post</sub></span> 的 4 个权重，kernel = stride = 4。每个输出 <span class="m">o<sub>c</sub></span> 被展开到第 <span class="m">c</span> 个窗口的 4 个位置：<span class="m">Δv = h<sub><span class="up">post</span>,i</sub> · o<sub>c</sub></span>，也就是写回到 4 条流的第 <span class="m">c</span> 维。',
            '<b>Write is a deconvolution:</b> the kernel is the 4 weights of <span class="m">h<sub class="up">post</sub></span>, with kernel = stride = 4. Each output <span class="m">o<sub>c</sub></span> is expanded into the 4 positions of window <span class="m">c</span>: <span class="m">Δv = h<sub><span class="up">post</span>,i</sub> · o<sub>c</sub></span>, i.e. written back to dimension <span class="m">c</span> of the 4 streams.'),
          async run(S, c) {
            const kx = (g) => px(4 * g) + GW / 2 - 80;
            const win = S.pop(S.el('window write', '', px(0) - 7, Y.d - 7, winStyle()));
            const ker = S.pop(S.el('kernel write', `<b>${sub('h', 'post')}</b>` + kernHTML(HPOST, 2), kx(0), Y.d + 54));
            S.pop(c.rl.d);
            await S.sleep(750);
            for (let g = 0; g < 4; g++) {
              if (g) {
                S.glide(win, px(4 * g) - 7, Y.d - 7);
                S.glide(ker, kx(g), Y.d + 54);
                await S.sleep(700);
              }
              c.o[g].classList.add('flash-w');
              const ws = [0, 1, 2, 3].map(k => S.line(gx(g) + 20, Y.o + 42, px(4 * g + k) + 20, Y.d - 2, STREAM[k], 2));
              await S.sleep(380);
              for (let k = 0; k < 4; k++) {
                c.d[4 * g + k] = S.fly('cell dcell', sub('o', g + 1), gx(g), Y.o, px(4 * g + k), Y.d, { style: { boxShadow: `inset 0 0 0 3px ${STREAM[k]}` }, fadeIn: false });
              }
              await S.sleep(780);
              ws.forEach(w => S.fade(w, 0.14));
              c.wires.push(...ws);
              c.o[g].classList.remove('flash-w');
            }
            S.hide(win);
            S.hide(ker);
            await S.sleep(300);
          },
        },
        {
          title: tr('混合 = 滑动的 4×4', 'Mix = sliding 4×4'),
          terms: ['mix'],
          text: tr(
            '<b>混合是一个滑动的 4×4 映射：</b>同一个 <span class="m">H<sub class="up">res</sub></span> 依次作用在每个窗口上，移动 4 次。每个窗口输入同一维度的 4 条流，输出混合后的 4 条流。它等价于一个输出 4 通道、kernel = stride = 4 的卷积。',
            '<b>Mixing is a sliding 4×4 map:</b> the same <span class="m">H<sub class="up">res</sub></span> is applied to each window in turn, moving 4 times. Each window takes the 4 streams of one dimension and outputs the 4 mixed streams. It is equivalent to a convolution with 4 output channels and kernel = stride = 4.'),
          async run(S, c) {
            c.wires.forEach(w => S.fade(w, 0));
            c.br.forEach(b => S.hide(b));
            const kx = (g) => px(4 * g) + GW / 2 - 52;
            const win = S.pop(S.el('window mix', '', px(0) - 7, Y.v - 7, winStyle()));
            const mat = S.pop(S.el('kernel mix', `<b>${sub('H', 'res')}</b>` + matHTML(HRES), kx(0), Y.v - 82));
            S.pop(c.rl.m);
            await S.sleep(750);
            for (let g = 0; g < 4; g++) {
              if (g) {
                S.glide(win, px(4 * g) - 7, Y.v - 7);
                S.glide(mat, kx(g), Y.v - 82);
                await S.sleep(700);
              }
              for (let i = 0; i < 4; i++) c.x[i][g].classList.add('flash-m');
              await S.sleep(320);
              for (let i = 0; i < 4; i++) {
                c.m[4 * g + i] = S.fly('cell mcell', mixBar(HRES[i]), px(4 * g + i), Y.v, px(4 * g + i), Y.m, { style: { background: STREAM[i] } });
              }
              await S.sleep(780);
              for (let i = 0; i < 4; i++) c.x[i][g].classList.remove('flash-m');
            }
            S.hide(win);
            S.hide(mat);
            await S.sleep(300);
          },
        },
        {
          title: tr('相加', 'Add'),
          terms: ['all'],
          text: tr(
            '两条支路相加，得到 <span class="m">v<sub>l+1</sub></span>。它的排布和 <span class="m">v</span> 一样，按同样的交错规则拆回 4 条流，就是 <span class="m">X<sub>l+1</sub></span>。整个过程与 mHC 的一步逐项相同。',
            'Adding the two branches gives <span class="m">v<sub>l+1</sub></span>. It has the same layout as <span class="m">v</span>; splitting it back into 4 streams with the same interleaving rule gives <span class="m">X<sub>l+1</sub></span>. The whole process matches one mHC step term by term.'),
          async run(S, c) {
            // Clear the entire travel lane before the summands move through it.
            [...c.u, ...c.o, c.fbox, c.rl.u, c.rl.o].forEach(e => S.hide(e));
            await S.sleep(500);
            S.pop(c.rl.s);
            const moving = [];
            for (let p = 0; p < 16; p++) {
              moving.push(S.fly(c.m[p].className, c.m[p].innerHTML, px(p), Y.m, px(p), Y.s, { style: { background: STREAM[p % 4] }, fadeIn: false, t: 900 }));
              moving.push(S.fly(c.d[p].className, c.d[p].innerHTML, px(p), Y.d, px(p), Y.s, { style: { boxShadow: c.d[p].style.boxShadow }, fadeIn: false, t: 600 }));
              S.fade(c.m[p], 0.3);
              S.fade(c.d[p], 0.3);
              await S.sleep(40);
            }
            await S.sleep(950);
            moving.forEach(d => S.hide(d));
            for (let p = 0; p < 16; p++) {
              S.pop(S.el('cell scell', String(Math.floor(p / 4) + 1), px(p), Y.s, { background: STREAM[p % 4] }));
            }
            await S.sleep(700);
          },
        },
      ],
    });
  }

  // ------------------------------------------------------------------ figure 4: routed kernel experts
  function sceneExperts(fig) {
    const TOK = tr(['残差流', '的', '连接', '是', '模块'], ['streams', 'are', 'linked', 'by', 'modules']);
    const P = (perm, a = 0.85) => perm.map(j => [0, 1, 2, 3].map(k => (k === j ? a : (1 - a) / 3)));
    const BANKS = [
      {
        key: 'read', name: tr('读卷积专家', 'Read conv experts'), sym: sub('K', 'pre'), head: ss('<i>K</i>', '(<i>e</i>)', 'pre'), max: 1,
        experts: [[0.9, 0.2, 0.2, 0.2], [0.2, 0.9, 0.2, 0.2], [0.2, 0.2, 0.9, 0.3], [0.25, 0.25, 0.25, 0.9], [0.6, 0.6, 0.6, 0.6], [0.9, 0.9, 0.15, 0.15]],
      },
      {
        key: 'write', name: tr('写反卷积专家', 'Write deconv experts'), sym: sub('K', 'post'), head: ss('<i>K</i>', '(<i>e</i>)', 'post'), max: 2,
        experts: [[1.8, 0.4, 0.4, 0.4], [1, 1, 1, 1], [0.3, 1.6, 0.3, 1.6], [0.4, 0.4, 1.8, 0.4], [1.6, 1.6, 0.3, 0.3], [0.3, 0.3, 0.3, 1.8]],
      },
      {
        key: 'mix', name: tr('4×4 混合专家', '4×4 mix experts'), sym: 'M', head: '<i>M</i><sup>(<i>e</i>)</sup>', max: 1,
        experts: [P([0, 1, 2, 3]), P([1, 2, 3, 0]), P([1, 0, 3, 2]), P([3, 2, 1, 0]), P([0, 1, 2, 3], 0.25), P([0, 1, 2, 3], 0.55)],
      },
    ];
    const SCORES = [
      [[0.82, 0.15, 0.30, 0.10, 0.55, 0.20], [0.20, 0.75, 0.10, 0.35, 0.60, 0.15], [0.90, 0.20, 0.45, 0.10, 0.30, 0.25]],
      [[0.10, 0.70, 0.20, 0.65, 0.30, 0.15], [0.65, 0.10, 0.30, 0.20, 0.15, 0.70], [0.20, 0.15, 0.80, 0.25, 0.10, 0.60]],
      [[0.20, 0.15, 0.25, 0.30, 0.85, 0.70], [0.15, 0.30, 0.80, 0.75, 0.20, 0.10], [0.15, 0.70, 0.20, 0.65, 0.30, 0.10]],
    ];
    const TOPK = 2;
    const BX = [24, 352, 680];
    const BW = 280;
    const BANK_Y = 164;
    const ER = (e) => BANK_Y + 48 + e * 44;
    const SLOT_Y = BANK_Y + 334;
    const TX = (k) => 262 + k * 96;
    const R = { x: 380, y: 74, w: 220, h: 44 };
    const PY = 640;
    const PB = {
      read: { x: 296, y: PY - 26, w: 124, h: 64 },
      f: { x: 450, y: PY - 14, w: 60, h: 40 },
      write: { x: 540, y: PY - 26, w: 124, h: 64 },
      mix: { x: 418, y: PY + 70, w: 146, h: 64 },
    };
    const PLUS = { x: 694, y: PY - 11 };

    const topk = (s) => s.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, TOPK).map(x => x[1]);
    const combine = (bank, sel, g) => {
      const ex = bank.experts;
      if (bank.key === 'mix') {
        return [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => sel.reduce((s, e, n) => s + g[n] * ex[e][i][j], 0)));
      }
      return [0, 1, 2, 3].map(i => sel.reduce((s, e, n) => s + g[n] * ex[e][i], 0));
    };
    const iconHTML = (bank, val, size) => (bank.key === 'mix' ? matHTML(val, size === 'lg' ? 'lg' : size === 'sm' ? 'sm' : '') : kernHTML(val, bank.max, size));

    function miniStrip() {
      let h = '<div class="mini">';
      for (let p = 0; p < 16; p++) h += `<span class="${p % 4 === 0 && p ? 'gap' : ''}" style="background:${STREAM[p % 4]}"></span>`;
      return h + '</div>';
    }

    function tokenStages(t) {
      const tok = TOK[t];
      const first = t === 0;
      return [
        {
          title: tr(`token「${tok}」· 打分`, `token “${tok}” · score`),
          terms: ['route'],
          text: first
            ? tr(`token「${tok}」进入这一层。路由器读取它的状态，分别给三组专家打分：<b style="color:var(--read)">读卷积专家</b>、<b style="color:var(--write)">写反卷积专家</b>、<b style="color:var(--mix)">4×4 混合专家</b>。`,
              `The token “${tok}” enters this layer. The router reads its state and scores each of the three expert groups: <b style="color:var(--read)">read convolution experts</b>, <b style="color:var(--write)">write deconvolution experts</b> and <b style="color:var(--mix)">4×4 mixing experts</b>.`)
            : tr(`下一个 token「${tok}」进入。路由器根据它的状态，给三组专家打出另一组分数。`,
              `The next token, “${tok}”, enters. From its state, the router gives the three groups a different set of scores.`),
          async run(S, c) {
            c.tokens.forEach((d, k) => {
              d.classList.toggle('cur', k === t);
              d.classList.toggle('done', k < t);
            });
            if (c.tokWire) S.fade(c.tokWire, 0);
            c.tokWire = S.vcurve(TX(t) + 40, 52, R.x + R.w / 2, R.y - 2, C_ROUTE, 2.5);
            c.rows.forEach(rs => rs.forEach(r => { r.el.classList.remove('sel', 'dim'); S.hide(r.g); }));
            c.router.classList.add('lit');
            await S.sleep(450);
            c.rows.forEach((rs, b) => rs.forEach((r, e) => { r.fill.style.width = (SCORES[t][b][e] * 100).toFixed(0) + '%'; }));
            await S.sleep(900);
            c.router.classList.remove('lit');
          },
        },
        {
          title: tr(`token「${tok}」· 选出 top-${TOPK}`, `token “${tok}” · pick top-${TOPK}`),
          terms: ['topk'],
          text: first
            ? tr(`每组选出分数最高的 ${TOPK} 个专家，对它们的分数做 softmax，作为加权的权重 <span class="m">g</span>。`,
              `Each group picks its ${TOPK} highest-scoring experts and applies a softmax over their scores to get the weights <span class="m">g</span>.`)
            : tr('这次被选中的是另外几个专家，权重也不同。', 'This time different experts are picked, with different weights.'),
          async run(S, c) {
            c.sel = [];
            c.g = [];
            BANKS.forEach((bank, b) => {
              const sel = topk(SCORES[t][b]);
              const tot = sel.reduce((s, e) => s + Math.exp(SCORES[t][b][e]), 0);
              const g = sel.map(e => Math.exp(SCORES[t][b][e]) / tot);
              c.sel[b] = sel;
              c.g[b] = g;
              c.rows[b].forEach((r, e) => {
                const n = sel.indexOf(e);
                r.el.classList.toggle('sel', n >= 0);
                r.el.classList.toggle('dim', n < 0);
                if (n >= 0) { r.g.textContent = 'g=' + g[n].toFixed(2); S.pop(r.g); }
              });
            });
            await S.sleep(1300);
          },
        },
        {
          title: tr(`token「${tok}」· 合成并接入`, `token “${tok}” · combine and plug in`),
          terms: ['read', 'write', 'mix'],
          text: first
            ? tr('选中的专家按权重合成：得到这个 token 的读卷积核、写反卷积核和 4×4 混合映射，再接入卷积视角下的一步：卷积 → F → 反卷积，加上滑动的 4×4。',
              'The selected experts are combined with their weights into this token’s read convolution kernel, write deconvolution kernel and 4×4 mixing map, which are then plugged into the step in the convolution view: convolution → F → deconvolution, plus the sliding 4×4.')
            : (t === 2
              ? tr('每个 token 都这样从专家库里组合出自己的读、写和混合方式。专家本身是模型训练出来的参数，token 只决定选哪几个、各占多少。',
                'Every token assembles its own read, write and mixing this way from the expert bank. The experts themselves are trained model parameters; the token only decides which ones to use and how much of each.')
              : tr('合成出另一组核。同一层里，不同 token 用的读、写和混合方式各不相同。',
                'This gives another set of kernels. Within the same layer, different tokens read, write and mix in different ways.')),
          async run(S, c) {
            const flying = [];
            BANKS.forEach((bank, b) => {
              const dy = bank.key === 'mix' ? 4 : 10;
              c.sel[b].forEach((e) => {
                flying.push(S.fly('', iconHTML(bank, bank.experts[e], 'sm'), BX[b] + 40, ER(e) + dy, BX[b] + 148, SLOT_Y + dy + 8, { fadeIn: false, s: 1.25 }));
              });
            });
            await S.sleep(750);
            flying.forEach(d => S.hide(d));
            BANKS.forEach((bank, b) => {
              c.comb[b] = combine(bank, c.sel[b], c.g[b]);
              c.slotIcon[b].innerHTML = iconHTML(bank, c.comb[b], bank.key === 'mix' ? '' : 'lg');
              S.pop(c.slotIcon[b]);
            });
            await S.sleep(650);
            const targets = [PB.read, PB.write, PB.mix];
            const dest = BANKS.map((bank, b) => [targets[b].x + (bank.key === 'mix' ? 56 : 18), targets[b].y + 30]);
            // the read kernel first drops past the pipeline heading, then goes straight down
            const flying2 = BANKS.map((bank, b) => S.fly('', iconHTML(bank, c.comb[b], 'sm'),
              BX[b] + 148, SLOT_Y + (bank.key === 'mix' ? 10 : 18), dest[b][0], b === 0 ? SLOT_Y + 70 : dest[b][1],
              { fadeIn: false, t: b === 0 ? 450 : 900, style: { zIndex: 1 } }));
            await S.sleep(470);
            S.glide(flying2[0], dest[0][0], dest[0][1], 1, 430);
            await S.sleep(480);
            flying2.forEach(d => S.hide(d));
            BANKS.forEach((bank, b) => {
              c.pIcon[b].innerHTML = iconHTML(bank, c.comb[b], 'sm');
              c.pbox[b].classList.add('lit');
            });
            await S.sleep(250);
            const dotA = S.fly('pulse', '', 250, PY - 1, PB.read.x - 8, PY - 1, { t: 450, style: { zIndex: 1 } });
            const dotB = S.fly('pulse', '', 130, PY + 16, PB.mix.x - 8, PB.mix.y + 26, { t: 650, style: { zIndex: 1 } });
            await S.sleep(480);
            S.glide(dotA, PB.f.x - 8, PY - 1, 1, 450);
            await S.sleep(470);
            S.glide(dotA, PB.write.x - 8, PY - 1, 1, 400);
            S.glide(dotB, PLUS.x + 10, PLUS.y + 34, 1, 700);
            await S.sleep(420);
            S.glide(dotA, PLUS.x + 10, PY - 1, 1, 450);
            await S.sleep(480);
            S.hide(dotA);
            S.hide(dotB);
            S.pop(c.out);
            await S.sleep(650);
            c.pbox.forEach(p => p.classList.remove('lit'));
          },
        },
      ];
    }

    return new Scene(fig, {
      width: 980,
      height: 790,
      gap: 550,
      build(S) {
        const c = { rows: [], comb: [], slotIcon: [], pIcon: [], pbox: [] };
        S.elR('hdr cn', tr('token 序列', 'tokens'), TX(0) - 22, 24);
        c.tokens = TOK.map((w, k) => S.el('token', w, TX(k), 16));
        c.router = S.el('router', tr('路由器', 'router') + '<i>Router(x<sub>t</sub>)</i>', R.x, R.y, { width: R.w + 'px', height: R.h + 'px' });
        BANKS.forEach((bank, b) => {
          S.el('bank', '', BX[b] - 8, BANK_Y, { width: BW + 'px', height: '322px' });
          S.vcurve(R.x + R.w / 2, R.y + R.h + 2, BX[b] + BW / 2 - 8, BANK_Y - 2, '#f9a8d4', 2, { draw: false });
          S.el(`bank-h ${bank.key}`, `${bank.name}　${bank.head}`, BX[b] + 6, BANK_Y + 12);
          c.rows[b] = bank.experts.map((ex, e) => {
            const el = S.el('erow', '', BX[b] - 1, ER(e));
            const name = S.el('ename', `e${e + 1}`, BX[b] + 6, ER(e) + 9);
            const icon = S.el('', iconHTML(bank, ex, 'sm'), BX[b] + 40, ER(e) + (bank.key === 'mix' ? 4 : 10));
            const track = S.el('track', '<span></span>', BX[b] + 128, ER(e) + 15);
            const g = S.hide(S.el('gval', '', BX[b] + 212, ER(e) + 8));
            return { el, name, icon, track, fill: track.firstChild, g };
          });
          S.el('slot', '', BX[b] - 8, SLOT_Y, { width: BW + 'px', height: '64px' });
          S.el('slot-l', tr('加权合成', 'combined') + ' Σ g·' + bank.sym, BX[b] + 4, SLOT_Y + 20);
          c.slotIcon[b] = S.hide(S.el('', '', BX[b] + 148, SLOT_Y + (bank.key === 'mix' ? 7 : 18)));
        });

        // conv-view pipeline
        S.el('hdr cn', tr('卷积视角下这个 token 的一步', 'This token’s step in the convolution view'), 24, PY - 68);
        S.el('', miniStrip(), 24, PY - 6);
        S.el('hdr cn', 'v', 24, PY - 38);
        const box = (k, label, b) => {
          const p = PB[k];
          const d = S.el(`pbox ${k}`, `<span>${label}</span><div></div>`, p.x, p.y, { width: p.w + 'px', height: p.h + 'px', zIndex: 2 });
          if (b != null) { c.pbox[b] = d; c.pIcon[b] = d.lastChild; }
          return d;
        };
        box('read', tr('卷积', 'conv'), 0);
        S.el('fbox', '<i>F</i>', PB.f.x, PB.f.y, { width: PB.f.w + 'px', height: PB.f.h + 'px', zIndex: 2 });
        box('write', tr('反卷积', 'deconv'), 1);
        box('mix', tr('滑动 4×4', 'sliding 4×4'), 2);
        S.el('plus', '+', PLUS.x, PLUS.y, { zIndex: 2 });
        c.out = S.el('', miniStrip(), 752, PY - 6);
        S.el('hdr cn', sub('v', 'l+1'), 752, PY - 38);
        S.line(254, PY + 6, PB.read.x - 4, PY + 6, C_WIRE, 2, { draw: false });
        S.line(PB.read.x + PB.read.w + 2, PY + 6, PB.f.x - 2, PY + 6, C_WIRE, 2, { draw: false });
        S.line(PB.f.x + PB.f.w + 2, PY + 6, PB.write.x - 2, PY + 6, C_WIRE, 2, { draw: false });
        S.line(PB.write.x + PB.write.w + 2, PY + 6, PLUS.x - 2, PY + 6, C_WIRE, 2, { draw: false });
        S.line(PLUS.x + 36, PY + 6, 746, PY + 6, C_WIRE, 2, { draw: false });
        S.path(`M136,${PY + 12} C136,${PB.mix.y + 32} 300,${PB.mix.y + 32} ${PB.mix.x - 4},${PB.mix.y + 32}`, C_WIRE, 2, { draw: false });
        S.path(`M${PB.mix.x + PB.mix.w + 2},${PB.mix.y + 32} C${PLUS.x + 17},${PB.mix.y + 32} ${PLUS.x + 17},${PB.mix.y + 32} ${PLUS.x + 17},${PLUS.y + 36}`, C_WIRE, 2, { draw: false });
        return c;
      },
      stages: [0, 1, 2].flatMap(tokenStages),
    });
  }

  // ------------------------------------------------------------------ figure 3: numeric check
  function numericCheck(root) {
    const N = 4, Cdim = 4;
    const rnd = () => Math.random() * 2 - 1;
    const mat = (r, c, f) => Array.from({ length: r }, () => Array.from({ length: c }, f));
    const sinkhorn = (L) => {
      let M = L.map(r => r.map(Math.exp));
      for (let t = 0; t < 20; t++) {
        M = M.map(r => { const s = r.reduce((a, b) => a + b, 0); return r.map(v => v / s); });
        for (let j = 0; j < N; j++) {
          const s = M.reduce((a, r) => a + r[j], 0);
          M.forEach(r => { r[j] /= s; });
        }
      }
      return M;
    };
    const fmt = (v) => (v >= 0 ? '\u2007' : '') + v.toFixed(3);
    const cellHTML = (v, i, extra = '') => `<div class="${extra}" style="background:${STREAM[i]}">${fmt(v)}</div>`;

    function run() {
      const X = mat(N, Cdim, rnd);
      const hpre = Array.from({ length: N }, Math.random);
      const hpost = Array.from({ length: N }, () => 2 * Math.random());
      const H = sinkhorn(mat(N, N, rnd));
      const W = mat(Cdim, Cdim, rnd);
      const F = (u) => W.map(row => Math.tanh(row.reduce((s, w, k) => s + w * u[k], 0)));

      // stream view: X_{l+1} = H_res X + H_post^T F(H_pre X)
      const u1 = Array.from({ length: Cdim }, (_, c) => hpre.reduce((s, h, i) => s + h * X[i][c], 0));
      const o1 = F(u1);
      const Y1 = X.map((_, i) => Array.from({ length: Cdim }, (_, c) => H[i].reduce((s, h, j) => s + h * X[j][c], 0) + hpost[i] * o1[c]));

      // conv view on the interleaved vector
      const v = [];
      for (let c = 0; c < Cdim; c++) for (let i = 0; i < N; i++) v[c * N + i] = X[i][c];
      const u2 = [];
      for (let g = 0; g < Cdim; g++) { let s = 0; for (let k = 0; k < N; k++) s += hpre[k] * v[g * N + k]; u2.push(s); }
      const o2 = F(u2);
      const dv = new Array(N * Cdim).fill(0);
      for (let g = 0; g < Cdim; g++) for (let k = 0; k < N; k++) dv[g * N + k] += hpost[k] * o2[g];
      const m = new Array(N * Cdim).fill(0);
      for (let g = 0; g < Cdim; g++) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) m[g * N + i] += H[i][j] * v[g * N + j];
      const v2 = m.map((x, p) => x + dv[p]);
      const Y2 = X.map((_, i) => Array.from({ length: Cdim }, (_, c) => v2[c * N + i]));

      let diff = 0;
      for (let i = 0; i < N; i++) for (let c = 0; c < Cdim; c++) diff = Math.max(diff, Math.abs(Y1[i][c] - Y2[i][c]));

      const grid = (Y) => '<div class="nc-grid">' + Y.map((r, i) => r.map(v0 => cellHTML(v0, i)).join('')).join('') + '</div>';
      root.querySelector('[data-nc=x]').innerHTML = grid(X);
      root.querySelector('[data-nc=y1]').innerHTML = grid(Y1);
      root.querySelector('[data-nc=y2]').innerHTML = grid(Y2);
      root.querySelector('[data-nc=strip]').innerHTML = v2.map((v0, p) => cellHTML(v0, p % N, p % N === 0 && p ? 'gs' : '')).join('');
      root.querySelector('[data-nc=status]').innerHTML = diff === 0
        ? tr('两种算法的最大差异：<b>0（逐位相同）✓</b>', 'Largest difference between the two algorithms: <b>0 (bit-for-bit identical) ✓</b>')
        : tr(`两种算法的最大差异：<b>${diff.toExponential(1)} ✓</b>`, `Largest difference between the two algorithms: <b>${diff.toExponential(1)} ✓</b>`);
    }

    root.querySelector('[data-nc=btn]').addEventListener('click', run);
    run();
  }

  // ------------------------------------------------------------------ boot (bilingual + PJAX safe)
  function mountPanel(panel) {
    if (!panel || panel.dataset.msrMounted === '1') return;
    panel.dataset.msrMounted = '1';
    EN = panel.dataset.lang === 'en';
    const params = new URLSearchParams(location.search);
    const snap = {};
    (params.get('snap') || '').split(',').filter(Boolean).forEach(s => { const [k, v] = s.split(':'); snap[k] = +v; });
    const noAuto = params.has('snap') || params.has('noauto');
    const makers = { streams: sceneStreams, equiv: sceneEquiv, experts: sceneExperts };
    const scenes = [];
    panel.querySelectorAll('.figure[data-scene]').forEach(fig => {
      const id = fig.dataset.scene;
      if (!makers[id]) return;
      const scene = makers[id](fig);
      scene.show(id in snap ? snap[id] : -1);
      if (!noAuto) scene.observe();
      scenes.push(scene);
    });
    const nc = panel.querySelector('.numcheck-root');
    if (nc) numericCheck(nc);
    panel.__msrScenes = scenes;
  }

  function bootAll() {
    const root = document.querySelector('.msr-root');
    if (!root || root.dataset.msrWired === '1') return;
    root.dataset.msrWired = '1';

    const panels = Array.from(root.querySelectorAll('.msr-panel'));
    const buttons = Array.from(root.querySelectorAll('.msr-lang-btn'));

    function setLang(lang, updateUrl) {
      const target = lang === 'zh' ? 'zh' : 'en';
      buttons.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.setLang === target)));
      panels.forEach(panel => {
        const active = panel.dataset.lang === target;
        panel.hidden = !active;
        if (active) {
          mountPanel(panel);
          requestAnimationFrame(() => {
            (panel.__msrScenes || []).forEach(s => s.resize && s.resize());
          });
        }
      });
      if (updateUrl && window.history && history.replaceState) {
        const u = new URL(location.href);
        if (target === 'zh') u.searchParams.set('lang', 'zh');
        else u.searchParams.delete('lang');
        history.replaceState(null, '', u.toString());
      }
    }

    buttons.forEach(btn => {
      btn.addEventListener('click', () => setLang(btn.dataset.setLang, true));
    });

    const qLang = new URLSearchParams(location.search).get('lang');
    const initLang = (qLang === 'zh' || location.hash === '#zh') ? 'zh' : 'en';
    setLang(initLang, false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootAll);
  else bootAll();
  document.addEventListener('pjax:complete', bootAll);
  window.addEventListener('pageshow', bootAll);
})();
