# 石油产品谱系 · 测试矩阵（阶段 5）

- 执行日期：2026-11-30
- Node：v22.20.0
- 浏览器：ego-browser（Chromium，CDP 模拟视口）
- 页面：`http://127.0.0.1:8099/sandbox.html?pl5=explore#stage=4`
- 说明：本矩阵只记录实际执行结果；未执行项标记 NOT RUN，不推断通过。

## 1. 自动化测试

命令：

```powershell
node --test scienceagent\tests\product-lineage-data.test.mjs `
  scienceagent\tests\product-lineage-state.test.mjs `
  scienceagent\tests\product-lineage-locate.test.mjs `
  scienceagent\tests\product-lineage-l5-isolation.test.mjs `
  scienceagent\tests\chapter-tree.test.mjs
```

| 项 | 结果 |
| --- | --- |
| 用例总数 | 39 |
| PASS | 39 |
| FAIL | 0 |
| SKIP/TODO | 0 |
| 耗时 | 约 4.6s |

数据校验：

```powershell
node scienceagent\tools\validate-product-lineage.mjs
```

结果：通过（23 来源 / 14 产品 / 29 工艺 / 86 事实 / 73 节点 / 87 边 / 20 路线）。

## 2. 功能与运行时矩阵

| ID | 测试项 | 方式 | 预期 | 实际 | 结论 |
| --- | --- | --- | --- | --- | --- |
| T01 | 数据校验 | CLI | 全部引用合法 | ✓ | PASS |
| T02 | 图完整性 | 只读脚本 | 无缺失/重复/自环/环 | ✓ | PASS |
| T03 | 单元测试 | node --test | 39/39 | 39/39 | PASS |
| T04 | 定位校验码 | `__plLocate.validate` | 四类错误码 | 均按预期 | PASS |
| T05 | 可定位工艺实际定位 | 汽油→常压蒸馏→定位 | L4 + atm 高亮 | `__l4active=true`、`selectedHotspot='atm'` | PASS |
| T06 | 热点可观察性 | `hotspotPoint` + mesh | 视口内、高亮 | 点 (766.9,358.5) 在视口；scale 1.55、opacity 1 | PASS |
| T07 | 返回状态恢复 | 返回按钮 | 产品/路线/节点恢复 | `{view:'route',productId:'gasoline',routeId:'r_gasoline_blend',nodeId:'n_p_atm_distillation'}` | PASS |
| T08 | 探索点击隔离 | hook `stage.setInteraction` | 仅 inspect_product、picked 不变 | `inspect_product`，picked `[]` | PASS |
| T09 | 挑战选择 | 点击挑战物品 | picked 增加 | `[]→[0]` | PASS |
| T10 | M5 端到端 | Mission 面板 | complete | 未执行 | **NOT RUN** |
| T11 | 探索/挑战重复进出 | 退出再进 | 无重复实例 | canvas/ui/root 均 1 | PASS |
| T12 | 1366 布局 | DOM 矩形 | 无重叠/无横向溢出 | 抽屉/索引均不压树/side；scrollW 1351 | PASS |
| T13 | 1440 布局 | DOM 矩形 | 无重叠 | 抽屉 429,444；索引 1149,320 | PASS |
| T14 | 1920 布局 | DOM 矩形 | 无重叠 | 抽屉 456,500；索引 1622,288 | PASS |
| T15 | 1440/1920 截图 | 截图 | 3 张 | 仅 1366 截图，1440/1920 仅测量 | **NOT RUN** |
| T16 | L4 原热点/馏分 | 程序化 | 正常 | `selectHotspot('vacuum')`、`selectFraction(1)` 正常 | PASS |
| T17 | L1/L2/L3 回归 | 场景切换 | 正常 | 未执行 | **NOT RUN** |
| T18 | AI 问答/文案回归 | 运行时 | 未受影响 | 未执行（diff 未触及） | **NOT RUN** |
| T19 | 模型加载失败降级 | 注入失败 | `model_unavailable` | 仅单测覆盖，浏览器未注入 | **NOT RUN** |
| T20 | 返回瞬间节点卡 | DOM | `#pl5-node` 可见 | 阶段 4 截图可见；本次返回后已切产品，未测瞬间 | PARTIAL |
| T21 | 路线切换 | 抽屉路线按钮 | 汽油/柴油/航煤可切换 | 汽油 1、柴油 2、航煤 2 条路线 | PASS |

## 3. 未执行项及原因

| 项 | 原因 | 影响 |
| --- | --- | --- |
| M5 端到端 | 审计不进入 Mission 任务流，避免修改任务状态 | 只能依据代码条件与挑战选择实测，不能宣称 M5 全链路通过 |
| L1–L3 | 时间与只读原则，仅做 L4 回归 | 不能确认这三章零回归 |
| AI 运行时 | 未触发问答/文案生成 | 不能确认运行时无副作用 |
| 模型失败注入 | 需改网络/文件，超出只读 | 降级路径仅有单测 |
| 1440/1920 截图 | 仅做矩形测量 | 无大屏视觉证据 |

## 4. 证据文件

- 定位截图：`docs/product-lineage/30-screenshots/pl5-route-node-restored-1366x768.png`
- 探索截图：`docs/product-lineage/30-screenshots/pl5-explore-1366x768.png`
- 审计过程截图：`tmp-audit-l4.png`（L4 定位后，工作区临时文件）

---

## 5. 阶段 7 复审修复（2026-11-30）

外部审查 P1-01..04、P2-01/02 已修复；新增 product-lineage-review-fixes.test.mjs。测试矩阵更新为：产品谱系 **38/38 通过**；全量 73 例 69 pass / 4 fail（auth 环境依赖，既有）。仍 **NOT RUN**：M5 浏览器端到端（含“选玻璃不得完成”反例）、L1–L3 冒烟、定位失败注入 E2E、1440/1920 视觉复核；对应 CI 见 .github/workflows/product-lineage.yml。
