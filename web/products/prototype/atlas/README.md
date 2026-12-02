# 石油产品数字展厅 · 阶段 1 隔离原型

这是一个**与生产 L5 隔离**的高保真视觉原型。它验证七件石油产品的造型、展厅层级与三张工艺流程路线图的可读性，不接入 `web/levels/l5.js`、`web/levels/l4.js`、`web/immersion.js`，也不修改生产产品拾取、M5 或 `web/product-lineage/` 的业务逻辑。

> **定位：一次性原型，不同步、不合并。** 本目录的视觉实现（`js/materials.js`、`js/models.js`、`js/hall.js`）与生产 `web/product-lineage/product-visuals.js` 有意重复了约 1500 行同类几何/材质代码（约 25 个同名顶层函数）。原型只用于评审造型与构图，**没有单元测试，也不会跟着生产视觉代码演进**；任何进入生产的视觉改动必须落在 `product-visuals.js`，不要把这里的实现反向合并过去，也不要假设两边行为一致。原型页面同样不加载 `auth-guard.js`，只由自带的 `tools/preview-server.mjs` 在本机提供。

## 启动

生产开发服务器会拦截未登记页面（`server/protected-pages.json` 对 HTML fail-closed），因此原型自带一个只读静态预览服务器：

```powershell
cd scienceagent/web/products/prototype/atlas
node tools/preview-server.mjs
```

打开 <http://127.0.0.1:5180/products/prototype/atlas/>。

可用深链（便于截图和评审）：

- 展厅：`?view=hall`
- 产品详情：`?product=gasoline`（可为 `lpg`、`asphalt`、`paraffin_wax`、`petroleum_coke`、`ethylene`、`synthetic_fiber`）
- 路线图：`?view=gasoline`、`?view=propylene`、`?view=fiber`

`preview-server.mjs` 只监听 `127.0.0.1`（可用 `PORT` 覆盖），只提供 `atlas/`、`assets/` 与 `product-lineage/data/` 的 GET/HEAD 读取；不要把它当生产服务器部署。

## 目录

```
atlas/
  index.html                 页面骨架、脚本加载顺序
  atlas.css                  展厅、详情、路线图与响应式样式
  js/data-adapter.js         只读数据适配层（不复制工艺事实）
  js/materials.js            共享材质/纹理/几何缓存、铭牌生成
  js/models.js               七件产品的程序化模型与回退模型
  js/hall.js                 独立 Three.js 展厅、相机、拾取、选中态
  js/route-map.js            DOM/SVG 2.5D 路线图、泳道/折叠/节点聚焦
  js/app.js                  页面状态、详情、路线切换、深链
  tools/preview-server.mjs   隔离预览服务器（Node 内置模块，无新增依赖）
  screenshots/               1366/1440/1920 真实运行截图
```

## 数据来源与准入

所有产品、工艺、路线、事实均从既有模块读取：

- `web/product-lineage/data/products.js`
- `web/product-lineage/data/processes.js`
- `web/product-lineage/data/facts.js`
- `web/product-lineage/data/graph.js`
- `web/product-lineage/data/routes.js`
- `web/product-lineage/data/admission-rules.js`

`js/data-adapter.js` 只做字段映射、中文标签和展示排序，不改写事实。产品说明、路线按钮、核验事实、标准与待核验提示都带来源模块。产品详情优先展示 `reviewStatus` 为正式状态的逐条事实；没有正式事实时退回 `products.js` 的产品定义并明确说明“逐条事实尚未进入已核验状态”，不补写。

原型当前核验状态（运行时读取）：

| 页面 | 路线 | 准入展示 |
| --- | --- | --- |
| 汽油 | `r_gasoline_blend` 多组分调合 | `mixed`，含待核验环节：气体分馏、FCC 汽油加氢精制 |
| 液化石油气 | `r_lpg_refinery` / `r_lpg_ngl` | 两条 `formal` |
| 石油沥青 | `r_asphalt_solvent` | `formal` |
| 石蜡 | `r_paraffin_wax` | `formal` |
| 石油焦 | `r_petroleum_coke` | `formal` |
| 乙烯 | `r_ethylene_cracking` / `r_ethylene_mto` | 两条 `formal` |
| 聚酯纤维 | `r_polyester_fiber` 双原料汇合 | `mixed`，原因：EO、MEG 工艺为 `draft` |

