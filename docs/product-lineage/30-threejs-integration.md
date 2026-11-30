# 30 · 三维产品谱系接入（阶段 3）

> 阶段：3（Three.js 接入）
> 状态：实现完成，自测 24/24 通过；视觉截图 4 张已产出。
> 范围：只接入现有沉浸式讲解的 L5，不新建渲染器/场景管理/框架；L1–L4 业务未改。
> 前置：阶段 1 数据（`ProductLineageData`）、阶段 2 原型（`web/products/prototype/`）、阶段 0 接口基线。

---

## 1. 交付清单

| 类型 | 路径 | 说明 |
| --- | --- | --- |
| 新增 | `web/product-lineage/l5-explore.js` | 探索模式的 3D 场景 + DOM UI 模块（`window.ProductLineageExplore`） |
| 新增 | `web/product-lineage/lineage-ui.css` | 仅 `.pl5` 作用域的产品谱系 UI 样式 |
| 修改 | `web/levels/l5.js` | 模式路由、委托探索模块、生命周期、相机、定位跳转 |
| 修改 | `web/product-lineage/state.js` | 增加探索字段（productId / exploreView / category / drawerOpen） |
| 修改 | `web/mission.js` | M5 前显式请求 challenge（`__l5PendingMode`） |
| 修改 | `web/journey.js` | 旧导览 `tour_products` 显式请求 challenge |
| 修改 | `web/sandbox.html` | 加载数据脚本、探索模块、样式；版本号提升 |
| 复用 | `web/product-lineage/data/*.js` | 阶段 1 的 9 个数据模块（只读） |
| 测试 | `tests/product-lineage-l5-isolation.test.mjs` | 静态隔离契约（4 条） |
| 测试 | `tests/product-lineage-state.test.mjs` | 状态模块（9 条，含新字段） |
| 测试 | `tests/product-lineage-data.test.mjs` | 数据校验（11 条） |
| 截图 | `docs/product-lineage/30-screenshots/` | 探索 3 尺寸 + 挑战 1 张 |

没有新增 DOM 根、没有新增 `WebGLRenderer`、没有新增 Three.js `Scene`/`Camera` 单例之外的对象；探索场景挂在现有的 `stage.baseScene` 上。

---

## 2. 真实入口与加载顺序

正式入口仍是 `web/sandbox.html`。本阶段在原有顺序中插入：

```
… levels/l4.js
→ product-lineage/data/sources.js
→ products.js → processes.js → facts.js → graph.js
→ routes.js → devices.js → validate.js → index.js
→ product-lineage/l5-explore.js
→ product-lineage/state.js
→ levels/l5.js
→ ai-actions.js → journey-store.js → voice.js
→ mission.js → journey.js → float-chat.js
```

要点：

1. 数据脚本必须在 `l5-explore.js` 之前，因为模块加载时只缓存 `D = window.ProductLineageData` 的引用，真正读取发生在 `show()`；顺序保证首帧前数据已就绪。
2. `l5-explore.js` 必须在 `l5.js` 之前，`l5.js` 的 `ensureExplore()` 才能取到 `window.ProductLineageExplore`。
3. `state.js` 与 `l5.js` 的相对顺序不敏感（两者都在运行时通过 `window.ProductLineageState` 访问），这里保持 `state.js` 先加载。
4. 所有脚本仍为 IIFE + `window` 全局，无 ESM、无构建步骤，符合现有工程规范。
5. `lineage-ui.css` 在 `<head>` 中、`chapter-tree.css` 之后加载。

版本号（本次提升）：`l5-explore.js?v=6`、`lineage-ui.css?v=2`、`state.js?v=3`、`levels/l5.js?v=v28`、`mission.js?v=16`、`journey.js?v=9`、`ai-actions.js?v=2`。

---

## 3. 运行架构

| 能力 | 归属 | 说明 |
| --- | --- | --- |
| renderer / scene / 总览相机 | `immersion.js`（`window.__stage`） | 不变；L5 使用 `stage.baseScene` 与 `stage.use(scene, camera)` |
| L5 关卡相机 | `levels/l5.js` | 关卡自有的 `PerspectiveCamera(42, 1, 0.1, 400)`，与旧实现一致 |
| L5 挑战产品台 | `levels/l5.js` | 原 `G` 组、10 件物品、`picked`、`toggle`、`complete` 全部保留 |
| 探索 3D 与 UI | `product-lineage/l5-explore.js` | 自包含 `create(ctx)`，被 `l5.js` 委托 |
| 探索/挑战共享状态 | `product-lineage/state.js` | sessionStorage `kepu.productLineage.v1` |
| 产品知识/DAG | `product-lineage/data/*` | 只读，禁止在 L5 内硬编码路线 |

`l5-explore.js` 收到的 `ctx`：

