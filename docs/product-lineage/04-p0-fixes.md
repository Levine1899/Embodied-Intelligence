# P0 修复记录（产品谱系前置）

> 范围：只处理 `00-baseline-audit.md` §13 中会阻塞后续开发的 P0。
> 不做谱系完整功能（产品数据、DAG、面板、路线高亮均未开始）。
> 本轮未新增 AI 能力，未改章节树、镜头与 `#stages` 结构。

## 1. 动因

审计阶段确认的 P0：

1. Mission M5 判定过宽：任意一次 `select_product` 且 `__l5.picked` 数量增加即可完成，AI 建议、自动导览、普通探索都能误触发。
2. L5 产品选择只存在内存里，退出/刷新即丢，且 `exit()` 不清 `picked/completed/checkBtn.disabled`，重入会残留。
3. 产品对象没有稳定标识，`stage.enterDetail` 无法定位；`assets/models/` 无任何产品模型。
4. L5 只能经 `__lvlEntry(4)` 的 hook 进入，谱系面板没有可复用的进入/退出契约。
5. 普通探索与 M5 挑战没有事件语义隔离。

本轮解决 1、2、3 的“标识”部分、5；4 保留既有 hook 决策（见 §6）。

## 2. 改动清单

| 文件 | 类型 | 内容 |
|---|---|---|
| `scienceagent/web/product-lineage/state.js` | 新增 | `window.ProductLineageState`，sessionStorage 持久化，纯状态、无渲染/无事件 |
| `scienceagent/tests/product-lineage-state.test.mjs` | 新增 | 8 个用例：默认值、归一化、增删、模式/完成、重载恢复、损坏回退、reset、订阅 |
| `scienceagent/web/levels/l5.js` | 重写 | 稳定产品 id、`product:` objectId、模式、事件分层、持久化、`focusProduct/screenPoint/reset` |
| `scienceagent/web/mission.js` | 修改 | M5 前设 `challenge`；`checkStep` 增来源与模式守卫 |
| `scienceagent/web/ai-actions.js` | 修改 | `select_product` 传 `{source:'ai'}` |
| `scienceagent/web/journey.js` | 修改 | `tour_products` 传 `{source:'route'}` |
| `scienceagent/web/scene-context.js` | 修改 | `buildForWriting()` 追加 `lineage` 字段 |
| `scienceagent/web/sandbox.html` | 修改 | 引入 `product-lineage/state.js`；版本号 bump |
| `scienceagent/web/write.html` | 修改 | `scene-context.js` 版本号 bump |

### 2.1 脚本顺序（sandbox.html）

```text
levels/l4.js?v=v65
product-lineage/state.js?v=1   ← 新增，必须在 l5.js 之前
levels/l5.js?v=v24
ai-actions.js?v=2
...
mission.js?v=15
journey.js?v=8
```

`scene-context.js?v=1 → v=2`（sandbox.html 与 write.html 同步）。

## 3. 事件契约

### 3.1 模式

| 模式 | 进入方式 | 点击产品（用户） | AI / Journey |
|---|---|---|---|
| `challenge`（默认） | 默认；Mission M5 前显式设置 | 增选 → `select_product`；取消 → `deselect_product` | `select_product`，`result='ai'` / `'route'` |
| `explore` | 谱系界面显式 `__l5.setMode('explore')` | `inspect_product`，**不改** `picked` | `inspect_product` |

- `select_product` 保持旧语义：只在“新增选择”时发；取消选择改发 `deselect_product`（Mission 不监听）。
- `inspect_product` 为新增事件，Mission 不监听。
- 第 4 参数（`result`）只在非用户来源写 `'ai'` / `'route'`；用户事件保持 `undefined`，旧事件形状不变。

### 3.2 Mission M5 守卫

```js
if (action === 'select_product') {
  if (result === 'ai' || result === 'route') { /* 拒绝并提示 */ }
  if (__l5.getMode() !== 'challenge') { /* 拒绝并提示 */ }
  if (__l5.picked.length > flags.pickedCount) completeStep();
  else { /* “取消选中不算完成任务” */ }
}
```

`enterStep()` 进入 M5 时先 `__l5.setMode('challenge')`，再以当前 `picked.length` 作为基线。

## 4. 状态模块

`window.ProductLineageState`：

```js
{
  version: 1,
  products: [],        // 产品索引（0..99，去重）
  mode: 'challenge',   // explore | challenge
  routeId: null,
  processId: null,
  completed: false,
  updatedAt: 0
}
```

API：`get/snapshot/update/reset/setProducts/addProduct/removeProduct/setMode/setCompleted/setRoute/subscribe`。

