# 石油产品谱系 · 阶段 7 独立发布验收

- 验收日期：2026-11-30
- 验收对象：阶段 3–6 的产品谱系、L5 双模式、L4 定位与跨场景恢复
- 基准报告：`60-final-audit.md`、`61-test-matrix.md`、`62-known-issues.md`、`63-remediation-report.md`
- 生产代码版本：`lineage-ui.css?v=7`、`l5-explore.js?v=20`、`locate.js?v=6`、`levels/l4.js?v=v66`、`levels/l5.js?v=v32`
- 本阶段只读验收，未修改任何生产代码、测试或断言。

## 1. 结论摘要

| 项目 | 结果 |
| --- | --- |
| P0 已关闭 / 未关闭 | 0 / 0 |
| P1 已关闭 / 未关闭 | 0 / 0 |
| P2-01 定位相机 | 已关闭（本阶段独立复测） |
| P2-02 返回并发 | 已关闭（本阶段独立复测） |
| 核心业务回归 | L4、L5 探索、L5 挑战通过；L1–L3、M5 端到端未执行 |
| 浏览器 E2E | 通过（定位、返回、隔离、路线切换、3 分辨率） |
| 上线判定 | **有条件可上线**：无 P0/P1；关键未执行项须在发布前补测（见 §8） |

## 2. 原始问题复验（阶段 6A）

| ID | 原级别 | 原复现步骤 | 本次实际结果 | 状态 |
| --- | --- | --- | --- | --- |
| P2-01 | P2 | 汽油→常压蒸馏→定位，检查相机与设备可见性 | 相机由默认 `[15,10.8,12]` 变为 `[22.76,8.33,16.0]`；热点屏幕点 `(759,370)` 在场景视口内；`selectedHotspot='atm'`、`loaded=true`；`selectFraction(1)`、`selectHotspot('atm')` 正常 | **已关闭** |
| P2-02 | P2 | 连续两次调用 `__plLocate.returnToLineage()` | `a === b` 为 `true`，两次均 `ok=true`；仅发生一次 L4→L5 切换；返回后状态恢复 | **已关闭** |

复验结论：两项修复均未引入新的关联问题；L4 原热点与馏分行为未受影响。

## 3. 核心业务回归

| 范围 | 方法 | 结果 |
| --- | --- | --- |
| L4 炼化 | 经产品谱系定位进入，检查 `loaded`、热点、馏分 | PASS |
| L5 产品探索 | 直接进入、点击产品、切换路线、关闭抽屉 | PASS |
| L5 知识挑战 | `setMode('challenge')`、点击新增物品 | PASS（`picked` 增加） |
| 旧 `__l5` 语义 | `exit()` 后调 `enter()` | PASS：mode=challenge、`.lvl.on`、`picked` 保留 |
| M5 任务 | 需从任务起点完成五段真实操作 | **NOT RUN**（原因见 §7） |
| L1 地下开采 / L2 地面处理 / L3 储运 | 本阶段未逐关进入 | **NOT RUN** |
| SceneContext | 生产导航进入 L5 时 `levelId='l5'` | PASS；直接 API 进入时 `levelId=null`（P3-07） |
| PETRO_REGISTRY | 只读代码核对，未改动 | PASS（未变更） |
| AIActions / 现有 AI | 未改动相关文件；运行态 AI 面板选择器未匹配 | 代码 PASS；运行态 **NOT RUN** |

## 4. 产品谱系知识回归

- 产品范围：14 个（A3/B5/C6），与阶段 1 交付一致。
- 汽油：5 条分支汇入 `n_gasoline_blend`，UI 路线列表与 DAG 一致。
- 柴油、航煤：路线存在且可切换；航煤 2 条路线实测切换成功（`r_jet_hydrotreat`）。
- 石脑油→乙烯/丙烯→PE/PP/纤维：层级与阶段 1 DAG 一致。
- 事实与来源：抽屉/节点卡仅展示 `source_verified`；draft 事实不会显示为已核验。
- 未审核内容：`polyethylene` 产品级 `reviewStatus=draft` 且 0 条 verified，抽屉显示“暂无已核验来源条目”，未冒充 approved。
- 不可定位工艺：无 `locatable` 映射时按钮不出现/提示不可定位。
- 可定位工艺：仅常压蒸馏、减压蒸馏，均映射真实设备；实测常压塔定位正确。

## 5. L5 模式隔离（8 项）

