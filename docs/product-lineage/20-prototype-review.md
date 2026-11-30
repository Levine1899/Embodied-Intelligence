# 20 · 石油产品谱系高保真交互原型评审

- 阶段：阶段 2（原型验证）
- 状态：可运行原型已交付；18 张三分辨率截图已生成；本阶段未修改 L4/L5、immersion、mission、AI 链与服务端代码。
- 数据来源：阶段 1 正式数据 `scienceagent/web/product-lineage/data/`（`window.ProductLineageData`），原型不另造数据。
- 目录：`scienceagent/web/products/prototype/`

## 1. 交付文件

| 文件 | 行数 | 说明 |
| --- | ---: | --- |
| `scienceagent/web/products/prototype/index.html` | 101 | 原型入口；加载 tokens.css、prototype.css、阶段 1 数据 9 个模块、prototype.js |
| `scienceagent/web/products/prototype/prototype.css` | 673 | 暗色工业风、五类语义色、三档断点、抽屉/节点卡/路线布局 |
| `scienceagent/web/products/prototype/prototype.js` | 823 | 状态机、全景/路线/石化三视图、抽屉、节点卡、URL 复现、事件委托 |
| `scienceagent/web/products/prototype/screenshots/` | 18 | 6 个状态 × 1366/1440/1920 三种分辨率 |

数据脚本加载顺序（不可乱序）：

```
sources.js → products.js → processes.js → facts.js → graph.js → routes.js
          → devices.js → validate.js → index.js → prototype.js
```

`index.js` 加载时立即执行校验；校验失败时原型显示错误块并停止渲染（`.pl-error`），不会带着坏数据出图。

## 2. 运行方式

直接双击 `index.html`（`file://`）即可运行，无需构建、无需服务端；也可用任意静态服务器托管该目录。推荐 Chrome / Edge。

原型支持 URL 参数复现状态，便于评审与截图：

```
?view=overview|route|petro
&product=gasoline            # 产品 id
&route=r_gasoline_blend      # 路线 id
&node=n_p_atm_distillation   # 打开某个工艺节点卡
&cat=refining_product        # 类别筛选
&drawer=0                    # 收起产品抽屉
&equip=atm|vac|heater        # 装置联动高亮
```

示例：`?view=route&product=gasoline` 直接打开汽油路线；`?view=route&product=gasoline&node=n_p_atm_distillation` 再叠加节点卡。

## 3. 场景与信息架构

- **顶部**：标题“石油产品谱系”、一句说明、六类筛选（全部 / 燃料产品 / 特种油品及副产品 / 石化原料 / 化工中间体 / 下游化工材料）、“返回炼化环节”（`../../sandbox.html#stage=3`）、“返回总览”（`#stage=0`）。
- **教学结构声明**：明确“谱系枢纽与分类连线是知识可视化，不是实体管道”；真实设备与知识节点在图例中区分。
- **主视图**：三视图切换——谱系全景 / 典型路线 / 石化延伸；右侧固定预留 300px 的“正式页面章节树 / AI 助手区域”，原型不占用。
- **全景**：左侧炼化装置区（常压塔、减压塔、加热炉、储罐的示意 SVG + 三个装置按钮），中间“产品谱系 · 教学枢纽”，右侧五类 lane 与 14 张产品卡；虚线主干与分级刻度表达“分类关系”，不是管道。
- **路线**：分支行 + 共享上游合并 + 汇合节点 + 尾链；工艺节点按类型着色；真实可定位设备带“真实设备”角标；替代路线以虚线 + “替代”标记。图例行说明“共享上游前缀合并显示，不是重复步骤”。
- **石化延伸**：三条泳道——石油化工主路线（石脑油→蒸汽裂解→乙烯→聚合→PE，C3→分离→丙烯→PP）、非石油来源（MTO / PDH / NGL 并列，不替代主路线）、纤维延伸（乙烯→EO→MEG、PX→PTA、PTA+MEG→PET→熔融纺丝→合成纤维），并明确“不是常减压蒸馏的直接产品”。
- **产品详情**：左侧下方抽屉（宽 `min(560px, 100vw - 380px)`，最高 54vh），含名称、类别/层级、来源状态、简介、特点、用途、典型路线列表、“查看工艺路线”、可用时的“定位加工装置”、资料来源与待核验计数；可收起/关闭，不遮挡右侧栏。
- **工艺节点卡**：场景内右上 332px，含工艺作用、输入/输出、在当前路线中的作用、三维定位能力（可定位给按钮并展示 `__l4.selectHotspot(...)`；不可定位明确写“无三维设备映射”）、已核验事实与来源、draft 计数。

## 4. 必须完成的交互闭环

### 流程 A：汽油（复杂调合路线）

