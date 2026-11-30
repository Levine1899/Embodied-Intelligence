# 42 · 跨场景上下文与返回恢复（阶段 4）

## 1. 状态分层

只保存稳定业务 ID 和 UI 状态，不保存 Three.js 对象引用。

### 1.1 产品谱系状态（既有）

`web/product-lineage/state.js` → sessionStorage `kepu.productLineage.v1`

```js
{
  mode: 'explore' | 'challenge',
  productId, routeId, processId,
  exploreView: 'overview' | 'route',
  category, drawerOpen,
  products: [], completed,
  updatedAt
}
```

生命周期：点击产品/路线/节点、开关抽屉、切换类别时写入；L5 进入时恢复；`reset()` 清空。

### 1.2 定位返回上下文（本轮新增）

`web/product-lineage/locate.js` → sessionStorage `kepu.productLineage.locate.v1`

```js
{ productId, routeId, processId, deviceId, hotspot, createdAt }
```

生命周期：定位成功后写入；返回 L5 成功后清空；过期或取消时不使用。

## 2. SceneContext 决策

本轮**不新增** `selectedProductId / selectedRouteId / selectedProcessId` 到 SceneContext，理由：

- 这三个字段属于“产品谱系业务状态”，生命周期与 `kepu.productLineage.v1` 完全一致；
- 放进 SceneContext 会与 `setLevel / exitLevel / clearSelection / handoff` 的“当前场景/设备”语义混在一起，且 handoff 只应携带跨场景必需的上下文；
- 现有 `SceneContext.levelId` 已能表达“当前在 L4/L5”，返回时按 level 恢复即可；
- 旧数据仍可读取，未整体重构 SceneContext。

若后续要在 AI 侧读取“用户当前选中的产品/路线”，建议从 `ProductLineageState` 读，而不是复制进 SceneContext。

## 3. 返回流程

1. L4 与 L5 都在各自的 `exit()` / `enter()` 中清理临时监听与 UI；`locate.js` 只依赖公开能力。
2. 返回时 `returnToLineage()`：
   - 先把 `{mode:'explore', productId, routeId, processId, exploreView:'route', drawerOpen:true}` 写回 `ProductLineageState`；
   - `__l4.exit()`；
   - 等 L4 退场稳定（`!__l4active && !stage.isLevel()`），再 `selectStage(4,true)` + `levelHook(4)`；
   - 最多 3 次重试（700ms），避免落在退场动画中；
   - 成功后清空 locate 上下文并移除返回按钮。
3. L5 `show()` 的顺序：`restore()` → `render()` → 路线分支 `buildRoute()` → `paintSelection()` → `renderNodeCard()` → `frameRoute()`。
4. `restore()` 从稳定 ID 重建：
   - productId 校验存在 → 设置产品；
   - routeId 校验属于该产品 → 进入路线视图；
   - processId → `treeNodeMaybe()` 转成 `n_<processId>`，只在该节点存在时设置 `nodeId`；
   - 类别、抽屉、模式沿用持久化值。
5. 对象重建：路线节点、边、标签由 `buildRoute()` 按当前 DAG 重新创建；不引用旧 Object3D。

## 4. 异常与并发

| 场景 | 处理 |
|---|---|
| 快速连点不同工艺 | 每次 `locate()` 生成新 token，旧请求在下一个等待点返回 `locate_cancelled` |
| 定位中退出 L5 | `onLeave` 后的等待检测取消，不切 L4 |
| 定位中进入其他场景 | 等待 `__l4active` 时超时/取消，返回失败，不选中热点 |
| ID 不存在 / 关系不匹配 | 校验阶段直接返回对应 code，不切场景 |
| L4 模型加载失败 | 返回 `model_unavailable`，不带病定位 |
| 返回时 L5 面板已销毁 | L5 `show()` 重新 `ensureUI()`/`ensureBuilt()`，按稳定 ID 重建 |
| L5 重复进入 | 模块单实例；`hide()/dispose()` 清理监听与 DOM，重复 `show()` 不重复注册 |
| 返回时 L5 未就绪 | 等 `__l5active`，最多重试 3 次；失败保留 locate 上下文供再次返回 |

## 5. 已验证

- 返回后 `getExploreState()`：`view:'route'`、`productId:'gasoline'`、`routeId:'r_gasoline_blend'`、`nodeId:'n_p_atm_distillation'`、`drawerOpen:true`。
- 节点卡恢复：`#pl5-node` 可见，标题为“常压蒸馏”，说明、输入输出、事实与来源可读。
- 路线视图恢复：`.pl5` 带 `is-route`，产品索引隐藏，路线高亮按节点重建。
- 返回按钮在回到 L5 后移除，不残留到下一次进入。
- 旧 M5 隔离未受影响（探索状态与 challenge 的 `picked/completed` 分开；定位流程不调用 `select_product`）。

## 6. 已知限制

- `createdAt` 目前只用于诊断，不强制超时；若后续需要“过期上下文”，在 `locate.validate` 中加 TTL。
- 若用户在 L4 期间手动切换章节（不是通过返回按钮），当前实现不会自动恢复；返回按钮仍在时点击才恢复。
- 节点卡恢复为“默认展开”，若后续希望恢复为“仅高亮不展开”，可把 `renderNodeCard()` 改为按 `drawerOpen && nodeId` 条件调用。