三张重点路线图只呈现数据中存在的节点和关系：

- **汽油**：五条已准入调合支路 → 汽油调合池 → 汽油调合 → 汽油。不是“常压塔→汽油”的单线。
- **丙烯**：蒸汽裂解、FCC 副产、PDH、MTO 四泳道；FCC 的炼厂气回收为待核验，路线整体标注 mixed；PDH/MTO 的原料性质与炼厂内副产区分呈现。
- **聚酯纤维**：PX→PTA 与 石脑油→乙烯→EO→MEG 双原料汇合到 PET 缩聚，再经熔融纺丝到聚酯纤维。EO/MEG 待核验；数据中未单列的“拉伸/热定型”仅以“示意占位·待审核”的说明框出现，**不构造成图节点**。

## 七件展品

1. **汽油**：透明取样罐、琥珀色液体、液面与瓶盖；类别只出现在台座环和铭牌。
2. **液化石油气**：立式压力钢瓶，带阀门、护圈、压力表、焊缝与 LPG 标识。
3. **石油沥青**：钢托盘上的黑亮不规则块体，带流挂管、底部积料和湿润高光。
4. **石蜡**：乳白半透明蜡块、切片、蜡粒；半透明材质与边缘散射。
5. **石油焦**：多孔、破碎感的不规则炭质块体与细碎颗粒，低反光。
6. **乙烯**：C₂H₄ 球棍模型（平面 C=C、四个 H）与低温/带压容器并置。
7. **聚酯纤维**：长丝线轴、七股纤维束、织物样片与 PET 切片/碎片。

每件展品共用同一套低矮黑色台座、黄铜细环、编号铭牌、类别色细环与选中环；产品本体不染类别色。点击抬升 0.075、放大到 1.12、仅当前产品出现低强度光晕。

## 交互与实现

- 展厅：独立 renderer/scene/camera；自定义拖动环视（水平 ±0.34 rad，垂直限幅），滚轮缩放；**无自动旋转、无鼠标跟随相机**。
- 拖动与点击：`pointerdown → pointermove → pointerup`，移动超过 6px 或按住超过 700ms 即视为拖动；只有未超过阈值的 pointerup 才做射线拾取，因此拖动不会误触模型。
- DOM 控件：详情面板、底部展品索引、路线按钮、路线图节点和路线图控件都位于 3D canvas 之上，CSS 拦截 pointer 事件；路线图点击不会落入 3D 射线拾取。
- 详情：可从展品或底部索引打开；关闭后保留当前选中和场景；路线返回可以恢复到进入前的产品详情。
- 路线图：点击节点只突出当前节点和关联连线；再次点击空白清除；节点检查器展示上下游和完整名称/工艺说明；多路线页签和泳道折叠/展开；复杂图默认呈现主链结构，上游共用段在支路中重复出现并注明“仅表示取用同一物流”。
- 路线图文字均为 DOM，连线为 SVG；节点卡是 DOM 的轻量 2.5D 立体分层，不使用 canvas 文字。
- 长名称节点（减压瓦斯油、PET 等）在节点卡内使用短写并在 `title` 与检查器保留全称，避免小屏截断；不改写数据。

## 渲染、性能与资源所有权

- 复用项目自带的 `web/assets/three.browser.js`（REVISION 180），没有新增 Three.js 版本或构建系统，也没有新增运行时依赖。
- 模型以程序化几何为主，材质/几何/纹理集中在 `materials.js`，七件展品共享；展厅按需（dirty）渲染，无每帧对象创建，无实时物理。
- 选中光晕是单个可移动点光源与台座发光片的透明度变化，不做全屏 bloom。
- 资源所有权：`materials.js` 的共享材质、纹理、几何由材质库持有；`hall.dispose()` 释放 renderer、scene、DOM、展厅自建的材质库（含共享纹理）。如果材质库由外部传入，所有权仍属于调用方。`models.js` 的 `dispose(group)` 仅用于整组模型彻底销毁，不能对共享材质逐件调用。
- 实测（本原型页面，1440×900）：约 **107,230 triangles / 360 draw calls / 205 geometries / 20 textures / 28 programs**；页面空闲时不重绘。**这组数字只属于原型展厅**（七件展品 + 展厅建筑 + 三张路线图）；生产 L5 探索视图实测约 **20,444 triangles / 173 draw calls**，两者不可混用或互相引用。