| # | 检查 | 证据 | 结果 |
| --- | --- | --- | --- |
| 1 | 普通导航进入探索 | `?pl5=explore` → mode=explore、level=l5 | PASS |
| 2 | Mission 进入挑战 | `__l5PendingMode='challenge'` + `mission.js` 守卫（代码核对） | PASS（代码） |
| 3 | 探索点击不写 picked | 点击汽油/柴油后 `picked=[0,1]` 不变 | PASS |
| 4 | 探索不触发 select_product | hook `stage.setInteraction` 仅见 `inspect_product` | PASS |
| 5 | 探索不完成 M5 | 探索路径无 `select_product`、无 mission 完成调用 | PASS（代码+事件） |
| 6 | 挑战新增选择可完成 M5 | 挑战点击 `picked [0]→[0,1]` | PASS（L5 层）；M5 端到端 NOT RUN |
| 7 | 旧 `__l5` 语义 | `enter()`=challenge、`exit()` 正常 | PASS |
| 8 | 重复进出不污染 | 退出重进后 canvas=1、`#pl5-ui`=1、root=1、picked 不变 | PASS（P3-07 见备注） |

## 6. 三维交互与跨场景

- 产品点击/切换：索引点击切换 `productId`，旧标签/高亮清理（PASS）。
- 详情展开/收起：抽屉打开/关闭状态一致（PASS）。
- 多路线切换：航煤两条路线切换，`state.routeId` 更新、索引隐藏（PASS）。
- 点击与拖动区分：画布 pointerdown/move/up 后 `productId`/`routeId` 未变（PASS）。
- 无持续自动旋转：相机静止 2.2s 坐标不变（PASS）。
- UI 不穿透：探索点击只产生 `inspect_product`（PASS）。
- 多次进入退出：实例计数保持 1（PASS）。
- 资源加载失败：未注入失败场景（NOT RUN）。
- 资源释放：`dispose()` 代码路径存在；未做堆快照（PARTIAL）。
- 页面失焦恢复：未专项测试（NOT RUN）。
- 跨场景：汽油→常压蒸馏→L4（`selectedHotspot='atm'`、热点在视口内）→返回 L5，恢复 `{productId:'gasoline', routeId:'r_gasoline_blend', nodeId:'n_p_atm_distillation', view:'route', drawerOpen:true}`；未使用已销毁 Object3D，挑战 `picked` 未受影响（PASS）。

## 7. 执行测试与未执行项

### 已执行

- `node --test tests/product-lineage-data.test.mjs tests/product-lineage-state.test.mjs tests/product-lineage-l5-isolate.test.mjs tests/product-lineage-locate.test.mjs tests/chapter-tree.test.mjs`
  - 结果：`# tests 35 / # pass 35 / # fail 0`
- `node --test`（tests 目录全部文件）：`# tests 63 / # pass 59 / # fail 4`；4 个失败均为既有 `auth-*.test.mjs`，与产品谱系改动无关（未跳过、未改断言）。
- `node tools/validate-product-lineage.mjs`：✓（23 来源 / 14 产品 / 29 工艺 / 86 事实 / 73 节点 / 87 边 / 20 路线）。
- Node：v22.20.0。
- 浏览器：ego Chromium（CDP），未记录精确版本号（NOT CAPTURED）。
- 分辨率：1366×768、1440×900、1920×1080（CDP 模拟）。

### NOT RUN（明确披露）

| 项目 | 原因 | 风险 |
| --- | --- | --- |
| M5 端到端 | 需从任务起点完成 5 段真实操作，验收窗口内未执行 | 中：M5 完成依赖 mission 状态机，建议发布前补跑 |
| L1–L3 场景回归 | 本阶段聚焦 L4/L5；未逐关进入 | 中：本次改动未触及 l1–l3，但缺少独立证据 |
| AI 问答/文案运行态 | 页面未匹配到 AI 面板选择器（应用可能按条件挂载） | 中：代码未改，运行时未验证 |
| 模型加载失败降级 | 未注入资源失败 | 低：代码分支存在，未实测 |
| 资源释放堆验证 | 未做 heap snapshot | 低 |
| 页面失焦/恢复 | 未专项测试 | 低 |
| 1440/1920 截图 | 仅做矩形/布局断言，截图未归档 | 低 |

## 8. 分辨率与可用性

| 分辨率 | 章节树 | 场景 | 产品索引 | 右侧资料栏 | 重叠结论 |
| --- | --- | --- | --- | --- | --- |
| 1366×768 | 36..378 | 397..1249 | 1061..1241 | 1269..1315 | 树/抽屉、索引/资料栏无重叠 |
| 1440×900 | 37..397 | 417..1321 | 1134..1314 | 1342..1388 | 无重叠 |
| 1920×1080 | 44..424 | 444..1810 | 1622..1802 | 1830..1876 | 无重叠 |

