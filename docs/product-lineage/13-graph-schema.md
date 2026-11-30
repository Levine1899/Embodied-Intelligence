# 13 · 图谱与数据结构（DAG Schema）

> 阶段 1 交付物。定义产品谱系唯一正式数据的实体、字段、标识规则、DAG 不变量，以及
> 「完整关系图」与「UI 路线视图」的边界。机器可读实现位于
> `scienceagent/web/product-lineage/data/`。

## 1. 模块与加载顺序

全部为无构建 IIFE，按下列顺序加载（后一个依赖前一个）：

| 顺序 | 文件 | 全局名 | 作用 |
|---|---|---|---|
| 1 | `data/sources.js` | `window.ProductLineageSources` | 来源登记 |
| 2 | `data/products.js` | `window.ProductLineageProducts` | 14 个产品 |
| 3 | `data/processes.js` | `window.ProductLineageProcesses` | 29 个工艺 |
| 4 | `data/facts.js` | `window.ProductLineageFacts` | 86 条事实 |
| 5 | `data/graph.js` | `window.ProductLineageGraph` | 73 节点 / 87 边 |
| 6 | `data/routes.js` | `window.ProductLineageRoutes` | 20 条路线视图 |
| 7 | `data/devices.js` | `window.ProductLineageDevices` | 29 条工艺—设备映射 |
| 8 | `data/validate.js` | `window.ProductLineageValidate` | 校验器 |
| 9 | `data/index.js` | `window.ProductLineageData` | 聚合入口与查询 |

阶段 1 **不**把上述脚本加入 `sandbox.html`；接线属后续阶段。加载时必须保持顺序，
任一模块缺失时 `index.js` 会在 `validation.errors` 里给出 `MODULE_MISSING`。

## 2. 实体与字段

### 2.1 Source（来源）

| 字段 | 类型 | 约束 |
|---|---|---|
| `sourceId` | string | 唯一，`src_` 前缀 |
| `title` | string | 非空 |
| `org` | string | 发布机构 |
| `type` | string | 来源类型（国家标准/政府说明页/企业资料/论文…） |
| `grade` | enum | `A`/`B`/`C`/`D` |
| `url` | string | 官方或原文地址 |
| `published` | string | 发布日期；未知用 `—` |
| `effective` | string | 实施日期；未知用 `—` |
| `retired` | string | 废止日期；无则 `null`/`—` |
| `status` | string | 现行/即将实施/企业公开资料等 |
| `retrieved` | string | 最近核验日期 |
| `scope` | string | 该来源支撑的范围说明 |
| `supports[]` | string[] | 支撑的事实或主题 |

### 2.2 Product（产品）

| 字段 | 类型 | 约束 |
|---|---|---|
| `productId` | string | 唯一，小写下划线 |
| `name` / `nameEn` | string | 中英文名 |
| `tier` | enum | `A` 完整体验 / `B` 基础 / `C` 石化延伸 |
| `category` | enum | `refining_product` / `specialty_oil_byproduct` / `petrochemical_feedstock` / `chemical_intermediate` / `downstream_material` |
| `definition` | string | 产品定义 |
| `feedstock[]` | string[] | 典型原料/馏分（产品节点 ID 或名称） |
| `characteristics[]` | string[] | 基本特点 |
| `uses[]` | string[] | 典型用途 |
| `standardRefs[]` | string[] | 相关标准 |
| `routeIds[]` | string[] | 指向 Route，必须双向一致 |
| `factIds[]` | string[] | 该产品的事实，必须归属本产品 |
| `reviewStatus` | enum | 五级审核状态 |

首期 14 个产品：A 类 `gasoline`/`diesel`/`jet_fuel`；B 类 `lpg`/`lube_base_oil`/`asphalt`/
`paraffin_wax`/`petroleum_coke`；C 类 `naphtha`/`ethylene`/`propylene`/`polyethylene`/
`polypropylene`/`synthetic_fiber`。

### 2.3 Process（工艺）

| 字段 | 类型 | 约束 |
|---|---|---|
| `processId` | string | 唯一，`p_` 前缀 |
| `name` / `nameEn` | string | 工艺名 |
| `category` | string | 分离/转化/精制/调合/石化等 |
| `nodeId` | string | 必须等于 `n_` + `processId` |
| `inputs[]` / `outputs[]` | string[] | 图节点 ID；必须与图中边一致 |
| `description` | string | 工艺说明 |
| `deviceId` | string/null | 关联真实设备 ID；无则 `null` |
| `mappingId` | string | 对应 DeviceMapping |
| `factIds[]` | string[] | 工艺事实 |
| `reviewStatus` | enum | 五级审核状态 |

