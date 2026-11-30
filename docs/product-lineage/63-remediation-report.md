# 63 · 修复报告（阶段 6B）

> 依据：`60-final-audit.md`、`61-test-matrix.md`、`62-known-issues.md`。
> 前提：审计结论为 **P0 = 0、P1 = 0**；本阶段按“影响核心流程”优先处理两项 P2，未扩大到 P3。
> 约束：未删除/跳过测试、未修改断言、未改 M5 语义、未改旧 `__l5` 接口、未新增 AI 能力、未编造设备映射。

## 1. 处理范围

| 原问题 ID | 原级别 | 状态 |
| --- | --- | --- |
| P2-01 定位后相机不聚焦 | P2 | 已修复 |
| P2-02 返回并发守卫失效 | P2 | 已修复 |
| P3-01 ~ P3-06 | P3 | 未修复（见 §5） |

---

## 2. P2-01 · 定位后相机不聚焦

**原问题**：点击“前往 04 炼化定位 常压塔”后，`selectedHotspot` 与热点高亮正确，但相机仍停在 L4 默认机位，用户看不到目标设备区域。

**根因**

1. `levels/l4.js` 的 `__l4.selectHotspot(id)` 只更新选中态与热点 UI，不移动相机；L4 也没有通用的 process/设备聚焦 API。
2. `fly(from, fromT, to, toT, dur)` 是纯 rAF 插值，没有完成回调，无法在定位流程中得知“相机已到位”。
3. `locate.js` 只校验 `selectedHotspot`，把“选中”误当作“可见”。

**修复方案（最小必要）**

- `levels/l4.js`
  - `fly(..., onDone)`：保留原签名兼容，新增可选完成回调；结束时清 `flyHandle` 并调用 `onDone`。
  - 新增 `focusHotspot(id, opts)`：取热点世界坐标，沿当前视线方向后退约 9.5 单位，`y` 限制在设备上方 2.4–6.0，`fly` 900ms 过渡；用户 `pointerdown`/`wheel` 立即取消并 `resolve(false)`。
  - `window.__l4` 增加 `focusHotspot`，不改变既有 `selectHotspot`/`selectFraction` 语义。
- `product-lineage/locate.js`
  - 定位流程在 `selectHotspot` 成功后调用 `__l4.focusHotspot(hotspot)`，返回值带 `focused`；相机未完成聚焦不视为定位失败（设备已选中），但结果会如实标记。

**修改文件 / 函数**

- `scienceagent/web/levels/l4.js`：`fly`、`focusHotspot`、`__l4.focusHotspot`。
- `scienceagent/web/product-lineage/locate.js`：`locate()` 聚焦调用与结果字段。

**修复前表现**：相机 `[15,10.8,12]`，到设备距离约 24.8；目标塔不在视野中心。

**修复后实测**（`?pl5=explore&cb=fix2#stage=4`，l4 `v66` / locate `v6`）

```
level = 'l4'
selectedHotspot = 'atm'
__l4.loaded = true
camera = [23.57, 10.8, -1.51]
distance(to hotspot) = 9.8
hotspotPoint('atm') = (767, 545)  // 在视口内
.pl-lineage-return 存在
```

**测试**：`node --test tests/product-lineage-locate.test.mjs` 9/9；相机聚焦需浏览器 E2E，已按上表记录（可复现）。

**未解决风险**

- 聚焦位置基于“当前视线方向后退”，不同入口角度下构图会有差异；1366 下设备可能偏画面右侧，属 P3 体验项。
- 用户拖拽取消聚焦已实现，但“取消后是否回退到原机位”未定义，当前保持用户拖拽后的机位。

---

## 3. P2-02 · 返回并发守卫失效

**原问题**：连续调用两次 `__plLocate.returnToLineage()` 返回两个不同 Promise；理论上第二次会重复触发场景切换。

**根因**

- 守卫写在 `if (!__l4active) return fail(...)` 之后。
- 第一次调用内 `__l4.exit()` 同步把 `__l4active` 置为 `false`，第二次调用在守卫之前就走了“场景未就绪”的早退分支，返回新的 `Promise.resolve(fail)`，而不是同一个进行中的 Promise。

**修复方案**

- `returnToLineage()` 第一行先判 `if (returning) return returning;`，再检查 `__l4active`；确保并发调用共享同一 Promise。

**修改文件 / 函数**

- `scienceagent/web/product-lineage/locate.js`：`returnToLineage`。

**修复前表现**：`a === b` → `false`，第二次返回失败码。

**修复后实测**

```
a === b        -> true
a.ok / b.ok    -> true / true
level          -> 'l5'
mode           -> 'explore'
getExploreState() -> {
  view: 'route', category: 'all',
  productId: 'gasoline',
  routeId: 'r_gasoline_blend',
  nodeId: 'n_p_atm_distillation',
  drawerOpen: true
}
picked         -> 1（未被探索流程改动）
```

