# 32 · 场景生命周期与资源管理

> 阶段：3（Three.js 接入）
> 范围：L5 探索/挑战共用一套关卡生命周期；不新建 renderer/scene；不依赖 `setTimeout` 猜测场景就绪。
> 实现：`web/levels/l5.js`、`web/product-lineage/l5-explore.js`。

---

## 1. 所有权

| 对象 | 创建者 | 持有者 | 销毁 |
| --- | --- | --- | --- |
| `WebGLRenderer` | `immersion.js` `initThree()` | `window.__stage` | 页面生命周期，不销毁 |
| 总览 `Scene` / `Camera` | `immersion.js` | `window.__stage` | 页面生命周期 |
| L5 关卡 `PerspectiveCamera` | `l5.js` `ensureCamera()` | `l5.js` 闭包 | 不销毁（复用） |
| 挑战组 `G` / 物品 / `picked` | `l5.js` `build()` | `l5.js` 闭包 | 不销毁（隐藏） |
| 探索组 `root`（`OV`/`RT`） | `l5-explore.js` `create()` | 探索模块实例 | `dispose()` 时释放 |
| 探索 DOM `#pl5-ui` | `l5-explore.js` `create()` | 探索模块实例 | `dispose()` 时移除 |
| 事件监听 | 各自模块 | 各自闭包 | 探索 `dispose()`；挑战常驻 |

没有第二个渲染器、没有第二个 `Scene`；探索与挑战都通过 `stage.use(baseScene, camera)` 接管现有画布。

---

## 2. 进入流程（`enterWithMode(next)`）

顺序固定，任一步失败都走回退或记录错误：

1. `if (stage.isLevel()) return;` —— 已在关卡中不重复进入。
2. `build()`（仅首次）—— 创建挑战组 `G`、10 件物品、`picked`、DOM `.lvl`。
3. `ensureCamera()`（仅首次）—— 创建 L5 的 `PerspectiveCamera(42, 1, 0.1, 400)`。
4. `ensureExplore()` —— 创建探索模块（仅首次）；失败则禁用探索并记录。
5. 写 `mode/modeTouched`，`ProductLineageState.setMode(next)`。
6. `applyState()` —— 挑战恢复 picked/completed；探索 `explore.show()` 内部恢复选择与视图。
7. 隐藏工厂组：`factoryGroup = stage.scene.getObjectByName('industry-sandbox')`，保存 `factoryVisible` 后 `visible=false`。
8. `camera.position.copy(stage.camera.position)`，`stage.use(baseScene, camera)`。
9. `stage.setOverviewVisible(false)`。
10. `window.__l5active=true`、`body.classList.add('in-level')`。
11. 分支：
    - explore：`explore.show()` → 成功则隐藏 `.lvl`、`#l5-act`；
    - challenge：显示 `.lvl`、隐藏 `#pl5-ui`、`fly 1800ms` 到挑战机位。
12. `phase='idle'`（探索）或 fly 完成后 `phase='idle'`（挑战）。

**没有用 `setTimeout` 等待场景就绪**：`stage.use` 是同步的，`ensureCamera/ensureExplore/build` 都是同步创建；唯一的定时器是相机动画与定位跳转的显式等待，且都有回调/清理。

---

## 3. 模式切换（`setMode` / `applyMode`）

`setMode(next)`：

1. 写 `mode`、`modeTouched`、`ProductLineageState.setMode(next)`；
2. 若 `__l5active && stage.isLevel()`，调用 `applyMode()`；
3. 若不在关卡，只记录，等下次 `enterWithMode` 生效。

`applyMode()`：

| 目标 | 动作 |
| --- | --- |
| → explore | `ensureExplore()`；`explore.show()`（失败：dispose + 回退 challenge）；隐藏 `.lvl`、`#l5-act`；不重复注册监听 |
| → challenge | `explore.hide()`；显示 `.lvl`；`applyState()`；`fly` 1200 ms 回挑战机位；清探索节点卡/抽屉状态 |