### 2.4 Fact（事实）

| 字段 | 类型 | 约束 |
|---|---|---|
| `factId` | string | 唯一，`f_` 前缀 |
| `subjectType` | enum | `product` / `process` |
| `subjectId` | string | 必须存在且归属一致 |
| `factType` | string | definition/standard/route/characteristics/use/composition/role… |
| `factText` | string | 事实正文（不写无出处的数值） |
| `sourceRefs[]` | string[] | 至少 1 个 Source |
| `locator` | string | 来源内定位：条款/章节/表格/页面段落 |
| `reviewStatus` | enum | `draft`/`source_verified`/`technical_reviewed`/`approved`/`retired` |

`source_verified` 的事实不得只由 D 级来源支撑；`approved` 不允许由数据文件自行声明。

### 2.5 GraphNode（图节点）

```js
{ nodeId: 'n_naphtha', label: '石脑油', nodeType: 'fraction' }
{ nodeId: 'n_p_atm_distillation', label: '常压蒸馏', nodeType: 'process', processId: 'p_atm_distillation' }
{ nodeId: 'n_gasoline', label: '汽油', nodeType: 'product', productId: 'gasoline' }
```

| 字段 | 类型 | 约束 |
|---|---|---|
| `nodeId` | string | 唯一，`n_` 前缀 |
| `label` | string | 展示名 |
| `nodeType` | enum | 见 §3 |
| `productId` / `processId` | string | 仅对应类型节点出现 |

任务要求的 Feedstock/Fraction、Intermediate、Blend 不单独建实体类，而由
`nodeType` 区分、共享 GraphNode 结构；语义完整，且避免同一物料在图上出现两份。

### 2.6 GraphEdge（图边）

| 字段 | 类型 | 约束 |
|---|---|---|
| `edgeId` | string | 唯一，`e_` 前缀 |
| `from` / `to` | string | 必须存在，禁止自环 |
| `relation` | enum | 见 §4 |
| `note` | string | 可选语义说明 |

### 2.7 Route（路线视图）

Route 是「某个产品的一条可讲述路线」，不是图的副本。

| 字段 | 类型 | 约束 |
|---|---|---|
| `routeId` | string | 唯一，`r_` 前缀 |
| `productId` | string | 路线终点产品 |
| `name` / `summary` | string | 展示名与说明 |
| `kind` | enum | `primary` / `alternative` / `blend` |
| `branches[]` | object[] | `{branchId,label,edges[]}`；每条 `edges` 连续且以 mergeNode 或产品节点收束 |
| `mergeNode` | string/null | 分支汇合节点；无汇合为 `null` |
| `tailEdges[]` | string[] | 汇合后的公共尾链 |
| `branchPoints[]` | object[] | `{nodeId,type,note}`，用于 UI 标出分支/汇合 |
| `edgeIds[]` | string[] | 由 branches+tailEdges 自动派生去重，供校验 |
| `reviewStatus` | enum | 五级审核状态 |
| `notes` | string | 路线适用说明/限制 |

### 2.8 DeviceMapping（工艺—设备映射）

| 字段 | 类型 | 约束 |
|---|---|---|
| `mappingId` | string | `dm_` + processId |
| `processId` | string | 必须存在 |
| `deviceId` | string/null | 来自阶段 0 registry 的真实 objectId |
| `deviceLabel` | string/null | 设备显示名 |
| `modelPath` | string/null | 真实模型路径 |
| `hasRealModel` | boolean | 是否真实模型 |
| `representation` | enum | `real` / `none` |
| `locatable` | boolean | 是否可定位 |
| `locator` | string/null | 定位接口（如 `__l4.hotspotPoint("atm") / __l4.selectHotspot("atm")`） |
| `l4Hotspot` | enum/null | `atm`/`vacuum`/`heater`/`feed` |
| `mappingStatus` | enum | `verified`/`partial`/`visual_only`/`none` |
| `note` | string | 限制说明 |

## 3. 节点类型

| nodeType | 含义 | 首期数量 |
|---|---|---|
| `feedstock` | 外部原料/进料 | 5 |
| `fraction` | 蒸馏/分离得到的馏分 | 8 |
| `process` | 加工工艺 | 29 |
| `intermediate` | 中间体、调合组分、精制中间物 | 17 |
| `blend` | 调合池 | 1 |
| `product` | 最终产品 | 13 |

合计 73 个节点。注意 `naphtha` 是 `fraction`（炼油馏分/石化原料），不是 `product`；
汽油调合池 `n_gasoline_blend` 是 `blend`，汽油产品是 `n_gasoline`。