1. 进入全景：五类 lane 与 14 个产品可见；汽油卡位于“燃料产品”第一张。
2. 点击“汽油”：抽屉打开，显示定义“由直馏组分与多种二次加工组分调合而成”、特点（多组分、辛烷值/蒸气压非线性）、用途、1 条“汽油调合路线（多组分）”、可定位装置“常压塔”。
3. 点击“查看工艺路线”：进入汽油路线视图；5 条分支由共享上游“原油→常压蒸馏”分出：
   - 直馏石脑油 → 调合；
   - 石脑油 → 催化重整 → 重整生成油 → 调合；
   - 轻石脑油 → 异构化 → 异构化油 → 调合；
   - 常压渣油 → 减压蒸馏（VGO）→ FCC → LPG → 烷基化 → 烷基化油 → 调合；
   - 常压渣油 → 减压蒸馏（VGO）→ FCC → FCC 石脑油 → 加氢处理 → 调合。
4. 右侧汇合节点“汽油调合池”与尾链“汽油”位于横向滚动区（画布约 1856px 宽），顶部提示“路线较宽 · 横向滚动查看完整分支与汇合”。
5. 点击“常压蒸馏”节点：节点卡显示“工艺作用 / 输入→输出 / 在当前路线中的作用 / 真实设备：常压塔 / 在正式场景中定位常压塔 / 可核验事实与来源”。
6. 关闭节点卡 → 返回路线；点“产品全景”回到全景，闭环成立。

### 流程 B：航空煤油（替代路线与不可定位说明）

1. 点击“航空煤油（3 号喷气燃料）”卡：抽屉显示 2 条路线（加氢精制、加氢裂化）。
2. 点“查看工艺路线”进入路线；顶部两个路线标签可切换。
3. 加氢精制路线：原油 → 常压蒸馏 → 煤油馏分 → 煤油加氢/脱硫醇 → 航空煤油。
4. 点击“煤油加氢/脱硫醇”节点：节点卡明确“无三维设备映射”，并解释该工艺在真实数据中没有对应可定位设备；不提供假定位按钮。
5. 切换“加氢裂化喷气燃料路线”，可看到 VGO → 加氢裂化 → 航空煤油的分支；同样按真实映射显示可定位/不可定位。

### 流程 C：石化延伸（层级关系）

1. 切到“石化延伸”：三条泳道并列展示石脑油→裂解/分离→乙烯/丙烯→聚合→PE/PP。
2. 非石油来源（甲醇制烯烃、丙烷脱氢、天然气凝液分离）以并列泳道展示，并注明“并列关系，不替代石油化工主线”。
3. 纤维延伸展示乙烯→EO→MEG、PX→PTA、PTA+MEG→PET→熔融纺丝→合成纤维；明确“不是常减压直接产品”。
4. 页面提示该视图为知识层级，节点不代表实体管道。

### 其他交互

- 类别筛选：六类按钮切换，产品卡按类别过滤；再次点“全部产品”恢复。
- 装置联动：点“常压蒸馏塔/减压蒸馏塔”高亮相关产品并淡化其余；点“加热炉”提示其为辅助设备，不冒充裂化/重整定位对象。
- Esc：优先关闭节点卡，其次关闭抽屉；按钮均为原生 `button`，可键盘 Tab 聚焦。
- 复制 URL：所有视图/产品/路线/节点状态都写入查询参数，刷新后恢复。

## 5. 三分辨率验证与截图

截图命名：`screenshots/<状态>-<宽度>.png`，共 6 状态 × 3 分辨率 = 18 张。

| 状态 | 1366×768 | 1440×900 | 1920×1080 |
| --- | --- | --- | --- |
| 谱系全景 | `01-overview-1366.png` | `01-overview-1440.png` | `01-overview-1920.png` |
| 汽油产品详情 | `02-gasoline-detail-1366.png` | `02-gasoline-detail-1440.png` | `02-gasoline-detail-1920.png` |
| 汽油复杂路线 | `03-gasoline-route-1366.png` | `03-gasoline-route-1440.png` | `03-gasoline-route-1920.png` |
| 航煤路线 | `04-jet-route-1366.png` | `04-jet-route-1440.png` | `04-jet-route-1920.png` |
| 工艺节点卡 | `05-node-atm-1366.png` | `05-node-atm-1440.png` | `05-node-atm-1920.png` |
| 石化延伸 | `06-petro-1366.png` | `06-petro-1440.png` | `06-petro-1920.png` |

实测结论：

