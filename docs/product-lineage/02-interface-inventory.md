# 02 · 接口清单与兼容性契约

本文档只记录**已在源码中核实**的接口。每条给出：定义位置、调用方、参数/返回值、真实语义、稳定性等级。

稳定性等级：

| 等级 | 含义 | 后续可否改 |
|---|---|---|
| **A · 冻结** | 现有调用方依赖其语义；改了会破坏流程 | 只能增字段/增方法，不能改语义与返回形状 |
| **B · 受控扩展** | 可用于新功能，但需保持旧调用方行为 | 可新增可选参数、事件、字段；默认行为不变 |
| **C · 内部实现** | 只在单文件/单关卡内使用 | 可重构，但需同步其调用方 |
| **D · 待验证** | 静态可读但未运行验证 | 改动前先做运行时验证 |

---

## 1. 页面入口与脚本契约

| 项 | 值 | 来源 |
|---|---|---|
| 唯一入口 | `scienceagent/web/sandbox.html` | 仓库内无其他沉浸式入口 |
| 模块规范 | IIFE + `window` 全局，无 ESM、无构建 | 全部 `web/*.js` |
| Three.js | `window.THREE`（`assets/three.browser.js`） | `immersion.js` 读取 |
| OBJ 加载 | `window.ObjLite.load(objUrl, mtlUrl) → Promise<Group>` | `assets/obj-lite.js:110-120` |
| 脚本顺序 | 见 `00-baseline-audit.md` 1.1 | `sandbox.html` |

**兼容要求**：新增谱系脚本必须放在 `levels/l5.js` 之后（依赖 L5 元素/`__l5`），且不能早于 `world/registry.js`、`scene-context.js`、`immersion.js`。

---

## 2. `window.__stage`（`immersion.js:2032-2192`）