## 4. 边关系语义

| relation | 语义 | 是否必经 |
|---|---|---|
| `feed` | 作为进料进入工艺 | 视路线而定 |
| `produces` | 工艺产出某物料/产品 | 视路线而定 |
| `split` | 同一物流分流到多条并行支路 | 分流 |
| `blend_component` | 作为调合组分进入调合池 | 调合路线 |
| `treatment` | 进入精制/处理单元 | 视路线而定 |
| `alternative` | 替代来源/替代路线，**不是串联必经步骤** | 替代 |

首期 87 条边：`feed` 31、`produces` 47、`treatment` 1（`e_hdtn_feed`）、
`blend_component` 5、`alternative` 3（`e_ngl_alt`、`e_pdh_alt`、`e_mto_alt`）。

替代语义的硬约束：
- 替代边不得出现在非替代路线里；
- 替代路线必须包含至少一条 `alternative` 边；
- 在 UI 上替代路线与主路线并列展示，不串成一条链。

## 5. DAG 不变量（10 条）

| # | 不变量 | 校验方式 |
|---|---|---|
| 1 | 节点 ID 唯一 | `NODE_DUPLICATE` |
| 2 | 边引用有效（起终点存在） | `EDGE_FROM` / `EDGE_TO` |
| 3 | 节点可达 | 从全部 feedstock 前向 BFS；`DAG_UNREACHABLE` |
| 4 | 无未说明环路 | DFS 三色；`DAG_CYCLE` |
| 5 | 输入/输出关系完整 | 工艺节点必须有入边与出边；`DAG_PROCESS_INPUT`/`DAG_PROCESS_OUTPUT` |
| 6 | 分支与汇合有效 | 每条 branch 内部边连续、末边终点=mergeNode；尾链从 mergeNode 起连续；`ROUTE_DISCONNECTED`/`ROUTE_MERGE`/`ROUTE_TAIL_*` |
| 7 | 替代路线不被画成串联必经 | `ROUTE_ALT_EDGE` / `ROUTE_ALT_IN_PRIMARY` |
| 8 | 每个最终产品可追溯来源 | 产品节点必须有入边；路线终点必须是 `n_`+productId；`DAG_PRODUCT_SOURCE`/`ROUTE_TERMINAL` |
| 9 | 无层级矛盾 | 层级约定 + 下游材料不得直连常减压；`PRODUCT_LAYER`/`LAYER_SHORTCUT` |
| 10 | 一个工艺可多输入多输出 | 数据结构与校验均允许；`f_diesel_hdt` 的柴油+ LCO、加氢裂化的三种进料即为实例 |

## 6. 汽油的多分支—汇合（范例）

```
直馏石脑油 ─────────────┐
重整生成油 ─────────────┤
异构化油 ───────────────┼──▶ n_gasoline_blend ──▶ p_blending_gasoline ──▶ n_gasoline
烷基化油 ───────────────┤
FCC 石脑油（经加氢处理）─┘
```

- 5 条 `blend_component` 边汇入 `n_gasoline_blend`；
- 公共尾链 `e_blend_feed` → `e_blend_out` 不属于任何单条分支；
- 因此「一台装置直接生产全部汽油」在数据结构上不可能成立：汽油节点的唯一入边来自调合工艺。

## 7. 完整图与路线视图的边界

- **图**回答「存在哪些物料—工艺关系」，允许一个工艺多输入多输出、允许交叉连接；
- **路线**回答「某个产品可以怎样被讲述」，必须是图上的连续子路径；
- 路线不得新增图里不存在的边；路线也不要求覆盖全部入边（例如汽油路线只取 5 条调合组分，
  不展开每条组分的全部上游）；
- UI 只消费 Route，不直接消费全图；后续若要「全图模式」，直接读 Graph。

## 8. 扩展规则

新增一个工艺时，必须同时补齐：

1. `processes.js` 条目（含 `nodeId`、inputs/outputs）；
2. `graph.js` 的工艺节点与全部输入/输出边；
3. `devices.js` 的 DeviceMapping（没有设备也要显式 `none`）；
4. 至少一条工艺 Fact 及来源；
5. 若该工艺进入某产品路线，更新 `routes.js` 与产品 `routeIds`；
6. 运行 `node scienceagent/tools/validate-product-lineage.mjs` 与数据测试。

禁止：只加节点不加边、只加边不登记来源、用 D 级来源支撑 `source_verified`、
把替代关系画成必经串联、给没有模型的工艺虚构 `deviceId`。