```js
{
  THREE, stage, anchor,
  getCamera(), fly(values, ms, onDone), interrupt(),
  isActive(), onRequestChallenge(), onExit(), onLocate(mapping)
}
```

模块不碰 `stage.renderer`、不新建 `Scene`、不注册全局事件；所有 DOM 都挂在 `stage.viewport` 内的 `#pl5-ui`，随 `dispose()` 移除。

---

## 4. 三维场景结构

### 4.1 产品全景（探索默认视图）

- **类别泳道**：5 条共享几何的 `slab`，按五类产品横向排布；z 从 -6.8 到 6.8，宽 21。
- **产品节点**：14 个节点，共享球体/环/不可见 proxy 几何，每个节点克隆一份材质用于选中态；x = -7.4 + idx × 3.35，y = 1.05。
- **教学枢纽**：位于 x = -15 的环 + 圆心，是知识分类的视觉锚点。
- **炼化装置示意区**：位于 (-15.2, 0, -9.6)，用简化几何表示常压塔/减压塔/加热炉，文字明确写“炼化装置 · 示意（真实模型在 04 炼化）”。
- **教学关系**：类别脊线与枢纽连接全部为虚线，图例写“教学关系（非物流）”；没有任何一条线被画成工业管道。
- **标签策略**：默认只显示类别标题；产品标签只在悬停或选中时出现，避免 14 个标签互相压盖。相机距离超过阈值时产品标签隐藏（LOD）。

### 4.2 路线视图（DAG）

- 由 `route.edgeIds` 从 `graph` 的边表取真实边，按最长路径计算层级 → depth；节点 x 由 depth 决定，z 按节点序号展开。
- 分支（branch）与汇合（mergeNode）、尾链（tailEdges）都来自阶段 1 数据，不在前端重排语义。
- 边样式：`feed`/`produces` 实线青蓝；`blend_component` 紫色虚线；`treatment` 青色虚线；`alternative` 琥珀色虚线，并标注“替代路线（不是必经步骤）”。
- 当前路线标题 + kind 徽标（primary / alternative / blend）显示在路线条上。
- 节点点击显示工艺卡：作用、输入/输出、当前路线作用、三维定位状态、已核验事实。

### 4.3 节点可定位状态

| 工艺 | 设备 | 定位能力 | 展示 |
| --- | --- | --- | --- |
| `p_atm_distillation` | `atmospheric_tower` | 真实模型 + L4 热点 `atm` | “前往 04 炼化定位”按钮 |
| `p_vacuum_distillation` | `vacuum_tower` | 真实模型 + L4 热点 `vacuum` | “前往 04 炼化定位”按钮 |
| 其余 27 个工艺 | 无 | `mappingStatus: none` | 明确写“无三维设备映射，仅知识说明” |

点击定位后：先退出 L5（`exit`），再 `stage.selectStage(3, true)` → 700 ms → `stage.levelHook(3)()` → 2200 ms → `__l4.selectHotspot('atm'|'vacuum')`；任一步失败只提示，不抛出、不影响主流程。

---

## 5. 产品 UI

`#pl5-ui` 由下列子块组成：

| 区块 | 内容 | 位置 |
| --- | --- | --- |
| 顶栏 `.pl5-bar` | 标题“产品谱系”、类别筛选 6 个按钮、全景 / 知识挑战 / 退出 | 场景内顶部 |
| 路线条 `.pl5-routes` | 当前产品的路线切换、kind 徽标 | 顶栏下方，仅路线视图 |
| 抽屉 `.pl5-drawer` | 名称、类别层级、简介、特点、用途、路线列表、定位入口、来源、收起/关闭 | 左下，宽 `min(420px, calc(100% - 360px))` |
| 节点卡 `.pl5-node` | 工艺名、作用、输入/输出、路线作用、定位/无映射说明、事实 | 右上，宽 318px |
| 图例 `.pl5-legend` | 真实设备 / 产品节点 / 教学关系 / 替代路线 | 底部 |
| 提示 `.pl5-toast` | 定位失败、无数据等 | 底部居中 |

约束：

- 右侧预留 300 px 给章节树 / AI 区；抽屉与节点卡都不越过 `calc(100% - 360px)`。
- `.pl5` overlay 本身 `pointer-events: none`，只有子控件接收事件；因此空白区域仍可拖动/滚轮操作三维场景。
- 路线视图自动隐藏抽屉（`.pl5.is-route .pl5-drawer{display:none}`），避免遮挡路线。
- 所有按钮都有文字标签，不依赖 hover 才能发现功能；`prefers-reduced-motion` 时关闭过渡。

---

## 6. 相机与交互

