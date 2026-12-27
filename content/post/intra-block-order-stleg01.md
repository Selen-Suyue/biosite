---
title: 'Does Intra-Block Order Matter in Block AttnRes?'
cover: imgs/stleg01-order-cover.webp
categories: ["journal"]
tags: ["Research"]
date: 2026-12-27T22:00:00+08:00
lastmod: 2026-12-27T22:00:00+08:00
draft: false
summary: 'Testing stleg01—a zero-extra-parameter Legendre-trend write rule for Block AttnRes—from 400-step sweeps (26/27 wins) to full 240 TPP scaling up to 54.4B tokens.'
---

{{< stleg_blog >}}

## 引子 {#question}

读完 [Attention Residuals（AttnRes）](#ref-1) 之后，一个很自然的问题一直挂在心里：`Full AttnRes` 允许每一层按输入相关性去读历史上所有子层的输出，效果很好，但随着网络加深，读槽数量和显存带宽开销线性膨胀；`Block AttnRes` 用了一个非常干脆的工程折中——把连续几层的子层输出直接加在一起，每个块只封存一个摘要向量 `S = ∑ xᵢ`，读的时候只看过去封存的块摘要和当前块的累加和。

这套做法在速度和显存上很划算，但几何上有一个肉眼可见的盲区：**加法满足交换律（`a + b = b + a`）。** 一旦把几层的输出加进同一个槽，谁写在前、谁写在后，前后子层是彼此强化还是彼此抵消，在块摘要里全被抹平了。直观上，当块长拉粗到 `4L`（8 个子层）甚至 `8L`（16 个子层）时，这种顺序信息丢失理应越来越痛。

于是我们设计了一个克制到极致的验证对象——**`stleg01`**（Streaming Legendre-Trend Block Residual）：**不增加一个可读槽位、不增加一个模型参数**，只在写回当前块摘要时顺手追踪一条一阶线性趋势，再用保范旋转把它折进原来的单个槽里。

> **先说诚实结论**：在 400 步全宽三种子复验里，`stleg01` 对 `Block AttnRes` 打出了 **26 / 27 胜**（平均 `ΔBPB = −0.0181`，8L 粗块最高领先 `−0.0392`），在缩宽 240 TPP 长日程代理里也双种子反超收尾。但当我们真的把全部 **3 × 3 全规模矩阵（154M–381M 参数、12.3B–54.4B tokens、2L/4L/8L）** 完整跑完 240 TPP 后，绝大多数早期优势收窄甚至消失：全量 BPB 仅 **2 / 9** 胜、11 项 CORE 仅 **3 / 9** 胜，同时即便写完融合算子仍需多花约 **4.8%** 训练吞吐。少数格子依然亮眼——尤其是最大规模 **`S2-2L`** 在 54.4B tokens 上以 `0.785397` BPB 略微反超了同格 `Block 2L` 与 `Full AttnRes`，且吞吐比 `Full` 快 52%。把完整过程和反证都摊开来，比只报那几个亮点更有价值。

## 一、零新增参数，怎么记住块内先后顺序？ {#method}

先看最简单的两步情形。假设当前块里依次产生两个子层输出 `a` 和 `b`：原生 `Block AttnRes` 只记录总量 `S = a + b`；如果我们顺手再记一个差值 `L = b − a`，总量和趋势就分开了——把 `a` 和 `b` 调换顺序，`S` 纹丝不动，`L` 却会立刻反号。

推广到块内第 `k` 个子层时，最干净的离散一阶趋势就是一阶离散 [Legendre 多项式](#ref-2) 投影：给第 `i` 个输出赋中心对称的线性权重 `2i − k − 1`（例如四个子层就是 `−3, −1, +1, +3`）。好看的地方在于，它根本不需要把历史子层全存下来重算，只要在块内维护两个同维向量，每过一个子层做两行在线递推：

- **累加和**：`Sₖ = Sₖ₋₁ + xₖ`
- **线性趋势**：`Lₖ = Lₖ₋₁ + (k − 1)xₖ − Sₖ₋₁`

不过，直接把 `Lₖ` 加回 `Sₖ` 会把数值尺度吹炸——随着 `k` 变大，`Lₖ` 的方差增长比 `Sₖ` 快得多，而且它和 `Sₖ` 本身并不正交，混在一起容易扰乱深层残差的范数分布。`stleg01` 用三步几何处理把这件事收得很稳：

1. **尺度归一**：乘上离散 Legendre 范数因子 `√(3 / (k² − 1))` 得到与 `Sₖ` 同量级的 `M`；
2. **Gram–Schmidt 去投影**：从 `M` 中扣掉沿 `Sₖ` 方向的分量，只留纯正交趋势 `R = M − β·Sₖ`；
3. **保范旋转写入**：用输入相关的有界标量门控 `s` 计算 `Yₖ = √(1 − η·s²)·Sₖ + s·R`，把趋势信息沿等范数圆弧「转」进当前块唯一的可见槽里。块封存时只保留最终 `Y`，扔掉内部状态。

为什么能做到**零新增参数**？因为在原生 `Block AttnRes` 里，网络最开头的第 0 个子层虽然也配了一根可学习读查询向量 `q₀`，但那一步历史上只有「词嵌入」这 1 个槽可读——对单个元素做 softmax 永远输出 `1`，`q₀` 原先是个彻底闲置的空参数。`stleg01` 直接复用这根零初始化的 `q₀` 来生成各层的门控方向 `p = √(512/d)·q₀`。这样不仅整网参数量与同格 `Block` 一字不差，而且在训练第 0 步（`q₀ = 0`）时门控恒为 0，前向激活与 logits 与原生 `Block AttnRes` 逐位一致。

@@mechanism@@

@@math@@

## 二、为什么训前代理看起来如此乐观？ {#proxy}

在把几万卡时的 240 TPP 正式矩阵全铺开之前，我们先跑了两套互不相同的预验：一套测**全宽、多随机种子、跨 9 格一致性**，另一套测**窄宽度下跑满完整 240 TPP 退火日程后的长期后劲**。从表面看，两套结果都相当振奋。

在**全宽 400 步三种子复验**（每步 262,144 tokens，共 104.9M tokens，覆盖全部 9 个 `规模 × 块长` 格子、共 27 对配对训练）中，`stleg01` 赢下了 **26 / 27** 组，只有 `S0-2L` 的一颗种子略微落后；9 格终点均值全部为负，平均 `ΔBPB = −0.01809`，而且块越粗赢面越夸张——`S0-8L` 领先 `−0.0260`、`S1-8L` 领先 `−0.0275`、`S2-8L` 更是拉开了 **`−0.0392` BPB**，几乎完美贴合「粗块最缺顺序信息」的理论直觉。

但其实在 400 步曲线内部，一条警示信号已经亮起来了：对比第 200 步和第 400 步，**27 对里有 24 对的领先幅度在缩小，9 格平均优势从 `−0.0257` 收窄到 `−0.0181`，短短 200 步就缩水了 29.6%**。

为了测试这种收窄会不会一路归零，我们又在 **缩宽 S2-2L**（保持 32 层深度，宽度缩到 128，6.04M 主干参数，双种子严格配对）上完整跑了 `1 → 240 TPP`（88,442 步）。结果走出了一个极具迷惑性的「先跌后反弹」形态：前期 `2–16 TPP` 明显领先，到 `60 TPP` 时两颗种子同时翻负落后于 `Block`（均值 `+0.00231`），但在 `90 TPP` 企稳后，从 **`120` 到 `240 TPP` 连续四个观测点双种子全胜**，终点 240 TPP 均值稳定在 **`−0.00337` BPB**。

@@proxy@@

看到「400 步 26/27 全宽胜」叠加「缩宽 240 TPP 双种子后期反超」，很难不把全规模 3×3 正式矩阵跑完看个明白。

## 三、全规模 3 × 3 正式长训：推到 54.4B Tokens 之后 {#results}

正式评测覆盖三档稠密 Pre-Norm Transformer 主干与三种块长（`2L / 4L / 8L`，每块分别含 4 / 8 / 16 个子层），统一按主干参数 `240 TPP`、上下文长度 `4,096`、每步 `262,144 tokens`、相同数据顺序与随机种子 `42` 完整训练并退火，并与同协议下的 `Standard Residual`、`Full AttnRes`、`Block AttnRes` 逐格配对：

- **S0（16L × 512，154.2M 总参数）**：47,055 步，**12.34B tokens**（2L/4L/8L 分别对应 8 / 4 / 2 块）
- **S1（24L × 640，250.4M 总参数）**：111,629 步，**29.26B tokens**（分别对应 12 / 6 / 3 块）
- **S2（32L × 768，380.7M 总参数）**：207,406 步，**54.37B tokens**（分别对应 16 / 8 / 4 块）

终评统一报告 6 来源全量验证宏平均 BPB（越低越好）与 11 项下游基准加权 CORE 总分（越高越好）。完整 9 格结果如下：

@@matrix@@

把这张 3×3 完整账单摊平来看，有四件事非常清楚：

1. **大盘收益仍在 AttnRes 自身**：无论 `Block AttnRes` 还是 `stleg01`，相对 `Standard Residual` 都稳定拉开 **`−0.0114` 至 `−0.0202` BPB** 与 **`+0.44` 至 `+1.89` CORE**。深度跨层注意力本身依然是绝对主力。
2. **相对同格 `Block AttnRes`，`stleg01` 并未实现全面胜出**：全量 BPB 上 **2 / 9** 胜（`S0-8L`、`S2-2L`）、`S0-2L` 基本持平（`+0.000039`）、其余 **6 / 9** 落后，9 格平均 `ΔBPB = +0.000407`；尤其 **`S1` 三档全线落后 `Block`**（`+0.00157` 至 `+0.00262`）。11 项 CORE 上 **3 / 9** 胜（`S2-8L`、`S1-4L`、`S0-4L`）、**6 / 9** 落后，平均 `ΔCORE = −0.091`。
3. **短程与全量之间出现了剧烈的「尺度-预算反转」**：400 步时最风光的大块几乎全部回撤。`S2-8L` 从 400 步的 `−0.0392` 缩到 240 TPP 的 `+0.00016`；`S1-8L` 从 `−0.0275` 翻转为 `+0.00203`；连 400 步赢了 `−0.0232` 的 `S2-4L`，终点也落后 `+0.00063`（CORE 亦低 `−0.651`）。
4. **两个真正值得留意的局部亮点（但必须克制解读）**：
   - **`S2-2L` 在最大规模（54.4B tokens）反超了 `Full AttnRes`**：`stleg01` 跑到 **`0.785397` BPB**，不仅比同格 `Block 2L`（`0.786221`）低 `0.000824`，也略微低于 **`Full AttnRes`（`0.785692`）**，且 8×H200 训练吞吐（`676.5k tok/s`）比 `Full`（`445.1k tok/s`）快了 **52%**。它并不是终点偶然抖出来的一点：在 29.3B tokens 的中段全量评测（111,629 步）时，`S2-2L` 就已经分别领先 `Block 2L` `−0.000856` 和 `Full` `−0.001400`。不过它的 11 项 CORE（`24.406`）仍略低于 `Block 2L`（`24.489`）与 `Full`（`24.775`），且目前只有单种子。
   - **极粗块上的局部信号**：`S0-8L`（整网仅 2 块）全程稳定领先 `Block 8L`，终评降了 **`−0.002874` BPB**；`S2-8L` 的 BPB 与 `Block 8L` 基本打平（`+0.000164`），但 11 项 CORE 拉高了 **`+0.593`**（`24.418 vs 23.825`），几乎追上 `Block 2L`（`24.489`）的同时吞吐高出 12.5%。

@@reality@@

## 四、两项诚实的核查：乱序反证与真实算力账单 {#diagnostics}

面对「短程大胜、长程平庸」的落差，最容易犯的错误是直接怪「训练噪声」或者强行编一个「大模型才会涌现」的故事。我们回头查了两项早早埋下的硬核诊断——**乱序反证**和**系统成本**——答案其实比想象中直白。

### 如果把块内次序打乱，收益还在吗？

我们在全宽 120 步开发测试里做过一组非常苛刻的等参反证：保持每一前缀的参数量与标量权重**集合完全不变**，只按固定规则**打乱**各个子层对应的权重（例如不再按 `−3, −1, +1, +3` 单调排布），再和同种子 `Block` 配对。

结果非常扎眼：**在 `S1-2L` 与 `S2-2L` 的全部 4 组短块测试里，打乱次序反而赢了有序 Legendre 权重（差距 `+0.0077` 到 `+0.0257` BPB）！** 只有在块很粗的 `S2-8L` 上，有序权重才以 `−0.0269` 胜过乱序。

这一下把短程大胜的真相拆穿了一大半：在 2L 这种短块、早期训练阶段，收益的主要来源并不是模型真的学会了「利用子层的先后顺序」，而更像是**任意一组零均值正交对比方向配合输入相关门控，在前期给优化器多提供了一点条件重加权杠杆**。一旦进入 240 TPP 充分预训练，原生 `Block AttnRes` 自身的权重完全有足够步数把表征组织到位，这种早期条件红利就被抹平了。

### 算子融合把开销压到多低？够划算吗？

工程上我们并没有用慢吞吞的原生代码去委屈 `stleg01`。朴素 eager PyTorch 实现里，逐子层更新前缀、计算范数和正交投影会触发大量小算子和额外中间态保存，步时比 `Block` 慢了 **+45.7%**，显存多吃 25%–32%。

为此我们编写了定制融合前反向内核：把前缀递推与归约合进单次访存，反向按每 4 个前缀一组重算中间量，并在 `S1/S2` 上直接写 BF16 梯度。数值复核中，融合内核与 eager 的最大损失绝对差仅 `0.00195`，全模型梯度最大相对 L2 差 `< 0.86%`，且零门控时与原生 `Block` 逐位一致。单张 80 GB GPU 实测，融合把步时砍掉了 **31.6%**、峰值显存砍掉了 **15.1%**。

但即便做到这一步，物理账单依然绕不过去：相对同格原生 `Block AttnRes`，融合版 `stleg01` 在单卡微基准上仍多花 **+3.7% 至 +6.4% 步时**（中位数 `+4.68%`）与 **+3.7% 至 +13.7% 峰值显存**（中位数 `+8.24%`）；在 8×H200 全量长训中，吞吐中位数下降 **−4.77%**（范围 `−3.19%` 至 `−5.96%`）。把它放进「吞吐 × BPB」前沿图里看，结论一目了然：

@@cost@@

## 五、小结与给后续实验的教训 {#takeaways}

1. **在 240 TPP 充分预训练下，`Block AttnRes` 朴素的块内累加比直觉中顽强得多**：用零新增参数的一阶 Legendre 趋势补齐块内顺序，在 3×3 全规模矩阵里仅换来 2/9 的 BPB 胜率与 3/9 的 CORE 胜率，却仍要背负约 4%–6% 吞吐与 4%–14% 显存成本（即便经过算子融合）。对当前稠密预训练而言，原生 `Block AttnRes`（2L 或 4L）依然是更干净的默认底座。
2. **短程胜率很容易骗人，看「优势斜率」比看「终点胜负」更靠谱**：400 步 3 种子 26/27 胜、缩宽 240 TPP 代理 2/2 胜，放到全宽 240 TPP 之后几乎全盘反转。回过头看，400 步复验里「第 200 到 400 步优势收窄 29.6%」那条斜率，其实比 26/27 的高胜率诚实得多；以后做架构筛选，短程领先幅度随步数持续收缩的候选都应高度警惕。
3. **`S2-2L` 与 `8L` 的局部亮点值得定点复现，但不该过度外推**：在 54.4B tokens 的 `S2-2L` 上，`stleg01` 取得了略低于 `Full AttnRes` 的 BPB 且吞吐快 52%，`S0-8L` 与 `S2-8L` 也分别在 BPB 和 CORE 上给出正向信号。不过全规模每格目前只有单种子，无法排除随机波动或特定尺度交互，只能作为下一轮定点多种子复现的假设，不能当作普遍规律。
4. **结构反证（例如打乱次序）应当尽量前置**：只要花极低成本把趋势权重打乱做一次等参对照，在 2L 短块上就会立刻发现「乱序反赢有序」，从而早早分清哪些增益来自真正的归纳偏置、哪些只是早期门控的优化润滑剂。
5. **下一步如果要继续缩小 `Block` 与 `Full AttnRes` 的残余差距**：在单个可读槽里叠一层固定多项式基的标量门控已经接近边际收益拐点；更有希望的方向或许是探索跨层自适应路由或低秩多槽压缩，并且尽早把验证门槛直接架在更真实的 token 预算上。

@@appendix@@

@@credits@@

@@english@@

## Prologue {#question-en}

After reading [Attention Residuals (AttnRes)](#ref-1), one concrete question kept nagging at me. `Full AttnRes` lets every layer attend over every preceding sublayer output—strong in quality, expensive in memory bandwidth as depth grows. `Block AttnRes` cuts that cost cleanly by summing consecutive sublayer outputs into one running vector `S = ∑ xᵢ` and sealing a single summary per block.

It is an elegant systems compromise, yet it leaves an obvious geometric blind spot: **addition is commutative (`a + b = b + a`).** Once several sublayers are summed into one slot, which sublayer fired early, which fired late, and whether consecutive updates reinforced or canceled each other are erased completely. Intuitively, as blocks grow coarser (`4L` = 8 sublayers, `8L` = 16 sublayers), throwing away intra-block order ought to hurt more and more.

To test this cleanly without confounding capacity or memory footprint, we built **`stleg01`** (Streaming Legendre-Trend Block Residual): **zero extra readable slots and zero extra parameters**. While accumulating a block, it tracks a streaming first-order linear trend alongside the running sum, orthogonalizes it, and folds it back into the same single visible slot via a norm-preserving rotation.

> **The honest verdict upfront**: On a full-width 400-step, 3-seed confirmation sweep, `stleg01` beat `Block AttnRes` in **26 / 27** paired runs (mean `ΔBPB = −0.0181`, up to `−0.0392` on 8L blocks), and it also won **2 / 2** seeds at 240 TPP in a width-shrunk long-horizon proxy. Yet when we ran the complete **3 × 3 full-scale 240 TPP matrix** (154M–381M parameters, 12.3B–54.4B tokens, across 2L / 4L / 8L), most of those early gains evaporated: `stleg01` won only **2 / 9** cells on full validation BPB and **3 / 9** on 11-task CORE, while still costing **~4.8%** median training throughput even after writing a fused kernel. Two bright spots remain genuinely intriguing—most notably **`S2-2L`** edging past both `Block 2L` and `Full AttnRes` on BPB at 54.4B tokens while running 52% faster than `Full`—but the full ledger, together with a telling order-shuffle counterfactual, teaches a far more useful lesson than cherry-picking the winners.

## 1. Tracking Intra-Block Order with Zero Added Parameters {#method-en}

Start with two consecutive sublayers `a` and `b`. Plain `Block AttnRes` keeps only their sum `S = a + b`. If we also track their difference `L = b − a`, reversing the order leaves `S` identical while flipping `L` to `−L`.

Generalizing to the `k`-th sublayer inside a block yields the discrete first-order [Legendre polynomial](#ref-2) projection: assign centered linear weights `2i − k − 1` to sublayer `i` (e.g., `−3, −1, +1, +3` for four sublayers). Conveniently, this needs no stored sublayer buffer—just two running vectors updated online in `O(1)` state:

- **Running sum**: `Sₖ = Sₖ₋₁ + xₖ`
- **Linear trend**: `Lₖ = Lₖ₋₁ + (k − 1)xₖ − Sₖ₋₁`

Adding raw `Lₖ` directly to `Sₖ` is numerically messy: its variance grows much faster with `k` than `Sₖ`, and its correlation with `Sₖ` perturbs residual norms across depth. `stleg01` cleans this up with three geometric steps:

1. **Variance scaling**: rescale `Lₖ` by the discrete Legendre factor `√(3 / (k² − 1))` to form `M` on the same scale as `Sₖ`;
2. **Gram–Schmidt orthogonalization**: remove `M`’s component along `Sₖ`, leaving the pure residual trend `R = M − β·Sₖ`;
3. **Norm-preserving rotation**: compute `Yₖ = √(1 − η·s²)·Sₖ + s·R` using a bounded, token-dependent scalar gate `s`, rotating the trend smoothly into the block’s single visible slot. Once the block closes, only the final `Y` is sealed and internal states are discarded.

How does this cost **literally zero extra parameters**? In standard `Block AttnRes`, the very first sublayer carries a learnable read query `q₀`, yet at sublayer 0 there is only a single slot to read (the token embedding)—a softmax over 1 element is identically `1`, leaving `q₀` completely inert. `stleg01` recycles that idle `q₀` (initialized at zero, rescaled by `√(512/d)`) as the shared gating direction `p`. Parameter counts match `Block AttnRes` to the single scalar across every scale, and at step 0 (`q₀ = 0`), activations and logits are bit-identical to `Block AttnRes`.

@@mechanism@@

@@math@@

## 2. Why Pre-Scale Proxies Looked So Persuasive {#proxy-en}

Before committing full 240 TPP compute to all nine cells, we ran two complementary pre-scale checks: one testing **full-width multi-seed consistency**, and another testing **whether gains survive a complete 240 TPP cosine schedule in a narrow-width proxy**. On the surface, both looked decisively positive.

In the **400-step, 3-seed full-width confirmation** (262,144 tokens/step, 104.9M tokens, all 9 `scale × block` cells = 27 paired runs), `stleg01` won **26 / 27** pairs—losing only a single seed of `S0-2L`. All 9 cell means were negative (overall mean `ΔBPB = −0.01809`), and gains grew sharply with block size: `−0.0260` on `S0-8L`, `−0.0275` on `S1-8L`, and **`−0.0392` BPB** on `S2-8L`, matching the "coarse blocks suffer most from order loss" intuition almost too neatly.

Yet a warning sign was already sitting in plain sight inside those 400 steps: between step 200 and step 400, the margin **narrowed in 24 / 27 runs**, shrinking the 9-cell mean lead from `−0.0257` to `−0.0181` (**−29.6% decay** in just 200 steps).

To test whether that decay would eventually cross zero, we ran a **width-shrunk S2-2L full-schedule proxy** (keeping full 32-layer depth at width `d = 128`, 6.04M trunk parameters, 2 paired seeds) all the way from `1` to `240 TPP` (88,442 steps). Its trajectory was strikingly non-monotonic: `stleg01` led early (`2–16 TPP`), **lost on both seeds at `60 TPP`** (`+0.00231`), split at `90 TPP`, and then **reclaimed a clean 2/2 win across four consecutive late checkpoints (`120–240 TPP`)**, finishing at **`−0.00337` BPB**.

@@proxy@@

Put together—26/27 full-width short wins plus a 2/2 late-horizon rebound at 240 TPP—those signals made running the full 3×3 scaling matrix unavoidable.

## 3. Full 3 × 3 Scaling at 240 TPP (Up to 54.4B Tokens) {#results-en}

We trained three dense Pre-Norm Transformer scales across three block lengths (`2L / 4L / 8L`, i.e., 4 / 8 / 16 sublayers per block) to `240 TPP` on trunk parameters, with 4,096 context, 262,144 tokens/step, BF16, AdamW, identical data order, and seed `42`, paired against `Standard Residual`, `Full AttnRes`, and `Block AttnRes`:

- **S0 (16L × 512, 154.2M total params)**: 47,055 steps, **12.34B tokens** (8 / 4 / 2 blocks)
- **S1 (24L × 640, 250.4M total params)**: 111,629 steps, **29.26B tokens** (12 / 6 / 3 blocks)
- **S2 (32L × 768, 380.7M total params)**: 207,406 steps, **54.37B tokens** (16 / 8 / 4 blocks)

Final evaluation reports macro-averaged 6-source full validation BPB (lower is better) and 11-task weighted CORE (higher is better):

@@matrix@@

Four clear takeaways emerge once all nine cells are laid side by side:

1. **First-order gains come from AttnRes itself**: Both `Block AttnRes` and `stleg01` beat `Standard Residual` decisively across every scale (`−0.0114` to `−0.0202` BPB; `+0.44` to `+1.89` CORE). Depth-wise attention over block summaries does the heavy lifting.
2. **Relative to same-block `Block AttnRes`, `stleg01` does not deliver a uniform win**: On full BPB it wins **2 / 9** (`S0-8L`, `S2-2L`), essentially ties `S0-2L` (`+0.000039`), and trails **6 / 9** (mean `ΔBPB = +0.000407`)—trailing across **all three `S1` cells** (`+0.00157` to `+0.00262`). On 11-task CORE it wins **3 / 9** (`S2-8L`, `S1-4L`, `S0-4L`) and trails **6 / 9** (mean `ΔCORE = −0.091`).
3. **A dramatic horizon inversion separates 400 steps from 240 TPP**: The coarse blocks that dominated short-horizon screening retreated almost completely. `S2-8L` collapsed from `−0.0392` at 400 steps to `+0.00016` at 240 TPP; `S1-8L` flipped from `−0.0275` to `+0.00203`; `S2-4L` flipped from `−0.0232` to `+0.00063` (and `−0.651` CORE).
4. **Two real bright spots—worth replicating, not overselling**:
   - **`S2-2L` edges past `Full AttnRes` at 54.4B tokens**: `stleg01` reaches **`0.785397` BPB**, beating both `Block 2L` (`0.786221`, `−0.000824`) and **`Full AttnRes` (`0.785692`, `−0.000295`)** while running at `676.5k tok/s`—**52% faster than `Full`** (`445.1k tok/s`). Nor was this a final-step fluke: at the mid-run cross-scale check (29.3B tokens, step 111,629), `S2-2L` already led `Block 2L` by `−0.000856` and `Full` by `−0.001400`. Still, its CORE (`24.406`) trails `Block 2L` (`24.489`) and `Full` (`24.775`), and this is a single-seed run.
   - **Coarse-block pockets**: `S0-8L` (only 2 blocks across 16 layers) stays ahead of `Block 8L` at every checkpoint and finishes **`−0.002874` BPB** better; `S2-8L` ties BPB (`+0.000164`) while lifting CORE by **`+0.593`** (`24.418 vs 23.825`), nearly matching `Block 2L` (`24.489`) at `+12.5%` higher throughput.

@@reality@@

## 4. Two Reality Checks: Order-Shuffling & System Cost {#diagnostics-en}

When an idea looks strong at 400 steps and fades at 240 TPP, it is tempting to blame noise or invent a post-hoc scaling story. Two grounded checks—a **structural counterfactual** and the **fused systems bill**—point to a much simpler explanation.

### If you scramble intra-block order, do short-horizon gains disappear?

In a 120-step full-width counterfactual, we kept the exact same parameter count and the exact same **multiset** of scalar trend weights at every prefix, but **permuted** which sublayer received which weight (breaking the monotone `−3, −1, +1, +3` ordering), pairing both variants against the same `Block` seed.

The result was eye-opening: **on all 4 short-block runs (`S1-2L` ×2 seeds, `S2-2L` ×2 seeds), scrambled weights actually beat the ordered Legendre weights** (by `+0.0077` to `+0.0257` BPB). Only on the very coarse `S2-8L` block did ordered weights outperform scrambled (`−0.0269`).

That cuts straight through the mystery. For short blocks early in training, most of the win did not require knowing *which layer came first*—any fixed zero-mean contrast orthogonal to the sum gave the token-dependent gate extra early conditioning leverage. Over 240 TPP, plain `Block AttnRes` has ample steps to organize its own sublayer features, erasing that transient head start.

### How cheap did kernel fusion make it—and is it cheap enough?

To give `stleg01` a fair systems shot, we did not leave it in naive eager PyTorch, which was **+45.7% slower** per step (`1.457×`) and used 25%–32% more peak memory. We wrote a custom fused forward/backward kernel merging prefix updates and reductions, recomputing intermediates in 4-prefix groups during backward, and writing BF16 gradients directly on `S1/S2`. Numerically, fused vs. eager matched within `0.00195` max loss error and `< 0.86%` max gradient relative L2 error, while keeping bit-exact fallback at zero gate. On a single 80 GB GPU, fusion cut step time by **−31.6%** and peak memory by **−15.1%** vs. eager.

Even so, the residual overhead never vanishes: vs. same-block `Block AttnRes`, fused `stleg01` still adds **+3.7% to +6.4% step time** (median `+4.68%`) and **+3.7% to +13.7% peak memory** (median `+8.24%`) on single-GPU microbenchmarks, translating to **−4.77% median throughput** (`−3.19%` to `−5.96%`) in 8×H200 training. Plotting full BPB directly against 8×H200 throughput puts the trade-off in sharp relief:

@@cost@@

## 5. Takeaways {#takeaways-en}

1. **Plain `Block AttnRes` is surprisingly tough to beat at full 240 TPP compute**: Folding a zero-parameter Legendre trend into the single block slot wins only 2/9 BPB and 3/9 CORE cells across our 3×3 scaling grid while still costing ~4%–6% throughput and ~4%–14% memory even after kernel fusion. For production dense pretraining today, standard `Block AttnRes` (`2L` or `4L`) remains the cleaner default.
2. **Watch the decay slope, not just the short-horizon win rate**: A 26/27 win rate at 400 steps (`−0.018` mean ΔBPB) and a 2/2 rebound on a narrow-width 240 TPP proxy did *not* survive full-width scaling. In hindsight, the 29.6% margin shrinkage already visible between steps 200 and 400 was a far better predictor than the win rate itself.
3. **Treat `S2-2L` and the `8L` pockets as targeted hypotheses, not general laws**: At 54.4B tokens, `stleg01` `S2-2L` edges past both `Block 2L` and `Full AttnRes` on BPB at 52% higher throughput than `Full`, and `S0-8L` / `S2-8L` show encouraging BPB / CORE signals. Because each full-scale run is single-seed, those cells warrant focused multi-seed replication rather than broad adoption.
4. **Run structural counterfactuals early**: A cheap 120-step order-shuffle control immediately revealed that scrambled weights beat ordered weights on 4/4 short-block runs—separating genuine sequential inductive bias from generic early-training gating lift before spending large GPU budgets.
5. **Where to look next for closing the `Block → Full` gap**: Squeezing a frozen polynomial moment into one readable slot hits diminishing returns quickly at scale. Future improvements will likely need richer cross-layer routing or adaptive multi-slot compression evaluated directly at realistic token budgets.

@@appendix@@

@@credits@@

{{< /stleg_blog >}}
