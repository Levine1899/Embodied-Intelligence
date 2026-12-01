/* 石油产品谱系 · 审核准入（阶段 0）
 *
 * 文件名说明：取 admission-rules.js 而非 admission.js —— 后者包含 "mission.js"
 * 子串，会让依赖 indexOf('mission.js') 的加载顺序断言误命中。
 *
 * 目的：让路线、工艺、事实共用同一套“能否作为正式教学内容展示”的判断，
 * 避免只过滤事实文字、却把 draft 路线节点/箭头/数量继续当成正式内容。
 *
 * 本文件是纯函数模块：不依赖 THREE、不依赖 DOM，可被 node 测试直接加载。
 * 不修改任何 reviewStatus 数据值，只决定展示方式。
 *
 * 状态矩阵（正式视图 / 待审核视图 / 数据校验）：
 *   draft              → 隐藏；若被正式路线引用则整条路线降级为“含待核验环节”   / 允许存在
 *   source_verified    → 正式展示                                              / 允许存在
 *   technical_reviewed → 正式展示（已过技术复核，未走完 approved 流程）          / 允许存在
 *   approved           → 正式展示                                              / 数据层禁止自行声明
 *   retired            → 隐藏（含路线与其引用的工艺）                            / 允许存在
 *   未知/缺失           → 按 draft 处理（fail-closed），避免新增状态值悄悄变成正式内容
 */
(function (global) {
  'use strict';

  var FORMAL = { source_verified: true, technical_reviewed: true, approved: true };
  var PENDING = { draft: true };
  var HIDDEN = { retired: true };

  function statusOf(obj) {
    var s = obj && typeof obj.reviewStatus === 'string' ? obj.reviewStatus : '';
    return s;
  }
  function isFormalStatus(status) { return FORMAL[status] === true; }
  function isPendingStatus(status) { return PENDING[status] === true; }
  function isHiddenStatus(status) { return HIDDEN[status] === true; }

  /* 未登记的状态一律归入 pending，绝不默认放行。 */
  function classify(status) {
    if (isFormalStatus(status)) return 'formal';
    if (isHiddenStatus(status)) return 'hidden';
    return 'pending';
  }

  function assign(target) {
    for (var i = 1; i < arguments.length; i += 1) {
      var src = arguments[i];
      if (!src) continue;
      for (var k in src) if (Object.prototype.hasOwnProperty.call(src, k)) target[k] = src[k];
    }
    return target;
  }

  function indexEdges(graph) {
    var map = {};
    ((graph && graph.edges) || []).forEach(function (e) { if (e && e.edgeId) map[e.edgeId] = e; });
    return map;
  }

  /* 某条路线实际用到的全部节点 id（edgeIds + branches[].edges + tailEdges）。 */
  function routeNodeIds(route, graph) {
    var byId = indexEdges(graph);
    var seen = {};
    var out = [];
    function add(id) {
      if (id && !seen[id]) { seen[id] = true; out.push(id); }
    }
    function take(id) {
      var e = byId[id];
      if (!e) return;
      add(e.from);
      add(e.to);
    }
    (route && route.edgeIds || []).forEach(take);
    ((route && route.branches) || []).forEach(function (b) {
      (b && b.edges || []).forEach(take);
    });
    (route && route.tailEdges || []).forEach(take);
    return out;
  }

  /* 路线引用的工艺节点及其审核状态（按节点出现顺序去重）。 */
  function routeProcesses(route, ctx) {
    ctx = ctx || {};
    var graph = ctx.graph;
    var processes = ctx.processes;
    var nodeMap = {};
    ((graph && graph.nodes) || []).forEach(function (n) { if (n && n.nodeId) nodeMap[n.nodeId] = n; });
    var procMap = {};
    ((processes && processes.all) || []).forEach(function (p) { if (p && p.processId) procMap[p.processId] = p; });

    var out = [];
    var seen = {};
    routeNodeIds(route, graph).forEach(function (nid) {
      var n = nodeMap[nid];
      if (!n || n.nodeType !== 'process' || !n.processId) return;
      if (seen[n.processId]) return;
      seen[n.processId] = true;
      var pr = procMap[n.processId] || null;
      out.push({
        nodeId: nid,
        processId: n.processId,
        name: pr ? pr.name : (n.label || n.processId),
        status: statusOf(pr),
        formal: isFormalStatus(statusOf(pr)),
        presentation: classify(statusOf(pr))
      });
    });
    return out;
  }

  function processAdmission(process) {
    var status = statusOf(process);
    var cls = classify(status);
    return {
      processId: process ? process.processId : null,
      status: status || 'draft',
      presentation: cls,
      formal: cls === 'formal',
      pending: cls === 'pending',
      hidden: cls === 'hidden'
    };
  }

  /* 路线准入：
   * - 路线自身非正式（draft/retired/未知）→ hidden，不进正式路线列表；
   * - 路线自身正式，但引用了非正式工艺 → mixed，可展示但必须标注“含待核验环节”，
   *   且这些工艺节点的说明不得作为正式结论渲染；
   * - 全部正式 → formal。
   *
   * 选择“保留路线 + 降级标注”而不是整条隐藏，是因为汽油、聚酯纤维等路线的
   * 分支结构本身已核验，整条隐藏会删掉真实分支，反而违背“不得为视觉简化真实分支”。 */
  function routeAdmission(route, ctx) {
    var own = statusOf(route);
    var ownCls = classify(own);
    var procs = routeProcesses(route, ctx);
    var pendingProcs = procs.filter(function (p) { return !p.formal; });
    var base = {
      routeId: route ? route.routeId : null,
      status: own || 'draft',
      ownPresentation: ownCls,
      processCount: procs.length,
      processes: procs,
      pendingProcesses: pendingProcs,
      pendingProcessIds: pendingProcs.map(function (p) { return p.processId; })
    };
    if (ownCls !== 'formal') {
      return assign(base, { presentation: 'hidden', visible: false, formal: false, badge: '未准入' });
    }
    if (pendingProcs.length) {
      return assign(base, { presentation: 'mixed', visible: true, formal: false, badge: '含待核验环节' });
    }
    return assign(base, { presentation: 'formal', visible: true, formal: true, badge: null });
  }

  function visibleRoutes(routes, ctx) {
    return (routes || []).filter(function (r) { return routeAdmission(r, ctx).visible; });
  }
  function formalRoutes(routes, ctx) {
    return (routes || []).filter(function (r) { return routeAdmission(r, ctx).formal; });
  }

  global.ProductLineageAdmission = {
    version: 1,
    statuses: ['draft', 'source_verified', 'technical_reviewed', 'approved', 'retired'],
    formalStatuses: ['source_verified', 'technical_reviewed', 'approved'],
    isFormalStatus: isFormalStatus,
    isPendingStatus: isPendingStatus,
    isHiddenStatus: isHiddenStatus,
    classify: classify,
    processAdmission: processAdmission,
    routeProcesses: routeProcesses,
    routeNodeIds: routeNodeIds,
    routeAdmission: routeAdmission,
    visibleRoutes: visibleRoutes,
    formalRoutes: formalRoutes
  };
})(typeof window !== 'undefined' ? window : globalThis);
