# 00 · 基线审查：沉浸式讲解与 L4/L5 的真实运行方式

- 审查日期：2026-11-30
- 审查对象：`scienceagent/web/` 中的沉浸式讲解（`sandbox.html`）及其 L4 炼化、L5 产品去向、场景状态、任务与设备注册模块
- 审查方式：只读源码 + 全量调用点检索；**未修改任何生产代码、配置、依赖或业务逻辑**；未在浏览器中运行页面（运行时行为均标注为“静态可证”或“待运行验证”）
- 本阶段结论用于“石油产品谱系”新功能的工程可行性判断，不代表已实施

---

## 0. 结论摘要

1. **唯一入口是 `scienceagent/web/sandbox.html`**，没有独立的 `immersion.html`。所有脚本以 IIFE + `window` 全局方式按 `<script>` 顺序加载，无构建、无 ES Module。
2. **Three.js 的 renderer / scene / 总览 camera 由 `immersion.js` 的 `initThree()` 独占创建和维护**。L1–L5 各自 `new THREE.PerspectiveCamera(...)`，通过 `window.__stage.use(scene, camera)` 切换 `activeScene / activeCamera`；总览相机从不被销毁。
3. **L5 已经存在**，当前是“石油产品识别小游戏”：10 个程序化几何物品、DOM chip + Three.js 射线两套入口、共用一个 `picked` Set、一个 `select_product` 交互事件。**没有产品谱系、路线、工艺节点或详情面板。**
4. **产品选择没有“选中/取消”两种事件**：`toggle()` 选中与取消都发 `select_product`，只能靠 `mission.js` 比较 `__l5.picked.length` 是否比基线增加来判断 M5。任何一次新增选中（用户点击、AI 动作、journey 自动选 0）都会完成 M5；M5 也不要求 L5 的“6 件全选”挑战真正完成。
5. **产品状态完全在内存**：`picked` 只在 `l5.js` 的 IIFE 闭包里，既不写 `SceneContext`，也不进 `handoff()`、`sessionStorage`、`localStorage`。跨场景/刷新会丢失；退出再进入则保留旧选择但 UI 不重置。
6. **设备定位能力非常有限**：L4 只有 4 个手写热点和 3 个真实模型分组（`atmospheric_tower` / `vacuum_tower` / `heater`）；`stage.enterDetail(objectId)` 只遍历 `worldRoot`（`'industry-sandbox'`），而关卡分组 `G` 直接挂在 `baseScene` 上，静态推断对 L4/L5 设备会返回 `false`（待运行验证）。`registry.anchor` / `modelNode` / `overviewRepresentation` / `detailRepresentation` 无任何加载或定位代码消费。
7. **没有产品模型资源**：`web/assets/models/` 只有 `.gitkeep`；`fuel_dispenser`、`plastic_bottle`、`fiber_spool`、`lubricant_can`、`asphalt_slab` 的 `modelPath` 全为 `null`。L5 的 10 件物品全部是 `Box/Cylinder/Cone/Sphere` 程序化几何。
8. **可安全新增产品谱系的接入点是 L5 及其外层包装**：新增独立模块 + L5 内少量显式回调，不改变 `__stage` / `registry` / `scene-context` 既有语义；但必须先解决“探索点击误触发 M5”和“状态不持久化”两个 P0。

---

## 1. 审查范围与文件清单

### 1.1 入口与加载顺序

真实入口：`scienceagent/web/sandbox.html`。

按 `<script>` 出现顺序（括号内为缓存参数）：

| 顺序 | 脚本 | 作用 |
|---|---|---|
| 1 | `assets/three.browser.js` | Three.js 运行库（全局 `THREE`） |
| 2 | `assets/obj-lite.js?v=1` | 自研 OBJ/MTL 轻量加载器 |
| 3 | `assets/site/ambient.js?v=3` | 环境音效 |
| 4 | `world/registry.js?v=v40` | `PETRO_REGISTRY` 数据 |
| 5 | `world/state.js?v=v41` | `PETRO_DEVICE_STATE` 设备状态 |
| 6 | `scene-context.js?v=1` | `SceneContext` 跨场景上下文 |
| 7 | `immersion.js?v=fix92` | 总览渲染、`window.__stage`、设备卡、章节联动 |
| 8 | `kb-sources.js?v=5` | 知识来源 |
| 9 | `ai.js?v=kb13` | AI 问答面板（`window.__leadai`） |
| 10 | `levels/entry.js?v=v44` | 关卡公共注册/标签/粒子流 |
| 11 | `levels/l1.js?v=v80` | 地下开采 |
| 12 | `levels/l2.js?v=v58` | 地面处理 |
| 13 | `levels/l3.js?v=v77` | 储运 |
| 14 | `levels/l4.js?v=v65` | 炼化 |
| 15 | `levels/l5.js?v=v23` | 产品去向 |
| 16 | `ai-actions.js?v=1` | AI 动作白名单 |
| 17 | `journey-store.js?v=2` | 导览持久化 |
| 18 | `voice.js?v=9` | 语音 |
| 19 | `mission.js?v=14` | M5 任务状态机 |
| 20 | `journey.js?v=7` | 自动导览 |
| 21 | `float-chat.js?v=8` | 浮动问答 |
| 22 | `immersion-chapters.js?v=1` | 章节数据（纯函数） |
| 23 | `assets/site/immersion-chapter-tree.js?v=1` | 章节树组件 |
| 24 | 页尾内联脚本（约 545-578 行） | 创建章节树、`window.__chapterTree` |

约束：

- 无打包器、无 `type="module"`；新模块必须继续用 IIFE + `window` 全局，并在 `sandbox.html` 中按依赖顺序插入 `<script>`。
- 关卡面板 `.lvl` 由各 `l*.js` 动态创建并 `appendChild` 到 `stage.viewport`；`body.in-level` 时隐藏 `.scene-title`。
- 样式内联在 `sandbox.html`（含 `<style id="level-css">` 等）。新增样式可以继续内联，或新增 `<link>`，但不能依赖构建期 CSS 处理。

### 1.2 关键 DOM

| 选择器 | 说明 |
|---|---|
| `#viewport` | Three.js canvas 容器；`renderer.domElement` 被 `prepend` 到此处 |
| `#stages` | 5 个 `button[data-stage="0..4"]`，环节切换 |
| `#device-card` | 设备卡；含 `#device-stage/#device-name/#device-text/#device-ask/#device-read/#device-chapter/#device-close` |
| `#device-list` | 设备清单（`buildDeviceList` 生成，按环节分组） |
| `.side` | 右栏；`mission.js` 把 `#mission-card` 插到其第一个子节点 |
| `#task-probe` | 右栏任务面板，含 `#task-label/#task-state/#question/#choices/#feedback` |
| `#chapter-tree` | 左侧章节树挂载点 |
| `#chapter-link` / `#next` | 章节链接 / 下一环节 |
| `#tour-cta` / `#play` / `#depth` | 导览、播放、景深 |
| `#fallback` | WebGL 不可用时的降级提示 |
| `<dialog id="details">` | 存在于 `sandbox.html:203`，`immersion.js:11` 取得引用，但**未发现打开它的业务调用**（`#details` 全仓仅这两处） |
| `<dialog id="about">` | 关于弹窗 |

### 1.3 审查覆盖的文件

核心：

- `scienceagent/web/immersion.js`（2221 行）
- `scienceagent/web/levels/entry.js`
- `scienceagent/web/levels/l1.js` / `l2.js` / `l3.js` / `l4.js`（732 行） / `l5.js`（307 行）
- `scienceagent/web/world/registry.js`（189 行）
- `scienceagent/web/world/state.js`
- `scienceagent/web/scene-context.js`（421 行）
- `scienceagent/web/mission.js`（553 行）
- `scienceagent/web/ai-actions.js`
- `scienceagent/web/ai.js`
- `scienceagent/web/journey.js`
- `scienceagent/web/journey-store.js`
- `scienceagent/web/assets/site/immersion-chapter-tree.js`
- `scienceagent/web/immersion-chapters.js`
- `scienceagent/web/assets/obj-lite.js`（123 行）
- `scienceagent/web/assets/hero/index.json`、`assets/tower/tower.meta.json`
- `scienceagent/tests/`（仅 `chapter-tree.test.mjs` 与 auth 系列）
- `scienceagent/docs/` 既有 38 份 MD（仅作交叉参考，不作为功能证据）

---

## 2. 渲染三件套由谁创建和维护

### 2.1 创建位置

`immersion.js` 的 `initThree()`（约 1081-1300 行）：

```js
if (!window.THREE) throw new Error('三维运行库未加载');
scene = new THREE.Scene();
camera = new THREE.PerspectiveCamera(40, 1, 0.1, 220);
renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
viewport.prepend(renderer.domElement);
```

