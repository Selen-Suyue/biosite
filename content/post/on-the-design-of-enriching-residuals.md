---
title: 'On the Design of Enriching Residuals'
cover: imgs/more-lemon.webp
categories: ["journal"]
tags: ["Research"]
date: 2026-12-14T14:20:00+08:00
lastmod: 2026-12-14T17:30:00+08:00
draft: false
summary: 'From a grouped 1D convolution view of multi-stream residuals, this note systematically studies Multi-channel Residual Enrichment (MoRE) across scales, effective group count and low-rank spectra, write-gate granularity boundaries, and sublayer read/write specialization.'
---

{{< more_blog >}}

## 引子 {#moc}

这段时间一直在思考如何进一步丰富残差表示（Enriching Residuals）。起点是此前注意到 Multi-Stream Residuals 可以从升维与卷积的视角统一理解，相关推导记录在 [MoC Blog](https://selen-suyue.github.io/biosite/post/multi-stream-residuals-convolution-view/) 和 [Residual Expressivity](https://iclr-blogposts.github.io/2027/blog/residual-dimensionality-expressivity/) 中。顺着这条脉络，我们做了一系列对比与消融实验，整体效果比较好，但是规律比较零散，凭现有的算力规模还不足以归纳出统一的外推法则，因此把一些发现和结论记在这篇博客里，以供后续研究吧。回到 Bitter Lesson 的基本视角：**提升模型的表达能力与维持优化过程的稳定之间始终存在权衡，本文探讨的核心正是如何在多流残差中找到这一平衡点。**

> **碎碎念**：唉，这段时间的滋味真是苦涩的柠檬香。《霍乱时期的爱情》写，不知为何，苦杏仁的香味总让他想到爱情受阻后的命运；我的 research 受阻，大概就是这样苦涩的柠檬香了。

## 一、从 MoC 到多通道分组卷积核 {#intro}

最初构思 Modular Connections（MoC）时，出发点很直接：把多条并行残差流按通道交错排开后，HC 系列对残差流的标量混合本质上就是一维滑动卷积。在 [NextTransformer](https://github.com/Interactive-Active-AI/NextTransformer) 同等训练预算下，沿用 Pre-Norm 结构，只用极少的参数引入输入相关的一维卷积就能增强残差多样性；尤其是 iHC 表明去掉 mHC 中的流间混合矩阵 `H_res` 几乎没有性能损失后，这部分额外开销进一步降低。起初为了兼顾训练稳定性，我曾设想把 read、write、mix 都做成卷积与线性映射的专家库，通过模块化线性组合学习路由，使所有专家都能获得梯度并避免路由坍缩（详见 [MoC Blog](https://selen-suyue.github.io/biosite/post/multi-stream-residuals-convolution-view/)）。但在与几位同行深入交流后，我们意识到这层模块化封装并非必要：

- 一位资深预训练研究者指出，即便将滑动线性映射设为可学习，只要为了训练稳定仍需通过后处理归一化施加双随机约束（如 s²HC），其表达形式与 [mHC-lite](https://arxiv.org/abs/2601.05732) 的置换组合并无本质差异。结合同期 [Hy4](https://huggingface.co/tencent/Hy4) 与 [SimpleHC](https://arxiv.org/abs/2611.05984) 的结果来看，直接省去流间 mix、不再引入双随机投影显然更加简洁——用卷积视角刻画 read 与 write 本就比解释 mix 更为自然。
- Haotian 读完 MoC 博客后也画图同我讨论：那篇文章真正有价值的部分是用卷积视角打开多流残差的升维表达，而 modular 路由更像是额外附加的约束层，其表达空间本身被直接的 input-dependent 门控真包含。模块化原本通过限制表达来换取稳定，但在去掉 `H_res` 之后，标量门控本身已经足够稳定，这层限制便不再必要。

放下模块化路由后，问题就清晰多了：既然标量 iHC 从卷积视角看相当于“所有通道共用 1 个一维卷积核（`G = 1`）”，想要进一步提升残差表达，最直接的推广就是把单个卷积核扩展为多套分组卷积核。

@@kernels@@

这便是本文考察的 **MoRE（Multi-channel Residual Enrichment）**。以宽度 768、4 条残差流的模型为例，将每个通道的 4 条流交错拼成长度 `4 × 768` 的一维向量后，iHC 是用 1 个长度 4、步长 4 的卷积核扫过整条向量读出 768 维输入送入子层，计算后再用 1 个反卷积核写回；MoRE 则将读写卷积核扩展为 `G` 套（例如 `G = 8` 时每 96 个通道共享一套核），使不同通道组能够偏好不同的残差流，而拼回 768 维后 Attention 与 FFN 依然只计算一次。结构上仅引入**分组数 `G`** 与**低秩维数 `r`** 两个超参数：在保留 iHC 每流共享标量门控作为底座的同时，为每个通道组叠加一项零均值静态偏置，以及一项由 `r` 维低秩瓶颈（读写各 `r` 维）生成的输入相关动态修正。

@@math@@

在推进实验的过程中，有两条线索进一步明确了本文要考察的问题边界：

- Xiangdong 提醒我们，当分组数 `G` 推到上限、等于通道维数 `C` 时，分组卷积就成为读写两侧均逐通道分化的 **Gated Residual（GR）**，这也是多通道残差门控的表达上限。然而 [Qwen3.8-Next 技术报告](https://arxiv.org/html/2608.30320#S2.SS2) 指出，写门做成逐通道并无收益，因此仍保留了标量写门（我们的复现中逐通道写门同样会出现退化）。尽管 `G = C` 在参数空间上包含 `G = 1`，优化过程却无法自行退回标量解，说明过细的写入粒度确实影响了训练稳定性。由此，`G = 1` 与 `G = C` 两个端点之间的中间粒度区间便成了核心考察对象——与此前我们在 OneWM 中的观察类似，表达与稳定的平衡点往往位于中间区域。
- 几乎同一时期，[Grouped HC（gHC）](https://arxiv.org/abs/2611.31350) 提出为模型内部不同的功能单元分配独立的标量门控以提升多样性。从卷积视角看，两者恰能呼应：按通道划分的多套核在表达上可以自然覆盖功能单元级别的多样性，无论是多套核服务同一单元还是多个单元共享一套核，都可以由模型在训练中自行分配。

## 二、主实验与分组粒度 {#sweep}

所有实验均在 [NextTransformer](https://github.com/Interactive-Active-AI/NextTransformer) 的 MoE Track 上按 [Marin](https://github.com/marin-community/marin/blob/cd0e932c780e0171c5612658faa0f180a851569e/experiments/grug/moe/README.md) 预算训练，涵盖 `d768`（14.07B tokens）与 `d1024`（34.06B tokens）两档规模。主表中 MoRE 统一固定 `r = 8`，保持 MoE 专家宽度不变，额外训练 FLOPs 不到 1%。

@@results@@

从主表可以归纳出三点观察。第一，跨尺度的改善方向一致：`d768` 的 8 个分组与 `d1024` 的 3 个分组共 **11 / 11** 组在全量验证集 BPB 上均优于同档 `iHC`，11 项下游 CORE 上有 **9 / 11** 优于 `iHC`（略低的两个点分别位于 `d768` 最粗的 `G = 2` 与最细的 `G = 256` 两端）；在 `d1024` 上，不含流间混合的 `G = 16` 与 `G = 32` 在 BPB 上也超过了开销更高的 `mHC`。需要说明的是，各配置均为单种子训练，这里的稳健性体现在跨规模与跨粒度的一致方向，而非多种子统计显著性。第二，客观评估收益构成：从单流 `Standard` 到最优 `MoRE`，仅引入标量多流（`Standard → iHC`）便贡献了约 **86%** 的 BPB 降幅，通道分组进一步带来的是剩余约 **14%** 的改进，优势主要在于几乎不增加额外算力。第三，`d768` 在 `G = 8`（每组 96 维）附近已接近 BPB 下界，而更宽的 `d1024` 从 `G = 8` 细化至 `16`、`32` 时 BPB 仍在继续下降，下游 CORE 也在 `G = 16` 处取得明显提升。

@@protocol@@

### 分组越细越好吗？

将两档模型在不同分组数 `G` 下的实测结果展开，可以看到表现并非随 `G` 单调递增，而是在中等粒度区间形成一段相对平缓的高表现平台：

@@trend@@

在 `d768` 上，`G` 从 8 增加到 128 时全量 BPB 仅在 `0.000044` 的窄幅内波动，下游 CORE 在 `G = 64` 达到峰值后于 `128`、`256` 处逐步回落，整体较优区间落在 `G ∈ [8, 64]`（每组通道宽 `d_g = 12–96`）。在 `d1024` 上，`G = 16` 与 `32`（每组通道宽 `d_g = 32–64`）在 BPB 与 CORE 上同时占优。仅凭两档宽度尚不足以拟合精确的外推公式，但就实际应用而言，将**每组通道宽设在 `32–64` 左右**是一个稳妥的默认区间。

## 三、给了上百组，实际用了几组？ {#gates}

看完外部指标后，我们进一步检查已训好模型内部不同通道组的门控行为是否真正彼此独立。这里必须区分**静态水平差异**与**动态变化独立性**：即便两组门控的均值分别停在 `0.8` 和 `0.2`，只要每换一个 token 它们都同增同减，动态上仍然共享同一个自由度。为此，我们在 6 个验证域分层抽样 `N = 6,144` 个 token，同时测量单 token 内的跨组极差（`max − min`）与标准差，并按如下方式严格定义跨 token 的**动态有效组数（`eff_groups`）**：

对任一子层的读门或写门激活 `H ∈ ℝ^(N × 4 × G)`（4 条残差流、`G` 个通道组），先减去每个 `(流, 组)` 在 6,144 个 token 上的均值以滤除静态偏置，展平为 `G` 行动态波动矩阵 `H_dyn ∈ ℝ^(G × 4N)`；随后对 `H_dyn` 做奇异值分解（等价于求 `G × G` 动态协方差矩阵 `H_dyn H_dyn^⊤` 的特征值 `λ_i = σ_i²`），将各正交主方向的方差占比归一化为 `p_i = σ_i² / ∑_j σ_j²`，再取香农谱熵的指数（Roy–Vetterli 有效秩）：`eff_groups = exp(− ∑_{i=1}^G p_i ln p_i) ∈ [1, G]`，最后对全网所有子层取平均。直观来看，若所有组随 token 完全同步起伏（`p_1 = 1`），有效组数为 `1`；若有 `k` 个正交的组间变化模式等方差独立运作（`p_1 = … = p_k = 1/k`），有效组数即为 `k`。

@@probes@@

统计结果呈现出高度一致的规律：**无论名义分组数 `G` 设为 8、256 还是逐通道的 768，MoRE 实际展现的动态有效组数始终稳定在 2 左右**（`d768` 从 `G = 8` 到 `G=C/r4` 均在 `1.9–2.5` 之间，`d1024` 在 `1.5–1.9` 之间）。结合下方相关性热图与逐层差异条形图可以看到，各层门控并未退化回 `iHC` 的零基线，而是分化出了结构清晰、由少数主导方向驱动的分块模式。

### 是低秩瓶颈 `r` 限制了有效组数吗？

动态有效组数停留在 2 附近，一个自然的疑问是：这是否受限于默认 `r = 8` 的低秩瓶颈？为此我们在 `d768, G = 16` 上对比了 `r ∈ {4, 8, 16}`，并同步追踪以下两项谱指标：

- **隐空间实际有效秩（`eff_rank_z ∈ [1, r]`）**：在投射到 `G` 个通道组之前，模型先生成 `r` 维动态瓶颈向量 `z(x) ∈ ℝ^r`（读、写各一个）。将 `z(x)` 在 6,144 个验证 token 上去均值后求 `r × r` 协方差特征值占比 `q_i`，同样按谱熵指数 `exp(− ∑_{i=1}^r q_i ln q_i)` 计算有效秩，用来衡量**瓶颈向量 `z` 自身实际用到了 `r` 维容量中的多少维**。
- **动态门控方差累积解释率曲线（下图）**：直接取上文计算“有效组数”时对 `H_dyn` 做主成分/奇异值分解得到的同一组排序方差占比 `p_1 ≥ p_2 ≥ … ≥ p_G`（对全网子层及读写两侧取均值），绘制前 `k` 个正交主方向的累积和 `∑_{i=1}^k p_i`。它直观表示：**所有通道组随 token 的动态门控波动中，前 `k` 个主成分（PCA / SVD 模态）合起来已经解释了百分之多少的方差**。前几个主方向占比越集中，谱熵越低，对应的有效组数就越接近 2。

@@rankdata@@

这组消融澄清了两个关键问题。第一，将瓶颈翻倍至 `r = 16` 并未让输出门控更加分散：瓶颈向量 `z` 自身的隐空间有效秩只用到约一半容量（读 `7.95` / 写 `7.79`），而经过读出投影与 sigmoid 后，仅 `k = 1` 的首个主方向便解释了约 **79%** 的动态门控方差，到 `k = 4` 累积解释率已超过 **97%**，因此输出有效组数仅从 `2.05 / 2.17` 微增至 `2.16 / 2.26`。相反，由于每增加 1 维秩的额外 FLOPs 约相当于增加 98 个通道组，`r = 16` 为对齐 1% 算力预算将 MoE 专家宽度从 `384` 缩减至 `352`，反而造成 BPB 明显退化。第二，此前对门控修正项做方差分解时，跨 token 均值项虽占 `75.15%` 的能量，但其中混入了动态项 `z(x)^⊤ ṽ` 自身的非零均值；在训好模型上直接做因果消融时，将静态偏置 `b̃` 置零使验证 BPB 上升 `+0.0113`，而将动态调制项置零会使 BPB 上升 **`+0.0374`**（6 个检查点上动态项的损失影响均为静态偏置的 2.5–3.5 倍）。因此，动态调制虽然集中在低维子空间内，却是分组收益的主要来源，当前规模下取 `r = 4–8` 已足够充裕。

## 四、逐通道写门与读写匹配 {#write}

再考察右端极限 `G = C`。我们复现了 Qwen3.8-Next 的 **GR**（读门逐通道 `r = 40`、写门每流 1 个标量），以及将写门也对称放开至逐通道 `r = 40` 的 **GR-RW**（两者均将逐流 RMSNorm 与 GatedNorm 融合在门控模块内，归一化位置与 MoRE 存在结构差异）：

@@gr@@

对比非常清晰：在没有每流共享标量底座的情况下，放开 `r = 40` 逐通道写门使 `GR-RW` 的写门有效组数升至 `5.25`（`d768`）与 `6.74`（`d1024`），并且**尽管只改动了写门，读门的有效组数也随之升至 `6.83`**；与此同时，两档模型的验证 BPB 均退化超过 `+0.0025`，`d768` 的 CORE 下降 `1.25` 分（`d1024` 上 CORE 虽较 `GR` 略有回升，仍显著低于 `iHC` 与各组 `MoRE`）。但这并不意味着细粒度写门本身不可行：在 `d768` 上为仅分组读的 `MoRE-RO` 补齐 16 组写门，BPB 反而改善了 `10.6 × 10⁻⁴`；将保留标量底座的 MoRE 直接推至逐通道 `G = C = 768 (r = 4)`，BPB 依然稳定在 **`0.761203`**，优于同样逐通道的 `GR-RW` 达 `56.7 × 10⁻⁴`。可见退化的根源不在于 `G = C` 这一粒度本身，而在于缺少共享标量底座与低秩约束时读写两侧同时过度发散；同时，由于 `GR-RW` 在模块结构与额外算力（+3.05% FLOPs）上与 MoRE 并不一致，将其直接并入 MoRE 的分组序列充当同一条曲线的右端点也并不严谨。

@@grnotes@@

### 什么时候训练是稳定的？

从跨层信息传递来看，浅层通过写门分配到 4 条残差流中的特征，需要后续层的读门在同一通道组上维持相匹配的流偏好才能被有效读取；若写门在各通道上缺乏共享底座约束而大幅发散，跨层读写的协调难度便会明显增加。下面左图绘制了组间分化度（`1 − 组间相关均值`）与模型表现的权衡，右图汇总了两档模型的读门分化度与写门分化度分布：

@@phase@@

图中 `MoRE` 从 `G = 4` 到 `G = C/r4` 均落在 `Read ≈ Write` 的对称带内（`d768` 约 `0.20–0.30`，`d1024` 收窄至 `0.13–0.17`），而分组过粗的 `d768 G=2`（受零均值中心化约束，两组修正必然一正一负反向变化）以及无标量底座的 `GR-RW` 均进入写门分化度超过 `0.38` 的区域——表明**读写两侧维持适度且匹配的分化度（`Read ≈ Write`）是训练保持稳定的重要特征**。需要同时指出的是，**仅凭读写两侧的整体分化度数值接近，还不足以单独证明跨层读写在通道位置上完成了对齐**——两侧分化幅度相当但通道错位同样会落在对角线附近。为了直接检验门控与通道位置的绑定关系，我们在训好的 `d768 G=16` 上保持特征通道不变，仅将前 8 组与后 8 组的门控修正项对调：验证集 BPB 随即恶化 **`+0.204`**，损失增幅是直接移除全部分组修正（`+0.062`）的三倍以上。错配通道组的代价远高于退回标量基线，证明各组门控确实学到了与特定通道区段绑定的跨层读写适配（后续若进一步补充仅单侧对调读门或写门的对照，证据链会更加完备）。

## 五、下游任务、子层分工与训练开销 {#tasks}

### 下游涨在了哪类任务？

将 `d1024` 的 11 项下游评测按四个任务簇拆开，对比各簇的原始分变化与按权重折算后的 CORE 总分贡献：

@@clusters@@

按单簇原始分观察，`G = 16` 在长网页结构化信息抽取（SWDE）上提升最为突出（`+3.24pp`），与多流分组有助于跨层保留局部实体信息的直觉相符；不过 SWDE 在 CORE 总分中仅占 5.1% 权重。对总分增益贡献最大的是占比 42.6% 的**知识类任务**，三组 `d1024` MoRE 稳定提升 `+0.66` 至 `+0.85pp`（`G = 16` 上单此一簇即贡献 `+0.363` 分），而理工（STEM）与通用常识两簇基本涨跌相抵。就现有评测结果而言，丰富残差表达主要改善了事实知识记忆与长文信息抽取，尚未观察到对推理类任务的显著增益。

### Attention 偏读，MoE FFN 偏写

当我们将全部 **14 个 MoRE 模型**内部的子层按 **Attention** 与 **MoE FFN** 拆开分析时，观察到一条跨规模完全一致的规律：**14 / 14 个模型中，Attention 的读门分化度均显著高于写门，而 MoE FFN 的写门分化度均显著高于读门。** 为严谨验证这一分工，我们从**静态统计分化度**与**训练后因果干预敏感度**两个维度分别进行了测量：

- **组间分化度（`1 − corr`）**：不改动模型参数，分别在全网所有 Attention 子层与所有 MoE FFN 子层内统计读门、写门的 `1 − 组间平均相关系数`。数值越大，代表不同通道组在该处的动态门控分化越明显（例如 `d768 G=16` 上，Attention 读/写为 `0.363 / 0.205`，MoE FFN 读/写则反转为 `0.172 / 0.323`）。
- **单侧屏蔽敏感度（`因果干预 ΔBPB`）**：MoRE 每处门控的 pre-sigmoid logit 由每流共享标量 `m_s(x)` 与分组修正项 `Δ_{s,g}(x) = b̃_{s,g} + α · z(x)^⊤ ṽ_{s,g}` 相加而成。我们冻结已训好模型的全部权重，在验证集上做 **4 次独立前向评测**——每次仅将**某一类子层、某一侧**的分组修正项置零（`Δ_{s,g}(x) → 0`，使其退回每流共享标量门，其余三处门控保持分组不变），即分别单独屏蔽“全部 Attention 读门”“全部 Attention 写门”“全部 MoE FFN 读门”或“全部 MoE FFN 写门”，记录验证集 BPB 相对完整模型的恶化量 **`ΔBPB = BPB_屏蔽后 − BPB_原模型`**。`ΔBPB` 越大，说明模型在推理时对该处通道分组的依赖越强（越敏感）：

@@intervention@@

在 6 个 `d768` 检查点 × 6 个验证域共 **36 组因果屏蔽对照**中，排序没有任何一次反转（`36 / 36`）：屏蔽 Attention 分组读门的 `ΔBPB` 始终远大于屏蔽其写门（以 `G = 16` 六源均值为例：`+0.0750` vs `+0.0039`），而屏蔽 MoE FFN 分组写门的 `ΔBPB` 始终显著大于屏蔽其读门（`+0.0517` vs `+0.0094`）。从子层机制来看，这一不对称分工具有明确的功能对应：Attention 负责跨 token 汇聚上下文，进入子层前按通道组筛选所需流特征（读）更为关键；MoE FFN 负责在当前位置做非线性变换与特征提取，计算完成后将新特征按通道组分类写回不同残差流（写）更为关键。需要严谨区分的是，对已训练模型做单侧屏蔽只能刻画联合训练完成后各处分组的依赖强度；若要进一步验证这一结构假设，还需在同等算力预算下从头训练“仅 Attention 分组读 + 仅 FFN 分组写”的非对称架构，并与反向配置做严格对照。

在 8×H200 的实际训练效率上，`d1024` 的 `MoRE (G = 16, r = 8)` 实测吞吐为 **`368.1k tok/s`**，较 `iHC`（`398.3k tok/s`）慢约 7.6%，同时取得了同档最高的 CORE 与 SWDE，在效果与吞吐之间最为均衡，因此我们将 `G = 16, r = 8` 作为默认配置。围绕 `d1024 G=16`，我们还完成了两组组件消融对照：一是在分组读写基础上重新加入 `mHC` 的 Sinkhorn 流间混合，验证 BPB 略有退化（`0.690226 → 0.690392`）且训练吞吐下降 17.3%（至 `304.6k tok/s`）；二是将门控参数从 Adam 改为与主干一致的 MuonH 更新，验证 BPB 退化至 `0.690701`、CORE 降至 `35.546`。两组对照均表明，省去流间混合矩阵并由 Adam 独立更新低秩门控是更简洁有效的训练配置。

@@speed@@

## 六、小结 {#conclusions}

1. **适度通道分组可低成本获取多流残差的进一步增益**：在保持 MoE 专家宽度不变、额外训练 FLOPs 不到 1% 的条件下，两档共 11 组 MoRE 的全量验证 BPB 全部优于同档 `iHC`（9/11 的下游 CORE 优于 `iHC`）。从收益构成看，单流扩展为标量多流（`Standard → iHC`）贡献了约 86% 的 BPB 改善，通道分组进一步贡献剩余约 14%；实践中**每组通道宽取 `32–64`**（如 `G = 16` 或 `32`）表现最为稳健。
2. **动态门控集中于低维子空间，但对性能起主导作用**：无论名义分组数扩至 256 组还是逐通道，谱熵有效组数均稳定在 `~2` 左右，瓶颈扩至 `r = 16` 时前 4 个主方向也已解释 >97% 的动态门控方差；但因果消融表明去掉动态调制项的损失增幅是去掉静态偏置的约 3 倍（`+0.0374` vs `+0.0113` BPB）。低秩瓶颈取 `r = 4–8` 即可，不宜为扩大 `r` 而缩减专家宽度。
3. **细粒度写门的退化源于缺少共享底座约束，而非逐通道粒度本身**：无共享标量底座的 `GR-RW (r = 40)` 会导致读写门控同时大幅发散并损害 BPB，而保留每流标量底座与低秩约束的 `MoRE (G = C, r = 4)` 在逐通道粒度下依然稳定（BPB 优于 `GR-RW` 达 `56.7 × 10⁻⁴`）。
4. **读写分化适度且两侧协调一致（`Read ≈ Write`）时训练最为稳定**：两档表现稳健的 `MoRE` 模型均集中在读写对称带内（`1 − corr` 在 `d768` 约 `0.20–0.30`、`d1024` 约 `0.13–0.17`），而写门分化失衡偏高的配置（如 `GR-RW` 与 `d768 G=2`，`1 − write_corr > 0.38`）均出现性能回落；结合通道组对调实验（恶化 `+0.204` vs 全移除 `+0.062` BPB），说明稳定增益依赖于绑定通道位置的跨层读写适配。
5. **下游增益集中于知识与抽取，子层呈现“Attention 偏分组读、MoE FFN 偏分组写”分工**：丰富残差主要提升事实知识记忆与长文信息抽取（SWDE）；同时 14/14 个模型的组间分化统计与 36/36 组单侧屏蔽敏感度完全一致，“仅 Attention 配分组读 + 仅 FFN 配分组写”是最值得从头训练验证的简化方向。
6. **训练配置宜保持简洁**：不引入双随机流间混合、固定 `r = 8`、门控参数交由 Adam 更新，`MoRE (G = 16, r = 8)` 即可在约 7.6% 的吞吐代价下获得稳定的跨尺度增益。

整理完这些收敛检查点的分析后，一个更偏向训练动力学的问题也随之浮现：**对于同一类特征，究竟是浅层先学会向特定残差流写入、再引导深层去读取，还是深层读门的梯度反过来塑造了浅层的写入分工？** 回答这一问题不能只停留在训练结束后的静态权重上，还需要在后续工作中沿着训练轨迹追踪跨层读写门控的协同演化。

@@credits@@

@@english@@

## Prologue {#moc-en}

I have been exploring how to enrich residual representations for some time, starting from the dimensionality-expansion and convolution perspective on Multi-Stream Residuals discussed in the [MoC Blog](https://selen-suyue.github.io/biosite/post/multi-stream-residuals-convolution-view/?lang=en) and [Residual Expressivity](https://iclr-blogposts.github.io/2027/blog/residual-dimensionality-expressivity/). Following that line of thought, we ran a systematic set of experiments and ablations with solid overall gains. At the same time, the empirical patterns we observe remain fairly scattered, and our current compute budget is not yet sufficient to establish a unified scaling law, so I am recording these findings and takeaways in this blog post for future research. Guided by the Bitter Lesson from the outset: **expanding a model’s expressivity and maintaining stable optimization naturally involve a trade-off, and finding where that balance sits in multi-stream residuals is the central focus of this work.**

> **Aside**: Ah, these past few months have carried the bitter scent of lemons. In *Love in the Time of Cholera*, the scent of bitter almonds always reminds him of the fate of thwarted love; when it is my research that runs into walls, it tastes like this bitter scent of lemons.

## 1. From MoC to Multi-Channel Grouped Kernels {#intro-en}

When first formulating Modular Connections (MoC), the motivation was straightforward: once `N` parallel residual streams are interleaved channel by channel, scalar mixing in the HC family reduces to a sliding 1D convolution. Under fair iso-compute comparisons on [NextTransformer](https://github.com/Interactive-Active-AI/NextTransformer), retaining Pre-Norm while spending a negligible parameter budget on input-dependent 1D convolutions increases residual diversity—especially after iHC demonstrated that removing mHC’s stream-mixing matrix `H_res` incurs almost no loss. Initially, to safeguard training stability, I considered parameterizing read, write, and mix as banks of convolution and linear-map experts combined via linear routing so every expert receives gradients without routing collapse (see the [MoC Blog](https://selen-suyue.github.io/biosite/post/multi-stream-residuals-convolution-view/?lang=en)). Discussions with colleagues soon clarified that this modular layer was unnecessary:

- A senior pretraining researcher noted that even when sliding linear maps are learnable, enforcing doubly stochastic constraints via post-hoc normalization (as in s²HC) remains functionally close to the permutation mixtures in [mHC-lite](https://arxiv.org/abs/2601.05732). Together with concurrent results from [Hy4](https://huggingface.co/tencent/Hy4) and [SimpleHC](https://arxiv.org/abs/2611.05984), removing stream-to-stream mix rather than imposing doubly stochastic projections is clearly cleaner—and convolution is a far more natural lens for read and write than for mix.
- After reading the MoC post, Haotian sketched a diagram noting that the core insight was opening multi-stream expressivity through convolution, whereas modular routing acted as an extra constraint layer whose hypothesis space is strictly contained within direct input-dependent gating. Modularity trades expressivity for stability, yet once `H_res` is removed, scalar gating is already stable on its own.

Setting modular routing aside simplified the design question: if scalar iHC corresponds to **one 1D convolution kernel shared across all channels (`G = 1`)**, the most direct way to enrich residual expressivity is to generalize that single kernel into multiple channel-grouped kernels.

@@kernels@@

This leads to **MoRE (Multi-channel Residual Enrichment)**. In a 768-wide model with 4 streams interleaved into a `4 × 768` vector, iHC slides 1 length-4, stride-4 read kernel across the entire vector to produce a 768-dim sublayer input and writes back with 1 transposed kernel; MoRE expands this to `G` read/write kernel pairs (e.g., at `G = 8`, every 96 channels share a pair) so distinct channel blocks can specialize across streams while Attention and FFN still execute once at width 768. Structurally, MoRE introduces only **group count `G`** and **low-rank dimension `r`**: on top of iHC’s shared per-stream scalar gate, each channel group adds a zero-mean static bias and a token-dependent low-rank correction generated from an `r`-dim bottleneck on each side.

@@math@@

Two further observations helped define the exact granularity spectrum examined here:

- Xiangdong pointed out that taking group count `G` to its upper limit—equal to channel width `C`—yields channel-wise **Gated Residual (GR)** on both read and write, the expressivity ceiling of multi-channel gating. Yet the [Qwen3.8-Next technical report](https://arxiv.org/html/2608.30320#S2.SS2) retained scalar writes because channel-wise writes offered no gain (and degraded performance in our reproduction). Although `G = C` contains `G = 1` in parameter space, optimization does not recover the scalar solution on its own, indicating that overly fine write granularity harms training stability. Investigating the intermediate spectrum between `G = 1` and `G = C`—much like our earlier findings in OneWM—therefore became our primary objective.
- Around the same time, [Grouped HC (gHC)](https://arxiv.org/abs/2611.31350) proposed assigning distinct scalar gates to functional units within the network. From a convolution viewpoint, channel-grouped kernels naturally encompass unit-level diversity, allowing optimization to allocate multiple kernels per unit or share a kernel across units as needed.

## 2. Main Results & Group Granularity {#sweep-en}

All models are trained on the [NextTransformer](https://github.com/Interactive-Active-AI/NextTransformer) MoE track under [Marin’s compute protocol](https://github.com/marin-community/marin/blob/cd0e932c780e0171c5612658faa0f180a851569e/experiments/grug/moe/README.md) at `d768` (14.07B tokens) and `d1024` (34.06B tokens). Main-table MoRE runs fix `r = 8` with unchanged MoE expert width and <1% additional training FLOPs.

@@results@@

Three observations stand out from Table 1. First, improvements are consistent across scales: all **11 / 11** grouped MoRE runs (`G = 2..256` at `d768`, `G = 8, 16, 32` at `d1024`) outperform same-width `iHC` on full validation BPB, and **9 / 11** outperform `iHC` on 11-task CORE (the two slight dips occur at the coarsest `G = 2` and finest `G = 256` extremes of `d768`), while `d1024` `G = 16` and `G = 32` also surpass the heavier `mHC` baseline on BPB without Sinkhorn mixing. Each configuration is a single-seed run, so consistency here reflects cross-scale directional agreement rather than multi-seed statistical significance. Second, the relative decomposition of gains should be viewed objectively: from single-stream `Standard` to the best `MoRE`, introducing scalar multi-stream residuals (`Standard → iHC`) accounts for **~86%** of the BPB reduction, while channel grouping contributes the remaining **~14%** at virtually zero extra compute. Third, `d768` approaches its BPB floor around `G = 8` (group width 96), whereas `d1024` continues improving from `G = 8` to `16` and `32`, with CORE rising markedly at `G = 16`.

@@protocol@@

### Is Finer Granularity Always Better?

Plotting performance across group counts `G` shows that gains do not increase monotonically; instead, they form a broad plateau across intermediate granularities:

@@trend@@

On `d768`, increasing `G` from 8 to 128 changes full BPB by only `0.000044`, while CORE peaks at `G = 64` before easing at `128` and `256`, placing the favorable region across `G ∈ [8, 64]` (group width `d_g = 12–96`). On `d1024`, `G = 16` and `32` (`d_g = 32–64`) lead simultaneously on BPB and CORE. Two model widths are insufficient to fit an analytical scaling law, but **setting group width around `32–64` channels** provides a reliable practical default.

## 3. Given 128+ Groups, How Many Are Dynamically Active? {#gates-en}

Beyond aggregate scores, we inspected the trained checkpoints to measure whether channel groups operate independently at inference. Crucially, **static offset differences** must be separated from **dynamic independence**: two groups averaging `0.8` and `0.2` still share a single dynamic degree of freedom if they fluctuate in lockstep across tokens. Sampling `N = 6,144` stratified tokens across all 6 validation domains, we report per-token cross-group range (`max − min`), standard deviation, mean-centered pairwise correlation, and **effective dynamic group count (`eff_groups`)**, defined rigorously as follows:

For each sublayer’s read or write gate tensor `H ∈ ℝ^(N × 4 × G)` (`4` streams, `G` groups), we first subtract each `(stream, group)`’s cross-token mean to isolate token-dependent variation and reshape into `H_dyn ∈ ℝ^(G × 4N)`. Taking the singular values `σ_1 ≥ … ≥ σ_G` of `H_dyn` (equivalently, eigenvalues `λ_i = σ_i²` of the `G × G` dynamic covariance `H_dyn H_dyn^⊤`), we normalize their variance shares `p_i = σ_i² / ∑_j σ_j²` and compute the exponential of Shannon spectral entropy (Roy–Vetterli effective rank): `eff_groups = exp(− ∑_{i=1}^G p_i ln p_i) ∈ [1, G]`, averaged across all sublayers. Intuitively, `eff_groups = 1` when all groups move in complete lockstep (`p_1 = 1`), and `eff_groups = k` when `k` orthogonal dynamic patterns carry equal variance (`p_1 = … = p_k = 1/k`).

@@probes@@

The results reveal a remarkably invariant pattern: **whether nominal `G` is set to 8, 256, or channel-wise 768, MoRE’s effective dynamic group count consistently remains near ~2** (`1.9–2.5` across `d768`, `1.5–1.9` across `d1024`). At the same time, the correlation heatmaps and per-layer spread bars confirm that gates do not collapse back to `iHC`’s zero line; rather, they organize into structured, low-dimensional block patterns.

### Does the Low-Rank Bottleneck `r` Limit Effective Groups?

To test whether fixing `r = 8` artificially constrained `eff_groups` near 2, we evaluated `r ∈ {4, 8, 16}` at `d768, G = 16` and tracked two complementary spectral metrics:

- **Latent effective rank (`eff_rank_z ∈ [1, r]`)**: Before projecting out to `G` groups, each side computes an `r`-dimensional dynamic bottleneck vector `z(x) ∈ ℝ^r`. Applying the same spectral-entropy effective rank `exp(− ∑_{i=1}^r q_i ln q_i)` to the `r × r` covariance eigenvalues of mean-centered `z(x)` across 6,144 tokens measures **how many independent dimensions the `r`-dim bottleneck itself utilizes**.
- **Cumulative dynamic gate variance explained (curve below)**: Using the exact same sorted variance shares `p_1 ≥ p_2 ≥ … ≥ p_G` from the SVD / PCA of output dynamic gates `H_dyn` above (averaged over sublayers and Read/Write), we plot the partial sum `∑_{i=1}^k p_i` for `k = 1..10`. This directly shows **what percentage of total token-to-token dynamic gate variance is captured by the top `k` orthogonal principal directions**—explaining why a concentrated spectrum keeps `exp(−∑ p_i ln p_i)` near 2.

@@rankdata@@

This ablation clarifies two points. First, doubling the bottleneck to `r = 16` does not disperse the output gates: latent `z` utilizes roughly half of its capacity (`7.95` read / `7.79` write), and after the readout projection and sigmoid, the first principal mode (`k = 1`) alone explains **~79%** of dynamic gate variance while the top 4 modes (`k = 4`) explain **>97%**, shifting output effective groups only slightly from `2.05 / 2.17` to `2.16 / 2.26`. Conversely, because +1 rank costs roughly 98× the FLOPs of +1 group, reducing MoE expert width from `384` to `352` at `r = 16` to stay within the 1% FLOPs budget noticeably degrades BPB. Second, while cross-token means account for `75.15%` of total correction energy in variance decomposition, they conflate static `b̃` with the non-zero mean of dynamic `z(x)^⊤ ṽ`: causally zeroing static `b̃` in trained models increases validation BPB by `+0.0113`, whereas zeroing dynamic modulation increases BPB by **`+0.0374`** (2.5–3.5× larger across all 6 tested checkpoints). Dynamic gating operates in a low-dimensional subspace, yet drives the majority of the benefit; `r = 4–8` is sufficient at these scales.

## 4. Channel-Wise Writes & Read–Write Coordination {#write-en}

At the `G = C` boundary, we reproduced Qwen3.8-Next’s **GR** (channel-wise read at `r = 40`, per-stream scalar write) alongside its symmetric channel-wise write counterpart **GR-RW** (both integrate per-stream RMSNorm and GatedNorm inside the gate module, differing structurally from MoRE):

@@gr@@

Without a shared per-stream scalar backbone, enabling `r = 40` channel-wise writes in `GR-RW` raises write effective groups to `5.25` (`d768`) and `6.74` (`d1024`)—and **even though only the write gate was modified, read effective groups rise to `6.83` as well**, accompanied by `+0.0025` to `+0.0027` BPB degradation at both scales. Fine-grained writes themselves are not inherently harmful: adding 16-group writes to read-only `MoRE-RO` improves `d768` BPB by `10.6 × 10⁻⁴`, and extending anchored MoRE all the way to channel-wise `G = C = 768 (r = 4)` maintains BPB at **`0.761203`**, outperforming `GR-RW` by `56.7 × 10⁻⁴`. Instability arises when both sides disperse without a shared scalar anchor and low-rank constraint; moreover, because `GR-RW` differs in normalization placement and compute (+3.05% FLOPs), treating it as a direct endpoint on MoRE’s `G`-sweep curve is not a strict like-for-like comparison.

@@grnotes@@

### What Sustains Optimization Stability?

From the perspective of cross-layer signal propagation, features routed into the 4 residual streams by an earlier write gate must be matched by compatible stream preferences in downstream read gates on the same channel group; unconstrained channel-wise dispersion on the write side makes such cross-layer coordination substantially harder. Below, the left panel plots group differentiation (`1 − mean group correlation`) against performance, while the right panel maps read differentiation against write differentiation across both scales:

@@phase@@

Every `MoRE` model from `G = 4` to `G=C/r4` clusters within the balanced `Read ≈ Write` band (`0.20–0.30` on `d768`, `0.13–0.17` on `d1024`), whereas overly coarse `d768 G=2` (where zero-mean centering forces the two groups into exact anti-correlation) and unanchored `GR-RW` enter the high write-spread region (`> 0.38`)—indicating that **moderate, matched read–write differentiation (`Read ≈ Write`) is a key signature of stable training**. Importantly, **lying near the `Read ≈ Write` diagonal in aggregate `1 − corr` does not by itself prove cross-layer channel alignment**, as equal spread on both sides could still be misaddressed across channels. To test positional binding directly, we swapped the learned group corrections between the first 8 and last 8 channel groups on trained `d768 G=16` while leaving feature channels unmoved: validation BPB degraded by **`+0.204`**, more than triple the penalty of zeroing out all group corrections (`+0.062`). Misaligned routing is far more damaging than scalar gating, confirming that learned gates achieve position-bound cross-layer read–write coordination.

## 5. Task Breakdown, Sublayer Roles & Training Cost {#tasks-en}

### Which Downstream Tasks Benefit?

Decomposing `d1024`’s 11 benchmarks into four task clusters compares raw percentage-point changes against CORE-weighted score contributions:

@@clusters@@

In raw accuracy, structured long-webpage extraction (`SWDE`) shows the largest gain at `G = 16` (`+3.24pp`), consistent with grouped streams preserving localized entity cues across depth, though SWDE carries only 5.1% weight in CORE. The primary driver of overall CORE improvement is **Knowledge** (42.6% weight, improving by `+0.66` to `+0.85pp` across all three MoRE runs and contributing `+0.363` points at `G = 16`), whereas STEM and General remain roughly neutral. Current evidence thus indicates that enriching residuals primarily benefits factual recall and long-context extraction rather than multi-step reasoning.

### Attention Favors Grouped Reads; MoE FFN Favors Grouped Writes

Separating **Attention** and **MoE FFN** sublayers across all **14 MoRE checkpoints** (`d768` and `d1024`) reveals a completely consistent structural asymmetry: **in 14 / 14 models, Attention exhibits substantially higher group differentiation on Read than Write, whereas MoE FFN exhibits substantially higher differentiation on Write than Read.** We quantify this division of labor using two complementary metrics:

- **Natural group differentiation (`1 − corr`)**: Without altering model weights, we compute `1 − mean pairwise cross-token group correlation` separately averaged across all Attention sublayers and all MoE FFN sublayers for Read and Write (for instance, on `d768 G=16`, Attention Read/Write is `0.363 / 0.205`, whereas MoE FFN Read/Write reverses to `0.172 / 0.323`).
- **Single-side masking sensitivity (`Causal ΔBPB`)**: Recall that each MoRE gate logit sums the shared per-stream scalar `m_s(x)` and the zero-centered group correction `Δ_{s,g}(x) = b̃_{s,g} + α · z(x)^⊤ ṽ_{s,g}`. Freezing all trained weights, we run **4 separate validation forward passes**—in each pass zeroing out `Δ_{s,g}(x) → 0` (reverting to the shared per-stream scalar gate) on **only one sublayer type and one side** while keeping the other three intact (i.e., masking *only* all Attention Reads, *only* all Attention Writes, *only* all FFN Reads, or *only* all FFN Writes). Sensitivity is measured by the resulting validation loss increase **`ΔBPB = BPB_masked − BPB_intact`**, where a larger `ΔBPB` indicates stronger reliance on channel-grouped routing at that site:

@@intervention@@

Across 6 `d768` checkpoints × 6 validation domains (**36 paired comparisons**), not a single ordering reverses (`36 / 36`): masking grouped Attention Reads consistently incurs a far larger `ΔBPB` penalty than masking Attention Writes (`+0.0750` vs. `+0.0039` six-source mean on `G = 16`), whereas masking grouped MoE FFN Writes consistently incurs a much larger penalty than masking FFN Reads (`+0.0517` vs. `+0.0094`). Functionally, this asymmetry aligns naturally with sublayer roles: Attention aggregates context across tokens, making selective feature extraction before entering the sublayer (Read) paramount; MoE FFN transforms token representations locally, making structured allocation of newly synthesized features back into residual streams (Write) paramount. Because post-hoc masking on jointly trained models only measures learned reliance, strictly validating this architectural hypothesis requires training an asymmetric “Attention grouped-read + FFN grouped-write” model from scratch against its reversed iso-compute control.

In terms of end-to-end 8×H200 training throughput, `d1024 MoRE (G = 16, r = 8)` runs at **`368.1k tok/s`** compared with `398.3k tok/s` for `iHC` (~7.6% overhead) while achieving the highest CORE and SWDE at that scale, making `G = 16, r = 8` our default configuration. Around `d1024 G=16`, we also conducted two controlled component ablations: re-introducing `mHC` Sinkhorn stream mixing slightly degraded validation BPB (`0.690226 → 0.690392`) while reducing throughput by 17.3% (to `304.6k tok/s`); switching gate optimization from Adam to MuonH alongside backbone weights degraded BPB to `0.690701` and CORE to `35.546`. Both ablations confirm that omitting stream-mixing matrices and updating low-rank gates via Adam is the cleaner and more effective recipe.

@@speed@@

## 6. Takeaways {#conclusions-en}

1. **Moderate channel grouping captures remaining multi-stream gains at minimal cost**: With unchanged MoE expert width and <1% extra FLOPs, 11/11 grouped MoRE runs outperform `iHC` on validation BPB (9/11 on CORE). While scalar multi-stream expansion (`Standard → iHC`) accounts for ~86% of total BPB improvement over single-stream residuals, channel grouping delivers the remaining ~14%; **group widths of `32–64` channels** (`G = 16` or `32`) provide a robust default.
2. **Dynamic gating is low-dimensional yet functionally decisive**: Spectral-entropy effective group counts remain near `~2` even at `G = 256` or `G = C`, and the top 4 principal modes already explain >97% of dynamic gate variance even at `r = 16`; nevertheless, causally zeroing dynamic modulation hurts BPB ~3× more than zeroing static bias (`+0.0374` vs. `+0.0113`). Keep `r = 4–8` rather than trading away expert width for higher rank.
3. **Channel-wise write degradation stems from losing the shared scalar anchor, not resolution itself**: Unanchored `GR-RW (r = 40)` causes simultaneous read/write dispersion and BPB regression, whereas anchored `MoRE (G = C, r = 4)` remains stable at full channel resolution (`56.7 × 10⁻⁴` lower BPB than `GR-RW`).
4. **Training is most stable when read and write differentiation remain moderate and matched (`Read ≈ Write`)**: Well-performing `MoRE` runs across both scales cluster tightly within the balanced `Read ≈ Write` band (`1 − corr` around `0.20–0.30` on `d768` and `0.13–0.17` on `d1024`), whereas configurations with excessive write dispersion (`1 − write_corr > 0.38`, such as `GR-RW` and `d768 G=2`) regress; group-swap ablations (`+0.204` vs. `+0.062` BPB when zeroed) confirm that this stability reflects position-bound cross-layer read–write coordination.
5. **Gains concentrate in knowledge and extraction, while sublayers specialize asymmetrically (Attention on reads, MoE FFN on writes)**: Richer residuals primarily improve factual recall and long-webpage extraction (`SWDE`); meanwhile, 14/14 differentiation probes and 36/36 single-side masking evaluations consistently point to an asymmetric Attention-Read + FFN-Write architecture as the most promising simplification to train from scratch.
6. **Keep the training recipe simple**: Omit doubly stochastic stream mixing, fix `r = 8`, and optimize gate parameters with Adam for reliable cross-scale improvements at ~7.6% throughput overhead.

Completing this static checkpoint analysis points naturally to a training-dynamics question: **for a given feature family, do shallower layers establish stream-specific write preferences first and guide deeper readers to follow, or do gradients from deeper read gates drive shallower writers to specialize?** Answering that requires tracking the joint evolution of read and write gates along the training trajectory rather than inspecting converged checkpoints alone.

@@credits@@
{{< /more_blog >}}