| 成员 | 签名 | 真实语义 | 调用方 | 等级 |
|---|---|---|---|---|
| `renderer` | getter → `WebGLRenderer` | 总览唯一 renderer | l4 用 `localClippingEnabled`；l5 无 | A |
| `viewport` | getter → `HTMLElement` | `#viewport` | 各关卡 append `.lvl` | A |
| `size` | getter → `{w,h}` | viewport 像素尺寸 | 关卡/检测 | A |
| `use` | `use(scene, camera)` | 切换 `activeScene/activeCamera`；设 aspect；加 `in-level`；派发 `stage-level` | l1–l5 enter | A |
| `back` | `back()` | 清 active；移除 `in-level`；`SceneContext.exitLevel()`；派发 `stage-level` | 各关卡 exit 回调、Mission fallback | A |
| `isLevel` | `isLevel() → boolean` | `!!activeScene` | 所有 enter 守卫、Mission/Journey | A |
| `setInteraction` | `setInteraction(action, value, unit, result)` | 写 `SceneContext.interaction/history/ledger` | 各关卡 | A |
| `setContextObject` | `setContextObject(objectId, zoneId)` | `deviceState.select` + `syncSceneContext` | l4、设备卡 | A |
| `showDevice` | `showDevice(objectId)` | `selectStage(info.stage, true, objectId)`；不退出关卡 | **无业务调用方** | B |
| `getRoute` | `getRoute(pathId) → {pathId,start,end,curve}\|null` | 总览管道曲线；关卡内不可用 | 总览 | B |
| `scene` | getter | `activeScene \|\| scene` | l5 取 `'industry-sandbox'` | A |
| `baseScene` | getter | 总览 `scene` | 各关卡 `baseScene.add(G)` | A |
| `nodes` | getter → `Vector3[]` | 5 个 `modelGroups` 位置 | l5 取 `nodes[4]` | A |
| `setOverviewVisible` | `setOverviewVisible(v)` | 总览模型/管道/粒子/井筒可见性 | l4/l5 enter/exit | A |
| `setNodeDone` | `setNodeDone(i,v)` | 完成集合 + 徽标 + 进度 + localStorage | l1/l2/l5/mission reset | A |
| `resetProgress` | `resetProgress()` | 清空 5 关完成标记 | `#all-done`/入口按钮 | A |
| `isNodeDone` | `isNodeDone(i) → boolean` | 完成状态 | 任务面板 | A |
| `levelHook` | `levelHook(i) → fn\|null` | 先 `markLevel(i)`（写 SceneContext level），再返回 `__levelHooks[i]` | Mission/Journey/设备点击 | A |
| `setMode` | `setMode('free'\|'tour'\|'task')` | 模式与布局 | mission start/exit | A |
| `getMode` | `getMode() → string` | 当前模式 | — | B |
| `refreshTaskPanel` | `refreshTaskPanel()` | 重新渲染右栏任务 | 外部 | B |
| `camera` | getter | `activeCamera \|\| camera` | l4/l5 enter 取初始机位 | A |
| `setCut` | `setCut(on)` | 总览剖切 | 总览 | B |
| `pump` | getter | 抽油机动画状态 | 总览 | C |
| `towerGroups` | getter | 总览塔组 | 总览 | C |
| `setAutoOrbit` | `setAutoOrbit(on)` | 自动环绕 | 总览 | B |
| `sceneId` | getter | `SCENE_ID` | 检测 | A |
| `registry` | getter | `PETRO_REGISTRY` | AI/写作页 | A |
| `zones` / `devices` | getter | registry 数据 | 外部 | A |
| `deviceState` | getter | `PETRO_DEVICE_STATE` | l4/l1/l2/l3 | A |
| `baseRoot` | getter | `worldRoot`（`'industry-sandbox'`） | 外部 | B |
| `layers` | getter | `layerCounts` | 外部 | C |
| `frame` | getter | `{delta,elapsed,playing,hidden}` | 外部 | C |
| `focusZone` | `focusZone(zoneId) → boolean` | `selectStage` + registry.camera 反算 orbit | `?view=` | A |
| `setCamera` | `setCamera(values)` | `moveCamera(values)` | 外部 | B |
| `enterDetail` | `enterDetail(objectId) → boolean` | 只查 `worldRoot` 的 `userData.objectId`；找到才聚焦 | **无业务调用方** | D |
| `exitDetail` | `exitDetail()` | 恢复详情前上下文 | **无业务调用方** | D |
| `detailObjectId` | getter | 当前详情对象 | — | B |
| `focusOverview` | `focusOverview()` | 总览机位 | `?view=overview` | A |
| `stats` | `stats()` | 渲染统计 | 调试 | C |
| `onResize` | `onResize(fn)` | 注册 resize 回调 | 外部 | B |
| `selectStage` | `selectStage(index, focus, objectId, anchor, zoneId)` | **只切环节语义/相机/设备卡/SceneContext，不进关卡** | 顶栏、设备点击、list、hash、tour、showDevice、focusZone、enterDetail、exitDetail、Mission、Journey | A |

**冻结点**：`selectStage` 的 5 个参数顺序与默认行为不能改；`use/back` 必须保持 `stage-level` 事件与 `SceneContext` 退出语义。

---

## 3. 关卡公开接口

### 3.1 `levels/entry.js` 全局

| 全局 | 签名 | 语义 | 调用方 | 等级 |
|---|---|---|---|---|
| `window.__lvlEntry` | `(index, label, onClick)` | 写 `__levelHooks[index]`；包装 `__onlyLevelGroup(index)`；回调后恢复本组 visible | l1–l5 末尾 | A |
| `window.__lvlGroup` | `(i, group)` | 登记关卡 Group 并先隐藏 | l1–l5 build | A |
| `window.__onlyLevelGroup` | `(i)` | 只显示第 i 组 | `__lvlEntry` 包装 | A |
| `window.__makeFlow` | `(scene, curve, opts)` | 粒子流 | l4/l2 等 | B |
| `window.__lvlLabel` | `(text, hex)` | Canvas Sprite 标签 | l4/l5 | B |
| `window.__levelHooks` | `fn[]` | 5 个 hook | `immersion.js` | A |

### 3.2 `window.__l4`（`l4.js:701-730`）

