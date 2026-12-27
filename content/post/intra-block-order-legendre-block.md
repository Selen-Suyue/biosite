---
title: 'Does Intra-Block Order Matter in Block AttnRes?'
cover: imgs/legendre-block-cover.webp
math: true
aliases:
  - /post/intra-block-order-stleg01/
categories: ["journal"]
tags: ["Research"]
date: 2026-12-27T22:00:00+08:00
lastmod: 2026-12-27T22:50:00+08:00
draft: false
---

{{< stleg_blog >}}

## 引子：被求和抹平的块内次序 {#question}

在 [Attention Residuals（AttnRes）](#ref-1) 中，`Full AttnRes` 让每一层沿深度方向对此前所有子层的输出做 Softmax 注意力聚合，从而缓解 Pre-Norm 等权累加带来的深层信号稀释；但随着层数增加，历史激活的缓存与跨层读取会带来可观的显存带宽开销。为此，`Block AttnRes` 将连续 $b$ 层（共 $2b$ 个子层）划为一个块，块内退回常规的等权求和 $S_k = \sum_{i=1}^k x_i$，每个块仅保留一个摘要槽位供后续层读取。

求和压缩之所以有效，很大程度上在于它天然覆盖了标准残差的恒等底座；但从代数形式上看，**加法满足交换律**——对任意两个子层输出而言，$x_1 + x_2$ 与 $x_2 + x_1$ 完全不可区分。当块粒度放粗到 `4L`（8 个子层）乃至 `8L`（16 个子层）时，特征究竟是在块首写入还是在块尾修正、相邻子层之间是同向增强还是彼此抵消，都被折叠进了同一个无序和向量里。

由此自然引出一个问题：**如果在不增加可读槽位、也不增加任何模型参数的前提下，将块内子层的先后次序编码进这唯一的槽位里，能否进一步缩小 `Block AttnRes` 与 `Full AttnRes` 的差距？** 限定“零额外槽位、零新增参数”，是为了排除模型容量与访存带宽的混杂，单独检验“块内顺序”本身的价值。我们按此构造了 **Legendre-Block**，并将其从 400 步短程扫描一路推至 `240 TPP`（最高 54.4B tokens）的全规模预训练——实验结果却呈现出一场颇具启发性的反转。

## 一、零新增参数的块内一阶矩编码 {#method}

不妨先看最简单的两子层情形。原生 `Block AttnRes` 仅记录零阶和 $S_2 = x_1 + x_2$；若同时记录一阶差分 $L_2 = x_2 - x_1$，那么交换两层次序时 $S_2$ 保持不变，而 $L_2$ 恰好反号。推广到块内第 $k$ 个子层，与常数基正交的最简线性权函数即为一阶离散 [Legendre 多项式](#ref-2) $w_i = 2i - k - 1$（例如 $k = 4$ 时权重为 $-3, -1, +1, +3$）。这一构造无需缓存块内历史输出，只需维护两个同维状态即可逐步递推：

$$
S_k = S_{k-1} + x_k, \qquad L_k = L_{k-1} + (k - 1)x_k - S_{k-1} = \sum_{i=1}^{k}(2i - k - 1)x_i.
$$

然而，直接取 $S_k + L_k$ 作为块表示会破坏 Pre-Norm 残差的尺度稳定性：随着 $k$ 增大，$L_k$ 的方差按 $\mathcal{O}(k^3)$ 增长，远快于 $S_k$ 的 $\mathcal{O}(k)$；同时 $L_k$ 与 $S_k$ 通常带有相关性，直接相加会改变可见槽位的特征范数。为此，我们先按离散 Legendre 范数做尺度对齐 $M = \sqrt{3/(k^2 - 1)}\, L_k$，再经一步 Gram–Schmidt 投影消去沿 $S_k$ 的平行分量以提取纯正交趋势 $R = M - \beta S_k$，最后由输入相关的有界标量门 $s$ 做保范旋转写入：

$$
Y_k = \sqrt{1 - \eta s^2}\, S_k + s R.
$$

几何上看，$Y_k$ 只是在 $(S_k, R)$ 张成的二维平面内将 $S_k$ 沿等范数圆弧偏转了一个小角度；待当前块结束封存时，仅保留最终的 $Y_{2b}$，块内临时状态 $(S, L)$ 随即释放。

至于门控方向的参数来源，我们直接复用了原生 `Block AttnRes` 在第 0 个子层闲置的读查询向量 $q_0$：由于第 0 个子层之前仅有词嵌入一个槽位，单元素 Softmax 恒等于 $1$，$q_0$ 在原架构中不参与任何有效计算。将其乘以宽度缩放 $\sqrt{512/d}$ 作为共享门控方向并作零初始化后，整网参数量与 `Block AttnRes` 精确一致；且在训练第 0 步满足 $s = 0$，前向激活与输出 logits 与基线逐位相同。

@@mechanism@@

@@math@@

## 二、短程扫描与缩宽代理的乐观信号 {#proxy}

在启动昂贵的 `240 TPP`（Tokens-Per-Parameter）全量矩阵之前，我们先做了两轮常规的低成本验证：一是在**全宽模型上进行 400 步、3 种子配对扫描**（每步 `262,144` tokens，覆盖 `S0 / S1 / S2` 三档规模与 `2L / 4L / 8L` 三种块长，共 27 对实验），检验跨种子一致性；二是在保留 32 层完整深度的前提下**将宽度缩至 $d = 128$（主干 6.04M 参数，2 颗配对种子），跑满 `1 → 240 TPP` 余弦退火全程**，检验长程保持率。

两轮代理实验当时都给出了相当一致的正向预期。全宽 400 步扫描中，Legendre-Block 赢下 **26 / 27** 对（九格平均 $\Delta\text{BPB} = -0.0181$），且块越粗收益越显著：`S0-8L`、`S1-8L`、`S2-8L` 分别领先 $-0.0260$、$-0.0275$ 与 **$-0.0392$ BPB**，与“粗块丢失更多次序信息”的直觉高度吻合。唯一值得留意的隐患藏在收敛斜率中——从第 200 步到第 400 步，27 对中有 24 对的领先幅度正在收窄，九格平均优势在 200 步内衰减了 **29.6%**（从 $-0.0257$ 缩至 $-0.0181$）。而在缩宽 `S2-2L` 的 `240 TPP` 长程代理中，两颗种子虽在 `60 TPP` 处短暂落后于 `Block`（$+0.00231$），却在 `120–240 TPP` 退火后段双双反超，终评停在 **$-0.00337$ BPB**。

@@proxy@@

短程全宽 `26/27` 占优，叠加缩宽长训后段的双种子回弹，促使我们将全规模 $3 \times 3$ 矩阵完整推至 `240 TPP` 以作定论。

## 三、240 TPP 全量实测：早期优势的退潮 {#results}

正式实验涵盖三档稠密 Pre-Norm Transformer——**S0**（16L×512，总参数 154.2M / 12.34B tokens）、**S1**（24L×640，250.4M / 29.26B tokens）与 **S2**（32L×768，380.7M / 54.37B tokens）——以及三种块长（`2L / 4L / 8L`，每块含 4 / 8 / 16 个子层）。所有模型统一按主干参数 `240 TPP`、上下文长度 `4,096`、相同数据流与种子 `42` 完整训练并退火，同场对比 `Standard Residual`、`Full AttnRes` 与 `Block AttnRes`，终评测量 6 源全量验证集宏平均 BPB 与 11 项下游加权 CORE：

@@matrix@@

待九格全部收敛后，图景与短程扫描截然不同。首先，从整体收益构成来看，`Block AttnRes` 与 `Legendre-Block` 相比 `Standard Residual` 在所有档位均稳定降低 $0.0114\text{–}0.0202$ BPB、提升 $0.44\text{–}1.89$ CORE，跨层注意力读取块级摘要本身贡献了绝大部分增益。但在与同块长 `Block AttnRes` 的严格配对中，**Legendre-Block 在全量 BPB 上仅胜出 2 / 9 格**（`S0-8L` 与 `S2-2L`；`S0-2L` 基本持平，其余 6 格小幅落后，九格均值 $+0.00041$，其中 `S1` 三档全线落后 $+0.00157\text{–}0.00262$），**11 项 CORE 仅胜出 3 / 9 格**（均值 $-0.091$）。此前在 400 步时尤为突出的粗块优势几乎悉数消退：`S2-8L` 从 $-0.0392$ 收敛至 $+0.00016$，`S1-8L` 从 $-0.0275$ 反转为 $+0.00203$，`S2-4L` 也从 $-0.0232$ 变为 $+0.00063$。

九格之中有两处局部信号留存到了终点：一是最大规模的 **`S2-2L`**（54.4B tokens）取得了 **`0.785397` BPB**，小幅优于同格 `Block 2L`（`0.786221`）与 `Full AttnRes`（`0.785692`），同时 8×H200 训练吞吐较 `Full` 高出 **52%**（`676.5k` vs. `445.1k tok/s`），且在 29.3B tokens 等量中评时便已稳定领先，不过其 CORE（`24.406`）仍略低于 `Block 2L`（`24.489`）与 `Full`（`24.775`）；二是粗块端 `S0-8L` 全程维持 $-0.002874$ BPB 优势，而 `S2-8L` 在 BPB 持平下将 CORE 提升了 **`+0.593`**（`24.418` vs. `23.825`）。鉴于全规模矩阵各格均为单种子训练，这两处局部差异目前只宜作为待多种子复验的假设线索，不足以支撑普适的缩放结论。

@@reality@@

## 四、乱序反证与融合算子开销 {#diagnostics}

为什么全宽短训与缩宽长训一致看好的方案，到了全宽 `240 TPP` 会大面积回撤？相比归因于随机波动，一组结构反证与精细的算子开销核算给出了更直接的解释。

**等权集乱序反证。** 我们在全宽 120 步训练中设计了一组反事实对照：保持零新增参数与每个前缀的标量权重集合 $\{2i - k - 1\}$ 完全不变，仅按固定置换**打乱**权重与子层位置的对应关系（破坏单调递增次序），再与同种子 `Block AttnRes` 配对比较。结果显示，在 `S1-2L` 与 `S2-2L` 共 **4 / 4** 组短块测试中，**打乱次序反而一致优于有序 Legendre 权重**（领先 $+0.0077$ 至 $+0.0257$ BPB）；唯有在每块跨越 16 个子层的 `S2-8L` 上，单调有序权重才以 $-0.0269$ 显著胜过乱序。这说明短块在训练初期的损失下降并非源于模型真正利用了“子层先后顺序”，而是因为只要额外提供一个与累加和正交的零均值方向，输入相关门控便能在早期病态条件数下获得额外的调节自由度；当训练预算拉长至 `240 TPP` 后，原生 `Block AttnRes` 的主干权重足以自行理顺特征空间，这层早期优化红利便自然消失。

**融合内核的系统开销。** 为确保吞吐对比公允，我们将朴素 PyTorch 实现（因逐子层前缀归约与中间张量缓存，单步耗时较 `Block` 慢 $+45.7\%$）改写为前反向融合内核，在反向传播中按每 4 个前缀分块重算中间量，使最大损失绝对误差控制在 $0.00195$ 以内、全网梯度最大相对 $L_2$ 误差 $< 0.86\%$，并在单张 80 GB GPU 上较朴素实现削减了 $31.6\%$ 步时与 $15.1\%$ 峰值显存。即便如此，双状态递推与内积归约的固有访存仍无法降为零：相比同格原生 `Block AttnRes`，融合内核在单卡微基准中步时中位数仍高出 **`+4.68%`**（峰值显存高出 **`+8.24%`**），对应 8×H200 全规模训练吞吐中位数下降 **`−4.77%`**。

@@cost@@

## 五、小结 {#takeaways}

1. **块内求和在长程预训练下比直觉更难击败。** 在严格零额外槽位、零新增参数的条件下，叠加块内一阶 Legendre 趋势在 $3 \times 3$ 全规模矩阵中仅赢下 `2/9` 项 BPB 与 `3/9` 项 CORE，融合后仍需付出约 $4\%\text{–}6\%$ 的吞吐代价。就当前稠密预训练而言，朴素的 `Block AttnRes`（`2L` 或 `4L`）依然是更简洁稳健的默认选择；`S2-2L` 与 `8L` 上的局部现象则需多种子复现后再做判断。
2. **短程架构筛选应看“优势对步数的导数”与低成本反证，而非静态胜率。** 400 步 `26/27` 的胜率与缩宽 `240 TPP` 的后段回弹都颇具迷惑性，但真正预示全规模结局的，恰恰是第 `200 → 400` 步领先收窄 $29.6\%$ 的衰减斜率，以及仅用 120 步便揭晓“短块乱序胜有序”的置换对照。尽早引入此类结构反证，能以极小算力区分真正的归纳偏置与短暂的早期优化红利。
3. **继续逼近 `Full AttnRes` 或需跳出单槽固定矩压缩。** 将块内十余个子层的演化历史投射到单一可见槽位的固定多项式基上，很快会触及单向量的信息瓶颈。若要进一步弥合 `Block` 与 `Full AttnRes` 之间的残余差距，自适应的多槽位压缩或轻量跨层路由或许是更值得尝试的方向。

@@appendix@@

@@credits@@

@@english@@

## Prologue: What Block Summation Erases {#question-en}

In [Attention Residuals (AttnRes)](#ref-1-en), `Full AttnRes` lets each layer attend over all preceding sublayer outputs across depth, mitigating the signal dilution of uniform Pre-Norm accumulation at the cost of growing memory-bandwidth traffic. `Block AttnRes` amortizes this cost by grouping every $b$ consecutive layers ($2b$ sublayers) into a block, reverting to unweighted summation $S_k = \sum_{i=1}^k x_i$ within the block and exposing only a single summary slot to downstream layers.

Summation works well largely because it preserves the identity backbone of standard residuals, yet algebraically **addition is commutative**: $x_1 + x_2$ and $x_2 + x_1$ map to the exact same vector. Once a block spans `4L` (8 sublayers) or `8L` (16 sublayers), whether a representation shift occurred upon entering the block or just before leaving it—and whether consecutive sublayers reinforced or canceled each other—is collapsed into one order-agnostic sum.

This raises a natural question: **if we encode intra-block sublayer order into that single summary slot—with zero extra readable slots and zero extra parameters—can we close more of the gap between `Block AttnRes` and `Full AttnRes`?** Holding both slot count and parameter count strictly fixed isolates the value of *depth order* itself from capacity or bandwidth confounds. We built **Legendre-Block** under this exact constraint and tracked it from 400-step multi-seed sweeps out to full `240 TPP` pretraining (up to 54.4B tokens)—uncovering an instructive reversal along the way.

## 1. Encoding Order Without Extra Parameters {#method-en}

Consider two sublayers $x_1$ and $x_2$. Standard `Block AttnRes` retains only the zeroth-order sum $S_2 = x_1 + x_2$; tracking the first-order difference $L_2 = x_2 - x_1$ alongside it leaves $S_2$ invariant under permutation while flipping $L_2 \to -L_2$. At the $k$-th sublayer inside a block, the canonical linear weighting orthogonal to the constant basis is the first-order discrete [Legendre polynomial](#ref-2-en) $w_i = 2i - k - 1$ (e.g., $-3, -1, +1, +3$ for $k = 4$). Rather than buffering past activations, two running states suffice to update both moments online:

$$
S_k = S_{k-1} + x_k, \qquad L_k = L_{k-1} + (k - 1)x_k - S_{k-1} = \sum_{i=1}^{k}(2i - k - 1)x_i.
$$

Naively writing $S_k + L_k$ into the block slot, however, destabilizes Pre-Norm residual scales: the variance of $L_k$ grows as $\mathcal{O}(k^3)$ compared to $\mathcal{O}(k)$ for $S_k$, and any correlation between $L_k$ and $S_k$ distorts slot norms across depth. We therefore normalize $L_k$ by its discrete Legendre factor $M = \sqrt{3/(k^2 - 1)}\, L_k$, apply one Gram–Schmidt step to strip the component parallel to $S_k$ and isolate the orthogonal trend $R = M - \beta S_k$, and fold $R$ back via a bounded, token-dependent scalar gate $s$:

$$
Y_k = \sqrt{1 - \eta s^2}\, S_k + s R.
$$

Geometrically, $Y_k$ rotates $S_k$ by a small angle toward $R$ along a constant-norm arc in the $(S_k, R)$ plane; once the block closes, only the final $Y_{2b}$ is sealed and $(S, L)$ are discarded.

To keep parameter count strictly unchanged, we recycle the learnable read query $q_0$ at sublayer 0 of `Block AttnRes`. Because sublayer 0 sees only a single slot (the token embedding), its 1-element Softmax is identically $1$, leaving $q_0$ algebraically unused. Rescaling $q_0$ by $\sqrt{512/d}$ as our shared gating direction under zero initialization matches `Block AttnRes` down to the exact parameter scalar—and guarantees bit-identical forward activations and logits at step 0 ($s = 0$).

@@mechanism@@

@@math@@

## 2. Why Short Sweeps and Narrow Proxies Looked Convincing {#proxy-en}

Before committing to nine full `240 TPP` (tokens-per-parameter) pretraining runs, we ran two standard de-risking proxies: a **full-width 400-step, 3-seed paired sweep** (`262,144` tokens/step across all nine `S0 / S1 / S2 × 2L / 4L / 8L` cells, 27 pairs total) to test seed consistency, and a **width-shrunk 32-layer proxy** ($d = 128$, 6.04M trunk parameters, 2 paired seeds) trained across the full `1 → 240 TPP` cosine schedule to test whether gains survive learning-rate decay.

Both proxies pointed persuasively in the same direction. Across the 400-step full-width sweep, Legendre-Block won **26 / 27** pairs (nine-cell mean $\Delta\text{BPB} = -0.0181$), with the largest gains appearing precisely on the coarsest blocks—$-0.0260$ on `S0-8L`, $-0.0275$ on `S1-8L`, and **$-0.0392$ BPB** on `S2-8L`—matching the intuition that wider blocks lose more ordering signal. Only one subtle warning sat inside the trajectories: between step 200 and step 400, the lead **contracted in 24 / 27 pairs**, eroding the nine-cell mean margin by **29.6%** (from $-0.0257$ to $-0.0181$). Meanwhile, the narrow `S2-2L` proxy dipped briefly behind `Block` at `60 TPP` ($+0.00231$) before rebounding across both seeds from `120` through `240 TPP` to finish at **$-0.00337$ BPB**.

@@proxy@@

With a `26/27` short-horizon sweep and a `2/2` full-schedule rebound in the narrow proxy, training the full $3 \times 3$ scaling grid to `240 TPP` was the only rigorous way to settle the question.

## 3. Full 240-TPP Scaling: When Early Gains Recede {#results-en}

We trained three dense Pre-Norm Transformer tiers—**S0** (16L×512, 154.2M total params / 12.34B tokens), **S1** (24L×640, 250.4M / 29.26B tokens), and **S2** (32L×768, 380.7M / 54.37B tokens)—across three block granularities (`2L / 4L / 8L`, or 4 / 8 / 16 sublayers per block) to `240 TPP` on trunk parameters at 4,096 context length under identical data ordering and seed `42`. Each cell is paired against `Standard Residual`, `Full AttnRes`, and `Block AttnRes` on 6-source macro validation BPB and 11-task weighted CORE:

@@matrix@@

At full `240 TPP` convergence, the short-horizon picture largely evaporates. First, in terms of overall gain attribution, both `Block AttnRes` and `Legendre-Block` outperform `Standard Residual` by $0.0114\text{–}0.0202$ BPB and $0.44\text{–}1.89$ CORE across every tier—confirming that depth-wise attention over block summaries captures the bulk of the architectural benefit. Against matched-granularity `Block AttnRes`, however, **Legendre-Block wins only 2 / 9 cells on full validation BPB** (`S0-8L` and `S2-2L`, tying `S0-2L` and trailing slightly on 6/9 cells for a nine-cell mean of $+0.00041$, including regressions of $+0.00157\text{–}0.00262$ across all three `S1` cells) and **3 / 9 cells on 11-task CORE** (mean $-0.091$). Most strikingly, the large coarse-block margins from 400 steps recede almost completely: `S2-8L` moves from $-0.0392$ to $+0.00016$, `S1-8L` flips from $-0.0275$ to $+0.00203$, and `S2-4L` shifts from $-0.0232$ to $+0.00063$.

Two localized positive signals do persist to the end of training. At the largest tier, **`S2-2L`** (54.4B tokens) reaches **`0.785397` BPB**, edging below both `Block 2L` (`0.786221`) and `Full AttnRes` (`0.785692`) while running **52% faster** than `Full` on 8×H200 (`676.5k` vs. `445.1k tok/s`), having already held that lead at the 29.3B-token intermediate evaluation—though its downstream CORE (`24.406`) remains slightly below `Block 2L` (`24.489`) and `Full` (`24.775`). Among `8L` blocks, `S0-8L` maintains a $-0.002874$ BPB lead throughout training, while `S2-8L` ties on BPB and lifts CORE by **`+0.593`** (`24.418` vs. `23.825`). Because every full-scale cell is a single-seed run, both pockets should be treated as hypotheses awaiting multi-seed replication rather than general scaling rules.

@@reality@@

## 4. A Permutation Counterfactual and the Cost of Fusion {#diagnostics-en}

Why did an intervention backed by both full-width short sweeps and full-horizon narrow proxies recede across the `240 TPP` grid? Rather than speculating about seed noise, a structural counterfactual and a careful kernel accounting pinpoint what happened.

**Iso-multiset permutation control.** In a 120-step full-width diagnostic, we held the parameter count and the exact multiset of prefix weights $\{2i - k - 1\}$ fixed, but **permuted** their assignment to sublayer positions—breaking the monotone Legendre ordering—and compared both against the same `Block AttnRes` seed. Across all **4 / 4** short-block tests (`S1-2L` ×2 seeds, `S2-2L` ×2 seeds), **scrambled weights outperformed ordered Legendre weights** (by $+0.0077$ to $+0.0257$ BPB); only on the 16-sublayer `S2-8L` block did monotone order win ($-0.0269$). This cleanly resolves the short-horizon mirage: on short blocks, the early loss drop never came from encoding *which sublayer ran first*, but simply from giving a token-dependent gate *any* zero-mean direction orthogonal to the running sum during early ill-conditioned steps. Given a full `240 TPP` budget, standard `Block AttnRes` organizes its representations just as effectively without that early degree of freedom.

**System cost after kernel fusion.** To avoid penalizing Legendre-Block with naive PyTorch overhead—where eager per-sublayer reductions and saved intermediates ran $+45.7\%$ slower than `Block`—we wrote a custom fused forward/backward kernel that recomputes prefix intermediates in 4-sublayer chunks, matching eager numerics within $0.00195$ max loss difference and $< 0.86\%$ relative gradient $L_2$ error while cutting step time by $31.6\%$ and peak memory by $15.1\%$ on a single 80 GB GPU. Even so, maintaining dual recurrences and inner-product reductions carries an irreducible floor: fused Legendre-Block still adds **`+4.68%` median step time** and **`+8.24%` peak memory** in single-GPU microbenchmarks, translating to **`−4.77%` median throughput** across 8×H200 pretraining runs.

@@cost@@

## 5. Closing Notes {#takeaways-en}

1. **Unweighted block summation is surprisingly resilient at 240 TPP.** Under strict zero-extra-slot, zero-extra-parameter controls, injecting an intra-block first-order Legendre trend wins only `2/9` BPB cells and `3/9` CORE cells across the $3 \times 3$ scaling grid while still costing $\sim 4\%\text{–}6\%$ throughput after kernel fusion. For dense pretraining today, standard `Block AttnRes` (`2L` or `4L`) remains the cleaner Pareto default, while localized signals at `S2-2L` and `8L` warrant multi-seed verification before extrapolation.
2. **Screen short-horizon sweeps by the *derivative* of $\Delta\text{BPB}$ and cheap counterfactuals, not raw win rates.** Neither a `26/27` win rate at 400 steps nor a `2/2` narrow-width rebound at `240 TPP` prevented full-width convergence back to baseline. The informative early clues were the $29.6\%$ margin contraction already visible between steps 200 and 400, and the 120-step permutation test exposing that scrambled weights beat ordered weights `4/4` times on `2L` blocks.
3. **Closing the remaining gap to `Full AttnRes` likely requires moving beyond single-slot fixed moments.** Projecting a block’s sublayer trajectory onto fixed polynomial moments inside one shared vector quickly hits a single-slot bottleneck at scale; adaptive multi-slot compression or lightweight cross-layer routing appears a more promising direction to explore next.

@@appendix@@

@@credits@@

{{< /stleg_blog >}}
