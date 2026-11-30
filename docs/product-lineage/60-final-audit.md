# 石油产品谱系 · 独立质量审计（阶段 5）

- 审计日期：2026-11-30
- 审计角色：独立第三方审查（非本次功能开发者）
- 审计方式：只读代码审查 + 数据校验 + 真实浏览器运行 + 现有测试执行
- 环境：Windows / Node v22.20.0 / ego-browser（Chromium，视口 1264×805，CDP 模拟 1366×768、1440×900、1920×1080）
- 只读声明：本阶段未修改生产代码、未删除或跳过测试、未降低断言。仅新增本审计文档。

## 1. 结论摘要

| 等级 | 数量 | 说明 |
| --- | --- | --- |
| P0 | 0 | 未发现核心功能损坏、错误设备定位、状态损坏或关键兼容性失败 |
| P1 | 0 | 未发现必须阻断上线的主流程缺陷 |
| P2 | 2 | 定位后相机不聚焦；返回流程存在未复现的并发窗口 |
| P3 | 4 | 草稿产品展示、路线视图密集、装置标签偏小、返回上下文无 TTL |

**上线判断：功能层面具备上线条件（有条件）。** 需先完成知识内容的人工专业核验，并建议处理 P2-01（相机聚焦）与 P2-02（返回并发）后再面向公众全量发布；内部/评审环境可先行使用。

## 2. 产品知识与工艺图谱

### 2.1 已执行

- `node scienceagent/tools/validate-product-lineage.mjs` → 通过。
- 规模：23 来源 / 14 产品 / 29 工艺 / 86 事实 / 73 节点 / 87 边 / 20 路线。
- 图完整性脚本检查：无缺失边、无重复 `edgeId`、无自环、无环；路线引用的边全部存在；primary 路线不含 alternative 边；来源引用全部可解析。
- 产品分类：燃料产品、特种油品及副产品、石化原料、化工中间体、下游化工材料五类，分类与产品清单一致。
- 汽油：`r_gasoline_blend` 为 blend 路线，5 条分支汇入调合节点，替代分支（重整/异构化/烷基化/FCC）未被画成必经步骤。
- 柴油/航煤：各有加氢精制与加氢裂化两条路线，UI 中可切换（实测：柴油 2 条、航煤 2 条、汽油 1 条）。
- 下游材料未直接挂到常减压产物：聚乙烯/聚丙烯经乙烯/丙烯与聚合工艺连接；合成纤维经 PX→PTA、乙烯→EO→MEG→PET 链连接。

### 2.2 发现

- **AUD-03（P3）**：`polyethylene` 产品 `reviewStatus: 'draft'`，且 0 条 `source_verified` 事实，但仍作为 C 类“延伸展示”产品出现在索引中。抽屉徽标明确显示 `draft`，事实区显示“暂无已核验来源条目”，**不构成“未审核冒充 approved”**，但建议在产品卡上增加“草稿”提示。
- 18 条事实为 draft（其中 `polyethylene` 0/3 verified、`polypropylene` 1/3、`lube_base_oil` 2/4、`paraffin_wax` 3/4、`ethylene` 3/4），9 条工艺角色为 draft，1 条路线为 draft。UI 仅展示 `source_verified` 事实，透明处理正确。
- 知识正确性（馏分归属、加氢/裂化选择、调合组分比例、用途表述）无法由工程审计替代，**需要石油工艺专业人员逐条核验**（见 §8）。

## 3. 产品探索与知识挑战隔离

- 普通导航进入 L5：`mode='explore'`，`#pl5-ui` 可见，挑战 `.lvl` 不激活。
- 探索点击产品：运行时 hook `stage.setInteraction`，仅捕获 `{action:'inspect_product', name:'柴油', src:'explore'}`；`picked` 保持 `[]`；无 `select_product`。
- 挑战模式：`setMode('challenge')` 后 10 个挑战物品可见，点击一件后 `picked` 由 `[]` 变为 `[0]`，`mode='challenge'`。
- M5 完成条件（静态核对）：`mission.js` 要求 `picked.length > before` 且新增来源不是 `ai`/`tour`；探索不产生 `select_product`，隔离成立。
- 退出→重进：canvas、`#pl5-ui`、`product-lineage-explore` root 均保持 1 个实例，无重复注册。
- **未执行**：通过 Mission 任务面板真实完成一次 M5（见 61 矩阵 T09），不据此宣称 M5 端到端通过。

## 4. 三维场景与交互

- 实例计数：`canvas=1`、`#pl5-ui=1`、root `product-lineage-explore=1`、`#pl5-index=1`；退出重进后不变。
- UI 遮挡（实测矩形）：
  - 1366×768：`#viewport` 397,181,852×531；章节树 36,97,342×568；`.side` 1269,97,46×688；抽屉 409,402,420×297；索引 1061,320,180×380 → 抽屉与树、索引与 side 均无重叠；`scrollWidth=1351 ≤ 1366`。
  - 1440×900：viewport 417,181,919×626；抽屉 429,444,420×351；索引 1149,320,180×475 → 无重叠。
  - 1920×1080：viewport 444,149,1366×826；抽屉 456,500,420×463；索引 1622,288,180×675 → 无重叠。
- 产品切换：旧选中缩放/自发光复位由 `paintSelection()` 统一处理；路线切换重建 `RT` 节点。
- 标签：概览默认仅选中/悬停显示产品标签；装置标签仅在无产品选择时显示。
- **AUD-04（P3）**：1366 路线视图节点仍偏密，工艺/产品标签在缩放较小时互相贴近。
- **AUD-05（P3）**：装置区 3D 标签字号偏小，1366 下仅勉强可读。