- `scene`：总览唯一场景，`background 0x0b0f11`，`FogExp2 0x0b0f11/0.004`；根组 `sceneRoot = new THREE.Group()`，`name = 'industry-sandbox'`，赋给 `worldRoot` 并 `scene.add(sceneRoot)`。
- `camera`：总览唯一相机，`fov 40`。
- `renderer`：唯一 WebGLRenderer；`webglcontextlost / webglcontextrestored` 控制 `#fallback`。
- 光照：Hemisphere(2.0) + key(3.5) + rim(2.8) + warm(1.5)。
- 每帧 `render()`（约 1040-1068 行）：`updateCamera()` → 更新管道粒子 → `pumpAnim` → `updateLabels` → `renderer.render(activeScene || scene, activeCamera || camera)`。

### 2.2 归属与切换

| 资源 | 所有者 | 关卡如何获得 | 是否销毁 |
|---|---|---|---|
| `scene`（总览） | `immersion.js` | 关卡把自建 `Group G` 直接 `baseScene.add(G)` | 从不销毁 |
| `camera`（总览） | `immersion.js` | 关卡不直接使用，`stage.camera` 在进入前返回它 | 从不销毁 |
| `renderer` | `immersion.js` | `stage.renderer` 暴露 | 从不销毁 |
| 关卡相机 | 各 `l*.js` | `new THREE.PerspectiveCamera(42, 1, 0.1, 400)`，`stage.use(baseScene, camera)` | 不销毁，留在闭包 |
| 关卡场景内容 | 各 `l*.js` | `baseScene.add(G)`，`__lvlGroup(i, G)` 控制可见性 | 退出只隐藏，不 `dispose` |

关键事实：

- `immersion.js` 中所有关卡都把 `G` 加到 **`baseScene`（总览 scene）**，而不是加到 `worldRoot` 或独立 scene：`l1.js:643`、`l2.js:52`、`l3.js:53`、`l4.js:85`、`l5.js:36`。
- `window.__stage.use(s, c)` 只做引用切换和 `in-level` 类、`stage-level` 事件，不修改 `s`/`c` 的父级。
- `window.__stage.back()` 只把 `activeScene/activeCamera` 置空并调用 `SceneContext.exitLevel()`；场景内容仍在 `baseScene` 中。
- 因此“资源释放”在现实现中**不存在**；退出 = 隐藏 + 恢复总览可见性。重复进入不会重复创建（各关卡用 `if (!G) build()` 或等价判断），但也不会重置关卡内部状态。

---

## 3. L1–L5 的创建、进入、退出、复用与释放

### 3.1 公共机制

- `levels/entry.js` 提供：
  - `window.__lvlEntry(index, label, onClick)`：把 `onClick` 写入 `window.__levelHooks[index]`，包一层 `window.__onlyLevelGroup(index)` 后再回调；回调结束后把本组设回可见。
  - `window.__lvlGroup(i, g)`：登记关卡 Group，并先 `g.visible = false`。
  - `window.__onlyLevelGroup`、`window.__makeFlow(scene, curve, opts)`、`window.__lvlLabel(text, hex)`。
- 右栏 `#enter-level` 按钮由 `immersion.js` 的 `syncTaskPanel()`（26-65 行）按当前环节动态创建，点击执行 `window.__levelHooks[i]()`。
- 总览点击设备（`pointerup`，约 1241-1292 行）在命中 `modelGroups` 后调用 `selectStage(idx, true, objectId, hitPoint)`，再执行 `stage.levelHook(idx)` 并调用返回的 hook —— **点设备本体等于“选中该环节 + 直接进关卡”**。

### 3.2 各关进入/退出对照

| 关卡 | 进入 API | 进入后关键动作 | 退出 API | 退出后遗留 |
|---|---|---|---|---|
| L1 地下开采 | `__l1.enter()`（经 `__lvlEntry(0, …)`） | 加载 `assets/underground/underground.obj`，给网格打 `reservoir/wellbore/wellhead` 的 `userData.objectId`；`stage.use` | `__l1.exit()` | 模型组隐藏；`setNodeDone(0,true)` 由关卡内部完成 |
| L2 地面处理 | `__l2.enter()` | 加载 `assets/separator/separator.obj?v=08`，打 `three_phase_separator`；`stage.use` | `__l2.exit()` | 隐藏；`setNodeDone(1,true)` |
| L3 储运 | `__l3.enter()` | **不加载任何 OBJ**；固定顶罐/浮顶罐/泵全部程序化几何；泵网格 `userData.objectId='transfer_pump'` | `__l3.exit()` | 隐藏；**不调用 `setNodeDone`** |
| L4 炼化 | `__l4.enter()` | 加载 `assets/tower/tower.obj?v=08`；拆分 `detailGroups` 绑定 `deviceState`；`isolateWorld()` 隐藏总览；`stage.use` | `__l4.exit()` | 恢复总览；`setNodeDone` **不由 L4 调用** |
| L5 产品去向 | `__l5.enter()` | 程序化 10 件物品；隐藏 `'industry-sandbox'`；`stage.use` | `__l5.exit()` | 恢复总览；加 `.done-level`；隐藏物品组；`setNodeDone(4,true)` 仅在 `complete()` 时 |

### 3.3 退出入口

关卡的 `exit()` 会被以下路径调用：

1. 关卡自己的返回按钮（如 `#l5-back`、`#l4-back`）。
2. 顶栏切换环节：`immersion.js` 的 `goStage(index, focus)`（284-302 行）读取 `window.__sceneContext.levelId`，匹配 `/^l(\d)$/`，取 `window['__l'+n]` 并调用其 `exit()`；19 秒等待后再切环节。
3. Mission：`mission.js` 的 `leaveLevel()`（276-284 行）用同样方式取 `exit()`，等待 2000ms，若仍在关卡则 `__stage.back()`。
4. Journey：`journey.js` 的 `leaveLevel()`（32-39 行）同上。

### 3.4 复用与残留（关键）

- 关卡 `build()` 基本只在首次进入时执行（`if (!G) build()`），退出不销毁、不重置。
- L5 的 `picked`、`completed`、`checkBtn.disabled` 退出后**全部保留**；再次进入只 `add('on')`，不重置 UI。
- L5 的 `exit()` 依赖 1500ms 的相机动画回调才执行 `stage.back()`；若在回调前再次进入，`enter()` 的 `if (stage.isLevel()) return` 会直接返回，表现为“点了没反应”（待运行验证）。
- L4 的 `isolateWorld()` 用 `hiddenWorld` 记忆被隐藏的总览子对象；重复进入前若 `hiddenWorld` 未清空会直接 `return`（`l4.js:62-73`），但 `restoreWorld()` 会在退出回调中清空，正常路径可用。

---

## 4. `window.__stage` 的真实公开 API

定义位置：`immersion.js:2032-2192`；`window.__stage.selectStage = selectStage` 在 2200 行单独赋值。

| 成员 | 类型 | 真实行为 |
|---|---|---|
| `THREE` | 值 | 初始 `null`，实际从未赋值（模块内用的是闭包 `THREE`） |
| `renderer` | getter | 返回 WebGLRenderer |
| `viewport` | getter | 返回 `#viewport` |
| `size` | getter | `{w: viewport.clientWidth, h: viewport.clientHeight}` |
| `use(scene, camera)` | 方法 | `activeScene/activeCamera` 赋值；设 `camera.aspect` 并 `updateProjectionMatrix`；`viewport.classList.add('in-level')`；派发 `stage-level` |
| `back()` | 方法 | 清 `activeScene/activeCamera`；移除 `in-level`；`SceneContext.exitLevel()`；派发 `stage-level` |
| `isLevel()` | 方法 | `!!activeScene` |
| `setInteraction(action, value, unit, result)` | 方法 | 转调模块内 `setInteraction`；有 `SceneContext` 时走 `recordInteraction` |
| `setContextObject(objectId, zoneId)` | 方法 | `registry.getDevice`；`PETRO_DEVICE_STATE.select`；`syncSceneContext(currentStage, objectId, null, zoneId || device.zoneId)` |
| `showDevice(objectId)` | 方法 | `DEVICE_INFO[objectId]` 存在则 `selectStage(info.stage, true, objectId)`；不退出当前关卡 |
| `getRoute(pathId)` | 方法 | 从 `pipes` 找到 `{pathId, start, end, curve}`；找不到返回 `null` |
| `scene` | getter | `activeScene || scene` |
| `baseScene` | getter | 总览 `scene` |
| `nodes` | getter | `modelGroups.map(g => g.position.clone())`，即 5 个环节锚点位置 |
| `setOverviewVisible(v)` | 方法 | `modelGroups`、`pipes[].object`、`particles`、`overviewWellbore` 全设 `visible=v`；再遍历 scene 把 `/^separator__/` 网格设 `v` |
| `setNodeDone(i, v)` | 方法 | 改 `doneSet` → `saveDone()` → 徽标/`#stages`/进度/任务面板/全部完成检查 |
| `resetProgress()` | 方法 | 清空完成集合与视觉标记，隐藏 `#all-done` |
| `isNodeDone(i)` | 方法 | 布尔 |
| `levelHook(i)` | 方法 | 取 `__levelHooks[i]`；有则先 `markLevel(i)`（写 `SceneContext` 的 `levelId`）再返回 |
| `setMode(next)` | 方法 | 自由/tour/task 模式切换 |
| `getMode()` | 方法 | 当前模式 |
| `refreshTaskPanel()` | 方法 | `syncTaskPanel()` |
| `camera` | getter | `activeCamera || camera` |
| `setCut(on)` | 方法 | `applyUnitCut(on)` |
| `pump` | getter | `pumpAnim` |
| `towerGroups` | getter | `[atmTowerGroup, vacTowerGroup]` |
| `setAutoOrbit(on)` | 方法 | 开关总览自动环绕 |
| `sceneId` | getter | `SCENE_ID` |
| `registry` | getter | `PETRO_REGISTRY` |
| `zones` / `devices` | getter | 注册表数据 |
| `deviceState` | getter | `PETRO_DEVICE_STATE` |
| `baseRoot` | getter | `worldRoot`（`'industry-sandbox'`） |
| `layers` | getter | `worldRoot.userData.layerCounts` |
| `frame` | getter | `{delta, elapsed, playing, hidden}` |
| `focusZone(zoneId)` | 方法 | `selectStage(zone.stageIndex, false, null, null, zone.zoneId)`；按 `registry.cameras[zone.camera]` 反算 orbit；`deviceState.setCameraMode('focus')` |
| `setCamera(values)` | 方法 | `moveCamera(values)` |
| `enterDetail(objectId)` | 方法 | 仅遍历 `worldRoot` 查找 `userData.objectId`；找到才保存上下文、聚焦、写 `SceneContext`；否则 `false` |
| `exitDetail()` | 方法 | 恢复 `detailSavedContext` |
| `detailObjectId` | getter | 当前详情对象 |
| `focusOverview()` | 方法 | 回到总览机位 |
| `stats()` | 方法 | 渲染统计 |
| `onResize(fn)` | 方法 | 注册 resize 回调 |
| `selectStage(index, focus, objectId, anchor, zoneId)` | 方法 | 见 5.1 |

