/* 石油产品谱系 · 数据校验器（阶段 1）
 *
 * 覆盖任务要求的 10 条 DAG 校验，以及事实/来源、路线视图、设备映射与层级一致性。
 * 既可在浏览器里（window.ProductLineageValidate(data)）调用，也可被 CLI 以纯函数方式加载。
 *
 * 返回：{ ok, errors:[{code,message,ref}], warnings:[...], stats:{...} }
 */
(function (global) {
  'use strict';

  var GRADES = ['A', 'B', 'C', 'D'];
  var REVIEW = ['draft', 'source_verified', 'technical_reviewed', 'approved', 'retired'];
  var TIERS = ['A', 'B', 'C'];
  var CATEGORIES = ['refining_product', 'specialty_oil_byproduct', 'petrochemical_feedstock', 'chemical_intermediate', 'downstream_material'];
  var NODE_TYPES = ['feedstock', 'fraction', 'process', 'intermediate', 'blend', 'product'];
  var RELATIONS = ['feed', 'produces', 'split', 'blend_component', 'treatment', 'alternative'];
  var ROUTE_KINDS = ['primary', 'alternative', 'blend'];
  var MAPPING_STATUSES = ['verified', 'partial', 'visual_only', 'none'];
  var HOTSPOTS = ['atm', 'vacuum', 'heater', 'feed'];
  var LAYER_FOR = {
    naphtha: 'petrochemical_feedstock',
    ethylene: 'chemical_intermediate',
    propylene: 'chemical_intermediate',
    polyethylene: 'downstream_material',
    polypropylene: 'downstream_material',
    synthetic_fiber: 'downstream_material'
  };

  function has(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }
  function isNonEmptyString(v) { return typeof v === 'string' && v.trim() !== ''; }
  function isArray(v) { return Array.isArray(v); }

  function validate(input) {
    var errors = [];
    var warnings = [];
    var stats = {};

    function err(code, message, ref) { errors.push({ code: code, message: message, ref: ref || null }); }
    function warn(code, message, ref) { warnings.push({ code: code, message: message, ref: ref || null }); }

    var sources = input.sources || [];
    var products = input.products || [];
    var processes = input.processes || [];
    var facts = input.facts || [];
    var graph = input.graph || {};
    var routes = input.routes || [];
    var devices = input.devices || [];

    var sourceById = {};
    var productById = {};
    var processById = {};
    var factById = {};
    var nodeById = {};
    var edgeById = {};
    var routeById = {};
    var mappingByProcess = {};

    /* ---------- 来源 ---------- */
    sources.forEach(function (s) {
      if (!isNonEmptyString(s.sourceId)) { err('SOURCE_ID', '来源缺少 sourceId', s); return; }
      if (sourceById[s.sourceId]) err('SOURCE_DUPLICATE', '来源 ID 重复：' + s.sourceId, s.sourceId);
      sourceById[s.sourceId] = s;
      ['title', 'org', 'type', 'url'].forEach(function (k) {
        if (!isNonEmptyString(s[k])) err('SOURCE_FIELD', '来源 ' + s.sourceId + ' 缺少字段 ' + k, s.sourceId);
      });
      if (GRADES.indexOf(s.grade) < 0) err('SOURCE_GRADE', '来源 ' + s.sourceId + ' 的 grade 非法：' + s.grade, s.sourceId);
      if (s.status === 'approved') err('SOURCE_APPROVED', '来源不得自行声明 approved：' + s.sourceId, s.sourceId);
      if (!isArray(s.supports)) warn('SOURCE_SUPPORTS', '来源 ' + s.sourceId + ' 未声明 supports[]', s.sourceId);
    });
    stats.sources = sources.length;

    /* ---------- 产品 ---------- */
    products.forEach(function (p) {
      if (!isNonEmptyString(p.productId)) { err('PRODUCT_ID', '产品缺少 productId', p); return; }
      if (productById[p.productId]) err('PRODUCT_DUPLICATE', '产品 ID 重复：' + p.productId, p.productId);
      productById[p.productId] = p;
      if (TIERS.indexOf(p.tier) < 0) err('PRODUCT_TIER', '产品 ' + p.productId + ' 的 tier 非法：' + p.tier, p.productId);
      if (CATEGORIES.indexOf(p.category) < 0) err('PRODUCT_CATEGORY', '产品 ' + p.productId + ' 的 category 非法：' + p.category, p.productId);
      if (!isNonEmptyString(p.definition)) err('PRODUCT_DEF', '产品 ' + p.productId + ' 缺少定义', p.productId);
      if (!isArray(p.feedstock) || !p.feedstock.length) err('PRODUCT_FEED', '产品 ' + p.productId + ' 未声明原料/馏分', p.productId);
      if (!isArray(p.characteristics) || !p.characteristics.length) warn('PRODUCT_CHAR', '产品 ' + p.productId + ' 未声明特点', p.productId);
      if (!isArray(p.uses) || !p.uses.length) warn('PRODUCT_USE', '产品 ' + p.productId + ' 未声明用途', p.productId);
      if (!isArray(p.routeIds) || !p.routeIds.length) err('PRODUCT_ROUTE', '产品 ' + p.productId + ' 未声明 routeIds', p.productId);
      if (!isArray(p.factIds) || !p.factIds.length) err('PRODUCT_FACT', '产品 ' + p.productId + ' 未声明 factIds', p.productId);
      if (REVIEW.indexOf(p.reviewStatus) < 0) err('PRODUCT_REVIEW', '产品 ' + p.productId + ' 的 reviewStatus 非法：' + p.reviewStatus, p.productId);
      if (p.reviewStatus === 'approved') err('PRODUCT_APPROVED', '产品不得自行声明 approved：' + p.productId, p.productId);
      if (LAYER_FOR[p.productId] && LAYER_FOR[p.productId] !== p.category) {
        err('PRODUCT_LAYER', '产品 ' + p.productId + ' 的 category 与层级约定不一致：期望 ' + LAYER_FOR[p.productId] + '，实际 ' + p.category, p.productId);
      }
    });
    stats.products = products.length;

    /* ---------- 工艺 ---------- */
    processes.forEach(function (pr) {
      if (!isNonEmptyString(pr.processId)) { err('PROCESS_ID', '工艺缺少 processId', pr); return; }
      if (processById[pr.processId]) err('PROCESS_DUPLICATE', '工艺 ID 重复：' + pr.processId, pr.processId);
      processById[pr.processId] = pr;
      if (pr.nodeId !== 'n_' + pr.processId) err('PROCESS_NODE', '工艺 ' + pr.processId + ' 的 nodeId 应为 n_' + pr.processId, pr.processId);
      if (!isArray(pr.inputs) || !pr.inputs.length) err('PROCESS_INPUT', '工艺 ' + pr.processId + ' 缺少输入', pr.processId);
      if (!isArray(pr.outputs) || !pr.outputs.length) err('PROCESS_OUTPUT', '工艺 ' + pr.processId + ' 缺少输出', pr.processId);
      if (!isArray(pr.factIds) || !pr.factIds.length) err('PROCESS_FACT', '工艺 ' + pr.processId + ' 未声明 factIds', pr.processId);
      if (REVIEW.indexOf(pr.reviewStatus) < 0) err('PROCESS_REVIEW', '工艺 ' + pr.processId + ' 的 reviewStatus 非法：' + pr.reviewStatus, pr.processId);
      if (pr.reviewStatus === 'approved') err('PROCESS_APPROVED', '工艺不得自行声明 approved：' + pr.processId, pr.processId);
    });
    stats.processes = processes.length;

    /* ---------- 事实 ---------- */
    facts.forEach(function (f) {
      if (!isNonEmptyString(f.factId)) { err('FACT_ID', '事实缺少 factId', f); return; }
      if (factById[f.factId]) err('FACT_DUPLICATE', '事实 ID 重复：' + f.factId, f.factId);
      factById[f.factId] = f;
      if (f.subjectType !== 'product' && f.subjectType !== 'process') err('FACT_SUBJECT_TYPE', '事实 ' + f.factId + ' 的 subjectType 非法：' + f.subjectType, f.factId);
      if (f.subjectType === 'product' && !productById[f.subjectId]) err('FACT_SUBJECT', '事实 ' + f.factId + ' 指向不存在的产品：' + f.subjectId, f.factId);
      if (f.subjectType === 'process' && !processById[f.subjectId]) err('FACT_SUBJECT', '事实 ' + f.factId + ' 指向不存在的工艺：' + f.subjectId, f.factId);
      if (!isNonEmptyString(f.factType)) err('FACT_TYPE', '事实 ' + f.factId + ' 缺少 factType', f.factId);
      if (!isNonEmptyString(f.factText)) err('FACT_TEXT', '事实 ' + f.factId + ' 缺少 factText', f.factId);
      if (!isArray(f.sourceRefs) || !f.sourceRefs.length) err('FACT_SOURCE', '事实 ' + f.factId + ' 未绑定来源', f.factId);
      (f.sourceRefs || []).forEach(function (sid) {
        if (!sourceById[sid]) err('FACT_SOURCE_REF', '事实 ' + f.factId + ' 引用了不存在的来源：' + sid, f.factId);
      });
      if (!isNonEmptyString(f.locator)) err('FACT_LOCATOR', '事实 ' + f.factId + ' 缺少条款/章节/表格定位信息', f.factId);
      if (REVIEW.indexOf(f.reviewStatus) < 0) err('FACT_REVIEW', '事实 ' + f.factId + ' 的 reviewStatus 非法：' + f.reviewStatus, f.factId);
      if (f.reviewStatus === 'approved') err('FACT_APPROVED', '事实不得自行声明 approved：' + f.factId, f.factId);
      if (f.reviewStatus === 'source_verified') {
        (f.sourceRefs || []).forEach(function (sid) {
          var src = sourceById[sid];
          if (src && src.grade === 'D') err('FACT_GRADE_D', '事实 ' + f.factId + ' 仅由 D 级来源支撑，却标为 source_verified', f.factId);
        });
      }
    });
    stats.facts = facts.length;

    /* ---------- 图节点 ---------- */
    (graph.nodes || []).forEach(function (n) {
      if (!isNonEmptyString(n.nodeId)) { err('NODE_ID', '图节点缺少 nodeId', n); return; }
      if (nodeById[n.nodeId]) err('NODE_DUPLICATE', '图节点 ID 重复：' + n.nodeId, n.nodeId);
      nodeById[n.nodeId] = n;
      if (NODE_TYPES.indexOf(n.nodeType) < 0) err('NODE_TYPE', '图节点 ' + n.nodeId + ' 的 nodeType 非法：' + n.nodeType, n.nodeId);
      if (n.nodeType === 'process' && !processById[n.processId || n.nodeId.slice(2)]) {
        if (!processById[n.nodeId.slice(2)]) err('NODE_PROCESS', '工艺节点 ' + n.nodeId + ' 找不到对应工艺', n.nodeId);
      }
      if (n.nodeType === 'product' && n.productId && !productById[n.productId]) {
        err('NODE_PRODUCT', '产品节点 ' + n.nodeId + ' 指向不存在的产品：' + n.productId, n.nodeId);
      }
    });
    stats.nodes = (graph.nodes || []).length;

    /* ---------- 图边 ---------- */
    (graph.edges || []).forEach(function (e) {
      if (!isNonEmptyString(e.edgeId)) { err('EDGE_ID', '图边缺少 edgeId', e); return; }
      if (edgeById[e.edgeId]) err('EDGE_DUPLICATE', '图边 ID 重复：' + e.edgeId, e.edgeId);
      edgeById[e.edgeId] = e;
      if (!nodeById[e.from]) err('EDGE_FROM', '边 ' + e.edgeId + ' 的起点不存在：' + e.from, e.edgeId);
      if (!nodeById[e.to]) err('EDGE_TO', '边 ' + e.edgeId + ' 的终点不存在：' + e.to, e.edgeId);
      if (RELATIONS.indexOf(e.relation) < 0) err('EDGE_RELATION', '边 ' + e.edgeId + ' 的 relation 非法：' + e.relation, e.edgeId);
      if (e.from === e.to) err('EDGE_SELF', '边 ' + e.edgeId + ' 是自环', e.edgeId);
    });
    stats.edges = (graph.edges || []).length;

    /* ---------- 路线 ---------- */
    routes.forEach(function (r) {
      if (!isNonEmptyString(r.routeId)) { err('ROUTE_ID', '路线缺少 routeId', r); return; }
      if (routeById[r.routeId]) err('ROUTE_DUPLICATE', '路线 ID 重复：' + r.routeId, r.routeId);
      routeById[r.routeId] = r;
      if (!productById[r.productId]) err('ROUTE_PRODUCT', '路线 ' + r.routeId + ' 指向不存在的产品：' + r.productId, r.routeId);
      if (ROUTE_KINDS.indexOf(r.kind) < 0) err('ROUTE_KIND', '路线 ' + r.routeId + ' 的 kind 非法：' + r.kind, r.routeId);
      if (!isArray(r.branches) || !r.branches.length) err('ROUTE_BRANCH', '路线 ' + r.routeId + ' 缺少分支', r.routeId);

      var terminal = 'n_' + r.productId;
      var lastNode = null;

      (r.branches || []).forEach(function (b) {
        var edges = (b.edges || []).map(function (id) { return edgeById[id]; });
        if (edges.some(function (e) { return !e; })) {
          err('ROUTE_EDGE_MISSING', '路线 ' + r.routeId + ' 的分支 ' + b.branchId + ' 引用了不存在的边', r.routeId);
          return;
        }
        if (!edges.length) { err('ROUTE_EMPTY', '路线 ' + r.routeId + ' 的分支 ' + b.branchId + ' 为空', r.routeId); return; }
        for (var i = 1; i < edges.length; i += 1) {
          if (edges[i - 1].to !== edges[i].from) {
            err('ROUTE_DISCONNECTED', '路线 ' + r.routeId + ' 的分支 ' + b.branchId + ' 在 ' + edges[i - 1].edgeId + ' 与 ' + edges[i].edgeId + ' 之间不连续', r.routeId);
          }
        }
        if (r.mergeNode) {
          if (edges[edges.length - 1].to !== r.mergeNode) {
            err('ROUTE_MERGE', '路线 ' + r.routeId + ' 的分支 ' + b.branchId + ' 未汇入 ' + r.mergeNode, r.routeId);
          }
        } else {
          lastNode = edges[edges.length - 1].to;
        }
      });

      if (r.mergeNode) {
        if (!nodeById[r.mergeNode]) err('ROUTE_MERGE_NODE', '路线 ' + r.routeId + ' 的 mergeNode 不存在：' + r.mergeNode, r.routeId);
        var tail = (r.tailEdges || []).map(function (id) { return edgeById[id]; });
        if (tail.some(function (e) { return !e; })) {
          err('ROUTE_TAIL_MISSING', '路线 ' + r.routeId + ' 的尾链引用了不存在的边', r.routeId);
        } else if (tail.length) {
          if (tail[0].from !== r.mergeNode) err('ROUTE_TAIL_START', '路线 ' + r.routeId + ' 的尾链未从 mergeNode 开始', r.routeId);
          for (var j = 1; j < tail.length; j += 1) {
            if (tail[j - 1].to !== tail[j].from) err('ROUTE_TAIL_DISCONNECTED', '路线 ' + r.routeId + ' 的尾链不连续', r.routeId);
          }
          lastNode = tail[tail.length - 1].to;
        } else {
          lastNode = r.mergeNode;
        }
      }

      if (lastNode && lastNode !== terminal) {
        err('ROUTE_TERMINAL', '路线 ' + r.routeId + ' 的终点是 ' + lastNode + '，不是产品节点 ' + terminal, r.routeId);
      }
      if (r.kind === 'alternative') {
        var hasAlt = (r.edgeIds || []).some(function (id) { return edgeById[id] && edgeById[id].relation === 'alternative'; });
        if (!hasAlt) err('ROUTE_ALT_EDGE', '替代路线 ' + r.routeId + ' 未包含 alternative 边', r.routeId);
      }
      if (r.kind !== 'alternative') {
        (r.edgeIds || []).forEach(function (id) {
          if (edgeById[id] && edgeById[id].relation === 'alternative') {
            err('ROUTE_ALT_IN_PRIMARY', '非替代路线 ' + r.routeId + ' 引用了 alternative 边 ' + id, r.routeId);
          }
        });
      }

      var p = productById[r.productId];
      if (p && isArray(p.routeIds) && p.routeIds.indexOf(r.routeId) < 0) {
        err('ROUTE_PRODUCT_BACKREF', '产品 ' + r.productId + ' 的 routeIds 未包含路线 ' + r.routeId, r.routeId);
      }
    });
    stats.routes = routes.length;

    /* ---------- 审核准入一致性 ---------- */
    /* 这些是 warning 而非 error：数据本身是“真实但未核验”，不应阻断校验；
       但必须显式记录，避免 draft 工艺被正式路线悄悄展示而无人知晓。
       渲染层的准入由 admission.js 统一处理，这里只负责让差异可见。 */
    (function checkAdmissionConsistency() {
      var FORMAL = { source_verified: true, technical_reviewed: true, approved: true };
      var procById = {};
      processes.forEach(function (pr) { procById[pr.processId] = pr; });
      var nodeById = {};
      (graph.nodes || []).forEach(function (n) { nodeById[n.nodeId] = n; });
      var edgeById = {};
      (graph.edges || []).forEach(function (e) { edgeById[e.edgeId] = e; });

      routes.forEach(function (r) {
        if (!FORMAL[r.reviewStatus]) return;
        var ids = [];
        (r.edgeIds || []).forEach(function (id) { ids.push(id); });
        (r.branches || []).forEach(function (b) { (b.edges || []).forEach(function (id) { ids.push(id); }); });
        (r.tailEdges || []).forEach(function (id) { ids.push(id); });
        var draft = [];
        ids.forEach(function (id) {
          var e = edgeById[id];
          if (!e) return;
          [e.from, e.to].forEach(function (nid) {
            var n = nodeById[nid];
            if (!n || n.nodeType !== 'process' || !n.processId) return;
            var pr = procById[n.processId];
            if (pr && !FORMAL[pr.reviewStatus] && draft.indexOf(pr.processId) < 0) draft.push(pr.processId);
          });
        });
        if (draft.length) {
          warn('ROUTE_DRAFT_PROCESS',
            '路线 ' + r.routeId + ' 标为 ' + r.reviewStatus + '，但引用了未准入工艺：' + draft.join(', ') +
            '（渲染层已降级为“含待核验环节”，请安排专业核验）', r.routeId);
        }
      });
    })();

    /* 产品 routeIds 与 factIds 交叉校验 */
    products.forEach(function (p) {
      (p.routeIds || []).forEach(function (rid) {
        var r = routeById[rid];
        if (!r) err('PRODUCT_ROUTE_MISSING', '产品 ' + p.productId + ' 引用了不存在的路线：' + rid, p.productId);
        else if (r.productId !== p.productId) err('PRODUCT_ROUTE_OWNER', '路线 ' + rid + ' 属于 ' + r.productId + '，却被 ' + p.productId + ' 引用', p.productId);
      });
      (p.factIds || []).forEach(function (fid) {
        var f = factById[fid];
        if (!f) err('PRODUCT_FACT_MISSING', '产品 ' + p.productId + ' 引用了不存在的事实：' + fid, p.productId);
        else if (f.subjectId !== p.productId) err('PRODUCT_FACT_OWNER', '事实 ' + fid + ' 不属于产品 ' + p.productId, p.productId);
      });
    });
    processes.forEach(function (pr) {
      (pr.factIds || []).forEach(function (fid) {
        var f = factById[fid];
        if (!f) err('PROCESS_FACT_MISSING', '工艺 ' + pr.processId + ' 引用了不存在的事实：' + fid, pr.processId);
        else if (f.subjectId !== pr.processId) err('PROCESS_FACT_OWNER', '事实 ' + fid + ' 不属于工艺 ' + pr.processId, pr.processId);
      });
    });

    /* ---------- DAG：可达性、环路、输入输出完整性 ---------- */
    var outgoing = {};
    var incoming = {};
    (graph.edges || []).forEach(function (e) {
      if (!nodeById[e.from] || !nodeById[e.to]) return;
      (outgoing[e.from] = outgoing[e.from] || []).push(e);
      (incoming[e.to] = incoming[e.to] || []).push(e);
    });

    var startNodes = (graph.nodes || []).filter(function (n) { return n.nodeType === 'feedstock'; });
    if (!startNodes.length) err('DAG_NO_FEEDSTOCK', '图中没有 feedstock 节点', null);
    var reachable = {};
    var queue = startNodes.map(function (n) { return n.nodeId; });
    queue.forEach(function (id) { reachable[id] = true; });
    while (queue.length) {
      var cur = queue.shift();
      (outgoing[cur] || []).forEach(function (e) {
        if (!reachable[e.to]) { reachable[e.to] = true; queue.push(e.to); }
      });
    }
    (graph.nodes || []).forEach(function (n) {
      if (!reachable[n.nodeId]) err('DAG_UNREACHABLE', '图节点 ' + n.nodeId + ' 从 feedstock 不可达', n.nodeId);
    });

    var color = {};
    function visit(id, stack) {
      color[id] = 1;
      (outgoing[id] || []).forEach(function (e) {
        if (color[e.to] === 1) {
          err('DAG_CYCLE', '存在未说明的环路：' + stack.concat([e.to]).join(' → '), e.edgeId);
        } else if (!color[e.to]) {
          visit(e.to, stack.concat([e.to]));
        }
      });
      color[id] = 2;
    }
    startNodes.forEach(function (n) { if (!color[n.nodeId]) visit(n.nodeId, [n.nodeId]); });

    (graph.nodes || []).forEach(function (n) {
      if (n.nodeType === 'process') {
        var ins = (incoming[n.nodeId] || []);
        var outs = (outgoing[n.nodeId] || []);
        if (!ins.length) err('DAG_PROCESS_INPUT', '工艺节点 ' + n.nodeId + ' 没有输入边', n.nodeId);
        if (!outs.length) err('DAG_PROCESS_OUTPUT', '工艺节点 ' + n.nodeId + ' 没有输出边', n.nodeId);
      }
      if (n.nodeType === 'product' && !(incoming[n.nodeId] || []).length) {
        err('DAG_PRODUCT_SOURCE', '产品节点 ' + n.nodeId + ' 没有来源边', n.nodeId);
      }
    });

    /* 汽油必须是多组分调合：至少 2 条 blend_component 边汇入调合节点，且对应路线有多分支 */
    var blendNode = nodeById['n_gasoline_blend'];
    if (!blendNode) {
      err('GASOLINE_BLEND_NODE', '缺少汽油调合节点 n_gasoline_blend', null);
    } else {
      var blendIns = (incoming['n_gasoline_blend'] || []).filter(function (e) { return e.relation === 'blend_component'; });
      if (blendIns.length < 2) err('GASOLINE_BLEND_COMPONENTS', '汽油调合节点至少需要 2 条 blend_component 输入，实际 ' + blendIns.length, null);
      var gRoute = routeById['r_gasoline_blend'];
      if (!gRoute || (gRoute.branches || []).length < 2) err('GASOLINE_ROUTE_BRANCHES', '汽油路线必须是多分支调合路线', 'r_gasoline_blend');
    }

    /* 下游化工材料不得直接来自常减压蒸馏 */
    ['n_polyethylene', 'n_polypropylene', 'n_synthetic_fiber', 'n_ethylene', 'n_propylene'].forEach(function (id) {
      (incoming[id] || []).forEach(function (e) {
        if (e.from === 'n_p_atm_distillation' || e.from === 'n_p_vacuum_distillation') {
          err('LAYER_SHORTCUT', '节点 ' + id + ' 被错误地直接连接到常减压蒸馏 ' + e.from, e.edgeId);
        }
      });
    });

    /* ---------- 设备映射 ---------- */
    devices.forEach(function (m) {
      if (!m.processId || !processById[m.processId]) {
        err('DEVICE_PROCESS', '设备映射指向不存在的工艺：' + m.processId, m.mappingId);
        return;
      }
      if (mappingByProcess[m.processId]) err('DEVICE_DUPLICATE', '工艺 ' + m.processId + ' 有多条设备映射', m.processId);
      mappingByProcess[m.processId] = m;
      if (!isNonEmptyString(m.mappingId) || m.mappingId !== 'dm_' + m.processId) {
        err('DEVICE_ID', '设备映射 ID 应为 dm_' + m.processId, m.mappingId);
      }
      if (MAPPING_STATUSES.indexOf(m.mappingStatus) < 0) err('DEVICE_STATUS', '设备映射 ' + m.mappingId + ' 的 mappingStatus 非法：' + m.mappingStatus, m.mappingId);
      if (m.locatable) {
        if (!m.deviceId) err('DEVICE_LOCATABLE_NO_DEVICE', '映射 ' + m.mappingId + ' 声称可定位但没有 deviceId', m.mappingId);
        if (!m.locator) err('DEVICE_LOCATABLE_NO_INTERFACE', '映射 ' + m.mappingId + ' 声称可定位但没有定位接口', m.mappingId);
        if (m.l4Hotspot && HOTSPOTS.indexOf(m.l4Hotspot) < 0) err('DEVICE_HOTSPOT', '映射 ' + m.mappingId + ' 的 l4Hotspot 非法：' + m.l4Hotspot, m.mappingId);
      }
      if (m.hasRealModel && !m.modelPath) err('DEVICE_MODEL_PATH', '映射 ' + m.mappingId + ' 声称有真实模型但缺少 modelPath', m.mappingId);
      if (m.representation === 'real' && !m.hasRealModel) err('DEVICE_REPRESENTATION', '映射 ' + m.mappingId + ' 的表示与模型标记矛盾', m.mappingId);
    });
    processes.forEach(function (pr) {
      if (!mappingByProcess[pr.processId]) err('DEVICE_MISSING', '工艺 ' + pr.processId + ' 缺少设备映射条目（即使没有设备也要显式声明 none）', pr.processId);
      if (pr.deviceId && !mappingByProcess[pr.processId]) err('PROCESS_DEVICE', '工艺 ' + pr.processId + ' 的 deviceId 没有对应映射', pr.processId);
    });

    /* ---------- 统计 ---------- */
    stats.routesByKind = {};
    routes.forEach(function (r) { stats.routesByKind[r.kind] = (stats.routesByKind[r.kind] || 0) + 1; });
    stats.factsByReview = {};
    facts.forEach(function (f) { stats.factsByReview[f.reviewStatus] = (stats.factsByReview[f.reviewStatus] || 0) + 1; });
    stats.locatableProcesses = devices.filter(function (m) { return m.locatable; }).map(function (m) { return m.processId; });

    return { ok: errors.length === 0, errors: errors, warnings: warnings, stats: stats };
  }

  validate.version = 1;
  global.ProductLineageValidate = validate;
  if (typeof module !== 'undefined' && module.exports) module.exports = validate;
})(typeof window !== 'undefined' ? window : globalThis);
