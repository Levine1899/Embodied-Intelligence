# 12 · 事实与来源证据

> 阶段 1 交付物。本文登记首期全部来源、逐条事实的绑定关系、核验记录与未决问题。
> 机器可读：`scienceagent/web/product-lineage/data/sources.js` 与 `facts.js`。
> 每条 Fact 的 `locator` 字段保存该来源内的具体位置（章节/表格/页面段落），本文按来源
> 汇总说明定位粒度，不重复粘贴全部 locator 字符串。

## 1. 来源总表（23 条）

| sourceId | 等级 | 标题 | 机构 | 类型 | 发布 | 生效 | 状态 | URL |
|---|---|---|---|---|---|---|---|---|
| `src_gb17930_2016` | A | GB 17930-2016 车用汽油 | 国家标准化管理委员会 / 国家能源局 | 国家标准 | 2016-12-23 | 2016-12-23 | 现行 | https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=C45A3554980A86E41F5AA4C6F3D48DC1 |
| `src_gb19147_2016` | A | GB 19147-2016 车用柴油 | 国家标准化管理委员会 | 国家标准 | 2016-12-23 | 2016-12-23 | 现行（文本附第 1 号修改单） | https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=88F31AEECC7F7AE17C5A99496E532D2A |
| `src_gb6537_2025` | A | GB 6537-2025 3 号喷气燃料 | 国家标准化管理委员会 | 国家标准 | 2025-08-29 | 2026-09-01 | 现行（未到实施日） | https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=8B63EF2C1F0F859A9D65D0CCFD5F75CF |
| `src_gb11174_2025` | A | GB 11174-2025 液化石油气 | 国家标准化管理委员会 | 国家标准 | 2025-10-05 | 2026-11-01 | 现行（未到实施日） | https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=A4B1C60A5C05E8865D256C519BA08903 |
| `src_gbt15180_2025` | A | GB/T 15180-2025 重交通道路石油沥青 | 国家标准化管理委员会 | 国家标准 | 2025-02-28 | 2025-09-01 | 现行 | https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=A116AACC96891074363DB3AB08A886E1 |
| `src_gbt446_2023` | A | GB/T 446-2023 全精炼石蜡 | 国家标准化管理委员会 | 国家标准 | 2023-09-07 | 2024-04-01 | 现行 | https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=A4B1C60A5C05E8865D256C519BA08903 |
| `src_sinopec_lpg` | B | 中国石化产品与服务 · 液化石油气 | 中国石油化工集团有限公司 | 企业公开产品资料 | — | — | 企业公开产品资料 | http://www.sinopec.com/listco/000/000/041/41690.shtml |
| `src_sinopec_asphalt` | B | 中国石化产品与服务 · 沥青 | 中国石油化工集团有限公司 | 企业公开产品资料 | — | — | 企业公开产品资料 | http://www.sinopec.com/listco/000/000/041/41693.shtml |
| `src_sinopec_coke` | B | 中国石化产品与服务 · 石油焦 | 中国石油化工集团有限公司 | 企业公开产品资料 | — | — | 企业公开产品资料 | http://www.sinopec.com/listco/000/000/041/41692.shtml |
| `src_eia_refining` | A | Refining crude oil — the refining process | U.S. Energy Information Administration | 政府公开说明页 | — | — | 政府公开说明页 | https://www.eia.gov/energyexplained/oil-and-petroleum-products/refining-crude-oil-the-refining-process.php |
| `src_eia_hydrocracking` | A | Hydrocracking is an important source of diesel and jet fuel | U.S. Energy Information Administration | 政府公开分析文章 | 2013-01-18 | — | 政府公开分析文章 | https://www.eia.gov/todayinenergy/detail.php?id=9650 |
| `src_psu_blending` | C | FSC 432: Product Blending | The Pennsylvania State University | 高校课程公开页面 | — | — | 高校课程公开页面 | https://courses.ems.psu.edu/fsc432/node/738 |
| `src_psu_dewaxing` | C | FSC 432: Solvent Dewaxing | The Pennsylvania State University | 高校课程公开页面 | — | — | 高校课程公开页面 | https://courses.ems.psu.edu/fsc432/node/542 |
| `src_psu_deasphalting` | C | FSC 432: Deasphalting Process | The Pennsylvania State University | 高校课程公开页面 | — | — | 高校课程公开页面 | https://courses.ems.psu.edu/fsc432/node/540 |
| `src_psu_hds` | C | FSC 432: Hydrodesulfurization | The Pennsylvania State University | 高校课程公开页面 | — | — | 高校课程公开页面 | https://courses.ems.psu.edu/fsc432/node/564 |
| `src_psu_reforming` | C | FSC 432: Catalytic Reforming | The Pennsylvania State University | 高校课程公开页面 | — | — | 高校课程公开页面 | https://courses.ems.psu.edu/fsc432/node/551 |
| `src_psu_isomerization` | C | FSC 432: Isomerization | The Pennsylvania State University | 高校课程公开页面 | — | — | 高校课程公开页面 | https://courses.ems.psu.edu/fsc432/node/727 |
| `src_iea_petrochemicals` | B | The Future of Petrochemicals | International Energy Agency | 国际组织公开报告 | 2018 | — | 国际组织公开报告 | https://www.iea.org/reports/the-future-of-petrochemicals |
| `src_axens_kerosene` | B | Kerosene sweetening & hydrotreating | Axens | 企业公开技术页面 | — | — | 企业公开技术页面 | https://www.axens.net/expertise/oil-refining/kerosene-sweetening-hydrotreating |
| `src_pdh_review` | C | Research Progress on Propylene Preparation by Propane Dehydrogenation | Molecules（开放获取综述） | 同行评议论文 | 2023-04-20 | — | 同行评议论文（开放获取） | https://pmc.ncbi.nlm.nih.gov/articles/PMC10142202/ |
| `src_pmc_meltspun` | C | Melt-Spun Fibers for Textile Applications | Materials（开放获取综述） | 同行评议论文 | 2020-09-25 | — | 同行评议论文（开放获取） | https://pmc.ncbi.nlm.nih.gov/articles/PMC7579636/ |
| `src_sciencedirect_polyester` | C | Polyester Fiber — an overview | ScienceDirect Topics | 专业技术参考聚合页 | — | — | 专业技术参考聚合页 | https://www.sciencedirect.com/topics/engineering/polyester-fiber |
| `src_hp_paraffin` | C | Paraffin wax: a detailed look at its production process | Hydrocarbon Processing | 行业技术文章 | 2024-07 | — | 行业技术文章 | https://www.hydrocarbonprocessing.com/news/2024/07/digital-feature-paraffin-wax-a-detailed-look-at-its-production-process/ |