---

## 5. `window.__l4` 与 `window.__l5` 当前全部接口

### 5.1 `selectStage` 的真实语义（不是“进入关卡”）

`immersion.js:267-279`：

```js
function selectStage(index, focus, objectId, anchor, zoneId) {
  currentStage = index;
  updateTask();
  syncChapterLink(index);
  syncSceneContext(index, objectId || null, null, zoneId || null);
  PETRO_DEVICE_STATE.select(objectId || null);
  if (objectId) showDeviceCard(objectId, index, anchor); else hideDeviceCard();
  if (focus && modelGroups[index]) { /* moveCamera(CAM_PRESETS[index]) */ }
}
```

- 只切“环节语义 + 相机 + 设备卡 + `SceneContext`”，**不建关卡、不调 hook、不 `stage.use`**。
- 在关卡中直接调用会覆盖 `currentStage` 与 `SceneContext`，但不会退出当前关卡；因此 Mission/Journey 都先 `leaveLevel()` 再 `selectStage()`。
- 深链 `#stage=N` 与 `?view=...` 也只调用 `selectStage`，不会自动进入关卡。

### 5.2 `window.__l4`

`l4.js:701-730`：

```js
window.__l4 = {
  enter, exit, setLevel,
  get level(), get loaded(), get flowOn(), get flowPaused(),
  get selectedFraction(), get groups(),            // {full,half,trays,hotspots}
  selectHotspot, selectFraction, startFlow,
  hotspotPoint,
  get detailBindings(), get detailGroups(),        // {atmospheric_tower,vacuum_tower,heater}
  fractionTarget(key), fractionInfo(key),
  get residueTarget(), get isolated()
};
```

| 成员 | 语义 | 是否会产生交互事件 |
|---|---|---|
| `enter()` | 进入 L4（`stage.isLevel()` 时直接 return） | 写入 `SceneContext` 的 level/object |
| `exit()` | 退出并恢复总览 | 清空 object |
| `setLevel(n, record)` | 0 外观 / 1 半剖 / 2 全剖 | `inspect_tower_structure` |
| `selectFraction(key)` | 高亮 `topgas/naphtha/kerosene/diesel/residue`，定位 `atmospheric_tower` 或 `vacuum_tower` | `select_fraction` + `setContextObject` |
| `selectHotspot(id)` | `atm/vacuum/heater/feed` | `select_refining_hotspot` + `setContextObject` + `deviceState.select` |
| `hotspotPoint(id)` | 3D→屏幕坐标 | 无 |
| `fractionTarget(key)` | `residue → vacuum_tower`，其余 `atmospheric_tower` | 无 |
| `fractionInfo(key)` | `{key,name,target,y,kind}` | 无 |
| `get selectedFraction()` | 当前馏分 key | 无 |

### 5.3 `window.__l5`

`l5.js:294-306`：

```js
window.__l5 = {
  enter, exit, toggle,
  select(i) { if (!picked.has(i)) toggle(i); },
  get picked() { return Array.from(picked); },
  screenPoint(i) { /* 世界坐标投影到视口坐标 */ }
};
```

| 成员 | 语义 | 调用方 |
|---|---|---|
| `enter()` | 进 L5；`stage.isLevel()` 直接 return；首次 build；隐藏总览；`stage.use`；`__l5active=true` | `__lvlEntry(4, …)` 包装后的 hook（右栏按钮、总览点设备、Mission、Journey 都经 hook 间接调用） |
| `exit()` | 退 L5；恢复总览；1500ms 后 `stage.back()`；加 `.done-level` | `#l5-back`、`goStage`、Mission `leaveLevel`、Journey `leaveLevel` |
| `toggle(i)` | 选中/取消切换；改材质；刷新计数；发 `select_product` | DOM chip、3D 拾取、`select()` |
| `select(i)` | 仅“若未选则选中”，不能取消 | `ai-actions.js:107`、`journey.js:226` |
| `picked` | 当前选中索引数组（副本） | `mission.js:307/383` |
| `screenPoint(i)` | `{x,y,visible}`，视口坐标 | **未发现仓库内调用方** |

---

## 6. `PETRO_REGISTRY` 的真实结构

`scienceagent/web/world/registry.js`（189 行）导出：

```js
window.PETRO_REGISTRY = {
  version: '1.0.0', sceneId: 'petro-chain-v3',
  zones, cameras, devices, routes, endpoints,
  getDevice(objectId), getZone(zoneId), devicesOfStage(stageIndex)
};
```

### 6.1 Zones（6）

`subsurface`、`oilfield`、`gathering`、`storage`、`refining`、`city`。字段：

```js
{ zoneId, name, stageId, stageIndex, center:[x,y,z], size:[w,h], elevation:[y0,y1],
  entryAnchor:[x,y,z], exitAnchor:[x,y,z], camera:'cam_xxx', path:'path_xxx' }
```

### 6.2 Cameras（7）

`cam_vista`（总览）、`cam_subsurface`、`cam_wellhead`、`cam_separator`、`cam_tank`、`cam_tower`、`cam_city`；字段 `{ position, lookAt, zoneId }`。`cam_tower` = `position [28,15,8]`，`lookAt [24,5.5,-11]`。

### 6.3 Devices（17）

字段：

```js
{ objectId, displayName, zoneId, stageId, stageIndex, knowledgeIds, chapterId, levelIndex,
  modelPath, modelNode, overviewRepresentation, detailRepresentation, anchor,
  capabilities, assetStatus, interaction }
```

| objectId | modelPath | modelNode | assetStatus | 备注 |
|---|---|---|---|---|
| `pumpjack` | `assets/hero/pumpjack/pumpjack.obj` | `pumpjack_static/…/pumpjack_crank` | reuse | 总览有模型 |
| `wellhead` | `assets/hero/wellhead/wellhead.obj` | `wellhead` | reuse | 总览有模型 |
| `underground_geology` | `assets/underground/underground.obj` | `geo_*` | new | L1 有模型 |
| `reservoir` | `assets/underground/underground.obj` | `reservoir_lens/…` | new | L1 有模型（同一 OBJ 分网格） |
| `wellbore` | `assets/underground/underground.obj` | `well_casing/…` | new | 同上 |
| `three_phase_separator` | `assets/hero/separator/separator.obj` | `separator` | refine | L2 + 总览有模型 |
| `transfer_pump` | **null** | `transfer_pump` | reuse | L3 程序化几何 |
| `fixed_roof_tank` | `assets/hero/floating_roof_tank/floating_roof_tank.obj` | `tank_shell` | refine | 总览加载；L3 程序化 |
| `floating_roof_tank` | 同上 | `tank_shell` | reuse | 同上 |
| `atmospheric_tower` | `assets/tower/tower.obj` | `Tower_Atmospheric_Shell` | hero | 真实模型 |
| `vacuum_tower` | `assets/tower/tower.obj` | `Tower_Vacuum_Shell` | hero | 真实模型 |
| `heater` | `assets/tower/tower.obj` | `Heater` | hero | 真实模型 |
| `fuel_dispenser` | **null** | `fuel_dispenser` | reuse | 无模型 |
| `plastic_bottle` | **null** | 同名 | placeholder | 无模型 |
| `fiber_spool` | **null** | 同名 | placeholder | 无模型 |
| `lubricant_can` | **null** | 同名 | placeholder | 无模型 |
| `asphalt_slab` | **null** | 同名 | placeholder | 无模型 |

