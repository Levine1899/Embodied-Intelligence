# 41 · L4 设备定位能力与适配层（阶段 4）

## 1. L4 的真实能力（先核查，不假设）

现有 L4 没有通用“按 processId 定位”的接口。可用的真实能力只有：

- `window.__l4.loaded`：模型/塔体是否就绪；
- `window.__l4.hotspotPoint(id)`：热点世界坐标（仅已注册热点）；
- `window.__l4.selectHotspot(id)`：选中热点；
- `window.__l4.selectedHotspot`：当前选中热点（本轮新增 getter）；
- `window.__l4.exit()`：退出 L4；
- `window.__stage.selectStage(3, true)` + `levelHook(3)`：走现有场景切换。

真实模型与热点只有两处：

| 工艺 | deviceId | L4 热点 | 模型 | 可定位 |
|---|---|---|---|---|
| 常压蒸馏 `p_atm_distillation` | `atmospheric_tower` | `atm` | `tower.obj` + 塔体 | 是 |
| 减压蒸馏 `p_vacuum_distillation` | `vacuum_tower` | `vacuum` | `tower.obj` + 塔体 | 是 |

其余 27 条工艺映射均为 `locatable:false`（`web/product-lineage/data/devices.js`），包括催化裂化、重整、加氢、焦化、乙烯等；这些没有可定位的三维设备模型，不得用“塔”“罐”等无关对象替代。

## 2. 定位请求契约

```js
ProductLineageLocate.create({ D, stage, registry, onLeave })
  .locate({ productId, routeId, processId, deviceId? })
  → Promise<{ ok, code?, message?, deviceId?, hotspot? }>
```

校验顺序（任一失败即返回，不切换场景）：

1. 产品存在 → `product_not_found`
2. 路线属于该产品 → `route_not_in_product`
3. 工艺属于该路线 DAG 子图 → `process_not_in_route`
4. 工艺有审核设备映射 → `no_device_mapping`
5. 设备在正式注册表 → `device_not_registered`
6. 映射标记可定位（模型存在） → `model_unavailable`
7. 场景可切换且 L4 就绪 → `scene_not_ready`
8. 请求未被取消、上下文未过期 → `context_expired` / `locate_cancelled`
9. 热点选中成功 → `locate_failed`

`deviceId` 省略时取审核映射里的设备；显式传入时必须是同一映射，不做名称模糊匹配。

## 3. 跨场景定位流程

1. 校验通过后保存返回上下文（sessionStorage `kepu.productLineage.locate.v1`）：productId / routeId / processId / deviceId / hotspot / createdAt。
2. `onLeave()` 退出 L5（`__l5.exit()`）。
3. 等 L5 退场稳定（`!stage.isLevel() && !__l4active`），再 `selectStage(3,true)` + `levelHook(3)`；最多 3 次重试（700ms），避免落在过渡动画中。
4. 等 `__l4active && __l4.loaded && __l4.hotspotPoint(hotspot)`，不使用固定延时。
5. `__l4.selectHotspot(hotspot)`，并检查 `__l4.selectedHotspot === hotspot`。
6. 成功：在 L4 挂 `.pl-lineage-return` 返回按钮（固定在右侧，避开章节树与 AI 面板）。
7. 返回：`__l4.exit()` → 等 L4 退场稳定 → `selectStage(4,true)` + `levelHook(4)` + `__l5PendingMode='explore'`，最多 3 次重试。

取消：`cancel()` 置 token；等待中检测到取消、用户退出或场景被其他入口切换时返回 `locate_cancelled`，不再选中热点。

## 4. 本轮实测证据

- `__plLocate.validate`：
  - 不存在的产品 → `product_not_found`
  - 路线属于别的产品 → `route_not_in_product`
  - 工艺不在路线 → `process_not_in_route`
  - 无审核映射 → `no_device_mapping`
  - 合法请求 → `ok:true`
- 真实链路：L5 汽油 → 路线 `r_gasoline_blend` → 常压蒸馏 → 定位：
  - `__l4active=true`、`__l4.loaded=true`、`selectedHotspot='atm'`、`sceneContext.levelId='l4'`，返回按钮出现。
- 返回链路：点击返回 → `__l5active=true`、`mode='explore'`、产品/路线/节点恢复，见 `42-context-restoration.md`。

## 5. UI 约束

- 只有真实映射 + 可定位能力才显示“定位设备”；否则显示“无三维设备映射”。
- 装置示意区明确写“教学示意 / 真实模型见 04 炼化”，不称为真实工业设备模型。
- 不把产品谱系的教学连线画进装置区，也不把装置区当作物料管线。

## 6. 已知限制

- L4 只有两个热点，定位覆盖面有限；没有模型的工艺只能看知识卡。
- 热点是塔体上的可识别区域，不是精确到设备部件的坐标；高亮以塔体/热点 ring 为准。
- 如果 L4 模型加载失败，返回 `model_unavailable`，不会带病选中。
