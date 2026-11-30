# 31 · L5 探索 / 挑战模式隔离

> 阶段：3（Three.js 接入）
> 结论：两种模式共用同一 L5 生命周期、同一套模型资源与公共 UI 能力，但状态字段、交互事件、完成条件完全隔离；旧 M5 行为实测通过。
> 相关实现：`web/levels/l5.js`、`web/product-lineage/l5-explore.js`、`web/product-lineage/state.js`、`web/mission.js`、`web/journey.js`。

---

## 1. 模式定义

| 模式 | 用途 | 进入方式 | 默认？ |
| --- | --- | --- | --- |
| `explore` | 产品谱系浏览：产品详情、DAG 路线、工艺说明 | 普通导航 / `__l5.enterExplore()` / `enterDefault()` | 是（导航进入 L5） |
| `challenge` | 旧知识挑战：10 件产品台、多选、校验、M5 | Mission M5 / 旧导览 / 旧 `__l5.enter()` / `__l5.enterChallenge()` | 否 |

两种模式共用：

- L5 关卡相机（`PerspectiveCamera(42,1,0.1,400)`）与 `stage.use(baseScene, camera)`；
- 工厂组隐藏 / 恢复、`stage.setOverviewVisible(false)`、`body.in-level`、`#stages` 完成标记；
- `ProductLineageState` 的 `mode` 字段与 sessionStorage 恢复；
- L5 场景内的 `anchor` 位置与共享几何。

两种模式不共用：

- 探索的 `productId / routeId / processId / exploreView / category / drawerOpen`；
- 挑战的 `picked / completed / select_product / deselect_product`；
- 两套互斥的 DOM（`#pl5-ui` vs `.lvl`）与拾取监听分支。

---

## 2. 入口路由

| 入口 | 调用链 | 模式 |
| --- | --- | --- |
| 普通导航（#stage=4 / 环节按钮 / 设备点击） | `selectStage(4)` → `stage.levelHook(4)` → `enterDefault()` | explore（默认） |
| Mission M5 | `enterStep()` 设 `window.__l5PendingMode='challenge'` → `enterStage(4)` → `selectStage` → `levelHook(4)` → `enterDefault()` | challenge |
| 旧导览产品段 | `journey.tour_products` 设 `__l5PendingMode='challenge'` → `enterLevelAnd(4, fn)` | challenge |
| 直接 API | `__l5.enter()` | challenge（旧语义） |
| 直接 API | `__l5.enterExplore()` / `__l5.enterChallenge()` | 显式指定 |
| 探索内按钮“知识挑战” | `explore.onRequestChallenge()` → `l5.setMode('challenge')` | 原地切换 challenge |
| 挑战内？ | 挑战 UI 不提供进入探索的按钮；如需演示，调用 `__l5.setMode('explore')` | explore |

关键实现：

```js
// l5.js
function enterDefault() {
  var pending = window.__l5PendingMode;
  window.__l5PendingMode = null;
  return enterWithMode(pending === 'challenge' ? 'challenge' : 'explore');
}
window.__lvlEntry(4, '进入 05 产品去向', enterDefault);
```

- `enterDefault` 是唯一注册到关卡 hook 的入口；它消费一次性的 `__l5PendingMode`。
- Mission 与 Journey 在调用 `enterStage` **之前**设置 pending，进入后清空；这样只会影响本次进入。
- 没有设置 pending 的旧调用方（例如直接点导航）默认走探索；这是本阶段明确的行为变更，已在 `30-threejs-integration.md` 说明。
- `enter()` 仍然直接 `enterWithMode('challenge')`，不经过 pending，保证旧 API 语义。

---

## 3. 状态命名空间

### 3.1 共享状态

`ProductLineageState`（sessionStorage `kepu.productLineage.v1`，v1）：

