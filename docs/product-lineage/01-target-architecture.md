# 01 · 产品谱系目标架构

> 本文档是**设计**，不是实施记录。所有改动都尚未发生。
> 约束：不新增独立页面/路由；不引入构建步骤；不改变现有章节树、AI 面板与镜头控制；不设计新的 AI 问答/推荐/动作/Agent 能力。

---

## 1. 目标与边界

### 1.1 目标

在现有沉浸式讲解的 **L5 产品去向**中，增加“石油产品谱系”能力：

1. 展示从原油到终端产品的**工艺 DAG**（支持分支与汇合）；
2. 每个产品有**事实条目与资料来源**；
3. 产品/工艺节点可在三维场景中以**节点 + 分类区域**呈现；
4. 可选择一条路线并**高亮**；
5. 可从工艺节点**定位到 L4 的真实设备**（有模型/热点者）；
6. 产品探索与 M5 知识挑战**事件语义隔离**；
7. 产品与路线状态可**保存/恢复**（含跨场景 handoff）；
8. 有可运行的**数据/DAG/状态测试**。

### 1.2 非目标（本期明确不做）

- 不做新的 AI 问答、AI 推荐、AI 动作、Agent 增强；
- 不改 `ai.js` 的问答流程与模型协议；
- 不新增 `AIActions` 动作；
- 不重构 L1–L4 的玩法；
- 不做独立页面、独立路由、独立构建；
- 不伪造不存在的设备模型或热点。

---

## 2. 设计原则

1. **接入现有 L5，而不是另起一屏**：L5 已有 `__lvlEntry(4, …)`、独立相机、`stage.use`、程序化几何与拾取，谱系复用这些能力。
2. **事件语义分层**：探索与挑战不能共用 `select_product`（见 00 文档 12.5）。
3. **状态与渲染分离**：产品/路线状态放独立模块，不塞进 `PETRO_DEVICE_STATE`，不依赖 L5 闭包。
4. **数据可测试**：产品、事实、DAG、状态机都是纯 JS 数据/纯函数，能被 `node:test` 直接加载。
5. **证据优先**：设备定位只使用已核实存在模型/热点的对象；没有模型的工艺只做知识节点。
6. **增量、可回退**：对旧文件的修改控制在“新增可选参数/回调/字段”，默认行为不变。

---

## 3. 模块与目录结构

### 3.1 建议目录

```
scienceagent/web/
  product-lineage/
    data/
      products.js          # window.PRODUCT_LINEAGE.products
      facts.js             # 产品事实与来源
      processes.js         # 工艺节点
      routes.js            # DAG 边（分支/汇合）
      index.js             # 汇总 + 校验入口
    lineage-graph.js       # DAG 纯函数：拓扑、路径、上下游
    lineage-state.js       # 状态：选择、路线、模式、快照/恢复
    lineage-scene.js       # L5 三维节点/区域/路线高亮/拾取
    lineage-panel.js       # 详情面板与路线选择 UI
    lineage-device.js      # L4 设备定位适配层
    lineage.css            # 或内联到 sandbox.html 的 <style id="product-lineage-css">
scienceagent/tests/
  product-lineage-data.test.mjs
  product-lineage-graph.test.mjs
  product-lineage-state.test.mjs
  product-lineage-contract.test.mjs
```

### 3.2 加载方式（必须遵守）

在 `scienceagent/web/sandbox.html` 中，紧跟 `levels/l5.js` 之后、`ai-actions.js` 之前插入：

```html
<script src="product-lineage/data/index.js?v=1"></script>
<script src="product-lineage/lineage-graph.js?v=1"></script>
<script src="product-lineage/lineage-state.js?v=1"></script>
<script src="product-lineage/lineage-device.js?v=1"></script>
<script src="product-lineage/lineage-scene.js?v=1"></script>
<script src="product-lineage/lineage-panel.js?v=1"></script>
```

理由：