来源等级口径：A=国家/政府官方文件；B=企业或国际组织正式技术资料；C=高校教材/论文/专业技术出版；
D=商业网站/百科/媒体（首期未用 D 级单独支撑关键事实）。

## 2. 事实—来源绑定

审核状态口径：`source_verified` = 已读取来源正文并核对所述内容；`draft` = 仅标题级/目录级依据，
或需要补标准原文；`technical_reviewed` / `approved` 首期均未使用（需人工审核或项目负责人确认）。

### 2.1 A 类产品

| factId | 事实类型 | 来源 | 审核 |
|---|---|---|---|
| `f_gasoline_def` | definition | `src_gb17930_2016` | source_verified |
| `f_gasoline_std` | standard | `src_gb17930_2016` | source_verified |
| `f_gasoline_blend` | route | `src_eia_refining`, `src_psu_blending` | source_verified |
| `f_gasoline_components` | route | `src_psu_blending`, `src_eia_refining` | source_verified |
| `f_gasoline_octane` | characteristics | `src_psu_blending` | source_verified |
| `f_gasoline_use` | use | `src_gb17930_2016` | source_verified |
| `f_diesel_def` | definition | `src_gb19147_2016`, `src_eia_hydrocracking` | source_verified |
| `f_diesel_std` | standard | `src_gb19147_2016` | source_verified |
| `f_diesel_hdt` | route | `src_psu_hds`, `src_eia_refining` | source_verified |
| `f_diesel_hc` | route | `src_eia_hydrocracking` | source_verified |
| `f_diesel_use` | use | `src_gb19147_2016` | source_verified |
| `f_jet_def` | definition | `src_gb6537_2025` | source_verified |
| `f_jet_std` | standard | `src_gb6537_2025` | source_verified |
| `f_jet_hdt` | route | `src_axens_kerosene` | source_verified |
| `f_jet_hc` | route | `src_eia_hydrocracking` | source_verified |
| `f_jet_use` | use | `src_gb6537_2025` | source_verified |

### 2.2 B 类产品