- 存储：`sessionStorage['kepu.productLineage.v1']`，与 scene handoff 同生命周期。
- 损坏、版本不符、无 sessionStorage → 返回空白状态，不抛错。
- L5 `enter()` 调 `applyState()` 恢复选择/完成态/UI；`toggle()` 与 `complete()` 落盘；`reset()` 清空。
- 模式恢复有 `modeTouched` 保护：Mission 显式设 `challenge` 后，不会被持久化的 `explore` 覆盖。

## 5. 产品标识与定位

- 10 件产品加稳定 id：`gasoline/diesel/jet_fuel/asphalt/plastics/paraffin_wax/glass/cotton/cement/salt`。
- `group`、`mesh`、拾取 proxy 均写 `userData.objectId = 'product:' + id`。
- 新增 `__l5.focusProduct(i)`：相机飞向产品并返回 `screenPoint`；`__l5.screenPoint(i)` 返回视口坐标与可见性。
- 产品仍是程序化几何（Box/Cylinder/Cone/Sphere + Torus），本轮不新增模型资产；`assets/models/` 仍为空。

## 6. 实施决策（与 00/01 文档的偏差）

1. **默认模式为 `challenge`，不是 `explore`。**
   理由：直接点“进入 05 产品去向”或旧 Journey 路径若默认 explore，旧的“六件油品全选 → `setNodeDone(4,true)`”通关将永远无法完成，属回归。explore 需由谱系界面显式进入。
2. **Mission 退出不自动恢复 `explore`。**
   理由：模式属于用户/谱系状态，由谱系界面显式切换；Mission 只做“进入 M5 时确保 challenge”的防御。
3. **L5 入口继续复用 `__lvlEntry(4)` hook。**
   理由：避免新增第二套进入/退出流程与相机状态；谱系面板后续可在 hook 内 `setMode('explore')`。
4. **不把产品选择写入 `SceneContext.update({products})`。**
   理由：避免与 `selectedObjectId/deviceName` 的设备语义冲突；事件仍进 `interaction/history/ledger`，handoff 通过 `buildForWriting().lineage` 携带。

## 7. 兼容性

- `window.__l5` 旧成员 `enter/exit/toggle/select/picked/screenPoint` 保留；`select(i)` 仍只增不减。
- 新增 `setMode/getMode/isActive/state/reset/focusProduct`。
- `stage.setInteraction` 第 4 参旧调用方不传 → `undefined`；Mission 只在显式 `'ai'/'route'` 时拒绝。
- `__l4`、`SceneContext` 既有字段、`#stages`、章节树、AI 面板、镜头控制均未改。
- `scene-context.js` 仅 `buildForWriting()` 多一个 `lineage` 字段；`readHandoff` 不校验未知字段。

## 8. 验证

执行并全部通过：

```powershell
node --check scienceagent\web\levels\l5.js
node --check scienceagent\web\mission.js
node --check scienceagent\web\ai-actions.js
node --check scienceagent\web\journey.js
node --check scienceagent\web\scene-context.js
node --check scienceagent\web\product-lineage\state.js
node --test scienceagent\tests\product-lineage-state.test.mjs   # 8/8 pass
node --test scienceagent\tests\chapter-tree.test.mjs            # 6/6 pass
```

未覆盖：浏览器内 L5/Mission 的真实点击回归（仓库无 DOM/3D 测试设施）。手工回归清单：

1. 直接进 L5 → 选 6 件油品 → 确认 → `setNodeDone(4)`；退出重入，选择与完成态仍在。
2. Mission M5 → 进入 L5 后为 challenge；点选新产品 → M5 完成；取消选择不完成。
3. 谱系进入 explore → 点击产品只发 `inspect_product`，M5 不变。
4. AI 建议在 M5 中执行 `select_product` → M5 不完成并提示。
5. Journey 导览到产品去向 → M5 不因 `select(0)` 完成。

## 9. 仍留问题

| 级别 | 项 | 状态 |
|---|---|---|
| P0（部分） | 产品无真实模型资产 | 本轮冻结为“程序化表示”；后续做资产或明确接受 |
| P0（部分） | L5 入口仅 hook | 决策：复用 hook，不新增入口 |
| P1 | `AIActions.select_product` 白名单 0..5，而 L5 有 10 件；目前恰好全为油品 | 未改，待谱系产品映射后统一 |
| P1 | explore 模式下产品没有“高亮/详情”，只改 note 文案 | 待谱系面板实现 |
| P1 | M5 是否改为“六件全选才算完成”仍未人工确认 | 未改判定，只加来源/模式守卫 |
| P2 | L5 无 DOM/3D 自动化测试 | 保持手工清单 |

## 10. 回滚

按文件回滚即可；无数据结构迁移、无依赖变更。回滚时同步移除 `sandbox.html` 中 `product-lineage/state.js` 并恢复版本号 `l5.js?v=v23`、`ai-actions.js?v=1`、`journey.js?v=7`、`mission.js?v=14`、`scene-context.js?v=1`、`write.html` 的 `scene-context.js?v=1`。
