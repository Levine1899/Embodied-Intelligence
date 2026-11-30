/* 石油产品谱系 · 典型路线视图（阶段 1）
 *
 * 路线是“完整 DAG 关系图”的一种产品视角，不是图本身。
 * 一条路线用 branches + mergeNode + tailEdges 表达真实的分支与汇合：
 *   - 每条 branch 是一条连续的边链，从上游原料/馏分出发；
 *   - 多条 branch 在 mergeNode 汇合（调合池、多路进料工艺等）；
 *   - tailEdges 是从 mergeNode 继续到产品的公共尾链。
 * 线性路线只有一条 branch，mergeNode/tailEdges 为空。
 *
 * 边 id 必须引用 graph.js 中已定义的 EDGES；validate.js 会校验连通性与终点。
 */
(function (global) {
  'use strict';

  var ROUTES = [
    /* ===== A 类：完整体验产品 ===== */
    {
      routeId: 'r_gasoline_blend',
      productId: 'gasoline',
      name: '汽油调合路线（多组分）',
      kind: 'blend',
      summary: '汽油不是由某一台装置直接产出，而是直馏石脑油、重整生成油、异构化油、烷基化油与经加氢处理的 FCC 石脑油按辛烷值/蒸气压等指标调合得到。',
      branches: [
        {
          branchId: 'b_straight_run_naphtha',
          label: '直馏石脑油',
          edges: ['e_atm_feed', 'e_atm_naphtha', 'e_blend_naphtha']
        },
        {
          branchId: 'b_reformate',
          label: '催化重整生成油',
          edges: ['e_atm_feed', 'e_atm_naphtha', 'e_ref_feed', 'e_ref_out', 'e_blend_reformate']
        },
        {
          branchId: 'b_isomerate',
          label: '轻石脑油异构化油',
          edges: ['e_atm_feed', 'e_atm_light_naphtha', 'e_isom_feed', 'e_isom_out', 'e_blend_isomerate']
        },
        {
          branchId: 'b_alkylate',
          label: '烷基化油',
          edges: ['e_atm_feed', 'e_atm_residue', 'e_vac_feed', 'e_vac_vgo', 'e_fcc_feed_vgo', 'e_fcc_lpg', 'e_gr_feed', 'e_gr_c4', 'e_alk_feed_c4', 'e_alk_out', 'e_blend_alkylate']
        },
        {
          branchId: 'b_fcc_naphtha',
          label: 'FCC 石脑油（经加氢处理）',
          edges: ['e_atm_feed', 'e_atm_residue', 'e_vac_feed', 'e_vac_vgo', 'e_fcc_feed_vgo', 'e_fcc_naphtha', 'e_hdtn_feed', 'e_hdtn_out', 'e_blend_fcc']
        }
      ],
      mergeNode: 'n_gasoline_blend',
      tailEdges: ['e_blend_feed', 'e_blend_out'],
      branchPoints: [
        { nodeId: 'n_gasoline_blend', type: 'merge', note: '五路调合组分汇入汽油调合池，再经调合工艺得到汽油产品。' }
      ],
      reviewStatus: 'source_verified',
      notes: '调合比例与辛烷值/蒸气压为非线性关系，路线视图只表达组分来源与汇合关系，不代表固定配方。'
    },
    {
      routeId: 'r_diesel_hydrotreat',
      productId: 'diesel',
      name: '柴油馏分加氢精制路线',
      kind: 'primary',
      summary: '常压蒸馏切出的柴油馏分经加氢精制脱硫、改善稳定性后得到车用柴油。',
      branches: [
        { branchId: 'main', label: '常压柴油馏分', edges: ['e_atm_feed', 'e_atm_diesel', 'e_hdtd_feed_diesel', 'e_hdtd_out'] }
      ],
      mergeNode: null,
      tailEdges: [],
      reviewStatus: 'source_verified'
    },
    {
      routeId: 'r_diesel_hydrocracking',
      productId: 'diesel',
      name: '加氢裂化柴油路线',
      kind: 'primary',
      summary: '减压瓦斯油经加氢裂化生产低硫柴油，同时联产航煤与石脑油。',
      branches: [
        { branchId: 'main', label: 'VGO 加氢裂化', edges: ['e_atm_feed', 'e_atm_residue', 'e_vac_feed', 'e_vac_vgo', 'e_hc_feed_vgo', 'e_hc_diesel'] }
      ],
      mergeNode: null,
      tailEdges: [],
      reviewStatus: 'source_verified'
    },
    {
      routeId: 'r_jet_hydrotreat',
      productId: 'jet_fuel',
      name: '喷气燃料加氢精制路线',
      kind: 'primary',
      summary: '常压蒸馏切出的煤油馏分经加氢精制（脱硫醇/脱硫）得到喷气燃料。',
      branches: [
        { branchId: 'main', label: '常压煤油馏分', edges: ['e_atm_feed', 'e_atm_kerosene', 'e_hdtk_feed', 'e_hdtk_out'] }
      ],
      mergeNode: null,
      tailEdges: [],
      reviewStatus: 'source_verified'
    },
    {
      routeId: 'r_jet_hydrocracking',
      productId: 'jet_fuel',
      name: '加氢裂化喷气燃料路线',
      kind: 'primary',
      summary: '减压瓦斯油经加氢裂化生产喷气燃料，是航煤的重要来源之一。',
      branches: [
        { branchId: 'main', label: 'VGO 加氢裂化', edges: ['e_atm_feed', 'e_atm_residue', 'e_vac_feed', 'e_vac_vgo', 'e_hc_feed_vgo', 'e_hc_jet'] }
      ],
      mergeNode: null,
      tailEdges: [],
      reviewStatus: 'source_verified'
    },

    /* ===== B 类：基础体验产品 ===== */
    {
      routeId: 'r_lpg_refinery',
      productId: 'lpg',
      name: '炼厂副产 LPG 路线',
      kind: 'primary',
      summary: '催化裂化与延迟焦化等装置副产气体经分离得到液化石油气。',
      branches: [
        {
          branchId: 'b_fcc_lpg',
          label: '催化裂化副产气',
          edges: ['e_atm_feed', 'e_atm_residue', 'e_vac_feed', 'e_vac_vgo', 'e_fcc_feed_vgo', 'e_fcc_lpg']
        },
        {
          branchId: 'b_coking_lpg',
          label: '延迟焦化副产气',
          edges: ['e_atm_feed', 'e_atm_residue', 'e_vac_feed', 'e_vac_residue', 'e_coke_feed', 'e_coke_lpg']
        }
      ],
      mergeNode: 'n_lpg',
      tailEdges: [],
      branchPoints: [
        { nodeId: 'n_lpg', type: 'merge', note: '两套装置副产气分别分离后汇入 LPG 产品。' }
      ],
      reviewStatus: 'source_verified'
    },
    {
      routeId: 'r_lpg_ngl',
      productId: 'lpg',
      name: '天然气液（NGL）分离路线',
      kind: 'alternative',
      summary: '天然气液经分馏也可得到 LPG，与炼厂副产路线并行，不是炼厂的串联步骤。',
      branches: [
        { branchId: 'main', label: 'NGL 分馏', edges: ['e_ngl_alt', 'e_ngl_lpg'] }
      ],
      mergeNode: null,
      tailEdges: [],
      reviewStatus: 'source_verified'
    },
    {
      routeId: 'r_lube_solvent',
      productId: 'lube_base_oil',
      name: '溶剂精制—脱蜡—加氢补充精制路线',
      kind: 'primary',
      summary: '减压馏分油经溶剂精制、溶剂脱蜡与加氢补充精制得到润滑油基础油。',
      branches: [
        {
          branchId: 'main',
          label: '减压馏分油',
          edges: ['e_atm_feed', 'e_atm_residue', 'e_vac_feed', 'e_vac_distillate', 'e_ext_feed', 'e_ext_out', 'e_dw_feed', 'e_dw_oil', 'e_hf_feed', 'e_hf_out']
        }
      ],
      mergeNode: null,
      tailEdges: [],
      reviewStatus: 'source_verified'
    },
    {
      routeId: 'r_asphalt_solvent',
      productId: 'asphalt',
      name: '溶剂脱沥青路线',
      kind: 'primary',
      summary: '减压渣油经溶剂脱沥青得到脱沥青油与沥青组分，沥青可作为道路沥青或改质原料。',
      branches: [
        {
          branchId: 'main',
          label: '减压渣油',
          edges: ['e_atm_feed', 'e_atm_residue', 'e_vac_feed', 'e_vac_residue', 'e_da_feed', 'e_da_asphalt']
        }
      ],
      mergeNode: null,
      tailEdges: [],
      reviewStatus: 'source_verified',
      notes: '工业上道路沥青也常由减压渣油经氧化/调合等路线生产，本路线只表达溶剂脱沥青这一有来源支持的工艺关系。'
    },
    {
      routeId: 'r_paraffin_wax',
      productId: 'paraffin_wax',
      name: '减压馏分油脱蜡—脱油路线',
      kind: 'primary',
      summary: '减压馏分油经溶剂精制、溶剂脱蜡得到蜡膏，再脱油（必要时加氢精制）得到石蜡。',
      branches: [
        {
          branchId: 'main',
          label: '减压馏分油蜡膏',
          edges: ['e_atm_feed', 'e_atm_residue', 'e_vac_feed', 'e_vac_distillate', 'e_ext_feed', 'e_ext_out', 'e_dw_feed', 'e_dw_wax', 'e_deoil_feed', 'e_deoil_out']
        }
      ],
      mergeNode: null,
      tailEdges: [],
      reviewStatus: 'source_verified'
    },
    {
      routeId: 'r_petroleum_coke',
      productId: 'petroleum_coke',
      name: '延迟焦化路线',
      kind: 'primary',
      summary: '减压渣油经延迟焦化得到石油焦，并副产焦化气与焦化瓦斯油。',
      branches: [
        {
          branchId: 'main',
          label: '减压渣油',
          edges: ['e_atm_feed', 'e_atm_residue', 'e_vac_feed', 'e_vac_residue', 'e_coke_feed', 'e_coke_out']
        }
      ],
      mergeNode: null,
      tailEdges: [],
      reviewStatus: 'source_verified'
    },

    /* ===== C 类：石化延伸展示 ===== */
    {
      routeId: 'r_naphtha',
      productId: 'naphtha',
      name: '石脑油馏分路线',
      kind: 'primary',
      summary: '石脑油是常压蒸馏得到的轻质馏分，既是汽油调合组分，也是蒸汽裂解与催化重整的原料。',
      branches: [
        { branchId: 'main', label: '常压石脑油馏分', edges: ['e_atm_feed', 'e_atm_naphtha'] }
      ],
      mergeNode: null,
      tailEdges: [],
      reviewStatus: 'source_verified'
    },
    {
      routeId: 'r_ethylene_cracking',
      productId: 'ethylene',
      name: '石脑油蒸汽裂解制乙烯路线',
      kind: 'primary',
      summary: '石脑油在蒸汽裂解装置中裂解，经分离得到乙烯；同时联产丙烯、C4 等。',
      branches: [
        { branchId: 'main', label: '石脑油蒸汽裂解', edges: ['e_atm_feed', 'e_atm_naphtha', 'e_crack_feed', 'e_crack_c2'] }
      ],
      mergeNode: null,
      tailEdges: [],
      reviewStatus: 'source_verified'
    },
    {
      routeId: 'r_ethylene_mto',
      productId: 'ethylene',
      name: '甲醇制烯烃（MTO）路线',
      kind: 'alternative',
      summary: '以甲醇为原料经 MTO 生产乙烯（可联产丙烯），是石油路线之外的补充来源，不是石油炼厂的串联步骤。',
      branches: [
        { branchId: 'main', label: '甲醇制乙烯', edges: ['e_mto_alt', 'e_mto_c2'] }
      ],
      mergeNode: null,
      tailEdges: [],
      reviewStatus: 'source_verified'
    },
    {
      routeId: 'r_propylene_cracking',
      productId: 'propylene',
      name: '蒸汽裂解副产丙烯路线',
      kind: 'primary',
      summary: '石脑油蒸汽裂解联产 C3 馏分，经 C3 分离得到丙烯。',
      branches: [
        {
          branchId: 'main',
          label: '裂解 C3 分离',
          edges: ['e_atm_feed', 'e_atm_naphtha', 'e_crack_feed', 'e_crack_c3', 'e_c3_feed', 'e_c3_propylene']
        }
      ],
      mergeNode: null,
      tailEdges: [],
      reviewStatus: 'source_verified'
    },
    {
      routeId: 'r_propylene_fcc',
      productId: 'propylene',
      name: 'FCC 副产丙烯路线（气体回收）',
      kind: 'primary',
      summary: 'FCC 副产 LPG 经炼厂气回收与气体分馏得到 C3 馏分，再经 C3 分离得到丙烯；这与蒸汽裂解同为石油基来源，不是替代理论路线。',
      branches: [
        {
          branchId: 'main',
          label: 'FCC 气体回收 → C3 分离',
          edges: ['e_atm_feed', 'e_atm_residue', 'e_vac_feed', 'e_vac_vgo', 'e_fcc_feed_vgo', 'e_fcc_lpg', 'e_gr_feed', 'e_gr_c3', 'e_c3_feed', 'e_c3_propylene']
        }
      ],
      mergeNode: null,
      tailEdges: [],
      reviewStatus: 'source_verified'
    },
    {
      routeId: 'r_propylene_pdh',
      productId: 'propylene',
      name: '丙烷脱氢（PDH）路线',
      kind: 'alternative',
      summary: '丙烷经催化脱氢得到丙烯，是独立于蒸汽裂解的丙烯来源，不是裂解路线的串联步骤。',
      branches: [
        { branchId: 'main', label: '丙烷脱氢', edges: ['e_pdh_alt', 'e_pdh_out'] }
      ],
      mergeNode: null,
      tailEdges: [],
      reviewStatus: 'source_verified'
    },
    {
      routeId: 'r_propylene_mto',
      productId: 'propylene',
      name: '甲醇制丙烯（MTO）路线',
      kind: 'alternative',
      summary: '甲醇制烯烃可联产丙烯，属于非石油来源的补充路线。',
      branches: [
        { branchId: 'main', label: '甲醇制丙烯', edges: ['e_mto_alt', 'e_mto_c3'] }
      ],
      mergeNode: null,
      tailEdges: [],
      reviewStatus: 'source_verified'
    },
    {
      routeId: 'r_polyethylene',
      productId: 'polyethylene',
      name: '乙烯聚合路线',
      kind: 'primary',
      summary: '乙烯经聚合得到聚乙烯；聚合工艺与共聚单体决定产品牌号。',
      branches: [
        {
          branchId: 'main',
          label: '乙烯聚合',
          edges: ['e_atm_feed', 'e_atm_naphtha', 'e_crack_feed', 'e_crack_c2', 'e_pe_feed', 'e_pe_out']
        }
      ],
      mergeNode: null,
      tailEdges: [],
      reviewStatus: 'draft',
      notes: '聚合工艺细节（气相/淤浆/溶液法、共聚单体）尚无已核验的专门来源，本路线只表达乙烯→聚乙烯的工艺关系。'
    },
    {
      routeId: 'r_polypropylene',
      productId: 'polypropylene',
      name: '丙烯聚合路线',
      kind: 'primary',
      summary: '丙烯经聚合得到聚丙烯；工业上有溶剂法、气相法等聚合工艺。',
      branches: [
        {
          branchId: 'main',
          label: '丙烯聚合',
          edges: ['e_atm_feed', 'e_atm_naphtha', 'e_crack_feed', 'e_crack_c3', 'e_c3_feed', 'e_c3_propylene', 'e_pp_feed', 'e_pp_out']
        }
      ],
      mergeNode: null,
      tailEdges: [],
      reviewStatus: 'source_verified'
    },
    {
      routeId: 'r_polyester_fiber',
      productId: 'synthetic_fiber',
      name: '聚酯纤维（PET）路线',
      kind: 'primary',
      summary: '乙烯经氧化/水合得到乙二醇（MEG），对二甲苯经氧化得到精对苯二甲酸（PTA），两者缩聚得到 PET，再经熔融纺丝得到合成纤维。',
      branches: [
        {
          branchId: 'b_meg',
          label: '乙烯 → 环氧乙烷 → 乙二醇',
          edges: ['e_atm_feed', 'e_atm_naphtha', 'e_crack_feed', 'e_crack_c2', 'e_eo_feed', 'e_eo_out', 'e_meg_feed', 'e_meg_out', 'e_pet_feed_meg']
        },
        {
          branchId: 'b_pta',
          label: '对二甲苯 → PTA',
          edges: ['e_pta_feed', 'e_pta_out', 'e_pet_feed_pta']
        }
      ],
      mergeNode: 'n_p_pet_polycondensation',
      tailEdges: ['e_pet_out', 'e_spin_feed', 'e_spin_out'],
      branchPoints: [
        { nodeId: 'n_p_pet_polycondensation', type: 'merge', note: 'MEG 与 PTA 两路单体汇入缩聚工序生成 PET。' }
      ],
      reviewStatus: 'source_verified',
      notes: '合成纤维不是乙烯的直接产物，必须经过单体、聚合物与纺丝环节；本路线表达这一层级关系。'
    }
  ];

  /* 派生每条路线用到的唯一边集合，便于高亮与校验。 */
  ROUTES.forEach(function (route) {
    var seen = {};
    var ids = [];
    function push(list) {
      (list || []).forEach(function (id) {
        if (!seen[id]) { seen[id] = true; ids.push(id); }
      });
    }
    (route.branches || []).forEach(function (b) { push(b.edges); });
    push(route.tailEdges);
    route.edgeIds = ids;
  });

  var byId = {};
  ROUTES.forEach(function (r) { byId[r.routeId] = r; });

  global.ProductLineageRoutes = {
    version: 1,
    kinds: ['primary', 'alternative', 'blend'],
    all: ROUTES,
    byId: byId,
    ids: function () { return ROUTES.map(function (r) { return r.routeId; }); },
    get: function (routeId) { return byId[routeId] || null; },
    forProduct: function (productId) {
      return ROUTES.filter(function (r) { return r.productId === productId; });
    }
  };
})(window);
