# 11 · 典型路线矩阵

> 阶段 1 交付物。机器可读路线在 `scienceagent/web/product-lineage/data/routes.js`，
> 底层完整关系图在 `graph.js`。本文说明「某产品的典型路线视图」如何从 DAG 中截取，
> 以及首期 20 条路线的分支、汇合与替代关系。
>
> 核心原则：**完整关系图 ≠ UI 路线视图**。路线视图只是对 DAG 的一次有向截取，
> 不能反过来为了 UI 简单而删掉图里的多输入、多产物或替代边。

## 1. 路线总表

| routeId | 产品 | kind | 分支 | 汇合节点 | 边数 | 审核 |
|---|---|---|---|---|---|---|
| `r_gasoline_blend` | 汽油 | blend | 5：直馏石脑油 / 重整 / 异构化 / 烷基化 / FCC 石脑油加氢 | `n_gasoline_blend` | 24 | source_verified |
| `r_diesel_hydrotreat` | 柴油 | primary | 1（双输入：柴油馏分 + LCO） | — | 4 | source_verified |
| `r_diesel_hydrocracking` | 柴油 | primary | 1（三输入：VGO/CGO/DAO） | — | 6 | source_verified |
| `r_jet_hydrotreat` | 航空煤油 | primary | 1 | — | 4 | source_verified |
| `r_jet_hydrocracking` | 航空煤油 | primary | 1（三输入） | — | 6 | source_verified |
| `r_lpg_refinery` | LPG | primary | 2：FCC 副产 / 焦化副产 | `n_lpg` | 9 | source_verified |
| `r_lpg_ngl` | LPG | alternative | 1（NGL 分馏） | — | 2 | source_verified |
| `r_lube_solvent` | 润滑油基础油 | primary | 1（精制→脱蜡→补充精制） | — | 10 | source_verified |
| `r_asphalt_solvent` | 沥青 | primary | 1（渣油→脱沥青） | — | 6 | source_verified |
| `r_paraffin_wax` | 石蜡 | primary | 1（脱蜡→脱油→精制） | — | 10 | source_verified |
| `r_petroleum_coke` | 石油焦 | primary | 1（渣油→焦化） | — | 6 | source_verified |
| `r_naphtha` | 石脑油 | primary | 1（常压蒸馏馏分） | — | 2 | source_verified |
| `r_ethylene_cracking` | 乙烯 | primary | 1（石脑油蒸汽裂解） | — | 4 | source_verified |
| `r_ethylene_mto` | 乙烯 | alternative | 1（甲醇制烯烃） | — | 2 | source_verified |
| `r_propylene_cracking` | 丙烯 | primary | 1（裂解副产+C3 分离） | — | 6 | source_verified |
| `r_propylene_pdh` | 丙烯 | alternative | 1（丙烷脱氢） | — | 2 | source_verified |
| `r_propylene_mto` | 丙烯 | alternative | 1（甲醇制烯烃） | — | 2 | source_verified |
| `r_polyethylene` | 聚乙烯 | primary | 1（乙烯聚合） | — | 6 | draft |
| `r_polypropylene` | 聚丙烯 | primary | 1（丙烯聚合） | — | 8 | source_verified |
| `r_polyester_fiber` | 合成纤维 | primary | 2：MEG / PTA | `n_p_pet_polycondensation` | 15 | source_verified |

合计：1 条 blend、4 条 alternative、15 条 primary。

## 2. A 类路线

### 2.1 汽油：五组分分支 + 调合汇合

`r_gasoline_blend` 的分支不是「五个步骤」，而是**五条并行支路**，在调合池汇合：

| 分支 | 边链（edgeId） | 说明 |
|---|---|---|
| b_straight_run_naphtha | `e_atm_feed` → `e_atm_naphtha` → `e_blend_naphtha` | 直馏石脑油直接作组分 |
| b_reformate | `e_atm_feed` → `e_atm_naphtha` → `e_ref_feed` → `e_ref_out` → `e_blend_reformate` | 石脑油重整→高辛烷生成油 |
| b_isomerate | `e_atm_feed` → `e_atm_light_naphtha` → `e_isom_feed` → `e_isom_out` → `e_blend_isomerate` | 轻石脑油异构化提辛烷 |
| b_alkylate | `e_atm_feed` → `e_atm_residue` → `e_vac_feed` → `e_vac_vgo` → `e_fcc_feed_vgo` → `e_fcc_lpg` → `e_alk_feed` → `e_alk_out` → `e_blend_alkylate` | 常压渣油→减压瓦斯油→FCC LPG→烷基化 |
| b_fcc_naphtha | `e_atm_feed` → `e_atm_residue` → `e_vac_feed` → `e_vac_vgo` → `e_fcc_feed_vgo` → `e_fcc_naphtha` → `e_hdtn_feed` → `e_hdtn_out` → `e_blend_fcc` | FCC 汽油经加氢处理后调合 |

