# 03 · 炼化设备与产品工艺映射盘点

> 判定规则：**只承认“代码实际加载/绑定”或“关卡实际使用”的证据**。
> `registry.js` 的 `modelPath / modelNode / assetStatus / anchor` 只是元数据，全仓 grep 未发现加载器或定位代码消费，不能作为“有模型/可定位”的证据。
> 未运行页面，运行时表现标注“待验证”。

---

## 1. 分类口径

| 类别 | 含义 | 判定依据 |
|---|---|---|
| **A 真实设备模型** | 有独立 OBJ/GLB 资产，且被 `ObjLite.load(...)` 或总览加载器实际加载，网格可用 | 加载调用 + `userData.objectId` 绑定 |
| **B 注册对象 + 程序化示意** | registry 有 objectId，但关卡内是 `Box/Cylinder` 等几何体拼的示意，没有对应资产加载 | 关卡源码 |
| **C 热点/锚点，无独立模型** | 只有坐标/热点或字段，没有独立可交互模型 | 热点表/注册表 |
| **D 仅工艺知识** | 无三维对象、无热点、无可用模型 | 无加载、无 objectId |
| **E 未核实** | 静态无法确认，需运行时/资产清单验证 | — |

“是否可交互”指当前代码是否绑定了点击/悬停/选择逻辑；“是否有定位能力”指能否从工艺节点跳到一个**真实存在**的三维对象（或 L4 热点），不是“有字段”。

---

## 2. 总表：设备 / 对象

| 工艺/设备 | 现有 objectId | 模型资源 | 是否实际加载 | 是否可交互 | 是否有定位能力 | 结论 |
|---|---|---|---|---|---|---|
| 常压蒸馏塔 | `atmospheric_tower` | `assets/tower/tower.obj` + `.mtl`（3.8 MB；`tower.glb` 未使用） | **是**：L4 `ObjLite.load('assets/tower/tower.obj?v=08', …)`；总览 `loadRefineryUnit` 也加载 | 是：L4 热点 `atm`、馏分 `topgas/naphtha/kerosene/diesel`、剖视 | **L4 热点可定位**（`__l4.selectHotspot('atm')`）；`stage.enterDetail` 待验证（只查 `worldRoot`，关卡组不在其中） | **A**（炼化核心，唯一完整可定位设备之一） |
| 减压蒸馏塔 | `vacuum_tower` | 同一 `tower.obj`（网格 `Tower_Vacuum_Shell` 等） | **是**：与常压塔同一次加载 | 是：L4 热点 `vacuum`、馏分 `residue` | **L4 热点可定位**（`__l4.selectHotspot('vacuum')`）；`enterDetail` 待验证 | **A** |
| 加热炉 | `heater` | 同一 `tower.obj`（网格 `Heater`）；另有 `assets/hero/heater/heater.obj` 供总览 | **是**：L4 tower.obj 内包含；总览加载 hero heater | 是：L4 热点 `heater` | **L4 热点可定位**（`__l4.selectHotspot('heater')`） | **A** |
| 进料口（热点） | 无独立 objectId（指向 `atmospheric_tower`） | 无独立模型；热点坐标 `(-2, 5.8, 0)` | 否（仅热点几何） | 是：L4 热点 `feed` | **可定位到热点**，但对象仍是常压塔 | **C**（热点，无独立设备） |
| 三相分离器 | `three_phase_separator` | `assets/hero/separator/separator.obj`（8236 tri） | **是**：L2 `ObjLite.load('assets/separator/separator.obj?v=08')`；总览 `loadHeroAsset` | 是：L2 结构/分离/出口交互 | 总览可用 `stage.enterDetail`（`worldRoot` 内，待验证）；**L2 关卡内不可用** | **A**（有模型，但不在炼化链） |
| 固定顶罐 | `fixed_roof_tank` | registry 写 `assets/hero/floating_roof_tank/floating_roof_tank.obj`，但只有 `tank_shell` 网格 | 总览加载 hero 浮顶罐；**L3 不加载 OBJ**，罐体为程序化 | 是：L3 罐体交互 | 否（L3 程序化；`enterDetail` 对关卡组无效） | **B**（注册对象 + 关卡内示意） |
| 浮顶罐 | `floating_roof_tank` | 同上（`tank_shell`） | 总览加载；L3 程序化 | 是：L3 罐体/液位 | 否（同上） | **B**（总览有 hero 模型壳，关卡内示意） |
| 输送泵 | `transfer_pump` | **`modelPath: null`** | 否；L3 用 `Box/Cylinder/Torus` 拼泵并打 `userData.objectId='transfer_pump'` | 是：L3 启停 | 否（无模型、无热点） | **B**（只有程序化示意） |
| 井口 | `wellhead` | `assets/hero/wellhead/wellhead.obj`（3948 tri） | 总览 `loadHeroAsset`；L1 给程序化节点打 `userData.objectId='wellhead'` | 是：L1 井口构件 | 总览 `enterDetail` 待验证；L1 关卡内不可用 | **A/B 混合**（总览真实模型，关卡内程序化+objectId） |
| 抽油机 | `pumpjack` | `assets/hero/pumpjack/pumpjack.obj`（1208 tri） | **是**：总览 `loadAnimatedPumpjack` → `ObjLite.load` | 是：总览动画/点击 | 总览 `enterDetail` 待验证 | **A**（总览） |
| 油藏 | `reservoir` | `assets/underground/underground.obj` | **是**：L1 `ObjLite.load('assets/underground/underground.obj')` | 是：L1 储层构件 | 否（L1 关卡组不在 `worldRoot`；无热点） | **A**（模型在，定位层不支持） |
| 井筒 | `wellbore` | 同一 `underground.obj`（`well_casing/…`） | **是**：L1 同一次加载 | 是：L1 井筒构件 | 否（同上） | **A**（模型在，定位层不支持） |
| 地下岩层 | `underground_geology` | 同一 `underground.obj`（`geo_*`） | **是**：L1 | 是：L1 图层 | 否 | **A**（模型在，定位层不支持） |
| 加油机 | `fuel_dispenser` | **`modelPath: null`** | 否；未发现任何渲染/加载代码 | 否 | 否 | **D**（注册元数据，无三维对象） |
| 塑料瓶 | `plastic_bottle` | **`modelPath: null`** | 否；L5 只有“塑料制品”程序化方块/柱体 | L5 物品可点，但不是该模型 | 否 | **B/D**（有注册对象，无对应模型；L5 是泛化示意） |
| 纤维卷 | `fiber_spool` | **`modelPath: null`** | 否；L5 无“纤维”物品 | 否 | 否 | **D** |
| 润滑油罐 | `lubricant_can` | **`modelPath: null`** | 否；L5 无“润滑油”物品 | 否 | 否 | **D** |
| 沥青块 | `asphalt_slab` | **`modelPath: null`** | 否；L5 有“沥青”程序化方块/柱体 | L5 物品可点，但不是该模型 | 否 | **B/D** |
| 气回收总管 | 无 objectId（endpoint `gas_recovery_header`） | 无 | 否 | `interactive:false` | 否 | **D** |
| 火炬 | 无 objectId（endpoint `flare_stack`） | 无 | 否 | `interactive:false` | 否 | **D** |
| 采出水处理 | 无 objectId（endpoint `produced_water_treatment`） | 无 | 否 | `interactive:false` | 否 | **D** |

