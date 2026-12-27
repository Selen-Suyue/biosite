---
title: 'Does Intra-Block Order Matter in Block AttnRes?'
cover: imgs/legendre-block-cover.webp
aliases:
  - /post/intra-block-order-stleg01/
categories: ["journal"]
tags: ["Research"]
date: 2026-12-27T22:00:00+08:00
lastmod: 2026-12-27T22:25:00+08:00
draft: false
summary: 'Testing Legendre-Block—a zero-extra-parameter ordered write rule for Block AttnRes—from 400-step sweeps (26/27 wins) to full 240 TPP runs up to 54.4B tokens.'
---

{{< stleg_blog >}}

## 为什么会想到看块内顺序 {#question}

前段时间一直在折腾 [Block AttnRes](#ref-1)。它的思路很干脆：`Full AttnRes` 让每一层回头看前面所有子层的输出，效果确实好，但模型一深，要读的历史槽位太多，显存带宽吃不消；`Block AttnRes` 就把连续几层的输出直接加成一个向量 `S = ∑ xᵢ`，每个块只留一个槽。

用起来很顺手，不过有个地方挺让人在意的：**加法是不分先后的**，`a + b` 和 `b + a` 算出来一模一样。一个块里如果有 4 层（8 个子层）甚至 8 层（16 个子层），哪层先写、哪层后写，后面是顺着前面补了一刀还是反过来抵消了，全被一个求和抹平了。按直觉，块拉得越粗，丢掉的信息应该越多。

于是我们试了一个尽量干净的改法，这里叫它 **Legendre-Block**：**不加可读槽位，也不加模型参数**，只在块内累加的时候顺手多记一条一阶线性趋势，再折回原来那个槽里。这样如果真有提升，就能确认收益来自块内顺序，而不是多塞了参数或显存。

> **先把结果放前面**：短训的时候它看起来很能打——全宽 400 步、3 颗种子跑下来赢了 **26 / 27** 组（平均 `ΔBPB = −0.0181`，8L 粗块甚至能低 `−0.0392`），缩宽跑满 240 TPP 的代理实验也两颗种子都赢了。可真把 **3 × 3 全规模矩阵（154M–381M 参数、12.3B–54.4B tokens、2L/4L/8L）** 完整跑完 240 TPP 之后，大部分早期优势都退回去了：全量 BPB 只赢了 **2 / 9**，11 项 CORE 只赢了 **3 / 9**，而且写了融合算子之后吞吐还是要慢大约 **4.8%**。只有少数几个点挺亮眼，比如最大规模的 **`S2-2L`** 在 54.4B tokens 上拿到了 `0.785397` BPB，小幅超过了 `Block 2L` 和 `Full AttnRes`，吞吐还比 `Full` 快 52%。把整套正反实验都记下来，比只挑好看的数字报出来更有用。

## 一、怎么在不加参数的前提下记下先后？ {#method}

先看只有两个子层 `a` 和 `b` 的时候。原生 `Block AttnRes` 只记总量 `S = a + b`；要是再记一个差 `L = b − a`，情况就不一样了——把 `a` 和 `b` 换个顺序，`S` 还是那个 `S`，`L` 却直接变号了。

放到一个块里的第 `k` 个子层，最规整的一阶趋势就是一阶离散 [Legendre 多项式](#ref-2) 的权重：给第 `i` 个输出乘上 `2i − k − 1`（比如 4 个子层就是 `−3, −1, +1, +3`）。好处是不用把历史输出全留着重算，块内只要留两个同维向量，每过一个子层递推两步就行：

- **累加和**：`Sₖ = Sₖ₋₁ + xₖ`
- **线性趋势**：`Lₖ = Lₖ₋₁ + (k − 1)xₖ − Sₖ₋₁`

当然不能直接拿 `Sₖ + Lₖ` 写进去。`k` 一大，`Lₖ` 的幅值涨得比 `Sₖ` 快得多，而且它跟 `Sₖ` 往往还带着正相关，直接加在一起很容易把残差范数带歪。所以我们做了三步小处理：

1. **对齐量级**：给 `Lₖ` 乘上离散 Legendre 的缩放因子 `√(3 / (k² − 1))`，得到和 `Sₖ` 同尺度的 `M`；
2. **去掉重叠方向**：用一次 Gram–Schmidt 把 `M` 里沿 `Sₖ` 的分量减掉，只留垂直于 `Sₖ` 的纯趋势 `R = M − β·Sₖ`；
3. **保范数转进去**：用一个跟当前 token 相关的有界标量门 `s`，算 `Yₖ = √(1 − η·s²)·Sₖ + s·R`。相当于在 `(Sₖ, R)` 平面里把 `Sₖ` 沿着圆弧转一点角度，总范数基本不动。等这个块结束，只封存最后一个 `Y`，里面的 `S` 和 `L` 直接扔掉。

那「零新增参数」是怎么来的？原生 `Block AttnRes` 在第 0 个子层也配了一根可学习读查询 `q₀`，但那会儿前面只有「词嵌入」一个槽，对单个元素做 softmax 永远等于 `1`，`q₀` 压根用不上。Legendre-Block 直接把这根闲着的参数拿来当门控方向（乘上宽度缩放 `√(512/d)`，按 0 初始化）。这样整网参数量跟同格 `Block` 一模一样，而且第 0 步 `q₀ = 0` 时，前向激活和 logits 跟原生 `Block` 逐位一致。

@@mechanism@@

@@math@@

## 二、短训和缩宽实验，一度让人很乐观 {#proxy}

正式上 240 TPP 全量矩阵太贵，动手前我们照例先跑了两轮小实验：一轮看**全宽、多种子**稳不稳，另一轮把模型**缩窄之后跑满 240 TPP**，看优势会不会撑到退火结束。当时两套数字看着都很顺眼。

先是**全宽 400 步、3 颗种子**的对照（每步 262,144 tokens，共 104.9M tokens，9 个 `规模 × 块长` 格子全覆盖，一共 27 对）。Legendre-Block 赢了 **26 / 27**，唯一输的那一次在 `S0-2L` 的其中一颗种子上；9 格均值全负，平均 `ΔBPB = −0.01809`。而且块越粗差距越大：`S0-8L` 低了 `−0.0260`，`S1-8L` 低了 `−0.0275`，`S2-8L` 直接低了 **`−0.0392` BPB**——看着简直跟「大块最吃顺序」的猜想严丝合缝。

不过回头看，其实 400 步里已经露出一丝苗头了：从第 200 步走到第 400 步，**27 对里有 24 对的领先在往回缩，9 格平均优势从 `−0.0257` 缩到了 `−0.0181`，200 步里少掉了将近三成（29.6%）**。

当时最担心的就是这条线会不会一路缩到零以上，于是又拿 **缩宽版的 S2-2L**（留着 32 层深度，宽度降到 128，主干 6.04M 参数，两颗种子配对）实打实跑满了 `1 → 240 TPP`（88,442 步）。结果走得很有戏剧性：前面 `2–16 TPP` 领先，到 `60 TPP` 两颗种子一块翻车落后给了 `Block`（均差 `+0.00231`），可到了 `90 TPP` 稳住之后，**`120` 到 `240 TPP` 连续四个点居然又双种子反超回来**，终点停在 **`−0.00337` BPB**。

@@proxy@@

400 步全宽 26/27 胜，加上缩宽跑满 240 TPP 后段还能拉回来，换谁看这组预演大概都会决定把全规模 3×3 跑出来看个究竟。

## 三、真跑完 240 TPP 之后发生了什么 {#results}

正式实验拉齐了三档稠密 Pre-Norm Transformer 和三种块长（`2L / 4L / 8L`，每块分别是 4 / 8 / 16 个子层）。统一按主干参数 `240 TPP`、上下文 `4,096`、每步 `262,144 tokens`、相同数据顺序和种子 `42` 完整训练并退火，同场对比 `Standard Residual`、`Full AttnRes` 和 `Block AttnRes`：

- **S0（16L × 512，154.2M 总参数）**：47,055 步，**12.34B tokens**（2L/4L/8L 对应 8 / 4 / 2 块）
- **S1（24L × 640，250.4M 总参数）**：111,629 步，**29.26B tokens**（对应 12 / 6 / 3 块）
- **S2（32L × 768，380.7M 总参数）**：207,406 步，**54.37B tokens**（对应 16 / 8 / 4 块）

终评看 6 来源全量验证宏平均 BPB（越小越好）和 11 项下游加权 CORE（越大越好），全部 9 个格子的结果如下：

@@matrix@@

把 9 格结果摆开看，跟短训时的预期差得挺远：

- **大头收益还是 AttnRes 自己挣的**。不管是原生 `Block` 还是 `Legendre-Block`，比 `Standard Residual` 都稳定低 **`0.0114–0.0202` BPB**、高 **`0.44–1.89` CORE**。跨层去读块摘要这件事本身最值钱。
- **跟同块长的 `Block AttnRes` 比，Legendre-Block 并没有全面占优**。全量 BPB 只赢了 **2 / 9**（`S0-8L`、`S2-2L`），`S0-2L` 算打平（`+0.000039`），剩下 **6 / 9** 都小幅落后，九格平均 `+0.000407`——尤其 **`S1` 三档全线输给 Block**（`+0.00157` 到 `+0.00262`）。11 项 CORE 是 **3 / 9** 胜（`S2-8L`、`S1-4L`、`S0-4L`），平均 `−0.091`。
- **短训最亮眼的粗块几乎全缩回去了**。`S2-8L` 在 400 步时领先 `−0.0392`，到 240 TPP 变成 `+0.00016`；`S1-8L` 从 `−0.0275` 翻成 `+0.00203`；`S2-4L` 从 `−0.0232` 翻成 `+0.00063`，CORE 还掉了 `0.651`。
- **真正留下来的亮点就两个，而且都得按单种子谨慎看**：
  - 最大规模的 **`S2-2L`**（54.4B tokens）跑到了 **`0.785397` BPB**，比同格 `Block 2L`（`0.786221`）低 `0.000824`，也比 **`Full AttnRes`（`0.785692`）** 略低一点，同时 8×H200 训练吞吐（`676.5k tok/s`）比 `Full`（`445.1k tok/s`）快 **52%**。而且不是终点偶然抖一下，跑了一半（29.3B tokens、第 111,629 步）的全量评测里它就已经领先 `Block 2L` `−0.000856`、领先 `Full` `−0.001400`。美中不足是它的 CORE（`24.406`）比 `Block 2L`（`24.489`）和 `Full`（`24.775`）还是略低一点。
  - 粗块上有两处局部信号：`S0-8L`（整网只剩 2 个块）一路稳压 `Block 8L`，终评低了 **`−0.002874` BPB**；`S2-8L` 的 BPB 基本打平（`+0.000164`），但 CORE 拉高了 **`+0.593`**（`24.418 vs 23.825`），几乎追平 `Block 2L`（`24.489`），速度还快 12.5%。

@@reality@@

## 四、打乱顺序试了一下，再算算速度账 {#diagnostics}

短训赢那么多、长训却没拉开，光靠猜「是不是种子波动」或者「是不是得模型更大才行」都没什么意思。我们回头看了两组更直接的检查——把块内顺序打乱重跑，以及核对融合算子的真实速度。

### 把顺序打乱之后

在全宽 120 步的开发测试里，我们做过一组对照：参数量不变，每个前缀用到的那几个标量权重**集合也不变**，只是把权重和子层的对应关系按固定规则**打乱**（不再是单调递增的 `−3, −1, +1, +3`），再拿去跟同种子 `Block` 比。

结果挺打脸的：**`S1-2L` 和 `S2-2L` 一共 4 组短块测试里，打乱顺序反而全赢了有序 Legendre 权重**（优势在 `+0.0077` 到 `+0.0257` BPB）。只有块拉到 8L 的 `S2-8L` 上，有序权重才以 `−0.0269` 胜过乱序。

这基本把前面的谜团解开了。短块在训练初期跑得快，大概率并不是模型真的学会了「利用子层的先后顺序」，而更像是**只要多给一个跟累加和正交的零均值方向、再配上输入相关的门控，早期优化就能多一点调节余地**。真等训练拉长到 240 TPP，原生 `Block AttnRes` 自己的参数完全来得及把特征理顺，这点早期便宜自然就消失了。

### 做了算子融合之后，速度还差多少

为了让对比公平，我们没有拿慢吞吞的 PyTorch eager 实现硬上正式训练。eager 版本每过一个子层都要更新前缀、算范数和投影，零碎算子一大堆，步时比原生 `Block` 慢了 **+45.7%**，显存多占 25%–32%。

后来我们专门写了融合前反向内核：把前缀更新和归约合在一起做，反向按每 4 个前缀一组重算中间量，`S1/S2` 直接写 BF16 梯度。精度上跟 eager 对过，最大损失绝对差 `0.00195`，全网梯度最大相对 L2 差不到 `0.86%`，零门控时跟原生 `Block` 逐位一致。单张 80 GB GPU 上实测，融合把步时砍掉了 **31.6%**、峰值显存砍掉了 **15.1%**。

即便压成这样，额外开销还是消不掉：相对同格原生 `Block`，单卡微基准里步时仍然多 **+3.7% 到 +6.4%**（中位数 `+4.68%`），峰值显存多 **+3.7% 到 +13.7%**（中位数 `+8.24%`）；放到 8×H200 长训里，吞吐中位数慢 **−4.77%**（`−3.19%` 到 `−5.96%`）。把速度和 BPB 画在同一张图上，划不划算一眼就能看出来：

@@cost@@

## 五、几点实在的结论 {#takeaways}

1. **跑满 240 TPP 之后，原生 `Block AttnRes` 的简单累加比想象中抗打得多**。在不加参数的前提下叠一层块内线性趋势，九格里 BPB 只赢了 2 格、CORE 只赢了 3 格，哪怕写了融合内核也还是要多付 4%–6% 的吞吐和 4%–14% 的显存。眼下做稠密预训练，直接用普通的 `Block AttnRes`（2L 或 4L）依然是最省心的选择。
2. **筛架构别光看短训胜率，优势有没有在缩水更关键**。400 步 3 种子赢 26/27、缩宽 240 TPP 代理赢 2/2，看着都很稳，放到全宽 240 TPP 上还是大面积回撤。回头看，400 步里「200→400 步优势收窄 29.6%」那条斜率其实早就提醒我们了——短训里边跑边缩水的方案，之后都得打个问号。
3. **`S2-2L` 和 `8L` 的几个亮点当假设留着就行，别急着下大结论**。54.4B tokens 下 `S2-2L` 在 BPB 上小胜 `Full AttnRes` 且快 52%，`S0-8L` 和 `S2-8L` 也分别在 BPB 和 CORE 上有正向信号；但全规模目前都只有单种子，没法排除运气或特定规模的偶发交互，真想往下追得先补多种子复现。
4. **像「打乱顺序」这种便宜的反证，以后应该尽早跑**。只花 120 步就能看出短块上乱序反而赢有序，早跑一天就能把「真正的结构增益」和「早期优化润滑剂」分清楚，能省下不少大卡时的试错。
5. **想继续逼近 `Full AttnRes`，大概得换个方向**。往单个块槽里塞固定基的一阶矩很快就会碰到收益天花板；后面如果要继续压近 `Full` 的效果，可能还是得往跨层路由或者更灵活的多槽压缩上想办法，并且尽量在更贴近正式预算的长度上验证。

@@appendix@@

@@credits@@

@@english@@

## Why Look at Intra-Block Order? {#question-en}

While working with [Block AttnRes](#ref-1), one small detail kept catching our eye. `Full AttnRes` lets each layer attend over every previous sublayer output—great for quality, expensive in memory bandwidth once models get deep. `Block AttnRes` trims that cost neatly by summing consecutive sublayers into a single vector `S = ∑ xᵢ`, leaving just one slot per block.

It is a clean systems trade-off, except for one obvious quirk: **addition doesn’t care about order.** `a + b` and `b + a` land on the exact same vector. Once a block spans 4 layers (8 sublayers) or 8 layers (16 sublayers), whether a feature arrived early or late—or whether two sublayers reinforced or canceled each other—gets completely flattened into one sum. Intuitively, the coarser the block, the more that ought to hurt.

So we tried a minimal modification we call **Legendre-Block**: **zero extra readable slots and zero extra parameters**. While accumulating a block, it also keeps a running first-order linear trend and folds it back into the same single slot. That way, any gain we see has to come from preserving intra-block order rather than sneaking in extra capacity or memory.

> **The short version**: On small checks, it looked genuinely exciting. Across a full-width 400-step, 3-seed sweep, Legendre-Block beat `Block AttnRes` in **26 / 27** runs (mean `ΔBPB = −0.0181`, up to `−0.0392` on 8L blocks), and it also won **2 / 2** seeds at 240 TPP in a width-shrunk proxy. Once we ran the full **3 × 3 scaling grid to 240 TPP** (154M–381M parameters, 12.3B–54.4B tokens, 2L/4L/8L), almost all of that early margin faded away: **2 / 9** wins on full validation BPB, **3 / 9** wins on 11-task CORE, and **~4.8%** median throughput overhead even with a fused kernel. There are still a couple of real bright spots—most notably **`S2-2L`** reaching `0.785397` BPB at 54.4B tokens, slightly ahead of both `Block 2L` and `Full AttnRes` at 52% higher speed than `Full`—but writing down the whole story, misses and counterfactuals included, is much more useful than cherry-picking the two winning cells.

## 1. Keeping Track of Order Without Adding Parameters {#method-en}

Start with two sublayers `a` and `b`. Plain `Block AttnRes` stores only `S = a + b`. If we also track `L = b − a`, swapping `a` and `b` leaves `S` identical while flipping `L` to `−L`.

At the `k`-th sublayer inside a block, the cleanest linear trend is the first-order discrete [Legendre polynomial](#ref-2) weighting `2i − k − 1` (e.g., `−3, −1, +1, +3` for four sublayers). Better yet, you don’t need to buffer past sublayers—just keep two running vectors and update them in place:

- **Running sum**: `Sₖ = Sₖ₋₁ + xₖ`
- **Linear trend**: `Lₖ = Lₖ₋₁ + (k − 1)xₖ − Sₖ₋₁`

Adding `Lₖ` straight onto `Sₖ` is messy: as `k` grows, `Lₖ` blows up much faster than `Sₖ`, and its correlation with `Sₖ` skews residual norms across depth. Three small geometric steps keep it well-behaved:

1. **Match the scale**: multiply `Lₖ` by `√(3 / (k² − 1))` to get `M` at roughly the same scale as `Sₖ`;
2. **Strip the overlap**: run one Gram–Schmidt step to drop `M`’s component along `Sₖ`, leaving the orthogonal trend `R = M − β·Sₖ`;
3. **Rotate instead of adding**: use a bounded, token-dependent scalar gate `s` to write `Yₖ = √(1 − η·s²)·Sₖ + s·R`. This turns `Sₖ` slightly toward `R` along a constant-norm arc without inflating magnitudes. When the block closes, only the final `Y` is sealed and `S, L` are discarded.

Where does "zero extra parameters" come from? In standard `Block AttnRes`, sublayer 0 still gets a learnable read query `q₀`, even though there is only one slot to read at layer 0 (the token embedding)—so softmax is always `1` and `q₀` does nothing. Legendre-Block simply reuses that idle `q₀` (rescaled by `√(512/d)` and zero-initialized) as the shared gating direction. Parameter counts match `Block AttnRes` down to the exact scalar, and at step 0 (`q₀ = 0`), activations and logits are bit-identical to `Block AttnRes`.

@@mechanism@@

@@math@@

## 2. Short Runs and Narrow Proxies Looked Promising {#proxy-en}

Full 240 TPP runs across nine cells aren’t cheap, so we started with two standard sanity checks: a **full-width multi-seed sweep** to test consistency, and a **narrow-width 240 TPP run** to see whether gains survive a full cosine schedule. Both looked encouraging.

In the **400-step, 3-seed full-width check** (262,144 tokens/step, 104.9M tokens, all 9 `scale × block` cells = 27 pairs), Legendre-Block won **26 / 27** pairs—losing only one seed on `S0-2L`. Every cell mean was negative (overall mean `ΔBPB = −0.01809`), and coarser blocks gained the most: `−0.0260` on `S0-8L`, `−0.0275` on `S1-8L`, and **`−0.0392` BPB** on `S2-8L`. It lined up with our intuition almost too cleanly.

Looking closer, one warning sign was already sitting in the curve: between step 200 and step 400, the margin **shrank in 24 / 27 runs**, pulling the 9-cell mean from `−0.0257` down to `−0.0181` (**−29.6% decay** in 200 steps).

To see if that fade would keep sliding past zero, we ran a **narrow S2-2L proxy** (keeping full 32-layer depth at width `d = 128`, 6.04M trunk parameters, 2 paired seeds) all the way from `1` to `240 TPP` (88,442 steps). It did something surprisingly persuasive: early gains (`2–16 TPP`), a **2/2 dip behind `Block` at `60 TPP`** (`+0.00231`), a split at `90 TPP`, and then a **clean 2/2 rebound across `120–240 TPP`**, ending at **`−0.00337` BPB**.

@@proxy@@

Between 26/27 full-width short wins and a 2/2 late rebound at 240 TPP, running the full 3×3 matrix felt like the only honest way to settle it.

## 3. What Happened at Full 240 TPP Scale {#results-en}

We trained three dense Pre-Norm Transformer tiers across three block sizes (`2L / 4L / 8L`, i.e., 4 / 8 / 16 sublayers per block) to `240 TPP` on trunk parameters, using 4,096 context, 262,144 tokens/step, BF16, AdamW, identical data order, and seed `42`, alongside `Standard Residual`, `Full AttnRes`, and `Block AttnRes`:

- **S0 (16L × 512, 154.2M total params)**: 47,055 steps, **12.34B tokens** (8 / 4 / 2 blocks)
- **S1 (24L × 640, 250.4M total params)**: 111,629 steps, **29.26B tokens** (12 / 6 / 3 blocks)
- **S2 (32L × 768, 380.7M total params)**: 207,406 steps, **54.37B tokens** (16 / 8 / 4 blocks)

Final evaluation measures 6-source macro validation BPB (lower is better) and 11-task weighted CORE (higher is better):

@@matrix@@

Once all nine cells finished, the picture looked very different from the short runs:

- **Most of the gain still belongs to AttnRes itself.** Both `Block AttnRes` and `Legendre-Block` beat `Standard Residual` handily at every scale (`−0.0114` to `−0.0202` BPB; `+0.44` to `+1.89` CORE). Attending across block summaries is doing almost all the work.
- **Against same-block `Block AttnRes`, Legendre-Block doesn’t win broadly.** On full BPB it wins **2 / 9** (`S0-8L`, `S2-2L`), ties `S0-2L` (`+0.000039`), and trails **6 / 9** (mean `ΔBPB = +0.000407`)—falling behind across **all three `S1` cells** (`+0.00157` to `+0.00262`). On 11-task CORE it wins **3 / 9** (`S2-8L`, `S1-4L`, `S0-4L`) with a mean of `−0.091`.
- **The huge coarse-block wins from 400 steps mostly vanished.** `S2-8L` went from `−0.0392` at 400 steps to `+0.00016` at 240 TPP; `S1-8L` flipped from `−0.0275` to `+0.00203`; `S2-4L` flipped from `−0.0232` to `+0.00063` (and `−0.651` CORE).
- **Two bright spots did hold up—worth noting, though still single-seed:**
  - At the largest scale, **`S2-2L`** (54.4B tokens) reached **`0.785397` BPB**, edging under both `Block 2L` (`0.786221`, `−0.000824`) and **`Full AttnRes` (`0.785692`, `−0.000295`)** while running at `676.5k tok/s`—**52% faster than `Full`** (`445.1k tok/s`). It wasn’t a last-step bounce either: at the 29.3B-token cross-scale eval (step 111,629), it already led `Block 2L` by `−0.000856` and `Full` by `−0.001400`. Its CORE (`24.406`), however, sits slightly below `Block 2L` (`24.489`) and `Full` (`24.775`).
  - On coarse `8L` blocks, `S0-8L` (only 2 blocks total) stayed ahead throughout and finished **`−0.002874` BPB** better than `Block 8L`; `S2-8L` roughly tied BPB (`+0.000164`) while gaining **`+0.593` CORE** (`24.418 vs 23.825`), close to `Block 2L` (`24.489`) at `+12.5%` higher throughput.

@@reality@@

## 4. Scrambling the Order, and Counting the Runtime Cost {#diagnostics-en}

Instead of guessing whether the gap was just seed noise or a scale threshold, two concrete checks gave us a much clearer answer: scrambling the intra-block order, and checking what the fused kernel actually costs.

### What if we scramble the order?

In a 120-step full-width test, we kept the exact same parameter count and the exact same **set** of trend weights at each prefix, but **permuted** which sublayer got which weight—breaking the monotone `−3, −1, +1, +3` sequence—and paired both against the same `Block` seed.

The outcome was pretty blunt: **in all 4 short-block runs (`S1-2L` ×2 seeds, `S2-2L` ×2 seeds), the scrambled weights beat the ordered Legendre weights** (by `+0.0077` to `+0.0257` BPB). Only on the very coarse `S2-8L` block did ordered weights win (`−0.0269`).

That explains a lot of the short-horizon mirage. Early in training on short blocks, the boost wasn’t really about knowing *which sublayer ran first*—any fixed zero-mean direction orthogonal to the sum gave the token-dependent gate extra early conditioning leverage. Given a full 240 TPP budget, standard `Block AttnRes` has plenty of steps to organize its own representations, wiping out that early head start.

### How fast is it after kernel fusion?

We didn’t handicap Legendre-Block with naive PyTorch code. The eager implementation launched lots of small prefix-update ops and saved extra intermediates, running **+45.7% slower** than `Block` with 25%–32% more peak memory.

So we wrote a fused forward/backward kernel combining prefix updates and reductions, recomputing intermediates in 4-prefix chunks during backward, and writing BF16 gradients directly on `S1/S2`. Numerics matched eager within `0.00195` max loss difference and `< 0.86%` max gradient relative L2 error, keeping bit-exact fallback at zero gate. On a single 80 GB GPU, fusion cut step time by **−31.6%** and peak memory by **−15.1%** vs. eager.

Even after fusion, the bill doesn’t go to zero: compared to plain `Block AttnRes`, fused Legendre-Block still costs **+3.7% to +6.4% step time** (median `+4.68%`) and **+3.7% to +13.7% peak memory** (median `+8.24%`) in single-GPU benchmarks, which works out to **−4.77% median throughput** (`−3.19%` to `−5.96%`) on 8×H200 runs. Putting speed and BPB on the same plot makes the trade-off easy to read:

@@cost@@

## 5. What We’re Taking Away {#takeaways-en}

1. **Plain `Block AttnRes` is surprisingly hard to beat at 240 TPP.** Adding a zero-parameter intra-block linear trend wins only 2/9 BPB cells and 3/9 CORE cells across the 3×3 grid while still costing ~4%–6% throughput and ~4%–14% memory after fusion. For dense pretraining right now, standard `Block AttnRes` (`2L` or `4L`) is still the cleaner default.
2. **Look at whether a short-run lead is shrinking, not just the win rate.** Going 26/27 at 400 steps and 2/2 on a narrow 240 TPP proxy looked convincing, yet didn’t survive full-width scaling. That 29.6% fade already visible between steps 200 and 400 turned out to be the more honest signal.
3. **Keep `S2-2L` and the `8L` pockets as hypotheses, not broad claims.** Reaching slightly lower BPB than `Full AttnRes` at 54.4B tokens while running 52% faster is interesting, and `S0-8L` / `S2-8L` are encouraging too—but every full-scale cell here is single-seed. They need multi-seed checks before drawing any scaling law.
4. **Run cheap structural counterfactuals early.** A 120-step order-shuffle test took a fraction of the compute and immediately flagged that scrambled weights beat ordered weights 4/4 times on `2L` blocks—separating real inductive bias from early optimization lift.
5. **Closing the rest of the `Block → Full` gap probably needs a different mechanism.** Squeezing a frozen polynomial moment into one readable slot hits diminishing returns fast at scale. Richer cross-layer routing or adaptive multi-slot compression, tested closer to real token budgets, seems like a better place to look next.

@@appendix@@

@@credits@@

{{< /stleg_blog >}}