| 检查项 | 1366×768 | 1440×900 | 1920×1080 |
| --- | --- | --- | --- |
| 五类 lane 首屏可见 | 是（压缩卡片后） | 是 | 是，留白更充足 |
| 产品卡重叠/标签溢出 | 无；长标签省略号 + title | 无 | 无 |
| 右侧章节树/AI 预留区被遮挡 | 否（300px 预留） | 否 | 否（300px 预留） |
| 抽屉遮挡右侧栏 | 否（`100vw-380px` 上限） | 否 | 否 |
| 路线横向浏览 | 需横向滚动，已提示 | 需横向滚动，已提示 | 部分路线仍需滚动 |
| 工艺节点卡遮挡 | 覆盖场景右侧，不越界 | 同左 | 同左 |
| 石化延伸纵向 | 第三段需场景内纵向滚动 | 完整可见 | 完整可见 |
| 页面整体横向滚动 | 无 | 无 | 无 |

> 说明：路线画布按分支数自适应，汽油 5 分支约 1856px 宽，任何桌面分辨率都无法在预留右侧栏后完整平铺；采用“横向滚动 + 明确提示”而不是压缩成不可读的小节点。

## 6. 状态模型与数据契约

原型内部状态（`window.__lineagePrototype.state`）：

```js
{
  view: 'overview' | 'route' | 'petro',
  cat: 'all' | 五类 category,
  productId: string | null,
  routeId: string | null,
  nodeId: string | null,
  equip: 'atm' | 'vac' | 'heater' | null,
  drawerCollapsed: boolean
}
```

- 数据只读：原型不写 `ProductLineageState`、不写 SceneContext、不调用 L4/L5 接口。
- 路线数据来自 `ProductLineageRoutes` 的 `branches/mergeNode/tailEdges`，布局在前端计算“共享前缀”，不修改底层 DAG。
- 节点可定位性来自 `ProductLineageDevices.get(processId)`；`locatable===true` 才显示定位按钮。
- 事实与来源来自 `ProductLineageFacts` / `ProductLineageSources`；节点卡只列 `source_verified` 事实，draft 只显示计数。
- 校验失败时：`#sceneBody` 显示 `.pl-error`，列出前 20 条错误，停止渲染交互。

## 7. 原型到正式 Three.js 场景的组件映射

| 原型元素 | 职责 | 正式场景落点 | 接口/约束 |
| --- | --- | --- | --- |
| `.pl-scene` / `#sceneBody` | 主视图容器 | `scienceagent/web/sandbox.html` 的 `#viewport` 内叠加层 | 不替换 renderer；用 DOM overlay 覆盖在 canvas 上 |
| `.pl-equip`、`.eq-pill` | 炼化装置区与装置联动 | L4 的 `unit` / `towerGroup` 与 `hotspotPoint` | `__l4.hotspotPoint('atm'|'vac'|'heater')`、`__l4.selectHotspot(...)`；不得把加热炉当裂化/重整设备 |
| `.pl-lane`、`.pcard` | 产品分类区与产品节点 | L5 产品节点 + 分类区域 | 节点稳定 id `product:<productId>`；锚点用 `__l5.screenPoint(i)`；点击写 `ProductLineageState.setProducts` / 发 `inspect_product` |
| `.pl-route`、`.rnode`、SVG path | 路线/分支/汇合可视化 | L5 探索模式内的路线 overlay（SVG 或 HTML），未来可换 `TubeGeometry`/`Line2` | 数据用 `routes.branches/mergeNode/tailEdges`；不要改 DAG 边 |
| `#productDrawer` | 产品详情抽屉 | 复用 L5 左下抽屉（现有 `#device-card` 风格的独立 DOM） | 不遮挡 `#chapter-tree` 与 `.side`；读写 `SceneContext` 只经 `buildForWriting().lineage` |
| `#nodeCard` | 工艺节点说明卡 | 独立 DOM overlay + `enterDetail`/热点定位 | 有映射：`__l4.selectHotspot`；无映射：明确提示，不给假按钮 |
| `#catChips`、`.pl-viewtabs` | 类别筛选与三视图 | 谱系模式切换 | 进入谱系时 `__l5.setMode('explore')`；回挑战时 `setMode('challenge')` |
| `#toast` | 瞬时提示 | 复用现有 toast/`#l5-hint` 风格 | 4.2s 自动消失；不打断相机 |
| 状态 + URL 参数 | 可复现的界面状态 | `ProductLineageState`（sessionStorage） + `SceneContext.handoff().lineage` | 产品选择跨场景恢复；路线/节点可放 URL hash 或 sessionStorage |
| 返回炼化 / 返回总览 | 导航 | 现有 `#stage=3` / `#stage=0` hash 路由 | 不新增路由机制；退出谱系时清理 overlay |

正式接入建议：把原型 JS 拆成 `product-lineage/ui.js`（视图/布局）+ `product-lineage/data/*`（已有），由 L5 在 `setMode('explore')` 时挂载 overlay；`challenge` 模式保持现有六件油品挑战不变。本阶段不实施。

## 8. 需要新增的三维资产清单

