/* 石油产品谱系 · 交互原型脚本（阶段 2）
 *
 * 数据来源：window.ProductLineageData（阶段 1 正式数据，只读）。
 * 不修改正式 L4/L5 业务代码；本文件只做原型交互与视图渲染。
 */
(function () {
  'use strict';

  var D = window.ProductLineageData;
  var body = document.getElementById('sceneBody');
  var drawer = document.getElementById('productDrawer');
  var nodeCard = document.getElementById('nodeCard');
  var toastEl = document.getElementById('toast');
  var hintEl = document.getElementById('sceneHint');
  var chipWrap = document.getElementById('catChips');

  var CATS = [
    { id: 'refining_product', name: '燃料产品', color: 'var(--pl-fuel)', short: '燃料' },
    { id: 'specialty_oil_byproduct', name: '特种油品及副产品', color: 'var(--pl-special)', short: '特种油品' },
    { id: 'petrochemical_feedstock', name: '石化原料', color: 'var(--pl-feed)', short: '石化原料' },
    { id: 'chemical_intermediate', name: '化工中间体', color: 'var(--pl-inter)', short: '中间体' },
    { id: 'downstream_material', name: '下游化工材料', color: 'var(--pl-down)', short: '下游材料' }
  ];
  var CAT = {};
  CATS.forEach(function (c) { CAT[c.id] = c; });

  var TIERS = { A: 'A 类 · 完整体验', B: 'B 类 · 基础体验', C: 'C 类 · 石化延伸' };
  var REVIEW = {
    draft: '待核验', source_verified: '来源已核验', technical_reviewed: '技术复核',
    approved: '已批准', retired: '已停用'
  };
  var KIND = { primary: '主路线', alternative: '替代', blend: '调合' };
  var REL = { feed: '进料', produces: '产出', split: '分流', blend_component: '调合组分', treatment: '精制/处理', alternative: '替代' };
  var NTYPE = { feedstock: '原料', fraction: '馏分', process: '工艺', intermediate: '中间体', blend: '调合', product: '产品' };

  var COL = 150;
  var ROW = 70;
  var NODE_W = 128;
  var NODE_H = 58;

  var S = {
    view: 'overview',
    cat: 'all',
    productId: null,
    routeId: null,
    nodeId: null,
    equip: null,
    drawerCollapsed: false,
    nodeContext: null
  };

  /* ---------- 基础工具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }
  function byId(list, key) {
    var m = {};
    (list || []).forEach(function (x) { m[x[key]] = x; });
    return m;
  }
  var nodeMap = D ? byId(D.graph.nodes, 'nodeId') : {};
  var edgeMap = D ? byId(D.graph.edges, 'edgeId') : {};
  var productMap = D ? byId(D.products, 'productId') : {};

  function node(id) { return nodeMap[id] || { nodeId: id, label: id, nodeType: 'intermediate' }; }
  function nlabel(id) { return node(id).label || id; }
  function catMeta(id) { return CAT[id] || { name: id, color: 'var(--accent)', short: id }; }
  function tierLabel(t) { return TIERS[t] || t; }
  function reviewBadge(s) {
    if (!s) return '';
    var cls = s === 'draft' ? ' badge--draft' : '';
    return '<span class="badge' + cls + '">' + esc(REVIEW[s] || s) + '</span>';
  }
  function kindBadge(k) {
    return '<span class="kind kind--' + esc(k) + '">' + esc(KIND[k] || k) + '</span>';
  }
  function visibleFacts(subjectType, subjectId) {
    return D.factsFor(subjectType, subjectId).filter(function (f) {
      return f.reviewStatus !== 'draft' && f.reviewStatus !== 'retired';
    });
  }
  function draftFacts(subjectType, subjectId) {
    return D.factsFor(subjectType, subjectId).filter(function (f) { return f.reviewStatus === 'draft'; });
  }
  function sourceList(facts) {
    var seen = {};
    var out = [];
    facts.forEach(function (f) {
      (f.sourceRefs || []).forEach(function (sid) {
        if (seen[sid]) return;
        var s = D.getSource(sid);
        if (s) { seen[sid] = 1; out.push({ source: s, locator: f.locator }); }
      });
    });
    return out;
  }
  function srcHtml(facts) {
    var list = sourceList(facts);
    if (!list.length) return '<p class="dnote">暂无可展示来源。</p>';
    return '<details class="srcs"><summary>来源资料（' + list.length + '）</summary><ul>' + list.map(function (x) {
      return '<li><b>[' + esc(x.source.grade) + '] ' + esc(x.source.title) + '</b> · ' + esc(x.source.org) +
        (x.source.published ? ' · ' + esc(x.source.published) : '') +
        ' · ' + esc(x.locator) +
        (x.source.url ? ' · <a href="' + esc(x.source.url) + '" target="_blank" rel="noopener">链接</a>' : '') + '</li>';
    }).join('') + '</ul></details>';
  }
  function factsHtml(facts, options) {
    var opts = options || {};
    if (!facts.length) return '';
    return '<ul class="dnote" style="list-style:none;padding-left:0">' + facts.map(function (f) {
      return '<li style="margin-bottom:4px">' + esc(f.factText) + (opts.status ? ' ' + reviewBadge(f.reviewStatus) : '') + '</li>';
    }).join('') + '</ul>';
  }
  var toastTimer = null;
  function toast(html) {
    toastEl.innerHTML = html;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 4200);
  }
  function processIdOf(nodeId) { return nodeId.indexOf('n_p_') === 0 ? nodeId.slice(2) : null; }

  /* ---------- 顶部与标签 ---------- */
  function renderChrome() {
    Array.prototype.forEach.call(document.querySelectorAll('.pl-viewtabs button'), function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-view') === S.view);
    });
    Array.prototype.forEach.call(chipWrap.querySelectorAll('button'), function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-cat') === S.cat);
      if (S.view !== 'overview') b.setAttribute('aria-disabled', 'true');
      else b.removeAttribute('aria-disabled');
    });
    var hints = {
      overview: '点击产品查看详情 · 点击装置查看真实设备',
      route: '点击节点查看工艺说明与三维定位状态',
      petro: '石油化工延伸 · 不是常减压蒸馏直接产品'
    };
    hintEl.textContent = hints[S.view] || '';
  }

  /* ---------- 全景区 ---------- */
  function equipmentSvg() {
    return '' +
      '<svg viewBox="0 0 220 224" role="img" aria-label="炼化装置示意：常压塔、减压塔、加热炉与储罐">' +
      '<defs><linearGradient id="steel" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#3d5b66"/><stop offset="1" stop-color="#18282f"/></linearGradient></defs>' +
      '<g stroke="#4f707c" fill="none" stroke-width="1.2">' +
      '<path d="M8 196 H212" stroke="#5b7d89"/>' +
      /* 常压塔 */
      '<rect x="30" y="52" width="30" height="144" fill="url(#steel)" stroke="#6d95a2"/>' +
      '<path d="M30 74 H60 M30 96 H60 M30 118 H60 M30 140 H60 M30 162 H60" stroke="#7ba0ac" stroke-width="0.7"/>' +
      '<path d="M38 52 V32 M52 52 V38" stroke="#7ba0ac"/>' +
      '<ellipse cx="45" cy="52" rx="15" ry="3.5" fill="#22343c" stroke="#7ba0ac"/>' +
      /* 减压塔 */
      '<rect x="76" y="86" width="26" height="110" fill="url(#steel)" stroke="#6d95a2"/>' +
      '<path d="M76 106 H102 M76 126 H102 M76 146 H102 M76 166 H102" stroke="#7ba0ac" stroke-width="0.6"/>' +
      '<ellipse cx="89" cy="86" rx="13" ry="3" fill="#22343c" stroke="#7ba0ac"/>' +
      /* 加热炉 */
      '<rect x="118" y="136" width="42" height="60" fill="url(#steel)" stroke="#8a7a58"/>' +
      '<path d="M126 136 V96 H152 V136" fill="#1a262c" stroke="#8a7a58"/>' +
      '<path d="M126 100 H152" stroke="#c19a5c" stroke-width="1.4"/>' +
      '<path d="M132 196 V188 M146 196 V188" stroke="#c19a5c"/>' +
      /* 储罐 */
      '<ellipse cx="182" cy="176" rx="20" ry="5" fill="#1b2c33" stroke="#5b7d89"/>' +
      '<path d="M162 176 V204 A20 5 0 0 0 202 204 V176" fill="#16252c" stroke="#5b7d89"/>' +
      '<path d="M162 190 H202" stroke="#4a6772" stroke-width="0.7"/>' +
      /* 管廊 */
      '<path d="M12 210 H208 M12 216 H208" stroke="#46636e" stroke-width="0.8"/>' +
      '<path d="M24 210 V196 M60 210 V196 M120 210 V196 M176 210 V196" stroke="#46636e" stroke-width="0.7"/>' +
      '</g>' +
      '<g font-family="monospace" font-size="7" fill="#8fb6ad" letter-spacing="0.5">' +
      '<text x="30" y="46">CDU</text><text x="76" y="80">VDU</text><text x="118" y="90">HEATER</text><text x="160" y="170">TANK</text>' +
      '</g>' +
      '</svg>';
  }

  function linkedProductIds() {
    if (!S.equip) return null;
    var proc = S.equip === 'atm' ? 'p_atm_distillation' : S.equip === 'vac' ? 'p_vacuum_distillation' : null;
    if (!proc) return {};
    var set = {};
    D.products.forEach(function (p) {
      D.routesForProduct(p.productId).forEach(function (r) {
        (r.edgeIds || []).some(function (eid) {
          var e = edgeMap[eid];
          return e && (e.from === 'n_' + proc || e.to === 'n_' + proc);
        });
        if (r.edgeIds && r.edgeIds.some(function (eid) {
          var e = edgeMap[eid];
          return e && (e.from === 'n_' + proc || e.to === 'n_' + proc);
        })) set[p.productId] = 1;
      });
    });
    return set;
  }

  function renderOverview() {
    var linked = linkedProductIds();
    var lanes = CATS.map(function (c) {
      var items = D.products.filter(function (p) {
        if (S.cat !== 'all' && p.category !== S.cat) return false;
        return p.category === c.id;
      });
      if (S.cat !== 'all' && S.cat !== c.id) items = [];
      if (!items.length) return '';
      return '<section class="pl-lane" style="--lane-color:' + c.color + '" data-lane="' + c.id + '">' +
        '<header class="pl-lane__head"><i></i><b>' + esc(c.name) + '</b><span>' + items.length + ' 个产品</span></header>' +
        '<div class="pl-lane__items">' + items.map(function (p) {
          var cls = 'pcard';
          if (S.productId === p.productId) cls += ' is-selected';
          if (linked) cls += linked[p.productId] ? ' is-linked' : ' is-dim';
          return '<button type="button" class="' + cls + '" style="--cat:' + catMeta(p.category).color +
            '" data-action="product" data-id="' + esc(p.productId) + '">' +
            '<span class="pcard__tier">' + esc(p.tier) + '</span>' +
            '<span class="pcard__name">' + esc(p.name) + '</span>' +
            '<span class="pcard__meta">' + esc(catMeta(p.category).short) + ' · ' + esc(p.nameEn || '') + '</span>' +
            '<span class="pcard__routes">' + p.routeIds.length + ' 条典型路线</span>' +
            '</button>';
        }).join('') + '</div></section>';
    }).join('');

    body.innerHTML = '<div class="pl-overview">' +
      '<section class="pl-equip" aria-label="炼化装置">' +
      '<div class="pl-equip__head"><span>Refining units</span><span>教学装置</span></div>' +
      equipmentSvg() +
      '<div class="pl-equip__pills">' +
      '<button type="button" class="eq-pill' + (S.equip === 'atm' ? ' is-on' : '') + '" data-action="equipment" data-id="atm"><i></i>常压蒸馏塔<small>真实模型</small></button>' +
      '<button type="button" class="eq-pill' + (S.equip === 'vac' ? ' is-on' : '') + '" data-action="equipment" data-id="vac"><i></i>减压蒸馏塔<small>真实模型</small></button>' +
      '<button type="button" class="eq-pill is-aux' + (S.equip === 'heater' ? ' is-on' : '') + '" data-action="equipment" data-id="heater"><i></i>加热炉<small>辅助设备</small></button>' +
      '</div>' +
      '</section>' +
      '<div class="pl-hub">' +
      '<div class="pl-hub__node"><b>产品谱系</b><span>教学枢纽</span></div>' +
      '<div class="pl-hub__cap">分类展示结构<br>非实体管道连接</div>' +
      '<div class="pl-hub__spine"></div>' +
      '</div>' +
      '<div class="pl-lanes">' + lanes + '</div>' +
      '</div>';
  }

  /* ---------- 路线视图 ---------- */
  function routeFor(productId, routeId) {
    var list = D.routesForProduct(productId);
    if (!list.length) return null;
    for (var i = 0; i < list.length; i += 1) if (list[i].routeId === routeId) return list[i];
    return list[0];
  }

  function commonPrefix(seqs) {
    if (!seqs.length) return [];
    var out = [];
    var min = Math.min.apply(null, seqs.map(function (s) { return s.length; }));
    for (var i = 0; i < min; i += 1) {
      var v = seqs[0][i];
      if (seqs.every(function (s) { return s[i] === v; })) out.push(v);
      else break;
    }
    return out;
  }

  function branchNodes(b) {
    var out = [];
    var edges = (b.edges || []).map(function (id) { return edgeMap[id]; }).filter(Boolean);
    if (!edges.length) return out;
    out.push(edges[0].from);
    edges.forEach(function (e) { out.push(e.to); });
    return out;
  }

  function tailNodes(tailEdges, start) {
    var edges = (tailEdges || []).map(function (id) { return edgeMap[id]; }).filter(Boolean);
    var out = [start];
    edges.forEach(function (e) { out.push(e.to); });
    return out;
  }

  function routeLayout(route) {
    var branches = route.branches || [];
    var seqs = branches.map(branchNodes);
    var prefix = commonPrefix(seqs);
    if (prefix.length === seqs[0].length) prefix = prefix.slice(0, -1);
    var rest = seqs.map(function (s) { return s.slice(prefix.length); });
    var mergeId = route.mergeNode || null;
    var positions = [];
    var shared = {};
    var branchMaps = [];
    var y0 = 44;
    var branchTop = prefix.length ? 104 : 44;

    prefix.forEach(function (id, i) {
      shared[id] = { x: 18 + i * COL, y: y0, id: id, lane: 'shared' };
    });
    var startX = 18 + (prefix.length ? prefix.length * COL : 0);

    var maxRest = 0;
    rest.forEach(function (ids, bi) {
      var withoutMerge = mergeId ? ids.filter(function (id) { return id !== mergeId; }) : ids.slice();
      maxRest = Math.max(maxRest, withoutMerge.length);
      var map = {};
      withoutMerge.forEach(function (id, i) {
        map[id] = { x: startX + i * COL, y: branchTop + bi * ROW, id: id, lane: 'branch', branch: bi };
      });
      branchMaps.push(map);
    });

    var mergePos = null;
    var terminalPos = null;
    var tailPos = [];

    if (mergeId) {
      var mergeX = startX + maxRest * COL;
      var mergeY = branchTop + ((branches.length - 1) * ROW) / 2;
      mergePos = { x: mergeX, y: mergeY, id: mergeId, lane: 'merge' };
      var tail = tailNodes(route.tailEdges, mergeId);
      tail.forEach(function (id, i) {
        if (i === 0) return;
        tailPos.push({ x: mergeX + i * COL, y: mergeY, id: id, lane: 'tail' });
      });
      terminalPos = tailPos.length ? tailPos[tailPos.length - 1] : mergePos;
    } else {
      var lastIds = rest.map(function (ids) { return ids[ids.length - 1]; }).filter(Boolean);
      var same = lastIds.length && lastIds.every(function (id) { return id === lastIds[0]; });
      var endX = startX + Math.max(0, maxRest - 1) * COL;
      if (same) {
        terminalPos = { x: endX, y: branchTop + ((branches.length - 1) * ROW) / 2, id: lastIds[0], lane: 'terminal' };
        branchMaps.forEach(function (m) { delete m[lastIds[0]]; });
      } else {
        terminalPos = { x: endX + COL, y: branchTop + ((branches.length - 1) * ROW) / 2, id: 'n_' + route.productId, lane: 'terminal' };
      }
      mergePos = null;
    }

    var rendered = [];
    Object.keys(shared).forEach(function (k) { rendered.push(shared[k]); });
    branchMaps.forEach(function (m) {
      Object.keys(m).forEach(function (k) { rendered.push(m[k]); });
    });
    if (mergePos) rendered.push(mergePos);
    tailPos.forEach(function (p) { rendered.push(p); });
    if (terminalPos && !(mergePos && terminalPos.id === mergePos.id)) rendered.push(terminalPos);

    var right = rendered.reduce(function (mx, p) { return Math.max(mx, p.x); }, 18 + COL);
    var width = right + NODE_W + 60;
    var maxY = rendered.reduce(function (my, p) { return Math.max(my, p.y); }, y0);
    var height = maxY + 76;

    return {
      seqs: seqs, prefix: prefix, rest: rest, shared: shared, branchMaps: branchMaps,
      mergePos: mergePos, tailPos: tailPos, terminalPos: terminalPos,
      rendered: dedupeRendered(rendered), width: width, height: height, startX: startX, branchTop: branchTop
    };
  }

  function dedupeRendered(list) {
    var seen = {};
    var out = [];
    list.forEach(function (p) {
      var key = p.lane + ':' + (p.branch == null ? '' : p.branch) + ':' + p.id + ':' + p.x + ':' + p.y;
      if (seen[key]) return;
      seen[key] = 1;
      out.push(p);
    });
    return out;
  }

  function posFor(layout, branchIndex, nodeId) {
    if (layout.shared[nodeId]) return layout.shared[nodeId];
    if (layout.branchMaps[branchIndex] && layout.branchMaps[branchIndex][nodeId]) return layout.branchMaps[branchIndex][nodeId];
    if (layout.mergePos && layout.mergePos.id === nodeId) return layout.mergePos;
    if (layout.terminalPos && layout.terminalPos.id === nodeId) return layout.terminalPos;
    for (var i = 0; i < layout.tailPos.length; i += 1) if (layout.tailPos[i].id === nodeId) return layout.tailPos[i];
    return null;
  }

  function curve(from, to) {
    if (!from || !to) return '';
    var x1 = from.x + NODE_W;
    var y1 = from.y;
    var x2 = to.x;
    var y2 = to.y;
    var dx = Math.max(28, Math.abs(x2 - x1) * 0.45);
    return 'M' + x1 + ' ' + y1 + ' C' + (x1 + dx) + ' ' + y1 + ',' + (x2 - dx) + ' ' + y2 + ',' + x2 + ' ' + y2;
  }

  function edgeClass(relation) {
    if (relation === 'alternative') return 'edge--alt';
    if (relation === 'blend_component') return 'edge--blend';
    if (relation === 'treatment') return 'edge--treatment';
    return '';
  }

  function nodeHtml(pos, route) {
    var n = node(pos.id);
    var pid = processIdOf(pos.id);
    var map = pid ? D.getDeviceMapping(pid) : null;
    var real = map && map.locatable;
    var cls = 'rnode rnode--' + n.nodeType + (real ? ' rnode--real' : '');
    if (S.nodeId === pos.id) cls += ' is-on';
    var badge = '';
    if (real) badge = '<span class="rnode__loc">可定位</span>';
    return '<button type="button" class="' + cls + '" style="left:' + pos.x + 'px;top:' + pos.y + 'px" ' +
      'data-action="node" data-node="' + esc(pos.id) + '">' +
      '<span class="rnode__type">' + esc(NTYPE[n.nodeType] || n.nodeType) + '</span>' +
      '<span class="rnode__name">' + esc(n.label || n.name || pos.id) + '</span>' +
      badge +
      '</button>';
  }

  function renderRouteView() {
    var product = S.productId ? productMap[S.productId] : null;
    if (!product) {
      body.innerHTML = '<div class="pl-empty"><h2>先选择一个产品</h2><p>回到「谱系全景」，点击产品节点后再查看典型路线。</p>' +
        '<div style="margin-top:14px"><button type="button" class="btn btn--primary" data-action="overview">← 返回谱系全景</button></div></div>';
      return;
    }
    var route = routeFor(product.productId, S.routeId);
    if (!route) {
      body.innerHTML = '<div class="pl-empty"><h2>该产品暂无路线视图</h2></div>';
      return;
    }
    S.routeId = route.routeId;
    var layout = routeLayout(route);

    /* 边 */
    var paths = [];
    var drawn = {};
    (route.branches || []).forEach(function (b, bi) {
      (b.edges || []).forEach(function (eid) {
        var e = edgeMap[eid];
        if (!e) return;
        var from = posFor(layout, bi, e.from);
        var to = posFor(layout, bi, e.to);
        if (!from || !to) return;
        var key = e.edgeId + ':' + (from.lane === 'branch' ? bi : 's') + ':' + (to.lane === 'branch' ? bi : 's');
        if (drawn[key]) return;
        drawn[key] = 1;
        paths.push('<path d="' + curve(from, to) + '" class="' + edgeClass(e.relation) + '"><title>' +
          esc(REL[e.relation] || e.relation) + ' · ' + esc(nlabel(e.from)) + ' → ' + esc(nlabel(e.to)) + '</title></path>');
      });
    });
    if (layout.mergePos) {
      layout.branchMaps.forEach(function (m, bi) {
        var ids = Object.keys(m);
        if (!ids.length) return;
        var last = m[ids[ids.length - 1]];
        paths.push('<path d="' + curve(last, layout.mergePos) + '" class="' + edgeClass('produces') + '"></path>');
      });
      layout.tailPos.forEach(function (p, i) {
        var prev = i === 0 ? layout.mergePos : layout.tailPos[i - 1];
        paths.push('<path d="' + curve(prev, p) + '" class="' + edgeClass('produces') + '"></path>');
      });
      if (layout.terminalPos && layout.tailPos.length === 0) {
        /* merge 自身就是终点，无需额外连线 */
      }
    }

    var nodes = layout.rendered.map(function (p) { return nodeHtml(p, route); }).join('');

    var tabs = D.routesForProduct(product.productId).map(function (r) {
      return '<button type="button" data-action="route" data-route="' + esc(r.routeId) + '"' +
        (r.routeId === route.routeId ? ' class="is-on"' : '') + '>' + esc(r.name) + ' ' + kindBadge(r.kind) + '</button>';
    }).join('');

    var mergeLabel = route.mergeNode ? nlabel(route.mergeNode) : '产品';
    var meta = '<div class="pl-route__legend">' +
      '<span><i></i>工艺物流</span>' +
      '<span><i class="dash"></i>替代路线</span>' +
      '<span><i class="blend"></i>调合组分</span>' +
      '<span>分支 ' + route.branches.length + ' · 汇合到「' + esc(mergeLabel) + '」</span>' +
      (layout.prefix.length ? '<span>共享上游前缀合并显示，不是重复步骤</span>' : '') +
      '<span>终点：' + esc(nlabel(layout.terminalPos ? layout.terminalPos.id : 'n_' + product.productId)) + '</span>' +
      '</div>';

    var altNote = route.kind === 'alternative'
      ? '<div class="pl-altflag"><i></i>替代路线：与主路线并列，不是串联必经步骤。' + esc(route.summary || '') + '</div>'
      : '';

    body.innerHTML = '<div class="pl-routebar">' +
      '<button type="button" class="pl-back" data-action="overview">← 产品全景</button>' +
      '<span class="pl-routebar__title"><b>' + esc(product.name) + '</b> · 典型工艺路线</span>' +
      '<span class="kind kind--' + esc(route.kind) + '">' + esc(KIND[route.kind] || route.kind) + '</span>' +
      '<div class="pl-tabs">' + tabs + '</div>' +
      '</div>' +
      '<div class="pl-route">' + altNote + meta +
      '<div class="pl-route__canvas" style="width:' + layout.width + 'px;height:' + layout.height + 'px">' +
      '<svg width="' + layout.width + '" height="' + layout.height + '" aria-hidden="true">' +
      '<defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">' +
      '<path d="M0 0 L10 5 L0 10 z" fill="#5b7d89"/></marker></defs>' + paths.join('') + '</svg>' +
      nodes +
      (route.branches || []).map(function (b, bi) {
        var m = layout.branchMaps[bi];
        var ids = Object.keys(m);
        if (!ids.length) return '';
        return '<div class="pl-branch-label" title="' + esc(b.label || '') + '" style="left:' + (layout.startX + 2) + 'px;top:' + (m[ids[0]].y - 45) + 'px">' + esc(b.label || ('分支 ' + (bi + 1))) + '</div>';
      }).join('') +
      '</div></div>';
  }

  /* ---------- 节点卡 ---------- */
  function renderNodeCard() {
    if (!S.nodeId || S.view === 'overview') { nodeCard.hidden = true; return; }
    var n = node(S.nodeId);
    var pid = processIdOf(S.nodeId);
    var html = '<div class="pl-nodecard__head"><h3>' + esc(n.label || n.name || S.nodeId) + '</h3>' +
      '<span class="badge">' + esc(NTYPE[n.nodeType] || n.nodeType) + '</span>' +
      '<button type="button" class="iconbtn" data-action="close-node" aria-label="关闭">×</button></div>';

    if (pid) {
      var p = D.getProcess(pid);
      var map = D.getDeviceMapping(pid);
      var facts = visibleFacts('process', pid);
      var drafts = draftFacts('process', pid);
      html += '<div class="dsec"><h3>工艺作用</h3><p>' + esc(p ? (p.description || p.name) : '') + '</p></div>';
      html += '<div class="dsec"><h3>输入 → 输出</h3><div class="io">' +
        '<div><b>IN</b> ' + (p && p.inputs ? p.inputs.map(function (id) { return esc(nlabel(id)); }).join('、') : '—') + '</div>' +
        '<div><b>OUT</b> ' + (p && p.outputs ? p.outputs.map(function (id) { return esc(nlabel(id)); }).join('、') : '—') + '</div>' +
        '</div></div>';
      if (S.routeId) {
        var r = D.getRoute(S.routeId);
        var branch = null;
        if (r) {
          r.branches.forEach(function (b) { if (b.edges && b.edges.some(function (eid) { var e = edgeMap[eid]; return e && (e.from === S.nodeId || e.to === S.nodeId); })) branch = b; });
        }
        html += '<div class="dsec"><h3>在当前路线中的作用</h3><p>' +
          (branch ? '位于「' + esc(branch.label) + '」分支中，承担该分支的' + esc(REL[(edgeMap[(branch.edges || [])[0]] || {}).relation] || '加工') + '环节。' : '当前路线未经过该节点。') +
          '</p><p class="dnote">共享上游节点在多个分支中复用，不代表重复加工；汇合节点之后才进入产品尾链。</p></div>';
      }
      if (map && map.locatable) {
        html += '<div class="dsec"><h3>三维定位</h3><div class="locate"><i></i><p><b>真实设备：' +
          esc(map.deviceLabel || map.deviceId) + '</b><br>' + esc(map.note || '') + '</p></div>' +
          '<div class="dactions"><button type="button" class="btn btn--primary" data-action="locate" data-process="' + esc(pid) + '" data-hotspot="' + esc(map.l4Hotspot || '') + '">在正式场景中定位 ' + esc(map.deviceLabel || '') + '</button></div></div>';
      } else {
        html += '<div class="dsec"><h3>三维定位</h3><div class="locate locate--none"><i></i><p><b>无三维设备映射</b><br>' +
          esc((map && map.note) || '该工艺在当前三维场景中没有对应设备或热点；原型以知识节点展示，不提供定位入口。') + '</p></div></div>';
      }
      html += '<div class="dsec"><h3>可核验事实</h3>' + (facts.length ? factsHtml(facts, { status: true }) : '<p class="dnote">暂无来源已核验的工艺事实。</p>') +
        (drafts.length ? '<p class="dnote warn">另有 ' + drafts.length + ' 条待核验事实，未作为结论展示。</p>' : '') +
        srcHtml(facts) + '</div>';
    } else {
      var nid = S.nodeId;
      var ins = D.graph.edges.filter(function (e) { return e.to === nid; });
      var outs = D.graph.edges.filter(function (e) { return e.from === nid; });
      html += '<div class="dsec"><h3>节点说明</h3><p>' + esc(node(nid).note || '物料 / 中间体 / 产品节点。') + '</p></div>';
      html += '<div class="dsec"><h3>上游 → 下游</h3><div class="io">' +
        '<div><b>IN</b> ' + (ins.length ? ins.map(function (e) { return esc(nlabel(e.from)) + '（' + esc(REL[e.relation] || e.relation) + '）'; }).join('、') : '—') + '</div>' +
        '<div><b>OUT</b> ' + (outs.length ? outs.map(function (e) { return esc(nlabel(e.to)) + '（' + esc(REL[e.relation] || e.relation) + '）'; }).join('、') : '—') + '</div>' +
        '</div></div>';
      if (node(nid).productId) {
        html += '<div class="dactions"><button type="button" class="btn btn--primary" data-action="product" data-id="' + esc(node(nid).productId) + '">查看产品详情</button></div>';
      }
    }
    nodeCard.innerHTML = html;
    nodeCard.hidden = false;
  }

  /* ---------- 产品抽屉 ---------- */
  function productFacts(product) {
    return visibleFacts('product', product.productId);
  }
  function productLocatable(product) {
    var out = null;
    D.routesForProduct(product.productId).forEach(function (r) {
      (r.edgeIds || []).forEach(function (eid) {
        var e = edgeMap[eid];
        if (!e) return;
        [e.from, e.to].forEach(function (nid) {
          var pid = processIdOf(nid);
          if (pid && !out) {
            var m = D.getDeviceMapping(pid);
            if (m && m.locatable) out = { process: D.getProcess(pid), mapping: m };
          }
        });
      });
    });
    return out;
  }
  function renderDrawer() {
    if (!S.productId || S.view === 'route') { drawer.hidden = true; return; }
    var p = productMap[S.productId];
    if (!p) { drawer.hidden = true; return; }
    var facts = productFacts(p);
    var drafts = draftFacts('product', p.productId);
    var cat = catMeta(p.category);
    var routes = D.routesForProduct(p.productId);
    var loc = productLocatable(p);
    drawer.className = 'pl-drawer' + (S.drawerCollapsed ? ' is-collapsed' : '');
    drawer.innerHTML = '<div class="pl-drawer__head">' +
      '<div class="pl-drawer__title"><h2>' + esc(p.name) + '</h2>' +
      '<div class="pl-drawer__badges">' +
      '<span class="badge badge--cat" style="--cat:' + cat.color + '">' + esc(cat.name) + '</span>' +
      '<span class="badge badge--tier">' + esc(tierLabel(p.tier)) + '</span>' +
      reviewBadge(p.reviewStatus) +
      '</div></div>' +
      '<div class="pl-drawer__ops">' +
      '<button type="button" class="iconbtn" data-action="toggle-drawer" aria-label="收起/展开">' + (S.drawerCollapsed ? '▴' : '▾') + '</button>' +
      '<button type="button" class="iconbtn" data-action="close-drawer" aria-label="关闭">×</button>' +
      '</div></div>' +
      '<div class="pl-drawer__body">' +
      '<div class="dsec"><h3>简介</h3><p>' + esc(p.definition) + '</p></div>' +
      '<div class="dsec"><h3>基本特点</h3><div class="tags">' + (p.characteristics || []).map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join('') + '</div></div>' +
      '<div class="dsec"><h3>主要用途</h3><div class="tags">' + (p.uses || []).map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join('') + '</div></div>' +
      '<div class="dsec"><h3>典型工艺路线</h3><div class="droutes">' + routes.map(function (r) {
        return '<button type="button" class="droute" data-action="route" data-route="' + esc(r.routeId) + '">' +
          kindBadge(r.kind) + '<b>' + esc(r.name) + '</b><small>' + (r.branches || []).length + ' 分支</small></button>';
      }).join('') + '</div>' +
      '<div class="dactions"><button type="button" class="btn btn--primary" data-action="open-route" data-route="' + esc(routes[0] ? routes[0].routeId : '') + '">查看工艺路线 →</button>' +
      (loc ? '<button type="button" class="btn" data-action="locate" data-process="' + esc(loc.process.processId) + '" data-hotspot="' + esc(loc.mapping.l4Hotspot || '') + '">定位加工装置：' + esc(loc.mapping.deviceLabel) + '</button>' : '<button type="button" class="btn" disabled>无可用三维定位</button>') +
      '</div>' +
      (loc ? '' : '<p class="dnote">该产品路线中的工艺节点目前均无真实三维设备映射，正式场景只能以知识节点展示。</p>') +
      '</div>' +
      '<div class="dsec"><h3>资料来源</h3>' +
      (facts.length ? factsHtml(facts.slice(0, 6), { status: true }) : '<p class="dnote">暂无来源已核验的产品事实。</p>') +
      srcHtml(facts) +
      (drafts.length ? '<details class="srcs"><summary>待核验条目（' + drafts.length + '）</summary><ul>' +
        drafts.map(function (f) { return '<li>' + esc(f.factText) + '</li>'; }).join('') + '</ul></details>' : '') +
      '</div>' +
      '</div>';
    drawer.hidden = false;
    renderNodeCard();
  }

  /* ---------- 石化延伸 ---------- */
  function chip(nid, extra) {
    var n = node(nid);
    var cls = 'pnode pnode--' + n.nodeType + (extra ? ' ' + extra : '');
    var action = n.productId ? 'product' : (processIdOf(nid) ? 'node' : '');
    var attrs = action === 'product' ? ' data-action="product" data-id="' + esc(n.productId) + '"'
      : action === 'node' ? ' data-action="node" data-node="' + esc(nid) + '"' : '';
    return '<button type="button" class="' + cls + '"' + attrs + '>' + esc(n.label) +
      '<small>' + esc(NTYPE[n.nodeType] || n.nodeType) + '</small></button>';
  }
  function chain(ids, opts) {
    var o = opts || {};
    return '<div class="pl-flow' + (o.split ? ' pl-flow--split' : '') + '">' + ids.map(function (id, i) {
      return (i ? '<span class="pl-arrow">→</span>' : '') + (id === '|' ? '</div><div class="pl-flow">' : chip(id, o.alt && i ? 'pnode--alt' : ''));
    }).join('') + '</div>';
  }
  function renderPetro() {
    body.innerHTML = '<div class="pl-petro">' +
      '<div class="pl-petro__head"><div><h2>石化延伸：从馏分到材料</h2>' +
      '<p>石脑油经蒸汽裂解与分离得到乙烯、丙烯，再经聚合或氧化/缩聚进入下游材料。该层级是石油化工延伸，<b>不是常减压蒸馏的直接产品</b>。</p></div>' +
      '<button type="button" class="pl-back" data-action="overview">← 返回产品全景</button></div>' +

      '<section class="pl-petro__lane"><h3>石油化工主路线 <span>石脑油 → 裂解/分离 → 聚合</span></h3>' +
      chain(['n_naphtha', 'n_p_steam_cracking']) +
      '<div class="pl-flow pl-flow--split" style="margin-top:6px">' +
      '<div class="pl-flow">' + chip('n_ethylene') + '<span class="pl-arrow">→</span>' + chip('n_p_pe_polymerization') + '<span class="pl-arrow">→</span>' + chip('n_polyethylene') + '</div>' +
      '<div class="pl-flow">' + chip('n_c3_fraction') + '<span class="pl-arrow">→</span>' + chip('n_p_c3_splitter') + '<span class="pl-arrow">→</span>' + chip('n_propylene') + '<span class="pl-arrow">→</span>' + chip('n_p_pp_polymerization') + '<span class="pl-arrow">→</span>' + chip('n_polypropylene') + '</div>' +
      '</div></section>' +

      '<section class="pl-petro__lane"><h3>非石油来源 <span>并列关系，不替代石油化工主线</span></h3>' +
      '<div class="pl-flow" style="margin-bottom:6px">' + chip('n_methanol') + '<span class="pl-arrow">→</span>' + chip('n_p_mto') + '<span class="pl-arrow">→</span>' + chip('n_ethylene') + '<span class="pl-arrow">/</span>' + chip('n_propylene') + '</div>' +
      '<div class="pl-flow" style="margin-bottom:6px">' + chip('n_propane_feed') + '<span class="pl-arrow">→</span>' + chip('n_p_pdh') + '<span class="pl-arrow">→</span>' + chip('n_propylene') + '</div>' +
      '<div class="pl-flow">' + chip('n_natural_gas_liquids') + '<span class="pl-arrow">→</span>' + chip('n_p_ngl_fractionation') + '<span class="pl-arrow">→</span>' + chip('n_lpg') + '<span class="pl-arrow">/</span>' + chip('n_propane') + '</div>' +
      '</section>' +

      '<section class="pl-petro__lane"><h3>纤维延伸 <span>单体 → 聚合物 → 纺丝</span></h3>' +
      '<div class="pl-flow" style="margin-bottom:6px">' + chip('n_ethylene') + '<span class="pl-arrow">→</span>' + chip('n_p_ethylene_oxide') + '<span class="pl-arrow">→</span>' + chip('n_eo') + '<span class="pl-arrow">→</span>' + chip('n_p_meg_synthesis') + '<span class="pl-arrow">→</span>' + chip('n_meg') + '</div>' +
      '<div class="pl-flow" style="margin-bottom:6px">' + chip('n_px') + '<span class="pl-arrow">→</span>' + chip('n_p_pta_production') + '<span class="pl-arrow">→</span>' + chip('n_pta') + '</div>' +
      '<div class="pl-flow">' + chip('n_pta') + '<span class="pl-arrow">+</span>' + chip('n_meg') + '<span class="pl-arrow">→</span>' + chip('n_p_pet_polycondensation') + '<span class="pl-arrow">→</span>' + chip('n_pet') + '<span class="pl-arrow">→</span>' + chip('n_p_melt_spinning') + '<span class="pl-arrow">→</span>' + chip('n_synthetic_fiber') + '</div>' +
      '</section>' +

      '<div class="pl-note"><b>说明：</b>图中乙烯/丙烯存在多条来源（蒸汽裂解、MTO、PDH、NGL 分离）。本原型突出石油化工主路线，但不把石油来源描述为唯一来源；合成纤维也不是乙烯直接产物，而是经单体、聚合物与纺丝形成的下游材料。</div>' +
      '</div>';
    renderNodeCard();
  }

  /* ---------- 渲染入口 ---------- */
  var booted = false;

  function render() {
    if (!booted) { booted = true; applyQuery(); }
    renderChrome();
    if (S.view === 'overview') renderOverview();
    else if (S.view === 'route') renderRouteView();
    else renderPetro();
    renderDrawer();
    renderNodeCard();
    updateHint();
  }

  /* 允许用 URL 复现存档：?view=route&product=gasoline&route=r_gasoline_blend&node=n_p_atm_distillation */
  function param(name) {
    var m = new RegExp('[?&]' + name + '=([^&#]*)').exec(window.location.search);
    return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : null;
  }

  function applyQuery() {
    var view = param('view');
    if (view === 'overview' || view === 'route' || view === 'petro') S.view = view;
    var cat = param('cat');
    if (cat && (cat === 'all' || CAT[cat])) S.cat = cat;
    var pid = param('product');
    if (pid && productMap[pid]) {
      S.productId = pid;
      S.drawerCollapsed = false;
      var rs = D.routesForProduct(pid);
      if (rs.length) S.routeId = rs[0].routeId;
    }
    var rid = param('route');
    if (rid && D.getRoute(rid)) {
      var r = D.getRoute(rid);
      S.routeId = rid;
      S.productId = r.productId;
      S.view = 'route';
    }
    var nid = param('node');
    if (nid && nodeMap[nid]) {
      S.nodeId = nid;
      if (!view) S.view = 'route';
    }
    var eq = param('equip');
    if (eq) S.equip = eq;
    if (param('drawer') === '0') S.drawerCollapsed = true;
  }

  function updateHint() {
    if (!hintEl) return;
    if (S.view === 'route') {
      var cv = body.querySelector('.pl-route');
      var wide = cv ? cv.scrollWidth > body.clientWidth + 4 : false;
      hintEl.innerHTML = wide
        ? '路线较宽 · <b>横向滚动</b>查看完整分支与汇合 · 点击节点看工艺说明'
        : '点击路线节点 · 查看工艺说明与三维定位能力';
    } else if (S.view === 'petro') {
      var pw = body.querySelector('.pl-petro');
      var wideP = pw ? pw.scrollWidth > body.clientWidth + 4 : false;
      hintEl.innerHTML = '知识层级示意 · 非实体管道 · 乙烯/丙烯另有 MTO、PDH、NGL 来源' +
        (wideP ? ' · <b>横向滚动</b>查看纤维延伸' : '');
    } else {
      hintEl.innerHTML = '点击产品看详情 · 点击装置看关联产品 · 虚线为教学分类关系';
    }
  }

  /* ---------- 交互 ---------- */
  function selectProduct(id) {
    S.productId = id;
    S.routeId = null;
    S.drawerCollapsed = false;
    var routes = D.routesForProduct(id);
    if (routes.length) S.routeId = routes[0].routeId;
    render();
  }

  function openRoute(routeId) {
    S.view = 'route';
    S.routeId = routeId || S.routeId;
    render();
    var sc = document.querySelector('.pl-scene__body');
    if (sc) sc.scrollTop = 0;
  }

  document.addEventListener('click', function (ev) {
    var tab = ev.target.closest('.pl-viewtabs button');
    if (tab) { S.view = tab.getAttribute('data-view'); S.nodeId = null; render(); return; }
    var chipBtn = ev.target.closest('#catChips button');
    if (chipBtn) {
      if (S.view !== 'overview') { S.view = 'overview'; }
      S.cat = chipBtn.getAttribute('data-cat');
      render();
      return;
    }
    var el = ev.target.closest('[data-action]');
    if (!el) return;
    var a = el.getAttribute('data-action');
    if (a === 'product') {
      S.view = 'overview';
      selectProduct(el.getAttribute('data-id'));
    } else if (a === 'route' || a === 'open-route') {
      var rid = el.getAttribute('data-route');
      if (rid) { S.routeId = rid; }
      openRoute(rid);
    } else if (a === 'node') {
      S.nodeId = el.getAttribute('data-node');
      renderNodeCard();
      Array.prototype.forEach.call(document.querySelectorAll('.rnode'), function (n) {
        n.classList.toggle('is-on', n.getAttribute('data-node') === S.nodeId);
      });
    } else if (a === 'overview') {
      S.view = 'overview'; S.nodeId = null; render();
    } else if (a === 'close-node') {
      S.nodeId = null; nodeCard.hidden = true;
      Array.prototype.forEach.call(document.querySelectorAll('.rnode.is-on'), function (n) { n.classList.remove('is-on'); });
    } else if (a === 'close-drawer') {
      S.productId = null; drawer.hidden = true; render();
    } else if (a === 'toggle-drawer') {
      S.drawerCollapsed = !S.drawerCollapsed; renderDrawer();
    } else if (a === 'equipment') {
      var eq = el.getAttribute('data-id');
      S.equip = S.equip === eq ? null : eq;
      if (eq === 'atm') toast('<b>常压蒸馏塔</b>：真实模型 assets/tower/tower.obj，正式场景可经 L4 热点 atm 定位。');
      else if (eq === 'vac') toast('<b>减压蒸馏塔</b>：真实模型 assets/tower/tower.obj，正式场景可经 L4 热点 vacuum 定位。');
      else toast('<b>加热炉</b>：辅助设备，非独立工艺定位对象；不在原型中冒充裂化/重整装置。');
      render();
    } else if (a === 'locate') {
      var pid = el.getAttribute('data-process');
      var hs = el.getAttribute('data-hotspot');
      toast('<b>定位示意</b>：正式场景将调用 <code>__l4.selectHotspot("' + esc(hs) + '")</code> 定位到 ' + esc((D.getDeviceMapping(pid) || {}).deviceLabel || pid) + '；本原型不修改 L4 代码。');
    }
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape') return;
    if (!nodeCard.hidden) { S.nodeId = null; nodeCard.hidden = true; }
    else if (S.productId) { S.productId = null; drawer.hidden = true; }
  });

  /* ---------- 启动 ---------- */
  if (!D || !D.ok) {
    var msg = D && D.validation ? D.validation.errors.slice(0, 8).map(function (e) { return e.code + ' ' + e.message; }).join('<br>') : '数据模块未加载。';
    body.innerHTML = '<div class="pl-error"><b>原型数据未通过校验，已停止渲染。</b><br>' + msg + '</div>';
    return;
  }
  render();
  window.__lineagePrototype = {
    state: S,
    open: selectProduct,
    route: openRoute,
    render: render
  };
})();