- 必须在 `l5.js` 之后：依赖 `window.__l5` 与 L5 的 UI/场景已存在；
- 必须在 `mission.js` 之前：Mission 进入 M5 时要能调用 `__l5.setMode` / 谱系状态；
- 不依赖 `ai-actions.js`，放它前面可避免 AI 动作层感知谱系。

每个文件仍是 IIFE + `window` 全局，例如：

```js
(function (global) {
  'use strict';
  global.PRODUCT_LINEAGE = global.PRODUCT_LINEAGE || {};
  global.PRODUCT_LINEAGE.products = [ /* ... */ ];
})(window);
```

### 3.3 对旧文件的增量改动（实施阶段才做）

| 文件 | 改动 | 规模 | 默认行为 |
|---|---|---|---|
| `levels/l5.js` | 增加 `setMode/getMode/isActive/state/reset/focusProduct`；`toggle` 按模式发不同 action；产品加 `userData.objectId='product:'+id`；选择/完成态持久化 | 净增约 120 行 | 默认 `challenge`；旧 `toggle/select/picked` 语义不变 |
| `mission.js` | M5 进入前 `__l5.setMode('challenge')`；`checkStep` 增来源与模式守卫 | 约 8 行 | 旧流程仍调 `select_product` → 仍能完成 M5 |
| `scene-context.js` | `blank()` 增 `products/routeId/processId`；`buildForWriting()` 增对应字段；`readHandoff` 消费 | 约 10–15 行 | 旧字段不变；新字段可选 |
| `assets/site/immersion-chapter-tree.js` | 不改 | 0 | — |
| `ai.js` / `ai-actions.js` | 不改 | 0 | — |

**若人工确认“不得改 l5.js/mission.js”**：则退化为“谱系只读浏览”方案——探索点击完全不进入 `toggle`，只发 `inspect_product` 并展示面板，M5 仍由原按钮/3D 拾取完成。该方案不需要模式切换，但会失去“路线选择 + 产品选择联动”。

---

## 4. 数据模型

### 4.1 产品（Product）

```js
{
  id: 'gasoline',                 // 稳定标识，kebab-case
  name: '汽油',
  aliases: ['车用汽油'],
  category: 'fuel',               // fuel | material | lubricant | asphalt | feedstock | byproduct
  summary: '轻质燃料，主要由石脑油/重整生成物经调合得到。',
  factIds: ['fact_gasoline_01'],  // 指向 facts
  processIds: ['blending_gasoline'],
  l5ItemIndex: 0,                 // 若对应现有 L5 ITEMS 索引（可选）
  deviceObjectId: 'fuel_dispenser',// 仅当 registry 中存在且确有对应物
  color: '#f2b134',
  tags: ['燃料', '交通']
}
```

> `l5ItemIndex` 只是“映射建议”，不等于已有三维对象；实际渲染由 `lineage-scene.js` 决定。

### 4.2 事实与来源（Fact / Source）

```js
// facts
{
  id: 'fact_gasoline_01',
  productId: 'gasoline',
  text: '汽油是 C4–C12 烃类混合物，主要用作点燃式发动机燃料。',
  sourceIds: ['src_kb_refine', 'src_eia_gasoline'],
  reviewStatus: 'reviewed'        // reviewed | pending | disputed
}

// sources
{
  id: 'src_kb_refine',
  type: 'internal',               // internal | book | standard | web
  title: '炼化加工章节知识卡',
  locator: 'kb-sources.js#kb_refine',
  url: null,
  accessedAt: '2026-11-30',
  note: '站内已审核知识点'
}
```

规则：

- 每个产品至少 1 条 `reviewed` 事实与 1 个来源，否则谱系面板显示“资料待补充”而不是编造；
- 来源可以是站内 `kb-sources.js` 条目、教材/标准、或可访问网页；网页必须带 URL 与访问日期；
- 不把模型生成文本当作事实来源。

### 4.3 工艺节点（Process）