| 字段 | 类型 | 归属 | 说明 |
| --- | --- | --- | --- |
| `mode` | `explore` / `challenge` | 共享 | 决定 UI 与事件分支 |
| `products` | `number[]` | 挑战 | picked 的物品索引（0–9） |
| `completed` | `boolean` | 挑战 | 挑战是否已完成 |
| `productId` | `string \| null` | 探索 | 当前选中产品 |
| `routeId` | `string \| null` | 探索 | 当前选中路线 |
| `processId` | `string \| null` | 探索 | 当前选中工艺（路线视图节点） |
| `exploreView` | `overview` / `route` | 探索 | 当前视图 |
| `category` | `all` + 5 类 | 探索 | 类别筛选 |
| `drawerOpen` | `boolean` | 探索 | 详情抽屉是否展开 |

约束：

- 探索只写后六个字段；挑战只写 `products` / `completed` / `mode`。
- `mode` 是唯一两边都会写的字段；切换模式时由 `setMode` 统一写入。
- `products` 的语义仍是“旧挑战的物品索引”，不得改成产品 ID。

### 3.2 模块内状态

`l5.js`：

```js
let explore = null;      // 探索模块实例
let phase = 'idle';      // idle | enter | exit
let mode = 'challenge';  // 当前模式
let modeTouched = false; // 本次会话是否显式切过模式
```

`l5-explore.js`：

```js
state = {
  view: 'overview',
  productId: null,
  routeId: null,
  processId: null,
  category: 'all',
  drawerOpen: false
}
```

- 探索模块不持有 `picked`，也不读取 `products`。
- 挑战模块（`l5.js` 内的 `picked` Set）不读取探索的六个字段。
- 两边只在 `mode` 与相机/工厂组等“场景外壳”上协作。

---

## 4. 事件契约

| action | 触发者 | value | unit | 是否写 picked | 是否影响 M5 |
| --- | --- | --- | --- | --- | --- |
| `select_product` | 挑战物品选中；AI 动作；旧导览 | 物品名 | `N 件` | 是 | 是（数量增加才完成） |
| `deselect_product` | 挑战物品取消 | 物品名 | `N 件` | 是（移除） | 否（数量不增） |
| `inspect_product` | 探索产品点击/定位 | 产品名 | `explore` | 否 | 否 |
| `inspect_process` | 探索工艺节点点击 | 工艺名 | `explore` | 否 | 否 |

M5 的三重守卫（`mission.js` `checkStep`）：

1. 只处理 `select_product`；
2. `result === 'ai' || result === 'route'` 时拒绝，提示“需要你亲自点选”；
3. `__l5.getMode() !== 'challenge'` 时拒绝，提示“当前是产品探索模式”。

满足以上三条后，仍要求 `picked.length > flags.pickedCount` 才 `completeStep()`；`enterStep()` 在进入 M5 前用 `__l5.picked` 重置基线。

探索模块的 `emit()`：

```js
function emit(action, name) {
  if (stage.setInteraction) stage.setInteraction(action, name, 'explore');
}
```

- 只可能传 `inspect_product` / `inspect_process` 两个 action；
- 不调用 `setNodeDone`、不写 `picked`、不改 `completed`；
- `stage.setInteraction` 会经 `SceneContext.recordInteraction` 进入 interaction/history/ledger，但不触发 Mission 的完成分支。

---

## 5. 接口清单

### 5.1 旧接口（必须保持原语义）

| 接口 | 语义 | 本阶段是否改动 |
| --- | --- | --- |
| `__l5.enter()` | 进入挑战（旧产品台） | 保留，等价 `enterWithMode('challenge')` |
| `__l5.exit()` | 退出关卡 | 保留；新增可选 `after` 回调 |
| `__l5.toggle(i, opts)` | 挑战选中/取消 | 保留；explore 模式下不发 `select_product` |
| `__l5.select(i, opts)` | 若未选中则 toggle | 保留；参数仍是索引，不是产品 ID |
| `__l5.picked` | 已选物品索引数组 | 保留；探索不写 |
| `__l5.setMode(m)` | 设置模式 | 保留；关卡内原地切换 |
| `__l5.getMode()` | 读模式 | 保留 |
| `__l5.isActive()` | 是否在 L5 | 保留 |
| `__l5.state` | 挑战状态快照 | 保留 |
| `__l5.reset()` | 重置 | 保留；额外清 pending + 探索 UI |
| `__l5.screenPoint(i)` | 物品投影坐标 | 保留 |
| `__l5.focusProduct(i)` | 相机聚焦物品 | 保留 |