| 优先级 | 资产 | 用途 | 建议形式 |
| --- | --- | --- | --- |
| P0 | 14 个产品展示物（汽油/柴油/航煤/LPG/润滑油基础油/沥青/石蜡/石油焦/石脑油/乙烯/丙烯/PE/PP/合成纤维） | L5 探索模式的产品节点 | 低模、统一尺度、稳定命名 `product_<id>`，或 5 类通用底座 + 标签 |
| P0 | 5 个分类区域平台/地台 | 五类产品分区 | 半透明发光边、无贴图、可复用 |
| P0 | 路线高亮条带（主线/调合/替代） | 路线与分支/汇合 | `Line2`/`TubeGeometry` 或 billboard 条带；三套材质区分 relation |
| P1 | 教学枢纽基座与连线 | 谱系入口 | 低模圆台 + 虚线连接，不伪装管道 |
| P1 | 工艺节点锚点/标签牌 | 29 个工艺节点在三维中的落点 | 统一 billboard + 文本图集；仅可定位节点给实体锚点 |
| P2 | 乙烯/丙烯非石油来源幽灵节点 | MTO/PDH/NGL 并列展示 | 半透明/虚线风格，避免误导为实体装置 |
| P2 | 主要炼化装置低模（FCC、重整、加氢裂化、焦化、烷基化、异构化、脱沥青、脱蜡、蒸汽裂解、PDH、PE/PP、PTA/PET/纺丝） | 未来工艺定位扩展 | 仅在未来需要可定位时新增；本阶段不建 |

现有可复用资产：`assets/tower/tower.obj`（常压塔/减压塔）、`assets/hero/*`、`assets/underground/*`；产品侧当前没有可用模型，需按上表新增或先用程序化表示。

## 9. 未实现内容与限制

1. 原型是 SVG/DOM 高保真，不是 Three.js 场景；不执行相机飞行、射线拾取或 3D 高亮。
2. 定位按钮只演示将要调用的接口（toast 展示 `__l4.selectHotspot(...)`），不实际调用 L4/L5，也不修改其代码。
3. 未嵌入 `sandbox.html`；返回链接跳到现有 hash 路由，真正的 L5 内嵌与模式隔离留待后续阶段。
4. 替代路线的“适用说明”只展示路线摘要与替代标记，未逐条展开长文（数据里已有 summary，可按需展开）。
5. 节点卡“在当前路线中的作用”是按分支位置生成的通用说明，不是逐节点人工文案。
6. 未实现产品搜索、路线对比、导出图片、打印样式。
7. 未做移动端/窄屏验收（任务要求为 1366/1440/1920 三档桌面分辨率）；CSS 有 1500/1279/1100/900/560 断点，但小屏未逐项测试。
8. 未做完整无障碍审计：按钮/链接可 Tab、Esc 可关闭，但未验证屏幕阅读器与焦点陷阱。
9. 事实区只列 `source_verified` 事实；18 条 draft 不在节点卡逐条展开，只给计数，避免把待核验内容当定论。
10. 未做性能基准（节点/边规模小，首屏无长任务问题；数据校验在加载时同步执行）。

## 10. 验收对照

| 要求 | 结果 |
| --- | --- |
| 可运行、可点击、可切换状态 | 是；file:// 直接运行，三视图/筛选/抽屉/路线/节点卡均可用 |
| 产品全景 → 产品详情 → 复杂路线 → 工艺节点 → 返回 闭环 | 是（流程 A 实测通过） |
| 汽油多组分分支与汇合 | 是；5 分支共享上游 + 调合池汇合 + 尾链 |
| 航空煤油多路线与不可定位提示 | 是；两条路线可切换，加氢节点明确“无三维设备映射” |
| 石化延伸层级（石脑油→乙烯/丙烯→PE/PP→纤维） | 是；三泳道 + 非石油来源并列 |
| 真实设备/示意/知识节点区分 | 是；图例 + “真实设备”角标 + 不可定位说明 |
| 不遮挡章节树/AI 区域 | 是；右侧 300px 预留，抽屉宽度受限 |
| 三分辨率截图 | 是；18 张 |
| 数据来自阶段 1，不另造 | 是；只读 `ProductLineageData`，加载即校验 |
| 不修改 L4/L5/AI/服务端 | 是；本阶段仅新增 `web/products/prototype/` 与本文档 |

## 11. 结论

原型已能实际操作并验证主要交互状态：分类全景、产品详情、汽油复杂调合路线、航煤替代路线、工艺节点定位能力、石化延伸层级，形成了“全景 → 详情 → 路线 → 节点 → 返回”的完整闭环。下一步若进入正式接入，应按第 7 节的组件映射在 L5 探索模式内挂载 overlay，并保持 `challenge` 模式与既有任务判定不变；本阶段到此停止。