| 行为 | 实现 |
| --- | --- |
| 进入 L5（挑战） | `fly` 1800 ms 到 `(anchor.x, 11.5, anchor.z + 10.5)`，看 `(anchor.x, 1.2, anchor.z)` |
| 进入 L5（探索） | 一次性取景到产品谱系中心 `(cx, 18, anchor.z + 27)`，无持续动画 |
| 路线视图 | `frameRoute()` 按路线包围盒取景 |
| 用户拖动/缩放/点击 | `pointerdown`/`wheel` 触发 `interrupt()`，只取消“进入过渡”，不影响用户已开始的相机操作 |
| 自动旋转/追随鼠标 | 无 |
| UI 点击穿透 | UI 上 `pointerdown/pointermove/wheel` 全部 `stopPropagation`；探索拾取另外要求 `!target.closest('.pl5')` |
| 拖动误触 | 沿用 `__stageDragAt` 300 ms 窗口；`pointermove` 首次移动才写入 |
| 面板滚动 | 抽屉/节点卡内部滚动，不冒泡为场景缩放 |
| 退出 | `fly` 1500 ms 后 `stage.setOverviewVisible(true)`、`stage.back()`、恢复工厂组可见 |

拾取：

- 概览：产品 proxy（不可见球）`userData.productId`；
- 路线：节点 proxy `userData.nodeId`；
- 命中后转换为 `selectProduct` / `selectNode`，不改 picked。

---

## 7. 数据契约

| 数据 | 数量 | 用途 |
| --- | --- | --- |
| 产品 | 14（A3 + B5 + C6） | 节点、抽屉、类别筛选 |
| 路线 | 20（15 primary + 4 alternative + 1 blend） | 路线条、DAG 布局 |
| 图节点 / 边 | 73 / 87 | 路线节点与连线 |
| 工艺 | 29 | 节点卡、设备映射 |
| 事实 / 来源 | 86 / 23 | 节点卡与抽屉的“已核验”内容 |
| 设备映射 | 29（2 个可定位） | 定位入口 |

只读 API：`getProduct / getProcess / getRoute / getNode / getDeviceMapping / getRoute` 等；探索模块不写数据、不改 DAG、不新增路线。

产品范围严格为：汽油、柴油、航空煤油、LPG、润滑油基础油、沥青、石蜡、石油焦、石脑油、乙烯、丙烯、聚乙烯、聚丙烯、合成纤维；未加入丙烷、混合 C4、苯系物。

---

## 8. 兼容性

- 旧 `window.__l5` 全部保留：`enter`、`exit`、`toggle`、`select`、`picked`、`setMode`、`getMode`、`isActive`、`state`、`reset`、`focusProduct`、`screenPoint`。
- 新增：`enterExplore`、`enterChallenge`。
- 旧 `enter()` 语义仍未挑战；普通导航默认走探索（`enterDefault`），Mission/Journey 显式请求挑战。
- 探索不写 `picked`、不发 `select_product`、不调 `setNodeDone`。
- 详见 `31-l5-mode-isolation.md` 的接口清单与 14 项兼容测试。

已验证的关键回归：

| 项 | 结果 |
| --- | --- |
| Mission M5 旧路径 | 通过（challenge、picked=[]、flags 基线 0；选 1 件后 mission complete） |
| 探索点击不影响 M5 | 通过（inspect_product、step 未完成、flags 不变） |
| 旧 `__l5.enter()` | 通过（challenge、旧产品台可见） |
| UI 不穿透 / 拖动不误触 / 无自动旋转 | 通过 |
| 重复进出 | 通过（1 个 #pl5-ui、1 个 canvas、history +1） |
| L1 / L4 回归 | 通过 |

完整 14 项见 `31-l5-mode-isolation.md` §5。

---

## 9. 截图

目录：`docs/product-lineage/30-screenshots/`

| 文件 | 尺寸 | 内容 |
| --- | --- | --- |
| `pl5-explore-1366x768.png` | 1366×768 | 探索全景：5 类泳道、教学枢纽、装置示意、14 产品节点 |
| `pl5-explore-1440x900.png` | 1440×900 | 同上 |
| `pl5-explore-1920x1080.png` | 1920×1080 | 同上 |
| `pl5-challenge-1366x768.png` | 1366×768 | 旧知识挑战：产品台、10 个物品、多选与确认 |

截图通过临时预览服务器（静态 + `/api/auth/me` mock）与 headless Chrome 生成；`?pl5=explore`/`?pl5=challenge` 只是为了评审复现，默认入口不变。

---

## 10. 已知限制