> 说明：`fuel_dispenser` 在 registry 的 `assetStatus:'reuse'`、`capabilities:['select','product']`、`interaction:['select','assignProduct']` 都只是描述性字段；`reuse` 不等于有模型，且全仓未发现消费点。

---

## 3. 总表：工艺 / 产品（无三维或未核实）

| 工艺/产品 | 现有 objectId | 模型资源 | 是否实际加载 | 是否可交互 | 是否有定位能力 | 结论 |
|---|---|---|---|---|---|---|
| 原油 | — | 无 | 否 | 否 | 否 | **D** |
| 脱盐 | — | 无 | 否 | 否 | 否 | **D** |
| 常压蒸馏 | `atmospheric_tower`（设备级） | tower.obj | 是（L4） | 是（热点/馏分） | L4 热点 | **A**（工艺=设备） |
| 减压蒸馏 | `vacuum_tower` | tower.obj | 是（L4） | 是（热点/馏分） | L4 热点 | **A** |
| 塔顶油气 | — | 无 | 否 | 否 | 否 | **D**（L4 馏分 `topgas` 只是高亮） |
| 石脑油 | — | 无 | 否 | 否 | 否 | **D**（L4 馏分 `naphtha` 只是高亮） |
| 煤油 | — | 无 | 否 | 否 | 否 | **D**（L4 馏分 `kerosene`） |
| 柴油 | — | 无 | 否 | 否 | 否 | **D**（L4 馏分 `diesel`） |
| 常压渣油 | — | 无 | 否 | 否 | 否 | **D**（L4 馏分 `residue`） |
| 减压瓦斯油 | — | 无 | 否 | 否 | 否 | **D** |
| 减压渣油 | — | 无 | 否 | 否 | 否 | **D** |
| 催化裂化 | — | 无 | 否 | 否 | 否 | **D** |
| 催化重整 | — | 无 | 否 | 否 | 否 | **D** |
| 加氢处理/加氢裂化 | — | 无 | 否 | 否 | 否 | **D** |
| 延迟焦化 | — | 无 | 否 | 否 | 否 | **D** |
| 产品调合 | — | 无 | 否 | 否 | 否 | **D** |
| 润滑油精制/调合 | — | 无 | 否 | 否 | 否 | **D** |
| 石蜡成型 | — | 无 | 否 | 否 | 否 | **D** |
| 沥青改质 | — | 无 | 否 | 否 | 否 | **D** |
| LPG | — | 无 | 否 | 否 | 否 | **D** |
| 航空煤油 | — | 无 | 否 | 否 | 否 | **D**（L5 物品 2 是程序化示意） |
| 汽油 | — | 无 | 否 | L5 物品 0 可点 | 否 | **B/D**（L5 程序化物品） |
| 柴油 | — | 无 | 否 | L5 物品 1 可点 | 否 | **B/D**（同上） |
| 沥青 | — | 无 | 否 | L5 物品 3 可点 | 否 | **B/D** |
| 塑料制品 | — | 无 | 否 | L5 物品 4 可点 | 否 | **B/D** |
| 石蜡 | — | 无 | 否 | L5 物品 5 可点 | 否 | **B/D** |
| 硫磺/氢气/芳烃 | — | 无 | 否 | 否 | 否 | **D** |
| 催化裂化装置/重整装置/加氢装置（若做三维） | — | 无 | 否 | 否 | 否 | **E**（需新增资产，当前未核实任何资源） |