| factId | 事实类型 | 来源 | 审核 |
|---|---|---|---|
| `f_lpg_def` | definition | `src_gb11174_2025`, `src_sinopec_lpg` | source_verified |
| `f_lpg_sources_refinery` | route | `src_sinopec_lpg` | source_verified |
| `f_lpg_sources_ngl` | route | `src_sinopec_lpg` | source_verified |
| `f_lpg_comp` | composition | `src_sinopec_lpg` | source_verified |
| `f_lpg_use` | use | `src_sinopec_lpg`, `src_gb11174_2025` | source_verified |
| `f_lube_def` | definition | `src_psu_dewaxing` | source_verified |
| `f_lube_route_extraction` | route | `src_psu_dewaxing` | draft |
| `f_lube_route_dewax` | route | `src_psu_dewaxing` | source_verified |
| `f_lube_use` | use | `src_psu_dewaxing` | draft |
| `f_asphalt_def` | definition | `src_psu_deasphalting`, `src_gbt15180_2025` | source_verified |
| `f_asphalt_std` | standard | `src_gbt15180_2025` | source_verified |
| `f_asphalt_route` | route | `src_psu_deasphalting` | source_verified |
| `f_asphalt_use` | use | `src_gbt15180_2025`, `src_sinopec_asphalt` | source_verified |
| `f_paraffin_def` | definition | `src_hp_paraffin` | source_verified |
| `f_paraffin_std` | standard | `src_gbt446_2023` | source_verified |
| `f_paraffin_route` | route | `src_hp_paraffin` | source_verified |
| `f_paraffin_use` | use | `src_hp_paraffin` | draft |
| `f_coke_def` | definition | `src_sinopec_coke` | source_verified |
| `f_coke_route` | route | `src_sinopec_coke` | source_verified |
| `f_coke_use` | use | `src_sinopec_coke` | source_verified |

### 2.3 C 类产品

| factId | 事实类型 | 来源 | 审核 |
|---|---|---|---|
| `f_naphtha_def` | definition | `src_eia_refining` | source_verified |
| `f_naphtha_sources` | route | `src_eia_refining`, `src_eia_hydrocracking` | source_verified |
| `f_naphtha_petchem` | route | `src_iea_petrochemicals`, `src_eia_refining` | source_verified |
| `f_ethylene_def` | definition | `src_iea_petrochemicals` | source_verified |
| `f_ethylene_sources` | route | `src_iea_petrochemicals` | source_verified |
| `f_ethylene_mto` | route | `src_iea_petrochemicals` | source_verified |
| `f_ethylene_use` | use | `src_iea_petrochemicals` | draft |
| `f_propylene_def` | definition | `src_pdh_review` | source_verified |
| `f_propylene_sources` | route | `src_pdh_review` | source_verified |
| `f_propylene_pdh` | route | `src_pdh_review` | source_verified |
| `f_propylene_mto` | route | `src_iea_petrochemicals` | source_verified |
| `f_propylene_use` | use | `src_pdh_review` | source_verified |
| `f_pe_def` | definition | `src_iea_petrochemicals` | draft |
| `f_pe_route` | route | `src_iea_petrochemicals` | draft |
| `f_pe_use` | use | `src_iea_petrochemicals` | draft |
| `f_pp_def` | definition | `src_pdh_review` | source_verified |
| `f_pp_route` | route | `src_pdh_review` | draft |
| `f_pp_use` | use | `src_pdh_review` | draft |
| `f_fiber_def` | definition | `src_pmc_meltspun`, `src_sciencedirect_polyester` | source_verified |
| `f_fiber_route` | route | `src_pmc_meltspun` | source_verified |
| `f_fiber_use` | use | `src_pmc_meltspun` | source_verified |

### 2.4 工艺事实

| factId | 来源 | 审核 |
|---|---|---|
| `f_atm_role` | `src_eia_refining` | source_verified |
| `f_vac_role` | `src_eia_refining` | source_verified |
| `f_hdt_jet_role` | `src_axens_kerosene` | source_verified |
| `f_hdt_diesel_role` | `src_psu_hds` | source_verified |
| `f_hdt_naphtha_role` | `src_eia_refining` | draft |
| `f_hc_role` | `src_eia_hydrocracking` | source_verified |
| `f_fcc_role` | `src_eia_refining` | source_verified |
| `f_reform_role` | `src_eia_refining`, `src_psu_reforming` | source_verified |
| `f_isom_role` | `src_psu_isomerization` | source_verified |
| `f_alkyl_role` | `src_eia_refining` | source_verified |
| `f_coking_role` | `src_sinopec_coke`, `src_eia_refining` | source_verified |
| `f_deasph_role` | `src_psu_deasphalting` | source_verified |
| `f_extract_role` | `src_psu_dewaxing` | draft |
| `f_dewax_role` | `src_psu_dewaxing` | source_verified |
| `f_deoil_role` | `src_hp_paraffin` | source_verified |
| `f_hydrofinish_role` | `src_psu_dewaxing` | draft |
| `f_blend_gasoline_role` | `src_psu_blending`, `src_eia_refining` | source_verified |
| `f_crack_role` | `src_iea_petrochemicals` | source_verified |
| `f_c3split_role` | `src_pdh_review` | draft |
| `f_ngl_role` | `src_sinopec_lpg` | source_verified |
| `f_pdh_role` | `src_pdh_review` | source_verified |
| `f_mto_role` | `src_iea_petrochemicals` | source_verified |
| `f_pe_poly_role` | `src_iea_petrochemicals` | draft |
| `f_pp_poly_role` | `src_pdh_review` | draft |
| `f_eo_role` | `src_iea_petrochemicals` | draft |
| `f_meg_role` | `src_sciencedirect_polyester` | draft |
| `f_pta_role` | `src_sciencedirect_polyester` | draft |
| `f_pet_role` | `src_sciencedirect_polyester` | source_verified |
| `f_spin_role` | `src_pmc_meltspun` | source_verified |