| 成员 | 参数 | 返回 | 真实语义 | 等级 |
|---|---|---|---|---|
| `enter` | — | — | `stage.isLevel()` 守卫；`isolateWorld`；`stage.use`；`setLevel(1,false)` | A |
| `exit` | — | — | 恢复总览；`stage.back`；加 `.done-level` | A |
| `setLevel` | `(n, record)` | — | 0 外观 / 1 半剖 / 2 全剖；写 `deviceState`；发 `inspect_tower_structure` | A |
| `level` | getter | number | 当前剖视 | B |
| `loaded` | getter | boolean | tower.obj 是否加载成功 | B |
| `flowOn` / `flowPaused` | getter | boolean | 物流动画 | B |
| `selectedFraction` | getter | string | 当前馏分 key | A |
| `groups` | getter | `{full,half,trays,hotspots}` | 模型分组 | C |
| `selectHotspot` | `(id)` | — | `setContextObject` + `deviceState.select` + `select_refining_hotspot` | A |
| `selectFraction` | `(key)` | — | 显示馏分 + `select_fraction` + `setContextObject(target,'refining')` | A |
| `startFlow` | — | — | 等价点击 `#l4-flow` | B |
| `hotspotPoint` | `(id)` | `{x,y,visible}` | 3D→屏幕坐标 | B |
| `detailBindings` | getter | `string[3]` | `atmospheric_tower/vacuum_tower/heater` | C |
| `detailGroups` | getter | `object` | 3 个详情 Group | C |
| `fractionTarget` | `(key)` | `'vacuum_tower'\|'atmospheric_tower'` | `residue` 走减压塔 | A |
| `fractionInfo` | `(key)` | `{key,name,target,y,kind}` | 馏分信息 | B |
| `residueTarget` | getter | `'vacuum_tower'` | 渣油目标 | B |
| `isolated` | getter | number | 被隐藏的总览子对象数 | C |

### 3.3 `window.__l5`（`l5.js:294-306`）

| 成员 | 签名 | 真实语义 | 调用方 | 等级 |
|---|---|---|---|---|
| `enter` | `enter()` | 无参；`stage.isLevel()` 守卫；首次 build；隐藏总览；`stage.use`；1800ms 相机 | hook（右栏/设备点击/Mission/Journey） | A |
| `exit` | `exit()` | 无参；恢复总览；1500ms 后 `back`；加 `.done-level` | `#l5-back`、goStage、Mission、Journey | A |
| `toggle` | `toggle(i)` | 选中/取消切换；改材质；发 `select_product` | DOM/3D/`select` | A |
| `select` | `select(i)` | **只新增**，已选则无操作 | `ai-actions.js:107`、`journey.js:226` | A |
| `picked` | getter | `number[]` 副本 | `mission.js:307/383` | A |
| `screenPoint` | `screenPoint(i)` | `{x,y,visible}` 视口坐标 | **无调用方** | B |

**兼容红线**：`picked` 必须返回索引数组；`select` 不能变成取消；`enter/exit` 必须无参可调；`toggle` 不能改名为别的 action。

### 3.4 `window.__l1` / `__l2` / `__l3`

本次不展开，仅确认存在并由 `__lvlEntry` 注册；它们的 `setInteraction` 动作 id 见 `00-baseline-audit.md` 11.6。新谱系不得占用这些 id。

---

## 4. `window.SceneContext`（`scene-context.js`）

### 4.1 常量

| 常量 | 值 | 用途 |
|---|---|---|
| `VERSION` | `1` | 状态版本 |
| `SCENE_ID` | `'oil_industry_journey'` | handoff 校验 |
| `HANDOFF_KEY` | `'kepu.scene.handoff.v1'` | sessionStorage |
| `HANDOFF_TTL` | `10 * 60 * 1000` | 10 分钟 |
| `MAX_HISTORY` | `12` | 交互历史 |
| `MAX_LEDGER` | `60` | 操作账本 |
| `LEVEL_DEVICE` | `l1→underground_geology, l2→three_phase_separator, l3→floating_roof_tank, l4→atmospheric_tower, l5→fuel_dispenser` | 关卡默认设备 |

### 4.2 方法