> 每条分支都从 `e_atm_feed` 开始，是因为图的边必须保持从原油到下游的连续路径；
> 这段共享上游不是「五个步骤」，而是五条并行支路共同经过的前缀。分支在
> `n_gasoline_blend` 汇合，`e_blend_naphtha`/`e_blend_reformate`/`e_blend_isomerate`/
> `e_blend_alkylate`/`e_blend_fcc` 是五条 `blend_component` 入边。

汇合后：`n_gasoline_blend` → `e_blend_feed` → `p_blending_gasoline` → `e_blend_out` → `n_gasoline`。
注意同一上游边（如 `e_atm_naphtha`）会出现在多条分支里，这是**同一原料被多条路线引用**，
不是重复边；校验器不把跨分支的重复边视为错误。

### 2.2 柴油：两条并列路线

- 加氢精制（`r_diesel_hydrotreat`）：
  `e_atm_diesel` → `e_hdtd_feed_diesel` → `p_hydrotreating_diesel` → `e_hdtd_out` → `n_diesel`；
  另一输入 `e_hdtd_feed_lco`（FCC LCO）汇入同一工艺节点。
- 加氢裂化（`r_diesel_hydrocracking`）：
  `e_hc_feed_vgo` / `e_hc_feed_cgo` / `e_hc_feed_dao` → `p_hydrocracking` → `e_hc_diesel` → `n_diesel`。

两条路线是**替代/并行**关系，不是「先精制再裂化」的串联。

### 2.3 航空煤油：两条并列路线

- 煤油加氢处理（`r_jet_hydrotreat`）：
  `e_atm_kerosene` → `e_hdtk_feed` → `p_hydrotreating_kerosene` → `e_hdtk_out` → `n_jet_fuel`。
- 加氢裂化（`r_jet_hydrocracking`）：
  `e_hc_feed_vgo` / `e_hc_feed_cgo` / `e_hc_feed_dao` → `p_hydrocracking` → `e_hc_jet` → `n_jet_fuel`。

加氢裂化同时产航煤、柴油、石脑油（一对多产物），路线视图只取目标产品那一条边，
但底层图保留 `e_hc_diesel`、`e_hc_naphtha`。

## 3. B 类路线

- **LPG（炼厂副产，`r_lpg_refinery`）**：FCC 支路
  `e_fcc_feed_vgo` → `e_fcc_lpg` → `n_lpg`；焦化支路 `e_coke_feed` → `e_coke_lpg` → `n_lpg`。
  两条支路在 `n_lpg` 汇合。
- **LPG（NGL 替代，`r_lpg_ngl`）**：`e_ngl_alt` → `p_ngl_fractionation` → `e_ngl_lpg` → `n_lpg`；
  同时副产丙烷（`e_ngl_propane`），是替代来源而非必经步骤。
- **润滑油基础油（`r_lube_solvent`）**：减压馏分油 → 溶剂精制（`e_ext_feed`/`e_ext_out`）→
  糠醛精制油 `n_raffinate` → 溶剂脱蜡（`e_dw_feed`/`e_dw_oil`）→ 脱蜡油 → 补充精制
  （`e_hf_feed`/`e_hf_out`）→ 基础油；脱蜡同时产蜡膏 `e_dw_wax`（多产物）。
- **沥青（`r_asphalt_solvent`）**：`e_da_feed` → `p_solvent_deasphalting` → `e_da_asphalt` → `n_asphalt`；
  同时产脱沥青油 `e_da_dao`，后者可进加氢裂化（图中有边，路线视图不展开）。
- **石蜡（`r_paraffin_wax`）**：减压馏分 → 精制 → 脱蜡 → `n_slack_wax` → 脱油（`e_deoil_feed`/`e_deoil_out`）
  → 石蜡；脱油同时得蜡下油（图中保留，不单列）。
- **石油焦（`r_petroleum_coke`）**：`e_coke_feed` → `p_delayed_coking` → `e_coke_out` → `n_petroleum_coke`；
  同工艺还产焦化蜡油 `e_coke_gasoil` 与 LPG `e_coke_lpg`。

## 4. C 类路线

- **石脑油（`r_naphtha`）**：`e_atm_feed` → `e_atm_naphtha` → `n_naphtha`；只表达「常压蒸馏馏分」，
  不把石脑油写成装置产物以外的神秘原料。
- **乙烯（`r_ethylene_cracking`）**：`e_atm_naphtha` → `e_crack_feed` → `p_steam_cracking` → `e_crack_c2` → `n_ethylene`。
  蒸汽裂解同时产 C3 馏分（`e_crack_c3`）与其它副产，路线视图只取乙烯。