> 重要：`modelPath/modelNode/overviewRepresentation/detailRepresentation/assetStatus` **仅出现在 `registry.js` 自身**（全仓 grep 无其他消费点）。它们不是“已加载/可定位”的证据；真实加载以 `ObjLite.load(...)` 调用和 `userData.objectId` 为准（见第 10、11 节与 03 文档）。

### 6.4 Routes（5）

| pathId | from → to | mode | 备注 |
|---|---|---|---|
| `path_sub_oil` | subsurface → oilfield | wellbore | 井筒教学追踪 |
| `path_oil_gather` | oilfield → gathering | pipe | |
| `path_gather_store` | gathering → storage | pipe | |
| `path_store_refine` | storage → refining | pipe | |
| `path_refine_city` | refining → city | product | “产品 → 应用” |

`stage.getRoute(pathId)` 返回的曲线来自总览 `pipes`，**关卡内不可用**。

### 6.5 Endpoints（3）

`gas_recovery_header`、`flare_stack`、`produced_water_treatment`，均 `interactive:false`。

---

## 7. `SceneContext` 的初始化、更新、持久化、handoff 与恢复

`scienceagent/web/scene-context.js`。

### 7.1 常量与状态

- `HANDOFF_KEY = 'kepu.scene.handoff.v1'`
- `MAX_HISTORY = 12`，`MAX_LEDGER = 60`
- `HANDOFF_TTL = 10 * 60 * 1000`
- `SCENE_ID = 'oil_industry_journey'`
- `LEVEL_DEVICE = { l1:'underground_geology', l2:'three_phase_separator', l3:'floating_roof_tank', l4:'atmospheric_tower', l5:'fuel_dispenser' }`

`blank()`（106-129 行）字段：
`version, sceneId, registrySceneId, sessionId, createdAt, updatedAt, revision, stageId:'overview', stageIndex:null, levelId:null, zoneId:null, selectedObjectId:null, object:null, deviceName:null, knowledgeIds:[], experienceMode:'free', interaction:null, history:[], ledger:[], source:'init'`。

### 7.2 更新与事件

- `update(patch, source)`（172-177 行）：`Object.assign(state, patch, {source})` → `sanitize()` → `emit()`。
- `emit()`（160-165 行）：写 `window.__sceneContext`；`document.dispatchEvent(new CustomEvent('scene-context', { detail: clone(state) }))`；通知订阅者。
- `sanitize()`（134-157 行）：`Object.assign(blank(), state, next)`，**未知字段会被保留**；`revision` 自增；history/ledger 截断；`selectedObjectId` 归一；`interaction` 规范化为 `{action, actionId, value, unit, result, at}`。
- `init()`（385 行）在脚本加载时执行，先 `sanitize()` 再 `emit()`。

### 7.3 关卡相关方法

| 方法 | 行为 | 返回 |
|---|---|---|
| `setStage(stageId, opts)` | 切环节，保留/重置设备 | `{ok, context}` |
| `setLevel(levelId, opts)` | 校验 level；默认选 `LEVEL_DEVICE[levelId]`；设备 `stageId` 不匹配则置 `null`；写 `stageId/stageIndex/levelId/zoneId/selectedObjectId/deviceName/knowledgeIds(['kb_'+stageId])` | `{ok:true, context}` 或 `{ok:false, reason:'LEVEL_NOT_FOUND'|'SCENE_NOT_READY'}` |
| `selectDevice(objectId)` | 由设备反推 stage；跨级时清 `levelId` | `{ok, context, device, level}` |
| `clearSelection()` | 清设备 | — |
| `setMode(mode)` | 写 `experienceMode` | — |
| `enterChapter(chapterId, knowledgeIds)` | 写章节与知识 | — |
| `recordInteraction(action, value, unit, result)` | 写 `interaction` + `history` + `ledger`，再 `update` | — |
| `exitLevel()` | 清 `levelId/selectedObjectId/object/deviceName/interaction`，`knowledgeIds` 回 `['kb_'+stageId]`；保留 `stageId/stageIndex/zoneId` | — |

### 7.4 handoff / 恢复

- `handoff()`（306-312 行）：`buildForWriting()` + `createdAt` + `sessionId` 写入 `sessionStorage[HANDOFF_KEY]`。
- `buildForWriting()`（361-383 行）返回**固定字段**：`version/sceneId/sessionId/stageId/levelId/zoneId/objectId/objectName/knowledgeIds/experienceMode/interaction/facts/contextLines/topic/createdAt`。
  - **不含 `history/ledger`，也不含任何产品/路线字段**；新增状态不会被自动带入写作页。
- `readHandoff({consume})`：校验 TTL 与 `sceneId`，`consume` 时删除。
- 消费方：`scienceagent/web/write.html:772`（`readHandoff({consume:true})`）。
- 刷新恢复：`SceneContext` 本身**不写 localStorage**，仅内存 + `sessionStorage` handoff；页面重载后从 `blank()` 开始。

### 7.5 与 `world/state.js` 的关系

- `PETRO_DEVICE_STATE` 是设备级 UI 状态（`selection/structure/animation/level/visible/representations`），与 `SceneContext` 是两套存储：
  - 关卡/设备卡显式调用 `deviceState.select(...)`、`deviceState.bind(...)`。
  - `SceneContext` 由 `syncSceneContext()`、`markLevel()`、`setInteraction()`、`back()` 写。
  - 二者**没有自动同步**；`registry.js` 也不写任何状态。

---

## 8. Mission 如何进入 L5、读取产品选择、判断 M5

`scienceagent/web/mission.js`（553 行），状态机 id `M-YJ-001`，localStorage key `kepu.mission.v1`。

### 8.1 M5 定义

```js
{ id: 'M5', stage: 4, level: 'l5',
  title: '选择一个终端去向',
  goal: '在 05 产品去向里至少选择一个石油路线产品',
  knowledge: 'kb_use' }
```

### 8.2 进入链路

```
__mission.start()
  → makeUi() / load()
  → status==='idle' 且无 startedAt → 显示 #mission-brief
  → 点击 #mission-begin → status='active'; save(); enterStep()

enterStep() (296-319)
  → 若 step.id==='M5' 且 window.__l5 存在:
      state.flags.pickedCount = (__l5.picked || []).length       // 基线，mission.js:307
  → busy = true; st.visited = true; save()
  → await enterStage(4)

enterStage(4) (286-294)
  → 若 __stage.isLevel() → await leaveLevel()                    // 先退当前关卡
  → __stage.selectStage(4, true)                                 // 只切总览环节
  → await 500ms
  → hook = __stage.levelHook(4)                                  // 内部 markLevel(4)
  → hook()                                                       // → __l5.enter()
  → await 1400ms
```

时序要点：

- `markLevel(4)` 在 `hook()` 之前执行，所以 `SceneContext.setLevel('l5')` 先于 `__l5.enter()`；`selectedObjectId` 被设为 `LEVEL_DEVICE.l5 = 'fuel_dispenser'`。
- `enterStep()` 先把 `busy=true`，`render()` 禁用按钮，避免重复点击。
- Mission 进入前不会重置 L5 的 `picked`；若上次已选 6 件，基线就是 6，M5 需要第 7 次“新增”才可能满足（但最多只有 10 件，且新增非石油项会同时触发 L5 的“选错”状态）。

### 8.3 M5 判定

```js
// mission.js:382-395
if (action === 'select_product') {
  var picked = (global.__l5 && global.__l5.picked) || [];
  var before = Number(state.flags.pickedCount) || 0;
  state.flags.pickedCount = picked.length;
  if (picked.length > before) {
    state.flags.product = value;
    state.flags.products = picked.length;
    completeStep();
  } else {
    state.lastHint = 'M5 需要新增一个产品选择；取消选中不算完成任务。';
    save();
  }
}
```

触发方式：`mission.observe(event)` 监听 `document` 的 `scene-context` 事件，取 `event.detail.interaction`，调 `checkStep(actionId || action, value, result)`（511-520 行）。另有 250ms `storageWatch` 仅针对 M3 液位。

`completeStep()`（330-354 行）：置 `steps[i].done`、`addKnowledge(step.knowledge)`、`JourneyStore.recordMission`；非最后一步则 `step += 1`，否则 `status='complete'`、`finishedAt`、`showDone()`、`save()`。

### 8.4 结论（兼容性关键）

M5 **只依赖**：

1. 收到 action 为 `select_product` 的交互；
2. `__l5.picked.length` 相对 `flags.pickedCount` 增加。

它**不依赖**：

- L5 是否处于“挑战模式”；
- L5 的 `complete()` 是否达成“6 件石油产品全选”；
- 选择来自用户点击、AI 动作还是 Journey 自动播放；
- 产品是否是石油路线产品（选“玻璃”也会增加数量）。

---

## 9. L4 如何选择馏分、选中设备热点、控制相机、展示设备详情

### 9.1 数据与模型

