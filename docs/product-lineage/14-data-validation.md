# 14 · 数据校验与测试

> 阶段 1 交付物。说明如何验证产品谱系数据、当前验证结果、校验码目录、审核状态口径、
> 已知限制与回归方式。

## 1. 运行方式

```powershell
# 1) 数据校验（人类可读）
node scienceagent/tools/validate-product-lineage.mjs

# 2) 机器可读
node scienceagent/tools/validate-product-lineage.mjs --json

# 3) 数据测试
node --test scienceagent/tests/product-lineage-data.test.mjs

# 4) 语法检查（全部数据 JS）
node --check scienceagent/web/product-lineage/data/sources.js
node --check scienceagent/web/product-lineage/data/products.js
node --check scienceagent/web/product-lineage/data/processes.js
node --check scienceagent/web/product-lineage/data/facts.js
node --check scienceagent/web/product-lineage/data/graph.js
node --check scienceagent/web/product-lineage/data/routes.js
node --check scienceagent/web/product-lineage/data/devices.js
node --check scienceagent/web/product-lineage/data/validate.js
node --check scienceagent/web/product-lineage/data/index.js
```

CLI 退出码：`0` 通过；`1` 有校验错误；`2` 数据文件加载失败。

## 2. 当前结果（阶段 1 收尾）

```
✓ 产品谱系数据校验通过
  来源 23 · 产品 14 · 工艺 29 · 事实 86
  图节点 73 · 图边 87 · 路线 20
  可定位工艺：p_atm_distillation, p_vacuum_distillation
```

```
node --test scienceagent/tests/product-lineage-data.test.mjs
# 11 tests / 11 pass
```

审核分布：`source_verified` 68 条，`draft` 18 条，`technical_reviewed` 0 条，
`approved` 0 条，`retired` 0 条。**没有任何内容被模型自宣为 approved。**

## 3. 校验覆盖与错误码

### 3.1 来源与事实

| 检查 | 错误码 |
|---|---|
| 来源 ID 唯一 | `SOURCE_DUPLICATE` |
| 来源必填字段/等级合法 | `SOURCE_FIELD` / `SOURCE_GRADE` |
| 来源不得自宣 approved | `SOURCE_APPROVED` |
| 事实 ID 唯一、主体存在且归属一致 | `FACT_DUPLICATE` / `FACT_SUBJECT` / `PRODUCT_FACT_OWNER` / `PROCESS_FACT_OWNER` |
| 事实至少 1 个有效来源 | `FACT_SOURCE` / `FACT_SOURCE_REF` |
| 事实必须有定位信息 | `FACT_LOCATOR` |
| `source_verified` 不得只靠 D 级来源 | `FACT_GRADE_D` |
| 审核状态合法、不得自宣 approved | `FACT_REVIEW` / `FACT_APPROVED` |
| 产品/工艺引用的 factIds 必须存在 | `PRODUCT_FACT_MISSING` / `PROCESS_FACT_MISSING` |

### 3.2 产品与层级

| 检查 | 错误码 |
|---|---|
| 产品 ID 唯一、tier/category 合法 | `PRODUCT_DUPLICATE` / `PRODUCT_TIER` / `PRODUCT_CATEGORY` |
| 定义、原料、路线、事实必填 | `PRODUCT_DEF` / `PRODUCT_FEED` / `PRODUCT_ROUTE` / `PRODUCT_FACT` |
| 产品引用的路线必须存在且归属自己 | `PRODUCT_ROUTE_MISSING` / `PRODUCT_ROUTE_OWNER` |
| 层级约定（石脑油/乙烯丙烯/下游材料） | `PRODUCT_LAYER` |
| 下游材料不得直连常减压 | `LAYER_SHORTCUT` |

### 3.3 图（DAG 10 条）

| 任务要求 | 错误码 |
|---|---|
| 节点 ID 唯一 | `NODE_DUPLICATE` |
| 边引用有效 | `EDGE_FROM` / `EDGE_TO` |
| 节点可达 | `DAG_UNREACHABLE` |
| 无未说明环路 | `DAG_CYCLE` |
| 输入/输出完整 | `DAG_PROCESS_INPUT` / `DAG_PROCESS_OUTPUT` / `DAG_PRODUCT_SOURCE` |
| 分支与汇合有效 | `ROUTE_DISCONNECTED` / `ROUTE_MERGE` / `ROUTE_TAIL_START` / `ROUTE_TAIL_DISCONNECTED` |
| 替代不被误画为串联 | `ROUTE_ALT_EDGE` / `ROUTE_ALT_IN_PRIMARY` |
| 产品可追溯来源 | `ROUTE_TERMINAL` + `DAG_PRODUCT_SOURCE` |
| 无层级矛盾 | `PRODUCT_LAYER` / `LAYER_SHORTCUT` |
| 一工艺多输入多输出 | 结构允许；`PROCESS_INPUT`/`PROCESS_OUTPUT` 只要求非空 |

### 3.4 路线与设备

| 检查 | 错误码 |
|---|---|
| 路线 ID 唯一、kind 合法、products 存在 | `ROUTE_DUPLICATE` / `ROUTE_KIND` / `ROUTE_PRODUCT` |
| 分支非空、边存在且连续 | `ROUTE_BRANCH` / `ROUTE_EMPTY` / `ROUTE_EDGE_MISSING` / `ROUTE_DISCONNECTED` |
| 汽油必须多分支调合 | `GASOLINE_BLEND_NODE` / `GASOLINE_BLEND_COMPONENTS` / `GASOLINE_ROUTE_BRANCHES` |
| 每个工艺必须有设备映射（无设备也要 none） | `DEVICE_MISSING` / `DEVICE_PROCESS` / `DEVICE_DUPLICATE` |
| 可定位声明必须自洽 | `DEVICE_LOCATABLE_NO_DEVICE` / `DEVICE_LOCATABLE_NO_INTERFACE` / `DEVICE_HOTSPOT` |
| 真实模型声明必须带模型路径 | `DEVICE_MODEL_PATH` / `DEVICE_REPRESENTATION` |