1. 产品节点是共享低模几何（球/环/柱），仅用颜色和标签区分，不是工业设备模型；这是阶段 3 的明确取舍。
2. 路线视图一次显示一条路线；复杂 DAG 通过切换路线 + 横向滚动查看，没有做全图总览。
3. 三维标签只有两级 LOD（近显示、远隐藏），没有做遮挡排序。
4. 定位只对常压塔/减压塔生效；其余 27 个工艺只能展示知识说明。
5. 定位跳转依赖 L4 能正常加载 `tower.obj`；加载失败时只提示，不阻断。
6. 没有移动端布局；1366 以下按 1279/900 断点收缩，但未做触屏专项测试。
7. 自动化只覆盖静态契约与状态机；三维交互靠浏览器手动/脚本化实测，未接入 CI 浏览器。

---

## 11. 回滚

1. 从 `sandbox.html` 移除 `lineage-ui.css`、9 个数据脚本、`l5-explore.js`，并把 `l5.js` 版本回退。
2. 还原 `levels/l5.js`、`mission.js`、`journey.js`、`product-lineage/state.js` 到阶段 2 版本。
3. 删除 `web/product-lineage/l5-explore.js`、`web/product-lineage/lineage-ui.css`。
4. 数据模块与原型目录可保留（不参与主页面加载则无影响）。

由于仓库当前不是 git 仓库，回滚以文件备份/清单为准；本次改动文件已在 §1 列全。

---

## 12. 追加修正（评审后）

针对评审截图暴露的三个问题，追加以下改动（未改 M5 / 旧 `__l5` 语义）：

1. **标签首帧**：根因是 `show()` 先 `applyLabels()`、随后 `applyCategory()` 又把 `label.visible` 设回 `true`，且 `startLod()` 的 140ms 节流在首帧不执行。修复：`applyCategory()` 不再改标签；`setCategory()` 后调 `applyLabels()`；`show()` 把 `applyLabels()` 移到分支之后；`startLod()` 先同步执行一次。概览默认 0 个产品标签，仅选中/悬停显示。
2. **产品索引**：`#pl5-ui` 右侧新增 `.pl5-index`（5 类 × 14 产品，可收起），点击选中并打开抽屉，hover 联动 3D 放大与标签；路线视图自动隐藏；`legend` 自动让位。
3. **右侧空间/定位**：给 `stage.viewport` 在探索模块挂载时临时补 `position:relative`（`dispose()` 还原），修抽屉/节点卡相对 window 定位导致溢出场景；`frameOverview()` 按索引宽度把 3D 主体左移，减少索引遮挡。
4. **模式互斥**：切回探索时隐藏挑战组 `G`，并在下一拍再压一次，规避 `__lvlEntry` 包装器回调后重新显示本关分组；切挑战时恢复。

版本：`lineage-ui.css?v=5`、`l5-explore.js?v=11`、`levels/l5.js?v=v31`、`lineage-ui.css` 与 `l5-explore.js` 均已升版。

补充截图：`pl5-product-gasoline-1366x768.png`（选中汽油 + 抽屉）、`pl5-route-gasoline-1366x768.png`（路线视图 + 索引隐藏）、`pl5-challenge-1366x768.png`（挑战台）。已知：截图由评审用 CDP 生成，个别截图带浏览器悬浮提示条，属于评审环境叠加，不是页面元素。

---

## 13. 追加修正（导航与装置区）

1. **导航**：`.pl5-bar` 的 brand 内增加 `05 / 05 · 终端产品 · 产品去向` 面包屑（`.pl5-kicker`）；`退出` 更名为 `返回章节`，仍调用原 `ctx.onExit`，不改退出语义。未新增独立面包屑行，避免把 bar 撑成三行。
2. **装置区**：`buildEquip()` 重写为独立教学底板（8.4 × 0.22 × 4.4）+ 描边 + 三座塔（高 3.6 / 2.7 / 1.2）+ 两根横向连接管，明确“同一装置区示意，非真实物流管线”；整体移到 `(-12.8, 0, -13.6)`，旋转 0.12 rad，避免与产品 lane / 类别标签重叠。
3. **装置标签**：新增 `equipLabels`，在 `applyLabels()` 中仅概览且未选中/悬停产品时显示；两行标签位于塔顶上方（y 4.9 / 4.05），不再被产品标签压住。
4. **动态索引 top**：`renderBar()` 末尾读取 `.pl5-bar` 的 `offsetHeight`，写入 `--pl5-bar-h` 并把 `#pl5-index` 的 `top` 设为 `barH + 18`；bar 因窗口变窄换行时索引会自动下移，不再压住“产品索引/产品全景”按钮。
5. **版本**：`lineage-ui.css?v=7`、`l5-explore.js?v=16`、`levels/l5.js?v=v31`。1366 实测 `barH=85`、`#pl5-index.style.top=139px`、面包屑/返回章节正确、装置标签 2 个、`mode=explore`。

已知限制：装置区两行标签在 1366 下字号偏小（世界坐标 4.2–4.4 宽），属于 3D 精灵缩放的自然结果；若后续要求更高可读性，建议改成装置区左下角的 DOM 说明条，而不是继续放大精灵。