合计 86 条：68 条 `source_verified`、18 条 `draft`。其中产品事实 57 条、工艺事实 29 条。

## 3. 核验记录

### 3.1 已做的核验

1. **标准状态**：在 `openstd.samr.gov.cn` 逐条查询 GB 17930-2016、GB 19147-2016、GB 6537-2025、
   GB 11174-2025、GB/T 15180-2025、GB/T 446-2023，确认均为「现行」，并记录发布/实施日期。
   其中 GB 6537-2025、GB 11174-2025 尚未到实施日，展示时必须提示。
2. **EIA 正文**：读取炼油工艺说明页与 2013-01-18 加氢裂化专文，确认 separation/conversion/treatment、
   常压/减压蒸馏、FCC、加氢裂化、烷基化、重整、调合等关系。
3. **PSU 课程页**：读取 Product Blending、Solvent Dewaxing、Deasphalting、Hydrodesulfurization、
   Catalytic Reforming、Isomerization 页面正文；FCC/烷基化/焦化等页面只作目录级引用时，相关事实保守标 draft。
4. **中石化产品页**：读取 LPG、沥青、石油焦三页正文，记录组成、工艺、用途与标准引用。
5. **开放获取论文**：PDH 综述（Molecules 2023）读取丙烯来源、Oleflex/Catofin 工艺参数；
   熔融纺丝综述（Materials 2020）读取 PET 干燥、挤出、纺丝、拉伸关系。
6. **失败来源**：MDPI PET 专文返回 403，住友化学 PP 工艺 PDF 返回不支持的内容类型；
   两者均未作为已核验来源，相关事实降级 draft。

### 3.2 已知冲突与处理

| 冲突 | 处理 |
|---|---|
| 中石化沥青页引用 GB/T 15180-2010 | 现行标准为 GB/T 15180-2025；数据以 2025 版为标准来源，企业页只作产品信息 |
| PSU 部分页面只有标题/目录可见 | 对应事实标 draft，不宣称已读正文 |
| EIA 加氢裂化文章发布于 2013 | 作为工艺关系依据（A 级）；不用于引用最新产能/价格数据 |
| GB 6537-2025、GB 11174-2025 未到实施日 | 数据保留标准身份与实施日期；UI 展示时需加「即将实施」提示 |

## 4. 不能访问或未确认的内容

- 未取得任何标准的完整条文 PDF；标准来源只核验了「标准身份、状态、适用范围、发布/实施日期」。
  因此产品标准相关的具体限值（硫含量、辛烷值、闪点等）**没有**被写成 Fact 数值；
  如后续需要，必须补标准原文并逐条登记。
- 聚乙烯/聚丙烯的具体聚合工艺（气相流化床、本体法、淤浆法）未取得可定位的正文，
  相关事实为 draft。
- 乙二醇、PTA 的工艺条件未逐段核验，仅保留「PTA + MEG 缩聚」这一已核验关系。
- 石蜡用途分类缺少标准/协会级来源，标 draft。

## 5. 复现核验的方法

1. 打开 `sources.js`，按 `url` 逐条访问；`retrieved` 字段记录最近核验日期。
2. 打开 `facts.js`，检查每条 Fact 的 `sourceRefs` 与 `locator`；`reviewStatus=draft` 的条目
   不得在正式可信展示中当作已审核内容。
3. 运行 `node scienceagent/tools/validate-product-lineage.mjs` 确认来源引用、D 级来源限制与
   事实归属未破坏。
4. 任何新增来源或事实，必须先补 `sources.js` 条目，再改 `facts.js`，最后跑校验；
   禁止先写结论后补来源。