---

## 4. 与 L4 热点/馏分的对应关系

| L4 热点 id | 坐标 | 指向 objectId | 对应工艺节点（建议） | 可定位 |
|---|---|---|---|---|
| `atm` | `(0, 8.4, 0)` | `atmospheric_tower` | 常压蒸馏 | 是（`__l4.selectHotspot('atm')`） |
| `vacuum` | `(3.5, 6.2, 0)` | `vacuum_tower` | 减压蒸馏 | 是 |
| `heater` | `(-3.3, 4.2, 0)` | `heater` | 加热炉 | 是 |
| `feed` | `(-2, 5.8, 0)` | `atmospheric_tower` | 进料/脱盐后原油 | 热点可定位，但对象是常压塔 |

| L4 馏分 key | y | target objectId | 建议对应节点 | 备注 |
|---|---|---|---|---|
| `topgas` | 12.4 | `atmospheric_tower` | 塔顶油气 → LPG | 无独立模型 |
| `naphtha` | 9.66 | `atmospheric_tower` | 石脑油 → 重整/汽油 | 无独立模型 |
| `kerosene` | 8.46 | `atmospheric_tower` | 煤油 → 航空煤油 | 无独立模型 |
| `diesel` | 7.27 | `atmospheric_tower` | 柴油 | 无独立模型 |
| `residue` | 3.2 | `vacuum_tower` | 常压渣油 → 减压蒸馏 | 无独立模型 |

---

## 5. 定位能力矩阵（真实可用性）

| 定位方式 | 适用范围 | 当前是否可用 | 证据/限制 |
|---|---|---|---|
| `__l4.selectHotspot(id)` | L4 四个热点 | **可用** | `l4.js` 定义；命中后 `setContextObject` + `deviceState.select` |
| `__l4.selectFraction(key)` | L4 五个馏分 | **可用**（只切上下文/高亮） | 不移动相机 |
| `__l4.hotspotPoint(id)` | 热点 UI 对齐 | **可用** | 投影到屏幕 |
| `__stage.enterDetail(objectId)` | 总览 `worldRoot` 内、有 `userData.objectId` 的对象 | **对总览部分对象可能可用；对 L4/L5 关卡不可用** | 只遍历 `worldRoot`；关卡 `G` 直接挂 `baseScene`；L4 详情组无 `userData.objectId`；待运行验证 |
| `__stage.showDevice(objectId)` | 任意 `DEVICE_INFO` 对象 | **只显示设备卡 + 切环节，不移动关卡相机** | `selectStage(info.stage, true, objectId)` |
| `__stage.focusZone(zoneId)` | 6 个 zone | **可用** | 用 `registry.cameras` 反算 orbit |
| `registry.anchor` | — | **不可用** | 无消费方（仅 `tower.js` 2D fallback 读同名 anchor，且不是 registry 字段） |
| `tower.meta.json` anchors | — | **不可用** | 仅 `tower.js:213-215` 的 2D fallback 读取；主沉浸式不读 |

---

## 6. 模型资源盘点

### 6.1 已有资产（实际文件）