```js
{
  id: 'atm_distillation',
  name: '常压蒸馏',
  stageId: 'refine',
  zoneId: 'refining',
  kind: 'separation',             // separation | conversion | treatment | blending | storage | application
  summary: '按沸点把脱盐原油切成石脑油、煤油、柴油与常压渣油。',
  deviceObjectId: 'atmospheric_tower',   // 仅当真实存在
  localization: 'hotspot',        // hotspot | device-card | none
  hotspotId: 'atm',               // 与 l4.js HOTSPOTS 对齐（若存在）
  fractionKeys: ['naphtha', 'kerosene', 'diesel', 'topgas'],
  factIds: ['fact_atm_01'],
  modelStatus: 'real'             // real | procedural | none | unverified
}
```

`localization` 只允许：

- `hotspot`：调用 `__l4.selectHotspot(id)`（仅 L4 内、且热点存在）；
- `device-card`：调用 `__stage.setContextObject(objectId, zoneId)` + 设备卡（不移动关卡相机）；
- `none`：只展示说明。

### 4.4 DAG 边（RouteEdge）

```js
{
  id: 'edge_atm_naphtha',
  from: 'atm_distillation',
  to: 'naphtha',
  kind: 'fraction',               // fraction | conversion | treatment | blending | distribution
  label: '石脑油馏分',
  productId: 'naphtha',           // 若 to 是产品
  order: 1
}
```

DAG 必须支持：

- **分支**：一个工艺 → 多个产品/中间品（常压塔 → 塔顶气/石脑油/煤油/柴油/渣油）；
- **汇合**：多个上游 → 一个产品（石脑油 + 重整生成物 + 烷基化油 → 汽油调合）；
- **中间节点**：不是产品也不是设备的转化节点（催化裂化、重整、加氢）；
- **环检测**：调合/回炼可能形成环，数据层必须显式允许 `recycle` 边类型或禁止环并在校验时报错。

### 4.5 路线（Route）

路线 = DAG 上的一条有向路径（或路径集合）：

```js
{
  id: 'route_gasoline',
  name: '原油 → 汽油',
  productId: 'gasoline',
  nodeIds: ['crude_oil','desalting','atm_distillation','naphtha','reforming','blending_gasoline','gasoline'],
  edgeIds: [...],
  highlight: { color: '#f2b134', pulsing: true }
}
```

路线由 `lineage-graph.js` 从边表计算，不手写重复；`routes.js` 只声明“产品 → 目标节点”或显式路径约束。

---

## 5. DAG 设计（支持分支与汇合）

### 5.1 节点分层

| 层 | 示例 | 是否有三维 |
|---|---|---|
| 原料 | `crude_oil` | 否（可用总览井口/管道做背景，不做节点） |
| 预处理 | `desalting` | 否 |
| 分离 | `atm_distillation`、`vacuum_distillation` | 是（L4 真实模型/热点） |
| 转化 | `catalytic_cracking`、`reforming`、`hydrotreating`、`coking` | 否（知识节点） |
| 调合 | `blending_gasoline`、`blending_diesel`、`lubricant_blending` | 否 |
| 产品 | `gasoline`、`diesel`、`jet_fuel`、`asphalt`、`plastics`、`paraffin`、`lpg`、`lubricant` | L5 程序化节点（或少量真实模型） |
| 应用 | `vehicle_fuel`、`packaging`、`textile`、`construction` | 否（文字） |

### 5.2 分支（示例）

```
crude_oil
  → desalting
    → atm_distillation
        ├─ topgas        → lpg
        ├─ naphtha       → reforming → blending_gasoline → gasoline
        ├─ kerosene      → jet_fuel
        ├─ diesel        → blending_diesel → diesel
        └─ residue       → vacuum_distillation
                             ├─ vacuum_gas_oil → catalytic_cracking → blending_gasoline
                             └─ vacuum_residue → asphalt / coking
```

### 5.3 汇合（示例）

```
naphtha ─┐
reformate ├→ blending_gasoline → gasoline
alkylate ─┘

vacuum_gas_oil ─┐
cracked_naphtha ├→ blending_gasoline
reformate       ─┘
```

### 5.4 校验规则（`lineage-graph.js`）

