'use strict';
(() => {
  function bootFsBlog() {
    const root = document.getElementById("fs-blog-root");
    if (!root || root.dataset.fsWired === "1") return;
    const dataEl = document.getElementById("fs-data-json");
    const i18nEl = document.getElementById("fs-i18n-json");
    if (!dataEl || !i18nEl) return;
    root.dataset.fsWired = "1";

    const DATA = JSON.parse(dataEl.textContent);
    const I18N = JSON.parse(i18nEl.textContent);

const STATE = {
  lang: "zh",
  shareArm: "fast_slow_t3_t1",
  frontierY: "aime_unf",
  bloatSuite: "aime_2025",
  expSuite: "aime_2024",
  expMetric: "acc",
  activeTab: "tab-scorecard"
};

const ARM_META = {
  zh: {
    fast_slow_gated_w2048: { name: "门控三档 (探针→跳6)",  short: "门控三档",     col: "门控三档", sub: "fast_slow_gated_w2048 · 44.2L", badge: "AIME Unforced #1", bcls: "badge-rose", color: "#B65656", group: "fs" },
    fast_slow_t3_t1:       { name: "两档切换 (72→40L)",     short: "两档 72→40L",  col: "两档72→40",sub: "fast_slow_t3_t1 · 48.2L",       badge: "零新权重 · 最均衡", bcls: "badge-rose", color: "#CA6F6F", group: "fs" },
    fast_slow_unified_k10: { name: "三档切换 (72→40→跳10)", short: "三档 跳10层",  col: "三档跳10", sub: "fast_slow_unified_k10 · 48.0L", badge: "BFCL #1",          bcls: "badge-rose", color: "#D48C8C", group: "fs" },
    stock_t1:              { name: "基线 · 常档 40L",       short: "常档基线 40L", col: "常档40L",  sub: "stock_t1 · 40.0L",              badge: "官方基线",         bcls: "badge-base", color: "#616B78", group: "base" },
    stock_low_t1:          { name: "基线 · 低推理 40L",     short: "低推理 40L",   col: "低推40L",  sub: "stock_low_t1 · 40.0L",          badge: "Low Effort",       bcls: "badge-base", color: "#9AA3AE", group: "base" },
    v22_t3:                { name: "基线 · 全程慢档 72L",   short: "全程慢档 72L", col: "慢档72L",  sub: "v22_t3 · 72.0L",                badge: "v2.2 T=3",         bcls: "badge-lav",  color: "#987D9B", group: "slow" },
    fast_coda6_t1:         { name: "纯快 · 跳6层",          short: "纯快 跳6层",   col: "纯快6层",  sub: "fast_coda6_t1 · 37.2L",         badge: "单步 +7.7%",       bcls: "badge-blue", color: "#5A7FAE", group: "fast" },
    fast_k10_t1:           { name: "纯快 · 跳10层",         short: "纯快 跳10层",  col: "纯快10层", sub: "fast_k10_t1 · 35.4L",           badge: "单步 +17.6%",      bcls: "badge-blue", color: "#83A1C7", group: "fast" }
  },
  en: {
    fast_slow_gated_w2048: { name: "Gated 3-Gear (Probe→Skip-6)",  short: "Gated 3-Gear",  col: "Gated3G",  sub: "fast_slow_gated_w2048 · 44.2L", badge: "#1 AIME Unf.",  bcls: "badge-rose", color: "#B65656", group: "fs" },
    fast_slow_t3_t1:       { name: "Fast-Slow 2-Gear (72→40L)",     short: "2-Gear 72→40",  col: "2-Gear",   sub: "fast_slow_t3_t1 · 48.2L",       badge: "0 New Weights", bcls: "badge-rose", color: "#CA6F6F", group: "fs" },
    fast_slow_unified_k10: { name: "Fast-Slow 3-Gear (→Skip-10)",  short: "3-Gear Skip10", col: "3G-Skip10",sub: "fast_slow_unified_k10 · 48.0L", badge: "#1 BFCL",       bcls: "badge-rose", color: "#D48C8C", group: "fs" },
    stock_t1:              { name: "Base 40L (Stock)",             short: "Base 40L",      col: "Base40L",  sub: "stock_t1 · 40.0L",              badge: "Stock Ref",     bcls: "badge-base", color: "#616B78", group: "base" },
    stock_low_t1:          { name: "Base 40L-Low",                 short: "Base Low-40L",  col: "Low40L",   sub: "stock_low_t1 · 40.0L",          badge: "Effort Low",    bcls: "badge-base", color: "#9AA3AE", group: "base" },
    v22_t3:                { name: "Base Slow 72L (T=3)",          short: "Base Slow 72L", col: "Slow72L",  sub: "v22_t3 · 72.0L",                badge: "v2.2 T=3",      bcls: "badge-lav",  color: "#987D9B", group: "slow" },
    fast_coda6_t1:         { name: "Fast-Only · Skip-6",           short: "Fast Skip-6",   col: "Skip-6",   sub: "fast_coda6_t1 · 37.2L",         badge: "+7.7% tok/s",   bcls: "badge-blue", color: "#5A7FAE", group: "fast" },
    fast_k10_t1:           { name: "Fast-Only · Skip-10",          short: "Fast Skip-10",  col: "Skip-10",  sub: "fast_k10_t1 · 35.4L",           badge: "+17.6% tok/s",  bcls: "badge-blue", color: "#83A1C7", group: "fast" }
  }
};

const SUITES_I18N = {
  zh: [
    ["bfcl_tool_calling",     "BFCL 工具调用 (120)"],
    ["agentic_state_planner", "Agentic 状态规划 (80)"],
    ["humanevalfix_think",    "HumanEvalFix 除错 (164)"],
    ["livecodebench_v6",      "LiveCodeBench v6 (180)"],
    ["lcb_dsv41_all33",       "LCB DSV41 难题 (33)"],
    ["aime_2024",             "AIME 2024 奥数 (90)"],
    ["aime_2025",             "AIME 2025 奥数 (90)"],
    ["humaneval_plus_direct", "HumanEval+ 直写 (164)"]
  ],
  en: [
    ["bfcl_tool_calling",     "BFCL Tool Calling (120)"],
    ["agentic_state_planner", "Agentic Planner (80)"],
    ["humanevalfix_think",    "HumanEvalFix (164)"],
    ["livecodebench_v6",      "LiveCodeBench v6 (180)"],
    ["lcb_dsv41_all33",       "LCB DSV41 Hard (33)"],
    ["aime_2024",             "AIME 2024 Math (90)"],
    ["aime_2025",             "AIME 2025 Math (90)"],
    ["humaneval_plus_direct", "HumanEval+ Direct (164)"]
  ]
};

/* ---------- FIGURE 1: 3 Execution Gears & Bypassed Layer Flow ---------- */
function renderFig1Arch() {
  const zh = STATE.lang === "zh";
  const W = 960, H = 302;
  let svg = `<svg class="clean-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="3-Gear Architecture">`;

  svg += `<text x="20" y="20" font-size="12" font-weight="650" fill="#23282D">${
    zh ? "A. 40 层主干切分与三个静态图执行档位" : "A. 40-Layer Spine & Three Static Depth Gears"
  }</text>`;

  svg += `<text x="20" y="55" font-size="11.8" font-weight="600" fill="#616B78">${zh ? "模型分段" : "Spine Split"}</text>`;
  svg += `<rect x="166" y="36" width="184" height="30" rx="5" fill="#F4F5F7" stroke="#D3DCE6" />`;
  svg += `<text x="258" y="55" text-anchor="middle" font-size="11.8" font-weight="600" fill="#23282D">${zh ? "前段 L0–L11 (含 L2 PLE)" : "Prelude L0–L11 (+L2 PLE)"}</text>`;

  svg += `<line x1="350" y1="51" x2="374" y2="51" stroke="#9AA3AE" stroke-width="1.5" />`;
  svg += `<rect x="374" y="36" width="286" height="30" rx="5" fill="#F4F1F8" stroke="#AAA1C2" stroke-width="1.3" />`;
  svg += `<text x="517" y="55" text-anchor="middle" font-size="11.8" font-weight="600" fill="#74638C">${zh ? "核心区 L12–L27（16 层循环域）" : "Core L12–L27 (16-Layer Loop Zone)"}</text>`;

  svg += `<line x1="660" y1="51" x2="684" y2="51" stroke="#9AA3AE" stroke-width="1.5" />`;
  svg += `<rect x="684" y="36" width="254" height="30" rx="5" fill="#F0F4F8" stroke="#83A1C7" stroke-width="1.3" />`;
  svg += `<text x="811" y="55" text-anchor="middle" font-size="11.8" font-weight="600" fill="#526B85">${zh ? "后段 L28–L39 (L39 常驻)" : "Coda L28–L39 (L39 intact)"}</text>`;

  // Slow 72L
  svg += `<text x="20" y="99" font-size="11.8" font-weight="650" fill="#74638C">${zh ? "慢档 72L" : "Slow 72L"}</text>`;
  svg += `<rect x="166" y="83" width="184" height="22" rx="3" fill="#E9ECF1" />`;
  svg += `<text x="258" y="98" text-anchor="middle" font-size="11" fill="#494E52">${zh ? "走 1 遍" : "1 pass"}</text>`;
  svg += `<rect x="374" y="83" width="286" height="22" rx="3" fill="#987D9B" />`;
  svg += `<text x="517" y="98" text-anchor="middle" font-size="11" font-weight="600" fill="#FFFFFF">${zh ? "16 层循环 3 遍 = 48L (v2.2 12.8M 桥)" : "16L × 3 passes = 48L (v2.2 12.8M bridge)"}</text>`;
  svg += `<rect x="684" y="83" width="254" height="22" rx="3" fill="#E9ECF1" />`;
  svg += `<text x="811" y="98" text-anchor="middle" font-size="11" fill="#494E52">${zh ? "12 层全开" : "12L full"}</text>`;

  // Normal 40L
  svg += `<text x="20" y="128" font-size="11.8" font-weight="650" fill="#494E52">${zh ? "常档 40L" : "Normal 40L"}</text>`;
  svg += `<rect x="166" y="112" width="184" height="22" rx="3" fill="#E9ECF1" />`;
  svg += `<text x="258" y="127" text-anchor="middle" font-size="11" fill="#494E52">${zh ? "走 1 遍" : "1 pass"}</text>`;
  svg += `<rect x="374" y="112" width="286" height="22" rx="3" fill="#616B78" />`;
  svg += `<text x="517" y="127" text-anchor="middle" font-size="11" font-weight="600" fill="#FFFFFF">${zh ? "16 层走 1 遍 (g=1 → 0.000000 零漂移)" : "16L × 1 pass (g=1 → 0.000000 drift)"}</text>`;
  svg += `<rect x="684" y="112" width="254" height="22" rx="3" fill="#E9ECF1" />`;
  svg += `<text x="811" y="127" text-anchor="middle" font-size="11" fill="#494E52">${zh ? "12 层全开" : "12L full"}</text>`;

  // Fast <40L
  svg += `<text x="20" y="157" font-size="11.8" font-weight="650" fill="#526B85">${zh ? "快档 <40L" : "Fast <40L"}</text>`;
  svg += `<rect x="166" y="141" width="184" height="22" rx="3" fill="#E9ECF1" />`;
  svg += `<text x="258" y="156" text-anchor="middle" font-size="11" fill="#494E52">${zh ? "走 1 遍" : "1 pass"}</text>`;
  svg += `<rect x="374" y="141" width="286" height="22" rx="3" fill="#83A1C7" />`;
  svg += `<text x="517" y="156" text-anchor="middle" font-size="11" font-weight="600" fill="#FFFFFF">${zh ? "保留全部注意力与共享专家" : "Keep 100% attention & shared expert"}</text>`;
  svg += `<rect x="684" y="141" width="254" height="22" rx="3" fill="#5A7FAE" />`;
  svg += `<text x="811" y="156" text-anchor="middle" font-size="11" font-weight="600" fill="#FFFFFF">${zh ? "Skip-6 / Skip-10 跳路由专家 + 补偿器" : "Skip-6 / Skip-10 routed MoE + Comp"}</text>`;

  svg += `<line x1="20" y1="180" x2="938" y2="180" stroke="#E6EBF1" stroke-width="1" />`;

  svg += `<text x="20" y="201" font-size="12" font-weight="650" fill="#23282D">${
    zh ? "B. 快档被跳过层（g = 0）的内部计算流：保留记忆与共享专家，从静态图里拿掉 512 路由专家"
       : "B. Inside a Skipped Fast-Gear Layer (g = 0): Keep Memory & Shared Trunk, Omit 512 Routed Experts"
  }</text>`;

  svg += `<rect x="20" y="226" width="126" height="42" rx="5" fill="#F4F5F7" stroke="#D3DCE6" />`;
  svg += `<text x="83" y="251" text-anchor="middle" font-size="11.5" font-weight="600" fill="#23282D">${zh ? "本层输入" : "Layer Input"}</text>`;

  svg += `<line x1="146" y1="247" x2="176" y2="247" stroke="#616B78" stroke-width="1.5" />`;
  svg += `<rect x="176" y="226" width="188" height="42" rx="5" fill="#F0F4F8" stroke="#83A1C7" />`;
  svg += `<text x="270" y="245" text-anchor="middle" font-size="11.3" font-weight="600" fill="#526B85">${zh ? "注意力 / GDN 记忆层" : "Attention / GDN State"}</text>`;
  svg += `<text x="270" y="260" text-anchor="middle" font-size="10.3" fill="#526B85">${zh ? "100% 正常执行" : "100% Active"}</text>`;

  svg += `<line x1="364" y1="247" x2="392" y2="247" stroke="#616B78" stroke-width="1.5" />`;
  svg += `<line x1="392" y1="219" x2="392" y2="277" stroke="#616B78" stroke-width="1.5" />`;

  svg += `<line x1="392" y1="219" x2="414" y2="219" stroke="#5A7FAE" stroke-width="1.5" />`;
  svg += `<rect x="414" y="207" width="336" height="24" rx="4" fill="#F0F4F8" stroke="#5A7FAE" />`;
  svg += `<text x="582" y="223" text-anchor="middle" font-size="11" font-weight="600" fill="#526B85">${zh ? "✓ 共享专家 SharedExpert（保留）" : "✓ SharedExpert Highway (kept)"}</text>`;
  svg += `<line x1="750" y1="219" x2="772" y2="219" stroke="#5A7FAE" stroke-width="1.5" />`;

  svg += `<line x1="392" y1="247" x2="414" y2="247" stroke="#CA6F6F" stroke-width="1.5" />`;
  svg += `<rect x="414" y="235" width="336" height="24" rx="4" fill="#FBF2F3" stroke="#CA6F6F" />`;
  svg += `<text x="582" y="251" text-anchor="middle" font-size="11" font-weight="600" fill="#965C66">${zh ? "✓ Rank-32 残差补偿器（0.13M/层）" : "✓ Rank-32 Compensator (0.13M/layer)"}</text>`;
  svg += `<line x1="750" y1="247" x2="772" y2="247" stroke="#CA6F6F" stroke-width="1.5" />`;

  svg += `<line x1="392" y1="277" x2="414" y2="277" stroke="#B4BCC6" stroke-width="1.2" stroke-dasharray="4 3" />`;
  svg += `<rect x="414" y="265" width="336" height="24" rx="4" fill="#FFFFFF" stroke="#CBD5E1" stroke-dasharray="4 3" />`;
  svg += `<text x="582" y="281" text-anchor="middle" font-size="11" fill="#7A8288">${zh ? "✕ 512 路由专家（从快档 CUDA Graph 中移出）" : "✕ 512 Routed Experts (omitted from CUDA Graph)"}</text>`;
  svg += `<line x1="750" y1="277" x2="772" y2="277" stroke="#B4BCC6" stroke-width="1.2" stroke-dasharray="4 3" />`;

  svg += `<line x1="772" y1="219" x2="772" y2="277" stroke="#616B78" stroke-width="1.5" />`;
  svg += `<line x1="772" y1="247" x2="798" y2="247" stroke="#616B78" stroke-width="1.5" />`;
  svg += `<circle cx="809" cy="247" r="10.5" fill="#FFFFFF" stroke="#23282D" stroke-width="1.5" />`;
  svg += `<text x="809" y="251" text-anchor="middle" font-size="13" font-weight="700" fill="#23282D">+</text>`;
  svg += `<line x1="820" y1="247" x2="844" y2="247" stroke="#616B78" stroke-width="1.5" />`;

  svg += `<rect x="844" y="228" width="94" height="38" rx="5" fill="#F4F5F7" stroke="#D3DCE6" />`;
  svg += `<text x="891" y="251" text-anchor="middle" font-size="11.5" font-weight="600" fill="#23282D">${zh ? "本层输出" : "Layer Out"}</text>`;

  svg += `</svg>`;
  document.getElementById("fig1-arch").innerHTML = svg;
}

/* ---------- FIGURE 2: 40-Layer Sensitivity + Clear Skip-Strategy Bars ---------- */
function renderFig2Sensitivity() {
  const zh = STATE.lang === "zh";
  const W = 960, H = 262;
  const pad = { l: 68, r: 22, t: 22, b: 42 };
  const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
  const logMin = -2.3, logMax = 1.05;
  const xOf = (i) => pad.l + (i / 39) * pw;
  const yOf = (kl) => {
    const lv = Math.max(logMin, Math.min(logMax, Math.log10(Math.max(kl, 1e-4))));
    return pad.t + (1 - (lv - logMin) / (logMax - logMin)) * ph;
  };

  const p0 = DATA.phase0;
  const coda6Set = new Set([37, 38, 34, 36, 35, 29]);
  const k10Extra = new Set([30, 31, 23, 28]);

  let svg = `<svg class="clean-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="40-Layer Skip Sensitivity">`;

  const x12 = xOf(11.5), x28 = xOf(27.5), x385 = xOf(38.5);
  svg += `<rect x="${x12.toFixed(1)}" y="${pad.t}" width="${(x28 - x12).toFixed(1)}" height="${ph}" fill="#F4F1F8" fill-opacity="0.55" />`;
  svg += `<rect x="${x28.toFixed(1)}" y="${pad.t}" width="${(x385 - x28).toFixed(1)}" height="${ph}" fill="#F0F4F8" fill-opacity="0.65" />`;
  svg += `<line x1="${x12.toFixed(1)}" y1="${pad.t}" x2="${x12.toFixed(1)}" y2="${pad.t + ph}" stroke="#D3DCE6" stroke-dasharray="3 3" />`;
  svg += `<line x1="${x28.toFixed(1)}" y1="${pad.t}" x2="${x28.toFixed(1)}" y2="${pad.t + ph}" stroke="#D3DCE6" stroke-dasharray="3 3" />`;

  svg += `<text x="${((pad.l + x12) / 2).toFixed(1)}" y="${pad.t + 15}" text-anchor="middle" font-size="11" font-weight="600" fill="#7A8288">${zh ? "前段 L0–L11" : "Prelude L0–L11"}</text>`;
  svg += `<text x="${((x12 + x28) / 2).toFixed(1)}" y="${pad.t + 15}" text-anchor="middle" font-size="11" font-weight="600" fill="#74638C">${zh ? "核心区 L12–L27" : "Core L12–L27"}</text>`;
  svg += `<text x="${((x28 + x385) / 2).toFixed(1)}" y="${pad.t + 15}" text-anchor="middle" font-size="11" font-weight="600" fill="#526B85">${zh ? "后段 L28–L38（最平坦区域）" : "Coda L28–L38 (Flattest Zone)"}</text>`;

  for (const tk of [{ v: 0.01, l: "0.01" }, { v: 0.1, l: "0.10" }, { v: 1.0, l: "1.00" }, { v: 10.0, l: "10.0" }]) {
    const y = yOf(tk.v);
    svg += `<line x1="${pad.l}" y1="${y.toFixed(1)}" x2="${W - pad.r}" y2="${y.toFixed(1)}" stroke="#E6EBF1" />`;
    svg += `<text x="${pad.l - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11.3" font-family="SF Mono, monospace" fill="#7A8288">${tk.l}</text>`;
  }
  svg += `<text x="14" y="${pad.t + ph / 2}" transform="rotate(-90 14 ${pad.t + ph / 2})" text-anchor="middle" font-size="11.3" fill="#7A8288">${zh ? "单层跳过 KL 偏移 (对数)" : "Drop KL Distortion (log)"}</text>`;

  for (let i = 0; i < 40; i++) {
    if (i % 4 === 0 || i === 39) {
      svg += `<text x="${xOf(i).toFixed(1)}" y="${pad.t + ph + 19}" text-anchor="middle" font-size="11" font-family="SF Mono, monospace" fill="#494E52">L${i}</text>`;
    }
  }
  svg += `<text x="${pad.l}" y="${H - 4}" font-size="11" fill="#526B85">${
    zh ? "● 实心蓝点 = Fast-6 固定跳过的 6 层 (L29, 34–38)   ○ 空心蓝圈 = Fast-10 额外增加的 4 层 (L23, 28, 30, 31)"
       : "● Solid blue = 6 layers in Fast Skip-6 (L29, 34–38)   ○ Hollow blue = 4 extra layers in Skip-10 (L23, 28, 30, 31)"
  }</text>`;

  for (const s of [
    { arr: p0.drop_attn, color: "#CA6F6F", w: 1.5 },
    { arr: p0.drop_mlp,  color: "#AAA1C2", w: 1.5 },
    { arr: p0.drop_routed_keep_shared, color: "#5A7FAE", w: 2.3 }
  ]) {
    const pts = s.arr.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ");
    svg += `<polyline fill="none" stroke="${s.color}" stroke-width="${s.w}" points="${pts}" />`;
  }
  p0.drop_routed_keep_shared.forEach((v, i) => {
    const cx = xOf(i).toFixed(1), cy = yOf(v).toFixed(1);
    if (coda6Set.has(i)) {
      svg += `<circle cx="${cx}" cy="${cy}" r="4.8" fill="#5A7FAE" stroke="#FFFFFF" stroke-width="1.4" />`;
    } else if (k10Extra.has(i)) {
      svg += `<circle cx="${cx}" cy="${cy}" r="4.5" fill="#FFFFFF" stroke="#5A7FAE" stroke-width="2.0" />`;
    } else {
      svg += `<circle cx="${cx}" cy="${cy}" r="2.4" fill="#5A7FAE" />`;
    }
  });
  svg += `</svg>`;
  document.getElementById("fig2-sensitivity").innerHTML = svg;

  // Crystal-clear comparison with initial uncompensated reference tick marks
  const bars = zh ? [
    { name: "静态跳 6 层 (Fast-6) + 补偿器",   tag: "保留 77.8% · 训前 KL 0.165 → 0.082",       kl: 0.0817, initKl: 0.1649, color: "#5A7FAE", note: "-50.4% KL" },
    { name: "逐 Token 动态路由 (25%/50%)",      tag: "均保留 62.0% (思70% / 答42%) · 离线上限", kl: 0.0849, initKl: null,   color: "#CA6F6F", note: "1.93× < 跳10层" },
    { name: "静态跳 10 层 (Fast-10) + 补偿器", tag: "保留 63.0% · 训前 KL 0.320 → 0.164",       kl: 0.1642, initKl: 0.3202, color: "#83A1C7", note: "-48.7% KL" },
    { name: "静态跳 10 层 · 不加补偿器对照",    tag: "保留 63.0% · 仅删专家不做补偿",           kl: 0.3202, initKl: null,   color: "#B4BCC6", note: "未补偿基准" }
  ] : [
    { name: "Static Skip-6 + Rank-32 Comp",     tag: "77.8% active · KL 0.165 → 0.082",         kl: 0.0817, initKl: 0.1649, color: "#5A7FAE", note: "-50.4% KL" },
    { name: "Token-Dynamic Router (25%/50%)",   tag: "62.0% active (70% think / 42% ans)",       kl: 0.0849, initKl: null,   color: "#CA6F6F", note: "1.93× < Skip-10" },
    { name: "Static Skip-10 + Rank-32 Comp",    tag: "63.0% active · KL 0.320 → 0.164",         kl: 0.1642, initKl: 0.3202, color: "#83A1C7", note: "-48.7% KL" },
    { name: "Static Skip-10 (No Compensator)",  tag: "63.0% active · drop experts only",         kl: 0.3202, initKl: null,   color: "#B4BCC6", note: "No-comp ref" }
  ];
  const maxKl = 0.35;
  document.getElementById("fig2-ablation-bars").innerHTML = bars.map(b => {
    const pct = Math.min(100, (b.kl / maxKl) * 100);
    const refTick = b.initKl ? `<div class="hbar-refline" style="left:${Math.min(99, (b.initKl / maxKl) * 100).toFixed(1)}%;" title="Before training: ${b.initKl}"></div>` : "";
    const cls = b.color === "#B4BCC6" ? "delta-neu" : (b.color === "#CA6F6F" ? "delta-pos" : "delta-neg");
    return `
      <div class="hbar-row">
        <div class="hbar-name">${b.name}<span class="hbar-tag">${b.tag}</span></div>
        <div class="hbar-track"><div class="hbar-fill" style="width:${pct.toFixed(1)}%; background:${b.color};"></div>${refTick}</div>
        <div class="hbar-val">KL ${b.kl.toFixed(4)}<span class="delta-pill ${cls}">${b.note}</span></div>
      </div>`;
  }).join("");
}

/* ---------- Drawer Chart: Measured 8-Suite Gear Shares ---------- */
function renderShareBars() {
  const zh = STATE.lang === "zh";
  const ev = DATA.fast_slow_v22.eval[STATE.shareArm];
  const order = SUITES_I18N[STATE.lang];
  const el = document.getElementById("fig-share-bars");
  if (!el) return;
  el.innerHTML = order.map(([sk, label]) => {
    const m = ev[sk];
    const s = Math.round(m.slow_frac * 100);
    const n = Math.round(m.normal_frac * 100);
    const f = Math.max(0, 100 - s - n);
    const thNote = zh ? `均思考 ${Math.round(m.think_mean).toLocaleString()} tok` : `mean think ${Math.round(m.think_mean).toLocaleString()} tok`;
    return `
      <div class="hbar-row">
        <div class="hbar-name">${label}<span class="hbar-tag">${thNote}</span></div>
        <div class="stack-track">
          <div class="stack-seg" style="width:${s}%; background:#987D9B;"></div>
          <div class="stack-seg" style="width:${n}%; background:#B4BCC6;"></div>
          <div class="stack-seg" style="width:${f}%; background:#5A7FAE;"></div>
        </div>
        <div class="hbar-val">${m.l_eff.toFixed(1)}L <span class="delta-pill delta-neu">${s}/${n}/${f}%</span></div>
      </div>`;
  }).join("");
}

/* ---------- FIGURE 3: Speed vs Accuracy Frontier (Best Highlights Default!) ---------- */
function renderFig3Scatter() {
  const zh = STATE.lang === "zh";
  const yMode = STATE.frontierY;
  const W = 960, H = 368;
  const pad = { l: 72, r: 34, t: 22, b: 48 };
  const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;

  const sc = DATA.fast_slow_v22.scorecard.arms;
  const ev = DATA.fast_slow_v22.eval;
  const metaMap = ARM_META[STATE.lang];

  const dynTitles = zh ? {
    aime_unf:     "AIME 24/25 Unforced：门控三档 (90.6%) 与两档切换 (88.9%) 包揽前二，同时比全程 72L 快 1.58×–1.66×",
    aime_bud:     "AIME 24/25 Budgeted：两档切换 72→40L (93.3%) 排全场第一，门控三档追平原版并省时近四成",
    macro_acc:    "8 套件全局 Total：两档切换 (81.5%) 反超全程慢档 72L 并统计打平原版 40L (p = 1.00)",
    unforced_acc: "8 套件全局 Unforced：两档切换 (78.8%) 与门控三档 (78.8%) 均高于全程慢档 72L"
  } : {
    aime_unf:     "AIME 24/25 Unforced: Gated 3-Gear (90.6%) & 2-Gear (88.9%) Rank #1 & #2 at 1.58×–1.66× Speedup Over 72L",
    aime_bud:     "AIME 24/25 Budgeted: Fast-Slow 2-Gear (93.3%) Ranks #1 Overall; Gated 3-Gear Ties Stock 40L at -39.9% Time vs 72L",
    macro_acc:    "8-Suite Total: Fast-Slow 2-Gear (81.5%) Beats Uniform 72L & Statistically Ties Stock 40L (p = 1.00)",
    unforced_acc: "8-Suite Unforced: Both 2-Gear (78.8%) & Gated 3-Gear (78.8%) Exceed Uniform Slow 72L"
  };
  const titleEl = document.getElementById("fig3-dyn-title");
  if (titleEl) titleEl.textContent = dynTitles[yMode];

  const getY = (a) => {
    if (yMode === "aime_unf") return (ev[a].aime_2024.unforced_acc + ev[a].aime_2025.unforced_acc) / 2;
    if (yMode === "aime_bud") return (ev[a].aime_2024.acc + ev[a].aime_2025.acc) / 2;
    if (yMode === "macro_acc") return sc[a].macro_acc_pct;
    return sc[a].macro_unforced_acc_pct;
  };

  const mainArms = (yMode === "aime_unf" || yMode === "aime_bud")
    ? ["fast_slow_gated_w2048", "fast_slow_t3_t1", "fast_slow_unified_k10", "v22_t3", "stock_t1", "stock_low_t1"]
    : ["fast_slow_gated_w2048", "fast_slow_t3_t1", "fast_slow_unified_k10", "v22_t3", "fast_coda6_t1", "stock_t1", "stock_low_t1"];

  const pts = mainArms.map(a => ({
    arm: a,
    meta: metaMap[a],
    wall: sc[a].total_wall_sec,
    y: getY(a)
  }));

  const xMinWall = 3800, xMaxWall = 1360;
  const xOf = (wall) => pad.l + ((xMinWall - wall) / (xMinWall - xMaxWall)) * pw;
  const ys = pts.map(p => p.y);
  const yLo = Math.floor(Math.min(...ys) - 2.3);
  const yHi = Math.ceil(Math.max(...ys) + 2.2);
  const yOf = (v) => pad.t + (1 - (v - yLo) / (yHi - yLo)) * ph;

  pts.forEach(p => { p.px = xOf(p.wall); p.py = yOf(p.y); });

  const svgNS = "http://www.w3.org/2000/svg";
  const container = document.getElementById("fig3-scatter");
  let svg = `<svg class="clean-svg" viewBox="0 0 ${W} ${H}" role="img" data-scatter="1" aria-label="Speed vs Accuracy Frontier">`;

  for (let i = 0; i <= 5; i++) {
    const v = yLo + (i / 5) * (yHi - yLo);
    const y = yOf(v);
    svg += `<line x1="${pad.l}" y1="${y.toFixed(1)}" x2="${W - pad.r}" y2="${y.toFixed(1)}" stroke="#E6EBF1" />`;
    svg += `<text x="${pad.l - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11.3" font-family="SF Mono, monospace" fill="#7A8288">${v.toFixed(1)}%</text>`;
  }
  for (const wv of [3600, 3200, 2800, 2400, 2000, 1600]) {
    const x = xOf(wv);
    svg += `<line x1="${x.toFixed(1)}" y1="${pad.t}" x2="${x.toFixed(1)}" y2="${pad.t + ph}" stroke="#F0F4F8" />`;
    svg += `<text x="${x.toFixed(1)}" y="${pad.t + ph + 20}" text-anchor="middle" font-size="11.3" font-family="SF Mono, monospace" fill="#7A8288">${wv}s</text>`;
  }
  svg += `<text x="${pad.l + pw / 2}" y="${H - 7}" text-anchor="middle" font-size="11.8" fill="#494E52">${
    zh ? "单卡跑完全部 8 套件总墙钟耗时（越靠右越快 →）"
       : "Total 1-GPU Wall-Clock Across All 8 Suites (Faster to the Right →)"
  }</text>`;

  const yTitles = zh ? {
    aime_unf:     "AIME 24/25 Unforced 均值 (%)",
    aime_bud:     "AIME 24/25 Budgeted 均值 (%)",
    macro_acc:    "8 套件 Total 准确率 (%)",
    unforced_acc: "8 套件 Unforced 准确率 (%)"
  } : {
    aime_unf:     "AIME 24/25 Unforced Mean (%)",
    aime_bud:     "AIME 24/25 Budgeted Mean (%)",
    macro_acc:    "8-Suite Budgeted Acc (%)",
    unforced_acc: "8-Suite Unforced Acc (%)"
  };
  svg += `<text x="14" y="${pad.t + ph / 2}" transform="rotate(-90 14 ${pad.t + ph / 2})" text-anchor="middle" font-size="11.8" fill="#494E52">${yTitles[yMode]}</text>`;

  const pT3 = pts.find(p => p.arm === "v22_t3");
  const pFS = pts.find(p => p.arm === (yMode === "aime_unf" ? "fast_slow_gated_w2048" : "fast_slow_t3_t1"));
  if (pT3 && pFS) {
    svg += `<line x1="${(pT3.px + 10).toFixed(1)}" y1="${pT3.py.toFixed(1)}" x2="${(pFS.px - 12).toFixed(1)}" y2="${pFS.py.toFixed(1)}" stroke="#CA6F6F" stroke-width="1.5" stroke-dasharray="5 4" />`;
  }

  const k10y = getY("fast_k10_t1");
  const c6y = getY("fast_coda6_t1");
  const noteText = (yMode === "aime_unf" || yMode === "aime_bud")
    ? (zh ? `↘ 低分纯快对照：跳6层 = ${c6y.toFixed(1)}% (2200s) · 跳10层 = ${k10y.toFixed(1)}% (2527s)`
          : `↘ Off-axis Pure-Fast: Skip-6 = ${c6y.toFixed(1)}% (2200s) · Skip-10 = ${k10y.toFixed(1)}% (2527s)`)
    : (zh ? `↘ 低分纯快对照 跳10层：准确率 ${k10y.toFixed(1)}%，耗时 2527s（单步 3000 tok/s 最快，被思考膨胀拖慢）`
          : `↘ Off-axis Skip-10: ${k10y.toFixed(1)}% acc, 2527s (peak 3000 tok/s decode, slowed by CoT bloat)`);

  svg += `<rect id="fig3-note-rect" x="${pad.l + 10}" y="${pad.t + ph - 34}" width="420" height="25" rx="5" fill="#F4F6F9" stroke="#E6EBF1" />`;
  svg += `<text id="fig3-note-text" x="${pad.l + 19}" y="${pad.t + ph - 18}" font-size="11.2" fill="#526B85">${noteText}</text>`;

  svg += `<g id="fig3-leaders"></g>`;
  for (const p of pts) {
    const isHero = p.meta.group === "fs";
    const r = isHero ? 6.8 : 5.6;
    if (isHero) {
      svg += `<circle cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="${r + 4}" fill="rgba(202,111,111,0.16)" />`;
    }
    svg += `<circle cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="${r}" fill="${p.meta.color}" stroke="#FFFFFF" stroke-width="1.8" />`;
  }
  svg += `<g id="fig3-labels"></g></svg>`;
  container.innerHTML = svg;

  const svgEl = container.querySelector("svg");
  const noteTextEl = svgEl.querySelector("#fig3-note-text");
  const noteRectEl = svgEl.querySelector("#fig3-note-rect");
  const noteW = Math.ceil(noteTextEl.getBBox().width + 20);
  noteRectEl.setAttribute("width", String(noteW));

  const labelsG = svgEl.querySelector("#fig3-labels");
  const leadersG = svgEl.querySelector("#fig3-leaders");

  const candidates = [];
  for (const dy of [-14, 20, -34, 38, -56, 58, -78, 78, -100, 100, -120, 120]) {
    candidates.push({ dx: -14, dy, anchor: "end" });
    candidates.push({ dx: 14,  dy, anchor: "start" });
    candidates.push({ dx: -48, dy, anchor: "end" });
    candidates.push({ dx: 48,  dy, anchor: "start" });
    candidates.push({ dx: -92, dy, anchor: "end" });
  }
  candidates.push({ dx: 0, dy: -22, anchor: "middle" });
  candidates.push({ dx: 0, dy: 28,  anchor: "middle" });

  const placedBoxes = [
    { x1: pad.l + 8, y1: pad.t + ph - 38, x2: pad.l + 14 + noteW, y2: pad.t + ph - 6 }
  ];
  const boxesOverlap = (a, b, m = 7) => !(
    a.x2 + m < b.x1 || a.x1 - m > b.x2 || a.y2 + m < b.y1 || a.y1 - m > b.y2
  );

  const ordered = [...pts].sort((a, b) => {
    const minDist = (p) => Math.min(...pts.filter(q => q !== p).map(q => Math.hypot(p.px - q.px, p.py - q.py)));
    return minDist(a) - minDist(b);
  });

  for (const p of ordered) {
    const labelStr = `${p.meta.short} (${p.y.toFixed(1)}%, ${Math.round(p.wall)}s)`;
    const tEl = document.createElementNS(svgNS, "text");
    tEl.setAttribute("font-size", "11.6");
    tEl.setAttribute("font-weight", p.meta.group === "fs" ? "650" : "500");
    tEl.setAttribute("fill", p.meta.group === "fs" ? "#965C66" : "#23282D");
    tEl.setAttribute("style", "paint-order: stroke; stroke: #FFFFFF; stroke-width: 4px; stroke-linejoin: round;");
    tEl.textContent = labelStr;
    labelsG.appendChild(tEl);

    const rawBB = tEl.getBBox();
    const tw = rawBB.width, th = rawBB.height;

    let best = null, bestPen = 1e12;
    for (const c of candidates) {
      const tx = p.px + c.dx;
      const ty = p.py + c.dy;
      let x1 = tx;
      if (c.anchor === "end") x1 = tx - tw;
      else if (c.anchor === "middle") x1 = tx - tw / 2;
      const box = { x1, y1: ty - th + 3, x2: x1 + tw, y2: ty + 3 };

      let pen = 0;
      if (box.x1 < pad.l + 6 || box.x2 > W - pad.r - 4 || box.y1 < pad.t + 2 || box.y2 > pad.t + ph - 6) pen += 100000;
      for (const q of pts) {
        if (boxesOverlap(box, { x1: q.px - 10, y1: q.py - 10, x2: q.px + 10, y2: q.py + 10 }, 3)) pen += 20000;
      }
      for (const ob of placedBoxes) {
        if (boxesOverlap(box, ob, 7)) pen += 20000;
      }
      if (pT3 && pFS) {
        for (let t = 0.08; t <= 0.92; t += 0.07) {
          const sx = pT3.px + t * (pFS.px - pT3.px);
          const sy = pT3.py + t * (pFS.py - pT3.py);
          if (sx >= box.x1 - 4 && sx <= box.x2 + 4 && sy >= box.y1 - 4 && sy <= box.y2 + 4) {
            pen += 4500;
            break;
          }
        }
      }
      pen += Math.hypot(c.dx, c.dy) * 0.42;
      if (pen < bestPen) {
        bestPen = pen;
        best = { tx, ty, anchor: c.anchor, box, dist: Math.hypot(c.dx, c.dy) };
      }
    }

    tEl.setAttribute("x", best.tx.toFixed(1));
    tEl.setAttribute("y", best.ty.toFixed(1));
    tEl.setAttribute("text-anchor", best.anchor);
    placedBoxes.push(best.box);

    if (best.dist > 22) {
      const lx = best.anchor === "end" ? best.box.x2 + 3 : (best.anchor === "start" ? best.box.x1 - 3 : (best.box.x1 + best.box.x2) / 2);
      const ly = (best.box.y1 + best.box.y2) / 2;
      const lineEl = document.createElementNS(svgNS, "line");
      lineEl.setAttribute("x1", p.px.toFixed(1));
      lineEl.setAttribute("y1", p.py.toFixed(1));
      lineEl.setAttribute("x2", lx.toFixed(1));
      lineEl.setAttribute("y2", ly.toFixed(1));
      lineEl.setAttribute("stroke", "#CBD5E1");
      lineEl.setAttribute("stroke-width", "1");
      leadersG.appendChild(lineEl);
    }
  }
}

/* ---------- Summary Table: Fast-Slow Trio First, Baselines & Pure-Fast Next ---------- */
function renderSummaryScorecard() {
  const zh = STATE.lang === "zh";
  const metaMap = ARM_META[STATE.lang];
  const sc = DATA.fast_slow_v22.scorecard.arms;
  const ev = DATA.fast_slow_v22.eval;

  const rows = [
    {
      arm: "fast_slow_gated_w2048", cls: "highlight-rose", bold: true,
      wallNote: zh ? "比72L快 1.66×" : "1.66× vs 72L",
      takeaway: zh ? "级联最快；AIME 24 & 25 Unforced 准确率双第 1" : "Fastest cascade; #1 Unforced on AIME 24 & 25"
    },
    {
      arm: "fast_slow_t3_t1", cls: "highlight-rose", bold: true,
      wallNote: zh ? "比72L快 1.58×" : "1.58× vs 72L",
      takeaway: zh ? "零新权重；AIME-24 总分 (95.6%) 与 LCB Unforced 第 1，微超 72L" : "0 new weights; #1 AIME-24 (95.6%) & LCB Unforced"
    },
    {
      arm: "fast_slow_unified_k10", cls: "",
      wallNote: zh ? "比72L快 1.61×" : "1.61× vs 72L",
      takeaway: zh ? "BFCL 工具调用 92.5% 第 1，无思考膨胀；跳 10 层写码略掉点" : "#1 BFCL (92.5%), no math bloat; slight code drop"
    },
    {
      arm: "stock_t1", cls: "highlight-base group-sep",
      wallNote: zh ? "常档基准" : "stock ref",
      takeaway: zh ? "不跳不循环原版 40L；速度最快，规划与奥数上限固定" : "Unlooped 40L reference; fastest overall, fixed ceiling"
    },
    {
      arm: "stock_low_t1", cls: "",
      wallNote: zh ? "低推理对照" : "low effort",
      takeaway: zh ? "提示词压短思考，配对准确率显著下降 (p=0.041)" : "Short-prompt control; loses accuracy (p=0.041)"
    },
    {
      arm: "v22_t3", cls: "",
      wallNote: zh ? "慢档基准 (1.95×)" : "72L ref (1.95×)",
      takeaway: zh ? "规划 100% 且篇幅减半，但长尾让总耗时翻倍" : "100% Planner (-55% CoT), yet 1.95× slower overall"
    },
    {
      arm: "fast_coda6_t1", cls: "group-sep",
      wallNote: zh ? "吞吐 +7.7%" : "+7.7% tok/s",
      takeaway: zh ? "单步变快，但思考期跳专家引发奥数 CoT 膨胀 1.65×" : "Faster decode, mid-think skip bloats math 1.65×"
    },
    {
      arm: "fast_k10_t1", cls: "",
      wallNote: zh ? "吞吐 +17.6%" : "+17.6% tok/s",
      takeaway: zh ? "单步 3,000 tok/s 最快，但 CoT 暴涨 2.23× 反致总时变慢" : "3,000 tok/s peak, 2.23× CoT bloat slows runtime"
    }
  ];

  let html = `<table class="data-table"><thead><tr>
    <th>${zh ? "方案" : "Method"}</th>
    <th class="num">${zh ? "等效层" : "Depth"}</th>
    <th class="num">${zh ? "AIME 24/25 Unforced" : "AIME 24/25 Unforced"}</th>
    <th class="num">${zh ? "8 套件 Total (Unforced)" : "8-Suite Total (Unforced)"}</th>
    <th class="num">${zh ? "单卡总耗时" : "1-GPU Time"}</th>
    <th>${zh ? "核心结果" : "Key Result"}</th>
  </tr></thead><tbody>`;

  for (const r of rows) {
    const m = metaMap[r.arm];
    const s = sc[r.arm];
    const a24 = ev[r.arm].aime_2024.unforced_acc.toFixed(1);
    const a25 = ev[r.arm].aime_2025.unforced_acc.toFixed(1);
    const accCell = r.bold
      ? `<strong>${s.macro_acc_pct.toFixed(1)}%</strong> (${s.macro_unforced_acc_pct.toFixed(1)}%)`
      : `${s.macro_acc_pct.toFixed(1)}% (${s.macro_unforced_acc_pct.toFixed(1)}%)`;
    const aimeCell = r.arm === "fast_slow_gated_w2048"
      ? `<strong>${a24}% / ${a25}%</strong>`
      : `${a24}% / ${a25}%`;
    const wallStr = `${Math.round(s.total_wall_sec).toLocaleString()}s`;
    html += `<tr class="${r.cls}">
      <td><strong>${m.name}</strong> <span class="badge ${m.bcls}">${m.badge}</span></td>
      <td class="num">${s.token_weighted_effective_layers.toFixed(1)}L</td>
      <td class="num">${aimeCell}</td>
      <td class="num">${accCell}</td>
      <td class="num">${r.bold ? `<strong>${wallStr}</strong>` : wallStr}<span class="cell-sub">${r.wallNote} · ${Math.round(s.overall_tok_per_sec)} tok/s</span></td>
      <td>${r.takeaway}</td>
    </tr>`;
  }
  html += `</tbody></table>`;
  document.getElementById("summary-scorecard-wrap").innerHTML = html;
}

/* ---------- FIGURE 4: Per-Token Speedup vs Self-Doubt CoT Bloat ---------- */
function renderFig4Bloat() {
  const zh = STATE.lang === "zh";
  const suite = STATE.bloatSuite;
  const metaMap = ARM_META[STATE.lang];
  const arms = ["fast_slow_gated_w2048", "fast_slow_t3_t1", "stock_t1", "v22_t3", "fast_coda6_t1", "fast_k10_t1"];
  const rows = arms.map(a => ({ meta: metaMap[a], m: DATA.fast_slow_v22.eval[a][suite] }));
  const maxTps = Math.max(...rows.map(r => r.m.tok_s)) * 1.05;
  const maxThink = Math.max(...rows.map(r => r.m.think_mean)) * 1.05;
  const baseThink = DATA.fast_slow_v22.eval.stock_t1[suite].think_mean;

  let html = `
    <div class="bloat-grid head">
      <div>${zh ? "方案" : "Method"}</div>
      <div>${zh ? "每秒吐字速度 (tok/s · 越长越快)" : "Decode Speed (tok/s · longer = faster)"}</div>
      <div>${zh ? "平均思考长度 (红条 = 膨胀)" : "Mean Think Tokens (rose = CoT bloat)"}</div>
      <div>${zh ? "Unforced 准确率 & 耗时" : "Unforced Acc & Time"}</div>
    </div>`;

  for (const r of rows) {
    const pTps = (r.m.tok_s / maxTps) * 100;
    const pTh = (r.m.think_mean / maxThink) * 100;
    const pAcc = r.m.unforced_acc;
    const isBloated = r.m.think_mean > baseThink * 1.25;
    html += `
      <div class="bloat-grid">
        <div class="hbar-name">${r.meta.name}</div>
        <div class="mini-bar-wrap">
          <div class="mini-track"><div class="mini-fill" style="width:${pTps.toFixed(1)}%; background:#5A7FAE;"></div></div>
          <span class="mini-num">${Math.round(r.m.tok_s).toLocaleString()} t/s</span>
        </div>
        <div class="mini-bar-wrap">
          <div class="mini-track"><div class="mini-fill" style="width:${pTh.toFixed(1)}%; background:${isBloated ? '#CA6F6F' : '#AAA1C2'};"></div></div>
          <span class="mini-num">${Math.round(r.m.think_mean).toLocaleString()}</span>
        </div>
        <div class="mini-bar-wrap">
          <div class="mini-track"><div class="mini-fill" style="width:${pAcc.toFixed(1)}%; background:${r.meta.color};"></div></div>
          <span class="mini-num" style="width:106px;"><strong>${pAcc.toFixed(1)}%</strong> · ${Math.round(r.m.wall_sec)}s</span>
        </div>
      </div>`;
  }
  document.getElementById("fig4-bloat").innerHTML = html;
}

/* ---------- Appendix Interactive Explorer & Full Ledgers ---------- */
function renderAppendixSuite() {
  const zh = STATE.lang === "zh";
  const suite = STATE.expSuite;
  const metric = STATE.expMetric;
  const metaMap = ARM_META[STATE.lang];
  const el = document.getElementById("fig-suite-bars");
  if (!el) return;
  const arms = [
    "fast_slow_gated_w2048", "fast_slow_t3_t1", "fast_slow_unified_k10",
    "stock_t1", "stock_low_t1", "v22_t3", "fast_coda6_t1", "fast_k10_t1"
  ];
  const baseVal = DATA.fast_slow_v22.eval.stock_t1[suite][metric];
  const vals = arms.map(a => DATA.fast_slow_v22.eval[a][suite][metric]);
  const maxVal = Math.max(...vals, baseVal, 1) * 1.08;
  const refPct = (baseVal / maxVal) * 100;
  const refWord = zh ? "原版" : "stock";

  el.innerHTML = arms.map(a => {
    const m = metaMap[a];
    const sObj = DATA.fast_slow_v22.eval[a][suite];
    const v = sObj[metric];
    const pct = Math.max(0.6, (v / maxVal) * 100);
    let valStr = "", delta = "";
    if (metric === "acc" || metric === "unforced_acc") {
      valStr = `${v.toFixed(2)}%`;
      if (a === "stock_t1") delta = `<span class="delta-pill delta-neu">${refWord}</span>`;
      else {
        const d = v - baseVal;
        delta = `<span class="delta-pill ${d >= -0.05 ? "delta-pos" : "delta-neg"}">${d >= 0 ? "+" : ""}${d.toFixed(2)} pp</span>`;
      }
    } else if (metric === "wall_sec") {
      valStr = `${v.toFixed(1)}s`;
      if (a === "stock_t1") delta = `<span class="delta-pill delta-neu">${refWord}</span>`;
      else {
        const d = ((v / Math.max(baseVal, 0.1)) - 1) * 100;
        delta = `<span class="delta-pill ${d <= 5 ? "delta-pos" : "delta-neg"}">${d >= 0 ? "+" : ""}${d.toFixed(0)}%</span>`;
      }
    } else if (metric === "think_mean") {
      valStr = `${Math.round(v).toLocaleString()} tok`;
    } else {
      valStr = `${Math.round(v).toLocaleString()} tok/s`;
    }
    return `
      <div class="hbar-row">
        <div class="hbar-name">${m.name}<span class="hbar-tag">${m.sub}</span></div>
        <div class="hbar-track">
          <div class="hbar-fill" style="width:${pct.toFixed(2)}%; background:${m.color};"></div>
          ${baseVal > 0 ? `<div class="hbar-refline" style="left:${refPct.toFixed(2)}%;"></div>` : ""}
        </div>
        <div class="hbar-val">${valStr}${delta}</div>
      </div>`;
  }).join("");
}

function renderLedgers() {
  const zh = STATE.lang === "zh";
  const metaMap = ARM_META[STATE.lang];
  const suites = SUITES_I18N[STATE.lang];
  const fsArms = ["fast_slow_gated_w2048", "fast_slow_t3_t1", "fast_slow_unified_k10", "stock_t1", "stock_low_t1", "v22_t3", "fast_coda6_t1", "fast_k10_t1"];
  const sc = DATA.fast_slow_v22.scorecard.arms;
  const ev = DATA.fast_slow_v22.eval;

  let t1 = `<table class="data-table compact"><thead><tr><th>${zh ? "评测集 (Total / 下行 Unforced)" : "Suite (Budgeted / Unforced)"}</th>` +
    fsArms.map(a => `<th class="num">${metaMap[a].col}</th>`).join("") +
    `</tr></thead><tbody>`;
  for (const [sk, sLabel] of suites) {
    t1 += `<tr><td><strong>${sLabel}</strong></td>` +
      fsArms.map(a => `<td class="num">${ev[a][sk].acc.toFixed(2)}%<span class="cell-sub">(${ev[a][sk].unforced_acc.toFixed(2)}%)</span></td>`).join("") +
      `</tr>`;
  }
  t1 += `<tr class="highlight-rose"><td><strong>${zh ? "8 套件 Total 宏平均" : "Macro Budgeted Acc"}</strong></td>` +
    fsArms.map(a => `<td class="num"><strong>${sc[a].macro_acc_pct.toFixed(2)}%</strong></td>`).join("") + `</tr>`;
  t1 += `<tr><td><strong>${zh ? "8 套件 Unforced 宏平均" : "Macro Unforced Acc"}</strong></td>` +
    fsArms.map(a => `<td class="num">${sc[a].macro_unforced_acc_pct.toFixed(2)}%</td>`).join("") + `</tr>`;
  t1 += `<tr><td><strong>${zh ? "加权等效层深" : "Effective Depth"}</strong></td>` +
    fsArms.map(a => `<td class="num">${sc[a].token_weighted_effective_layers.toFixed(1)}L</td>`).join("") + `</tr>`;
  t1 += `</tbody></table>`;
  document.getElementById("ledger-fs-main").innerHTML = t1;

  let tw = `<table class="data-table compact"><thead><tr><th>${zh ? "单套耗时 (s) / 均思考 tok" : "Wall (s) / Think Tok"}</th>` +
    fsArms.map(a => `<th class="num">${metaMap[a].col}</th>`).join("") +
    `</tr></thead><tbody>`;
  for (const [sk, sLabel] of suites) {
    tw += `<tr><td><strong>${sLabel}</strong></td>` +
      fsArms.map(a => `<td class="num">${ev[a][sk].wall_sec.toFixed(1)}s<span class="cell-sub">${Math.round(ev[a][sk].think_mean).toLocaleString()}</span></td>`).join("") +
      `</tr>`;
  }
  tw += `<tr class="highlight-base"><td><strong>${zh ? "单卡总墙钟耗时" : "Total 1-GPU Wall-Clock"}</strong></td>` +
    fsArms.map(a => `<td class="num"><strong>${Math.round(sc[a].total_wall_sec).toLocaleString()}s</strong></td>`).join("") + `</tr>`;
  tw += `<tr><td><strong>${zh ? "单卡平均吞吐 (tok/s)" : "Mean Throughput (tok/s)"}</strong></td>` +
    fsArms.map(a => `<td class="num">${sc[a].overall_tok_per_sec.toFixed(1)}</td>`).join("") + `</tr>`;
  tw += `</tbody></table>`;
  document.getElementById("ledger-fs-wall").innerHTML = tw;

  const pc = DATA.fast_slow_v22.scorecard.paired_comparisons;
  const pairs = zh ? [
    ["fast_slow_t3_t1_vs_v22_t3",            "两档切换 vs 全程慢档 72L",     "省时 36.6%，Unforced 净胜 +7 题"],
    ["fast_slow_t3_t1_vs_stock_t1",          "两档切换 vs 常档基线 40L",     "p = 1.0000 统计完全打平"],
    ["fast_slow_t3_t1_vs_stock_low_t1",      "两档切换 vs 低推理基线 40L",   "净胜 +17 题 (p = 0.0568)"],
    ["fast_slow_gated_w2048_vs_v22_t3",      "门控三档 vs 全程慢档 72L",     "Unforced 持平 (p = 0.51)，省时 39.9%"],
    ["fast_slow_gated_w2048_vs_stock_t1",    "门控三档 vs 常档基线 40L",     "Unforced p = 0.12；奥数第 1，差距在 BFCL"],
    ["v22_t3_vs_stock_t1",                   "全程慢档 72L vs 常档基线 40L", "33 胜 33 负，但墙钟慢 1.95×"],
    ["fast_coda6_t1_vs_stock_t1",            "纯快跳 6 层 vs 常档基线 40L",  "思考期跳专家导致显著掉点"],
    ["fast_k10_t1_vs_stock_t1",              "纯快跳 10 层 vs 常档基线 40L", "吞吐 +17.6%，被思考链膨胀拖累"]
  ] : [
    ["fast_slow_t3_t1_vs_v22_t3",            "2-Gear vs Base Slow 72L",  "-36.6% runtime, +7 net Unforced wins"],
    ["fast_slow_t3_t1_vs_stock_t1",          "2-Gear vs Base 40L",       "p = 1.0000 exact statistical tie"],
    ["fast_slow_t3_t1_vs_stock_low_t1",      "2-Gear vs Base 40L-Low",   "+17 net wins (p = 0.0568)"],
    ["fast_slow_gated_w2048_vs_v22_t3",      "Gated 3-Gear vs Slow 72L", "Unforced tie (p = 0.51) at -39.9% runtime"],
    ["fast_slow_gated_w2048_vs_stock_t1",    "Gated 3-Gear vs Base 40L", "Unforced p = 0.12; #1 AIME, gap on BFCL"],
    ["v22_t3_vs_stock_t1",                   "Base Slow 72L vs Base 40L","33W / 33L tie at 1.95× higher latency"],
    ["fast_coda6_t1_vs_stock_t1",            "Fast Skip-6 vs Base 40L",  "Mid-think skipping hurts accuracy"],
    ["fast_k10_t1_vs_stock_t1",              "Fast Skip-10 vs Base 40L", "+17.6% tok/s, degraded by CoT bloat"]
  ];
  let tp = `<table class="data-table"><thead><tr><th>${zh ? "配对比较 (861 次采样)" : "Paired Comparison (861 Rollouts)"}</th><th class="num">${zh ? "Total 胜/负" : "Bud. W/L"}</th><th class="num">p</th><th class="num">${zh ? "Unforced 胜/负" : "Unf. W/L"}</th><th class="num">p</th><th>${zh ? "说明" : "Note"}</th></tr></thead><tbody>`;
  for (const [pk, label, note] of pairs) {
    if (!pc[pk]) continue;
    const r = pc[pk];
    tp += `<tr><td><strong>${label}</strong></td><td class="num">+${r.budgeted_wl[0]}/-${r.budgeted_wl[1]}</td><td class="num">${r.budgeted_p.toFixed(4)}</td><td class="num">+${r.unforced_wl[0]}/-${r.unforced_wl[1]}</td><td class="num">${r.unforced_p.toFixed(4)}</td><td>${note}</td></tr>`;
  }
  tp += `</tbody></table>`;
  document.getElementById("ledger-fs-paired").innerHTML = tp;

  const runs = DATA.fast_slow_v22.runs;
  const runOrder = [
    ["fs_cg_coda6",      zh ? "静态跳 6 层 + 补偿器" : "Static Skip-6 + Comp"],
    ["fs_cg_k10",        zh ? "静态跳 10 层 + 补偿器" : "Static Skip-10 + Comp"],
    ["fs_cg_k10_nocomp", zh ? "静态跳 10 层 · 无补偿" : "Static Skip-10 No-Comp"],
    ["fs_cg_k14",        zh ? "静态跳 14 层 + 补偿器" : "Static Skip-14 + Comp"],
    ["fs_dyn_r25_50",    zh ? "逐 Token 动态 (25%/50%)" : "Token-Dynamic (25%/50%)"],
    ["fs_dyn_r40_65",    zh ? "逐 Token 动态 (40%/65%)" : "Token-Dynamic (40%/65%)"]
  ];
  const steps = [0, 30, 60, 90, 120, 150, 180];
  let tr = `<table class="data-table compact"><thead><tr><th>${zh ? "训练臂 (val KL)" : "Arm (val KL)"}</th>` +
    steps.map(s => `<th class="num">S${s}</th>`).join("") +
    `<th class="num">${zh ? "活跃(思/答)" : "Act(T/A)"}</th><th class="num">LoopSep</th></tr></thead><tbody>`;
  for (const [rk, rName] of runOrder) {
    const arr = runs[rk] || [];
    const byStep = {};
    arr.forEach(x => { byStep[x.step] = x; });
    const last = byStep[180] || arr[arr.length - 1] || {};
    tr += `<tr class="${rk.startsWith('fs_dyn_r25') || rk === 'fs_cg_coda6' ? 'highlight-rose' : ''}"><td><strong>${rName}</strong><span class="cell-sub"><code>${rk}</code></span></td>` +
      steps.map(s => `<td class="num">${byStep[s] ? byStep[s].val_kl.toFixed(4) : "—"}</td>`).join("") +
      `<td class="num">${(last.val_act_think*100).toFixed(1)}%/${(last.val_act_ans*100).toFixed(1)}%</td>` +
      `<td class="num">+${(last.val_loop_sep || 0).toFixed(4)}</td></tr>`;
  }
  tr += `</tbody></table>`;
  document.getElementById("ledger-train-table").innerHTML = tr;
}



    function applyLanguage(lang, updateUrl = false) {
      STATE.lang = (lang === "en") ? "en" : "zh";
      const dict = I18N[STATE.lang];
      const staticLead = document.getElementById("fs-static-lead");
      if (staticLead) staticLead.style.display = "none";

      if (updateUrl && window.history && window.history.replaceState) {
        const url = new URL(window.location.href);
        if (STATE.lang === "en") url.searchParams.set("lang", "en");
        else url.searchParams.delete("lang");
        window.history.replaceState({}, "", url.toString());
      }

      root.querySelectorAll("#fs-lang-switch .lang-btn").forEach(b => {
        const on = b.getAttribute("data-lang") === STATE.lang;
        b.classList.toggle("active", on);
        b.setAttribute("aria-pressed", String(on));
      });

      document.getElementById("fs-nav-links").innerHTML = [
        ["#fs-story", dict.nav.story],
        ["#fs-sec-design", dict.nav.design],
        ["#fs-sec-methods", dict.nav.methods],
        ["#fs-sec-train", dict.nav.train],
        ["#fs-sec-results", dict.nav.results],
        ["#fs-drawer-explorer", dict.nav.appendix],
      ].map(([h, t]) => `<a href="${h}">${t}</a>`).join("");

      const h = dict.hero;
      document.getElementById("fs-hero-meta").innerHTML = `
        <div class="fs-kicker">${h.kicker}</div>
        <div class="fs-subtitle">${h.subtitle}</div>
        <div class="fs-byline">${h.byline}</div>
        ${h.repo_html ? `<div class="repo-banner">${h.repo_html}</div>` : ""}
      `;

      const remap = (html) => html
        .replace(/id="story"/g, 'id="fs-story"')
        .replace(/id="drawer-explorer"/g, 'id="fs-drawer-explorer"');

      document.getElementById("fs-story-mount").innerHTML = remap(dict.story_html);
      document.getElementById("fs-sec-design").innerHTML = remap(dict.design_html);
      document.getElementById("fs-sec-methods").innerHTML = remap(dict.methods_html);
      document.getElementById("fs-sec-train").innerHTML = remap(dict.train_eval_html);
      document.getElementById("fs-sec-results").innerHTML = remap(dict.results_html);
      document.getElementById("fs-sec-appendix").innerHTML = remap(dict.closing_html);
      document.getElementById("fs-page-footer").innerHTML = `<span>${dict.footer_left}</span><span>${dict.footer_right}</span>`;

      const sel = document.getElementById("suite-selector");
      sel.innerHTML = SUITES_I18N[STATE.lang].map(([k, lbl]) =>
        `<option value="${k}" ${k === STATE.expSuite ? "selected" : ""}>${lbl}</option>`
      ).join("");

      const syncActive = (wrapId, attr, val) => {
        const w = document.getElementById(wrapId);
        if (!w) return;
        w.querySelectorAll(".seg-btn").forEach(b => b.classList.toggle("active", b.getAttribute(attr) === val));
      };
      syncActive("share-arm-tabs", "data-share-arm", STATE.shareArm);
      syncActive("fs-frontier-tabs", "data-fy", STATE.frontierY);
      syncActive("bloat-suite-tabs", "data-bs", STATE.bloatSuite);
      syncActive("suite-metric-tabs", "data-sm", STATE.expMetric);

      root.querySelectorAll("#ledger-tabs .tab-btn").forEach(b => {
        b.classList.toggle("active", b.getAttribute("data-tab") === STATE.activeTab);
      });
      root.querySelectorAll("#fs-sec-appendix .tab-pane").forEach(p => {
        p.classList.toggle("active", p.id === STATE.activeTab);
      });

      renderFig1Arch();
      renderFig2Sensitivity();
      renderShareBars();
      renderFig3Scatter();
      renderSummaryScorecard();
      renderFig4Bloat();
      renderAppendixSuite();
      renderLedgers();

      root.querySelectorAll('.fs-navlinks a[href="#fs-drawer-explorer"]').forEach(a => {
        a.addEventListener("click", () => {
          const dr = document.getElementById("fs-drawer-explorer");
          if (dr) dr.open = true;
        });
      });

      const bindSeg = (groupId, attr, cb) => {
        const wrap = document.getElementById(groupId);
        if (!wrap) return;
        wrap.addEventListener("click", (e) => {
          const btn = e.target.closest(".seg-btn");
          if (!btn) return;
          wrap.querySelectorAll(".seg-btn").forEach(b => b.classList.remove("active"));
          btn.classList.add("active");
          cb(btn.getAttribute(attr));
        });
      };
      bindSeg("share-arm-tabs", "data-share-arm", (a) => { STATE.shareArm = a; renderShareBars(); });
      bindSeg("fs-frontier-tabs", "data-fy", (fy) => { STATE.frontierY = fy; renderFig3Scatter(); });
      bindSeg("bloat-suite-tabs", "data-bs", (bs) => { STATE.bloatSuite = bs; renderFig4Bloat(); });
      bindSeg("suite-metric-tabs", "data-sm", (sm) => { STATE.expMetric = sm; renderAppendixSuite(); });
      sel.addEventListener("change", (e) => { STATE.expSuite = e.target.value; renderAppendixSuite(); });

      document.getElementById("ledger-tabs").addEventListener("click", (e) => {
        const btn = e.target.closest(".tab-btn");
        if (!btn) return;
        STATE.activeTab = btn.getAttribute("data-tab");
        root.querySelectorAll("#ledger-tabs .tab-btn").forEach(b => b.classList.toggle("active", b === btn));
        root.querySelectorAll("#fs-sec-appendix .tab-pane").forEach(p => p.classList.toggle("active", p.id === STATE.activeTab));
      });
    }

    const qp = new URLSearchParams(window.location.search).get("lang");
    const initLang = ((qp && qp.toLowerCase().startsWith("en")) || window.location.hash === "#en") ? "en" : "zh";
    document.getElementById("fs-lang-switch").addEventListener("click", (e) => {
      const btn = e.target.closest(".lang-btn");
      if (!btn) return;
      applyLanguage(btn.getAttribute("data-lang"), true);
    });
    applyLanguage(initLang, false);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootFsBlog);
  } else {
    bootFsBlog();
  }
  document.addEventListener("pjax:complete", bootFsBlog);
  window.addEventListener("pageshow", bootFsBlog);
})();