| 资产 | 文件 | 规模/三角面 | 使用位置 | 对应设备 |
|---|---|---|---|---|
| 常减压装置 | `assets/tower/tower.obj` + `tower.mtl` + `tower.meta.json` + `tower.glb` | 3.8 MB | L4；总览 `loadRefineryUnit`（scale 0.46） | `atmospheric_tower`、`vacuum_tower`、`heater` |
| 三相分离器 | `assets/hero/separator/separator.obj` + `.mtl` | 8236 tri | L2；总览 | `three_phase_separator` |
| 抽油机 | `assets/hero/pumpjack/pumpjack.obj` + `.mtl` | 1208 tri | 总览 | `pumpjack` |
| 井口 | `assets/hero/wellhead/wellhead.obj` + `.mtl` | 3948 tri | 总览 | `wellhead` |
| 浮顶罐 | `assets/hero/floating_roof_tank/floating_roof_tank.obj` + `.mtl` | 6976 tri | 总览 | `floating_roof_tank`（`fixed_roof_tank` 复用同一 `tank_shell`） |
| 加热炉（hero） | `assets/hero/heater/heater.obj` + `.mtl` | 1492 tri | 总览 | `heater` |
| 地下 | `assets/underground/underground.obj` | — | L1 | `underground_geology`、`reservoir`、`wellbore` |
| 分离器（旧） | `assets/separator/separator.obj` | — | L2 | `three_phase_separator` |

> `assets/hero/index.json` 明确标注 “Teaching-grade medium detail; not an engineering model.”，含 budget 与 anchors；这些 anchors 在 hero 资产内，不等于主场景的定位 API。

### 6.2 缺失资产

| 需要的对象 | 用途 | 现状 |
|---|---|---|
| 加油机 | `fuel_dispenser` 真实模型/产品区 | 无文件；`modelPath:null` |
| 塑料瓶/塑料件 | `plastic_bottle` | 无文件；`modelPath:null` |
| 纤维卷 | `fiber_spool` | 无文件；无 L5 物品 |
| 润滑油罐 | `lubricant_can` | 无文件；无 L5 物品 |
| 沥青块 | `asphalt_slab` | 无文件；L5 只有泛化“沥青”几何 |
| 催化裂化/重整/加氢/焦化/调合装置 | 工艺 DAG 三维节点（若要做） | 无任何文件；`assets/models/` 仅 `.gitkeep` |
| 产品谱系分类区域/标识 | 三维分类区域 | 可用程序化几何 + `__lvlLabel`，无需新资产 |

---

## 7. 哪些工艺具备真实定位条件（可用于谱系）

### 7.1 可定位（真实模型 + L4 热点）

1. **常压蒸馏** → `atmospheric_tower` → 热点 `atm`；
2. **减压蒸馏** → `vacuum_tower` → 热点 `vacuum`；
3. **加热炉** → `heater` → 热点 `heater`；
4. **进料/脱盐后原油** → 热点 `feed`（复用常压塔）。

限制：

- 只能在 **L4 内**或进入 L4 后定位；L5 内需要先退出/切换；
- 不移动关卡相机（只高亮 + 上下文）；
- 不能定位到“催化裂化/重整/加氢”等没有设备的节点；
- 不能用三相分离器、储罐、抽油机冒充炼化工艺节点。

### 7.2 只可展示说明

- 常压渣油 → 减压渣油 → 沥青/焦化；
- 石脑油 → 重整 → 汽油调合；
- 减压瓦斯油 → 催化裂化 → 汽油调合；
- 煤油 → 航空煤油；
- 柴油 → 调合；
- 润滑油精制/调合、石蜡成型、沥青改质；
- LPG、硫磺、氢气、芳烃等副产物/中间品。

### 7.3 应标注“示意/非工程模型”

- 所有 L5 产品物品（程序化几何）；
- L3 的储罐/泵（程序化，非资产模型）；
- 总览 hero 资产（教学级，非工程模型，`index.json` 自述）。

---

## 8. 结论与建议

1. **谱系三维节点应以程序化几何为主**（与 L5 一致），仅在常压塔/减压塔/加热炉处复用 L4 的真实模型与热点做“定位入口”。
2. **不要把 registry 的元数据当资产**：`fuel_dispenser` 等 5 个产品 `modelPath:null`，`assets/models/` 为空；任何“产品有模型”的说法都不成立。
3. **不要为缺失工艺伪造热点**：DAG 中无设备节点用 `modelStatus:'none'` + 文字面板；这是诚实且可维护的做法。
4. **定位适配层只做三级**（hotspot / device-card / none）；`enterDetail` 不纳入 L4/L5 方案，除非运行时验证其能作用于关卡对象。
5. **若产品需要真实模型**：先补 `assets/models/` 清单（资产、来源、许可、三角面预算、锚点），再在 `lineage-scene` 中按 `modelPath` 加载；否则继续程序化。
6. **模型资源补充优先级**：加油机（L5 产品区最相关）→ 塑料瓶/润滑油罐/纤维卷/沥青块（产品节点）→ 催化裂化/重整/加氢（工艺节点，可选）。