- 5 个馏分（`l4.js`）：`topgas`(y 12.4→`atmospheric_tower`)、`naphtha`(9.66)、`kerosene`(8.46)、`diesel`(7.27)、`residue`(3.2→`vacuum_tower`)。
- 4 个热点：`atm (0,8.4,0)→atmospheric_tower`、`vacuum (3.5,6.2,0)→vacuum_tower`、`heater (-3.3,4.2,0)→heater`、`feed (-2,5.8,0)→atmospheric_tower`。
- 模型：`ObjLite.load('assets/tower/tower.obj?v=08', 'assets/tower/tower.mtl?v=08')`，`scale 0.46`；按 mesh 名分到 `full / half / tray / insulation / pipe` 五组，`Pipe_` 按馏分上色。
- `splitAndBindDetails()` 把 mesh 归入 `detailGroups.atmospheric_tower / vacuum_tower / heater`，再 `stage.deviceState.bind(id, 'detail', group)`。

### 9.2 交互

| 动作 | 实现 | 事件 | SceneContext 影响 |
|---|---|---|---|
| 切剖视 | `setLevel(0/1/2)` | `inspect_tower_structure` | 无 selectedObject 变化 |
| 选馏分 | `selectFraction(key)` | `select_fraction` | `setContextObject(target, 'refining')` |
| 点热点 | `onHotspotClick` → `selectHotspot(id)` | `select_refining_hotspot` | `setContextObject(device, 'refining')` + `deviceState.select` |
| 进料位置 | UI 切换 | `choose_feed_position` | 无 |
| 汽液相 | 按钮 | `start_vapor_liquid` / pause / resume | 无 |
| 塔盘 | 按钮 | `inspect_tower_trays` | 无 |
| 回放/恢复 | 按钮 | `replay_refining_flow` / `restore_refining_view` | 无 |

`selectHotspot(id)` 的核心：

```js
stage.setContextObject(d.objectId, 'refining');
stage.deviceState.select(d.objectId);
stage.setInteraction('select_refining_hotspot', id, '示意');
```

### 9.3 相机

- 进入：独立 `PerspectiveCamera(42,1,0.1,400)`，从当前总览机位起飞，`lookAt(anchor.x, 4.0, anchor.z)`；相机由关卡自己的 `loop` 控制（需求中“控制相机”指此）。
- 热点/馏分**不移动相机**，只高亮与写上下文。
- 退出：`fly` 1500ms 后恢复总览、`stage.back()`。
- 总览侧：`focusZone('refining')` 会用 `cam_tower` 反算 orbit；`stage.enterDetail('atmospheric_tower')` 只对 `worldRoot` 中的总览模型生效。

### 9.4 设备详情

- L4 内设备信息通过右栏/`#device-card`？——L4 **不调用** `showDeviceCard`，也不调用 `stage.showDevice`。
- `stage.enterDetail(objectId)` 是总览的“聚焦详情”，只查 `worldRoot`；L4 的 `detailGroups` 挂在关卡 `G` 上且无 `userData.objectId`，静态推断返回 `false`（待运行验证）。
- 结论：**L4 的“设备详情”目前 = 热点高亮 + 馏分文字 + SceneContext 记录，没有真正的设备详情面板/三维定位 API。**

---

## 10. L5 如何构建产品物品、接收拾取、管理选择、完成挑战

### 10.1 物品与几何

`l5.js` 的 `ITEMS`（10 件，索引即 `data-item`）：

| i | name | oil | 用途 |
|---|---|---|---|
| 0 | 汽油 | true | 石油路线 |
| 1 | 柴油 | true | 石油路线 |
| 2 | 航空煤油 | true | 石油路线 |
| 3 | 沥青 | true | 石油路线 |
| 4 | 塑料制品 | true | 石油路线 |
| 5 | 石蜡 | true | 石油路线 |
| 6 | 玻璃 | false | 干扰项 |
| 7 | 棉花 | false | 干扰项 |
| 8 | 水泥 | false | 干扰项 |
| 9 | 食盐 | false | 干扰项 |

`build()`：

- 锚点 `anchor = stage.nodes[4]`（缺省 `Vector3(-5,0,5)`）。
- `G = new THREE.Group()`，`stage.baseScene.add(G)`，`window.__lvlGroup(4, G)`（先隐藏）。
- 每件物品：`Box/Cylinder/Cone/Sphere` 组合 + `Torus` 选中环 + `window.__lvlLabel(...)`。
- 不可见 `Sphere` 作为拾取代理，`userData.item = i`，加入 `pickables`。
- UI：`ui.innerHTML` 拼接 `.lvl` + `#l5-chips`（10 个 `button.lvl__chip[data-item]`）+ `#l5-check` + `#l5-back` + `#l5-count` + `#l5-note` + `#l5-hint` + `#l5-act`，`stage.viewport.appendChild(ui)`。

### 10.2 拾取

DOM：每个 chip 的 `click` → `toggle(i)`。

3D：`viewport` 的 `pointerup`（224-234 行）：

```js
if (!stage.isLevel() || window.__l5active !== true) return;
if (performance.now() - (window.__stageDragAt || 0) < 300) return;
if (e.target.closest('.lvl')) return;
raycaster.setFromCamera(pointer, camera);
var hit = raycaster.intersectObjects(pickables, false)[0];
if (hit) toggle(hit.object.userData.item);
```

### 10.3 选择

`toggle(i)`（约 160-178 行）：

```js
var it = ITEMS[i];
var on = picked.has(i);
if (on) picked.delete(i); else picked.add(i);
// 改 ring 自发光、材质颜色、缩放
refreshCount();
if (stage.setInteraction) stage.setInteraction('select_product', it.name, picked.size + ' 件');
```

- 选中/取消共用一条事件；`value` 是物品名，`unit` 是“当前已选数量 件”，`result` 未传。
- DOM 与 3D 共用同一 `picked` 和同一 `toggle`，没有第二套状态。

### 10.4 挑战完成

`complete()`（200-218 行）由 `#l5-check` 触发，条件是：

- 6 件 `oil:true` 全选；
- 无 `oil:false` 的多选项。

满足后：

- `completed = true`；
- `ui.classList.add('done')`；
- 提示“已完成 · 石油不只是燃料”；
- 重置 6 件选中环/颜色；
- 写 `__leadai.ledger`（`{k:'看'}` + `{k:'动手'}`）；
- `stage.setNodeDone(4, true)`；
- `#l5-back` 文案“完成，返回总览 →”并 `pulse`；
- `checkBtn.disabled = true`。

### 10.5 进入/退出

进入 `enter()`（243-272 行）：

1. `if (stage.isLevel()) return;`
2. 首次 `build()`；
3. `ensureCamera()`：独立 `PerspectiveCamera(42,1,0.1,400)`；
4. `factoryGroup = stage.scene.getObjectByName('industry-sandbox')`，保存 `factoryVisible` 后隐藏；
5. `camera.position.copy(stage.camera.position)`（进入前 `stage.camera` 是总览相机）；
6. `stage.use(baseScene, camera)`；
7. `stage.setOverviewVisible(false)`；
8. `window.__l5active = true`；`ui.classList.add('on')`；`body.classList.add('in-level')`；
9. `fly` 1800ms 到 `(anchor.x, 11.5, anchor.z + 10.5)`，看 `(anchor.x, 1.2, anchor.z)`；
10. 完成后 `#l5-act` 显示。

退出 `exit()`（274-290 行）：

1. 恢复 `factoryGroup.visible`；
2. `#l5-act hidden`；`ui.classList.remove('on','done')`；`body.classList.remove('in-level')`；`window.__l5active = false`；
3. `fly` 1500ms；
4. 回调：`stage.setOverviewVisible(true)` → `stage.back()` → `#stages [data-stage="4"]` 加 `.done-level`。

---

## 11. 必须还原的真实调用链

### 11.1 普通导航进入 L5

**入口 A：顶栏环节 + 总览点设备（最常见）**

```
用户点击 #stages button[data-stage="4"]
  → immersion.js stageButtons click 监听 → goStage(4, true)
      goStage(index=4, focus=true):
        run = () => selectStage(4, true)
        if (!activeScene) run()                          // 当前不在任何关卡
        else 先取 __sceneContext.levelId → __l?.exit() → 1900ms → run()
  → selectStage(4, true):
        currentStage = 4
        updateTask()
        syncChapterLink(4)                               // #chapter-link → chapter.html?id=use
        syncSceneContext(4, null, null, null)
            → SceneContext.update({stageId:'use', stageIndex:4, levelId:<保留>, ...}, 'immersion')
            → window.__sceneContext = ctx; dispatch 'scene-context'
        PETRO_DEVICE_STATE.select(null)
        hideDeviceCard()
        moveCamera(CAM_PRESETS[4])                       // targetY 2.0, radius 14, elevation .26, azimuth .30
  → 用户点击总览中的 L5 设备/区域
  → viewport pointerup（activeScene 为 null）
        ray → modelGroups → 找 userData.objectId / userData.stage === 4
        selectStage(4, true, objectId, hitPoint)         // 第二参 focus=true
        window.__stageDragAt = now
        hook = __stage.levelHook(4)
            → markLevel(4)                               // SceneContext.setLevel('l5')
                → LEVEL_DEVICE.l5 = 'fuel_dispenser'
                → update({levelId:'l5', stageId:'use', selectedObjectId:'fuel_dispenser', ...})
                → dispatch 'scene-context'
            → return window.__levelHooks[4]
        markLevel(4)（再次）; hook()                      // = __lvlEntry 包装后的回调
  → __lvlEntry 包装：
        __onlyLevelGroup(4)                              // 只显示 L5 组
        enter()                                          // __l5.enter()
        (结束后把第 4 组 visible=true)
  → __l5.enter():
        stage.isLevel()? 否
        build()（首次）
        ensureCamera(); 隐藏 'industry-sandbox'
        stage.use(baseScene, camera)                     // activeScene/activeCamera 切换
        stage.setOverviewVisible(false)
        __l5active = true; ui.on; body.in-level
        fly 1800ms → #l5-act 显示
```