### 5.2 新接口

| 接口 | 语义 |
| --- | --- |
| `__l5.enterExplore()` | 进入探索模式 |
| `__l5.enterChallenge()` | 进入挑战模式（显式） |
| `window.__l5PendingMode` | 一次性模式请求，由 `enterDefault` 消费 |
| `window.ProductLineageExplore` | 探索模块（`create`），供 L5 委托 |

### 5.3 明确不改变

- `AIActions` 的 `select_product` 参数仍是 `{index}`，run 仍调 `__l5.select(index, {source:'ai'})`；
- `journey.tour_products` 仍调 `__l5.select(0, {source:'route'})`；
- Mission 的 M5 完成条件（数量增加）与 `select_product` 事件形状不变；
- 服务端 AI、`ai.js`、`float-chat.js` 未改。

---

## 6. 状态恢复

- 每次探索交互（产品/路线/节点/类别/抽屉）都会 `ProductLineageState.update({...})`，写 sessionStorage。
- 重新进入 L5 时，`explore.show()` 先 `restore()`：恢复 `productId / routeId / processId / exploreView / category / drawerOpen`，再渲染。
- 挑战进入时 `applyState()` 恢复 `picked`、`completed`、`mode`。
- 模式本身也持久化：`setMode` 写 `ProductLineageState`；但 `enterDefault` 的 pending 优先于持久化模式（Mission 不会被上次的 explore 残留影响）。
- 离开页面后 sessionStorage 清空；没有跨会话持久化。

---

## 7. 兼容性验证证据

### 7.1 自动化

```bash
node --test scienceagent/tests/product-lineage-state.test.mjs          # 9 pass
node --test scienceagent/tests/product-lineage-l5-isolation.test.mjs   # 4 pass
node --test scienceagent/tests/product-lineage-data.test.mjs           # 11 pass
```

合计 24/24。静态隔离测试（`product-lineage-l5-isolation.test.mjs`）断言：

1. `l5-explore.js` 的活跃代码不含 `select_product`、`picked.add`、`setNodeDone`、`__l5active`；
2. `l5.js` 的旧 `enter()` 仍走 challenge，`enterDefault` 已注册，`__l5` 暴露双入口，拾取处有 `mode !== 'challenge'` 守卫；
3. `mission.js` 与 `journey.js` 在进入前设置 pending；
4. `sandbox.html` 的加载顺序为 data → l5-explore → state → l5.js → mission，并加载了 `lineage-ui.css`。

### 7.2 浏览器实测

环境：`http://127.0.0.1:8099`（临时预览服务器，mock `/api/auth/me`），Chromium CDP，1366×768 为主。

M5 旧路径：

1. localStorage 造 `kepu.mission.v1`（id `M-YJ-001`，step=4，status active）；
2. `__mission.start()` → `resume()` → `enter()`；
3. 进入后：`levelId='l5'`、`mode='challenge'`、`.lvl.on`、`picked=[]`、`flags.pickedCount=0`；
4. 点 `.lvl__chip[data-item="0"]` → Mission status `complete`、5 个 step 全 done、`flags={pickedCount:1, product:'汽油', products:1}`、事件 `select_product` unit `'1 件'`。

探索隔离：

1. M5 处于 active 时，`levelHook(4)` 进入探索；
2. 点 3D 产品 → `inspect_product`；
3. Mission step 4 仍 `done=false`、`flags` 不变、`picked` 长度不变。

其余：

- 旧 `__l5.enter()` → challenge，`.lvl` 可见、`#pl5-ui` 隐藏、picked 保留；
- 抽屉内 pointerup 不改变 productId / interaction；
- 合成拖动（pointerdown/move/up）后相机移动、`__stageDragAt` 更新、productId 不变；
- 空闲 1.6 s 相机位置完全一致；
- 重复进入退出后仅 1 个 `#pl5-ui`、1 个 canvas，一次产品点击 history 仅 +1；
- L4 `levelHook(3)` → `__l4.isolated=1`、`levelId='l4'`；L1 `levelHook(0)` → `levelId='l1'`。

---

## 8. 14 项兼容性矩阵