## 截图

真实 headless Chrome（SwiftShader）从运行中的页面生成，非设计稿：

```
screenshots/
  01-hall-1366.png / 1440 / 1920
  02-detail-gasoline-1366.png / 1440 / 1920
  03-route-gasoline-1366.png / 1440 / 1920
  04-route-propylene-1366.png / 1440 / 1920
  05-route-fiber-1366.png / 1440 / 1920
```

对应尺寸为 1366×768、1440×900、1920×1080。截图使用的命令会显式设置 `--window-size=宽,高` 并为每次截图使用独立 Chrome profile；不要用 PowerShell 数组插值拼接这个参数（会被 Chrome 忽略并回退到 1920×1080）。

```powershell
$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
$out = "screenshots\01-hall-1440.png"
$profile = Join-Path $env:TEMP ("atlas-cap-" + [guid]::NewGuid().ToString("N"))
$sizeArg = '--window-size=1440,900'
& $chrome --headless=new --no-first-run --no-default-browser-check --hide-scrollbars `
  --user-data-dir="$profile" $sizeArg --force-device-scale-factor=1 `
  --screenshot="$out" --virtual-time-budget=6500 --enable-unsafe-swiftshader `
  "http://127.0.0.1:5180/products/prototype/atlas/?view=hall"
```

## 已知限制

- 原型只使用 pointer 拖动与滚轮缩放；没有双指捏合和移动端专属手势。
- 产品模型是程序化风格化模型，不追求照片级真实；玻璃、沥青、蜡等以材质和轮廓辨识，未做流体/热力/物理模拟。
- 非三张重点路线的产品使用通用路线图布局；它忠实读取已准入分支，但复杂天然分叉的排版精细度低于三张手工布局。
- 路线图的展开/折叠是设计层行为，不是数据关系；路线节点没有生产 L4 映射入口（阶段 2 才接入）。
- 生产开发服务器的 HTML 白名单会拦截该原型；必须使用 `tools/preview-server.mjs` 或由评审环境显式登记静态目录。没有修改生产白名单。
- 本原型没有 AI、后端接口、RAG、推荐或实时数据。

## 阶段 2 集成接口清单（仅建议，未实施）

1. **数据接口**：继续只读 `ProductLineageData` / `ProductLineageGraph` / `ProductLineageAdmission`；产品详情沿用 `productDetail` 的结构（产品、正式事实、待核验计数、可见路线、标准、来源）。
2. **模型工厂**：把 `AtlasModels.build(modelKey, lib)` 改为生产可注入的 `product-visuals.js`，按 `productId` 返回 `{group, height, radius, fallback}`；模型只作为视觉子节点，不能替换生产拾取代理和 `productId`。
3. **材质/几何所有权**：生产 L5 需要一个共享 `createLibrary(renderer)`，所有展品复用材质与几何；切换/销毁时只释放实例私有资源，材质库由 L5 生命周期统一释放。
4. **拾取**：保留现有 M5 产品拾取契约；原型只读 `onSelect(productId)`，不得把原型的点击阈值/相机逻辑写进生产 L5。
5. **路线视图**：`AtlasRouteMap.showGroup(groupKey)` / `showProduct(productId)` 可作为独立 DOM/SVG 覆盖层；路线图输出节点 `data-node` 可与 L4 映射表对接，但默认不提供 L4 跳转，阶段 2 再按正式 `deviceId/mappingId` 增加入口。
6. **准入**：生产接入时必须继续使用 `routeAdmission` 的 `formal/mixed/hidden`，draft 只能以“待核验”节点出现，不能进入正式数据视图；本原型的 `mixed` 徽标和待核验节点是这一约束的呈现样例。
7. **资源/路由登记**：若要在生产 dev server 打开评审页，需要显式登记 `products/prototype/atlas/`（或使用本目录的只读预览服务器）；这不是生产页面，不应进入正式路由表。

## 阶段边界

本目录仅用于阶段 1 评审；未接入生产 L5/L4，未修改生产产品拾取或 M5，未提交 commit/push。评审通过前不进入阶段 2。