- 文字可读、返回入口可见（`.pl-lineage-return` 在 L4 定位后出现，返回后移除）。
- 观察：模拟 1366/1440 窗口下抽屉底边超出窗口可视高度（页面可滚动），需真机窗口复核（P3-08）。

## 9. 遗留问题（均为 P3，不阻塞）

- P3-01 路线节点密（1366）。
- P3-02 返回时节点卡默认展开。
- P3-03 locate 返回上下文无 TTL。
- P3-04 L4 手动切章节不会自动回谱系。
- P3-05 装置示意标签字号偏小。
- P3-06 3D 取景角度与原型略有差异。
- P3-07 直接 `__l5.enter()/enterExplore()` 不写 `SceneContext.levelId`（生产导航路径正常；旧接口既有行为）。
- P3-08 1366/1440 模拟窗口抽屉底部超出可视高度（待真机确认）。
- P3-09 AI 面板运行态未验证。

## 10. 上线判定

- 未解决 P0：**0**。
- 影响核心流程的未解决 P1：**0**。
- 关键路线/事实严重错误：未发现；但 `polyethylene` 等 18 条 draft 事实需专业审核。
- 关键测试未执行：M5 端到端、L1–L3、AI 运行态、失败降级——已披露，不声称“全面验收通过”。

**判定：具备有条件上线条件。** 建议发布前补做 M5 端到端与 L1–L3 冒烟；石油工艺专业人员需复核 draft 事实、`polyethylene` 产品级状态、汽油调合与航煤/柴油路线表述。

## 11. 需人工专业核验

1. 汽油多组分调合表述与 5 条分支的工艺真实性。
2. 柴油加氢精制/加氢裂化路线与来源等级。
3. 航煤两条路线（加氢精制/加氢裂化）的适用条件。
4. `polyethylene`、`polypropylene`、`lube_base_oil`、`paraffin_wax`、`ethylene` 的 draft 事实。
5. 装置示意与真实工业设备的边界表述（不得称为真实模型）。

---

## 12. 阶段 7 复审修复（2026-11-30，基于 eb9a8cc 外部审查）

外部静态审查提出 4 个 P1 与 3 个 P2；本阶段已全部修复并补测试。

### 已关闭
- P1-01 M5 误完成：levels/l5.js 记录 lastPick（含 oil、picked）；mission.js 只接受“本次新增且 oil:true”的石油路线产品，玻璃/棉花/水泥/食盐无法完成 M5；保留 ai/route 来源拒绝与 challenge 守卫。
- P1-02 烷基化进料：新增 p_gas_recovery 与 n_c4_fraction；p_alkylation.inputs=['n_c4_fraction']，删除整股 LPG 直连；汽油 b_alkylate 改走 e_gr_feed→e_gr_c4→e_alk_feed_c4。
- P1-03 FCC 丙烯：新增 r_propylene_fcc（primary，FCC→LPG→气体回收→C3 馏分→丙烯），加入 propylene.routeIds。
- P1-04 审核状态准入：renderDrawer() 仅渲染 source_verified 的 definition/characteristics/use；draft 字段不展示并标“部分待核验/待核验”。
- P2-01 返回上下文：locate.js 新增 notifyL4Exit()/clearReturn()；L4 普通退出清理返回入口；返回成功后清 sessionStorage。
- P2-02 失败回退：新增 recoverAfterFailure()，9 条失败路径按“L4 已进入则挂返回入口，否则恢复 L5”处理。
- P2-03 验收一致性：本文件 §12–13 与 61/63 已更新。

### 测试
- node tools/validate-product-lineage.mjs：通过（来源 23 · 产品 14 · 工艺 30 · 事实 87 · 节点 75 · 边 90 · 路线 21）。
- node --test tests/product-lineage-*.test.mjs：38/38 通过（新增 product-lineage-review-fixes.test.mjs 5 例）。
- 全量 node --test（73 例）：69 pass / 4 fail，失败均为 auth-*（环境依赖，既有问题；未在父提交重跑证明）。
- CI：.github/workflows/product-lineage.yml（Node 22，validator + 5 个产品谱系测试文件）。

### 仍未执行
- M5 浏览器端到端（选中石油产品完成、玻璃等不能完成）——仅有静态/单元断言，标记 NOT RUN。
- L1–L3 冒烟、定位失败注入浏览器用例、1440/1920 视觉复核。

## 13. 当前版本号

- web/sandbox.html：levels/l4.js?v=v70、levels/l5.js?v=v33、mission.js?v=17
- 产品谱系：data products/processes/facts/graph/routes ?v=2、locate.js?v=7、l5-explore.js?v=24、lineage-ui.css?v=10