- 所有 `from/to` 必须存在于节点表；
- 边 id 唯一；节点 id 唯一；
- 拓扑排序成功（若允许回炼，环必须被标记为 `recycle` 并从主 DAG 中排除）；
- 每个产品至少有一条从 `crude_oil` 可达的路径；
- 每个“有三维”的节点必须有 `deviceObjectId` 且该 objectId 在 registry 中存在，或显式 `modelStatus:'unverified'`；
- 每个 `hotspot` 定位必须引用 L4 真实存在的热点 id（`atm/vacuum/heater/feed`）。

---

## 6. 状态模型与持久化

### 6.1 `window.ProductLineageState`

```js
{
  version: 1,
  mode: 'challenge',            // explore | challenge；P0 实施后默认 challenge
  selectedProductIds: [],       // 产品选择（独立于 __l5.picked）
  selectedProcessId: null,
  routeId: null,
  highlightNodeIds: [],
  updatedAt: 0
}
```

API：

| 方法 | 签名 | 说明 |
|---|---|---|
| `get` | `get() → snapshot` | 只读快照 |
| `setMode` | `setMode('explore'\|'challenge')` | 模式 |
| `setProducts` | `setProducts(list)` | 覆盖产品索引（归一化 0..99、去重） |
| `addProduct` / `removeProduct` | `(index)` | 增删单个产品索引 |
| `setRoute` | `setRoute(routeId, processId?)` | 路线/工艺 |
| `setCompleted` | `setCompleted(bool)` | 完成态 |
| `reset` | `reset()` | 清空内存与 sessionStorage |
| `subscribe` | `subscribe(fn) → unsubscribe` | 变更监听 |
| `snapshot` | `snapshot() → object` | 可序列化 |
| `restore` | `restore(snapshot) → boolean` | 校验版本/ID 后恢复 |
| `toContext` | `toContext() → {products, routeId, processId, mode}` | 写 SceneContext 用 |

### 6.2 持久化

| 层 | 键 | 生命周期 | 内容 |
|---|---|---|---|
| 内存 | — | 页面会话 | 完整状态 |
| `sessionStorage` | `kepu.productLineage.v1` | 同标签页 | `snapshot()`；每次变更节流 200ms 写 |
| `sessionStorage`（handoff） | `kepu.scene.handoff.v1` | 10 分钟 | 由 `SceneContext.handoff()` 带上 `products/routeId/processId/mode` |
| `localStorage`（可选） | `kepu.productLineage.persist.v1` | 跨会话 | 仅在人工确认后启用，默认关闭 |

恢复顺序：

1. 页面加载：读 `kepu.productLineage.v1`；校验 `version===1`，过滤不存在的 product/process/route id；
2. 进入 L5 前：`lineage-state` 已就绪；`lineage-scene` 在 `onEnter` 时按状态重建节点选中态与路线高亮；
3. 写作页：`write.html` 通过 `readHandoff()` 拿到 `products/routeId`，按需展示“用户在谱系里看过什么”；
4. 不做自动跨设备同步。

### 6.3 与 `SceneContext` 的桥

`lineage-state.js` 订阅自身变更，调用：

```js
SceneContext.update({
  products: { selected: [...], routeId, processId, mode },
  source: 'product-lineage'
}, 'product-lineage');
```

并在 `blank()` / `buildForWriting()` 中显式加入 `products` 字段（实施阶段）。

**禁止**：把 `selectedProductIds` 直接等同于 `__l5.picked`。两者语义不同：前者是谱系选择（可含非石油产品、可取消），后者是挑战计分集合。

---

## 7. L5 集成

### 7.1 渲染预算

- 不新增产品模型资源的前提下，三维节点用与 L5 一致的程序化几何（`Box/Cylinder/Cone/Sphere`）+ `__lvlLabel`；
- 节点数量控制在 12–20；分类区域用半透明 `RingGeometry`/`PlaneGeometry` 地面色块 + 文字；
- 所有谱系对象放进独立 `Group`（`lineageGroup`），挂 `stage.baseScene`，由 `lineage-scene` 自己 `visible` 控制；
- 不修改 L5 的 `G`（10 件物品）内容，避免与现有挑战冲突。