| 方法 | 签名 | 返回 | 说明 | 等级 |
|---|---|---|---|---|
| `init` | `init()` | — | 初始化并 emit | A |
| `get` | `get()` | clone | 当前状态 | A |
| `snapshot` | `snapshot()` | `{context, revision}` | 带 revision 的快照 | A |
| `revision` | `revision()` | number | 版本号 | A |
| `update` | `update(patch, source)` | — | 合并 + sanitize + emit | A |
| `setStage` | `setStage(stageId, opts)` | `{ok, context}` | 切环节 | A |
| `setLevel` | `setLevel(levelId, opts)` | `{ok:true,context}\|{ok:false,reason}` | 切关卡；默认选 `LEVEL_DEVICE` | A |
| `selectDevice` | `selectDevice(objectId)` | `{ok,context,device,level}` | 选设备；跨级清 levelId | A |
| `clearSelection` | `clearSelection()` | — | 清设备 | A |
| `setMode` | `setMode(mode)` | — | `experienceMode` | A |
| `enterChapter` | `enterChapter(chapterId, knowledgeIds)` | — | 写章节 | A |
| `recordInteraction` | `recordInteraction(action, value, unit, result)` | — | 写 interaction/history/ledger | A |
| `exitLevel` | `exitLevel()` | — | 清 level/selection/interaction，保留 stage/zone | A |
| `clear` | `clear()` | — | 重置 | B |
| `subscribe` | `subscribe(fn)` | unsubscribe | 订阅 | A |
| `handoff` | `handoff()` | payload | 写 sessionStorage | A |
| `readHandoff` | `readHandoff({consume})` | payload\|null | 读并校验 TTL/sceneId | A |
| `clearHandoff` | `clearHandoff()` | — | 删除 | B |
| `buildForAI` | `buildForAI()` | string | AI 上下文文本 | A |
| `buildForWriting` | `buildForWriting()` | 固定字段对象 | 写作页上下文 | A |
| `verifiedFacts` | `verifiedFacts()` | array | 已审核知识点 | B |
| `stageLabel` / `levelForStage` | — | string | 标签/映射 | B |

### 4.3 事件

| 事件 | 触发 | detail | 监听方 |
|---|---|---|---|
| `scene-context` | `emit()`（每次 update/recordInteraction/init/exitLevel） | `clone(state)` | `mission.js:observe`、可能的其他订阅方 |
| `stage-level` | `stage.use/back` | 无 | 关卡/UI（未逐一核实监听方） |

### 4.4 handoff 字段（冻结）

`buildForWriting()` 返回：

```
version, sceneId, sessionId, stageId, levelId, zoneId, objectId, objectName,
knowledgeIds, experienceMode, interaction, facts, contextLines, topic, createdAt
```

**不含** `history/ledger`，也**不含**任何新增字段。谱系状态要进 handoff，必须显式扩展该函数与 `readHandoff` 的消费方（`write.html:772`）。

---

## 5. `window.PETRO_DEVICE_STATE`（`world/state.js`）

| 成员 | 签名 | 语义 |
|---|---|---|
| `ensure` | `(objectId) → record` | 取/建设备记录 |
| `bind` | `(objectId, representation, object3d)` | 绑定表示层；写 `userData.logicalObjectId` |
| `get` | `(objectId) → record\|null` | 读记录 |
| `set` | `(objectId, patch, source)` | 只接受 `selection/structure/animation/level/visible` |
| `select` | `(objectId)` | 设置选中设备（null 清空） |
| `snapshot` | `() → object` | 全量快照 |
| `reset` | `()` | 重置 |
| `overviewVisible` | getter | 总览可见性 |
| `subscribe` | `(fn)` | 订阅设备事件 |
| `setCameraMode` | `(mode)` | `'free'\|'focus'` |
| `setOverviewVisible` | `(v)` | 总览可见性 |
| `selectedObjectId` | getter | 当前选中 |

事件类型：`device / selection / camera / overview / reset`。

**约束**：`set()` 会忽略未知字段；新增产品状态不要塞进 deviceState（它不是通用 store）。

---

## 6. `window.PETRO_REGISTRY`（`registry.js`）

| 成员 | 返回 | 说明 |
|---|---|---|
| `version` | `'1.0.0'` | 数据版本 |
| `sceneId` | `'petro-chain-v3'` | 场景 id |
| `zones` | array(6) | 环节区域 |
| `cameras` | array(7) | 机位 |
| `devices` | array(17) | 设备元数据 |
| `routes` | array(5) | 管道/路线 |
| `endpoints` | array(3) | 非交互端点 |
| `getDevice` | `(objectId) → device\|null` | 线性查找 |
| `getZone` | `(zoneId) → zone\|null` | 线性查找 |
| `devicesOfStage` | `(stageIndex) → device[]` | 过滤 |