## 5. L4 工艺定位

### 5.1 校验契约

- `locate.validate` 要求：产品存在 → 路线属于产品 → 工艺属于路线 DAG → 映射 `locatable && mappingStatus==='verified' && hasRealModel && l4Hotspot` → 设备在 `PETRO_REGISTRY`。
- 实测错误码：`product_not_found`、`route_not_in_product`、`process_not_in_route`、`no_device_mapping` 均按预期返回；合法请求 `ok=true`。

### 5.2 实际定位（汽油 → 常压蒸馏 → 常压塔）

- 操作：索引选汽油 → 抽屉“前往 04 炼化定位 常压塔”。
- 结果：`__l4active=true`、`__l4.loaded=true`、`__l4.selectedHotspot='atm'`、`sceneContext.levelId='l4'`、`.pl-lineage-return` 存在。
- 可观察结果：
  - `hotspotPoint('atm') = (766.9, 358.5)`，viewport 369..1165 × 181..712 → **在视口内**。
  - 热点 mesh：`scale=1.55`、`opacity=1`、父链可见 → **高亮生效**。
  - 相机位置 `[15, 10.8, 12]`，到设备距离约 24.81。
- **AUD-01（P2）**：定位未改变相机，设备在 L4 默认机位下偏小，1366 下左侧操作面板遮挡塔体约一半。定位语义（正确设备 + 高亮）满足验收，但“相机真正聚焦”不满足。

### 5.3 返回恢复

- 点击“返回产品谱系”后：`level='l5'`、`l5active=true`、`mode='explore'`；返回按钮移除。
- 业务状态：`{view:'route', productId:'gasoline', routeId:'r_gasoline_blend', nodeId:'n_p_atm_distillation', drawerOpen:true}` 全部恢复。
- 节点卡恢复：阶段 4 截图证据显示“常压蒸馏”节点卡可见；本次审计未在返回瞬间重新测量 `#pl5-node` 的 `display`（点击柴油后节点卡按设计隐藏），标记为 PARTIAL。

## 6. 现有功能回归

| 项 | 结果 | 证据 |
| --- | --- | --- |
| L4 场景加载 | PASS | `loaded=true` |
| L4 热点选择 | PASS | `selectHotspot('vacuum')` 后 `selectedHotspot='vacuum'` |
| L4 馏分选择 | PASS | `selectFraction(1)` 无异常 |
| 章节树组件 | PASS | `chapter-tree.test.mjs` 6/6 |
| L5 旧挑战 | PASS | 10 项可见，点击后 `picked=[0]` |
| M5 端到端 | **NOT RUN** | 未走 Mission 面板完成 |
| L1/L2/L3 | **NOT RUN** | 仅做 L4 程序化回归 |
| AI 问答/文案 | **NOT RUN** | 代码 diff 未触及 AI 模块，未做运行时回归 |

## 7. 代码质量与变更范围

新增：`web/product-lineage/{state.js,locate.js,l5-explore.js,lineage-ui.css,data/*}`、`tests/product-lineage-*.test.mjs`、docs 00–42。
修改：`web/levels/l5.js`（模式/locate 接线）、`web/levels/l4.js`（`selectedHotspot` getter、返回按钮挂载）、`web/mission.js`（M5 模式/来源守卫）、`web/ai-actions.js`、`web/journey.js`、`web/scene-context.js`、`web/sandbox.html`。

- 未发现无关文件修改、重复维护产品数据（原型与场景均读阶段 1 数据）、全局变量冲突（`__plLocate` 单一职责）。
- script 加载顺序正确（data/index → locate → l5-explore → levels）。
- **AUD-06（P3）**：返回上下文 `kepu.productLineage.locate.v1` 无 TTL；隔日打开可能显示过期返回按钮。
- **AUD-07（P3）**：`__l5` 未导出 `locateInRefining`，定位只能经抽屉按钮；不影响用户路径，但不利于自动化测试。
- **AUD-08（P3）**：`l5-explore.js` 已 1046 行，维护成本偏高。
- 异常处理：仅 `console.warn/error`，未吞掉关键失败（定位失败返回明确 code）。

## 8. 最终回答

1. **是否存在 P0**：否。
2. **是否存在 P1**：否（2 项 P2，4 项 P3）。
3. **实际执行**：数据校验、图完整性、39/39 单元测试、定位校验码、真实浏览器定位/返回/隔离/挑战选择、三分辨率布局测量、L4 程序化回归。
4. **未执行**：Mission 面板 M5 端到端、L1–L3 场景回归、AI 运行时回归、模型加载失败注入、1440/1920 截图（仅测量）。
5. **旧功能是否正常**：L4 热点/馏分与章节树正常；L5 旧挑战选择正常；M5 完成路径代码未破坏但未端到端复跑；L1–L3 与 AI 未执行，不能宣称全部正常。
6. **是否具备上线条件**：功能具备有条件上线；建议先修 P2-01（相机聚焦）与 P2-02（返回并发），并完成知识人工核验。
7. **需人工核验**：汽油调合组分与比例、柴油/航煤加氢路线取舍、馏分归属、产品用途与技术参数、替代路线（NGL/PDH/MTO）表述、18 条 draft 事实与 1 条 draft 路线。