**测试**：`node --test tests/product-lineage-locate.test.mjs` 9/9；并发重入用例已在 E2E 记录。

**未解决风险**

- 若用户在返回过渡中再次点击“返回产品谱系”，按钮已 `unmount`，只可能通过控制台并发调用；守卫已覆盖。
- 若返回后立即再次定位，`locate()` 的 `returning` 状态与 `current` 取消逻辑依赖场景稳定轮询，尚未加入“返回未完成时禁止定位”的显式互斥（P3）。

---

## 4. 回归证据

| 项 | 结果 | 证据 |
| --- | --- | --- |
| 定位进入 L4 | PASS | `level='l4'`、`selectedHotspot='atm'`、`loaded=true` |
| 相机聚焦 | PASS | 距离 24.8 → 9.8；热点屏幕点 (767,545) 在视口内 |
| L4 原热点/馏分 | PASS | `selectHotspot('atm')` 返回 `atm`；`selectFraction(1)` 正常调用 |
| 返回状态恢复 | PASS | `view=route`、product/route/node 全部恢复，节点卡可见 |
| 并发返回 | PASS | 两次调用同一 Promise，`same=true` |
| L5 探索/挑战隔离 | PASS | 探索 `picked` 不变；挑战点击 `[0] → [0,1]`，切回探索正常 |
| 重复进入 | PASS | 退出重进后 canvas/ui/root 各 1 个 |
| 测试套件（相关） | PASS 39/39 | 数据 11 + 状态 9 + 定位 9 + L5 隔离 4 + 章节树 6 |
| 测试套件（全量） | 59/63 | 4 个 auth 测试失败，与本功能无关（见 §5） |

复现命令（Node v22.20.0）：

```
cd scienceagent
node --test tests/product-lineage-data.test.mjs tests/product-lineage-state.test.mjs ^
  tests/product-lineage-locate.test.mjs tests/product-lineage-l5-isolation.test.mjs ^
  tests/chapter-tree.test.mjs
```

---

## 5. 未修复 / 不在本阶段范围

| ID | 内容 | 原因 |
| --- | --- | --- |
| P3-01 | 1366 下路线节点偏密 | 视觉优化，不影响定位与状态 |
| P3-02 | 返回时节点卡默认展开 | 体验项，保持现有默认 |
| P3-03 | locate 上下文无 TTL | 会话级键，刷新即失效；未做时间清理 |
| P3-04 | L4 手动切章节不自动回谱系 | 现有导航行为，未改 |
| P3-05 | 3D 装置标签字号偏小 | 视觉项 |
| P3-06 | 定位相机角度随入口变化 | 构图差异，非功能缺陷 |

**全量测试中的 4 个 auth 失败**：`auth-api`、`auth-cli`、`auth-pages`、`auth-store`。本次改动仅涉及 `web/levels/l4.js`、`web/levels/l5.js`、`web/product-lineage/locate.js`、`web/sandbox.html`，未触碰 auth 模块；失败在本阶段之前即存在（缺少运行环境/依赖），按“不删除、不跳过”原则原样保留，记录为 **unrelated / pre-existing**。

---

## 6. 上线判断

- 无未解决 P0，无未解决 P1。
- 两项 P2 已修复，并有浏览器 E2E 与单元测试证据。
- 是否存在阻塞上线项：**无**（以本报告范围为限）。
- 待独立回归验收：定位相机在 1440/1920 的构图、返回后节点卡在真实点击路径下的展开时机、auth 套件环境补齐后的全量 63/63。

## 7. 版本

- `sandbox.html`：`levels/l4.js?v=v66`、`product-lineage/locate.js?v=6`
- `scienceagent/web/product-lineage/l5-explore.js?v=20`、`lineage-ui.css?v=7`、`levels/l5.js?v=v32`

---

## 8. 阶段 7 复审修复（2026-11-30）

外部审查的 4 个 P1（M5 非石油产品误完成、烷基化 LPG 直连、FCC 丙烯缺路线、draft 字段无条件展示）与 2 个 P2（定位返回上下文、定位失败回退）均已在代码与数据层修复；P2-03 文档一致性问题由本节及 64-release-verification.md §12–13 更新。

- 产品谱系测试：38/38 通过（含新增 5 例复审反例/门控测试）。
- 数据校验：通过（工艺 30、事实 87、节点 75、边 90、路线 21）。
- 全量测试：73 例，69 pass / 4 fail（4 个 auth-* 为环境依赖既有失败）。
- 仍未执行：M5 浏览器端到端、L1–L3 冒烟、定位失败注入 E2E、1440/1920 视觉复核。
- CI：.github/workflows/product-lineage.yml 已加入。
- 当前版本：l4?v=v70、l5?v=v33、mission?v=17、locate?v=7、l5-explore?v=24、lineage-ui?v=10、data?v=2。