切换过程中：

- 探索模块的 `root` 只是 `visible=false`，不销毁；切回时复用同一几何/材质/DOM。
- 挑战组同理只隐藏；`picked` 保留。
- 不重复 `create()`、不重复 `addEventListener`（探索监听在 `create()` 内一次注册，`dispose()` 才移除）。

---

## 4. 相机状态

`l5.js` 内的相机过渡：

```js
let flyHandle = null;
let phase = 'idle'; // idle | enter | exit
```

- `fly(values, ms, onDone)` 用 `requestAnimationFrame` 插值；完成或 `prefers-reduced-motion` 时直接赋值，并清 `flyHandle`。
- `interrupt()`：仅当 `phase === 'enter'` 时取消 `flyHandle` 并把 `phase` 置 `idle`；exit 阶段不可中断，避免 `stage.back()` 提前。
- 用户 `pointerdown` / `wheel` 触发 `interrupt()`；探索的 UI 内事件全部 `stopPropagation`，不会误触发。
- 退出时 `fly 1500ms` → `phase='idle'`、`setOverviewVisible(true)`、`stage.back()`。
- 没有自动旋转、没有鼠标追随；`updateCamera()` 在 `activeScene` 时直接 return，由关卡自管。

---

## 5. 探索模块生命周期

### 5.1 创建（`create(ctx)`）

1. 建 `root` 组挂 `stage.baseScene`，位置 `anchor`；建 `OV`（概览）与 `RT`（路线）。
2. 建共享几何 `GEO`：球、环、proxy、slab、hub、hubRing、equip；产品节点克隆材质（选中态需要独立颜色）。
3. 建 `#pl5-ui` 并挂 `stage.viewport`；一次性注册：
   - UI 上的 `pointerdown/pointermove/wheel`（`stopPropagation`）；
   - UI 点击委托（`data-act`）；
   - viewport 的 `pointerup`（拾取）与 `pointerdown/wheel`（interrupt）；
   - 标签 LOD 的 `requestAnimationFrame` 循环（每 ~140ms 更新一次）。
4. `restore()` 从 `ProductLineageState` 读探索字段，建立 `state`。
5. 返回公开方法（`show/hide/.../dispose`）。

### 5.2 显示 / 隐藏

- `show()`：`root.visible=true`、`#pl5-ui.style.display='block'`、恢复状态、构建视图、启动 LOD。
- `hide()`：`root.visible=false`、`#pl5-ui.style.display='none'`、停止 LOD（`cancelAnimationFrame`）、关闭节点卡/抽屉的内部状态但保留持久字段。
- `dispose()`：移除 DOM、解绑全部事件、取消 rAF、从 `baseScene` 移除 `root`、清空 `OV/RT` 子对象与共享几何引用。

### 5.3 重复进入

- `l5.js` 的 `ensureExplore()` 检查 `explore` 是否已存在；存在则复用。
- 浏览器实测：连续进入/退出 3 次后仍只有 1 个 `#pl5-ui`、1 个 canvas；一次产品点击只增加 1 条 history。

---

## 6. 挑战模块生命周期（保持旧实现）

- `build()` 只执行一次：挑战组 `G`、10 件物品、选中环、proxy、`.lvl` DOM。
- `enter()` 只隐藏/恢复，不重建；`picked` 跨进入保留（除非 `reset()`）。
- `complete()` 设置 `completed`、`stage.setNodeDone(4,true)`、按钮 disabled；重新进入时 `applyState()` 恢复。
- `reset()`：清 `picked`、`completed`、pending、探索 UI，并 `ProductLineageState.reset()`。

---

## 7. 失败降级