**入口 B：右栏“进入本环节”**

```
syncTaskPanel() 在 __levelHooks[4] 存在时创建 #enter-level
  → 点击 → markLevel(4); __levelHooks[4]()
  → 同上（__onlyLevelGroup → __l5.enter）
```

**入口 C：设备清单**

```
#device-list .device-item click → selectStage(info.stage, true, id)
  → 只显示设备卡 + 切环节相机，不调用 levelHook → 不进入 L5
```

**入口 D：URL 深链**

```
#stage=5 / hashchange → selectStage(4, true)
  → 只切环节与相机，不进入 L5
```

**入口 E：Mission / Journey**：见 11.2 / 11.6。

**状态变化汇总**：`currentStage=4`；`SceneContext.stageId='use'`、`stageIndex=4`、`levelId='l5'`、`zoneId='city'`、`selectedObjectId='fuel_dispenser'`；`PETRO_DEVICE_STATE.selectedObjectId` 被 `setContextObject`/`select` 影响（进入 L5 未显式 select）；`activeScene=baseScene`、`activeCamera=__l5.camera`。

### 11.2 Mission 进入 M5

```
__mission.start()
  → makeUi(); load()
  → status==='idle' && !startedAt → 显示 #mission-brief
用户点击 #mission-begin
  → startedAt=now(); status='active'; save(); enterStep()
enterStep():
  → step = M5
  → state.flags.pickedCount = __l5.picked.length        // 基线（mission.js:307）
  → busy=true; st.visited=true; save(); render()
  → enterStage(4)
       → 若 __stage.isLevel() → leaveLevel():
             ctx = __sceneContext; m=/^l(\d)$/.exec(ctx.levelId)
             api = window['__l'+m[1]]
             api.exit(); await 2000ms
             if (__stage.isLevel()) __stage.back()
       → __stage.selectStage(4, true)
       → await 500ms
       → hook = __stage.levelHook(4)   // markLevel(4) → SceneContext l5
       → hook()                        // __l5.enter()
       → await 1400ms
  → busy=false; save(); armAutoHint()
用户点击任意产品（chip 或 3D）
  → toggle → stage.setInteraction('select_product', name, 'N 件')
  → SceneContext.recordInteraction
      record = {action:'select_product', actionId:'select_product', value:name, unit:'N 件', result:undefined, at}
      history.push(...); ledger.push({type:'操作', ...})
      update({interaction, history, ledger}, 'interaction')
  → sanitize: revision+1
  → emit: window.__sceneContext=ctx; dispatch CustomEvent('scene-context', {detail: clone(state)})
  → mission.observe(event):
      ctx=event.detail; require ctx.interaction
      syncStorageState()
      checkStep('select_product', name, undefined)
  → checkStep M5:
      picked = __l5.picked
      before = flags.pickedCount
      flags.pickedCount = picked.length
      if (picked.length > before):
          flags.product=name; flags.products=picked.length
          completeStep()
              → steps[4].done=true; addKnowledge('kb_use'); JourneyStore.recordMission
              → state.step=4 是最后一步 → status='complete'; finishedAt; showDone(); save()
      else:
          lastHint='M5 需要新增一个产品选择；取消选中不算完成任务。'; save()
```

**注意**：`complete()`（L5 的 6 件全选）与 M5 完成**无依赖关系**；M5 在第一次新增选择时即完成。

### 11.3 L5 产品点击

**DOM chip**

```
button.lvl__chip[data-item=i] click
  → toggle(i)（l5.js；DOM 与 3D 共用）
```

**3D 拾取**

```
viewport pointerup
  → 守卫：stage.isLevel() && __l5active
  → 守卫：距 __stageDragAt < 300ms 视为拖拽，忽略
  → 守卫：e.target.closest('.lvl')（点在面板上）忽略
  → raycaster.setFromCamera(pointer, camera)
  → intersectObjects(pickables, false)[0]
  → toggle(hit.object.userData.item)
```

**toggle 内部**

```
toggle(i):
  it = ITEMS[i]; on = picked.has(i)
  on ? picked.delete(i) : picked.add(i)
  ringMat.emissiveIntensity = on ? 高 : 低
  mesh.material.color.setHex(...); mesh.scale.setScalar(...)
  refreshCount()                                  // 写 #l5-count
  stage.setInteraction('select_product', it.name, picked.size + ' 件')   // l5.js:175
```

**事件与状态**

- `SceneContext`：只写 `interaction/history/ledger`，**不改 `selectedObjectId`**；`levelId` 仍是 `l5`，`selectedObjectId` 仍是 `fuel_dispenser`。
- `PETRO_DEVICE_STATE`：不写。
- DOM 事件：只有 `scene-context` 一个 CustomEvent；没有产品专用事件。
- 是否产生 `select_product`：**是，选中和取消都产生**。

### 11.4 L5 退出与重入

**退出触发**

1. 点击 `#l5-back` → `exit`（`back.onclick = exit`，l5.js:292）。
2. 顶栏切环节 → `goStage` 读 `__sceneContext.levelId='l5'` → `__l5.exit()`；1900ms 后再 `selectStage`。
3. Mission `leaveLevel()` → `__l5.exit()`；2000ms 后仍未退出则 `__stage.back()`。
4. Journey `leaveLevel()` 同上。

**退出过程**

```
__l5.exit():
  factoryGroup.visible = factoryVisible       // 恢复总览
  #l5-act hidden
  ui.classList.remove('on','done')
  body.classList.remove('in-level')
  __l5active = false
  fly 1500ms
  回调:
    stage.setOverviewVisible(true)            // 恢复总览模型可见
    stage.back()
        activeScene=null; activeCamera=null
        viewport 移除 in-level
        SceneContext.exitLevel()
            levelId=null; selectedObjectId=null; object=null; deviceName=null; interaction=null
            knowledgeIds=['kb_use']（stageId/zoneId 保留）
        dispatch 'stage-level'
    #stages [data-stage="4"].classList.add('done-level')
```

**重入**

```
__l5.enter():
  if (stage.isLevel()) return;               // 若 exit 回调未完成，仍 isLevel → 直接返回
  build 不会重复（G 已存在）
  ui.classList.add('on')
  __l5active=true
  // picked、completed、checkBtn.disabled 全部保留
  // 不会重新 refreshCount/重置 chips
```

**风险**

- 退出后 `picked` 仍在：再次进入看到旧选择；Mission M5 的基线也会是旧数量。
- `completed=true` 后 `checkBtn.disabled=true`，退出再进入仍禁用；但 `ui` 的 `done` 类被移除，视觉上像未完成。
- 1500ms 退出动画期间再次点击进入：`enter()` 被 `stage.isLevel()` 挡住；若 Mission 在 1400ms 后继续，可能看到“已进入”但实际未进入。
- 对象、材质、监听器均不释放；`build()` 只执行一次，因此不存在重复创建（除非将来加“重建”逻辑）。
- 退出无条件加 `.done-level`（视觉“已通关”），与真实挑战完成（`setNodeDone(4,true)`）不一致。

### 11.5 L4 设备定位

```
用户点击 L4 热点
  → viewport click → onHotspotClick
      守卫：!__l4active / !camera / e.target !== stage.renderer.domElement → return
      守卫：距 __stageDragAt < 300ms → return
      ray.intersectObjects(hotspotMeshes)
  → selectHotspot(id):
      d = HOTSPOTS[id]
      stage.setContextObject(d.objectId, 'refining')
          → registry.getDevice(d.objectId)
          → PETRO_DEVICE_STATE.select(d.objectId)
          → syncSceneContext(currentStage=3, d.objectId, null, 'refining')
              → SceneContext.update({stageId:'refine', stageIndex:3, zoneId:'refining',
                                      selectedObjectId:d.objectId, object:d.objectId,
                                      deviceName:..., knowledgeIds:...}, 'immersion')
      stage.deviceState.select(d.objectId)
      stage.setInteraction('select_refining_hotspot', id, '示意')
          → SceneContext.recordInteraction(...)
```

```
用户切换馏分
  → selectFraction(key):
      显示 fractionGroups[key]
      stage.setInteraction('select_fraction', key, '示意')
      stage.setContextObject(fractionTarget(key), 'refining')
      note 写典型路线
```

**定位能力边界**