**冻结点**：字段名与 `objectId` 不变；新增字段只能追加，不能改变现有含义。

---

## 7. `window.__mission`（`mission.js:534-552`）

| 成员 | 签名 | 语义 |
|---|---|---|
| `id` | `'M-YJ-001'` | 任务 id |
| `start` | `start()` | 显示 brief 或继续 |
| `pause` / `resume` | — | 暂停/继续 |
| `exit` | `exit()` | 退出任务（paused） |
| `reset` | `reset()` | 重置任务 + 清 5 关完成标记 |
| `hint` | `hint()` | 提示 |
| `enter` | `enter()` | 进入当前步骤所在关卡 |
| `state` | getter | 状态副本 |
| `definitions` | getter | 五段定义 |
| `summary` | getter | 摘要 |

localStorage：`kepu.mission.v1`。

M5 判定：见 `00-baseline-audit.md` 8.3。

---

## 8. AI 动作接口

### 8.1 `window.AIActions`（`ai-actions.js`）

| 成员 | 签名 | 说明 |
|---|---|---|
| `version` | `1` | |
| `catalog` | `object` | 动作白名单 |
| `available` | `() → action[]` | 当前上下文可用动作 |
| `execute` | `(action, opts) → {ok, ...}` | 执行；含 revision/sceneId 校验 |
| `parse` | `(text) → action\|null` | 从模型回复解析 |
| `reasonText` | `(reason) → string` | 失败原因 |

已注册动作：`select_object`、`clear_selection`、`start_separation`、`pause_separation`、`start_pump`、`set_liquid_level`、`select_fraction`、`select_product`。

`select_product` 定义要点：

- `stages: ['use']`，`levels: ['l5']`；
- `validate` 要求 `levelId === 'l5' && stageId === 'use'`；
- `index` 必须是 `0..5` 的整数（`BAD_ARGS` 否则）；
- `run` 调 `window.__l5.select(index)`。

**已知缺陷**：L5 索引 0..9，白名单 0..5 恰好全是 `oil:true`；AI 永远无法选非石油项，但能直接完成 M5。

### 8.2 `window.__leadai`（`ai.js:476`）

| 成员 | 语义 |
|---|---|
| `ledger` | 操作账本（l5 `complete()` 会 push） |
| `ask` | 问答 |
| `stageName` | 环节名 |

`ai.js` 的 `openAnswer` 会把 `AIActions.available()` 追加到上下文；`modelCard` 渲染“执行建议动作”按钮，点击后 `AIActions.execute`。

---

## 9. Journey 接口（`journey.js`）

| 成员 | 签名 | 语义 |
|---|---|---|
| `enterStage` | `(index)` | 与 Mission 同构：leave → selectStage → levelHook → hook |
| `enterLevelAnd` | `(index, fn)` | `enterStage` + `fn` + 500ms |
| 导览步骤 | 内部 | `tour_refining`、`tour_fractions`、`tour_products`、`tour_summary` |

**副作用**：`tour_products` 调 `__l5.select(0)`，会产生 `select_product`。

---

## 10. DOM 契约

| 选择器/属性 | 语义 | 谁创建/使用 | 等级 |
|---|---|---|---|
| `#viewport` | 渲染容器 | sandbox + immersion | A |
| `#stages [data-stage]` | 5 环节按钮 | sandbox + immersion | A |
| `.done-level` | 环节完成视觉 | immersion/关卡 | B |
| `#stages [aria-current="step"]` | 当前环节 | 章节树读取 | A |
| `#device-card` 及子元素 | 设备卡 | immersion | A |
| `#device-list .device-item` | 设备清单 | immersion | B |
| `.lvl` | 关卡面板根 | 各关卡 | A |
| `.lvl__chip[data-item]` | L5 10 个产品按钮 | l5 | A（谱系可加 `data-product-id`，不能改名） |
| `#l5-count/#l5-check/#l5-back/#l5-hint/#l5-note/#l5-act/#l5-chips` | L5 UI | l5 | A |
| `#l4-chips[data-fraction]` | L4 馏分按钮 | l4 | A |
| `#enter-level` | 右栏“进入本环节” | immersion `syncTaskPanel` | A |
| `#mission-card` 及子元素 | 任务卡 | mission | A |
| `#chapter-tree` | 章节树 | 组件 | A |
| `#chapter-link` | 章节深链 | immersion | A |
| `<dialog id="details">` | 预留详情 | 仅引用 | C |

