/* 石油产品数字展厅 · 只读数据适配层（阶段 1 独立原型）
 *
 * 目的：把已存在的 ProductLineage 数据模块适配成展厅/路线图需要的视图模型。
 * 约束：
 *   - 只读 window.ProductLineage*，不复制、不改写工艺事实；
 *   - draft/retired 的呈现方式完全交给 admission-rules.js；
 *   - 本文件不依赖 THREE、不写 DOM，可在控制台单独检查。
 */
(function (global) {
  'use strict';

  var Data = global.ProductLineageData;
  var Graph = global.ProductLineageGraph;
  var Routes = global.ProductLineageRoutes;
  var Admission = global.ProductLineageAdmission;
  var Processes = global.ProductLineageProcesses;

  if (!Data || !Graph || !Routes || !Admission || !Processes) {
    throw new Error('产品谱系数据模块未完整加载：需要 data/{sources,products,processes,facts,graph,routes,index,admission-rules}.js');
  }

  var processMap = {};
  (Processes.all || []).forEach(function (p) { if (p && p.processId) processMap[p.processId] = p; });

  var categoryMeta = {
    refining_product: {
      key: 'refining',
      label: '燃料产品',
      en: 'REFINING PRODUCT',
      color: '#c98a52',
      tint: 'rgba(201, 138, 82, 0.16)'
    },
    specialty_oil_byproduct: {
      key: 'specialty',
      label: '特种油品及副产品',
      en: 'SPECIALTY OIL',
      color: '#93a08a',
      tint: 'rgba(147, 160, 138, 0.16)'
    },
    petrochemical_feedstock: {
      key: 'feedstock',
      label: '石化原料',
      en: 'PETROCHEMICAL FEEDSTOCK',
      color: '#6f9e98',
      tint: 'rgba(111, 158, 152, 0.16)'
    },
    chemical_intermediate: {
      key: 'intermediate',
      label: '化工中间体',
      en: 'CHEMICAL INTERMEDIATE',
      color: '#8b93b8',
      tint: 'rgba(139, 147, 184, 0.16)'
    },
    downstream_material: {
      key: 'downstream',
      label: '下游化工材料',
      en: 'DOWNSTREAM MATERIAL',
      color: '#b78a9c',
      tint: 'rgba(183, 138, 156, 0.16)'
    }
  };

  var nodeTypeMeta = {
    feedstock: { label: '进料', en: 'FEEDSTOCK', color: '#b28f58' },
    fraction: { label: '馏分', en: 'FRACTION', color: '#5f9b94' },
    process: { label: '工艺', en: 'PROCESS', color: '#6e8fa8' },
    intermediate: { label: '中间体', en: 'INTERMEDIATE', color: '#8d86ad' },
    blend: { label: '调合', en: 'BLEND', color: '#c49a4f' },
    product: { label: '产品', en: 'PRODUCT', color: '#c9b184' },
    placeholder: { label: '示意占位', en: 'PLACEHOLDER', color: '#c9826a' }
  };

  var exhibits = [
    {
      productId: 'gasoline',
      no: '01',
      model: 'gasoline',
      caption: '透明取样罐 / 琥珀色液体',
      routeGroup: 'gasoline',
      scale: 1
    },
    {
      productId: 'lpg',
      no: '02',
      model: 'lpg',
      caption: '立式压力钢瓶 / 阀门与压力表',
      routeGroup: null,
      scale: 1
    },
    {
      productId: 'asphalt',
      no: '03',
      model: 'asphalt',
      caption: '黑亮黏稠样块 / 流挂边缘',
      routeGroup: null,
      scale: 1
    },
    {
      productId: 'paraffin_wax',
      no: '04',
      model: 'wax',
      caption: '乳白半透明蜡块 / 切片',
      routeGroup: null,
      scale: 1
    },
    {
      productId: 'petroleum_coke',
      no: '05',
      model: 'coke',
      caption: '不规则多孔炭质块体',
      routeGroup: null,
      scale: 1
    },
    {
      productId: 'ethylene',
      no: '06',
      model: 'ethylene',
      caption: 'C₂H₄ 球棍模型 / 低温储罐',
      routeGroup: null,
      scale: 1
    },
    {
      productId: 'synthetic_fiber',
      no: '07',
      model: 'fiber',
      caption: '长丝线轴 / 纤维束 / 织物样片',
      routeGroup: 'fiber',
      scale: 1
    }
  ];

  var routeGroups = {
    gasoline: {
      key: 'gasoline',
      productId: 'gasoline',
      nav: '汽油调合',
      title: '汽油多组分调合',
      kicker: 'MULTI-COMPONENT BLENDING',
      lede: '五路已准入组分汇入调合池，经调合工艺得到汽油。调合比例与辛烷值/蒸气压为非线性关系，图只表达来源与汇合关系。',
      routeIds: ['r_gasoline_blend'],
      map: 'gasoline',
      navOrder: 1
    },
    propylene: {
      key: 'propylene',
      productId: 'propylene',
      nav: '丙烯来源',
      title: '丙烯多来源',
      kicker: 'MULTI-SOURCE PROPYLENE',
      lede: '裂解联产与 FCC 副产属于石油基来源，PDH 与 MTO 是不同原料基础的补充路线；泳道与线型区分来源性质，不把四条路线伪装成同一炼厂串联。',
      routeIds: ['r_propylene_cracking', 'r_propylene_fcc', 'r_propylene_pdh', 'r_propylene_mto'],
      map: 'propylene',
      navOrder: 2
    },
    fiber: {
      key: 'fiber',
      productId: 'synthetic_fiber',
      nav: '聚酯纤维',
      title: '聚酯纤维双原料汇合',
      kicker: 'DUAL-FEED POLYESTER',
      lede: 'PX 经氧化得到 PTA；乙烯经 EO、MEG 得到乙二醇。两路单体在缩聚工序汇合生成 PET，再经熔融纺丝与拉伸得到聚酯纤维。',
      routeIds: ['r_polyester_fiber'],
      map: 'fiber',
      navOrder: 3
    }
  };

  function product(id) {
    return Data.getProduct ? Data.getProduct(id) : null;
  }

  function categoryOf(p) {
    return categoryMeta[p && p.category] || {
      key: 'unknown',
      label: '未分类',
      en: 'UNCLASSIFIED',
      color: '#8a9299',
      tint: 'rgba(138, 146, 153, 0.14)'
    };
  }

  function cleanSentence(text, max) {
    if (!text) return '';
    var s = String(text).replace(/\s+/g, ' ').trim();
    var end = s.indexOf('。');
    if (end > 0) s = s.slice(0, end + 1);
    if (s.length > max) s = s.slice(0, max - 1).replace(/[，、；：,;:]+$/, '') + '…';
    return s;
  }

  function summaryOf(p) {
    return cleanSentence(p && p.definition, 58);
  }

  function admissionOf(route) {
    return Admission.routeAdmission(route, { graph: Graph, processes: Processes });
  }

  function nodeOf(nodeId) {
    var n = Graph.nodeById ? Graph.nodeById[nodeId] : null;
    if (!n) return null;
    var proc = n.processId ? processMap[n.processId] : null;
    var type = nodeTypeMeta[n.nodeType] || nodeTypeMeta.intermediate;
    return {
      nodeId: n.nodeId,
      label: n.label || (proc && proc.name) || nodeId,
      nodeType: n.nodeType,
      processId: n.processId || null,
      productId: n.productId || null,
      type: type,
      process: proc,
      status: proc ? proc.reviewStatus : null,
      statusLabel: proc
        ? (Admission.isFormalStatus(proc.reviewStatus) ? '已核验' : (proc.reviewStatus === 'retired' ? '已退休' : '待核验'))
        : null,
      pending: proc ? !Admission.isFormalStatus(proc.reviewStatus) : false,
      description: proc ? proc.description : ''
    };
  }

  function edgeOf(edgeId) {
    var e = Graph.edgeById ? Graph.edgeById[edgeId] : null;
    return e || null;
  }

  /* 节点说明：只使用数据中的工艺描述/事实，不从 UI 补写结论。 */
  function nodeDetail(nodeId) {
    var n = nodeOf(nodeId);
    if (!n) return null;
    var inEdges = (Graph.inEdges ? Graph.inEdges(nodeId) : []).map(function (e) {
      return { edgeId: e.edgeId, label: (nodeOf(e.from) || {}).label || e.from, relation: e.relation };
    });
    var outEdges = (Graph.outEdges ? Graph.outEdges(nodeId) : []).map(function (e) {
      return { edgeId: e.edgeId, label: (nodeOf(e.to) || {}).label || e.to, relation: e.relation };
    });
    return {
      node: n,
      inEdges: inEdges,
      outEdges: outEdges,
      sourceNote: n.processId
        ? 'processes.js · ' + n.processId
        : 'graph.js · 物料/产品节点'
    };
  }

  function factsForProduct(productId) {
    var list = Data.factsFor ? Data.factsFor('product', productId) : [];
    return (list || []).map(function (f) {
      var srcs = (f.sourceRefs || []).map(function (id) { return Data.getSource ? Data.getSource(id) : null; }).filter(Boolean);
      return {
        factId: f.factId,
        type: f.factType,
        text: f.factText,
        status: f.reviewStatus,
        formal: Admission.isFormalStatus(f.reviewStatus),
        sourceTitles: srcs.map(function (s) { return s.title; }),
        locator: f.locator || ''
      };
    });
  }

  var factTypeLabels = {
    definition: '定义',
    standard: '标准',
    route: '工艺路线',
    characteristics: '性质',
    use: '用途',
    composition: '组成'
  };

  function productDetail(productId) {
    var p = product(productId);
    if (!p) return null;
    var facts = factsForProduct(productId);
    var formalFacts = facts.filter(function (f) { return f.formal; });
    var routes = (p.routeIds || []).map(function (id) { return Routes.get(id); }).filter(Boolean).map(function (r) {
      return { route: r, admission: admissionOf(r) };
    });
    return {
      product: p,
      category: categoryOf(p),
      summary: summaryOf(p),
      formalFacts: formalFacts,
      pendingFactCount: facts.length - formalFacts.length,
      facts: facts,
      factTypeLabels: factTypeLabels,
      routes: routes,
      standards: (p.standardRefs || []).slice(),
      sourceNote: 'products.js / facts.js · 审核状态：' + (p.reviewStatus || '未登记')
    };
  }

  function routeMeta(route) {
    var adm = admissionOf(route);
    var p = product(route.productId);
    return {
      route: route,
      admission: adm,
      product: p,
      productName: p ? p.name : route.productId,
      category: categoryOf(p)
    };
  }

  function groupForProduct(productId) {
    var key = null;
    Object.keys(routeGroups).some(function (k) {
      if (routeGroups[k].productId === productId) { key = k; return true; }
      return false;
    });
    return key ? routeGroups[key] : null;
  }

  function groupMeta(key) {
    var g = routeGroups[key];
    if (!g) return null;
    var metas = g.routeIds.map(function (id) {
      var r = Routes.get(id);
      return r ? routeMeta(r) : null;
    }).filter(Boolean);
    var pending = [];
    metas.forEach(function (m) {
      m.admission.pendingProcesses.forEach(function (p) {
        if (pending.indexOf(p.processId) === -1) pending.push(p.processId);
      });
    });
    return {
      group: g,
      routes: metas,
      pendingProcessIds: pending,
      visible: metas.length > 0,
      state: metas.some(function (m) { return m.admission.presentation === 'mixed'; }) ? 'mixed'
        : (metas.every(function (m) { return m.admission.presentation === 'formal'; }) ? 'formal' : 'hidden')
    };
  }

  var navGroups = Object.keys(routeGroups).map(function (k) { return routeGroups[k]; })
    .sort(function (a, b) { return a.navOrder - b.navOrder; });

  global.AtlasData = {
    version: 1,
    categoryMeta: categoryMeta,
    nodeTypeMeta: nodeTypeMeta,
    factTypeLabels: factTypeLabels,
    exhibits: exhibits,
    routeGroups: routeGroups,
    navGroups: navGroups,
    product: product,
    categoryOf: categoryOf,
    summaryOf: summaryOf,
    productDetail: productDetail,
    nodeOf: nodeOf,
    nodeDetail: nodeDetail,
    edgeOf: edgeOf,
    routeMeta: routeMeta,
    admissionOf: admissionOf,
    groupForProduct: groupForProduct,
    groupMeta: groupMeta,
    routesForProduct: function (productId) {
      return (Routes.forProduct ? Routes.forProduct(productId) : []).map(routeMeta);
    },
    validation: Data.validation || null
  };
})(window);