- 热点本身有世界坐标，`hotspotPoint(id)` 可把 3D 位置投到屏幕（用于 UI 对齐）。
- 真正的“按 objectId 定位任意设备”不存在：`stage.enterDetail` 只查 `worldRoot` 且要求 `userData.objectId`；L4 的 `detailGroups` 挂在 `G`（`baseScene` 直接子级）且没有 `userData.objectId`。
- `stage.showDevice(objectId)` 只做 `selectStage + 设备卡`，不会退出关卡、不会移动关卡相机。
- `registry.anchor` / `tower.meta.json` 的 anchor 字段无渲染/定位消费方（`tower.js` 的 2D fallback 页除外）。
- 结论：**L4 内可定位的只有 4 个热点对应的 3 个设备（其中 feed 复用常压塔）**；`fraction → target` 只是把上下文对象指向常压塔/减压塔，不移动相机。

### 11.6 registry / world/state / scene-context / mission 的实际关系

```
PETRO_REGISTRY (registry.js)
  纯数据：zones/cameras/devices/routes/endpoints + getDevice/getZone/devicesOfStage
  无状态、无事件、无加载
        │
        ├─ immersion.js 读取：DEVICE_INFO 独立硬编码（不是 registry.devices）
        │    selectStage / syncSceneContext / showDeviceCard / focusZone / enterDetail 使用 registry
        │
        ├─ levels/*.js：l4 读 registry? 否（自己的 FRACTIONS/HOTSPOTS）；l5 不读 registry
        │
        └─ scene-context.js：不直接读 registry（LEVEL_DEVICE 是硬编码映射）

PETRO_DEVICE_STATE (world/state.js)
  设备级 UI 状态：selection/structure/animation/level/visible/representations
  bind(id, representation, object3d) 写 object3d.userData.logicalObjectId
  事件：device/selection/camera/overview/reset
        │
        ├─ l4：bind('detail')、select('atmospheric_tower')、set(structure)
        ├─ l1/l2/l3：bind/select
        └─ immersion.js：overviewWellbore bind('overview')、设备卡关闭 select(null)

SceneContext (scene-context.js)
  会话级场景上下文：stage/level/zone/selectedObjectId/knowledge/interaction/history/ledger
  事件：'scene-context' CustomEvent + subscribe
  持久化：仅 sessionStorage handoff（TTL 10min，固定字段）
        │
        ├─ 写入：syncSceneContext（selectStage/setContextObject/设备卡关闭）
        │        markLevel（levelHook）
        │        setInteraction（recordInteraction）
        │        stage.back()（exitLevel）
        ├─ 读取：mission.leaveLevel（levelId）、journey.leaveLevel（levelId）
        │        AI buildForAI、写作页 readHandoff
        └─ 订阅：mission.observe（只关心 interaction.action==='select_product'）

mission.js
  读 __l5.picked（基线/判定）
  读 __sceneContext.levelId（退出当前关卡）
  监听 scene-context（拿 interaction）
  写 localStorage 'kepu.mission.v1'
```

关键结论：

- registry / deviceState / SceneContext / mission 是**四条并行状态线**，没有统一 reducer，也没有自动同步。
- Mission 的 M5 判据横跨“L5 闭包状态（picked）”与“SceneContext 事件”，但不读 registry、不读 deviceState。
- 新增产品谱系若只写 registry 或只写 DOM，不会自动被 Mission/SceneContext 感知；必须显式选择一条事件与状态通道。

### 11.7 Journey 的入口（与 Mission 并列）

`journey.js` 的 `enterStage(index)`（41-53 行）与 Mission 基本同构：先 `leaveLevel()`，再 `selectStage(index, true)`，等 500ms，`levelHook(index)` 后调用 hook，等 1400ms。

导览步骤会直接操作 L4/L5：

- `tour_refining(3)` → `enterStage(3)` → `__l4.setLevel(2,false)` + `__l4.startFlow()`
- `tour_fractions(3)` → `__l4.selectFraction('diesel')`
- `tour_products(4)` → `if (__l5.select) __l5.select(0)`（会产生 `select_product`）
- `tour_summary(5)` → 收尾

因此 **Journey 也会触发 M5 的完成判定**（若 Mission 当时处于 M5）。

---

## 12. L5 兼容性审查

### 12.1 接口定义与全部调用方

| 接口 | 定义 | 调用方 | 兼容要求 |
|---|---|---|---|
| `__l5.enter` | `l5.js:243` | `__lvlEntry(4, …)` 包装后的 hook（右栏、总览点设备、Mission、Journey 间接） | 保持无参可调用；继续支持 `stage.isLevel()` 守卫 |
| `__l5.exit` | `l5.js:274` | `#l5-back`、`goStage`、Mission `leaveLevel`、Journey `leaveLevel` | 保持幂等/无参；不能依赖外部先调 `back()` |
| `__l5.toggle` | `l5.js` 内部 | 仅 `l5.js` 自身（DOM/3D）与 `select()` | 语义不能改（选中/取消切换） |
| `__l5.select` | `l5.js:294` | `ai-actions.js:107`、`journey.js:226` | 保持“只新增、不取消” |
| `__l5.picked` | getter | `mission.js:307/383` | 必须继续返回“当前已选索引数组” |
| `__l5.screenPoint` | `l5.js:294` | 未发现仓库内调用方 | 可扩展，但不要改返回形状 |

### 12.2 `select_product` 的全部触发位置

1. `scienceagent/web/levels/l5.js:175`：`toggle()` 内，选中与取消都发。
2. `scienceagent/web/ai-actions.js`（`select_product` 的 `run`）：`__l5.select(index)` → 若未选则 `toggle` → 发。
3. `scienceagent/web/journey.js:226`：`__l5.select(0)` → 若未选则 `toggle` → 发。

> 任何新增“探索点击”如果复用 `toggle()`，就会成为第 4 个触发点。

### 12.3 选择与取消是否存在两种事件

**不存在。** 只有 `select_product` 一个 action：

- `value`：物品名（如 `汽油`）；
- `unit`：`picked.size + ' 件'`（当前数量，不是本次增量）；
- `result`：未传；
- 选中/取消唯一区别是 `picked.size` 增减。

`mission.js` 只能靠 `picked.length > before` 判断“新增”，取消时 `picked.length` 减少，所以不会误判为完成；但**它无法区分“用户主动选”与“AI/Journey 自动选”**，也无法区分“探索”与“挑战”。

### 12.4 误判风险

| 场景 | 结果 |
|---|---|
| M5 进行中，用户在 L5 随意点一件产品“看看” | 立即完成 M5（不需要点“检查答案”） |
| M5 进行中，AI 建议并执行 `select_product` | 立即完成 M5 |
| M5 进行中，Journey 自动播放到 `tour_products` | 完成 M5 |
| 用户取消选择 | 不完成；`flags.pickedCount` 被更新为更小值，之后需要更多新增才能完成 |
| 用户选“玻璃” | 完成 M5（数量增加），但 L5 挑战判错 |
| 用户重进 L5 后选中旧选择之外的一件 | 完成 M5（相对基线增加） |

### 12.5 产品探索与知识挑战的状态隔离方案（设计结论）

**不能只写“保留旧接口”**，必须让事件语义分层。建议三层：

#### 第一层：模式（mode）

- L5 增加显式模式：`window.__l5.setMode('explore' | 'challenge')`。**实施修订（P0 已落地）：默认 `'challenge'`**，避免直接进入 L5 时旧“六件油品”通关路径失效；`explore` 由谱系界面显式进入。
- Mission 进入 M5 前调用 `setMode('challenge')` 作防御；本轮未在 `leaveLevel/exit` 自动恢复 `explore`（保持用户选择与模式，避免误改）。
- 兼容：旧调用方（右栏、Journey）不传 mode → challenge，旧行为不变；P0 已给 AI/Journey 的来源打 `'ai'`/`'route'` 标记。

#### 第二层：事件 id

| 模式 | 用户点击产品 | AI/Journey 选择 |
|---|---|---|
| explore | `inspect_product`（value=name, unit='explore'） | `inspect_product` |
| challenge | `select_product` / `deselect_product` | `select_product`（并标记来源） |

- `select_product` 保持旧语义（新增选择），`deselect_product` 新增且只在 challenge 发。
- 探索点击**绝不**发 `select_product`，因此不会完成 M5。
- `mission.checkStep` 已改为“事件 id + 来源 + 模式”三重守卫（P0），不再只靠“explore 不发 select_product”。

#### 第三层：状态命名空间

- 新增 `ProductLineageState`（独立模块 `web/product-lineage/state.js`）保存：
  `{ version, products:[index], mode, routeId, processId, completed, updatedAt }`，sessionStorage key `kepu.productLineage.v1`。
- 与 SceneContext 的关系：**不改** `sanitize()` 的通用未知字段（仍保留），只在 `buildForWriting()` 显式追加 `lineage` 字段，确保 handoff 能带到写作页。
- 本轮不把产品选择写入 `SceneContext.update({products})`；事件仍走 `interaction/ledger`，避免与 `selectedObjectId` 语义冲突。

#### 事件语义隔离的验收标准

1. explore 模式下点击任意产品 → `SceneContext.interaction.action === 'inspect_product'`，Mission M5 不变。
2. challenge 模式下点击新增 → `select_product`，Mission 可完成。
3. challenge 模式下取消 → `deselect_product`，Mission 不变。
4. AI/Journey 在 explore 模式下选择 → 不产生 `select_product`（或明确标记来源并被 Mission 忽略）。
5. 重进 L5 不改变已有选择与模式，只有显式 `setMode` 才切换。

