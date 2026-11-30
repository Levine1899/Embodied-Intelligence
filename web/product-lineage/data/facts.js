/* 石油产品谱系 · 事实与出处
 * 每条事实单独挂来源，禁止只在产品对象上挂一组链接。
 * reviewStatus: draft | source_verified | technical_reviewed | approved | retired。
 * 本文件不包含 approved；任何 approved 必须由项目负责人确认后另行标注。
 */
(function (global) {
  'use strict';

  var FACTS = [
    /* ---------- A 类：汽油 ---------- */
    {
      factId: 'f_gasoline_def', subjectType: 'product', subjectId: 'gasoline', factType: 'definition',
      factText: '车用汽油是用于点燃式内燃机的轻质石油产品，由多种调合组分调合而成，并按研究法辛烷值等划分为不同牌号。',
      sourceRefs: ['src_gb17930_2016'], locator: 'GB 17930-2016 第1章 范围、第3章 术语和定义、第4章 产品分类', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_gasoline_std', subjectType: 'product', subjectId: 'gasoline', factType: 'standard',
      factText: 'GB 17930-2016 规定了车用汽油的牌号与技术指标，包括辛烷值、硫、烯烃、芳烃、苯等限值。',
      sourceRefs: ['src_gb17930_2016'], locator: 'GB 17930-2016 第4章 产品分类、第5章 技术要求和试验方法', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_gasoline_blend', subjectType: 'product', subjectId: 'gasoline', factType: 'route',
      factText: '汽油不是单一装置直接产出的产品，而是由直馏组分与二次加工组分按指标要求调合得到。',
      sourceRefs: ['src_eia_refining', 'src_psu_blending'], locator: 'EIA《Refining crude oil》blending 段；PSU FSC432 Product Blending 正文', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_gasoline_components', subjectType: 'product', subjectId: 'gasoline', factType: 'route',
      factText: '典型汽油调合组分包括直馏石脑油、FCC 汽油（crackate）、重整生成油（reformate）、烷基化油（alkylate）与异构化油（isomerate）。',
      sourceRefs: ['src_psu_blending', 'src_eia_refining'], locator: 'PSU FSC432 Product Blending 组分列表；EIA 重整/烷基化段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_gasoline_octane', subjectType: 'product', subjectId: 'gasoline', factType: 'characteristics',
      factText: '辛烷值、蒸气压等调合性质随组分比例呈非线性变化，调合需要关联式或优化模型。',
      sourceRefs: ['src_psu_blending'], locator: 'PSU FSC432 Product Blending：非线性调合性质与优化', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_gasoline_use', subjectType: 'product', subjectId: 'gasoline', factType: 'use',
      factText: '车用汽油用作点燃式发动机汽车燃料。',
      sourceRefs: ['src_gb17930_2016'], locator: 'GB 17930-2016 第1章 范围', reviewStatus: 'source_verified'
    },

    /* ---------- A 类：柴油 ---------- */
    {
      factId: 'f_diesel_def', subjectType: 'product', subjectId: 'diesel', factType: 'definition',
      factText: '车用柴油是用于压燃式发动机的中间馏分油，主要由直馏柴油馏分经精制或由加氢裂化生产。',
      sourceRefs: ['src_gb19147_2016', 'src_eia_hydrocracking'], locator: 'GB 19147-2016 第1章；EIA Today in Energy 2013-01-18 正文', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_diesel_std', subjectType: 'product', subjectId: 'diesel', factType: 'standard',
      factText: 'GB 19147-2016 规定车用柴油的牌号、硫含量等指标与试验方法（文本附第1号修改单）。',
      sourceRefs: ['src_gb19147_2016'], locator: 'GB 19147-2016 产品分类与技术要求的章节', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_diesel_hdt', subjectType: 'product', subjectId: 'diesel', factType: 'route',
      factText: '柴油馏分经催化加氢脱硫，把有机硫转化为 H2S 与烃，以降低硫含量并改善安定性。',
      sourceRefs: ['src_psu_hds', 'src_eia_refining'], locator: 'PSU FSC432 Hydrodesulfurization 反应式与说明；EIA treatment 段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_diesel_hc', subjectType: 'product', subjectId: 'diesel', factType: 'route',
      factText: '加氢裂化以重瓦斯油为原料，在氢气与催化剂作用下生产柴油（并副产喷气燃料与石脑油）。',
      sourceRefs: ['src_eia_hydrocracking'], locator: 'EIA Today in Energy 2013-01-18 正文', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_diesel_use', subjectType: 'product', subjectId: 'diesel', factType: 'use',
      factText: '车用柴油用作压燃式发动机汽车燃料。',
      sourceRefs: ['src_gb19147_2016'], locator: 'GB 19147-2016 第1章 范围', reviewStatus: 'source_verified'
    },

    /* ---------- A 类：航空煤油 ---------- */
    {
      factId: 'f_jet_def', subjectType: 'product', subjectId: 'jet_fuel', factType: 'definition',
      factText: '3号喷气燃料是用于航空涡轮发动机的煤油型燃料，需满足冰点、闪点、芳烃、硫醇硫等指标。',
      sourceRefs: ['src_gb6537_2025'], locator: 'GB 6537-2025 第1章 范围与产品要求章节', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_jet_std', subjectType: 'product', subjectId: 'jet_fuel', factType: 'standard',
      factText: 'GB 6537-2025 规定了3号喷气燃料的技术要求与试验方法，2026-09-01 实施。',
      sourceRefs: ['src_gb6537_2025'], locator: 'GB 6537-2025 封面与第1章', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_jet_hdt', subjectType: 'product', subjectId: 'jet_fuel', factType: 'route',
      factText: '煤油馏分经脱硫醇或加氢处理，可满足喷气燃料对硫醇硫、颜色与安定性的要求。',
      sourceRefs: ['src_axens_kerosene'], locator: 'Axens Kerosene sweetening & hydrotreating 页面概述', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_jet_hc', subjectType: 'product', subjectId: 'jet_fuel', factType: 'route',
      factText: '加氢裂化是喷气燃料的重要来源之一，重瓦斯油加氢裂化可生产喷气燃料。',
      sourceRefs: ['src_eia_hydrocracking'], locator: 'EIA Today in Energy 2013-01-18 正文', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_jet_use', subjectType: 'product', subjectId: 'jet_fuel', factType: 'use',
      factText: '用作航空涡轮发动机燃料。',
      sourceRefs: ['src_gb6537_2025'], locator: 'GB 6537-2025 第1章 范围', reviewStatus: 'source_verified'
    },

    /* ---------- B 类：LPG ---------- */
    {
      factId: 'f_lpg_def', subjectType: 'product', subjectId: 'lpg', factType: 'definition',
      factText: '液化石油气是以丙烷、丁烷（含异构体与少量烯烃）为主的液化烃类混合物。',
      sourceRefs: ['src_gb11174_2025', 'src_sinopec_lpg'], locator: 'GB 11174-2025 范围；中国石化 LPG 页“产品介绍”', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_lpg_sources_refinery', subjectType: 'product', subjectId: 'lpg', factType: 'route',
      factText: '炼厂 LPG 主要来自催化裂化、加氢裂化、延迟焦化等装置的副产气体。',
      sourceRefs: ['src_sinopec_lpg'], locator: '中国石化 LPG 页“来源/加工工艺”段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_lpg_sources_ngl', subjectType: 'product', subjectId: 'lpg', factType: 'route',
      factText: '部分 LPG 来自天然气处理与油田伴生气，经凝液分馏得到。',
      sourceRefs: ['src_sinopec_lpg'], locator: '中国石化 LPG 页“来源”段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_lpg_comp', subjectType: 'product', subjectId: 'lpg', factType: 'composition',
      factText: '炼厂气含丙烯、丁烯等烯烃；天然气来源 LPG 基本不含烯烃。催化裂化气典型组成（体积%）：丙烷 6–22、丙烯 27–49、正丁烷 3–20、异丁烷 3.5–30、异丁烯 2.5–20、正丁烯 0–21。',
      sourceRefs: ['src_sinopec_lpg'], locator: '中国石化 LPG 页“组成”表', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_lpg_use', subjectType: 'product', subjectId: 'lpg', factType: 'use',
      factText: 'LPG 用作民用/商业/工业燃料、车用燃料，以及分离制丙烯、丁烯等的化工原料。',
      sourceRefs: ['src_sinopec_lpg', 'src_gb11174_2025'], locator: '中国石化 LPG 页“用途”段；GB 11174-2025 范围', reviewStatus: 'source_verified'
    },

    /* ---------- B 类：润滑油基础油 ---------- */
    {
      factId: 'f_lube_def', subjectType: 'product', subjectId: 'lube_base_oil', factType: 'definition',
      factText: '润滑油基础油由减压馏分油经溶剂精制、溶剂脱蜡与补充精制（或加氢）得到，需控制粘度指数、倾点与氧化安定性。',
      sourceRefs: ['src_psu_dewaxing'], locator: 'PSU FSC432 Solvent Dewaxing：脱蜡油进一步加工为基础油', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_lube_route_extraction', subjectType: 'product', subjectId: 'lube_base_oil', factType: 'route',
      factText: '润滑油馏分先经溶剂精制脱除多环芳烃与胶质，再进行脱蜡。',
      sourceRefs: ['src_psu_dewaxing'], locator: 'PSU FSC432 Solvent Dewaxing 课程单元上下游关系', reviewStatus: 'draft'
    },
    {
      factId: 'f_lube_route_dewax', subjectType: 'product', subjectId: 'lube_base_oil', factType: 'route',
      factText: '溶剂脱蜡将蜡从润滑油馏分中分离，得到脱蜡油与含油蜡膏（slack wax）；脱蜡油经补充精制得到基础油。',
      sourceRefs: ['src_psu_dewaxing'], locator: 'PSU FSC432 Solvent Dewaxing 正文', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_lube_use', subjectType: 'product', subjectId: 'lube_base_oil', factType: 'use',
      factText: '润滑油基础油用于调制内燃机油、工业润滑油与工艺油。',
      sourceRefs: ['src_psu_dewaxing'], locator: 'PSU FSC432 Solvent Dewaxing：基础油用途（概述）', reviewStatus: 'draft'
    },

    /* ---------- B 类：沥青 ---------- */
    {
      factId: 'f_asphalt_def', subjectType: 'product', subjectId: 'asphalt', factType: 'definition',
      factText: '石油沥青是减压渣油经溶剂脱沥青（或氧化等）得到的重质石油产品，道路沥青按针入度等指标分级。',
      sourceRefs: ['src_psu_deasphalting', 'src_gbt15180_2025'], locator: 'PSU FSC432 Deasphalting Process；GB/T 15180-2025 范围', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_asphalt_std', subjectType: 'product', subjectId: 'asphalt', factType: 'standard',
      factText: 'GB/T 15180-2025 规定了重交通道路石油沥青的产品分类与技术指标，2025-09-01 实施。',
      sourceRefs: ['src_gbt15180_2025'], locator: 'GB/T 15180-2025 封面与产品分类章节', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_asphalt_route', subjectType: 'product', subjectId: 'asphalt', factType: 'route',
      factText: '溶剂脱沥青以丙烷/丁烷等溶剂从减压渣油中分离沥青质，得到沥青与脱沥青油。',
      sourceRefs: ['src_psu_deasphalting'], locator: 'PSU FSC432 Deasphalting Process 正文', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_asphalt_use', subjectType: 'product', subjectId: 'asphalt', factType: 'use',
      factText: '道路石油沥青用于道路工程，并可进一步制备改性沥青、乳化沥青。',
      sourceRefs: ['src_gbt15180_2025', 'src_sinopec_asphalt'], locator: 'GB/T 15180-2025 范围；中国石化沥青页产品段', reviewStatus: 'source_verified'
    },

    /* ---------- B 类：石蜡 ---------- */
    {
      factId: 'f_paraffin_def', subjectType: 'product', subjectId: 'paraffin_wax', factType: 'definition',
      factText: '石蜡由含蜡馏分油经溶剂脱蜡得到蜡膏（slack wax），再经脱油与精制得到。',
      sourceRefs: ['src_hp_paraffin'], locator: 'Hydrocarbon Processing 2024-07 石蜡生产工艺段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_paraffin_std', subjectType: 'product', subjectId: 'paraffin_wax', factType: 'standard',
      factText: 'GB/T 446-2023 规定了全精炼石蜡的产品分类与技术指标，2024-04-01 实施。',
      sourceRefs: ['src_gbt446_2023'], locator: 'GB/T 446-2023 封面与产品分类章节', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_paraffin_route', subjectType: 'product', subjectId: 'paraffin_wax', factType: 'route',
      factText: '石蜡生产流程：减压蒸馏馏分油→溶剂精制→溶剂脱蜡→slack wax（含油约 5–30%）→脱油→加氢精制。',
      sourceRefs: ['src_hp_paraffin'], locator: 'Hydrocarbon Processing 2024-07 正文流程段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_paraffin_use', subjectType: 'product', subjectId: 'paraffin_wax', factType: 'use',
      factText: '石蜡用于蜡烛、包装、造纸、橡胶防护与电子等领域。',
      sourceRefs: ['src_hp_paraffin'], locator: 'Hydrocarbon Processing 2024-07 产品应用段', reviewStatus: 'draft'
    },

    /* ---------- B 类：石油焦 ---------- */
    {
      factId: 'f_coke_def', subjectType: 'product', subjectId: 'petroleum_coke', factType: 'definition',
      factText: '石油焦是重质渣油经炭化得到的固体产品，按形态分为针状焦、海绵焦、弹丸焦与粉焦。',
      sourceRefs: ['src_sinopec_coke'], locator: '中国石化石油焦页“产品介绍/分类”段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_coke_route', subjectType: 'product', subjectId: 'petroleum_coke', factType: 'route',
      factText: '石油焦主要采用延迟焦化或流化焦化工艺生产，原料为减压渣油等重质渣油。',
      sourceRefs: ['src_sinopec_coke'], locator: '中国石化石油焦页“加工工艺”段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_coke_use', subjectType: 'product', subjectId: 'petroleum_coke', factType: 'use',
      factText: '石油焦用于石墨电极、铝用炭素原料，部分品质用作燃料。',
      sourceRefs: ['src_sinopec_coke'], locator: '中国石化石油焦页“用途”段', reviewStatus: 'source_verified'
    },

    /* ---------- C 类：石脑油 ---------- */
    {
      factId: 'f_naphtha_def', subjectType: 'product', subjectId: 'naphtha', factType: 'definition',
      factText: '石脑油是原油常压蒸馏得到的轻质馏分，也是催化重整与蒸汽裂解的重要原料。',
      sourceRefs: ['src_eia_refining'], locator: 'EIA《Refining crude oil》常压蒸馏与重整段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_naphtha_sources', subjectType: 'product', subjectId: 'naphtha', factType: 'route',
      factText: '石脑油主要来自常压蒸馏，加氢裂化 also 副产石脑油。',
      sourceRefs: ['src_eia_refining', 'src_eia_hydrocracking'], locator: 'EIA 常压蒸馏段；EIA 2013-01-18 正文', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_naphtha_petchem', subjectType: 'product', subjectId: 'naphtha', factType: 'route',
      factText: '石脑油是蒸汽裂解生产乙烯、丙烯的主要原料之一。',
      sourceRefs: ['src_iea_petrochemicals', 'src_eia_refining'], locator: 'IEA《The Future of Petrochemicals》原料段；EIA 炼油段', reviewStatus: 'source_verified'
    },

    /* ---------- C 类：乙烯 ---------- */
    {
      factId: 'f_ethylene_def', subjectType: 'product', subjectId: 'ethylene', factType: 'definition',
      factText: '乙烯是最重要的石化基础原料之一，主要由石脑油等原料蒸汽裂解并经分离提纯得到。',
      sourceRefs: ['src_iea_petrochemicals'], locator: 'IEA《The Future of Petrochemicals》烯烃生产段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_ethylene_sources', subjectType: 'product', subjectId: 'ethylene', factType: 'route',
      factText: '蒸汽裂解以石脑油或乙烷等为原料，联产乙烯与丙烯等产品。',
      sourceRefs: ['src_iea_petrochemicals'], locator: 'IEA 报告烯烃原料与产率段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_ethylene_mto', subjectType: 'product', subjectId: 'ethylene', factType: 'route',
      factText: '甲醇制烯烃（MTO）可以煤或天然气为起点生产乙烯，是非石油来源的重要路线。',
      sourceRefs: ['src_iea_petrochemicals'], locator: 'IEA 报告 MTO 段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_ethylene_use', subjectType: 'product', subjectId: 'ethylene', factType: 'use',
      factText: '乙烯主要用于生产聚乙烯、环氧乙烷/乙二醇、氯乙烯等。',
      sourceRefs: ['src_iea_petrochemicals'], locator: 'IEA 报告石化产品价值链段', reviewStatus: 'draft'
    },

    /* ---------- C 类：丙烯 ---------- */
    {
      factId: 'f_propylene_def', subjectType: 'product', subjectId: 'propylene', factType: 'definition',
      factText: '丙烯是重要石化原料，主要用于生产聚丙烯、丙烯腈、丙烯酸等。',
      sourceRefs: ['src_pdh_review'], locator: 'Molecules 2023, 28(8), 3594 引言', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_propylene_sources', subjectType: 'product', subjectId: 'propylene', factType: 'route',
      factText: '丙烯主要来自炼厂蒸汽裂解与重油催化裂化副产；蒸汽裂解丙烯/乙烯产率比约 0.4–0.5。',
      sourceRefs: ['src_pdh_review'], locator: 'Molecules 2023, 28(8), 3594 引言与来源表', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_propylene_pdh', subjectType: 'product', subjectId: 'propylene', factType: 'route',
      factText: '丙烷脱氢（PDH）是专门的丙烯增产路线，工业技术包括 UOP Oleflex 与 ABB Lummus Catofin；2023 年前后约占全球丙烯产能 4.5%。',
      sourceRefs: ['src_pdh_review'], locator: 'Molecules 2023, 28(8), 3594 第2节 工艺技术', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_propylene_mto', subjectType: 'product', subjectId: 'propylene', factType: 'route',
      factText: '甲醇制烯烃（MTO）同时产出乙烯与丙烯，是非石油来源路线之一。',
      sourceRefs: ['src_iea_petrochemicals'], locator: 'IEA 报告 MTO 段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_propylene_use', subjectType: 'product', subjectId: 'propylene', factType: 'use',
      factText: '丙烯用于生产聚丙烯、丙烯腈、丙烯酸、环氧丙烷等。',
      sourceRefs: ['src_pdh_review'], locator: 'Molecules 2023, 28(8), 3594 引言', reviewStatus: 'source_verified'
    },

    /* ---------- C 类：聚乙烯 / 聚丙烯 ---------- */
    {
      factId: 'f_pe_def', subjectType: 'product', subjectId: 'polyethylene', factType: 'definition',
      factText: '聚乙烯由乙烯聚合得到，按密度与聚合工艺分为 LDPE、LLDPE、HDPE 等。',
      sourceRefs: ['src_iea_petrochemicals'], locator: 'IEA 报告塑料/聚合物价值链段', reviewStatus: 'draft'
    },
    {
      factId: 'f_pe_route', subjectType: 'product', subjectId: 'polyethylene', factType: 'route',
      factText: '乙烯经高压或低压/气相聚合工艺得到聚乙烯。',
      sourceRefs: ['src_iea_petrochemicals'], locator: 'IEA 报告聚合物生产段', reviewStatus: 'draft'
    },
    {
      factId: 'f_pe_use', subjectType: 'product', subjectId: 'polyethylene', factType: 'use',
      factText: '聚乙烯用于薄膜、管材、注塑与包装等。',
      sourceRefs: ['src_iea_petrochemicals'], locator: 'IEA 报告塑料应用段', reviewStatus: 'draft'
    },
    {
      factId: 'f_pp_def', subjectType: 'product', subjectId: 'polypropylene', factType: 'definition',
      factText: '聚丙烯由丙烯聚合得到，是丙烯最主要的下游产品之一。',
      sourceRefs: ['src_pdh_review'], locator: 'Molecules 2023, 28(8), 3594 引言（丙烯用途）', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_pp_route', subjectType: 'product', subjectId: 'polypropylene', factType: 'route',
      factText: '丙烯在 Ziegler-Natta 或茂金属催化剂作用下聚合得到聚丙烯。',
      sourceRefs: ['src_pdh_review'], locator: 'Molecules 2023, 28(8), 3594 引言（丙烯聚合）', reviewStatus: 'draft'
    },
    {
      factId: 'f_pp_use', subjectType: 'product', subjectId: 'polypropylene', factType: 'use',
      factText: '聚丙烯用于注塑、纤维、薄膜、汽车与家电部件等。',
      sourceRefs: ['src_pdh_review'], locator: 'Molecules 2023, 28(8), 3594 引言（丙烯下游）', reviewStatus: 'draft'
    },

    /* ---------- C 类：合成纤维 ---------- */
    {
      factId: 'f_fiber_def', subjectType: 'product', subjectId: 'synthetic_fiber', factType: 'definition',
      factText: '聚酯纤维以 PET 为主要聚合物，PET 由 PTA 与 MEG 缩聚得到，再经熔融纺丝与拉伸制成纤维。',
      sourceRefs: ['src_pmc_meltspun', 'src_sciencedirect_polyester'], locator: 'Materials 2020, 13(19), 4298 引言；ScienceDirect Polyester Fiber 概述', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_fiber_route', subjectType: 'product', subjectId: 'synthetic_fiber', factType: 'route',
      factText: '熔融纺丝流程：PET 切片干燥→单螺杆挤出熔融→熔体泵→纺丝组件/喷丝板→冷却→上油→卷绕→拉伸。',
      sourceRefs: ['src_pmc_meltspun'], locator: 'Materials 2020, 13(19), 4298 熔融纺丝工艺段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_fiber_use', subjectType: 'product', subjectId: 'synthetic_fiber', factType: 'use',
      factText: '聚酯纤维用于纺织服装、家纺与产业用纤维。',
      sourceRefs: ['src_pmc_meltspun'], locator: 'Materials 2020, 13(19), 4298 纺织应用段', reviewStatus: 'source_verified'
    },

    /* ---------- 工艺事实 ---------- */
    {
      factId: 'f_atm_role', subjectType: 'process', subjectId: 'p_atm_distillation', factType: 'route',
      factText: '常压蒸馏把原油按沸点分割为石脑油、煤油、柴油馏分与常压渣油；常压蒸馏是炼厂必备步骤。',
      sourceRefs: ['src_eia_refining'], locator: 'EIA《Refining crude oil》separation 段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_vac_role', subjectType: 'process', subjectId: 'p_vacuum_distillation', factType: 'route',
      factText: '减压蒸馏在减压下处理常压渣油，得到减压瓦斯油、减压馏分油与减压渣油；复杂炼厂通常设置减压蒸馏。',
      sourceRefs: ['src_eia_refining'], locator: 'EIA《Refining crude oil》separation 段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_hdt_jet_role', subjectType: 'process', subjectId: 'p_hydrotreating_kerosene', factType: 'route',
      factText: '煤油馏分经脱硫醇或加氢处理，降低硫醇硫并改善颜色/安定性，以满足喷气燃料规格。',
      sourceRefs: ['src_axens_kerosene'], locator: 'Axens Kerosene sweetening & hydrotreating 概述', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_hdt_diesel_role', subjectType: 'process', subjectId: 'p_hydrotreating_diesel', factType: 'route',
      factText: '柴油加氢精制在氢气与催化剂作用下脱除硫、氮等杂原子；有机硫转化为 H2S 后经气体处理脱除。',
      sourceRefs: ['src_psu_hds'], locator: 'PSU FSC432 Hydrodesulfurization 正文', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_hdt_naphtha_role', subjectType: 'process', subjectId: 'p_hydrotreating_naphtha', factType: 'route',
      factText: 'FCC 汽油经加氢精制可降低硫与烯烃含量，再作为汽油调合组分。',
      sourceRefs: ['src_eia_refining'], locator: 'EIA《Refining crude oil》treatment 段（FCC 汽油精制）', reviewStatus: 'draft'
    },
    {
      factId: 'f_hc_role', subjectType: 'process', subjectId: 'p_hydrocracking', factType: 'route',
      factText: '加氢裂化以重瓦斯油为原料，在氢气与催化剂作用下生产喷气燃料、柴油与石脑油。',
      sourceRefs: ['src_eia_hydrocracking'], locator: 'EIA Today in Energy 2013-01-18 正文', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_fcc_role', subjectType: 'process', subjectId: 'p_fcc', factType: 'route',
      factText: '催化裂化把重瓦斯油转化为高辛烷值汽油组分，并副产轻循环油与液化气。',
      sourceRefs: ['src_eia_refining'], locator: 'EIA《Refining crude oil》conversion 段（FCC）', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_reform_role', subjectType: 'process', subjectId: 'p_catalytic_reforming', factType: 'route',
      factText: '催化重整把低辛烷值石脑油转化为高辛烷值重整生成油，是汽油重要调合组分。',
      sourceRefs: ['src_eia_refining', 'src_psu_reforming'], locator: 'EIA conversion 段（reforming）；PSU FSC432 Catalytic Reforming', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_isom_role', subjectType: 'process', subjectId: 'p_isomerization', factType: 'route',
      factText: '轻石脑油异构化把正构烷烃转化为支链烷烃，提高辛烷值。',
      sourceRefs: ['src_psu_isomerization'], locator: 'PSU FSC432 Isomerization 正文', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_gas_recovery_role', subjectType: 'process', subjectId: 'p_gas_recovery', factType: 'definition',
      factText: 'FCC 等装置副产 LPG 经气体回收与分馏，分离为 C3 馏分与 C4 馏分；C3 去丙烯/丙烷分离，C4（异丁烷与丁烯）去烷基化或醚化。',
      sourceRefs: ['src_eia_refining'], locator: 'EIA《Refining crude oil》conversion 段（FCC 副产轻质气体）；具体分馏流程待补充专门来源', reviewStatus: 'draft'
    },
    {
      factId: 'f_alkyl_role', subjectType: 'process', subjectId: 'p_alkylation', factType: 'route',
      factText: '烷基化利用 C4 馏分中的异丁烷与丁烯反应生成高辛烷值烷基化油；整股 LPG 不能直接作为烷基化进料。',
      sourceRefs: ['src_eia_refining'], locator: 'EIA《Refining crude oil》conversion 段（alkylation）', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_coking_role', subjectType: 'process', subjectId: 'p_delayed_coking', factType: 'route',
      factText: '延迟焦化把减压渣油热裂化为石油焦，并副产焦化瓦斯油与气体。',
      sourceRefs: ['src_sinopec_coke', 'src_eia_refining'], locator: '中国石化石油焦页加工工艺段；EIA conversion 段（coking）', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_deasph_role', subjectType: 'process', subjectId: 'p_solvent_deasphalting', factType: 'route',
      factText: '溶剂脱沥青用丙烷/丁烷等溶剂从减压渣油中分离沥青质，得到沥青与脱沥青油。',
      sourceRefs: ['src_psu_deasphalting'], locator: 'PSU FSC432 Deasphalting Process 正文', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_extract_role', subjectType: 'process', subjectId: 'p_solvent_extraction', factType: 'route',
      factText: '溶剂精制用糠醛/NMP 等溶剂脱除润滑油馏分中的多环芳烃与胶质。',
      sourceRefs: ['src_psu_dewaxing'], locator: 'PSU FSC432 Solvent Dewaxing 上游工序（待补充精制页核验）', reviewStatus: 'draft'
    },
    {
      factId: 'f_dewax_role', subjectType: 'process', subjectId: 'p_solvent_dewaxing', factType: 'route',
      factText: '溶剂脱蜡通过冷冻、溶剂稀释与过滤分离蜡，得到脱蜡油与含油蜡膏（slack wax）。',
      sourceRefs: ['src_psu_dewaxing'], locator: 'PSU FSC432 Solvent Dewaxing 正文', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_deoil_role', subjectType: 'process', subjectId: 'p_deoiling', factType: 'route',
      factText: 'slack wax 经脱油降低含油量，得到石蜡产品。',
      sourceRefs: ['src_hp_paraffin'], locator: 'Hydrocarbon Processing 2024-07 石蜡精制段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_hydrofinish_role', subjectType: 'process', subjectId: 'p_hydrofinishing', factType: 'route',
      factText: '脱蜡油经白土或加氢补充精制，改善颜色与氧化安定性，得到润滑油基础油。',
      sourceRefs: ['src_psu_dewaxing'], locator: 'PSU FSC432 Solvent Dewaxing：脱蜡油精制（概述）', reviewStatus: 'draft'
    },
    {
      factId: 'f_blend_gasoline_role', subjectType: 'process', subjectId: 'p_blending_gasoline', factType: 'route',
      factText: '汽油调合按辛烷值、蒸气压、硫等指标把多种组分调合为成品汽油，调合性质非线性。',
      sourceRefs: ['src_psu_blending', 'src_eia_refining'], locator: 'PSU Product Blending 正文；EIA blending 段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_crack_role', subjectType: 'process', subjectId: 'p_steam_cracking', factType: 'route',
      factText: '石脑油蒸汽裂解生产乙烯与丙烯等烯烃，是石化上游核心工艺。',
      sourceRefs: ['src_iea_petrochemicals'], locator: 'IEA《The Future of Petrochemicals》烯烃生产段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_c3split_role', subjectType: 'process', subjectId: 'p_c3_splitter', factType: 'route',
      factText: 'C3 馏分经精馏分离得到丙烷与丙烯。',
      sourceRefs: ['src_pdh_review'], locator: 'Molecules 2023, 28(8), 3594 丙烯来源与分离段', reviewStatus: 'draft'
    },
    {
      factId: 'f_ngl_role', subjectType: 'process', subjectId: 'p_ngl_fractionation', factType: 'route',
      factText: '天然气凝液经分馏得到 LPG、丙烷等产品。',
      sourceRefs: ['src_sinopec_lpg'], locator: '中国石化 LPG 页来源段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_pdh_role', subjectType: 'process', subjectId: 'p_pdh', factType: 'route',
      factText: '丙烷脱氢在 Pt-Sn/Al2O3（Oleflex）或 CrOx/Al2O3（Catofin）催化剂上生成丙烯。',
      sourceRefs: ['src_pdh_review'], locator: 'Molecules 2023, 28(8), 3594 第2节', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_mto_role', subjectType: 'process', subjectId: 'p_mto', factType: 'route',
      factText: '甲醇在分子筛催化剂上转化为乙烯与丙烯（MTO）。',
      sourceRefs: ['src_iea_petrochemicals'], locator: 'IEA 报告 MTO 段', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_pe_poly_role', subjectType: 'process', subjectId: 'p_pe_polymerization', factType: 'route',
      factText: '乙烯经聚合反应生成聚乙烯。',
      sourceRefs: ['src_iea_petrochemicals'], locator: 'IEA 报告聚合物生产段', reviewStatus: 'draft'
    },
    {
      factId: 'f_pp_poly_role', subjectType: 'process', subjectId: 'p_pp_polymerization', factType: 'route',
      factText: '丙烯经聚合反应生成聚丙烯。',
      sourceRefs: ['src_pdh_review'], locator: 'Molecules 2023, 28(8), 3594 引言（丙烯聚合）', reviewStatus: 'draft'
    },
    {
      factId: 'f_eo_role', subjectType: 'process', subjectId: 'p_ethylene_oxide', factType: 'route',
      factText: '乙烯在银催化剂上气相氧化生成环氧乙烷。',
      sourceRefs: ['src_iea_petrochemicals'], locator: 'IEA 报告乙烯下游段（待核验）', reviewStatus: 'draft'
    },
    {
      factId: 'f_meg_role', subjectType: 'process', subjectId: 'p_meg_synthesis', factType: 'route',
      factText: '环氧乙烷水合生成乙二醇（MEG）。',
      sourceRefs: ['src_sciencedirect_polyester'], locator: 'ScienceDirect Polyester Fiber 概述（MEG 为 PET 单体）', reviewStatus: 'draft'
    },
    {
      factId: 'f_pta_role', subjectType: 'process', subjectId: 'p_pta_production', factType: 'route',
      factText: '对二甲苯（PX）经液相氧化得到精对苯二甲酸（PTA）。',
      sourceRefs: ['src_sciencedirect_polyester'], locator: 'ScienceDirect Polyester Fiber 概述（PTA 为 PET 单体）', reviewStatus: 'draft'
    },
    {
      factId: 'f_pet_role', subjectType: 'process', subjectId: 'p_pet_polycondensation', factType: 'route',
      factText: '精对苯二甲酸（PTA）与乙二醇（MEG）经酯化/缩聚得到 PET。',
      sourceRefs: ['src_sciencedirect_polyester'], locator: 'ScienceDirect Polyester Fiber 概述：PET 由 PTA 与 MEG 缩聚', reviewStatus: 'source_verified'
    },
    {
      factId: 'f_spin_role', subjectType: 'process', subjectId: 'p_melt_spinning', factType: 'route',
      factText: 'PET 切片经干燥、熔融挤出、喷丝、冷却、上油、卷绕与拉伸得到聚酯纤维。',
      sourceRefs: ['src_pmc_meltspun'], locator: 'Materials 2020, 13(19), 4298 熔融纺丝工艺段', reviewStatus: 'source_verified'
    }
  ];

  var byId = {};
  FACTS.forEach(function (f) { byId[f.factId] = f; });

  global.ProductLineageFacts = {
    version: 1,
    statuses: ['draft', 'source_verified', 'technical_reviewed', 'approved', 'retired'],
    all: FACTS,
    byId: byId,
    get: function (id) { return byId[id] || null; },
    ids: function () { return FACTS.map(function (f) { return f.factId; }); }
  };
})(window);