---

## 11. 事件、存储与全局键

| 类型 | 键 | 写入方 | 读取方 |
|---|---|---|---|
| CustomEvent | `scene-context` | scene-context.js | mission.observe |
| CustomEvent | `stage-level` | immersion `use/back` | 未逐一核实 |
| CustomEvent | `mission-exit` / `mission-reset` | mission.js:448/465 | 未逐一核实 |
| localStorage | `kepu.level.done.v1` | immersion `saveDone` | immersion `levelDone` |
| localStorage | `kepu.mission.v1` | mission.js | mission.js |
| localStorage | `kepu.chapterTree.v1` | chapter-tree 组件 | 组件 |
| sessionStorage | `kepu.scene.handoff.v1` | SceneContext.handoff | write.html |

---

## 12. 章节树接口（`assets/site/immersion-chapter-tree.js`）

| 成员 | 签名 | 语义 |
|---|---|---|
| `createImmersionChapterTree` | `(options) → tree` | options：`root, chapters, getCurrentStageIndex, getCurrentStageId, storageKey, onSelectTask` |
| `tree.setCurrentStage` | `(stageId, stageIndex)` | 同步选中 |
| `tree.destroy`（如有） | — | 未核实 |

章节数据：`window.IMMERSION_CHAPTER_TREE`（`immersion-chapters.js`），1 个一级章节 + 5 个二级任务，`stageId` 固定 `drill/gather/store/refine/use`。

**兼容要求**：不新增一级章节、不改 5 个 `stageId/stageIndex`；谱系内容只能作为章节内知识链接或 L5 内面板。

---

## 13. 新增谱系模块允许的扩展点

| 扩展 | 方式 | 是否改旧文件 |
|---|---|---|
| 产品/工艺/路线数据 | 新增 `products.js`、`process-graph.js`（全局 `window.PRODUCT_LINEAGE`） | 否 |
| 谱系状态 | 新增 `lineage-state.js`（`window.ProductLineageState`） | 否 |
| L5 三维节点/路线/详情 | 新增 `lineage-l5.js` + CSS/内联样式；在 `l5.js` 增加 `onEnter/onExit/onPick` 回调（约 10 行） | **是（增量）** |
| 事件隔离 | L5 增加 `setMode('explore'\|'challenge')` 与 `inspect_product`/`deselect_product` | **是（增量）** |
| Mission 模式切换 | `enterStep()` 在 M5 时 `__l5.setMode('challenge')`；`leaveLevel/exit` 恢复 | **是（增量）** |
| 状态进 handoff | `scene-context.js` 的 `blank()` 增 `products/routeId`，`buildForWriting()` 增字段 | **是（增量）** |
| AI 面板 | 不改 `ai.js`；不把谱系动作加入 `AIActions` | 否 |
| 章节树 | 不改结构；仅在 L5 面板提供“读本章”链接 | 否 |

**不可接受的做法**：

- 用 `select_product` 表示“探索点击”；
- 把产品状态塞进 `PETRO_DEVICE_STATE`；
- 依赖 `registry.modelNode` 判断模型已存在；
- 为没有模型的工艺伪造热点/设备；
- 为谱系新建独立页面/路由，绕过 `__lvlEntry(4, …)`。

---

## 14. 兼容性检查表（实施前逐项打勾）

- [ ] `__stage.selectStage` 的 5 参调用方（Mission/Journey/hash/设备点击）行为未变
- [ ] `__l5.enter/exit` 无参可调；`picked` 仍返回数组
- [ ] `mission.js` M5 仍能收到 `select_product`
- [ ] `SceneContext` 事件 detail 仍包含 `stageId/levelId/zoneId/selectedObjectId/interaction`
- [ ] `handoff()` 仍能写/读旧字段；新增字段为可选
- [ ] 章节树 5 个 `stageId/stageIndex` 未变
- [ ] AI `available()` 未新增未审核动作
- [ ] 顶栏切环节仍会先退出当前关卡（`goStage`）
- [ ] L4 的 5 馏分/4 热点事件 id 未变
- [ ] `.done-level` 与 `setNodeDone` 的语义未被谱系复用
