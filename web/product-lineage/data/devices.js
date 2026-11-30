/* 石油产品谱系 · 工艺—三维设备映射（阶段 1）
 *
 * 依据阶段 0 的 PETRO_REGISTRY 与各关卡真实加载行为：
 *   - 唯一“真实模型 + L4 热点定位”的设备是常压塔、减压塔（同一 tower.obj，按 mesh 名拆分）；
 *   - 加热炉有真实模型与 L4 热点，但它不是本数据里的独立工艺节点，只能作为常压/减压装置的辅助设备；
 *   - 其他工艺没有对应的可定位三维设备，一律 mappingStatus='none'，不得用无关设备代替。
 *
 * 定位接口以阶段 0 实测为准：
 *   - stage.enterDetail(objectId) 只遍历 worldRoot（industry-sandbox），L4 关卡内的设备分组不在其中，返回 false；
 *   - L4 关卡内实际可用的是 __l4.hotspotPoint(id) 与 __l4.selectHotspot(id)（热点 id：atm/vacuum/heater/feed）；
 *   - 总览页可用 stage.showDevice(objectId)（只是切环节 + 设备卡），不是 L4 内部定位。
 */
(function (global) {
  'use strict';

  var TOWER_OBJ = 'assets/tower/tower.obj';

  function none(processId, note) {
    return {
      mappingId: 'dm_' + processId,
      processId: processId,
      deviceId: null,
      deviceLabel: null,
      modelPath: null,
      hasRealModel: false,
      representation: 'none',
      locatable: false,
      locator: null,
      l4Hotspot: null,
      mappingStatus: 'none',
      note: note || '阶段 0 设备清单中没有与该工艺对应的可定位三维设备；本阶段只保留知识关系，不做设备定位。'
    };
  }

  var MAPPINGS = [
    {
      mappingId: 'dm_p_atm_distillation',
      processId: 'p_atm_distillation',
      deviceId: 'atmospheric_tower',
      deviceLabel: '常压塔',
      modelPath: TOWER_OBJ,
      hasRealModel: true,
      representation: 'real',
      locatable: true,
      locator: '__l4.hotspotPoint("atm") / __l4.selectHotspot("atm")',
      l4Hotspot: 'atm',
      mappingStatus: 'verified',
      note: 'L4 常压塔热点（0,8.4,0）；tower.obj 中 Tower_Atmospheric_* 按 mesh 名拆分并绑定 detail 表示。'
    },
    {
      mappingId: 'dm_p_vacuum_distillation',
      processId: 'p_vacuum_distillation',
      deviceId: 'vacuum_tower',
      deviceLabel: '减压塔',
      modelPath: TOWER_OBJ,
      hasRealModel: true,
      representation: 'real',
      locatable: true,
      locator: '__l4.hotspotPoint("vacuum") / __l4.selectHotspot("vacuum")',
      l4Hotspot: 'vacuum',
      mappingStatus: 'verified',
      note: 'L4 减压塔热点（3.5,6.2,0）；tower.obj 中 Tower_Vacuum_* 按 mesh 名拆分并绑定 detail 表示。'
    },
    none('p_hydrotreating_kerosene'),
    none('p_hydrotreating_diesel'),
    none('p_hydrotreating_naphtha'),
    none('p_hydrocracking'),
    none('p_fcc', 'L4 装置模型包含 FCC 相关管线/设备几何，但没有独立的 FCC 热点与设备绑定，不能作为可定位设备。'),
    none('p_catalytic_reforming'),
    none('p_isomerization'),
    none('p_alkylation', '烷基化装置与气体分馏装置在 L4 装置群中没有独立热点；仅以工艺与流股关系表达。'),
    none('p_gas_recovery', '炼厂气回收与气体分馏在 L4 装置群中没有独立三维设备与热点；仅以工艺节点和 C3/C4 流股关系表达。'),
    none('p_delayed_coking'),
    none('p_solvent_deasphalting'),
    none('p_solvent_extraction'),
    none('p_solvent_dewaxing'),
    none('p_deoiling'),
    none('p_hydrofinishing'),
    none('p_blending_gasoline', 'L5 有产品调合池的示意节点，但没有与调合工艺绑定的可定位三维设备。'),
    none('p_steam_cracking'),
    none('p_c3_splitter'),
    none('p_ngl_fractionation'),
    none('p_pdh'),
    none('p_mto'),
    none('p_pe_polymerization'),
    none('p_pp_polymerization'),
    none('p_ethylene_oxide'),
    none('p_meg_synthesis'),
    none('p_pta_production'),
    none('p_pet_polycondensation'),
    none('p_melt_spinning')
  ];

  /* 设备索引：即使不是某个工艺的独立节点，也记录真实设备能力，供后续 UI 与定位适配层使用。 */
  var DEVICES = [
    {
      deviceId: 'atmospheric_tower',
      label: '常压塔',
      zoneId: 'refining',
      objectId: 'atmospheric_tower',
      modelPath: TOWER_OBJ,
      hasRealModel: true,
      representation: 'real',
      l4Hotspot: 'atm',
      locatableInLevel: true,
      locator: '__l4.hotspotPoint("atm") / __l4.selectHotspot("atm")',
      ownerProcessIds: ['p_atm_distillation'],
      auxiliaryProcessIds: [],
      mappingStatus: 'verified'
    },
    {
      deviceId: 'vacuum_tower',
      label: '减压塔',
      zoneId: 'refining',
      objectId: 'vacuum_tower',
      modelPath: TOWER_OBJ,
      hasRealModel: true,
      representation: 'real',
      l4Hotspot: 'vacuum',
      locatableInLevel: true,
      locator: '__l4.hotspotPoint("vacuum") / __l4.selectHotspot("vacuum")',
      ownerProcessIds: ['p_vacuum_distillation'],
      auxiliaryProcessIds: [],
      mappingStatus: 'verified'
    },
    {
      deviceId: 'heater',
      label: '加热炉',
      zoneId: 'refining',
      objectId: 'heater',
      modelPath: TOWER_OBJ,
      hasRealModel: true,
      representation: 'real',
      l4Hotspot: 'heater',
      locatableInLevel: true,
      locator: '__l4.hotspotPoint("heater") / __l4.selectHotspot("heater")',
      ownerProcessIds: [],
      auxiliaryProcessIds: ['p_atm_distillation', 'p_vacuum_distillation'],
      mappingStatus: 'visual_only',
      note: '加热炉是真实模型且有 L4 热点，但在本数据中没有独立的“加热炉工艺”节点；它作为常压/减压蒸馏的辅助设备出现，不能冒充裂化、重整等工艺的定位对象。'
    }
  ];

  var byProcess = {};
  MAPPINGS.forEach(function (m) { byProcess[m.processId] = m; });

  var devicesById = {};
  DEVICES.forEach(function (d) { devicesById[d.deviceId] = d; });

  global.ProductLineageDevices = {
    version: 1,
    mappingStatuses: ['verified', 'partial', 'visual_only', 'none'],
    all: MAPPINGS,
    devices: DEVICES,
    byProcess: byProcess,
    byDevice: devicesById,
    get: function (processId) { return byProcess[processId] || null; },
    device: function (deviceId) { return devicesById[deviceId] || null; },
    locatableProcessIds: function () {
      return MAPPINGS.filter(function (m) { return m.locatable; }).map(function (m) { return m.processId; });
    }
  };
})(window);