- **乙烯（MTO，`r_ethylene_mto`）**：`e_mto_alt` → `p_mto` → `e_mto_c2` → `n_ethylene`。
  甲醇原料不标为石油，明确为替代来源。
- **丙烯（裂解，`r_propylene_cracking`）**：`e_crack_c3` → `n_c3_fraction` → `e_c3_feed` →
  `p_c3_splitter` → `e_c3_propylene` → `n_propylene`；同时产丙烷 `e_c3_propane`。
- **丙烯（PDH，`r_propylene_pdh`）**：`e_pdh_alt`（外购丙烷）→ `p_pdh` → `e_pdh_out` → `n_propylene`。
- **丙烯（MTO，`r_propylene_mto`）**：`e_mto_alt` → `p_mto` → `e_mto_c3` → `n_propylene`。
- **聚乙烯（`r_polyethylene`）**：`e_pe_feed` → `p_pe_polymerization` → `e_pe_out` → `n_polyethylene`。
  聚合细节仍为 draft（见 14 文档）。
- **聚丙烯（`r_polypropylene`）**：`e_pp_feed` → `p_pp_polymerization` → `e_pp_out` → `n_polypropylene`。
- **合成纤维（`r_polyester_fiber`）**：两条输入分支汇合：
  - MEG：`e_eo_feed` → `p_ethylene_oxide` → `e_eo_out` → `n_eo` → `e_meg_feed` → `p_meg_synthesis` → `e_meg_out` → `n_meg`；
  - PTA：`e_pta_feed` → `p_pta_production` → `e_pta_out` → `n_pta`；
  - 汇合：`n_pta` + `n_meg` → `e_pet_feed_pta` / `e_pet_feed_meg` → `p_pet_polycondensation` → `e_pet_out` → `n_pet` →
    `e_spin_feed` → `p_melt_spinning` → `e_spin_out` → `n_synthetic_fiber`。

## 5. 替代路线（不得画成串联必经）

4 条 `kind=alternative` 路线，首边均为 `alternative`：

1. `r_lpg_ngl`：`e_ngl_alt`（NGL → NGL 分馏）。
2. `r_ethylene_mto`：`e_mto_alt`（甲醇 → MTO）。
3. `r_propylene_pdh`：`e_pdh_alt`（外购丙烷 → PDH）。
4. `r_propylene_mto`：`e_mto_alt`（甲醇 → MTO）。

`r_propylene_cracking` 是主路线（裂解联产），不标 alternative；它和 PDH/MTO 并列，
表示「丙烯来源多元」。校验器禁止非替代路线引用 `alternative` 边（`ROUTE_ALT_IN_PRIMARY`），
也禁止替代路线缺少 `alternative` 边（`ROUTE_ALT_EDGE`）。

## 6. 分支与汇合清单

| 汇合/多输入处 | 类型 | 输入 |
|---|---|---|
| `n_gasoline_blend` | blend 汇合 | 直馏石脑油、reformate、isomerate、alkylate、加氢 FCC 石脑油（5 条 `blend_component`） |
| `n_lpg` | 产物汇合 | FCC LPG、焦化 LPG、NGL LPG（路线视图取两条炼厂支路） |
| `p_hydrotreating_diesel` | 多输入工艺 | 柴油馏分、LCO |
| `p_hydrocracking` | 多输入工艺 | VGO、CGO、DAO |
| `p_fcc` | 多输入工艺 | VGO、CGO |
| `p_pet_polycondensation` | 多输入工艺 | PTA、MEG |
| `p_blending_gasoline` | 调合工艺 | 调合池（上游 5 组分） |

多产物点：加氢裂化（航煤/柴油/石脑油）、FCC（FCC 石脑油/LCO/LPG）、
延迟焦化（石油焦/焦化蜡油/LPG）、蒸汽裂解（乙烯/C3 馏分）、
C3 分离（丙烯/丙烷）、脱蜡（脱蜡油/蜡膏）、脱沥青（沥青/DAO）。

## 7. 路线与图的边界

- 路线的 `edgeIds` 必须全部存在于 `graph.edges`；校验器逐条检查（`ROUTE_EDGE_MISSING`）。
- 路线可跨分支复用同一条上游边（如 `e_atm_naphtha`），这是视图截取，不是图重复。
- 路线终止节点必须是 `n_<productId>`；有 `mergeNode` 时尾链必须从汇合点继续到产品节点。
- 图中存在但未被任何路线引用的边是允许的（例如 `e_da_dao` 供加氢裂化使用），
  它们属于完整关系图，不强制出现在 UI 路线里。
