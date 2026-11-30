/* 石油产品谱系 · 产品数据（首期 14 个）
 * tier: A=完整体验；B=基础体验；C=石化延伸展示。
 * category: refining_product | specialty_oil_byproduct | petrochemical_feedstock | chemical_intermediate | downstream_material。
 * 说明：definition/characteristics/uses 等文本字段是便于展示的摘要；逐条事实与出处以 factIds 指向 facts.js。
 */
(function (global) {
  'use strict';

  var PRODUCTS = [
    {
      productId: 'gasoline',
      name: '汽油',
      nameEn: 'Gasoline',
      tier: 'A',
      category: 'refining_product',
      definition: '用于点燃式内燃机的轻质石油产品，由直馏组分与多种二次加工组分调合而成，需满足辛烷值、蒸气压、馏程等指标。',
      feedstock: ['直馏石脑油', 'FCC 汽油', '重整生成油', '烷基化油', '异构化油'],
      characteristics: ['多组分调合产品，不是单一装置直接产出', '辛烷值与蒸气压等调合性质非线性', '硫、烯烃、芳烃等受标准限制'],
      uses: ['车用点燃式发动机燃料', '部分小型航空/特种汽油'],
      standardRefs: ['GB 17930-2016 车用汽油'],
      routeIds: ['r_gasoline_blend'],
      factIds: ['f_gasoline_def', 'f_gasoline_std', 'f_gasoline_blend', 'f_gasoline_components', 'f_gasoline_octane', 'f_gasoline_use'],
      reviewStatus: 'source_verified'
    },
    {
      productId: 'diesel',
      name: '柴油',
      nameEn: 'Diesel',
      tier: 'A',
      category: 'refining_product',
      definition: '用于压燃式内燃机的中间馏分油，主要由直馏柴油馏分经加氢精制，或由加氢裂化重瓦斯油得到。',
      feedstock: ['直馏柴油馏分', '加氢裂化柴油', '催化裂化轻循环油（经精制）'],
      characteristics: ['十六烷值、馏程、硫含量等为关键指标', '加氢处理可脱硫并改善安定性'],
      uses: ['车用柴油', '非道路机械、船舶、发电等压燃式发动机燃料'],
      standardRefs: ['GB 19147-2016 车用柴油'],
      routeIds: ['r_diesel_hydrotreat', 'r_diesel_hydrocracking'],
      factIds: ['f_diesel_def', 'f_diesel_std', 'f_diesel_hdt', 'f_diesel_hc', 'f_diesel_use'],
      reviewStatus: 'source_verified'
    },
    {
      productId: 'jet_fuel',
      name: '航空煤油（3号喷气燃料）',
      nameEn: 'Jet fuel (No.3)',
      tier: 'A',
      category: 'refining_product',
      definition: '用于航空涡轮发动机的煤油型燃料，由煤油馏分经脱硫醇、加氢等精制处理，或由加氢裂化生产。',
      feedstock: ['直馏煤油馏分', '加氢裂化煤油馏分'],
      characteristics: ['冰点、闪点、芳烃含量、硫醇硫等为关键指标', '需经精制以满足喷气燃料规格'],
      uses: ['航空涡轮发动机燃料'],
      standardRefs: ['GB 6537-2025 3号喷气燃料'],
      routeIds: ['r_jet_hydrotreat', 'r_jet_hydrocracking'],
      factIds: ['f_jet_def', 'f_jet_std', 'f_jet_hdt', 'f_jet_hc', 'f_jet_use'],
      reviewStatus: 'source_verified'
    },
    {
      productId: 'lpg',
      name: '液化石油气',
      nameEn: 'Liquefied petroleum gas',
      tier: 'B',
      category: 'refining_product',
      definition: '以丙烷、丁烷（及其异构体、烯烃）为主的液化烃类混合物，来自炼厂副产气体或天然气凝液处理。',
      feedstock: ['炼厂催化裂化/加氢裂化/焦化副产气', '天然气凝液（NGL）'],
      characteristics: ['炼厂气含丙烯、丁烯等烯烃；天然气来源基本不含烯烃', '常温加压或低温液化储存'],
      uses: ['民用/商业/工业燃料', '车用燃料', '化工原料（经分离得到丙烯、丁烯等）'],
      standardRefs: ['GB 11174-2025 液化石油气'],
      routeIds: ['r_lpg_refinery', 'r_lpg_ngl'],
      factIds: ['f_lpg_def', 'f_lpg_sources_refinery', 'f_lpg_sources_ngl', 'f_lpg_comp', 'f_lpg_use'],
      reviewStatus: 'source_verified'
    },
    {
      productId: 'lube_base_oil',
      name: '润滑油基础油',
      nameEn: 'Lubricant base oil',
      tier: 'B',
      category: 'specialty_oil_byproduct',
      definition: '由减压馏分油经溶剂精制、溶剂脱蜡、补充精制（或加氢）得到的润滑油基础油。',
      feedstock: ['减压馏分油', '脱沥青油'],
      characteristics: ['粘度指数、倾点、氧化安定性等为关键指标', '脱蜡决定低温流动性'],
      uses: ['调制内燃机油、工业润滑油、工艺油等'],
      standardRefs: [],
      routeIds: ['r_lube_solvent'],
      factIds: ['f_lube_def', 'f_lube_route_extraction', 'f_lube_route_dewax', 'f_lube_use'],
      reviewStatus: 'source_verified'
    },
    {
      productId: 'asphalt',
      name: '石油沥青',
      nameEn: 'Petroleum asphalt',
      tier: 'B',
      category: 'specialty_oil_byproduct',
      definition: '由减压渣油经溶剂脱沥青（或氧化等）得到的重质石油产品，主要用于道路工程。',
      feedstock: ['减压渣油'],
      characteristics: ['针入度、软化点、延度、蜡含量等为关键指标', '道路沥青按针入度分级'],
      uses: ['道路石油沥青', '改性沥青、乳化沥青等'],
      standardRefs: ['GB/T 15180-2025 重交通道路石油沥青'],
      routeIds: ['r_asphalt_solvent'],
      factIds: ['f_asphalt_def', 'f_asphalt_std', 'f_asphalt_route', 'f_asphalt_use'],
      reviewStatus: 'source_verified'
    },
    {
      productId: 'paraffin_wax',
      name: '石蜡',
      nameEn: 'Paraffin wax',
      tier: 'B',
      category: 'specialty_oil_byproduct',
      definition: '由含蜡馏分油经溶剂脱蜡得到蜡膏（slack wax），再经脱油、精制得到的石油蜡。',
      feedstock: ['含蜡减压馏分油', 'slack wax'],
      characteristics: ['熔点、含油量、颜色等为关键指标', '全精炼石蜡含油量低'],
      uses: ['蜡烛、包装、造纸、橡胶、电子等'],
      standardRefs: ['GB/T 446-2023 全精炼石蜡'],
      routeIds: ['r_paraffin_wax'],
      factIds: ['f_paraffin_def', 'f_paraffin_std', 'f_paraffin_route', 'f_paraffin_use'],
      reviewStatus: 'source_verified'
    },
    {
      productId: 'petroleum_coke',
      name: '石油焦',
      nameEn: 'Petroleum coke',
      tier: 'B',
      category: 'specialty_oil_byproduct',
      definition: '重质渣油经延迟焦化（或流化焦化）得到的固体炭质产品。',
      feedstock: ['减压渣油'],
      characteristics: ['按形态分为针状焦、海绵焦、弹丸焦、粉焦', '硫、灰分、挥发分等影响用途'],
      uses: ['石墨电极、铝用炭素原料', '燃料（部分品质）'],
      standardRefs: ['NB/SH/T 0527-2019（石油焦）', 'GB/T 37308-2019（针状焦）'],
      routeIds: ['r_petroleum_coke'],
      factIds: ['f_coke_def', 'f_coke_route', 'f_coke_use'],
      reviewStatus: 'source_verified'
    },
    {
      productId: 'naphtha',
      name: '石脑油',
      nameEn: 'Naphtha',
      tier: 'C',
      category: 'petrochemical_feedstock',
      definition: '原油常压蒸馏得到的轻质馏分（或加氢裂化/重整相关物流），是催化重整与蒸汽裂解的重要原料。',
      feedstock: ['原油'],
      characteristics: ['属炼油馏分，同时是石化原料', '按沸程可分为轻石脑油、重石脑油'],
      uses: ['催化重整原料', '蒸汽裂解制乙烯/丙烯原料', '汽油调合组分'],
      standardRefs: [],
      routeIds: ['r_naphtha'],
      factIds: ['f_naphtha_def', 'f_naphtha_sources', 'f_naphtha_petchem'],
      reviewStatus: 'source_verified'
    },
    {
      productId: 'ethylene',
      name: '乙烯',
      nameEn: 'Ethylene',
      tier: 'C',
      category: 'chemical_intermediate',
      definition: '最重要的石化基础原料之一，主要由石脑油等蒸汽裂解得到，也可经甲醇制烯烃（MTO）或乙醇脱水生产。',
      feedstock: ['石脑油', '甲醇（MTO）', '生物乙醇'],
      characteristics: ['非唯一石油来源；MTO/乙醇路线已工业化', '需经裂解气分离提纯'],
      uses: ['聚乙烯、环氧乙烷/乙二醇、氯乙烯等'],
      standardRefs: [],
      routeIds: ['r_ethylene_cracking', 'r_ethylene_mto'],
      factIds: ['f_ethylene_def', 'f_ethylene_sources', 'f_ethylene_mto', 'f_ethylene_use'],
      reviewStatus: 'source_verified'
    },
    {
      productId: 'propylene',
      name: '丙烯',
      nameEn: 'Propylene',
      tier: 'C',
      category: 'chemical_intermediate',
      definition: '重要石化原料，主要来自蒸汽裂解与催化裂化的副产，也由丙烷脱氢（PDH）、甲醇制烯烃（MTO）等专门路线生产。',
      feedstock: ['石脑油蒸汽裂解副产', 'FCC 副产', '丙烷', '甲醇'],
      characteristics: ['非唯一石油来源；PDH 为专门增产路线', '需经 C3 分离提纯'],
      uses: ['聚丙烯、丙烯腈、丙烯酸、环氧丙烷等'],
      standardRefs: [],
      routeIds: ['r_propylene_cracking', 'r_propylene_fcc', 'r_propylene_pdh', 'r_propylene_mto'],
      factIds: ['f_propylene_def', 'f_propylene_sources', 'f_propylene_pdh', 'f_propylene_use'],
      reviewStatus: 'source_verified'
    },
    {
      productId: 'polyethylene',
      name: '聚乙烯',
      nameEn: 'Polyethylene',
      tier: 'C',
      category: 'downstream_material',
      definition: '由乙烯聚合得到的热塑性树脂，按密度和聚合工艺分为 LDPE、LLDPE、HDPE 等。',
      feedstock: ['乙烯'],
      characteristics: ['以乙烯为唯一主要单体', '聚合工艺决定分子结构与性能'],
      uses: ['薄膜、管材、注塑、包装等'],
      standardRefs: [],
      routeIds: ['r_polyethylene'],
      factIds: ['f_pe_def', 'f_pe_route', 'f_pe_use'],
      reviewStatus: 'draft'
    },
    {
      productId: 'polypropylene',
      name: '聚丙烯',
      nameEn: 'Polypropylene',
      tier: 'C',
      category: 'downstream_material',
      definition: '由丙烯聚合得到的热塑性树脂，是丙烯最主要的 downstream 产品之一。',
      feedstock: ['丙烯'],
      characteristics: ['以丙烯为单体', '等规度、熔指等决定性能与用途'],
      uses: ['注塑、纤维、薄膜、汽车与家电部件等'],
      standardRefs: [],
      routeIds: ['r_polypropylene'],
      factIds: ['f_pp_def', 'f_pp_route', 'f_pp_use'],
      reviewStatus: 'source_verified'
    },
    {
      productId: 'synthetic_fiber',
      name: '合成纤维（聚酯纤维）',
      nameEn: 'Synthetic fiber (polyester)',
      tier: 'C',
      category: 'downstream_material',
      definition: '以聚对苯二甲酸乙二醇酯（PET）为代表的合成纤维，由 PTA 与 MEG 缩聚得到 PET，再经熔融纺丝、拉伸制成。',
      feedstock: ['精对苯二甲酸（PTA）', '乙二醇（MEG）'],
      characteristics: ['不是乙烯直接产物，需经单体→聚合物→纺丝', 'PET 切片纺前需干燥'],
      uses: ['纺织服装、家纺、产业用纤维'],
      standardRefs: [],
      routeIds: ['r_polyester_fiber'],
      factIds: ['f_fiber_def', 'f_fiber_route', 'f_fiber_use'],
      reviewStatus: 'source_verified'
    }
  ];

  var byId = {};
  PRODUCTS.forEach(function (p) { byId[p.productId] = p; });

  global.ProductLineageProducts = {
    version: 1,
    categories: ['refining_product', 'specialty_oil_byproduct', 'petrochemical_feedstock', 'chemical_intermediate', 'downstream_material'],
    tiers: ['A', 'B', 'C'],
    all: PRODUCTS,
    byId: byId,
    get: function (id) { return byId[id] || null; },
    ids: function () { return PRODUCTS.map(function (p) { return p.productId; }); }
  };
})(window);
