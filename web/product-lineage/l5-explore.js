/* 石油产品谱系 · L5 探索模式（阶段 3）
 *
 * 约束：
 * - 不新建 renderer / scene / camera；只往 stage.baseScene 加 Group、往 stage.viewport 加 DOM。
 * - 只读阶段 1 的 ProductLineageData；不写 picked、不发 select_product。
 * - 交互事件：inspect_product（点产品）/ inspect_process（点工艺节点），与挑战事件完全隔离。
 * - 生命周期由 l5.js 调用 show/hide/dispose；本模块不接管 stage.use/back。
 */
(function (global) {
  'use strict';

  var CATS = [
    { id: 'refining_product', label: '燃料产品', color: 0xd8a24a, hex: '#d8a24a' },
    { id: 'specialty_oil_byproduct', label: '特种油品及副产品', color: 0x8fb6ad, hex: '#8fb6ad' },
    { id: 'petrochemical_feedstock', label: '石化原料', color: 0x9db8c8, hex: '#9db8c8' },
    { id: 'chemical_intermediate', label: '化工中间体', color: 0xc2a6cf, hex: '#c2a6cf' },
    { id: 'downstream_material', label: '下游化工材料', color: 0x8fc9a0, hex: '#8fc9a0' }
  ];
  var TIER = { A: '完整体验', B: '基础体验', C: '延伸展示' };
  var NODE_COLOR = {
    feedstock: 0x9db8c8,
    fraction: 0x8fb6ad,
    process: 0x7fb8c9,
    intermediate: 0xc2a6cf,
    blend: 0xd8a24a,
    product: 0xe0b268
  };
  var NODE_TYPE_LABEL = {
    feedstock: '原料',
    fraction: '馏分',
    process: '工艺',
    intermediate: '中间体',
    blend: '调合',
    product: '产品'
  };

  /* 路线取景的纯几何计算（不依赖 THREE / DOM），便于直接测试边界。
   * points: [{x,y,z}] 世界坐标；返回 null 表示没有可用节点。
   * 边界处理：
   *  - 空数组 / 全部非法坐标 → null
   *  - 单节点或共面（零尺寸）→ 用 12 的下限跨度兜底，避免相机贴进节点
   *  - fov 非法（0/负/>=180/非数字）→ 回退 40°（immersion.js 场景相机实际值）
   *  - aspect 非法 → 1；极窄宽高比按横向视野放宽距离
   *  - 距离不小于 near 的 20 倍，避免被近裁面切掉 */
  function computeRouteFrame(points, fovDeg, aspect, near) {
    if (!points || !points.length) return null;
    var minX = Infinity, minY = Infinity, minZ = Infinity;
    var maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    var valid = 0;
    points.forEach(function (p) {
      if (!p || !isFinite(p.x) || !isFinite(p.y) || !isFinite(p.z)) return;
      valid += 1;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    });
    if (!valid || !isFinite(minX)) return null;
    var center = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2 };
    var size = { x: maxX - minX, y: maxY - minY, z: maxZ - minZ };
    var span = Math.max(size.x, size.y, size.z * 0.85, 12);
    var deg = isFinite(fovDeg) && fovDeg > 1 && fovDeg < 179 ? fovDeg : 40;
    var halfH = Math.tan((deg * Math.PI / 180) / 2);
    var ratio = isFinite(aspect) && aspect > 0 ? aspect : 1;
    var halfW = halfH * ratio;
    var byHeight = (span / 2) / halfH;
    var byWidth = size.x > 0 ? (size.x / 2) / halfW : 0;
    var dist = Math.max(byHeight, byWidth) * 1.35 + 6;
    var n = isFinite(near) && near > 0 ? near : 0.1;
    dist = Math.max(dist, n * 20);
    return {
      center: center, size: size, span: span,
      fov: deg, aspect: ratio, dist: dist, nodeCount: valid
    };
  }

  function create(ctx) {
    var THREE = ctx.THREE;
    var stage = ctx.stage;
    var anchor = ctx.anchor;
    var D = global.ProductLineageData;
    var A = global.ProductLineageAdmission || null;
    var camera = ctx.getCamera();

    /* 准入上下文：只读快照，供 admission helper 计算路线内工艺状态。
       helper 未加载时 admissionOf* 退化为“全部视为正式”，并 console.warn 一次，
       保证旧加载顺序下不会白屏（但会在控制台暴露配置问题）。 */
    var admissionCtx = { graph: D ? D.graph : null, processes: D ? { all: D.processes } : null };
    var admissionWarned = false;
    function needAdmission() {
      if (A) return A;
      if (!admissionWarned && typeof console !== 'undefined' && console.warn) {
        admissionWarned = true;
        console.warn('[product-lineage] ProductLineageAdmission 未加载：审核准入判断退化为放行，请检查脚本顺序。');
      }
      return null;
    }

    var root = new THREE.Group();
    root.name = 'product-lineage-explore';
    root.position.copy(anchor);
    stage.baseScene.add(root);

    var OV = new THREE.Group();
    var RT = new THREE.Group();
    OV.name = 'product-lineage-overview';
    RT.name = 'product-lineage-route';
    root.add(OV);
    root.add(RT);
    RT.visible = false;
    root.visible = false;

    var GEO = {
      node: new THREE.SphereGeometry(0.72, 18, 12),
      ring: new THREE.TorusGeometry(0.92, 0.05, 8, 28),
      proxy: new THREE.SphereGeometry(1.05, 10, 8),
      slab: new THREE.BoxGeometry(1, 0.08, 1),
      hub: new THREE.CylinderGeometry(1.5, 1.7, 0.4, 28),
      hubRing: new THREE.TorusGeometry(2.1, 0.06, 8, 40),
      equip: new THREE.CylinderGeometry(0.6, 0.7, 1, 16)
    };
    var productPickables = [];
    var decorPickables = [];   // 装置示意/教学枢纽：只做说明与回全景，不参与产品选择
    var nodePickables = [];
    var productNodes = {};   // productId -> {root, mesh, ring, label, tag, baseMesh, proxy, cat, visual, fallback}
    var visualsLib = null;   // 产品展品共享材质/几何；只由本模块创建和释放
    var labelLayer = null;   // 概览产品标签的 DOM 层，避免 14×2 个精灵互相压字
    var labelItems = [];
    var labelVec = new THREE.Vector3();
    var labelProjected = new THREE.Vector3();
    var laneInfo = [];
    var routeLabels = [];
    var routeNodes = {};     // nodeId -> {root, mesh, ring, pos, type, pending, labelEl, lane}
    var routeEdges = [];     // 当前路线边记录，用于选中节点时只提亮直接关系
    var routeLabelLayer = null;
    var routeLabelItems = [];
    var routeLaneItems = [];
    var routeGeo = null;     // 路线节点共享几何；登记到 SHARED_GEO，避免切路线时误释放
    var routeHeadEl = null;
    var legendEl = null;
    var legendBase = '';
    var hiddenBranches = {}; // routeId -> {branchId: true}，仅运行时状态，不写知识数据
    var routeLabelVec = new THREE.Vector3();
    var routeLabelProjected = new THREE.Vector3();
    var routeLabelRects = [];
    var zoomFocus = new THREE.Vector3(); // 滚轮缩放的中心点（概览/路线/节点）
    var lodTimer = null;
    var hoverProduct = null;
    var hubLabel = null;
    var equipLabels = [];
    var quizEl = null;
    var quiz = { pid: null, i: 0, picked: -1, answered: false, score: 0, done: false };
    var hostPatched = false;   // 是否为 stage.viewport 临时补过 position:relative

    var state = {
      view: 'overview',
      category: 'all',
      productId: null,
      routeId: null,
      nodeId: null,
      drawerOpen: false
    };
    var built = false;
    var visible = false;
    var ui = null, drawerEl = null, nodeEl = null, toastEl = null, catsEl = null, routesEl = null;

    /* ---------- 小工具 ---------- */
    function esc(v) {
      return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }
    function product(id) { return D && D.getProduct ? D.getProduct(id) : null; }
    function catLabel(id) {
      for (var i = 0; i < CATS.length; i += 1) if (CATS[i].id === id) return CATS[i].label;
      return id || '';
    }
    function processInfo(id) { return D && D.getProcess ? D.getProcess(id) : null; }
    function catOf(id) {
      for (var i = 0; i < CATS.length; i += 1) if (CATS[i].id === id) return CATS[i];
      return CATS[0];
    }

    /* ---------- 审核准入封装（统一入口，避免各处各写一套判断） ---------- */
    /* 正式教学视图可展示的路线：自身已准入，且至少有一条可用。draft/retired 路线一律排除。 */
    function visibleRoutesOf(productId) {
      var all = (D && D.routesForProduct) ? D.routesForProduct(productId) : [];
      var adm = needAdmission();
      if (!adm) return all;
      return adm.visibleRoutes(all, admissionCtx);
    }
    function admissionOfRoute(route) {
      var adm = needAdmission();
      if (!adm || !route) return { presentation: 'formal', visible: true, formal: true, badge: null, pendingProcessIds: [] };
      return adm.routeAdmission(route, admissionCtx);
    }
    function admissionOfProcess(pr) {
      var adm = needAdmission();
      if (!adm || !pr) return { presentation: 'formal', formal: true, pending: false, hidden: false, status: 'source_verified' };
      return adm.processAdmission(pr);
    }
    /* 工艺说明只在工艺本身已准入时作为正式内容展示；
       draft 工艺被正式路线引用时，说明降级为“待核验”，不与已核验文本同语气。 */
    function isProcessFormal(pr) { return admissionOfProcess(pr).formal; }

    function label(text, hex, scale) {
      if (typeof global.__lvlLabel === 'function') {
        var sp = global.__lvlLabel(text, hex || '#c9d6dc');
        if (scale) sp.scale.set(scale[0], scale[1], 1);
        return sp;
      }
      return makeFallbackLabel(text, hex);
    }
    function makeFallbackLabel(text, hex) {
      var canvas = document.createElement('canvas');
      var pad = 16, fs = 42;
      var c2 = canvas.getContext('2d');
      c2.font = '600 ' + fs + 'px sans-serif';
      var w = Math.ceil(c2.measureText(text).width) + pad * 2;
      canvas.width = w; canvas.height = fs + pad * 2;
      var c = canvas.getContext('2d');
      c.font = '600 ' + fs + 'px sans-serif';
      c.fillStyle = 'rgba(8,13,16,.82)';
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.fillStyle = hex || '#c9d6dc';
      c.textBaseline = 'middle';
      c.fillText(text, pad, canvas.height / 2);
      var tex = new THREE.CanvasTexture(canvas);
      tex.minFilter = THREE.LinearFilter;
      var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
      var sp = new THREE.Sprite(mat);
      sp.scale.set((canvas.width / canvas.height) * 0.9, 0.9, 1);
      return sp;
    }
    /* 共享资源登记：这些几何在 create() 生命周期内被多个 Mesh 复用，
       只能在 dispose() 时统一释放，不能被 clearGroup() 释放。
       之前 ARROW_GEO 是懒创建且不在白名单里，导致第二次切换路线时箭头几何已被
       dispose 却仍被复用（渲染失效）。这里改为显式登记，新增共享几何不再依赖
       手工维护的一组 !== 比较。 */
    var SHARED_GEO = [];
    function hostSharedGeometry(geo) {
      if (geo && SHARED_GEO.indexOf(geo) < 0) SHARED_GEO.push(geo);
      return geo;
    }
    Object.keys(GEO).forEach(function (k) { hostSharedGeometry(GEO[k]); });
    var ARROW_GEO = hostSharedGeometry(new THREE.ConeGeometry(0.13, 0.4, 10));

    function isSharedGeometry(geo) {
      return !!geo && SHARED_GEO.indexOf(geo) >= 0;
    }
    /* 释放一个子对象上的实例资源；共享几何与外部纹理不动。
       material.map 由 __lvlLabel 创建的 CanvasTexture 属于实例资源，随材质一起释放。 */
    function disposeInstance(o) {
      if (o.geometry && !isSharedGeometry(o.geometry)) o.geometry.dispose();
      if (!o.material) return;
      var mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(function (mat) {
        if (!mat) return;
        if (mat.map && mat.map.dispose) mat.map.dispose();
        mat.dispose();
      });
    }
    function clearGroup(group) {
      while (group.children.length) {
        var child = group.children.pop();
        child.traverse(function (o) { disposeInstance(o); });
      }
    }
    function disposeSharedGeometry() {
      SHARED_GEO.forEach(function (geo) { if (geo && geo.dispose) geo.dispose(); });
      SHARED_GEO.length = 0;
      ARROW_GEO = null;
    }
    function lineMaterial(color, dashed, opacity) {
      if (dashed) {
        return new THREE.LineDashedMaterial({ color: color, dashSize: 0.55, gapSize: 0.38, transparent: opacity != null, opacity: opacity == null ? 1 : opacity });
      }
      return new THREE.LineBasicMaterial({ color: color, transparent: opacity != null, opacity: opacity == null ? 1 : opacity });
    }
    function addLine(group, from, to, color, dashed, opacity) {
      var geo = new THREE.BufferGeometry().setFromPoints([from, to]);
      var line = new THREE.Line(geo, lineMaterial(color, dashed, opacity));
      if (dashed) line.computeLineDistances();
      group.add(line);
      return line;
    }
    function addArrow(group, from, to, color) {
      var dir = new THREE.Vector3().subVectors(to, from);
      if (dir.lengthSq() < 1e-6) return null;
      var m = new THREE.Mesh(ARROW_GEO, new THREE.MeshBasicMaterial({ color: color, toneMapped: false }));
      m.position.copy(from).lerp(to, 0.6);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      group.add(m);
      return m;
    }
    function nodePoint(nodeId) {
      return routeNodes[nodeId] ? routeNodes[nodeId].pos : new THREE.Vector3();
    }
    function currentLook() {
      var t = camera.getWorldDirection(new THREE.Vector3());
      return camera.position.clone().add(t.multiplyScalar(10));
    }
    function fly(to, toT, dur, done) {
      if (!ctx.fly) return;
      ctx.fly(camera.position.clone(), currentLook(), to, toT, dur || 1000, done);
    }
    function emit(action, name) {
      if (stage.setInteraction) stage.setInteraction(action, name, 'explore');
    }
    function persist(extra) {
      if (!global.ProductLineageState) return;
      var patch = {
        productId: state.productId,
        routeId: state.routeId,
        processId: state.nodeId ? (processInfo(state.nodeId.slice(2)) ? state.nodeId.slice(2) : null) : null,
        exploreView: state.view,
        category: state.category,
        drawerOpen: state.drawerOpen
      };
      if (extra) Object.keys(extra).forEach(function (k) { patch[k] = extra[k]; });
      global.ProductLineageState.update(patch);
    }
    function toast(msg) {
      if (!toastEl) return;
      toastEl.innerHTML = msg;
      toastEl.hidden = false;
      clearTimeout(toastEl._t);
      toastEl._t = setTimeout(function () { toastEl.hidden = true; }, 4200);
    }

    /* ---------- DOM ---------- */
    function ensureUI() {
      if (ui) return;
      ui = document.createElement('div');
      ui.id = 'pl5-ui';
      ui.className = 'pl5';
      ui.innerHTML = [
        '<div class="pl5-bar">',
        '  <div class="pl5-brand"><span class="pl5-kicker">05 / 05 · 终端产品 · 产品去向</span><b>产品谱系</b><span>探索模式 · 教学分类，不是实体管道</span></div>',
        '  <div class="pl5-cats" id="pl5-cats" role="group" aria-label="产品类别"></div>',
        '  <div class="pl5-actions">',
        '    <button type="button" class="pl5-btn" data-act="overview">产品全景</button>',
        '    <button type="button" class="pl5-btn pl5-btn--ghost" data-act="exit">返回章节</button>',
        '  </div>',
        '</div>',
        '<div class="pl5-routes" id="pl5-routes" hidden></div>',
        '<div class="pl5-rhead" id="pl5-rhead" hidden></div>',
        '<div class="pl5-labels" id="pl5-labels" aria-hidden="true"></div>',
        '<div class="pl5-route-labels" id="pl5-route-labels" aria-hidden="true"></div>',
        '<div class="pl5-rlegend" id="pl5-rlegend" hidden></div>',
        '<aside class="pl5-quiz" id="pl5-quiz" aria-label="产品问答"></aside>',
        '<div class="pl5-drawer" id="pl5-drawer"></div>',
        '<div class="pl5-node" id="pl5-node" hidden></div>',
        '<div class="pl5-toast" id="pl5-toast" hidden></div>',
        '<div class="pl5-legend" id="pl5-legend" aria-label="图例说明">',
        '  <b class="pl5-legend__title">图例 · 说明</b>',
        '  <span title="真实设备模型在 04 炼化；这里的装置只是教学示意，不能定位"><i class="dot dot--real"></i>真实设备（04 炼化）</span>',
        '  <span title="球体是产品节点，点击查看产品详情与路线"><i class="dot dot--product"></i>产品节点</span>',
        '  <span title="虚线表示教学分类关系，不是工业物流管线"><i class="line line--teach"></i>教学关系（非物流）</span>',
        '  <span title="标注“替代”的虚线路线，不是必经步骤"><i class="line line--alt"></i>替代路线</span>',
        '</div>'
      ].join('');
      /* .pl5 用 absolute inset:0 定位；viewport 若是 static，抽屉/索引会相对 window 定位并溢出场景。 */
      if (stage.viewport && window.getComputedStyle(stage.viewport).position === 'static') {
        stage.viewport.style.position = 'relative';
        hostPatched = true;
      }
      stage.viewport.appendChild(ui);
      drawerEl = ui.querySelector('#pl5-drawer');
      nodeEl = ui.querySelector('#pl5-node');
      toastEl = ui.querySelector('#pl5-toast');
      catsEl = ui.querySelector('#pl5-cats');
      routesEl = ui.querySelector('#pl5-routes');
      routeHeadEl = ui.querySelector('#pl5-rhead');
      legendEl = ui.querySelector('#pl5-legend');
      legendBase = legendEl ? legendEl.innerHTML : '';
      quizEl = ui.querySelector('#pl5-quiz');
      labelLayer = ui.querySelector('#pl5-labels');
      routeLabelLayer = ui.querySelector('#pl5-route-labels');
      catsEl.innerHTML = '<button type="button" data-act="cat" data-cat="all">全部</button>' +
        CATS.map(function (c) { return '<button type="button" data-act="cat" data-cat="' + c.id + '">' + c.label + '</button>'; }).join('');
      ui.addEventListener('pointerdown', function (e) { e.stopPropagation(); }, true);
      ui.addEventListener('wheel', function (e) { e.stopPropagation(); }, { passive: true, capture: true });
      ui.addEventListener('click', onUiClick);
      ui.addEventListener('pointermove', function (e) { e.stopPropagation(); }, true);
    }

    function onUiClick(e) {
      var b = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!b) return;
      var act = b.getAttribute('data-act');
      if (act === 'cat') { setCategory(b.getAttribute('data-cat')); }
      else if (act === 'overview') { backToOverview(); }
      else if (act === 'exit') { if (ctx.onExit) ctx.onExit(); }
      else if (act === 'product') { selectProduct(b.getAttribute('data-product')); }
      else if (act === 'open-drawer') { state.drawerOpen = true; persist(); render(); }
      else if (act === 'close-drawer') { state.drawerOpen = false; persist(); render(); }
      else if (act === 'route') { openRoute(b.getAttribute('data-route')); }
      else if (act === 'branch') { toggleBranch(b.getAttribute('data-branch')); }
      else if (act === 'node') { selectNode(b.getAttribute('data-node')); }
      else if (act === 'close-node') { closeNode(); }
      else if (act === 'locate') { locate(b.getAttribute('data-process')); }
      else if (act === 'quiz-answer') { answerQuiz(Number(b.getAttribute('data-opt'))); }
      else if (act === 'quiz-next') { nextQuiz(); }
      else if (act === 'quiz-retry') { resetQuiz(state.productId); renderQuiz(); }
      else if (act === 'quiz-route') {
        if (!state.productId) { toast('先选择一个产品'); return; }
        var rs = visibleRoutesOf(state.productId);
        if (!rs.length) { toast('该产品的工艺路线尚未完成核验，暂不展示'); return; }
        var primary = rs.filter(function (r) { return r.kind === 'primary'; })[0] || rs[0];
        openRoute(primary.routeId);
      }
    }

    function render() {
      renderBar();
      renderRoutes();
      renderQuiz();
      renderDrawer();
      renderNodeCard();
    }

    function renderBar() {
      if (!ui) return;
      Array.prototype.forEach.call(catsEl.children, function (c) {
        c.classList.toggle('is-on', c.getAttribute('data-cat') === state.category);
      });
      ui.classList.toggle('is-route', state.view === 'route');
      catsEl.hidden = state.view === 'route';
      /* bar 高度随类别换行变化，索引必须跟着 bar 下沿走，不能写死 top。 */
      var bar = ui.querySelector('.pl5-bar');
      if (bar) {
        var bh = bar.offsetHeight;
        if (bh > 0) {
          ui.style.setProperty('--pl5-bar-h', bh + 'px');
          if (quizEl) quizEl.style.top = Math.round(bh + 18) + 'px';
        }
      }
    }

    function routeKindLabel(kind) {
      return kind === 'alternative' ? '替代' : kind === 'blend' ? '调合' : '主路线';
    }
    /* 路线按钮的统一角标：kind + 准入状态。draft 路线不会进入这里，
       但 mixed（含 draft 工艺）必须显式标注，不能与全核验路线看起来一样。 */
    function routeBadgeMarkup(r) {
      var a = admissionOfRoute(r);
      var kind = esc(routeKindLabel(r.kind));
      if (a.presentation === 'mixed') {
        return '<i class="is-pending">' + kind + ' · 含待核验环节</i>';
      }
      return '<i>' + kind + '</i>';
    }

    function renderRoutes() {
      if (!routesEl) return;
      var p = product(state.productId);
      if (!p || state.view !== 'route') {
        routesEl.hidden = true; routesEl.innerHTML = '';
        if (routeHeadEl) { routeHeadEl.hidden = true; routeHeadEl.innerHTML = ''; }
        if (routeLabelLayer) routeLabelLayer.hidden = true;
        if (legendEl && legendBase) legendEl.innerHTML = legendBase;
        return;
      }
      var list = visibleRoutesOf(p.productId);
      routesEl.hidden = false;
      var current = state.routeId ? D.getRoute(state.routeId) : null;
      var branchChips = '';
      if (current && (current.branches || []).length > 1) {
        var hiddenMap = hiddenBranches[current.routeId] || {};
        branchChips = '<span class="pl5-routes__sep" aria-hidden="true"></span><span class="pl5-routes__label">支路</span>' +
          '<button type="button" class="pl5-rbranch' + (Object.keys(hiddenMap).length ? '' : ' is-on') + '" data-act="branch" data-branch="">全部</button>' +
          current.branches.map(function (b, i) {
            var off = !!hiddenMap[b.branchId];
            return '<button type="button" class="pl5-rbranch' + (off ? ' is-off' : '') + '" data-act="branch" data-branch="' + esc(b.branchId) + '" title="' + esc(off ? '展开' : '折叠') + ' ' + esc(b.label || b.branchId) + '">' +
              String.fromCharCode(65 + i) + ' · ' + esc(b.label || b.branchId) + '</button>';
          }).join('');
      }
      if (legendEl) {
        legendEl.innerHTML = '<b class="pl5-legend__title">路线图例</b>' +
          '<span><i class="dot" style="background:#9db8c8"></i>原料</span>' +
          '<span><i class="dot" style="background:#8fb6ad"></i>馏分</span>' +
          '<span><i class="dot" style="background:#7fb8c9"></i>工艺</span>' +
          '<span><i class="dot" style="background:#c2a6cf"></i>中间体</span>' +
          '<span><i class="dot" style="background:#e0b268"></i>产品</span>' +
          '<span><i class="line" style="background:#b7c9d4"></i>主路线</span>' +
          '<span><i class="line line--alt"></i>替代/待核验</span>' +
          '<span><i class="line line--teach"></i>副产/教学关系</span>';
      }
      routesEl.innerHTML = '<span class="pl5-routes__label">典型路线</span>' +
        list.map(function (r) {
          return '<button type="button" data-act="route" data-route="' + esc(r.routeId) + '"' +
            (r.routeId === state.routeId ? ' class="is-on"' : '') + '>' +
            esc(r.name) + routeBadgeMarkup(r) + '</button>';
        }).join('') + branchChips +
        '<button type="button" class="pl5-routes__back" data-act="overview">← 返回全景</button>';

      if (routeHeadEl && current) {
        var adm = admissionOfRoute(current);
        var nodeCount = Object.keys(routeNodes).length;
        var edgeCount = routeEdges.length;
        routeHeadEl.hidden = false;
        routeHeadEl.innerHTML = '<div class="pl5-rhead__eyebrow">ROUTE · ' + esc(p.name) + '</div>' +
          '<div class="pl5-rhead__title"><b>' + esc(current.name) + '</b><span>' + esc(routeKindLabel(current.kind)) + '</span></div>' +
          '<p class="pl5-rhead__summary">' + esc(current.summary || '') + '</p>' +
          '<div class="pl5-rhead__meta">' +
            '<span>' + nodeCount + ' 节点 · ' + edgeCount + ' 条关系 · ' + ((current.branches || []).length) + ' 支路</span>' +
            (adm.presentation === 'mixed'
              ? '<em class="is-pending">含待核验环节 · ' + adm.pendingProcessIds.length + ' 个工艺</em>'
              : '<em class="is-formal">' + (current.reviewStatus === 'source_verified' ? '来源已核验' : '审核准入') + '</em>') +
            '<span class="pl5-rhead__hint">点击节点看输入输出与作用；支路可折叠</span>' +
          '</div>';
      }
    }

    function toggleBranch(branchId) {
      var r = state.routeId ? D.getRoute(state.routeId) : null;
      if (!r || (r.branches || []).length < 2) { toast('当前路线只有一条支路'); return; }
      if (!hiddenBranches[r.routeId]) hiddenBranches[r.routeId] = {};
      if (!branchId) {
        hiddenBranches[r.routeId] = {};
        toast('已显示全部支路');
      } else {
        if (hiddenBranches[r.routeId][branchId]) delete hiddenBranches[r.routeId][branchId];
        else hiddenBranches[r.routeId][branchId] = true;
        var visible = (r.branches || []).filter(function (b) { return !hiddenBranches[r.routeId][b.branchId]; });
        if (!visible.length) {
          delete hiddenBranches[r.routeId][branchId];
          toast('至少保留一条支路；已恢复该支路');
        }
      }
      buildRoute();
      if (state.nodeId && !routeNodes[state.nodeId]) closeNode();
      paintSelection();
      renderRoutes();
      applyLabels();
      renderNodeCard();
      frameRoute(650);
    }

    function resetQuiz(pid) {
      quiz = { pid: pid || null, i: 0, picked: -1, answered: false, score: 0, done: false };
    }
    function quizBank() {
      var banks = global.ProductLineageQuiz && global.ProductLineageQuiz.byProduct;
      return banks && state.productId ? banks[state.productId] : null;
    }
    function renderQuiz() {
      if (!quizEl) return;
      var p = product(state.productId);
      var bank = quizBank();
      var head = '<div class="pl5-quiz__head"><b>产品问答</b><span>' +
        (p ? esc(p.name) : '先选产品') + '</span>' +
        (p ? '<button type="button" class="pl5-quiz__route" data-act="quiz-route">查看工艺路线</button>' : '') +
        '</div>';
      if (!p) {
        quizEl.innerHTML = head + '<div class="pl5-quiz__body"><p class="pl5-quiz__hint">点击场景中的产品球，选择产品后开始 2–5 道随堂问答。答题只影响本面板，不计入 M5。</p></div>';
        return;
      }
      if (!bank || !bank.questions || !bank.questions.length) {
        quizEl.innerHTML = head + '<div class="pl5-quiz__body"><p class="pl5-quiz__hint">该产品暂无已审核问答。</p></div>';
        return;
      }
      if (quiz.pid !== p.productId) resetQuiz(p.productId);
      var total = bank.questions.length;
      var body;
      if (quiz.done) {
        body = '<div class="pl5-quiz__done"><b>答对 ' + quiz.score + ' / ' + total + '</b><p>' +
          (quiz.score === total ? '全部正确，可以换个产品继续。' : '可以再练一次，或切换产品。') +
          '</p><button type="button" class="pl5-btn" data-act="quiz-retry">再练一次</button></div>';
      } else {
        var q = bank.questions[quiz.i];
        body = '<div class="pl5-quiz__progress"><span>第 ' + (quiz.i + 1) + ' / ' + total + ' 题</span><em>答对 ' + quiz.score + '</em></div>' +
          '<p class="pl5-quiz__q">' + esc(q.q) + '</p><div class="pl5-quiz__opts">' +
          q.options.map(function (o, i) {
            var cls = 'pl5-quiz__opt';
            if (quiz.answered) {
              if (i === q.a) cls += ' is-correct';
              else if (i === quiz.picked) cls += ' is-wrong';
            }
            return '<button type="button" class="' + cls + '" data-act="quiz-answer" data-opt="' + i + '"' +
              (quiz.answered ? ' disabled' : '') + '><i>' + String.fromCharCode(65 + i) + '</i>' + esc(o) + '</button>';
          }).join('') + '</div>';
        if (quiz.answered) {
          body += '<div class="pl5-quiz__why"><b class="pl5-quiz__ans">正确答案：' + String.fromCharCode(65 + q.a) + '</b><p class="pl5-quiz__whylabel">解释：</p><p>' + esc(q.why) + '</p></div>' +
            '<button type="button" class="pl5-btn pl5-quiz__next" data-act="quiz-next">' +
            (quiz.i + 1 < total ? '下一题 →' : '看结果') + '</button>';
        }
      }
      quizEl.innerHTML = head + '<div class="pl5-quiz__body">' + body + '</div>';
    }
    function answerQuiz(opt) {
      if (quiz.answered) return;
      var bank = quizBank();
      if (!bank) return;
      var q = bank.questions[quiz.i];
      if (!q || typeof opt !== 'number' || opt < 0 || opt >= q.options.length) return;
      quiz.picked = opt;
      quiz.answered = true;
      if (opt === q.a) quiz.score += 1;
      renderQuiz();
    }
    function nextQuiz() {
      if (!quiz.answered) return;
      var bank = quizBank();
      if (!bank) return;
      if (quiz.i + 1 < bank.questions.length) {
        quiz.i += 1;
        quiz.picked = -1;
        quiz.answered = false;
      } else quiz.done = true;
      renderQuiz();
    }

    function renderDrawer() {
      if (!drawerEl) return;
      drawerEl.classList.toggle('is-closed', !state.drawerOpen);
      if (!state.drawerOpen) {
        drawerEl.innerHTML = '<button type="button" class="pl5-drawer__open" data-act="open-drawer">产品详情</button>';
        return;
      }
      var p = product(state.productId);
      if (!p) {
        drawerEl.innerHTML = '<div class="pl5-drawer__head"><b>产品谱系 · 探索</b><button type="button" class="pl5-x" data-act="close-drawer" aria-label="收起">×</button></div>' +
          '<p class="pl5-drawer__lede">点击场景中的产品节点，或从下面分类里选一个产品。探索查看不会计入知识挑战，也不会完成 M5。</p>' +
          '<div class="pl5-list">' + CATS.map(function (c) {
            var items = D.products.filter(function (x) { return x.category === c.id; });
            return '<div class="pl5-list__group"><h4><i style="background:' + c.hex + '"></i>' + c.label + '</h4>' +
              items.map(function (x) {
                return '<button type="button" data-act="product" data-product="' + esc(x.productId) + '">' + esc(x.name) + '<em>' + esc(x.tier) + '</em></button>';
              }).join('') + '</div>';
          }).join('') + '</div>';
        return;
      }
      var routes = visibleRoutesOf(p.productId);
      var allRoutes = D.routesForProduct(p.productId);
      var hiddenRouteCount = allRoutes.length - routes.length;
      var allFacts = D.factsFor('product', p.productId);
      var verifiedFacts = allFacts.filter(function (f) { return f.reviewStatus === 'source_verified'; });
      function textsOf(type) {
        return verifiedFacts.filter(function (f) { return f.factType === type; }).map(function (f) { return f.factText; });
      }
      var defLines = textsOf('definition');
      var charLines = textsOf('characteristics');
      var useLines = textsOf('use');
      var srcMap = {};
      verifiedFacts.forEach(function (f) { (f.sourceRefs || []).forEach(function (sid) { if (!srcMap[sid]) srcMap[sid] = D.getSource(sid); }); });
      var sources = Object.keys(srcMap).map(function (k) { return srcMap[k]; }).filter(Boolean);
      /* 定位入口只列“已准入路线里的、已核验映射的”工艺，避免把 draft 工艺也挂上定位按钮。 */
      var locatables = [];
      routes.forEach(function (r) {
        (r.edgeIds || []).forEach(function (eid) {
          var e = edgeById(eid);
          if (!e) return;
          var pid = e.to.indexOf('n_p_') === 0 ? e.to.slice(2) : null;
          if (!pid) return;
          var pr = processInfo(pid);
          if (!isProcessFormal(pr)) return;
          var m = D.getDeviceMapping(pid);
          if (m && m.locatable && !locatables.some(function (x) { return x.processId === pid; })) locatables.push({ processId: pid, mapping: m });
        });
      });
      drawerEl.innerHTML = '<div class="pl5-drawer__head">' +
        '<div><span class="pl5-eyebrow">' + esc(catLabel(p.category)) + ' · ' + esc(TIER[p.tier] || p.tier) + '</span><b>' + esc(p.name) + '</b></div>' +
        '<div class="pl5-drawer__headbtns"><button type="button" class="pl5-x" data-act="close-drawer" aria-label="收起">×</button></div></div>' +
        (defLines.length
          ? '<p class="pl5-def">' + defLines.map(esc).join(' ') + '</p>'
          : '<p class="pl5-def pl5-muted">该产品的简介尚未完成来源核验，暂不展示。</p>') +
        (charLines.length ? '<div class="pl5-sec"><h3>基本特点</h3><ul>' + charLines.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '') +
        (useLines.length ? '<div class="pl5-sec"><h3>主要用途</h3><div class="pl5-tags">' + useLines.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</div></div>' : '') +
        '<div class="pl5-sec"><h3>典型工艺路线</h3><div class="pl5-routelist">' +
        (routes.length
          ? routes.map(function (r) {
              var a = admissionOfRoute(r);
              return '<button type="button" data-act="route" data-route="' + esc(r.routeId) + '"><b>' + esc(r.name) + '</b><em>' +
                routeKindLabel(r.kind) + ' · ' + (r.branches || []).length + ' 分支' +
                (a.presentation === 'mixed' ? ' · 含 ' + a.pendingProcessIds.length + ' 个待核验环节' : '') +
                '</em></button>';
            }).join('')
          : '<p class="pl5-muted">该产品的工艺路线尚未完成来源核验，暂不展示。</p>') +
        (hiddenRouteCount > 0
          ? '<p class="pl5-muted">另有 ' + hiddenRouteCount + ' 条路线因审核状态未达标，未列入正式路线。</p>'
          : '') +
        '</div></div>' +
        (locatables.length ? '<div class="pl5-sec"><h3>工艺定位</h3><div class="pl5-locate">' + locatables.map(function (x) {
          return '<button type="button" data-act="locate" data-process="' + esc(x.processId) + '">前往 04 炼化定位 ' + esc(x.mapping.deviceLabel || x.processId) + '</button>';
        }).join('') + '</div></div>' : '') +
        '<div class="pl5-sec"><h3>来源资料 <em>' + verifiedFacts.length + ' 条已核验</em></h3><ul class="pl5-sources">' +
        (sources.length ? sources.slice(0, 6).map(function (s) {
          return '<li><span class="pl5-grade">' + esc(s.grade) + '</span><a href="' + esc(s.url) + '" target="_blank" rel="noreferrer">' + esc(s.title) + '</a><i>' + esc(s.org) + '</i></li>';
        }).join('') : '<li class="pl5-muted">暂无已核验来源条目</li>') + '</ul></div>' +
        '<div class="pl5-drawer__foot"><span>' + verifiedFacts.length + '/' + allFacts.length + ' 条事实已核验</span></div>';
    }

    function renderNodeCard() {
      if (!nodeEl) return;
      var node = state.nodeId ? D.getNode(state.nodeId) : null;
      if (!node) {
        nodeEl.hidden = true;
        nodeEl.innerHTML = '';
        nodeEl.classList.remove('is-pending');
        if (ui) ui.classList.remove('is-node');
        return;
      }

      var isProcess = node.nodeType === 'process';
      var currentRoute = state.routeId ? D.getRoute(state.routeId) : null;
      var isEndProduct = node.nodeType === 'product' && !!(currentRoute && currentRoute.productId === node.productId);
      var pr = isProcess && node.processId ? processInfo(node.processId) : null;
      var adm = pr ? admissionOfProcess(pr) : null;
      var formal = isProcess ? !!(adm && adm.formal) : true;
      var typeLabel = NODE_TYPE_LABEL[node.nodeType] || node.nodeType || '节点';
      var ins = [];
      var outs = [];
      routeEdges.forEach(function (rec) {
        if (!rec.edge) return;
        if (rec.edge.to === state.nodeId && ins.indexOf(rec.edge.from) < 0) ins.push(rec.edge.from);
        if (rec.edge.from === state.nodeId && outs.indexOf(rec.edge.to) < 0) outs.push(rec.edge.to);
      });
      var facts = [];
      if (isProcess && formal) {
        facts = D.factsFor('process', pr.processId).filter(function (f) { return f.reviewStatus === 'source_verified'; }).slice(0, 3);
      } else if (node.nodeType === 'product' && node.productId) {
        facts = D.factsFor('product', node.productId).filter(function (f) { return f.reviewStatus === 'source_verified'; }).slice(0, 3);
      }
      var srcMap = {};
      facts.forEach(function (f) { (f.sourceRefs || []).forEach(function (sid) { if (!srcMap[sid]) srcMap[sid] = D.getSource(sid); }); });
      var sources = Object.keys(srcMap).map(function (k) { return srcMap[k]; }).filter(Boolean);
      var m = (isProcess && formal) ? D.getDeviceMapping(pr.processId) : null;

      nodeEl.hidden = false;
      if (ui) ui.classList.add('is-node');
      nodeEl.classList.toggle('is-pending', isProcess && !formal);
      nodeEl.innerHTML = '<div class="pl5-node__head"><div><span class="pl5-eyebrow">' +
        esc(typeLabel) + (isProcess && !formal ? ' · 待核验' : '') +
        '</span><b>' + esc(nodeLabel(state.nodeId)) + '</b></div>' +
        '<button type="button" class="pl5-x" data-act="close-node" aria-label="关闭">×</button></div>' +
        (isProcess
          ? (formal
            ? '<p class="pl5-def">' + esc(pr.description || '') + '</p>'
            : '<p class="pl5-def pl5-muted">该工艺说明尚未完成来源核验，暂不作为正式知识展示。这里只保留它在链路中的位置。</p>')
          : '<p class="pl5-def">' + (node.nodeType === 'blend'
            ? '调合节点：多条已审核的组分物流在此汇入，经调合工序形成产品。'
            : node.nodeType === 'product'
              ? (isEndProduct
                ? '产品节点：本路线在已审核口径下的终点。点击“返回产品”可查看该产品的完整说明。'
                : '该产品在本路线中作为联产/副产节点出现，不是本路线的终点；它另有自己的产品路线。')
              : '物料/馏分节点：表示本路线中该物流的位置与上下关系，不单独构成工艺说明。') + '</p>') +
        '<div class="pl5-io"><div><span>输入</span><b>' + (ins.length ? ins.map(nodeLabel).join('、') : '—') + '</b></div><div><span>输出</span><b>' + (outs.length ? outs.map(nodeLabel).join('、') : '—') + '</b></div></div>' +
        '<div class="pl5-sec"><h3>当前路线中的作用</h3><p class="pl5-muted">' + esc(isProcess ? routeRoleText(pr.processId) : routeRoleForNode(node)) + '</p></div>' +
        (m && m.locatable
          ? '<div class="pl5-sec"><h3>三维定位</h3><div class="pl5-locate"><button type="button" data-act="locate" data-process="' + esc(pr.processId) + '">前往 04 炼化定位 ' + esc(m.deviceLabel || '') + '</button></div></div>'
          : (isProcess && formal ? '<p class="pl5-muted">当前工艺节点无已审核的三维设备定位。</p>' : '')) +
        (facts.length ? '<div class="pl5-sec"><h3>可核验事实</h3><ul class="pl5-facts">' + facts.map(function (f) {
          return '<li>' + esc(f.factText) + '<a href="' + esc((D.getSource(f.sourceRefs[0]) || {}).url || '#') + '" target="_blank" rel="noreferrer">来源</a></li>';
        }).join('') + '</ul><p class="pl5-muted">' + (sources.length ? '已绑定 ' + sources.length + ' 个来源' : '') + '</p></div>' : '');
    }

    function routeRoleForNode(node) {
      var r = state.routeId ? D.getRoute(state.routeId) : null;
      if (!r) return '当前没有选中路线。';
      var branchIndex = -1;
      (r.branches || []).forEach(function (b, i) {
        (b.edges || []).forEach(function (eid) {
          var e = edgeById(eid);
          if (e && (e.from === node.nodeId || e.to === node.nodeId)) branchIndex = i;
        });
      });
      var inRoute = false;
      routeEdges.forEach(function (rec) { if (rec.edge && (rec.edge.from === node.nodeId || rec.edge.to === node.nodeId)) inRoute = true; });
      if (!inRoute) return '该节点在当前筛选后的路线中不可见，请展开对应分支。';
      if (node.nodeType === 'blend') return '位于路线「' + r.name + '」的调合汇合段。';
      if (node.nodeType === 'product') {
        return r.productId === node.productId
          ? '位于路线「' + r.name + '」的终点。'
          : '在本路线中作为联产/副产物流出现，不是路线终点；该产品另有自己的产品路线。';
      }
      return '位于路线「' + r.name + '」' + (branchIndex >= 0 ? '第 ' + (branchIndex + 1) + ' 条分支' : '的共享/汇合段') + '，是已审核链路中的物流节点。';
    }


    function nodeLabel(id) {
      var n = D.getNode(id);
      if (!n) return id;
      if (n.label) return n.label;
      if (n.productId) { var p = product(n.productId); return p ? p.name : id; }
      if (n.processId) { var pr = processInfo(n.processId); return pr ? pr.name : id; }
      return id.slice(2);
    }
    function routeRoleText(pid) {
      if (!state.routeId) return '当前没有选中路线。';
      var r = D.getRoute(state.routeId);
      if (!r) return '';
      var idx = -1;
      (r.branches || []).forEach(function (b, i) { if ((b.edges || []).some(function (eid) { var e = edgeById(eid); return e && (e.to === 'n_p_' + pid || e.from === 'n_p_' + pid || (e.to.indexOf('n_p_') === 0 && e.to.slice(4) === pid)); })) idx = i; });
      return '位于路线「' + r.name + '」' + (idx >= 0 ? '第 ' + (idx + 1) + ' 条分支' : '的共享/汇合段') + '，承担该段的进料、加工或产出环节。';
    }

    /* 图边索引（只读） */
    var EDGE = {};
    if (D && D.graph) D.graph.edges.forEach(function (e) { EDGE[e.edgeId] = e; });
    function edgeById(id) { return EDGE[id] || null; }

    /* ---------- 相机 ---------- */
    function frameOverview(dur) {
      /* 全景机位：略高、略远；右侧产品索引是浮层，把 3D 主体整体左移半个索引宽度，
         这样产品节点不会被索引压住，右侧空白也不会浪费。 */
      var vw = (stage.viewport && stage.viewport.clientWidth) || 1;
      var vh = (stage.viewport && stage.viewport.clientHeight) || 1;
      var dist = 27;
      var halfVisibleW = Math.tan(THREE.MathUtils.degToRad(21)) * dist * (vw / vh);
      var idxW = (quizEl && !quizEl.hidden) ? (quizEl.offsetWidth + 12) : 0;
      var shift = (idxW / 2) / vw * (halfVisibleW * 2) * 0.9;
      var cx = anchor.x - 1.4 + shift;
      var to = new THREE.Vector3(cx, 18, anchor.z + dist);
      var toT = new THREE.Vector3(cx, 1.5, anchor.z - 0.8);
      zoomFocus.copy(toT);
      fly(to, toT, dur || 1100);
    }

    /* 路线取景的纯几何计算集中在模块外层的 computeRouteFrame()，便于直接测试边界。 */
    function frameRouteWith(fovDeg, aspectOverride, near, dur) {
      if (!routeNodes || !Object.keys(routeNodes).length) return null;
      var pts = [];
      Object.keys(routeNodes).forEach(function (id) {
        var rn = routeNodes[id];
        if (rn && rn.pos) pts.push(rn.pos.clone().add(anchor));
      });
      var aspect = aspectOverride;
      if (!(isFinite(aspect) && aspect > 0)) {
        aspect = (stage.viewport && stage.viewport.clientWidth && stage.viewport.clientHeight)
          ? stage.viewport.clientWidth / stage.viewport.clientHeight
          : 1;
      }
      var frame = computeRouteFrame(pts, fovDeg, aspect, near);
      if (!frame) return null;
      var c = new THREE.Vector3(frame.center.x, frame.center.y + 2.4, frame.center.z);
      zoomFocus.copy(c);
      /* 路线图是横向流程：稍微压低机位、拉近取景，避免 8 条以上支路缩成一条细线。
         只影响路线视图，不改变概览/挑战相机策略。 */
      var dir = new THREE.Vector3(0.08, 0.30, 1).normalize();
      var vw = (stage.viewport && stage.viewport.clientWidth) || 1366;
      var zoomFactor = vw >= 1700 ? 0.34 : 0.44;
      var to = c.clone().add(dir.multiplyScalar(frame.dist * zoomFactor));
      var from = camera.position.clone();
      fly(to, c, dur || 1000);
      /* 某些进入路径中 ctx.fly 会被场景状态取消；路线视图必须能看见节点，
         因此在短暂等待后若镜头仍停在原位，直接用同一取景结果兜底。 */
      if (state.view === 'route' && !state.nodeId && typeof setTimeout === 'function') {
        setTimeout(function () {
          if (state.view !== 'route' || state.nodeId) return;
          if (camera.position.distanceTo(from) < 0.08) {
            camera.position.copy(to);
            camera.lookAt(c);
            zoomFocus.copy(c);
            render();
          }
          updateRouteLabels();
        }, 180);
      }
      if (typeof setTimeout === 'function') {
        setTimeout(function () {
          if (state.view === 'route') updateRouteLabels();
        }, (dur || 1000) + 160);
      }
      return frame;
    }

    function frameRoute(dur) {
      /* camera 是本模块顶部由 ctx.getCamera() 取得的实际相机；fov/near 必须从它读取，
         不能引用其它函数内的局部变量（曾因此抛 ReferenceError 导致路线取景中断）。 */
      return frameRouteWith(camera ? camera.fov : null, null, camera ? camera.near : null, dur);
    }

    /* ---------- 概览构建 ---------- */
    function ensureBuilt() {
      if (built) return;
      built = true;
      buildOverview();
      buildEquip();
      startLod();
    }

    /* 产品展品视觉库：只创建一次共享材质/几何，跟随本模块生命周期释放。
      视觉缺失时退回原有球体，不影响全景、拾取与详情。 */
    function ensureProductVisuals() {
      if (visualsLib) return visualsLib;
      if (!global.ProductVisuals) return null;
      try {
        visualsLib = global.ProductVisuals.createLibrary(stage.renderer || null);
      } catch (err) {
        console.warn('[product-lineage] 产品视觉库初始化失败，退回球体：', err);
        visualsLib = null;
      }
      return visualsLib;
    }

    function buildOverview() {
      /* 展品区补一盏中性环境光：L5 原场景偏暗，14 件产品需要能看清轮廓；
         只作用于 OV，不改变 L4/路线视图的既有灯光。 */
      var productFill = new THREE.HemisphereLight(0xeaf3f4, 0x141b1e, 0.72);
      productFill.position.set(0, 9, 0);
      OV.add(productFill);

      CATS.forEach(function (cat, i) {
        var z = i * 3.4 - 6.8;
        var slabMat = new THREE.MeshStandardMaterial({ color: 0x141b1f, roughness: 0.95, metalness: 0.05 });
        var slab = new THREE.Mesh(GEO.slab, slabMat);
        slab.scale.set(21, 1, 2.35);
        slab.position.set(1.2, 0.04, z);
        OV.add(slab);
        var lb = label(cat.label, cat.hex, [2.7, 0.62, 1]);
        lb.position.set(-9.55, 1.6, z);
        OV.add(lb);
        laneInfo.push({ cat: cat, z: z, slab: slab });

        /* 教学虚线：枢纽 → 分类 lane 左端 */
        if (i > 0) {
          var line = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(-11.9, 0.18, 0),
              new THREE.Vector3(-11.9, 0.18, z)
            ]),
            new THREE.LineDashedMaterial({ color: 0x3f555f, dashSize: 0.42, gapSize: 0.3 })
          );
          line.computeLineDistances();
          OV.add(line);
        }
      });

      /* 教学枢纽 */
      var hub = new THREE.Mesh(GEO.hub, new THREE.MeshStandardMaterial({ color: 0x2a2f2c, roughness: 0.7, metalness: 0.2 }));
      hub.position.set(-15.0, 0.2, 0);
      OV.add(hub);
      var ring = new THREE.Mesh(GEO.hubRing, new THREE.MeshStandardMaterial({ color: 0x40382a, emissive: 0xd8a24a, emissiveIntensity: 0.55, roughness: 0.5 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(-15.0, 0.42, 0);
      OV.add(ring);
      var hubLb = label('产品谱系 · 教学枢纽', '#efc684', [2.8, 0.56, 1]);
      hubLb.position.set(-15.0, 2.7, 0);
      hubLb.visible = false;
      hubLabel = hubLb;
      OV.add(hubLb);
      /* 枢纽只做“回到谱系全景”的点击区，不承载产品/工艺业务。 */
      var hubProxy = new THREE.Mesh(GEO.proxy, new THREE.MeshBasicMaterial({ visible: false }));
      hubProxy.scale.set(2.4, 1.5, 2.4);
      hubProxy.position.set(-15.0, 1.2, 0);
      hubProxy.userData.decor = 'hub';
      OV.add(hubProxy);
      decorPickables.push(hubProxy);

      /* 产品节点：优先使用 14 种产品视觉；缺失时退回原球体，身份与拾取代理不变。 */
      var pvLib = ensureProductVisuals();
      CATS.forEach(function (cat) {
        var items = D.products.filter(function (p) { return p.category === cat.id; });
        items.forEach(function (p, idx) {
          var z = laneInfo.filter(function (l) { return l.cat.id === cat.id; })[0].z;
          var x = -7.4 + idx * 3.35;
          var built = pvLib ? global.ProductVisuals.build(p.productId, pvLib) : null;
          var group = new THREE.Group();
          group.position.set(x, 0, z);
          group.scale.setScalar(2.2);
          group.userData.productId = p.productId;
          OV.add(group);

          var content = null;
          var fallback = !built || !built.group;
          if (!fallback) {
            content = built.group;
            content.position.y = 0.13;
            content.userData.productId = p.productId;
            group.add(content);
          } else {
            var mat = new THREE.MeshStandardMaterial({ color: cat.color, emissive: cat.color, emissiveIntensity: 0.22, roughness: 0.45, metalness: 0.25 });
            content = new THREE.Mesh(GEO.node, mat);
            content.position.set(0, 1.05, 0);
            content.userData.productId = p.productId;
            group.add(content);
          }

          var base = null;
          if (pvLib && pvLib.geometries && pvLib.geometries.productBase && pvLib.materials && pvLib.materials.productBase) {
            base = new THREE.Mesh(pvLib.geometries.productBase, pvLib.materials.productBase);
            base.position.y = 0.05;
            base.userData.productId = p.productId;
            group.add(base);
          }

          var pRing = new THREE.Mesh(GEO.ring, new THREE.MeshStandardMaterial({ color: 0x2a2f2c, emissive: catsById(cat.id).color, emissiveIntensity: 0, roughness: 0.5 }));
          pRing.rotation.x = Math.PI / 2;
          pRing.position.set(x, 0.14, z);
          pRing.scale.set(1.75, 1, 1.75);
          OV.add(pRing);

          var shortName = global.ProductVisuals && global.ProductVisuals.shortFor ? global.ProductVisuals.shortFor(p.productId) : '';
          var tagText = global.ProductVisuals && global.ProductVisuals.tagFor ? global.ProductVisuals.tagFor(p.productId) : '';
          /* 标签不进入 3D 精灵层：14 件产品在概览视角下间距有限，精灵会互相压字。
             改用 DOM 标签层 + 投影定位，字体稳定在 9–10px，且点击标签等同点击展品。 */
          var labelEl = document.createElement('button');
          labelEl.type = 'button';
          labelEl.className = 'pl5-plabel';
          labelEl.setAttribute('data-act', 'product');
          labelEl.setAttribute('data-product', p.productId);
          labelEl.innerHTML = '<b>' + esc(shortName || p.name) + '</b>' +
            (tagText ? '<span>' + esc(tagText) + '</span>' : '');
          labelEl.title = p.name + (tagText ? ' · ' + tagText : '');
          if (labelLayer) labelLayer.appendChild(labelEl);
          var labelItem = { el: labelEl, id: p.productId, anchorY: 1.9 };
          labelItems.push(labelItem);

          var proxy = new THREE.Mesh(GEO.proxy, new THREE.MeshBasicMaterial({ visible: false }));
          proxy.position.set(x, 1.05, z);
          proxy.scale.set(1.15, 1.3, 1.15);
          proxy.userData.productId = p.productId;
          OV.add(proxy);
          productPickables.push(proxy);
          productNodes[p.productId] = {
            root: group, mesh: content, baseMesh: base, ring: pRing,
            label: labelEl, tag: null, labelItem: labelItem, base: cat.color, proxy: proxy, cat: cat.id,
            visual: !fallback, fallback: fallback, baseScale: built && built.scale ? built.scale : 1
          };
        });
      });

      /* 标题交给 DOM bar，3D 内不再重复叠一层大标题。 */
    }

    function catsById(id) {
      for (var i = 0; i < CATS.length; i += 1) if (CATS[i].id === id) return CATS[i];
      return CATS[0];
    }

    function buildEquip() {
      var group = new THREE.Group();
      /* 装置区放在谱系左前方、单独底板上：与类别 lane 分出边界，也不会被产品标签压住。 */
      group.position.set(-12.8, 0, -13.6);
      group.rotation.y = 0.12;

      var slab = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.22, 4.4),
        new THREE.MeshStandardMaterial({ color: 0x162224, roughness: 0.92, metalness: 0.1 }));
      slab.position.set(0.2, 0.11, 0);
      group.add(slab);
      var edge = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.03, 4.5),
        new THREE.MeshBasicMaterial({ color: 0x2f4448, transparent: true, opacity: 0.55 }));
      edge.position.set(0.2, 0.24, 0);
      group.add(edge);

      var mat = new THREE.MeshStandardMaterial({ color: 0x4b5a60, roughness: 0.7, metalness: 0.35 });
      var heights = [3.6, 2.7, 1.2];
      heights.forEach(function (h, i) {
        var m = new THREE.Mesh(GEO.equip, mat);
        m.scale.set(0.85, h, 0.85);
        m.position.set(i * 2.1 - 2.1, h / 2 + 0.22, 0);
        group.add(m);
      });
      /* 两段连接管只表达“同一装置区”，不是工艺物流管线。 */
      [1.05, 2.1].forEach(function (y) {
        var pipe = new THREE.Mesh(GEO.equip, mat);
        pipe.rotation.z = Math.PI / 2;
        pipe.scale.set(0.16, 4.2, 0.16);
        pipe.position.set(0, y, 0.55);
        group.add(pipe);
      });

      var lb = label('炼化装置 · 教学示意', '#a9c4bf', [4.2, 0.5, 1]);
      lb.position.set(0.2, 4.9, 0);
      group.add(lb);
      var sub = label('教学示意 · 点击查看说明（真实设备在 04 炼化）', '#8fa4aa', [4.6, 0.38, 1]);
      sub.position.set(0.2, 4.05, 0);
      group.add(sub);
      equipLabels = [lb, sub];
      /* 装置区点击只给说明，不冒充设备；proxy 覆盖底板范围。 */
      var eqProxy = new THREE.Mesh(GEO.proxy, new THREE.MeshBasicMaterial({ visible: false }));
      eqProxy.scale.set(3.9, 2.2, 2.2);
      eqProxy.position.set(0.2, 2.0, 0);
      eqProxy.userData.decor = 'equip';
      group.add(eqProxy);
      decorPickables.push(eqProxy);
      OV.add(group);
    }

    /* ---------- 路线构建 ---------- */
    function ensureRouteGeo() {
      if (routeGeo) return routeGeo;
      routeGeo = {
        box: new THREE.BoxGeometry(1, 1, 1),
        cyl: new THREE.CylinderGeometry(1, 1, 1, 18),
        cyl2: new THREE.CylinderGeometry(0.78, 1, 1, 18),
        sphere: new THREE.SphereGeometry(1, 16, 10),
        cone: new THREE.ConeGeometry(1, 1, 14),
        octa: new THREE.OctahedronGeometry(1, 0),
        disc: new THREE.CylinderGeometry(1, 1, 0.06, 20),
        torus: new THREE.TorusGeometry(1, 0.055, 6, 22),
        ring: new THREE.TorusGeometry(0.72, 0.035, 6, 24)
      };
      Object.keys(routeGeo).forEach(function (k) { hostSharedGeometry(routeGeo[k]); });
      return routeGeo;
    }

    function routeMat(color, opts) {
      opts = opts || {};
      return new THREE.MeshStandardMaterial({
        color: color,
        emissive: opts.emissive != null ? opts.emissive : color,
        emissiveIntensity: opts.emissiveIntensity != null ? opts.emissiveIntensity : 0.14,
        roughness: opts.roughness != null ? opts.roughness : 0.52,
        metalness: opts.metalness != null ? opts.metalness : 0.22,
        transparent: !!opts.transparent,
        opacity: opts.opacity != null ? opts.opacity : 1,
        depthWrite: opts.depthWrite !== false
      });
    }

    function routeMesh(parent, geo, mat, x, y, z, sx, sy, sz, rx, ry, rz) {
      var m = new THREE.Mesh(geo, mat);
      m.position.set(x || 0, y || 0, z || 0);
      m.scale.set(sx != null ? sx : 1, sy != null ? sy : 1, sz != null ? sz : 1);
      if (rx) m.rotation.x = rx;
      if (ry) m.rotation.y = ry;
      if (rz) m.rotation.z = rz;
      parent.add(m);
      return m;
    }

    /* 每种节点用可辨识的轮廓；颜色只做类型辅助，工艺装置保留金属色。 */
    function buildRouteNodeVisual(node, pos, pending) {
      var geo = ensureRouteGeo();
      var root = new THREE.Group();
      root.position.copy(pos);
      root.userData.nodeId = node.nodeId;
      var type = node.nodeType;
      var typeColor = NODE_COLOR[type] || 0x9aa7ad;
      var mainColor = pending ? 0x687176 : typeColor;
      var metal = routeMat(mainColor, { emissiveIntensity: pending ? 0.05 : 0.14, roughness: 0.5 });
      var metalDark = routeMat(0x303a3e, { emissive: 0x11191c, emissiveIntensity: 0.05, roughness: 0.68 });
      var accent = routeMat(typeColor, { emissiveIntensity: pending ? 0.04 : 0.3, roughness: 0.4, metalness: 0.32 });
      var glass = routeMat(typeColor, { emissiveIntensity: 0.08, transparent: true, opacity: 0.58, roughness: 0.28, metalness: 0.1 });
      var dark = routeMat(0x1a2427, { emissive: 0x0a1012, emissiveIntensity: 0.03, roughness: 0.8, metalness: 0.1 });
      var body = new THREE.Group();
      root.add(body);

      /* 统一低矮底座 + 类型细圈，不能把产品本体染成分类色。 */
      routeMesh(root, geo.disc, dark, 0, -0.62, 0, 0.62, 0.06, 0.62);
      routeMesh(root, geo.torus, accent, 0, -0.55, 0, 0.58, 0.58, 0.58, Math.PI / 2, 0, 0);

      if (type === 'feedstock') {
        routeMesh(body, geo.cyl2, metal, 0, -0.28, 0, 0.32, 0.56, 0.32);
        routeMesh(body, geo.sphere, metalDark, 0, 0.02, 0, 0.31, 0.15, 0.31);
        routeMesh(body, geo.cyl, dark, 0.34, -0.18, 0, 0.06, 0.28, 0.06, 0, 0, Math.PI / 2);
        routeMesh(body, geo.disc, accent, 0.41, -0.18, 0, 0.1, 0.06, 0.1, 0, 0, Math.PI / 2);
      } else if (type === 'fraction') {
        routeMesh(body, geo.cyl2, glass, 0, -0.26, 0, 0.3, 0.2, 0.3);
        routeMesh(body, geo.cyl2, glass, 0, -0.02, 0, 0.27, 0.2, 0.27);
        routeMesh(body, geo.cyl2, glass, 0, 0.22, 0, 0.24, 0.2, 0.24);
        routeMesh(body, geo.torus, accent, 0, -0.36, 0, 0.31, 0.31, 0.31, Math.PI / 2, 0, 0);
        routeMesh(body, geo.disc, metalDark, 0, 0.34, 0, 0.23, 0.04, 0.23);
      } else if (type === 'process') {
        var cat = node.process ? node.process.category : '';
        if (cat === 'blending') {
          routeMesh(body, geo.cyl, metal, 0, -0.08, 0, 0.3, 0.82, 0.3, 0, 0, Math.PI / 2);
          routeMesh(body, geo.cyl, dark, -0.25, 0.28, 0, 0.05, 0.32, 0.05);
          routeMesh(body, geo.cyl, dark, 0, 0.3, 0, 0.05, 0.34, 0.05);
          routeMesh(body, geo.cyl, dark, 0.25, 0.28, 0, 0.05, 0.32, 0.05);
        } else if (cat === 'conversion') {
          routeMesh(body, geo.cyl, metal, -0.08, -0.02, 0, 0.24, 0.9, 0.24);
          routeMesh(body, geo.cyl, metalDark, 0.28, -0.24, 0, 0.2, 0.34, 0.2);
          routeMesh(body, geo.sphere, metalDark, 0.28, 0.02, 0, 0.2, 0.14, 0.2);
          routeMesh(body, geo.cone, routeMat(0xd87945, { emissive: 0xd87945, emissiveIntensity: 0.55 }), 0.28, 0.3, 0, 0.12, 0.28, 0.12);
          routeMesh(body, geo.cyl, accent, -0.08, 0.5, 0, 0.18, 0.1, 0.18);
        } else if (cat === 'treatment') {
          routeMesh(body, geo.cyl, metal, 0, -0.16, 0, 0.28, 0.52, 0.28);
          routeMesh(body, geo.sphere, metalDark, 0, 0.16, 0, 0.28, 0.16, 0.28);
          routeMesh(body, geo.cyl, accent, -0.24, -0.02, 0, 0.06, 0.4, 0.06);
          routeMesh(body, geo.cyl, accent, 0.24, -0.02, 0, 0.06, 0.4, 0.06);
        } else if (cat === 'polymerization' || cat === 'petrochemical' || cat === 'fiber') {
          routeMesh(body, geo.sphere, metal, 0, -0.02, 0, 0.3, 0.32, 0.3);
          routeMesh(body, geo.cyl, metalDark, 0.28, 0.2, 0, 0.08, 0.46, 0.08);
          routeMesh(body, geo.cyl, accent, -0.28, 0.08, 0, 0.07, 0.36, 0.07);
        } else {
          routeMesh(body, geo.cyl, metal, 0, -0.06, 0, 0.23, 0.9, 0.23);
          routeMesh(body, geo.cyl, metal, 0.26, -0.2, 0, 0.14, 0.56, 0.14);
          routeMesh(body, geo.cyl, metalDark, 0.26, 0.13, 0, 0.13, 0.12, 0.13);
          routeMesh(body, geo.cyl, accent, 0.26, 0.3, 0, 0.12, 0.1, 0.12);
        }
      } else if (type === 'intermediate') {
        routeMesh(body, geo.cyl2, metalDark, 0, -0.2, 0, 0.26, 0.5, 0.26);
        routeMesh(body, geo.torus, accent, 0, -0.02, 0, 0.25, 0.25, 0.25, Math.PI / 2, 0, 0);
        routeMesh(body, geo.disc, metal, 0, 0.12, 0, 0.23, 0.06, 0.23);
        routeMesh(body, geo.torus, metalDark, 0.24, 0.02, 0, 0.12, 0.12, 0.12, 0, Math.PI / 2, 0);
      } else if (type === 'blend') {
        routeMesh(body, geo.cyl, metal, 0, -0.04, 0, 0.32, 0.92, 0.32, 0, 0, Math.PI / 2);
        routeMesh(body, geo.cyl, dark, -0.28, 0.28, 0, 0.06, 0.36, 0.06);
        routeMesh(body, geo.cyl, dark, 0, 0.3, 0, 0.06, 0.36, 0.06);
        routeMesh(body, geo.cyl, dark, 0.28, 0.28, 0, 0.06, 0.36, 0.06);
        routeMesh(body, geo.torus, accent, 0, 0.34, 0, 0.34, 0.34, 0.34, Math.PI / 2, 0, 0);
      } else if (type === 'product') {
        routeMesh(body, geo.disc, metalDark, 0, -0.34, 0, 0.36, 0.06, 0.36);
        routeMesh(body, geo.octa, accent, 0, 0.02, 0, 0.29, 0.34, 0.29);
        routeMesh(body, geo.torus, metal, 0, 0.34, 0, 0.2, 0.2, 0.2, Math.PI / 2, 0, 0);
      } else {
        routeMesh(body, geo.sphere, metal, 0, 0, 0, 0.3, 0.3, 0.3);
      }

      /* 待核验环节在模型上也保留一个琥珀色小标，不能只靠卡片文字。 */
      if (pending) {
        routeMesh(root, geo.box, routeMat(0xc7904d, { emissive: 0xc7904d, emissiveIntensity: 0.28 }), 0, 0.78, 0, 0.1, 0.1, 0.1, 0, Math.PI / 4, 0);
      }
      var ringMat = new THREE.MeshStandardMaterial({ color: 0x2a2f2c, emissive: 0xd8a24a, emissiveIntensity: 0, roughness: 0.5 });
      var ring = routeMesh(root, geo.ring, ringMat, 0, -0.49, 0, 1, 1, 1, Math.PI / 2, 0, 0);
      var proxy = new THREE.Mesh(GEO.proxy, new THREE.MeshBasicMaterial({ visible: false }));
      proxy.scale.set(0.78, 1.25, 0.78);
      proxy.userData.nodeId = node.nodeId;
      proxy.userData.pending = pending;
      root.add(proxy);
      RT.add(root);
      return { root: root, mesh: body, ring: ring, proxy: proxy, pos: pos, type: type, pending: pending, node: node };
    }

    function routeEdgeMaterial(relation, color, dashed) {
      if (dashed) {
        return new THREE.LineDashedMaterial({ color: color, dashSize: relation === 'alternative' ? 0.22 : 0.16, gapSize: 0.16, transparent: true, opacity: 0.92 });
      }
      return new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: 0.92 });
    }

    function buildRouteEdge(rec, edge, points) {
      var color = edge.relation === 'alternative' ? 0xd8a24a : edge.relation === 'blend_component' ? 0xc2a6cf : edge.relation === 'treatment' ? 0x8fb6ad : 0x4f7f92;
      var dashed = edge.relation === 'alternative' || edge.relation === 'treatment' || edge.relation === 'blend_component';
      var geom = new THREE.BufferGeometry().setFromPoints(points);
      var mat = routeEdgeMaterial(edge.relation, color, dashed);
      var line = new THREE.Line(geom, mat);
      if (dashed) line.computeLineDistances();
      line.userData.edgeId = edge.edgeId;
      RT.add(line);
      var last = points[points.length - 1];
      var prev = points[points.length - 2];
      var dir = last.clone().sub(prev).normalize();
      var arrowMat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.96 });
      var arrow = new THREE.Mesh(ensureRouteGeo().cone, arrowMat);
      arrow.scale.set(0.075, 0.18, 0.075);
      arrow.position.copy(last.clone().addScaledVector(dir, -0.16));
      arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      arrow.userData.edgeId = edge.edgeId;
      RT.add(arrow);
      rec.push({ edge: edge, line: line, mat: mat, arrow: arrow, arrowMat: arrowMat, points: points });
    }

    function routeShort(id) {
      var node = D.getNode(id) || {};
      var alias = {
        n_vgo: '减压瓦斯油', n_treated_fcc_naphtha: '精制 FCC 汽油', n_fcc_naphtha: 'FCC 汽油',
        n_gasoline_blend: '汽油调合池', n_pet: 'PET', n_synthetic_fiber: '聚酯纤维',
        n_p_ethylene_oxide: '环氧乙烷', n_p_meg_synthesis: '乙二醇（MEG）'
      };
      return alias[id] || node.label || nodeLabel(id);
    }

    function buildRouteLabels(r, activeBranches) {
      if (!routeLabelLayer) return;
      routeLabelLayer.innerHTML = '';
      routeLabelItems = [];
      Object.keys(routeNodes).forEach(function (id) {
        var rn = routeNodes[id];
        var el = document.createElement('button');
        el.type = 'button';
        el.className = 'pl5-rlabel' + (rn.pending ? ' is-pending' : '') + (rn.type === 'product' ? ' is-product' : '');
        el.setAttribute('data-act', 'node');
        el.setAttribute('data-node', id);
        el.setAttribute('title', (D.getNode(id) || {}).label || routeShort(id));
        el.innerHTML = '<b>' + esc(routeShort(id)) + '</b><em>' + esc(NODE_TYPE_LABEL[rn.type] || rn.type) + '</em>';
        routeLabelLayer.appendChild(el);
        rn.labelEl = el;
        var priority = state.nodeId === id ? 0 : rn.type === 'product' ? 1 : rn.type === 'blend' ? 2 : rn.type === 'process' ? 3 : 4;
        routeLabelItems.push({ el: el, id: id, type: rn.type, anchorY: rn.pos.y + 1.02, priority: priority });
      });
      /* 泳道名是 DOM，不贴到 3D 平面上，避免透视后读不清。 */
      activeBranches.forEach(function (b, i) {
        var lane = routeLaneItems[i];
        if (!lane) return;
        var el = document.createElement('button');
        el.type = 'button';
        el.className = 'pl5-rlane' + (hiddenBranches[r.routeId] && hiddenBranches[r.routeId][b.branchId] ? ' is-off' : '');
        el.setAttribute('data-act', 'branch');
        el.setAttribute('data-branch', b.branchId);
        el.setAttribute('title', '折叠/展开此支路');
        el.innerHTML = '<i>' + String.fromCharCode(65 + i) + '</i><b>' + esc(b.label || b.branchId) + '</b><span>' + esc((b.edges || []).length + ' 段关系') + '</span>';
        routeLabelLayer.appendChild(el);
        lane.el = el;
        lane.branch = b;
      });
      updateRouteLabels();
    }

    function clearRouteLabels() {
      if (routeLabelLayer) routeLabelLayer.innerHTML = '';
      routeLabelItems = [];
      routeLaneItems = [];
    }

    function updateRouteLabels() {
      if (!routeLabelLayer) return;
      var show = state.view === 'route' && !!state.routeId && !!(ui && ui.classList.contains('is-route'));
      routeLabelLayer.hidden = !show;
      if (!show) return;
      var rect = stage.viewport.getBoundingClientRect();
      var placed = [];
      routeLabelItems.sort(function (a, b) { return a.priority - b.priority; });
      routeLabelItems.forEach(function (item) {
        var rn = routeNodes[item.id];
        if (!rn || !rn.root.visible) { item.el.hidden = true; return; }
        /* 默认只保留工艺/调合/产品等“阅读锚点”标签；原料、馏分、中间体在点选后显示，
           支路本身已由左侧 A/B/C 泳道签标识。这样 23 个节点不会压成一堵标签墙。 */
        var keyNode = item.type === 'process' || item.type === 'blend' || item.type === 'product';
        if (!keyNode && state.nodeId !== item.id) { item.el.hidden = true; return; }
        routeLabelVec.set(rn.pos.x + anchor.x, item.anchorY + anchor.y, rn.pos.z + anchor.z);
        routeLabelProjected.copy(routeLabelVec).project(camera);
        if (routeLabelProjected.z > 1 || routeLabelProjected.z < -1) { item.el.hidden = true; return; }
        var sx = (routeLabelProjected.x * 0.5 + 0.5) * rect.width;
        var sy = (-routeLabelProjected.y * 0.5 + 0.5) * rect.height;
        if (sx < -40 || sx > rect.width + 40 || sy < 42 || sy > rect.height - 20) { item.el.hidden = true; return; }
        /* 顶部支路栏与路线签不叠压：把落在支路栏内的标签下移到图面，而不是隐藏。 */
        if (sy < 350) sy = 350;
        item.el.hidden = false;
        var w = item.el.offsetWidth || 72;
        var h = item.el.offsetHeight || 26;
        var nodeX = sx;
        var nodeY = (-((routeLabelProjected.y) * 0.5 + 0.5) * rect.height);
        var candidates = [
          [sx - w / 2, sy - h - 10],
          [sx - w / 2, sy + 22],
          [sx + 16, sy - h / 2],
          [sx - w - 16, sy - h / 2]
        ];
        var best = null;
        for (var ci = 0; ci < candidates.length; ci += 1) {
          var x = Math.max(8, Math.min(rect.width - w - 8, candidates[ci][0]));
          var y = Math.max(42, Math.min(rect.height - h - 12, candidates[ci][1]));
          var box = { x: x, y: y, w: w, h: h };
          var hit = placed.some(function (p) { return x < p.x + p.w + 4 && x + w + 4 > p.x && y < p.y + p.h + 4 && y + h + 4 > p.y; });
          if (!hit) { best = box; break; }
        }
        if (!best && state.nodeId === item.id) best = { x: Math.max(8, sx - w / 2), y: Math.max(42, sy - h - 10), w: w, h: h };
        if (!best) { item.el.hidden = true; return; }
        item.el.style.left = Math.round(best.x) + 'px';
        item.el.style.top = Math.round(best.y) + 'px';
        item.el.classList.toggle('is-on', state.nodeId === item.id);
        placed.push(best);
      });
      routeLaneItems.forEach(function (lane) {
        if (!lane.el || !lane.el.isConnected) return;
        var y = (lane.laneY - 0.9);
        routeLabelVec.set(lane.minX - 1.3 + anchor.x, y + anchor.y, lane.laneZ + 0.1 + anchor.z);
        routeLabelProjected.copy(routeLabelVec).project(camera);
        if (routeLabelProjected.z > 1) { lane.el.hidden = true; return; }
        var sx = (routeLabelProjected.x * 0.5 + 0.5) * rect.width;
        var sy = (-routeLabelProjected.y * 0.5 + 0.5) * rect.height;
        if (sy < 48 || sy > rect.height - 24) { lane.el.hidden = true; return; }
        lane.el.hidden = false;
        lane.el.style.left = Math.max(6, Math.round(sx - 96)) + 'px';
        lane.el.style.top = Math.round(sy) + 'px';
      });
    }

    function buildRoute() {
      clearGroup(RT);
      clearRouteLabels();
      nodePickables.length = 0;
      routeNodes = {};
      routeEdges = [];
      routeLabels = [];
      var r = state.routeId ? D.getRoute(state.routeId) : null;
      if (!r) return;
      if (!hiddenBranches[r.routeId]) hiddenBranches[r.routeId] = {};
      var branches = r.branches || [];
      var activeBranches = branches.filter(function (b) { return !hiddenBranches[r.routeId][b.branchId]; });
      if (!activeBranches.length) { hiddenBranches[r.routeId] = {}; activeBranches = branches.slice(); }
      var activeEdges = [];
      activeBranches.forEach(function (b) {
        (b.edges || []).forEach(function (eid) {
          if (activeEdges.indexOf(eid) < 0) activeEdges.push(eid);
        });
      });
      (r.tailEdges || []).forEach(function (eid) { if (activeEdges.indexOf(eid) < 0) activeEdges.push(eid); });
      if (!activeEdges.length) return;

      var nodeIds = {};
      activeEdges.forEach(function (eid) {
        var e = EDGE[eid];
        if (!e) return;
        nodeIds[e.from] = true;
        nodeIds[e.to] = true;
      });
      if (r.mergeNode) nodeIds[r.mergeNode] = true;
      var ids = Object.keys(nodeIds);
      var depth = {};
      ids.forEach(function (id) { depth[id] = 0; });
      for (var pass = 0; pass < ids.length; pass += 1) {
        activeEdges.forEach(function (eid) {
          var e = EDGE[eid];
          if (!e) return;
          if (depth[e.to] < depth[e.from] + 1) depth[e.to] = depth[e.from] + 1;
        });
      }
      var maxDepth = 0;
      ids.forEach(function (id) { maxDepth = Math.max(maxDepth, depth[id]); });

      var laneOf = {};
      var branchLaneMap = {};
      activeBranches.forEach(function (b, i) { branchLaneMap[b.branchId] = i; });
      activeBranches.forEach(function (b, i) {
        (b.edges || []).forEach(function (eid) {
          var e = EDGE[eid];
          if (!e) return;
          if (!(e.from in laneOf)) laneOf[e.from] = i;
          if (!(e.to in laneOf)) laneOf[e.to] = i;
        });
      });
      var productLane = activeBranches.length;
      if (r.mergeNode) laneOf[r.mergeNode] = productLane;
      (r.tailEdges || []).forEach(function (eid) {
        var e = EDGE[eid];
        if (!e) return;
        laneOf[e.from] = productLane;
        laneOf[e.to] = productLane;
      });
      ids.forEach(function (id) {
        var n = D.getNode(id);
        if (n && n.nodeType === 'product') laneOf[id] = productLane;
      });

      var laneGap = 2.35;
      var laneCenter = (productLane) / 2;
      var xGap = 2.7;
      var laneStrips = {};
      var minX = 0;
      activeBranches.forEach(function (b, i) {
        laneStrips[i] = { lane: i, laneY: (i - laneCenter) * laneGap, laneZ: i * 0.24, minX: 0 };
      });
      Object.keys(laneOf).forEach(function (id) {
        var lane = laneOf[id];
        var node = D.getNode(id);
        if (!node) return;
        var x = (depth[id] - maxDepth / 2) * xGap;
        var y = 0.45 + (lane - laneCenter) * laneGap;
        var z = lane * 0.24;
        var pr = node.processId ? processInfo(node.processId) : null;
        var pending = node.nodeType === 'process' && pr ? !isProcessFormal(pr) : false;
        var pos = new THREE.Vector3(x, y, z);
        var rn = buildRouteNodeVisual(node, pos, pending);
        rn.lane = lane;
        rn.depth = depth[id];
        routeNodes[id] = rn;
        nodePickables.push(rn.proxy);
        if (laneStrips[lane]) laneStrips[lane].minX = Math.min(laneStrips[lane].minX, x);
        minX = Math.min(minX, x);
      });

      /* 泳道底板：只表达分支/教学分层，不是管道。 */
      activeBranches.forEach(function (b, i) {
        var strip = laneStrips[i];
        if (!strip) return;
        var width = (maxDepth + 1) * xGap + 1.8;
        var plane = new THREE.Mesh(ensureRouteGeo().box, new THREE.MeshBasicMaterial({ color: 0x121c20, transparent: true, opacity: 0.42, depthWrite: false }));
        plane.scale.set(width, 0.035, 1.25);
        plane.position.set((minX + maxDepth * xGap / 2), strip.laneY - 0.78, strip.laneZ);
        RT.add(plane);
        routeLaneItems.push({ branch: b, laneY: strip.laneY, laneZ: strip.laneZ, minX: strip.minX, el: null });
      });

      var incomingCount = {};
      activeEdges.forEach(function (eid) { var e = EDGE[eid]; if (e) incomingCount[e.to] = (incomingCount[e.to] || 0) + 1; });
      var incomingSeen = {};
      activeEdges.forEach(function (eid) {
        var e = EDGE[eid];
        if (!e) return;
        var a = routeNodes[e.from];
        var b = routeNodes[e.to];
        if (!a || !b) return;
        var n = incomingCount[e.to] || 1;
        var k = incomingSeen[e.to] || 0;
        incomingSeen[e.to] = k + 1;
        var ay = a.pos.y;
        var by = b.pos.y + (k - (n - 1) / 2) * 0.12;
        var start = new THREE.Vector3(a.pos.x + 0.62, ay, a.pos.z + 0.04);
        var end = new THREE.Vector3(b.pos.x - 0.62, by, b.pos.z + 0.04);
        var points = [start];
        if (Math.abs(start.y - end.y) > 0.02) {
          var midX = (start.x + end.x) / 2;
          points.push(new THREE.Vector3(midX, start.y, start.z));
          points.push(new THREE.Vector3(midX, end.y, end.z));
        }
        points.push(end);
        buildRouteEdge(routeEdges, e, points);
      });
      buildRouteLabels(r, activeBranches);
      if (global.__PL5_DEBUG__) {
        global.__routeDebug = { routeNodes: routeNodes, routeLabelItems: routeLabelItems, routeLaneItems: routeLaneItems, anchor: anchor, camera: camera, updateRouteLabels: updateRouteLabels };
      }
      paintRouteEdges();
      updateRouteLabels();
    }

    function paintRouteEdges() {
      var selected = state.nodeId;
      routeEdges.forEach(function (rec) {
        var lit = !selected || rec.edge.from === selected || rec.edge.to === selected;
        rec.mat.opacity = lit ? 0.94 : 0.13;
        rec.mat.transparent = true;
        rec.arrowMat.opacity = lit ? 0.96 : 0.12;
      });
    }

    /* ---------- 交互 ---------- */
    function setCategory(cat) {
      var valid = ['all'].concat(CATS.map(function (c) { return c.id; }));
      state.category = valid.indexOf(cat) >= 0 ? cat : 'all';
      persist();
      applyCategory();
      applyLabels();
      render();
    }
    function applyCategory() {
      Object.keys(productNodes).forEach(function (id) {
        var pn = productNodes[id];
        var on = state.category === 'all' || pn.cat === state.category;
        if (pn.root) pn.root.visible = on;
        pn.mesh.visible = on;
        pn.ring.visible = on;
        pn.proxy.visible = on;
        if (pn.tag) pn.tag.visible = on;
      });
      laneInfo.forEach(function (l) {
        l.slab.material.opacity = state.category === 'all' || l.cat.id === state.category ? 1 : 0.35;
        l.slab.material.transparent = true;
      });
    }
    function setHover(id) {
      if (hoverProduct === id) return;
      hoverProduct = id;
      paintSelection();
      applyLabels();
    }

    function paintSelection() {
      Object.keys(productNodes).forEach(function (id) {
        var pn = productNodes[id];
        var on = state.productId === id;
        var hov = hoverProduct === id && !on;
        if (pn.visual && pn.root) {
          pn.mesh.scale.setScalar(pn.baseScale * (on ? 1.1 : hov ? 1.04 : 1));
          pn.mesh.position.y = 0.13 + (on ? 0.06 : hov ? 0.02 : 0);
        } else {
          pn.mesh.scale.setScalar(on ? 1.22 : hov ? 1.08 : 1);
          if (pn.mesh.material && 'emissiveIntensity' in pn.mesh.material) {
            pn.mesh.material.emissiveIntensity = on ? 1.1 : hov ? 0.5 : 0.22;
          }
        }
        pn.ring.material.emissiveIntensity = on ? 1.6 : hov ? 0.7 : 0;
        if (pn.label) pn.label.classList.toggle('is-on', on);
      });
      Object.keys(routeNodes).forEach(function (id) {
        var rn = routeNodes[id];
        var on = state.nodeId === id;
        rn.root.scale.setScalar(on ? 1.1 : 1);
        rn.ring.material.emissiveIntensity = on ? 1.8 : 0;
        if (rn.labelEl) rn.labelEl.classList.toggle('is-on', on);
      });
      paintRouteEdges();
    }

    function selectProduct(id) {
      var p = product(id);
      if (!p) return null;
      state.productId = id;
      state.view = 'overview';
      state.routeId = null;
      state.nodeId = null;
      state.drawerOpen = true;
      resetQuiz(id);
      persist();
      OV.visible = true; RT.visible = false;
      paintSelection(); applyCategory(); render();
      setHover(null);
      applyLabels();
      emit('inspect_product', p.name);
      return p;
    }

    function openRoute(routeId) {
      var route = routeId ? D.getRoute(routeId) : null;
      if (!route) return null;
      /* 未准入路线（draft/retired）不允许被打开，避免通过 URL/状态恢复绕过列表过滤。 */
      var adm = admissionOfRoute(route);
      if (!adm.visible) {
        toast('该路线尚未完成来源核验，暂不展示。');
        return null;
      }
      state.routeId = routeId;
      state.view = 'route';
      state.nodeId = null;
      state.drawerOpen = true;
      persist();
      OV.visible = false; RT.visible = true;
      buildRoute();
      paintSelection(); render();
      setHover(null);
      applyLabels();
      /* 取景失败不能中断打开展示：buildRoute 已完成，画面仍可交互。 */
      try { frameRoute(1000); }
      catch (err) { if (typeof console !== 'undefined' && console.error) console.error('[product-lineage] frameRoute failed', err); }
      return adm;
    }

    function backToOverview() {
      state.view = 'overview';
      state.routeId = null;
      state.nodeId = null;
      persist();
      OV.visible = true; RT.visible = false;
      paintSelection(); render();
      setHover(null);
      applyLabels();
      frameOverview(900);
    }

    function selectNode(nodeId) {
      if (!nodeId || !D.getNode(nodeId)) return;
      if (state.nodeId === nodeId) { closeNode(); return; }
      state.nodeId = nodeId;
      persist();
      paintSelection(); render();
      renderNodeCard();
      var rn = routeNodes[nodeId];
      if (rn) {
        var wp = rn.pos.clone().add(anchor);
        zoomFocus.copy(wp);
        fly(new THREE.Vector3(wp.x + 3.2, wp.y + 3.4, wp.z + 4.4), wp, 850);
      }
      if (nodeId.indexOf('n_p_') === 0) {
        var pr = processInfo(nodeId.slice(2));
        if (pr) emit('inspect_process', pr.name);
      }
    }

    function closeNode() {
      state.nodeId = null;
      persist();
      paintSelection(); render();
      setHover(null);
      applyLabels();
      frameRoute(700);
    }

    function setVisible(v) {
      visible = !!v;
      root.visible = visible;
      if (ui) ui.style.display = visible ? '' : 'none';
      if (!visible) {
        if (lodTimer) { cancelAnimationFrame(lodTimer); lodTimer = null; }
      } else if (!lodTimer) {
        startLod();
      }
    }

    function show() {
      if (!D || !D.ok) return false;
      ensureUI();
      ensureBuilt();
      setVisible(true);
      /* 关卡包装器会在下一拍重显/隐藏本关分组，探索根节点需在之后再次确认可见。 */
      setTimeout(function () { if (visible) root.visible = true; }, 0);
      setTimeout(function () { if (visible) root.visible = true; }, 160);
      restore();
      render();
      if (state.view === 'route' && state.routeId) {
        OV.visible = false; RT.visible = true;
        buildRoute();
        applyCategory();
        paintSelection();
        if (state.nodeId) renderNodeCard();
        frameRoute(900);
      } else {
        OV.visible = true; RT.visible = false;
        applyCategory();
        paintSelection();
        frameOverview(900);
      }
      /* 标签必须在分类/选中态之后同步，否则分类切换会把隐藏标签重新显示。 */
      applyLabels();
      return true;
    }

    function hide() { setVisible(false); }

    function restore() {
      if (!global.ProductLineageState) return;
      var s = global.ProductLineageState.get();
      if (s.category) state.category = s.category;
      if (typeof s.drawerOpen === 'boolean') state.drawerOpen = s.drawerOpen;
      if (s.productId && product(s.productId)) {
        state.productId = s.productId;
        /* 恢复路线时同样要过准入：旧会话里保存的 draft 路线不能借恢复重新进入正式视图。 */
        var savedRoute = s.routeId ? D.getRoute(s.routeId) : null;
        if (savedRoute && admissionOfRoute(savedRoute).visible) {
          state.routeId = s.routeId;
          state.view = 'route';
        } else {
          state.routeId = null;
          state.view = 'overview';
        }
        if (s.processId && state.view === 'route') treeNodeMaybe(s.processId);
      } else {
        state.productId = null;
        state.routeId = null;
        state.view = 'overview';
        state.nodeId = null;
      }
    }
    function treeNodeMaybe(pid) {
      var id = 'n_' + pid;
      if (D.getNode(id)) state.nodeId = id;
    }

    /* ---------- 拾取 ---------- */
    var ray = new THREE.Raycaster();
    var ndc = new THREE.Vector2();
    function onPointerUp(e) {
      if (!visible) return;
      if (ctx.isActive && !ctx.isActive()) return;
      if (performance.now() - (global.__stageDragAt || 0) < 300) return;
      if (e.target.closest && e.target.closest('.pl5')) return;
      var rect = stage.viewport.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      ray.setFromCamera(ndc, camera);
      if (state.view === 'overview') {
        var hit = ray.intersectObjects(productPickables, false)[0];
        if (hit) { selectProduct(hit.object.userData.productId); return; }
        var dh = ray.intersectObjects(decorPickables, false)[0];
        if (dh) {
          if (dh.object.userData.decor === 'equip') {
            toast('这里是炼化装置教学示意；真实设备在 04 炼化，可从工艺节点的“定位设备”进入。');
          } else if (dh.object.userData.decor === 'hub') {
            toast('已回到产品谱系全景');
            backToOverview();
          }
        }
      } else {
        var nh = ray.intersectObjects(nodePickables, false)[0];
        if (nh) selectNode(nh.object.userData.nodeId);
        else if (state.nodeId) closeNode();
      }
    }
    function onPointerMove(e) {
      if (!visible || state.view !== 'overview') { setHover(null); return; }
      if (e.buttons) { setHover(null); if (stage.viewport) stage.viewport.style.cursor = ''; return; }
      if (e.target.closest && e.target.closest('.pl5')) { setHover(null); if (stage.viewport) stage.viewport.style.cursor = ''; return; }
      var rect = stage.viewport.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      ray.setFromCamera(ndc, camera);
      var hit = ray.intersectObjects(productPickables, false)[0];
      if (!hit) {
        var dh = ray.intersectObjects(decorPickables, false)[0];
        if (dh) {
          setHover(null);
          if (stage.viewport) stage.viewport.style.cursor = 'pointer';
          return;
        }
      }
      setHover(hit ? hit.object.userData.productId : null);
      if (stage.viewport) stage.viewport.style.cursor = hoverProduct ? 'pointer' : '';
    }
    function onPointerLeave() {
      setHover(null);
      if (stage.viewport) stage.viewport.style.cursor = '';
    }
    function onUserInput() {
      if (!visible) return;
      if (ctx.interrupt) ctx.interrupt();
    }
    /* 滚轮缩放：沿当前视线推拉相机，聚焦点随概览/路线/节点切换。 */
    function onWheelZoom(e) {
      if (!visible) return;
      if (e.target.closest && e.target.closest('.pl5')) return;
      e.preventDefault();
      e.stopPropagation();
      if (ctx.interrupt) ctx.interrupt();
      var d = camera.position.clone().sub(zoomFocus);
      var len = d.length();
      if (!len) return;
      var k = Math.exp((e.deltaY > 0 ? 1 : -1) * 0.16);
      var next = Math.max(4, Math.min(220, len * k));
      camera.position.copy(zoomFocus).add(d.multiplyScalar(next / len));
    }
    stage.viewport.addEventListener('pointerup', onPointerUp);
    stage.viewport.addEventListener('pointermove', onPointerMove);
    stage.viewport.addEventListener('pointerleave', onPointerLeave);
    stage.viewport.addEventListener('pointerdown', onUserInput, true);
    stage.viewport.addEventListener('wheel', onWheelZoom, { passive: false, capture: true });

    /* ---------- 标签 LOD ---------- */
    function applyLabels() {
      var cam = camera.position;
      Object.keys(productNodes).forEach(function (id) {
        var pn = productNodes[id];
        if (pn.label) pn.label.hidden = !(state.view === 'overview' && pn.root && pn.root.visible && pn.mesh.visible);
      });
      updateProductLabels();
      if (hubLabel) hubLabel.visible = state.view === 'overview' && !state.productId;
      /* 装置区说明只在概览、且没有选中/悬停产品时出现，避免和产品标签抢位置。 */
      equipLabels.forEach(function (lb) { lb.visible = state.view === 'overview' && !state.productId && !hoverProduct; });
      if (state.view === 'route') {
        routeLabels.forEach(function (r) {
          if (!r.sprite) return;
          /* 标题/说明常显；节点标签只保留工艺与产品，且选中节点常显，避免 20+ 标签堆叠。 */
          if (!r.id) { r.sprite.visible = true; return; }
          var rn = routeNodes[r.id];
          if (!rn) return;
          r.sprite.visible = true;
        });
        updateRouteLabels();
      }
    }

    /* 产品标签用 DOM 投影，不放进 3D 精灵层：14 件产品在概览视角下横向间距只有约 90px，
       两行精灵会互相压字。这里按锚点投影 + 边界收束，标签仍是独立可点击元素。 */
    function updateProductLabels() {
      if (!labelLayer) return;
      var on = !!visible && state.view === 'overview';
      labelLayer.hidden = !on;
      if (!on) return;
      var vw = stage.viewport.clientWidth;
      var vh = stage.viewport.clientHeight;
      labelItems.forEach(function (item) {
        var pn = productNodes[item.id];
        if (!pn || !pn.root || !pn.root.visible || !pn.mesh.visible) { item.el.hidden = true; return; }
        labelVec.set(0, item.anchorY, 0);
        pn.root.localToWorld(labelVec);
        labelProjected.copy(labelVec).project(camera);
        var x = (labelProjected.x + 1) * 0.5 * vw;
        var y = (1 - labelProjected.y) * 0.5 * vh;
        if (labelProjected.z > 1 || x < 28 || x > vw - 28 || y < 92 || y > vh - 34) {
          item.el.hidden = true;
          return;
        }
        item.el.hidden = false;
        var bw = item.el.offsetWidth || 70;
        var left = Math.max(bw / 2 + 6, Math.min(vw - bw / 2 - 6, x));
        var top = Math.max(88, y - 6);
        item.el.style.left = left + 'px';
        item.el.style.top = top + 'px';
      });
    }

    function startLod() {
      if (lodTimer) return;
      /* 首帧立即同步一次，不能等到第一次 rAF 节流窗口之后，否则初始状态会全部显示标签。 */
      applyLabels();
      var last = performance.now();
      (function tick(ts) {
        lodTimer = requestAnimationFrame(tick);
        if (!visible) return;
        if (ts - last < 140) return;
        last = ts;
        applyLabels();
      })(0);
    }

    /* 定位请求：业务 ID 全部来自当前选择；routeId 缺失时在产品的已审核路线中找包含该工艺的那一条。
       节点来源必须与 buildRoute 一致（edgeIds + branches + tailEdges），
       否则会出现“路线图里看得到该工艺，定位却报没有路线”。 */
    function routeHasProcess(r, pid) {
      var want = 'n_' + pid;
      var ids = (A && A.routeNodeIds) ? A.routeNodeIds(r, D.graph) : null;
      if (ids) return ids.indexOf(want) >= 0;
      var byId = {};
      ((D.graph && D.graph.edges) || []).forEach(function (e) { byId[e.edgeId] = e; });
      var edges = [];
      (r.edgeIds || []).forEach(function (id) { edges.push(id); });
      (r.branches || []).forEach(function (b) { (b.edges || []).forEach(function (id) { edges.push(id); }); });
      (r.tailEdges || []).forEach(function (id) { edges.push(id); });
      return edges.some(function (id) { var e = byId[id]; return e && (e.from === want || e.to === want); });
    }

    function locate(pid) {
      if (!pid) return;
      var m = D.getDeviceMapping(pid);
      if (!m || !m.locatable || m.mappingStatus !== 'verified' || !m.l4Hotspot) {
        toast('该工艺没有已审核的三维设备映射，只能查看知识说明。');
        return;
      }
      if (!state.productId) { toast('请先选择一个产品。'); return; }
      var routeId = state.routeId;
      if (!routeId) {
        /* 定位候选只从已准入路线里找：draft 路线不能借“定位 L4”绕过正式视图。 */
        var candidates = visibleRoutesOf(state.productId).filter(function (r) { return routeHasProcess(r, pid); });
        routeId = candidates.length ? candidates[0].routeId : null;
      }
      if (!routeId) { toast('当前产品没有包含该工艺的已审核路线。'); return; }
      if (ctx.onLocate) {
        ctx.onLocate({
          productId: state.productId,
          routeId: routeId,
          processId: pid,
          deviceId: m.deviceId
        });
      }
    }

    function dispose() {
      setVisible(false);
      stage.viewport.removeEventListener('pointerup', onPointerUp);
      stage.viewport.removeEventListener('pointermove', onPointerMove);
      stage.viewport.removeEventListener('pointerleave', onPointerLeave);
      stage.viewport.removeEventListener('pointerdown', onUserInput, true);
      /* 注册时用的是 onWheelZoom + capture:true，卸载必须与注册一致，
         否则监听不会真正移除（closurity 会长期持有 camera/root/ui）。 */
      stage.viewport.removeEventListener('wheel', onWheelZoom, true);
      /* 产品展品私有几何/材质先按 root 释放；共享库最后统一销毁，
         不能交给 clearGroup 逐 Mesh 释放，否则会误伤共享材质。 */
      Object.keys(productNodes).forEach(function (id) {
        var pn = productNodes[id];
        if (!pn.root) return;
        if (pn.root.parent) pn.root.parent.remove(pn.root);
        if (pn.visual && visualsLib && global.ProductVisuals) {
          global.ProductVisuals.disposeModel(visualsLib, pn.root);
        }
      });
      productNodes = {};
      if (visualsLib && global.ProductVisuals) {
        global.ProductVisuals.disposeLibrary(visualsLib);
        visualsLib = null;
      }
      clearGroup(OV);
      clearGroup(RT);
      /* 实例资源已由 clearGroup 释放；共享几何统一在此销毁，之后不会再有 Mesh 引用它。 */
      disposeSharedGeometry();
      stage.baseScene.remove(root);
      if (ui && ui.parentNode) ui.parentNode.removeChild(ui);
      ui = null;
      if (hostPatched && stage.viewport) {
        stage.viewport.style.position = '';
        hostPatched = false;
      }
    }

    return {
      version: 1,
      show: show,
      hide: hide,
      setVisible: setVisible,
      selectProduct: selectProduct,
      openRoute: openRoute,
      backToOverview: backToOverview,
      selectNode: selectNode,
      closeNode: closeNode,
      setCategory: setCategory,
      restore: restore,
      refresh: render,
      dispose: dispose,
      getState: function () { return { view: state.view, category: state.category, productId: state.productId, routeId: state.routeId, nodeId: state.nodeId, drawerOpen: state.drawerOpen }; },
      get visible() { return visible; }
    };
  }

  global.ProductLineageExplore = {
    version: 1,
    create: create,
    /* 纯函数导出：供 Node 测试直接验证取景边界，不启动 THREE。 */
    computeRouteFrame: computeRouteFrame
  };
})(typeof window !== 'undefined' ? window : globalThis);