### 7.2 布局

建议在 L5 现有物品区后方/侧方开辟“谱系带”：

```
        [分类区域: 燃料]   [分类区域: 材料]   [分类区域: 沥青/其他]
节点:   汽油 柴油 煤油     塑料 纤维 石蜡      沥青 润滑油
          ↑ 路线高亮沿 DAG 边        ↑
工艺节点（常压塔/减压塔/加热炉）放在左侧，与 L4 热点一一对应
```

- 节点位置由数据中的 `layout:{x,z}` 决定（避免运行时随机）；
- 以 `stage.nodes[4]` 为锚点做相对坐标，保证与总览环节对齐。

### 7.3 拾取

`lineage-scene` 自己维护 `pickables`，在 L5 的 `pointerup` **之后**注册监听（或通过 L5 新增 `onPick` 回调），并且：

- 只在 `__l5.isActive()`（新增只读状态）或 `window.__l5active === true` 时处理；
- 与 L5 拾取互斥：若命中谱系节点，调用 `event.stopPropagation()` 或设置 `window.__lineagePickedAt`，让 L5 的守卫跳过；
- 更稳妥：由 L5 新增 `onPick(hit)` 回调，谱系优先处理，返回 `true` 表示已消费。

### 7.4 模式与事件

| 模式 | 触发 | 点击产品节点 | 点击工艺节点 | 路线选择 |
|---|---|---|---|---|
| `explore` | 谱系界面显式进入（P0 实施后默认不是 explore） | `inspect_product`（value=productId） | `inspect_process` | `select_lineage_route` |
| `challenge` | Mission M5 进入前 | `select_product` / `deselect_product` | 只读，不写挑战事件 | 不写挑战事件 |

L5 `toggle` 改造（实施阶段）：

```js
function emitProductEvent(action, value, unit) {
  if (stage.setInteraction) stage.setInteraction(action, value, unit);
}
// toggle 内：
if (mode === 'challenge') {
  emitProductEvent(on ? 'deselect_product' : 'select_product', it.name, picked.size + ' 件');
} else {
  emitProductEvent('inspect_product', it.name, 'explore');
}
```

- `select_product` 仍保持“新增选择”的旧语义；
- `deselect_product` 新增，Mission 不监听；
- `inspect_product` 新增，Mission 不监听。

### 7.5 M5 修复（实施阶段）

`mission.js`：

```js
// enterStep，M5 分支
if (step.id === 'M5' && global.__l5 && global.__l5.setMode) global.__l5.setMode('challenge');
// leaveLevel / exit
if (global.__l5 && global.__l5.setMode) global.__l5.setMode('explore');
```

`checkStep` 已加三重守卫（P0 实施）：`action==='select_product'` + `result!=='ai'&&result!=='route'` + `__l5.getMode()==='challenge'`；隔离不再只依赖“explore 不发 select_product”。

### 7.6 详情面板

`lineage-panel.js` 在 `stage.viewport` 内创建 `.lineage-panel`：

- 顶部：产品名/分类/一句话总结；
- 中部：事实列表（每条带来源短标签）；
- 底部：所属路线、上游/下游节点、`定位到炼化设备` 按钮（仅 `localization !== 'none'`）；
- 关闭按钮回到 L5 挑战 UI；
- 面板不覆盖 `#l5-chips` 与 `#l5-check` 的可点击区域（移动端需检查 320–430px）。

### 7.7 路线高亮

- `lineage-scene` 为每条边创建一个 `Line`/`TubeGeometry` 或 `THREE.Line`，默认低透明度；
- 选中路线时，把路径上的边与节点设高亮色/自发光，其余降透明度；
- 高亮只改材质与可见性，不改相机、不改 `orbit`、不改 renderer 状态；
- 退出 L5 时恢复默认，避免残留。

---

## 8. L4 设备定位适配层

### 8.1 能力分级