| 失败点 | 行为 |
| --- | --- |
| `window.ProductLineageExplore` 缺失 | `ensureExplore()` 记录错误，探索不可用；`enterDefault` 仍可进挑战 |
| `explore.show()` 抛错 | `try/catch` → `explore.dispose()` → `mode='challenge'` → 走挑战分支；`console.error` 保留原因 |
| `ProductLineageData` 缺失/校验失败 | 探索 `show()` 直接显示错误提示并停止渲染；不进入半成品状态 |
| 产品/路线数据缺失 | 抽屉/路线条显示“数据不可用”，不抛异常 |
| 工艺无设备映射 | 节点卡显示“无三维设备映射，仅知识说明”，不显示定位按钮 |
| 定位跳转失败 | `locateInRefining` 每一级 `try/catch` + `console.error`，toast 提示；不阻断退出 |
| 相机 fly 被中断 | `interrupt()` 清 `flyHandle`，保持当前位置；后续 `phase` 正常 |

没有“吞异常”：所有捕获都至少 `console.error`，探索失败还会在 UI 上提示。

---

## 8. 跨场景定位时序

```js
function locateInRefining(mapping) {
  exit(function () {
    try { stage.selectStage(3, true); } catch (e) { console.error(e); }
    setTimeout(function () {
      try { var hook = stage.levelHook(3); if (hook) hook(); } catch (e) { console.error(e); }
      setTimeout(function () {
        try { if (window.__l4 && mapping && mapping.l4Hotspot) __l4.selectHotspot(mapping.l4Hotspot); }
        catch (e) { console.error(e); }
      }, 2200);
    }, 700);
  });
}
```

- 先 `exit` 完成 L5 的 1500 ms 退出与 `stage.back()`；
- 再切 L4、等 700 ms 让 `selectStage` 的相机过渡开始、调 `levelHook(3)` 进入 L4；
- 再等 2200 ms 让 L4 的 `tower.obj` 加载与热点就绪，调 `selectHotspot`；
- 三级都 `try/catch`，失败只提示。
- 这里的定时器是**跨场景编排**（不是“猜场景就绪”）：L4 进入本身是异步模型加载，没有可用的事件回调；已把风险限制在定位入口。

---

## 9. 对 L1–L4 的影响

- 未修改 L1/L2/L3/L4 的代码。
- 进入 L5 只操作 `baseScene` 的工厂组可见性、`stage.use`、`stage.setOverviewVisible`、`body.in-level`、`#stages` 完成标记；退出时全部恢复。
- 实测 L4 `levelHook(3)`：`isLevel=true`、`__l4.isolated=1`、`levelId='l4'`；`__l4.exit()` 正常。
- 实测 L1 `levelHook(0)`：`levelId='l1'`。
- L2/L3 未改代码，未重复回归。

---

## 10. 检查清单

- [x] 无新增 renderer / scene / 全局相机
- [x] 探索组挂 `stage.baseScene`
- [x] UI 挂 `stage.viewport`，随 `dispose()` 移除
- [x] 共享几何，材质按节点克隆
- [x] 事件只注册一次，可解绑
- [x] 重复进入复用实例（1 个 #pl5-ui / 1 个 canvas）
- [x] 模式切换不重建、不重复监听
- [x] 相机过渡可中断（enter）、退出不可中断
- [x] 失败有提示/回退，无静默 catch
- [x] 定位跨场景有分级 try/catch
- [x] L1/L4 回归通过；L2/L3 未改
- [ ] 移动端/触屏专项
- [ ] 1440/1920 人工视觉复核
- [ ] 浏览器自动化接入 CI

---

## 13. 追加修正

- **宿主定位**：探索模块挂载时，若 `stage.viewport` 计算样式为 `static`，临时设 `position:relative`，`dispose()` 时还原；修复 `.pl5` 的 `absolute inset:0` 相对 window 定位导致抽屉/节点卡溢出场景。
- **模式切换的组可见性**：`applyMode`/`enterWithMode` 在探索/挑战切换时同步 `G.visible`；因 `__lvlEntry` 包装器会在回调后重新显示本关分组，探索分支用 `setTimeout(...,0)` 再压一次。
- **索引自适应**：`frameOverview()` 读取 `.pl5-index` 宽度并把相机中心左移；索引收起/路线视图时索引隐藏。