| # | 项 | 结果 | 证据/说明 |
| --- | --- | --- | --- |
| 1 | 普通导航进入探索 | 通过（脚本化） | `enterDefault` 默认 explore；1264 宽下 `#enter-level` 在收起的侧栏内，实际用户需展开侧栏或点设备；测试用同一 hook |
| 2 | Mission 进入挑战 | 通过 | `pending='challenge'` → mode challenge |
| 3 | 探索点击不影响 M5 | 通过 | 仅 `inspect_product`，flags 不变 |
| 4 | 挑战选择完成 M5 | 通过 | mission complete，picked 1 件 |
| 5 | 旧 `__l5` 接口兼容 | 通过 | §5.1 全部保留；静态测试断言双入口 |
| 6 | 产品/路线/详情切换 | 通过 | 抽屉、路线条、节点卡均实测 |
| 7 | DAG 分支与汇合 | 通过 | 汽油 5 分支汇入 `n_gasoline_blend`，尾链到产品 |
| 8 | 重复进入不重复注册 | 通过 | 1 个 #pl5-ui、1 个 canvas、history +1 |
| 9 | UI 点击不穿透 | 通过 | 抽屉内 pointerup 后状态不变 |
| 10 | 拖动不误触 | 通过 | 相机移动、productId 不变 |
| 11 | 相机无持续自动旋转 | 通过 | 1.6 s 位置一致 |
| 12 | 模型加载失败降级 | 部分验证 | 探索 `show()` 失败 → dispose + 回退 challenge（try/catch）；产品为程序化几何，无外部产品模型可失败；L4 tower 加载失败未在本次重测 |
| 13 | 1366/1440/1920 布局 | 通过（截图） | 4 张截图生成；1366 人工核对，1440/1920 待人工复核 |
| 14 | L1–L4 回归 | 部分验证 | L1、L4 实测通过；L2/L3 未改代码，未重复回归 |

---

## 9. 风险与边界

1. **未设置 pending 的旧调用方**会得到探索模式；已知调用方（mission、journey）已补，其他外部调用需改用 `enterChallenge()` 或设置 pending。
2. `#enter-level` 在窄屏收起的侧栏内，自动进入只用于评审 URL；真实入口依赖侧栏展开或设备点击。
3. 探索模式持久化 `mode='explore'` 后，直接调用 `__l5.enter()` 仍强制 challenge（旧语义优先），不会误入探索。
4. 模式切换时若正处于相机过渡，`interrupt()` 只取消 enter 阶段；exit 过渡不被取消，避免 `stage.back()` 时序错乱。
5. 定位跨场景依赖 L4 的 `levelHook(3)` 与 `__l4.selectHotspot`；L4 模型未加载时只提示。
6. 探索与挑战共用 `ProductLineageState` 的 `mode` 字段；若未来新增第三种模式，需要扩展 normalize 白名单。

---

## 10. 回滚

1. `l5.js` 还原旧 `enter` 注册（`__lvlEntry(4, ..., enter)`）与旧 `__l5` 对象。
2. 移除 `mission.js` / `journey.js` 的 `__l5PendingMode` 行。
3. 从 `sandbox.html` 移除数据脚本、`l5-explore.js`、`lineage-ui.css`，恢复版本号。
4. 删除 `l5-explore.js` 与 `lineage-ui.css`；`state.js` 可保留新字段（默认值不影响旧逻辑）。

---

## 7. 追加修正（v31）

- `applyMode()` 与 `enterWithMode()` 的探索分支都设置 `G.visible=false`，挑战分支设置 `G.visible=true`。
- `__lvlEntry` 包装器会在 hook 返回后把本关分组重新设为可见，因此探索分支额外用 `setTimeout(...,0)` 在下一拍再压一次；挑战分支不受影响。
- 实测：v31 下探索初始 `itemsEffective=0`、`lvlOn=false`、`exploreUi=block`；`setMode('challenge')` 后 `itemsEffective=10`、`exploreUi=none`、`picked=0`；再切回探索恢复 0。旧 `__l5.enter()`、Mission M5、探索不发 `select_product` 的断言未变。
- 版本：`levels/l5.js?v=v31`。