| 级 | 条件 | 行为 |
|---|---|---|
| L1 真实热点 | 工艺节点有 `hotspotId`，且 L4 存在该热点 | `locate()` 调 `__l4.enter()`（若未进）→ `__l4.selectHotspot(id)`；高亮热点 |
| L2 设备卡 | registry 有 objectId，但无关卡热点 | `__stage.setContextObject(objectId, zoneId)` + 设备卡；不假装移动相机 |
| L3 说明 | 无模型/无热点 | 面板显示“该工艺没有三维设备，仅文字说明” |
| L4 阻断 | 未核实 | `待验证`，不提供按钮 |

### 8.2 接口

```js
window.LineageDevice = {
  capabilities(processId) → {
    level: 'hotspot'|'device-card'|'none'|'unverified',
    objectId, hotspotId, label, reason
  },
  locate(processId) → {ok, level, method, error?},
  ensureEnterL4() → boolean
};
```

`locate()` 规则：

1. 若当前在 L5，先 `__l5.exit()`？——**不在定位动作里自动退 L5**，避免打断玩家；改为提示“先退出产品去向”或由调用方（面板按钮）显式确认。
2. 若当前在 L4，直接 `selectHotspot`；
3. 若当前在总览，`__l4.enter()` 后等待 1500ms 再 `selectHotspot`；
4. 无 hotspot 但 registry 有 objectId：只做 `setContextObject` + 设备卡，不移动相机；
5. 任何一步失败返回 `{ok:false, error}`，面板显示原因。

### 8.3 禁止

- 不用无关设备（如把储罐当反应器）替代缺失工艺；
- 不用 `registry.modelNode` 或 `assetStatus` 推断“可定位”；
- 不用 `stage.enterDetail` 作为 L4/L5 定位（只对总览 `worldRoot` 有效）。

---

## 9. 与现有系统的接线

### 9.1 进入链路

```
#stages[data-stage=4] → goStage(4,true) → selectStage(4,true)
  → 用户点总览设备 / 右栏 #enter-level / Mission / Journey
  → __lvlEntry(4) 包装 → __l5.enter()
  → L5 触发 'enter' 回调（新增）
  → lineage-scene.onEnter(): 构建/显示谱系节点与路线；按状态恢复
  → lineage-panel.show()（默认收起，只显示“产品谱系”入口按钮）
```

### 9.2 退出链路

```
__l5.exit() → 'exit' 回调 → lineage-scene.onExit(): 隐藏/恢复材质；关闭面板
  → 1500ms → stage.back()
```

### 9.3 状态链路

```
用户点击节点 → lineage-scene → lineage-state.selectProduct/selectRoute
  → state 变更事件 → 面板刷新 + 场景高亮
  → SceneContext.update({products:...})（可选，供 AI/写作页只读使用）
```

### 9.4 与 Mission 的边界

- 谱系**不直接**调用 `__mission`；
- Mission 进入 M5 时设 `challenge`；退出不自动切回 `explore`（P0 决策：保持用户选择与模式，谱系界面显式切换）；
- 谱系在 `challenge` 模式下隐藏“路线选择/工艺定位”入口，避免与任务目标竞争（可配置）。

### 9.5 与章节树/AI/镜头的边界

- 章节树：谱系只提供“读本章”链接（`chapter.html?id=use`），不新增章节节点；
- AI：谱系状态通过 `SceneContext.buildForAI()` 的文本行追加（只读），不新增 AIActions；
- 镜头：谱系不改相机；节点/路线都在现有 L5 相机视野内布局，必要时由 L5 自身的 `fly` 负责。

---

## 10. 测试策略

### 10.1 纯函数测试（node:test + vm）

| 测试 | 覆盖 |
|---|---|
| `product-lineage-data.test.mjs` | id 唯一、必填字段、事实/来源引用存在、`reviewStatus` 合法、`l5ItemIndex` 在 0..9 或 null |
| `product-lineage-graph.test.mjs` | 拓扑排序、环检测、分支/汇合、`crude_oil` 可达性、hotspot 引用合法 |
| `product-lineage-state.test.mjs` | 选择/取消/路线/模式、快照恢复、非法 id 过滤、订阅 |
| `product-lineage-contract.test.mjs` | 用 stub 的 `stage`/`__l5`/`SceneContext` 验证：explore 不发 `select_product`；challenge 发 `select_product/deselect_product`；旧 `__l5.select` 仍只增不减 |

