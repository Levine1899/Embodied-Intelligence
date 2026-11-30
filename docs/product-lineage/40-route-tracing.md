# 40 · 产品工艺路线溯源（阶段 4）

## 1. 范围与数据来源

本阶段只读取阶段 1 的正式数据，不在 UI 里另写路线：

- `web/product-lineage/data/products.js`：14 个产品（A3 / B5 / C6）。
- `web/product-lineage/data/routes.js`：20 条路线（15 条 primary、4 条 alternative、1 条 blend）。
- `web/product-lineage/data/graph.js`：73 个节点 / 87 条边，节点与边是路线高亮的唯一依据。
- `web/product-lineage/data/processes.js`、`facts.js`、`sources.js`：节点说明、事实与来源。
- `web/product-lineage/data/devices.js`：工艺 → 设备映射（是否可定位）。

UI 不复制、不改写这些数据；路线切换只改变 `routeId` 与高亮集合。

## 2. 交互入口

1. `levels/l5.js` 以 explore 模式进入 L5，`product-lineage/l5-explore.js` 负责谱系场景与 UI。
2. 点击产品（三维节点或右侧 `#pl5-index` 列表）→ `selectProduct(productId)`：
   - 写 `state.productId`，抽屉打开；
   - 抽屉列出 `D.routesForProduct(productId)` 的已审核典型路线；
   - 只显示 `reviewStatus === 'source_verified'` 或正式标注为 draft 的路线，并保留“替代路线”标签。
3. 点击路线 → `openRoute(routeId)`：
   - 写 `state.routeId`、`state.view='route'`、清空 `state.nodeId`；
   - `buildRoute()` 按 `route.edgeIds` 从正式 DAG 取边，按最长路径分层；
   - 多输入、并行分支、汇合都按边关系绘制，不手工补线。
4. 点击工艺节点 → `selectNode(nodeId)`：
   - 高亮节点与相邻边，打开节点说明卡；
   - 说明包含输入/输出、在当前路线中的作用、可核验事实与来源；
   - 有审核设备映射且能力可用时显示“定位设备”，否则明确写“无三维设备映射”。

## 3. 视觉状态

- 当前路线：路线标题、路线类目、“返回全景”可见，其他路线不出现在画布上，只在抽屉里作为可切换项。
- 当前节点：节点放大 + ring 放大 + emissive 提亮；同路线其他节点保持常态。
- 替代路线：在抽屉中以“替代路线”标签区分；进入后单独绘制，不与当前路线串联。
- 标签：路线视图只保留工艺/产品/选中节点标签，避免堆叠；标题与类目常显。
- 设备区：装置示意独立底板，不参与路线连线；没有证据的连线不绘制为工业管线。

## 4. 定位入口

节点卡上的“定位设备”按钮只在该工艺存在审核映射且 `locatable === true` 时出现：

```js
onLocate({ productId, routeId, processId, deviceId })
```

由 `levels/l5.js` 的 `locateInRefining(req)` 转发给 `product-lineage/locate.js`，详见 `41-device-capability.md`。

没有映射的工艺：
- 仍可查看工艺说明、输入输出、事实与来源；
- 不显示定位按钮；
- 不伪造设备、不拿无关设备替代。

## 5. 覆盖与验证

已验证：
- 汽油 `r_gasoline_blend`：5 分支（直馏石脑油、重整生成油、异构化油、烷基化油、FCC 石脑油）汇入调合节点；
- 柴油：常压柴油加氢精制 + 减压蜡油加氢裂化两条主路线；
- 航空煤油：加氢精制、加氢裂化两条路线可切换；
- 汇合节点与多输入边按 DAG 渲染；替代路线可切换且不混入当前路线。

## 6. 已知限制

- 路线视图在 1366 下节点仍偏密，复杂路线建议后续做分层或缩放；本轮只收敛标签，不改变拓扑。
- 节点位置是按层与分支顺序计算的展示坐标，不是真实工厂坐标；页面已标注“教学关系，非物流管线”。
- 只有常压塔/减压塔两条工艺具备真实 L4 定位能力，其余节点只展示知识信息。

## 7. 相关文件

- `web/product-lineage/l5-explore.js`（`selectProduct / openRoute / selectNode / buildRoute / applyLabels`）
- `web/product-lineage/locate.js`（定位适配层）
- `web/levels/l5.js`（`locateInRefining`、定位服务生命周期）
- `web/levels/l4.js`（`selectedHotspot`、返回按钮挂载）
- `web/sandbox.html`（脚本装载顺序与版本）