## 4. 数据测试覆盖（11 条）

`scienceagent/tests/product-lineage-data.test.mjs`：

1. 8 个数据模块均可加载，导出名正确；
2. `validate().ok === true`；
3. 计数：14 产品 / 23 来源 / 29 工艺 / 20 路线 / 73 节点 / 87 边 / 29 设备映射；
4. A3 + B5 + C6 的 tier 分布；
5. 汽油路线 ≥5 分支，`blend_component` 入边 ≥5；
6. `alternative` 路线 ≥4，且均含 `alternative` 边；
7. 下游材料（PE/PP/纤维）与乙烯/丙烯不直连常减压；
8. 每个产品至少 1 条路线、至少 1 条事实；
9. 可定位工艺恰为常压塔、减压塔两个；
10. `source_verified` 事实不含仅 D 级来源；
11. 事实/来源引用无孤立 ID。

测试用 `new Function('window', code)` 在宿主 realm 执行数据文件，避免 `vm` 跨 realm
数组原型导致 `deepStrictEqual` 误判。

## 5. 审核状态与准入门槛

| 状态 | 含义 | 首期使用 |
|---|---|---|
| `draft` | 依据不足或仅标题级来源 | 18 条 |
| `source_verified` | 已读取来源正文并逐条核对 | 68 条 |
| `technical_reviewed` | 工艺/炼油专业人员复核 | 0 条 |
| `approved` | 项目负责人批准，需审核记录 | 0 条 |
| `retired` | 已废止/被替代 | 0 条 |

准入门槛：
- 进入正式可信展示的事实至少 `source_verified`；
- `draft` 只能出现在「待核验/资料补充」区域，不得进入产品卡主叙述；
- `approved` 必须由项目负责人确认并保留审核记录，模型不得自行设置。

### 5.1 18 条 draft 清单与原因

| factId | 原因 |
|---|---|
| `f_lube_route_extraction` | 溶剂精制正文未逐页读取，只有课程目录 |
| `f_lube_use` | 缺少标准/协会级用途来源 |
| `f_paraffin_use` | 用途分类只有行业文章 |
| `f_ethylene_use` | 用途细节只有报告级概述 |
| `f_pe_def` / `f_pe_route` / `f_pe_use` | 聚合工艺正文未取得可定位来源 |
| `f_pp_route` / `f_pp_use` | 同上（住友 PDF 不可用） |
| `f_hdt_naphtha_role` | 石脑油加氢处理细节未逐页核验 |
| `f_extract_role` | 精制溶剂选择细节未核验 |
| `f_hydrofinish_role` | 加氢补充精制条件未核验 |
| `f_c3split_role` | 仅取得 C2/C3 分离综述题录 |
| `f_pe_poly_role` / `f_pp_poly_role` | 聚合反应器类型未取得正文 |
| `f_eo_role` / `f_meg_role` / `f_pta_role` | 工艺条件未逐段核验，仅保留已核验的 PTA+MEG 关系 |

## 6. 已知限制

1. **未取得标准全文**：只核验标准身份、状态、适用范围与日期；未写具体限值数值。
2. **C 类下游聚合**：PE/PP 的工艺细节不足以支撑 `source_verified`，保持 draft。
3. **产品 UI 未实现**：本阶段不加载数据到页面，`index.js` 只做聚合与查询。
4. **三维映射只覆盖 2 个真实设备**：常压塔、减压塔；其余工艺显式 `none`。
5. **路线视图是子图**：不覆盖全部入边，不能把 Route 当作完整工艺图。
6. **无自动来源抓取**：来源状态需人工按 `retrieved` 日期复核。

## 7. 回归与变更流程

1. 改数据 → 跑 CLI → 跑测试 → 跑 `node --check`；
2. 新增来源先登记 `sources.js`，再写 `facts.js`，最后改产品/工艺/路线；
3. 新增路线必须引用既有边；新增边必须同时补节点与工艺 inputs/outputs；
4. 新增可定位设备必须有阶段 0 的真实 objectId、模型路径与热点接口，否则保持 `none`；
5. 任何 `approved` 变更必须附审核记录（后续阶段引入审核台账后再启用）。

## 8. 阶段 1 验收对照

| 验收问题 | 证据 |
|---|---|
| 首期范围与完成状态 | `10-product-knowledge.md` §1；14 产品全部有定义/事实/路线 |
| 每条重要事实的来源 | `12-source-evidence.md` §2（86 条逐条绑定）；`facts.js` |
| 汽油多组分如何分支汇合 | `11-route-matrix.md` §2.1；`routes.js:r_gasoline_blend`；本文件 §3.3 汽油校验 |
| 柴油/航煤典型路线 | `11-route-matrix.md` §2.2/§2.3（加氢处理 + 加氢裂化） |
| 石脑油→乙烯/丙烯→下游层级 | `13-graph-schema.md` §3/§6；`graph.js` 裂解/分离/聚合链 |
| 哪些是替代路线 | `11-route-matrix.md` §3；4 条 alternative 路线 |
| 哪些工艺有真实三维映射 | `10-product-knowledge.md` §6；`devices.js` 常压塔/减压塔 |
| 哪些内容仍待核验 | 本文件 §5.1；`12-source-evidence.md` §4 |
