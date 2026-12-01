/* 工艺路线图（2.5D 节点 + SVG 连线 + DOM 文字）
 *
 * 数据约束：
 *   - 节点、连线全部来自 ProductLineage 的 routes.js / graph.js；
 *   - 只展示 admission.visible 的路线；draft 工艺保留真实数据，但标注“待核验”；
 *   - “示意占位”只用于“拉伸/热定型”这一数据尚未单列的环节，不进入节点/边数据；
 *   - 共享上游在同一张图里按支路重复出现，只为读图清楚，不代表重复建设。
 */
(function (global) {
  'use strict';

  var STAGE_W = 1320;
  var STAGE_H = 500;

  var NODE_TYPES = ['feedstock', 'fraction', 'process', 'intermediate', 'blend', 'product'];

  // 长名称在节点卡内改用清晰短写；完整名称仍保留在 title 与节点检查器中。
  var NODE_ALIASES = {
    n_vgo: { label: '减压瓦斯油', sub: 'VGO' },
    n_pet: { label: 'PET', sub: '聚酯' }
  };

  var RELATION_LABELS = {
    feed: '进料',
    produces: '产出',
    split: '分流/副产',
    blend_component: '调合组分',
    treatment: '精制/处理',
    alternative: '替代来源'
  };

  var SHORT_ROUTE = {
    r_gasoline_blend: '多组分调合',
    r_propylene_cracking: '蒸汽裂解',
    r_propylene_fcc: 'FCC 副产',
    r_propylene_pdh: '丙烷脱氢',
    r_propylene_mto: '甲醇制烯烃',
    r_polyester_fiber: '双原料汇合',
    r_ethylene_cracking: '蒸汽裂解',
    r_ethylene_mto: '甲醇制烯烃',
    r_lpg_refinery: '炼厂副产',
    r_lpg_ngl: '天然气凝液',
    r_asphalt_solvent: '溶剂脱沥青',
    r_paraffin_wax: '溶剂脱蜡/脱油',
    r_petroleum_coke: '延迟焦化'
  };

  var BESPOKE = {
    gasoline: {
      lanes: [
        {
          key: 'g1', routeId: 'r_gasoline_blend', branchId: 'b_straight_run_naphtha',
          title: '直馏组分', sub: '常压蒸馏 · 石脑油', top: 0, h: 96,
          nodes: [{ id: 'n_naphtha', x: 120, w: 110 }]
        },
        {
          key: 'g2', routeId: 'r_gasoline_blend', branchId: 'b_reformate',
          title: '重整组分', sub: '高辛烷值 · 芳烃', top: 96, h: 96,
          nodes: [
            { id: 'n_naphtha', x: 120, w: 90 },
            { id: 'n_p_catalytic_reforming', x: 216, w: 100 },
            { id: 'n_reformate', x: 322, w: 90 }
          ]
        },
        {
          key: 'g3', routeId: 'r_gasoline_blend', branchId: 'b_isomerate',
          title: '异构化组分', sub: '轻石脑油 · 高辛烷值', top: 192, h: 96,
          nodes: [
            { id: 'n_light_naphtha', x: 120, w: 96 },
            { id: 'n_p_isomerization', x: 222, w: 100 },
            { id: 'n_isomerate', x: 328, w: 90 }
          ]
        },
        {
          key: 'g4', routeId: 'r_gasoline_blend', branchId: 'b_alkylate',
          title: '烷基化组分', sub: 'LPG 经气体分馏取 C4', top: 288, h: 96,
          nodes: [
            { id: 'n_atm_residue', x: 120, w: 90 },
            { id: 'n_p_vacuum_distillation', x: 216, w: 100 },
            { id: 'n_vgo', x: 322, w: 70 },
            { id: 'n_p_fcc', x: 398, w: 88 },
            { id: 'n_lpg', x: 492, w: 76 },
            { id: 'n_p_gas_recovery', x: 574, w: 100 },
            { id: 'n_c4_fraction', x: 680, w: 86 },
            { id: 'n_p_alkylation', x: 772, w: 86 },
            { id: 'n_alkylate', x: 864, w: 90 }
          ]
        },
        {
          key: 'g5', routeId: 'r_gasoline_blend', branchId: 'b_fcc_naphtha',
          title: 'FCC 汽油组分', sub: '经加氢精制后调合', top: 384, h: 96,
          nodes: [
            { id: 'n_atm_residue', x: 120, w: 90 },
            { id: 'n_p_vacuum_distillation', x: 216, w: 100 },
            { id: 'n_vgo', x: 322, w: 70 },
            { id: 'n_p_fcc', x: 398, w: 88 },
            { id: 'n_fcc_naphtha', x: 492, w: 90 },
            { id: 'n_p_hydrotreating_naphtha', x: 588, w: 100 },
            { id: 'n_treated_fcc_naphtha', x: 694, w: 100 }
          ]
        }
      ],
      singles: [
        { id: 'n_gasoline_blend', x: 1030, y: 240, w: 80 },
        { id: 'n_p_blending_gasoline', x: 1122, y: 240, w: 86 },
        { id: 'n_gasoline', x: 1216, y: 240, w: 94 }
      ],
      bus: { x: 986, y: 240, mergeId: 'n_gasoline_blend' },
      notes: [
        { x: 120, y: 472, text: '五路组分先汇入调合池，再经调合工序得到汽油；不是“常压塔 → 汽油”的单线。共用上游按支路重复显示，只表示取用同一物流。' },
        { x: 934, y: 206, text: '调合输入' }
      ]
    },
    propylene: {
      lanes: [
        {
          key: 'p1', routeId: 'r_propylene_cracking',
          title: 'A · 蒸汽裂解', sub: '石油基 · 裂解联产', top: 0, h: 125,
          nodes: [
            { id: 'n_naphtha', x: 120, w: 88 },
            { id: 'n_p_steam_cracking', x: 216, w: 100 },
            { id: 'n_c3_fraction', x: 324, w: 88 }
          ]
        },
        {
          key: 'p2', routeId: 'r_propylene_fcc',
          title: 'B · FCC 副产', sub: '石油基 · 炼厂副产', top: 125, h: 125,
          nodes: [
            { id: 'n_vgo', x: 120, w: 80 },
            { id: 'n_p_fcc', x: 208, w: 86 },
            { id: 'n_lpg', x: 302, w: 70 },
            { id: 'n_p_gas_recovery', x: 380, w: 100 },
            { id: 'n_c3_fraction', x: 488, w: 86 }
          ]
        },
        {
          key: 'p3', routeId: 'r_propylene_pdh',
          title: 'C · 丙烷脱氢', sub: '外购丙烷 · 非炼厂内', top: 250, h: 125, alt: true,
          nodes: [
            { id: 'n_propane_feed', x: 120, w: 96 },
            { id: 'n_p_pdh', x: 224, w: 90 }
          ]
        },
        {
          key: 'p4', routeId: 'r_propylene_mto',
          title: 'D · 甲醇制烯烃', sub: '煤/气基 · 非石油', top: 375, h: 125, alt: true,
          nodes: [
            { id: 'n_methanol', x: 120, w: 86 },
            { id: 'n_p_mto', x: 214, w: 86 }
          ]
        }
      ],
      singles: [
        { id: 'n_p_c3_splitter', x: 820, y: 62, w: 96 },
        { id: 'n_propylene', x: 1080, y: 250, w: 100 }
      ],
      notes: [
        { x: 120, y: 472, text: '裂解与 FCC 副产共用 C3 分离；PDH/MTO 分别使用外购丙烷、甲醇，不是炼厂内串联路线。FCC 支路的气体分馏为待核验环节。' },
        { x: 600, y: 160, text: 'FCC 副产 C3 与裂解 C3 共用分离' }
      ]
    },
    fiber: {
      lanes: [
        {
          key: 'f1', routeId: 'r_polyester_fiber', branchId: 'b_pta',
          title: 'A · PX → PTA', sub: '对二甲苯氧化', top: 50, h: 120,
          nodes: [
            { id: 'n_px', x: 120, w: 80 },
            { id: 'n_p_pta_production', x: 210, w: 110 },
            { id: 'n_pta', x: 330, w: 80 }
          ]
        },
        {
          key: 'f2', routeId: 'r_polyester_fiber', branchId: 'b_meg',
          title: 'B · 乙烯 → EO → MEG', sub: '石脑油裂解 / 乙烯氧化 / 水合', top: 180, h: 120,
          nodes: [
            { id: 'n_naphtha', x: 120, w: 88 },
            { id: 'n_p_steam_cracking', x: 214, w: 98 },
            { id: 'n_ethylene', x: 318, w: 86 },
            { id: 'n_p_ethylene_oxide', x: 410, w: 108 },
            { id: 'n_eo', x: 524, w: 80 },
            { id: 'n_p_meg_synthesis', x: 610, w: 100 },
            { id: 'n_meg', x: 716, w: 78 }
          ]
        }
      ],
      singles: [
        { id: 'n_p_pet_polycondensation', x: 850, y: 180, w: 110 },
        { id: 'n_pet', x: 982, y: 180, w: 60 },
        { id: 'n_p_melt_spinning', x: 1058, y: 180, w: 100 },
        { id: 'n_synthetic_fiber', x: 1174, y: 180, w: 104 }
      ],
      tail: ['e_pet_out', 'e_spin_feed', 'e_spin_out'],
      blendEdges: ['e_pet_feed_pta', 'e_pet_feed_meg'],
      notes: [
        { x: 60, y: 320, text: '两路单体在缩聚工序汇合，上游不混合。', dataBoard: true },
        { x: 960, y: 300, placeholder: true }
      ]
    }
  };

  function esc(text) {
    return String(text == null ? '' : text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function badgeHtml(admission, short) {
    if (!admission) return '';
    if (admission.presentation === 'mixed') {
      return '<span class="badge badge-mixed">' + (short ? '含待核验' : '含待核验环节') + '</span>';
    }
    if (admission.presentation === 'formal') {
      return '<span class="badge badge-formal">' + (short ? '已准入' : '已准入') + '</span>';
    }
    if (admission.presentation === 'hidden') {
      return '<span class="badge badge-hidden">未准入</span>';
    }
    return '<span class="badge badge-plain">未标注</span>';
  }

  function nodeTypeMeta(type) {
    var meta = global.AtlasData.nodeTypeMeta[type];
    if (meta) return meta;
    return { label: type || '节点', en: String(type || 'NODE').toUpperCase(), color: '#8a949a' };
  }

  function styleFor(relation, overrides, edgeId) {
    if (overrides && overrides[edgeId]) return overrides[edgeId];
    if (relation === 'alternative') return 'alt';
    if (relation === 'split') return 'byproduct';
    if (relation === 'blend_component') return 'blend';
    if (relation === 'treatment') return 'treatment';
    return 'primary';
  }

  function AtlasRouteMap(opts) {
    this.opts = opts || {};
    this.mount = this.opts.mount;
    this.data = this.opts.data || global.AtlasData;
    this.onRouteChange = this.opts.onRouteChange || function () {};
    this.groupKey = null;
    this.productId = null;
    this.metas = [];
    this.activeRouteId = null;
    this.collapsed = {};
    this.selectedNodeId = null;
    this.mainOnly = false;
    this.mode = 'group';
    this._fitRaf = null;

    if (!this.mount) throw new Error('AtlasRouteMap 需要 mount 容器');
    this._onResize = this.fit.bind(this);
    global.addEventListener('resize', this._onResize);
    if (global.ResizeObserver) {
      this._ro = new ResizeObserver(this._onResize);
      this._ro.observe(this.mount);
    }
  }

  AtlasRouteMap.prototype.showGroup = function (groupKey, routeId) {
    var gm = this.data.groupMeta(groupKey);
    if (!gm) {
      this.showEmpty('未找到路线分组：' + groupKey);
      return;
    }
    this.mode = 'group';
    this.groupKey = groupKey;
    this.group = gm.group;
    this.productId = gm.group.productId;
    this.metas = gm.routes.filter(function (m) { return m.admission.visible; });
    this.activeRouteId = gm.group.map === 'propylene'
      ? (routeId || null)
      : (routeId || (this.metas[0] && this.metas[0].route.routeId) || null);
    if (this.activeRouteId && !this.metas.some(function (m) { return m.route.routeId === this.activeRouteId; }, this)) {
      this.activeRouteId = gm.group.map === 'propylene' ? null : (this.metas[0] && this.metas[0].route.routeId);
    }
    this.collapsed = {};
    this.selectedNodeId = null;
    this.mainOnly = false;
    this.renderAll();
  };

  AtlasRouteMap.prototype.showProduct = function (productId, routeId) {
    var product = this.data.product(productId);
    this.mode = 'product';
    this.groupKey = null;
    this.group = null;
    this.productId = productId;
    this.metas = this.data.routesForProduct(productId).filter(function (m) { return m.admission.visible; });
    if (!this.metas.length) {
      this.showEmpty('该产品暂无可展示的准入路线');
      return;
    }
    this.activeRouteId = routeId || this.metas[0].route.routeId;
    if (!this.metas.some(function (m) { return m.route.routeId === this.activeRouteId; }, this)) {
      this.activeRouteId = this.metas[0].route.routeId;
    }
    this.collapsed = {};
    this.selectedNodeId = null;
    this.mainOnly = false;
    this.renderAll();
  };

  AtlasRouteMap.prototype.showEmpty = function (text) {
    this.metas = [];
    this.mount.innerHTML = '<div class="rm-empty">' + esc(text) + '</div>';
  };

  AtlasRouteMap.prototype.currentMetas = function () {
    var activeId = this.activeRouteId;
    if (activeId) {
      return this.metas.filter(function (m) { return m.route.routeId === activeId; });
    }
    return this.metas.slice();
  };

  AtlasRouteMap.prototype.activeMeta = function () {
    var id = this.activeRouteId;
    if (!id) return this.currentMetas()[0] || null;
    return this.metas.filter(function (m) { return m.route.routeId === id; })[0] || null;
  };

  AtlasRouteMap.prototype.renderAll = function () {
    if (!this.metas.length) {
      this.showEmpty('该组合暂无可展示的准入路线');
      return;
    }
    var self = this;
    var tabsHtml = this.buildTabs();
    this.mount.innerHTML =
      '<div class="rm">' +
        tabsHtml +
        '<div class="rm-stagewrap" id="rmStagewrap">' +
          '<div class="rm-stage" id="rmStage" aria-label="工艺路线图"></div>' +
          '<div class="node-card" id="rmNodeCard" hidden></div>' +
        '</div>' +
        this.buildFoot() +
      '</div>';

    this.stageWrap = this.mount.querySelector('.rm-stagewrap');
    this.stage = this.mount.querySelector('.rm-stage');
    this.nodeCard = this.mount.querySelector('#rmNodeCard');
    this.tabsEl = this.mount.querySelector('.rm-tabs');

    if (this.tabsEl) {
      this.tabsEl.addEventListener('click', function (ev) {
        var btn = ev.target.closest('button[data-route]');
        if (!btn) return;
        var value = btn.getAttribute('data-route');
        self.activeRouteId = value || null;
        self.collapsed = {};
        self.selectedNodeId = null;
        self.mainOnly = false;
        self.renderAll();
        self.onRouteChange(self.activeMeta(), self.currentMetas());
      });
    }

    this.stage.addEventListener('click', function (ev) {
      var nodeBtn = ev.target.closest('button[data-node]');
      if (nodeBtn) {
        ev.stopPropagation();
        self.selectNode(nodeBtn.getAttribute('data-node'));
        return;
      }
      var laneBtn = ev.target.closest('button[data-lane]');
      if (laneBtn) {
        ev.stopPropagation();
        self.toggleLane(laneBtn.getAttribute('data-lane'));
        return;
      }
      if (ev.target === self.stage || ev.target.closest('.rm-svg')) {
        self.clearSelection();
      }
    });

    this.stageWrap.addEventListener('click', function (ev) {
      if (ev.target === self.stageWrap) self.clearSelection();
    });

    this.renderStage();
    this.fit();
  };

  AtlasRouteMap.prototype.buildTabs = function () {
    var self = this;
    if (this.metas.length <= 1) return '';
    var showAll = this.group && this.group.map === 'propylene';
    var html = '<div class="rm-tabs" role="tablist" aria-label="路线选择">';
    if (showAll) {
      html += '<button class="rm-tab ' + (this.activeRouteId ? '' : 'is-active') + '" data-route="" role="tab" aria-selected="' +
        (this.activeRouteId ? 'false' : 'true') + '">全部来源</button>';
    }
    this.metas.forEach(function (m) {
      var id = m.route.routeId;
      var label = SHORT_ROUTE[id] || (m.route.name || id).replace(/（[^）]*）/g, '').slice(0, 14);
      var active = self.activeRouteId === id ? ' is-active' : '';
      html += '<button class="rm-tab' + active + '" data-route="' + esc(id) + '" role="tab" aria-selected="' +
        (self.activeRouteId === id ? 'true' : 'false') + '">' + esc(label) + badgeHtml(m.admission, true) + '</button>';
    });
    html += '</div>';
    return html;
  };

  AtlasRouteMap.prototype.buildFoot = function () {
    var metas = this.currentMetas();
    var ids = metas.map(function (m) { return m.route.routeId; }).join(' · ');
    var mixed = metas.some(function (m) { return m.admission.presentation === 'mixed'; });
    var formal = metas.every(function (m) { return m.admission.presentation === 'formal'; });
    var status = mixed ? '含待核验环节；draft 工艺保留真实数据并标注，不画成已确认结论。'
      : (formal ? '当前路线均已准入。' : '存在未准入内容，未进入本图。');

    var nodeLegend = NODE_TYPES.map(function (type) {
      var meta = nodeTypeMeta(type);
      return '<span class="lg-item"><i class="lg-node" style="--c:' + meta.color + '"></i>' + esc(meta.label) + '</span>';
    }).join('');
    var html =
      '<div class="rm-foot">' +
        '<div class="rm-legend">' +
          '<span class="lg-title">节点</span>' + nodeLegend +
          '<span class="lg-item"><i class="lg-node is-pending" style="--c:#d1a06a"></i>待核验</span>' +
          '<span class="lg-title">连线</span>' +
          '<span class="lg-item"><i class="lg-line"></i>主路线</span>' +
          '<span class="lg-item"><i class="lg-line is-alt"></i>替代路线</span>' +
          '<span class="lg-item"><i class="lg-line is-byproduct"></i>副产支路</span>' +
          '<span class="lg-item"><i class="lg-line is-blend"></i>调合输入</span>' +
        '</div>' +
        '<div class="rm-source"><b>数据只读</b>：routes.js / graph.js / processes.js / admission-rules.js<br>' +
          esc(ids) + ' · ' + esc(status) + '</div>' +
      '</div>';
    return html;
  };

  AtlasRouteMap.prototype.renderStage = function () {
    if (!this.stage) return;
    var model = this.buildModel();
    this.model = model;
    this.positions = model.positions;
    this.edgeRecords = model.edges;
    this.layoutEdges(model.edges);

    var html = '';
    html += this.buildSvgDefs();
    html += this.buildEdgesSvg(model.edges);
    html += this.buildLaneBands(model.lanes);
    html += this.buildLaneHeaders(model.lanes);
    html += this.buildNodes(model.nodes, model.singles);
    html += this.buildNotes(model);
    this.stage.innerHTML = html;

    this.stage.style.width = STAGE_W + 'px';
    this.stage.style.height = STAGE_H + 'px';

    if (this.selectedNodeId && !this.stage.querySelector('button[data-node="' + this.selectedNodeId + '"]')) {
      this.selectedNodeId = null;
      this.nodeCard.hidden = true;
    }
    if (this.selectedNodeId) {
      this.showNodeCard(this.selectedNodeId, true);
      this.applyFocus();
    } else {
      this.nodeCard.hidden = true;
      this.stage.classList.remove('is-focused');
    }
  };

  /* 连线几何：目标节点多入线时在左侧端口均匀错开；汽油调合走共享总线。 */
  AtlasRouteMap.prototype.layoutEdges = function (edges) {
    var incoming = {};
    edges.forEach(function (rec) {
      if (!incoming[rec.toKey]) incoming[rec.toKey] = [];
      incoming[rec.toKey].push(rec);
    });
    edges.forEach(function (rec) {
      var list = incoming[rec.toKey] || [];
      var index = list.indexOf(rec);
      var span = (list.length - 1) * 7;
      var portOffset = list.length > 1 ? -span / 2 + index * 7 : 0;
      var x1 = rec.from.x + rec.from.w;
      var y1 = rec.from.y;
      var x2 = rec.to.x - 2;
      var y2 = rec.to.y + portOffset;
      if (rec.blendBus) {
        var busX = 986;
        if (Math.abs(y1 - y2) < 1) {
          rec.path = 'M' + x1 + ' ' + y1 + ' H' + x2;
        } else {
          var dir = y2 > y1 ? 1 : -1;
          rec.path = 'M' + x1 + ' ' + y1 +
            ' H' + (busX - 12) + ' Q' + busX + ' ' + y1 + ' ' + busX + ' ' + (y1 + dir * 10) +
            ' V' + (y2 - dir * 10) + ' Q' + busX + ' ' + y2 + ' ' + (busX + 10) + ' ' + y2 +
            ' H' + x2;
        }
      } else {
        var dx = Math.max(26, x2 - x1);
        var c1 = x1 + Math.max(22, dx * 0.42);
        var c2 = x2 - Math.max(22, dx * 0.42);
        if (Math.abs(y1 - y2) < 2) {
          rec.path = 'M' + x1 + ' ' + y1 + ' H' + x2;
        } else {
          rec.path = 'M' + x1 + ' ' + y1 + ' C' + c1 + ' ' + y1 + ' ' + c2 + ' ' + y2 + ' ' + x2 + ' ' + y2;
        }
      }
    });
  };

  AtlasRouteMap.prototype.buildSvgDefs = function () {
    var styles = [
      ['arrow-primary', 'rgba(205,210,207,0.55)'],
      ['arrow-alt', 'rgba(176,168,154,0.7)'],
      ['arrow-byproduct', 'rgba(138,156,158,0.6)'],
      ['arrow-blend', 'rgba(211,163,95,0.9)'],
      ['arrow-treatment', 'rgba(168,182,190,0.65)']
    ];
    var defs = styles.map(function (s) {
      return '<marker id="' + s[0] + '" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">' +
        '<path d="M0,0 L8,4 L0,8 z" fill="' + s[1] + '"></path></marker>';
    }).join('');
    return '<svg class="rm-svg" xmlns="http://www.w3.org/2000/svg"><defs>' + defs + '</defs>';
  };

  AtlasRouteMap.prototype.buildEdgesSvg = function (edges) {
    var svg = '';
    edges.forEach(function (rec) {
      if (rec.hidden) return;
      var marker = 'arrow-' + (rec.style === 'primary' ? 'primary' : rec.style);
      var cls = 'edge' + (rec.style !== 'primary' ? ' is-' + rec.style : '');
      var classes = [];
      if (rec.outOfScope) classes.push('is-out');
      svg += '<g class="rm-edge-group" data-edge="' + esc(rec.edgeId) + '" data-from="' + esc(rec.fromNode) +
        '" data-to="' + esc(rec.toNode) + '" data-lane="' + esc(rec.laneKey) + '">' +
        '<path class="edge-shadow" d="' + rec.path + '"></path>' +
        '<path class="' + cls + '" d="' + rec.path + '" marker-end="url(#' + marker + ')"></path>' +
        '</g>';
    });
    return svg + '</svg>';
  };

  AtlasRouteMap.prototype.buildLaneBands = function (lanes) {
    var html = '';
    lanes.forEach(function (lane) {
      if (lane.hidden) return;
      html += '<div class="rm-lane-bg' + (lane.alt ? ' is-alt' : '') + '" style="top:' + lane.top + 'px;height:' + lane.h + 'px"></div>';
      if (!this.collapsed[lane.key]) {
        var guideTo = lane.guideTo || 980;
        var left = 118;
        html += '<div class="rm-lane-guide' + (lane.alt ? ' is-alt' : '') + '" style="top:' +
          (lane.top + lane.h / 2) + 'px;left:' + left + 'px;width:' + (guideTo - left) + 'px"></div>';
      }
    }, this);
    return html;
  };

  AtlasRouteMap.prototype.buildLaneHeaders = function (lanes) {
    var html = '';
    lanes.forEach(function (lane, index) {
      if (lane.hidden) return;
      var collapsed = !!this.collapsed[lane.key];
      var letter = String.fromCharCode(65 + index);
      html += '<div class="rm-lane' + (collapsed ? ' is-collapsed' : '') + (lane.outOfScope ? ' is-out' : '') +
        '" style="top:' + (lane.top + 9) + 'px">' +
        '<button class="rm-lane-head" data-lane="' + esc(lane.key) + '" aria-expanded="' + (!collapsed) + '" title="收起/展开该泳道">' +
          '<span class="lh-top"><span>' + letter + '</span><span class="lh-chev"></span></span>' +
          '<span class="lh-title">' + esc(lane.title) + '</span>' +
          '<span class="lh-sub">' + esc(lane.sub || '') + '</span>' +
          '<span class="lane-count">' + (lane.nodes.length + ' 节点已收起 · 点击展开') + '</span>' +
        '</button>' +
      '</div>';
    }, this);
    return html;
  };

  AtlasRouteMap.prototype.buildNodes = function (nodes, singles) {
    var html = '';
    var self = this;
    nodes.forEach(function (n) {
      if (self.collapsed[n.laneKey]) return;
      html += self.nodeHtml(n);
    });
    (singles || []).forEach(function (n) {
      html += self.nodeHtml(n);
    });
    return html;
  };

  AtlasRouteMap.prototype.nodeHtml = function (n) {
    var info = this.data.nodeOf(n.nodeId);
    var type = n.type || (info && info.nodeType) || 'intermediate';
    var typeMeta = nodeTypeMeta(type);
    var label = n.label || (info && info.label) || n.nodeId;
    var pending = !!(info && info.pending);
    var isProduct = type === 'product';
    var h = isProduct ? 66 : 56;
    var cls = ['rm-node'];
    if (isProduct) cls.push('is-product');
    if (type === 'blend') cls.push('is-blend');
    if (pending) cls.push('is-pending');
    if (n.type === 'placeholder') cls.push('is-placeholder');
    if (this.selectedNodeId === n.nodeId) cls.push('is-selected');
    if (n.outOfScope) cls.push('is-out');
    var sub = typeMeta.en;
    if (pending) sub += ' · 待核验';
    else if (info && info.process) sub = 'PROCESS';
    var displayLabel = label;
    var displaySub = sub;
    if (NODE_ALIASES[n.nodeId]) {
      displayLabel = NODE_ALIASES[n.nodeId].label;
      displaySub = pending ? NODE_ALIASES[n.nodeId].sub + ' · 待核验' : NODE_ALIASES[n.nodeId].sub;
    }
    var title = label + (pending ? '（含待核验环节）' : '') + ' · 点击查看上下游';
    return '<button class="' + cls.join(' ') + '" data-node="' + esc(n.nodeId) + '" data-key="' + esc(n.key) +
      '" data-lane="' + esc(n.laneKey || 'shared') + '" style="left:' + n.x + 'px;top:' + (n.y - h / 2) +
      'px;width:' + n.w + 'px;height:' + h + 'px;--nt:' + typeMeta.color + '" title="' + esc(title) + '">' +
      '<span class="nt">' + esc(typeMeta.label) + '</span>' +
      '<span class="nl">' + esc(displayLabel) + '</span>' +
      '<span class="ns">' + esc(displaySub) + '</span>' +
      '</button>';
  };

  AtlasRouteMap.prototype.buildNotes = function (model) {
    var html = '';
    (model.notes || []).forEach(function (note) {
      if (note.dataBoard) {
        html += '<div class="rm-data-note" style="left:' + note.x + 'px;top:' + note.y + 'px">' +
          '<b>读图说明 / DATA NOTES</b>' +
          '<span>两路单体在缩聚工序汇合，上游不混合。</span>' +
          '<span>PX→PTA 与 石脑油→乙烯→EO→MEG 是两条独立原料链。</span>' +
          '<span>EO 与 MEG 工艺状态为 draft，因此整条路线标注“含待核验环节”。</span>' +
          '<span>“拉伸 / 热定型”未被数据单列，只作示意占位，不进入正式数据视图。</span>' +
        '</div>';
      } else if (note.placeholder) {
        html += '<div class="rm-placeholder-note" style="left:' + note.x + 'px;top:' + note.y + 'px;width:172px">' +
          '<b>示意占位 · 待审核 / PLACEHOLDER</b>' +
          '拉伸、热定型未在现有已核验数据中单列为独立工序，本框只提示缺口，不作为工艺事实。' +
        '</div>';
      } else {
        html += '<div class="rm-note" style="left:' + note.x + 'px;top:' + note.y + 'px">' + esc(note.text) + '</div>';
      }
    });
    if (this.mainOnly && this.collapsedAll()) {
      html += '<div class="rm-empty" style="left:660px;top:250px">支路已全部收起 · 点击左侧泳道标题展开来源</div>';
    }
    return html;
  };

  AtlasRouteMap.prototype.collapsedAll = function () {
    var self = this;
    var lanes = this.model ? this.model.lanes : [];
    return lanes.length > 0 && lanes.every(function (l) { return !!self.collapsed[l.key]; });
  };

  AtlasRouteMap.prototype.toggleLane = function (key) {
    this.collapsed[key] = !this.collapsed[key];
    this.mainOnly = false;
    this.selectedNodeId = null;
    this.renderStage();
  };

  AtlasRouteMap.prototype.collapseAll = function () {
    var self = this;
    (this.model ? this.model.lanes : []).forEach(function (l) { self.collapsed[l.key] = true; });
    this.mainOnly = true;
    this.selectedNodeId = null;
    this.renderStage();
  };

  AtlasRouteMap.prototype.expandAll = function () {
    this.collapsed = {};
    this.mainOnly = false;
    this.renderStage();
  };

  AtlasRouteMap.prototype.reset = function () {
    this.collapsed = {};
    this.mainOnly = false;
    this.selectedNodeId = null;
    this.activeRouteId = this.group && this.group.map === 'propylene' ? null : this.activeRouteId;
    this.renderAll();
  };

  AtlasRouteMap.prototype.destroy = function () {
    global.removeEventListener('resize', this._onResize);
    if (this._ro) this._ro.disconnect();
    if (this._fitRaf) cancelAnimationFrame(this._fitRaf);
    this.mount.innerHTML = '';
  };

  /* ---------- 模型构造 ---------- */

  AtlasRouteMap.prototype.buildModel = function () {
    if (this.group && this.group.map && BESPOKE[this.group.map]) {
      return this.buildBespoke(this.group.map);
    }
    return this.buildGeneric();
  };

  AtlasRouteMap.prototype.buildBespoke = function (kind) {
    var spec = BESPOKE[kind];
    var self = this;
    var positions = {};
    var nodes = [];
    var lanes = [];
    var edges = [];
    var seen = {};

    var activeRoute = this.activeRouteId;

    /* 共享单节点必须先登记坐标，支路汇入边才能在 addBespokeEdge 里找到 toKey。 */
    var singles = [];
    spec.singles.forEach(function (s) {
      var sharedOut = false;
      if (kind === 'propylene' && s.id === 'n_p_c3_splitter') {
        sharedOut = !!activeRoute && activeRoute !== 'r_propylene_cracking' && activeRoute !== 'r_propylene_fcc';
      }
      if (kind === 'gasoline' && s.id === 'n_gasoline_blend') sharedOut = false;
      var node = {
        key: 'shared|' + s.id, nodeId: s.id, x: s.x, y: s.y, w: s.w,
        laneKey: 'shared', outOfScope: sharedOut, type: s.type || null
      };
      positions[node.key] = node;
      singles.push(node);
    });

    spec.lanes.forEach(function (lane) {
      var metas = self.metas.filter(function (m) { return m.route.routeId === lane.routeId; });
      var meta = metas[0] || self.currentMetas()[0];
      var route = meta ? meta.route : null;
      var out = activeRoute && lane.routeId !== activeRoute;
      var center = lane.top + lane.h / 2;
      var laneRecord = {
        key: lane.key,
        title: lane.title,
        sub: lane.sub,
        top: lane.top,
        h: lane.h,
        alt: !!lane.alt,
        outOfScope: !!out,
        nodes: [],
        guideTo: kind === 'gasoline' ? 986 : (kind === 'propylene' ? 1080 : 840)
      };
      lane.nodes.forEach(function (n) {
        var key = lane.key + '|' + n.id;
        var node = {
          key: key, nodeId: n.id, x: n.x, y: n.y || center, w: n.w,
          laneKey: lane.key, lane: laneRecord, outOfScope: !!out, type: n.type || null
        };
        positions[key] = node;
        laneRecord.nodes.push(node);
        nodes.push(node);
      });
      lanes.push(laneRecord);

      if (!route) return;
      if (lane.branchId) {
        var branch = (route.branches || []).filter(function (b) { return b.branchId === lane.branchId; })[0];
        if (!branch) return;
        branch.edges.forEach(function (edgeId) {
          self.addBespokeEdge(edgeId, lane.key, out, positions, seen, edges);
        });
      } else if (kind === 'propylene') {
        /* 非合并节点：直接使用该来源路线的全部边 */
        (route.edgeIds || []).forEach(function (edgeId) {
          self.addBespokeEdge(edgeId, lane.key, out, positions, seen, edges);
        });
      }
    });

    /* 尾边 */
    var tailMeta = this.currentMetas()[0] || this.metas[0];
    var tailEdges = spec.tail || (tailMeta ? tailMeta.route.tailEdges : []) || [];
    tailEdges.forEach(function (edgeId) {
      self.addBespokeEdge(edgeId, 'shared', false, positions, seen, edges, true);
    });

    edges.forEach(function (rec) {
      if (rec.fromNode === 'n_p_c3_splitter' && activeRoute && activeRoute !== 'r_propylene_cracking' && activeRoute !== 'r_propylene_fcc') {
        rec.outOfScope = true;
      }
    });

    return {
      lanes: lanes,
      nodes: nodes,
      singles: singles,
      edges: edges,
      positions: positions,
      notes: spec.notes || []
    };
  };

  AtlasRouteMap.prototype.addBespokeEdge = function (edgeId, laneKey, outOfScope, positions, seen, edges, sharedEdge) {
    var e = this.data.edgeOf(edgeId);
    if (!e) return;
    var fromKey = (laneKey !== 'shared' && positions[laneKey + '|' + e.from]) ? laneKey + '|' + e.from : ('shared|' + e.from);
    var toKey = (laneKey !== 'shared' && positions[laneKey + '|' + e.to]) ? laneKey + '|' + e.to : ('shared|' + e.to);
    var from = positions[fromKey];
    var to = positions[toKey];
    if (!from || !to) return;
    var dedupe = edgeId + '|' + fromKey + '|' + toKey;
    if (seen[dedupe]) return;
    seen[dedupe] = true;

    var style = styleFor(e.relation, null, edgeId);
    if (this.group && this.group.map === 'fiber' && (edgeId === 'e_pet_feed_pta' || edgeId === 'e_pet_feed_meg')) {
      style = 'blend';
    }
    if (this.group && this.group.map === 'propylene' && laneKey === 'p2' &&
      (edgeId === 'e_fcc_lpg' || edgeId === 'e_gr_c3' || edgeId === 'e_gr_feed')) {
      style = 'byproduct';
    }
    var isBlendBus = this.group && this.group.map === 'gasoline' && e.relation === 'blend_component';
    edges.push({
      edgeId: edgeId,
      fromKey: fromKey,
      toKey: toKey,
      fromNode: e.from,
      toNode: e.to,
      from: from,
      to: to,
      relation: e.relation,
      style: style,
      laneKey: laneKey,
      outOfScope: !!outOfScope,
      blendBus: !!isBlendBus,
      sharedEdge: !!sharedEdge
    });
  };

  /* ---------- 通用路线（非三张定制图的产品详情入口） ---------- */
  AtlasRouteMap.prototype.buildGeneric = function () {
    var self = this;
    var meta = this.activeMeta() || this.metas[0];
    if (!meta) return { lanes: [], nodes: [], singles: [], edges: [], positions: {}, notes: [] };
    var route = meta.route;
    var branches = (route.branches && route.branches.length)
      ? route.branches
      : [{ branchId: 'all', label: route.name || '路线', edges: route.edgeIds || [] }];
    var laneCount = Math.min(5, branches.length);
    var laneH = Math.max(78, Math.min(96, Math.floor(430 / laneCount)));
    var startY = 18;
    var positions = {};
    var nodes = [];
    var lanes = [];
    var edges = [];
    var seen = {};
    var allRouteEdges = (route.edgeIds || []).map(function (id) { return self.data.edgeOf(id); }).filter(Boolean);
    var productNodeId = null;
    allRouteEdges.forEach(function (e) {
      var n = self.data.nodeOf(e.to);
      if (n && n.nodeType === 'product') productNodeId = n.nodeId;
    });
    if (!productNodeId) productNodeId = route.productId ? 'n_' + route.productId : null;

    var mergeId = route.mergeNode || null;

    branches.slice(0, laneCount).forEach(function (branch, index) {
      var seq = self.sequence(branch.edges || []);
      if (mergeId) seq = seq.filter(function (id) { return id !== mergeId; });
      if (productNodeId) seq = seq.filter(function (id) { return id !== productNodeId; });
      var trimmed = false;
      if (seq.length > 6) { seq = seq.slice(-6); trimmed = true; }
      if (!seq.length) return;
      var top = startY + index * laneH;
      var center = top + laneH / 2;
      var laneRecord = {
        key: 'gg' + index,
        title: branch.label || ('支路 ' + (index + 1)),
        sub: trimmed ? '上游共用已折叠' : (meta.admission.presentation === 'mixed' ? '含待核验环节' : ''),
        top: top,
        h: laneH,
        alt: meta.admission.presentation !== 'formal',
        outOfScope: false,
        nodes: [],
        guideTo: mergeId ? 1018 : 1148
      };
      seq.forEach(function (nodeId, ni) {
        var key = laneRecord.key + '|' + nodeId;
        var node = {
          key: key, nodeId: nodeId, x: 120 + ni * 98, y: center,
          w: 94, laneKey: laneRecord.key, lane: laneRecord, outOfScope: false
        };
        positions[key] = node;
        laneRecord.nodes.push(node);
        nodes.push(node);
      });
      lanes.push(laneRecord);
    });

    var midY = 250;
    var singles = [];
    if (mergeId) {
      var mergeNode = { key: 'shared|' + mergeId, nodeId: mergeId, x: 1030, y: midY, w: 92, laneKey: 'shared' };
      positions[mergeNode.key] = mergeNode;
      singles.push(mergeNode);
    }
    if (productNodeId) {
      var productNode = { key: 'shared|' + productNodeId, nodeId: productNodeId, x: mergeId ? 1146 : 1120, y: midY, w: 100, laneKey: 'shared' };
      positions[productNode.key] = productNode;
      singles.push(productNode);
    }

    var add = function (fromKey, toKey, edgeId, laneKey, styleOverride) {
      var from = positions[fromKey];
      var to = positions[toKey];
      if (!from || !to) return;
      var dedupe = (edgeId || from.nodeId + '>' + to.nodeId) + '|' + fromKey + '|' + toKey;
      if (seen[dedupe]) return;
      seen[dedupe] = true;
      var e = edgeId ? self.data.edgeOf(edgeId) : null;
      var style = styleOverride || (e ? styleFor(e.relation, null, edgeId) : 'primary');
      edges.push({
        edgeId: edgeId || (from.nodeId + '>' + to.nodeId),
        fromKey: fromKey, toKey: toKey,
        fromNode: from.nodeId, toNode: to.nodeId,
        from: from, to: to,
        relation: e ? e.relation : 'feed',
        style: style, laneKey: laneKey, outOfScope: false, blendBus: false
      });
    };

    lanes.forEach(function (lane, index) {
      var branch = branches[index];
      if (!branch) return;
      var seq = lane.nodes.map(function (n) { return n.nodeId; });
      for (var i = 0; i < lane.nodes.length - 1; i += 1) {
        var fromId = lane.nodes[i].nodeId;
        var toId = lane.nodes[i + 1].nodeId;
        var edge = (branch.edges || []).map(function (id) { return self.data.edgeOf(id); }).filter(Boolean)
          .filter(function (e) { return e.from === fromId && e.to === toId; })[0];
        add(lane.key + '|' + fromId, lane.key + '|' + toId, edge && edge.edgeId, lane.key);
      }
      var last = lane.nodes[lane.nodes.length - 1];
      if (mergeId) {
        var lastEdge = (branch.edges || []).map(function (id) { return self.data.edgeOf(id); }).filter(Boolean)
          .filter(function (e) { return e.from === last.nodeId && e.to === mergeId; })[0];
        add(lane.key + '|' + last.nodeId, 'shared|' + mergeId, lastEdge && lastEdge.edgeId, lane.key,
          lastEdge ? styleFor(lastEdge.relation, null, lastEdge.edgeId) : 'primary');
      } else if (productNodeId) {
        var pEdge = (branch.edges || []).map(function (id) { return self.data.edgeOf(id); }).filter(Boolean)
          .filter(function (e) { return e.from === last.nodeId && e.to === productNodeId; })[0];
        add(lane.key + '|' + last.nodeId, 'shared|' + productNodeId, pEdge && pEdge.edgeId, lane.key,
          pEdge ? styleFor(pEdge.relation, null, pEdge.edgeId) : 'primary');
      }
    });

    if (mergeId && productNodeId) {
      var tail = (route.tailEdges || []).filter(function (id) {
        var e = self.data.edgeOf(id);
        return e && e.from === mergeId;
      })[0];
      add('shared|' + mergeId, 'shared|' + productNodeId, tail, 'shared', 'primary');
    }

    return {
      lanes: lanes,
      nodes: nodes,
      singles: singles,
      edges: edges,
      positions: positions,
      notes: [{ x: 120, y: 472, text: '上行支路为已准入路线；共用上游可能重复出现，仅表示取用同一物流。' }]
    };
  };

  AtlasRouteMap.prototype.sequence = function (edgeIds) {
    var self = this;
    var edges = (edgeIds || []).map(function (id) { return self.data.edgeOf(id); }).filter(Boolean);
    if (!edges.length) return [];
    var next = {};
    edges.forEach(function (e) { if (!next[e.from]) next[e.from] = e; });
    var start = edges.filter(function (e) {
      return !edges.some(function (x) { return x.to === e.from; });
    })[0] || edges[0];
    var seq = [start.from];
    var cur = start;
    var guard = 0;
    while (cur && guard < 24) {
      if (seq[seq.length - 1] !== cur.to) seq.push(cur.to);
      cur = next[cur.to];
      guard += 1;
      if (cur && seq.indexOf(cur.to) !== -1) break;
    }
    return seq;
  };

  /* ---------- 选中与焦点 ---------- */

  AtlasRouteMap.prototype.selectNode = function (nodeId) {
    if (!nodeId) return;
    if (this.selectedNodeId === nodeId) {
      this.clearSelection();
      return;
    }
    this.selectedNodeId = nodeId;
    this.showNodeCard(nodeId, false);
    this.applyFocus();
  };

  AtlasRouteMap.prototype.clearSelection = function () {
    this.selectedNodeId = null;
    if (this.nodeCard) this.nodeCard.hidden = true;
    this.stage.classList.remove('is-focused');
    if (!this.stage) return;
    this.stage.querySelectorAll('.rm-node.is-selected').forEach(function (el) { el.classList.remove('is-selected'); });
    this.stage.querySelectorAll('.rm-node.is-related').forEach(function (el) { el.classList.remove('is-related'); });
    this.stage.querySelectorAll('.rm-edge-group.is-related').forEach(function (el) { el.classList.remove('is-related'); });
    this.stage.querySelectorAll('.rm-edge-group.is-dim').forEach(function (el) { el.classList.remove('is-dim'); });
  };

  AtlasRouteMap.prototype.applyFocus = function () {
    if (!this.selectedNodeId || !this.stage) return;
    var self = this;
    var related = {};
    this.edgeRecords.forEach(function (rec) {
      if (rec.fromNode === self.selectedNodeId) related[rec.toNode] = true;
      if (rec.toNode === self.selectedNodeId) related[rec.fromNode] = true;
    });
    this.stage.classList.add('is-focused');
    this.stage.querySelectorAll('.rm-node').forEach(function (el) {
      var id = el.getAttribute('data-node');
      el.classList.toggle('is-selected', id === self.selectedNodeId);
      el.classList.toggle('is-related', id !== self.selectedNodeId && !!related[id]);
    });
    this.stage.querySelectorAll('.rm-edge-group').forEach(function (g) {
      var from = g.getAttribute('data-from');
      var to = g.getAttribute('data-to');
      var hit = from === self.selectedNodeId || to === self.selectedNodeId;
      var eitherRelated = related[from] || related[to];
      g.classList.toggle('is-related', hit);
      g.classList.toggle('is-dim', !hit && !eitherRelated);
    });
  };

  AtlasRouteMap.prototype.showNodeCard = function (nodeId, keepFocus) {
    var detail = this.data.nodeDetail(nodeId);
    if (!detail || !this.nodeCard) return;
    var n = detail.node;
    var product = n.productId ? this.data.product(n.productId) : null;
    var badge = '';
    if (n.process) {
      badge = n.pending ? badgeHtml({ presentation: 'mixed' }) : badgeHtml({ presentation: 'formal' });
    } else if (product) {
      badge = product.reviewStatus === 'draft'
        ? '<span class="badge badge-mixed">产品待核验</span>'
        : '<span class="badge badge-formal">产品已登记</span>';
    } else {
      badge = '<span class="badge badge-plain">物料 / 产品节点</span>';
    }
    var desc = n.description || (product ? this.data.summaryOf(product) : '') ||
      '该节点是物料/产品节点，没有独立的工艺描述；请查看关联展品或上下游连线。';
    var inHtml = detail.inEdges.length
      ? detail.inEdges.map(function (e) {
        return '<li><span>' + esc(RELATION_LABELS[e.relation] || e.relation || '输入') + '</span><span>' + esc(e.label) + '</span></li>';
      }).join('')
      : '<li><span>入口</span><span>无上游节点（路线起点）</span></li>';
    var outHtml = detail.outEdges.length
      ? detail.outEdges.map(function (e) {
        return '<li><span>' + esc(RELATION_LABELS[e.relation] || e.relation || '输出') + '</span><span>' + esc(e.label) + '</span></li>';
      }).join('')
      : '<li><span>终点</span><span>无下游节点</span></li>';

    this.nodeCard.innerHTML =
      '<button class="nc-close" aria-label="关闭节点说明">×</button>' +
      '<div class="nc-type">' + esc(n.type.label) + ' · ' + esc(n.type.en) + '</div>' +
      '<h3>' + esc(n.label) + '</h3>' +
      '<div class="nc-status">' + badge + (n.pending ? '<span class="badge badge-plain">draft</span>' : '') + '</div>' +
      '<p class="nc-desc">' + esc(desc) + '</p>' +
      '<div class="nc-section"><h4>上游 / IN</h4><ul class="nc-list">' + inHtml + '</ul></div>' +
      '<div class="nc-section"><h4>下游 / OUT</h4><ul class="nc-list">' + outHtml + '</ul></div>' +
      '<div class="nc-source">' + esc(detail.sourceNote) + '</div>';
    this.nodeCard.hidden = false;
    var self = this;
    this.nodeCard.querySelector('.nc-close').addEventListener('click', function () { self.clearSelection(); });
    if (!keepFocus) this.applyFocus();
  };

  AtlasRouteMap.prototype.fit = function () {
    var self = this;
    if (this._fitRaf) cancelAnimationFrame(this._fitRaf);
    this._fitRaf = requestAnimationFrame(function () {
      if (!self.stageWrap || !self.stage) return;
      var w = self.stageWrap.clientWidth - 14;
      var h = self.stageWrap.clientHeight - 12;
      if (w <= 0 || h <= 0) return;
      var scale = Math.min(w / STAGE_W, h / STAGE_H, 1.22);
      self.stage.style.transform = 'translate(-50%, -50%) scale(' + scale + ')';
    });
  };

  global.AtlasRouteMap = AtlasRouteMap;
})(window);