加载方式与 `scienceagent/tests/chapter-tree.test.mjs` 一致：`vm` 执行目标 JS，注入最小 `window`/`document` stub。

### 10.2 运行时手工检查（无浏览器测试框架）

1. 进入 L5：谱系入口可见，节点不遮挡 5 个产品物品与 chip；
2. 点击谱系节点：面板出现，事实/来源可读，路线高亮；
3. Mission 进入 M5：模式为 challenge，探索点击不产生 `select_product`；
4. challenge 下新增选择：M5 完成；取消：不完成；
5. 退出 L5 → 再进入：选择/路线恢复，面板状态正确；
6. 刷新页面：`sessionStorage` 恢复（同标签页）；
7. 写作页：handoff 带上产品/路线（若启用了扩展）；
8. 320/375/430 宽度：面板不遮挡 `#l5-check`/`#l5-back`；
9. 章节树切换 5 个环节：不出现层级错乱；
10. AI 面板：不出现新动作，旧动作仍可用。

---

## 11. 分阶段实施

| 阶段 | 内容 | 验收 |
|---|---|---|
| P0 · 契约冻结 | 12.5 事件隔离、状态模块接口、handoff 字段评审 | 人工确认；旧流程回归通过 |
| P1 · 数据与图 | `data/*`、`lineage-graph.js` + 纯函数测试 | 测试全绿；DAG 无环/可达 |
| P2 · 状态与持久化 | `lineage-state.js` + `SceneContext` 字段 + sessionStorage | 刷新/跨场景恢复 |
| P3 · L5 场景 | 节点/分类区域/拾取/路线高亮 + `l5.js` 回调 | 不遮挡、不误触 M5 |
| P4 · 详情面板 | 事实/来源/上下游/定位按钮 | 内容可读、来源可点 |
| P5 · L4 适配 | hotspot/device-card/none 三级 | 只对真实设备定位 |
| P6 · 任务隔离回归 | Mission M4→M5→完成、Journey 自动播放 | M5 只由 challenge 选择完成 |
| P7 · 文档与 QA | 更新 02/03、手工清单 | 验收 7 问可复述 |

---

## 12. 风险与回退

| 风险 | 影响 | 回退 |
|---|---|---|
| 修改 `l5.js` 引入回归 | 现有挑战/M5 失效 | 特性开关 `window.__lineageEnabled`；关闭时走原路径 |
| 谱系节点遮挡产品/chip | 无法完成挑战 | 面板/节点布局可折叠；challenge 模式隐藏谱系 |
| `sessionStorage` 状态污染 | 旧数据导致恢复失败 | 版本号校验 + 过滤未知 id + `clear()` 入口 |
| handoff 字段扩展破坏写作页 | 写作页读取异常 | 新字段可选；`readHandoff` 容错 |
| 无真实模型仍画三维 | 误导用户 | 节点明确标注“示意”/“无设备模型” |

---

## 13. 验收标准映射

| 验收问题 | 架构回答 |
|---|---|
| 接入哪个入口 | 现有 L5（`__lvlEntry(4)` hook）；不新建页面 |
| 如何区分探索与挑战 | `mode` + `inspect_product` / `select_product` / `deselect_product` |
| 哪些旧接口保持语义 | `__stage`、`__l4`、`__l5`、`SceneContext` 事件、Mission M5 |
| 哪些工艺可定位 | 仅常压塔/减压塔/加热炉（真实模型 + L4 热点） |
| 哪些只能说明 | 催化裂化/重整/加氢/焦化/调合/润滑油/石蜡/沥青改质等 |
| 跨场景恢复 | `ProductLineageState` + `sessionStorage` + `SceneContext.handoff` 扩展 |
| 不影响章节树/AI/镜头 | 不改章节结构、不改 `ai.js`、谱系不接管相机 |