### 12.6 旧接口必须保持的语义

| 接口 | 必须保持 |
|---|---|
| `__stage.use/back/isLevel` | 引用切换与 `stage-level` 事件；`back` 必须清 `SceneContext` level |
| `__stage.setInteraction` | `recordInteraction` 写入 `interaction/history/ledger` |
| `__stage.setContextObject` | 写 `selectedObjectId` 与 `deviceState.select` |
| `__stage.setNodeDone/resetProgress` | 完成标记与 localStorage `kepu.level.done.v1` |
| `__l4.*` | 馏分/剖视/热点/flow 的既有事件 id 与相机行为 |
| `__l5.enter/exit/select/toggle/picked` | 无参可调、索引数组、只增不减 |
| `SceneContext` 事件 | `scene-context` 的 detail 形状（至少保留現有字段） |
| `mission` M5 | 仍响应 `select_product`，仍要求数量增加 |

---

## 13. 风险与实施阻塞

### P0（不解决不能开始后续开发）

1. **M5 判定过宽**：任意 `select_product` 新增都会完成 M5；产品谱系一旦加入“探索点击”，会与任务互相污染。必须先落 12.5 的模式与事件隔离。
2. **产品状态无持久化**：`picked` 只在内存；`SceneContext.buildForWriting()` 不含产品字段；`handoff()` 会丢失。跨场景/刷新无法恢复。必须先定义状态模块与 handoff 扩展。
3. **无产品模型资源**：`assets/models/` 为空，5 个产品 `modelPath:null`。三维产品节点只能用程序化几何（延续 L5 做法）或新增资产预算。
4. **L5 重入状态不重置**：`completed/checkBtn.disabled/picked` 跨会话残留；退出动画期间重入会被 `isLevel()` 挡住。必须先定“每次进入是否重置/如何恢复”。
5. **L5 只能经 hook 进入**：`selectStage`、`#stage=5` 深链、设备清单都不会进入关卡；Mission/Journey 各自复制一套 enter 逻辑。新增谱系入口必须复用 hook 或新增统一入口。

### P1（显著影响主流程/兼容性）

1. `ai-actions.js` 的 `select_product` 索引白名单是 `0..5`，只覆盖 6 件石油产品，无法选非石油项；且它能直接完成 M5。
2. `journey.js:226` 自动 `__l5.select(0)`，会写 `select_product` 并可能完成 M5。
3. `exit()` 1500ms 回调无取消机制；快速重入会出现“点击无反应”或延迟 `stage.back()` 破坏新会话。
4. `exit()` 无条件给 `#stages[data-stage="4"]` 加 `.done-level`，与真实完成状态不一致。
5. `stage.enterDetail()` 对 L4/L5 关卡对象无效（只遍历 `worldRoot`）；`stage.showDevice()` 不退出关卡。
6. `registry.anchor/modelNode/...` 无消费方，不能作为定位方案基础。
7. 无 L5/immersion 的 DOM/浏览器测试；现有测试只覆盖章节树数据。
8. `SceneContext.buildForWriting()` 固定字段导致新状态无法进入 handoff；扩展时需同步 `write.html`。

### P2（普通工程/体验）

1. `<dialog id="details">` 有引用无打开逻辑，可能成为“详情面板”复用点，也可能造成误解。
2. `#device-list` 点击只显示设备卡，不进入关卡，行为不直观。
3. `#stage=N` 深链不进入关卡，刷新后可能停在总览。
4. L5 `screenPoint` 无调用方。
5. registry 与 `DEVICE_INFO` 两套设备元数据重复（名称/文案/环节）。
6. `SceneContext.sanitize` 会保留未知字段，便于扩展；但 `buildForWriting` 会丢弃，容易造成“明明写了却没带过去”。

### 待人工确认

1. M5 的验收目标是否允许“随便点一件即完成”，还是必须完成 L5 的 6 件挑战？
2. 产品谱系是“知识浏览”还是“任务挑战”的一部分？二者是否共享选择？
3. 产品状态是否需要跨页面（写作页）恢复，还是只在 L5 会话内有效？
4. 是否允许为了谱系功能修改 `l5.js`、`mission.js`、`scene-context.js`（少量、增量）？
5. 三维产品节点是否必须使用真实模型，还是接受程序化几何 + 标签？

### 当前不能定位到三维设备的工艺

- 常压蒸馏之后的**催化裂化、重整、加氢、焦化、调合**等：无模型、无热点、无注册设备。
- 乙烯/丙烯、芳烃、硫磺、氢气等中间品：无三维对象。
- 润滑油精制、石蜡成型、沥青改质：无独立设备模型。
- 加油机 `fuel_dispenser`：注册但无模型；L5 也无对应物品几何（L5 只有程序化“汽油”等标签物件）。

### 需要补充的模型资源

- 产品节点（若不做程序化）：加油机、塑料瓶/塑料件、纤维卷、润滑油罐、沥青块。
- 工艺节点（若要做 DAG 三维）：催化裂化装置、重整装置、加氢装置、调合罐组。
- 至少需要 `assets/models/` 的资产清单、预算、锚点与许可；当前为空。

---

## 14. 待验证清单

以下结论来自静态阅读，未在浏览器运行，需后续用本地页面验证：

1. `stage.enterDetail('atmospheric_tower')` 在 L4 内是否真返回 `false`（代码路径显示只查 `worldRoot`）。
2. L5 `exit()` 1500ms 内重入是否真的“点击无反应”。
3. L5 重入后 `#l5-count`、chips 选中态是否与 `picked` 一致（`build` 不重跑）。
4. Mission 第二次进入 M5 时（`picked` 已有值）是否还能完成。
5. `journey.js:226` 在 Mission 激活时是否确实触发 M5 完成。
6. 章节树 `onSelectTask` 点击 `button.click()` 是否稳定触发 `goStage`（而不是被 `aria-current` 分支干扰）。
7. `ai-actions` 的 `select_product` 是否真的只允许 0..5（已读代码，但需运行时确认 `available()` 暴露）。
8. `class="lvl"` 面板内的点击是否被 3D `pointerup` 守卫完全挡住。

---

## 15. 验收 7 问的答案

**1. 产品谱系应接入哪个现有入口？**

`scienceagent/web/sandbox.html` 中的 L5 产品去向：在 `levels/l5.js` 之后新增独立谱系模块，经 `__lvlEntry(4, …)` 的 hook 进入；不新建页面、不改 `#stages` 五环节结构。

**2. L5 如何区分普通产品探索与 M5 知识挑战？**

必须新增显式模式与事件分层：`explore` 发 `inspect_product`，`challenge` 发 `select_product`/`deselect_product`；**P0 实施后默认 challenge**（保住旧通关路径），explore 由谱系界面显式进入；Mission 进入 M5 前设 challenge，并对 `result==='ai'|'route'` 与 `mode!=='challenge'` 双重拦截。仅靠旧接口无法区分。

**3. 哪些旧接口必须保持原语义？**

`__stage.use/back/isLevel/setInteraction/setContextObject/setNodeDone/resetProgress`；`__l4.*`；`__l5.enter/exit/select/toggle/picked`；`SceneContext` 的 `scene-context` 事件与字段；Mission M5 对 `select_product` 的监听。

**4. 当前哪些工艺具备真实设备定位条件？**

只有 L4 的常压塔（`atmospheric_tower`）、减压塔（`vacuum_tower`）、加热炉（`heater`）有真实 OBJ 模型与热点；其中“进料口”热点复用常压塔。集输的三相分离器、总览的井口/抽油机、储罐在总览有真实模型，但不在 L4 工艺链内，且 L3 的罐/泵是程序化几何。**不能**把无关设备当作炼化工艺替代对象。

**5. 哪些工艺只能展示说明？**

催化裂化、重整、加氢、焦化、调合、润滑油精制、石蜡成型、沥青改质，以及乙烯/丙烯/芳烃/硫磺/氢气等中间品：无模型、无热点、无注册设备，只能做知识节点 + 文字/图示说明。

**6. 如何在跨场景后恢复产品和路线状态？**

新增 `ProductLineageState`（内存 + `sessionStorage`），并把 `products/routeId/processId/mode` 显式加入 `SceneContext` 的 `blank()` 与 `buildForWriting()`/`handoff()` 字段；进入 L5 时按状态重建选中态与路线高亮。不能依赖 `__l5.picked`（进程内闭包）或 `handoff`（当前固定字段）。

**7. 如何保证现有章节树、AI 面板和镜头控制不受影响？**

- 章节树：只通过既有 `#stages button` 点击/`setCurrentStage` 联动，不新增一级章节，不改 `IMMERSION_CHAPTER_TREE` 结构。
- AI 面板：不改 `ai.js`；谱系事件使用独立 action id，AI `available()` 不暴露新动作；`buildForAI` 只追加只读上下文。
- 镜头：L5 仍用自建相机与 `stage.use`；谱系面板不接管 renderer/camera；路线高亮只改材质/可见性，不改 `orbit`/`cameraTransition`。
