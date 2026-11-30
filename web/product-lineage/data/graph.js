/* 石油产品谱系 · 完整关系图（DAG）
 * 节点类型：feedstock | fraction | process | intermediate | blend | product。
 * 边关系：feed（进料）| produces（产出）| split（分流）| blend_component（调合组分）|
 *         treatment（精制/处理）| alternative（替代来源路线）。
 * 说明：本图是完整关系图；UI 的“某条路线”只是它的视图，不得为了 UI 简化而删改本图。
 */
(function (global) {
  'use strict';

  var MATERIAL_NODES = [
    /* 原料/边界输入 */
    { nodeId: 'n_crude_oil', label: '原油', nodeType: 'feedstock' },
    { nodeId: 'n_natural_gas_liquids', label: '天然气凝液（NGL）', nodeType: 'feedstock' },
    { nodeId: 'n_methanol', label: '甲醇（煤/天然气基）', nodeType: 'feedstock' },
    { nodeId: 'n_propane_feed', label: '外购丙烷', nodeType: 'feedstock' },
    { nodeId: 'n_px', label: '对二甲苯（PX）', nodeType: 'feedstock' },

    /* 馏分 */
    { nodeId: 'n_naphtha', label: '石脑油', nodeType: 'fraction', productId: 'naphtha' },
    { nodeId: 'n_light_naphtha', label: '轻石脑油', nodeType: 'fraction' },
    { nodeId: 'n_kerosene', label: '煤油馏分', nodeType: 'fraction' },
    { nodeId: 'n_diesel_fraction', label: '柴油馏分', nodeType: 'fraction' },
    { nodeId: 'n_atm_residue', label: '常压渣油', nodeType: 'fraction' },
    { nodeId: 'n_vgo', label: '减压瓦斯油（VGO）', nodeType: 'fraction' },
    { nodeId: 'n_vac_distillate', label: '减压馏分油', nodeType: 'fraction' },
    { nodeId: 'n_vac_residue', label: '减压渣油', nodeType: 'fraction' },

    /* 中间体 / 调合组分 */
    { nodeId: 'n_reformate', label: '重整生成油', nodeType: 'intermediate' },
    { nodeId: 'n_isomerate', label: '异构化油', nodeType: 'intermediate' },
    { nodeId: 'n_alkylate', label: '烷基化油', nodeType: 'intermediate' },
    { nodeId: 'n_fcc_naphtha', label: 'FCC 汽油', nodeType: 'intermediate' },
    { nodeId: 'n_treated_fcc_naphtha', label: '精制 FCC 汽油', nodeType: 'intermediate' },
    { nodeId: 'n_lco', label: '轻循环油（LCO）', nodeType: 'intermediate' },
    { nodeId: 'n_gasoline_blend', label: '汽油调合池', nodeType: 'blend' },
    { nodeId: 'n_coker_gas_oil', label: '焦化瓦斯油', nodeType: 'intermediate' },
    { nodeId: 'n_deasphalted_oil', label: '脱沥青油', nodeType: 'intermediate' },
    { nodeId: 'n_raffinate', label: '精制油（raffinate）', nodeType: 'intermediate' },
    { nodeId: 'n_dewaxed_oil', label: '脱蜡油', nodeType: 'intermediate' },
    { nodeId: 'n_slack_wax', label: '含油蜡膏（slack wax）', nodeType: 'intermediate' },
    { nodeId: 'n_c3_fraction', label: 'C3 馏分', nodeType: 'intermediate' },
    { nodeId: 'n_c4_fraction', label: 'C4 馏分（异丁烷/丁烯）', nodeType: 'intermediate' },
    { nodeId: 'n_propane', label: '丙烷', nodeType: 'intermediate' },
    { nodeId: 'n_eo', label: '环氧乙烷（EO）', nodeType: 'intermediate' },
    { nodeId: 'n_meg', label: '乙二醇（MEG）', nodeType: 'intermediate' },
    { nodeId: 'n_pta', label: '精对苯二甲酸（PTA）', nodeType: 'intermediate' },
    { nodeId: 'n_pet', label: '聚对苯二甲酸乙二醇酯（PET）', nodeType: 'intermediate' },

    /* 产品 */
    { nodeId: 'n_gasoline', label: '汽油', nodeType: 'product', productId: 'gasoline' },
    { nodeId: 'n_diesel', label: '柴油', nodeType: 'product', productId: 'diesel' },
    { nodeId: 'n_jet_fuel', label: '航空煤油（3号喷气燃料）', nodeType: 'product', productId: 'jet_fuel' },
    { nodeId: 'n_lpg', label: '液化石油气（LPG）', nodeType: 'product', productId: 'lpg' },
    { nodeId: 'n_lube_base_oil', label: '润滑油基础油', nodeType: 'product', productId: 'lube_base_oil' },
    { nodeId: 'n_asphalt', label: '石油沥青', nodeType: 'product', productId: 'asphalt' },
    { nodeId: 'n_paraffin_wax', label: '石蜡', nodeType: 'product', productId: 'paraffin_wax' },
    { nodeId: 'n_petroleum_coke', label: '石油焦', nodeType: 'product', productId: 'petroleum_coke' },
    { nodeId: 'n_ethylene', label: '乙烯', nodeType: 'product', productId: 'ethylene' },
    { nodeId: 'n_propylene', label: '丙烯', nodeType: 'product', productId: 'propylene' },
    { nodeId: 'n_polyethylene', label: '聚乙烯', nodeType: 'product', productId: 'polyethylene' },
    { nodeId: 'n_polypropylene', label: '聚丙烯', nodeType: 'product', productId: 'polypropylene' },
    { nodeId: 'n_synthetic_fiber', label: '聚酯纤维', nodeType: 'product', productId: 'synthetic_fiber' }
  ];

  /* 工艺节点由 processes.js 派生，保证 processId/nodeId 一致。 */
  var PROCESS_NODES = [];
  if (global.ProductLineageProcesses && global.ProductLineageProcesses.all) {
    PROCESS_NODES = global.ProductLineageProcesses.all.map(function (p) {
      return {
        nodeId: p.nodeId,
        label: p.name,
        nodeType: 'process',
        processId: p.processId
      };
    });
  }

  var NODES = MATERIAL_NODES.concat(PROCESS_NODES);

  /* [edgeId, from, to, relation, note] */
  var EDGE_ROWS = [
    /* 常压蒸馏 */
    ['e_atm_feed', 'n_crude_oil', 'n_p_atm_distillation', 'feed'],
    ['e_atm_naphtha', 'n_p_atm_distillation', 'n_naphtha', 'produces'],
    ['e_atm_light_naphtha', 'n_p_atm_distillation', 'n_light_naphtha', 'produces'],
    ['e_atm_kerosene', 'n_p_atm_distillation', 'n_kerosene', 'produces'],
    ['e_atm_diesel', 'n_p_atm_distillation', 'n_diesel_fraction', 'produces'],
    ['e_atm_residue', 'n_p_atm_distillation', 'n_atm_residue', 'produces'],

    /* 减压蒸馏 */
    ['e_vac_feed', 'n_atm_residue', 'n_p_vacuum_distillation', 'feed'],
    ['e_vac_vgo', 'n_p_vacuum_distillation', 'n_vgo', 'produces'],
    ['e_vac_distillate', 'n_p_vacuum_distillation', 'n_vac_distillate', 'produces'],
    ['e_vac_residue', 'n_p_vacuum_distillation', 'n_vac_residue', 'produces'],

    /* 煤油加氢/脱硫醇 */
    ['e_hdtk_feed', 'n_kerosene', 'n_p_hydrotreating_kerosene', 'feed'],
    ['e_hdtk_out', 'n_p_hydrotreating_kerosene', 'n_jet_fuel', 'produces'],

    /* 柴油加氢精制（直馏柴油 + LCO 两路进料） */
    ['e_hdtd_feed_diesel', 'n_diesel_fraction', 'n_p_hydrotreating_diesel', 'feed'],
    ['e_hdtd_feed_lco', 'n_lco', 'n_p_hydrotreating_diesel', 'feed'],
    ['e_hdtd_out', 'n_p_hydrotreating_diesel', 'n_diesel', 'produces'],

    /* FCC 汽油加氢精制 */
    ['e_hdtn_feed', 'n_fcc_naphtha', 'n_p_hydrotreating_naphtha', 'treatment'],
    ['e_hdtn_out', 'n_p_hydrotreating_naphtha', 'n_treated_fcc_naphtha', 'produces'],

    /* 加氢裂化（VGO / 焦化瓦斯油 / 脱沥青油多路进料） */
    ['e_hc_feed_vgo', 'n_vgo', 'n_p_hydrocracking', 'feed'],
    ['e_hc_feed_cgo', 'n_coker_gas_oil', 'n_p_hydrocracking', 'feed'],
    ['e_hc_feed_dao', 'n_deasphalted_oil', 'n_p_hydrocracking', 'feed'],
    ['e_hc_jet', 'n_p_hydrocracking', 'n_jet_fuel', 'produces'],
    ['e_hc_diesel', 'n_p_hydrocracking', 'n_diesel', 'produces'],
    ['e_hc_naphtha', 'n_p_hydrocracking', 'n_naphtha', 'produces'],

    /* 催化裂化 */
    ['e_fcc_feed_vgo', 'n_vgo', 'n_p_fcc', 'feed'],
    ['e_fcc_feed_cgo', 'n_coker_gas_oil', 'n_p_fcc', 'feed'],
    ['e_fcc_naphtha', 'n_p_fcc', 'n_fcc_naphtha', 'produces'],
    ['e_fcc_lco', 'n_p_fcc', 'n_lco', 'produces'],
    ['e_fcc_lpg', 'n_p_fcc', 'n_lpg', 'produces'],

    /* 催化重整 */
    ['e_ref_feed', 'n_naphtha', 'n_p_catalytic_reforming', 'feed'],
    ['e_ref_out', 'n_p_catalytic_reforming', 'n_reformate', 'produces'],

    /* 轻石脑油异构化 */
    ['e_isom_feed', 'n_light_naphtha', 'n_p_isomerization', 'feed'],
    ['e_isom_out', 'n_p_isomerization', 'n_isomerate', 'produces'],

    /* 炼厂气回收/气体分馏：FCC LPG → C3 馏分、C4 馏分 */
    ['e_gr_feed', 'n_lpg', 'n_p_gas_recovery', 'feed'],
    ['e_gr_c3', 'n_p_gas_recovery', 'n_c3_fraction', 'produces'],
    ['e_gr_c4', 'n_p_gas_recovery', 'n_c4_fraction', 'produces'],

    /* 烷基化：C4 馏分（异丁烷+丁烯） */
    ['e_alk_feed_c4', 'n_c4_fraction', 'n_p_alkylation', 'feed'],
    ['e_alk_out', 'n_p_alkylation', 'n_alkylate', 'produces'],

    /* 延迟焦化 */
    ['e_coke_feed', 'n_vac_residue', 'n_p_delayed_coking', 'feed'],
    ['e_coke_out', 'n_p_delayed_coking', 'n_petroleum_coke', 'produces'],
    ['e_coke_gasoil', 'n_p_delayed_coking', 'n_coker_gas_oil', 'produces'],
    ['e_coke_lpg', 'n_p_delayed_coking', 'n_lpg', 'produces'],

    /* 溶剂脱沥青 */
    ['e_da_feed', 'n_vac_residue', 'n_p_solvent_deasphalting', 'feed'],
    ['e_da_asphalt', 'n_p_solvent_deasphalting', 'n_asphalt', 'produces'],
    ['e_da_dao', 'n_p_solvent_deasphalting', 'n_deasphalted_oil', 'produces'],

    /* 溶剂精制 */
    ['e_ext_feed', 'n_vac_distillate', 'n_p_solvent_extraction', 'feed'],
    ['e_ext_out', 'n_p_solvent_extraction', 'n_raffinate', 'produces'],

    /* 溶剂脱蜡 */
    ['e_dw_feed', 'n_raffinate', 'n_p_solvent_dewaxing', 'feed'],
    ['e_dw_oil', 'n_p_solvent_dewaxing', 'n_dewaxed_oil', 'produces'],
    ['e_dw_wax', 'n_p_solvent_dewaxing', 'n_slack_wax', 'produces'],

    /* 蜡脱油 */
    ['e_deoil_feed', 'n_slack_wax', 'n_p_deoiling', 'feed'],
    ['e_deoil_out', 'n_p_deoiling', 'n_paraffin_wax', 'produces'],

    /* 补充精制 */
    ['e_hf_feed', 'n_dewaxed_oil', 'n_p_hydrofinishing', 'feed'],
    ['e_hf_out', 'n_p_hydrofinishing', 'n_lube_base_oil', 'produces'],

    /* 汽油调合：多组分汇合到调合池，再经调合工艺产出成品汽油 */
    ['e_blend_naphtha', 'n_naphtha', 'n_gasoline_blend', 'blend_component'],
    ['e_blend_reformate', 'n_reformate', 'n_gasoline_blend', 'blend_component'],
    ['e_blend_isomerate', 'n_isomerate', 'n_gasoline_blend', 'blend_component'],
    ['e_blend_alkylate', 'n_alkylate', 'n_gasoline_blend', 'blend_component'],
    ['e_blend_fcc', 'n_treated_fcc_naphtha', 'n_gasoline_blend', 'blend_component'],
    ['e_blend_feed', 'n_gasoline_blend', 'n_p_blending_gasoline', 'feed'],
    ['e_blend_out', 'n_p_blending_gasoline', 'n_gasoline', 'produces'],

    /* 蒸汽裂解 */
    ['e_crack_feed', 'n_naphtha', 'n_p_steam_cracking', 'feed'],
    ['e_crack_c2', 'n_p_steam_cracking', 'n_ethylene', 'produces'],
    ['e_crack_c3', 'n_p_steam_cracking', 'n_c3_fraction', 'produces'],

    /* C3 分离 */
    ['e_c3_feed', 'n_c3_fraction', 'n_p_c3_splitter', 'feed'],
    ['e_c3_propylene', 'n_p_c3_splitter', 'n_propylene', 'produces'],
    ['e_c3_propane', 'n_p_c3_splitter', 'n_propane', 'produces'],

    /* NGL 分馏：非炼厂 LPG 路线 */
    ['e_ngl_alt', 'n_natural_gas_liquids', 'n_p_ngl_fractionation', 'alternative'],
    ['e_ngl_lpg', 'n_p_ngl_fractionation', 'n_lpg', 'produces'],
    ['e_ngl_propane', 'n_p_ngl_fractionation', 'n_propane', 'produces'],

    /* 丙烷脱氢：丙烷（分离/外购）→ 丙烯 */
    ['e_pdh_feed', 'n_propane', 'n_p_pdh', 'feed'],
    ['e_pdh_alt', 'n_propane_feed', 'n_p_pdh', 'alternative'],
    ['e_pdh_out', 'n_p_pdh', 'n_propylene', 'produces'],

    /* 甲醇制烯烃：非石油路线 */
    ['e_mto_alt', 'n_methanol', 'n_p_mto', 'alternative'],
    ['e_mto_c2', 'n_p_mto', 'n_ethylene', 'produces'],
    ['e_mto_c3', 'n_p_mto', 'n_propylene', 'produces'],

    /* 聚合 */
    ['e_pe_feed', 'n_ethylene', 'n_p_pe_polymerization', 'feed'],
    ['e_pe_out', 'n_p_pe_polymerization', 'n_polyethylene', 'produces'],
    ['e_pp_feed', 'n_propylene', 'n_p_pp_polymerization', 'feed'],
    ['e_pp_out', 'n_p_pp_polymerization', 'n_polypropylene', 'produces'],

    /* PET 链：PX→PTA；乙烯→EO→MEG；PTA+MEG→PET→纤维 */
    ['e_pta_feed', 'n_px', 'n_p_pta_production', 'feed'],
    ['e_pta_out', 'n_p_pta_production', 'n_pta', 'produces'],
    ['e_eo_feed', 'n_ethylene', 'n_p_ethylene_oxide', 'feed'],
    ['e_eo_out', 'n_p_ethylene_oxide', 'n_eo', 'produces'],
    ['e_meg_feed', 'n_eo', 'n_p_meg_synthesis', 'feed'],
    ['e_meg_out', 'n_p_meg_synthesis', 'n_meg', 'produces'],
    ['e_pet_feed_pta', 'n_pta', 'n_p_pet_polycondensation', 'feed'],
    ['e_pet_feed_meg', 'n_meg', 'n_p_pet_polycondensation', 'feed'],
    ['e_pet_out', 'n_p_pet_polycondensation', 'n_pet', 'produces'],
    ['e_spin_feed', 'n_pet', 'n_p_melt_spinning', 'feed'],
    ['e_spin_out', 'n_p_melt_spinning', 'n_synthetic_fiber', 'produces']
  ];

  var EDGES = EDGE_ROWS.map(function (row) {
    return {
      edgeId: row[0],
      from: row[1],
      to: row[2],
      relation: row[3],
      note: row[4] || ''
    };
  });

  var nodeById = {};
  NODES.forEach(function (n) { nodeById[n.nodeId] = n; });
  var edgeById = {};
  EDGES.forEach(function (e) { edgeById[e.edgeId] = e; });

  global.ProductLineageGraph = {
    version: 1,
    nodeTypes: ['feedstock', 'fraction', 'process', 'intermediate', 'blend', 'product'],
    relations: ['feed', 'produces', 'split', 'blend_component', 'treatment', 'alternative'],
    nodes: NODES,
    edges: EDGES,
    nodeById: nodeById,
    edgeById: edgeById,
    nodesOfType: function (type) {
      return NODES.filter(function (n) { return n.nodeType === type; });
    },
    outEdges: function (nodeId) {
      return EDGES.filter(function (e) { return e.from === nodeId; });
    },
    inEdges: function (nodeId) {
      return EDGES.filter(function (e) { return e.to === nodeId; });
    }
  };
})(window);
