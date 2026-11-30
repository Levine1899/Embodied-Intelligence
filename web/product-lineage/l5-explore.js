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

  function create(ctx) {
    var THREE = ctx.THREE;
    var stage = ctx.stage;
    var anchor = ctx.anchor;
    var D = global.ProductLineageData;
    var camera = ctx.getCamera();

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
    var productNodes = {};   // productId -> {mesh, ring, label, baseColor, proxy}
    var laneInfo = [];
    var routeLabels = [];
    var routeNodes = {};     // nodeId -> {mesh, label, pos}
    var zoomFocus = new THREE.Vector3(); // 滚轮缩放的中心点（概览/路线/节点）
    var routeEdges = [];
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
    function clearGroup(group) {
      while (group.children.length) {
        var child = group.children.pop();
        child.traverse(function (o) {
          if (o.geometry && o.geometry !== GEO.node && o.geometry !== GEO.ring &&
              o.geometry !== GEO.proxy && o.geometry !== GEO.slab && o.geometry !== GEO.hub &&
              o.geometry !== GEO.hubRing && o.geometry !== GEO.equip) {
            o.geometry.dispose();
          }
          if (o.material) {
            if (o.material.map && o.material.map.dispose) o.material.map.dispose();
            o.material.dispose();
          }
        });
      }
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
    var ARROW_GEO = null;
    function addArrow(group, from, to, color) {
      if (!ARROW_GEO) ARROW_GEO = new THREE.ConeGeometry(0.13, 0.4, 10);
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
        '<aside class="pl5-quiz" id="pl5-quiz" aria-label="产品问答"></aside>',
        '<div class="pl5-drawer" id="pl5-drawer"></div>',
        '<div class="pl5-node" id="pl5-node" hidden></div>',
        '<div class="pl5-toast" id="pl5-toast" hidden></div>',
        '<div class="pl5-legend" aria-label="图例说明">',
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
      quizEl = ui.querySelector('#pl5-quiz');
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
      else if (act === 'node') { selectNode(b.getAttribute('data-node')); }
      else if (act === 'close-node') { closeNode(); }
      else if (act === 'locate') { locate(b.getAttribute('data-process')); }
      else if (act === 'quiz-answer') { answerQuiz(Number(b.getAttribute('data-opt'))); }
      else if (act === 'quiz-next') { nextQuiz(); }
      else if (act === 'quiz-retry') { resetQuiz(state.productId); renderQuiz(); }
      else if (act === 'quiz-route') {
        if (!state.productId) { toast('先选择一个产品'); return; }
        var rs = D.routesForProduct(state.productId) || [];
        if (!rs.length) { toast('该产品暂无已审核路线'); return; }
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

    function renderRoutes() {
      if (!routesEl) return;
      var p = product(state.productId);
      if (!p || state.view !== 'route') { routesEl.hidden = true; routesEl.innerHTML = ''; return; }
      var list = D.routesForProduct(p.productId);
      routesEl.hidden = false;
      routesEl.innerHTML = '<span class="pl5-routes__label">典型路线</span>' +
        list.map(function (r) {
          return '<button type="button" data-act="route" data-route="' + esc(r.routeId) + '"' +
            (r.routeId === state.routeId ? ' class="is-on"' : '') + '>' +
            esc(r.name) + '<i>' + (r.kind === 'alternative' ? '替代' : r.kind === 'blend' ? '调合' : '主路线') + '</i></button>';
        }).join('') +
        '<button type="button" class="pl5-routes__back" data-act="overview">← 返回全景</button>';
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
      var routes = D.routesForProduct(p.productId);
      var allFacts = D.factsFor('product', p.productId);
      var verifiedFacts = allFacts.filter(function (f) { return f.reviewStatus === 'source_verified'; });
      var draftCount = allFacts.length - verifiedFacts.length;
      function textsOf(type) {
        return verifiedFacts.filter(function (f) { return f.factType === type; }).map(function (f) { return f.factText; });
      }
      var defLines = textsOf('definition');
      var charLines = textsOf('characteristics');
      var useLines = textsOf('use');
      var srcMap = {};
      verifiedFacts.forEach(function (f) { (f.sourceRefs || []).forEach(function (sid) { if (!srcMap[sid]) srcMap[sid] = D.getSource(sid); }); });
      var sources = Object.keys(srcMap).map(function (k) { return srcMap[k]; }).filter(Boolean);
      var locatables = [];
      routes.forEach(function (r) {
        (r.edgeIds || []).forEach(function (eid) {
          var e = edgeById(eid);
          if (!e) return;
          var pid = e.to.indexOf('n_p_') === 0 ? e.to.slice(2) : null;
          if (!pid) return;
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
        '<div class="pl5-sec"><h3>典型工艺路线</h3><div class="pl5-routelist">' + routes.map(function (r) {
          return '<button type="button" data-act="route" data-route="' + esc(r.routeId) + '"><b>' + esc(r.name) + '</b><em>' + (r.kind === 'alternative' ? '替代' : r.kind === 'blend' ? '调合' : '主路线') + ' · ' + (r.branches || []).length + ' 分支</em></button>';
        }).join('') + '</div></div>' +
        (locatables.length ? '<div class="pl5-sec"><h3>工艺定位</h3><div class="pl5-locate">' + locatables.map(function (x) {
          return '<button type="button" data-act="locate" data-process="' + esc(x.processId) + '">前往 04 炼化定位 ' + esc(x.mapping.deviceLabel || x.processId) + '</button>';
        }).join('') + '</div><p class="pl5-muted">真实模型：assets/tower/tower.obj；探索模块不直接定位，跳转由 L4 热点完成。</p></div>' : '') +
        '<div class="pl5-sec"><h3>来源资料 <em>' + verifiedFacts.length + ' 条已核验</em></h3><ul class="pl5-sources">' +
        (sources.length ? sources.slice(0, 6).map(function (s) {
          return '<li><span class="pl5-grade">' + esc(s.grade) + '</span><a href="' + esc(s.url) + '" target="_blank" rel="noreferrer">' + esc(s.title) + '</a><i>' + esc(s.org) + '</i></li>';
        }).join('') : '<li class="pl5-muted">暂无已核验来源条目</li>') + '</ul></div>' +
        '<div class="pl5-drawer__foot"><span>产品数据：阶段 1 · 只读</span><span>' + verifiedFacts.length + '/' + allFacts.length + ' 条事实已核验</span></div>';
    }

    function renderNodeCard() {
      if (!nodeEl) return;
      var pid = state.nodeId ? state.nodeId.replace(/^n_/, '') : '';
      var pr = state.nodeId ? processInfo(pid) : null;
      if (!pr) { nodeEl.hidden = true; nodeEl.innerHTML = ''; if (ui) ui.classList.remove('is-node'); return; }
      var node = D.getNode(state.nodeId);
      var facts = D.factsFor('process', pr.processId).filter(function (f) { return f.reviewStatus === 'source_verified'; }).slice(0, 3);
      var srcMap = {};
      facts.forEach(function (f) { (f.sourceRefs || []).forEach(function (sid) { if (!srcMap[sid]) srcMap[sid] = D.getSource(sid); }); });
      var sources = Object.keys(srcMap).map(function (k) { return srcMap[k]; }).filter(Boolean);
      var ins = (node && node.inputs) || (pr.inputs || []);
      var outs = (node && node.outputs) || (pr.outputs || []);
      var m = D.getDeviceMapping(pr.processId);
      nodeEl.hidden = false;
      if (ui) ui.classList.add('is-node');
      nodeEl.innerHTML = '<div class="pl5-node__head"><div><span class="pl5-eyebrow">工艺节点</span><b>' + esc(pr.name) + '</b></div><button type="button" class="pl5-x" data-act="close-node" aria-label="关闭">×</button></div>' +
        '<p class="pl5-def">' + esc(pr.description || '') + '</p>' +
        '<div class="pl5-io"><div><span>输入</span><b>' + (ins.length ? ins.map(nodeLabel).join('、') : '—') + '</b></div><div><span>输出</span><b>' + (outs.length ? outs.map(nodeLabel).join('、') : '—') + '</b></div></div>' +
        '<div class="pl5-sec"><h3>当前路线中的作用</h3><p class="pl5-muted">' + esc(routeRoleText(pr.processId)) + '</p></div>' +
        '<div class="pl5-sec"><h3>三维定位</h3>' + (m && m.locatable
          ? '<div class="pl5-locate"><button type="button" data-act="locate" data-process="' + esc(pr.processId) + '">前往 04 炼化定位 ' + esc(m.deviceLabel || '') + '</button></div><p class="pl5-muted">定位接口：__l4.hotspotPoint("' + esc(m.l4Hotspot) + '") / __l4.selectHotspot("' + esc(m.l4Hotspot) + '")</p>'
          : '<p class="pl5-muted">无三维设备映射。可查看知识信息，但本阶段不提供假定位。</p>') + '</div>' +
        (facts.length ? '<div class="pl5-sec"><h3>可核验事实</h3><ul class="pl5-facts">' + facts.map(function (f) {
          return '<li>' + esc(f.factText) + '<a href="' + esc((D.getSource(f.sourceRefs[0]) || {}).url || '#') + '" target="_blank" rel="noreferrer">来源</a></li>';
        }).join('') + '</ul><p class="pl5-muted">' + (sources.length ? '已绑定 ' + sources.length + ' 个来源' : '') + '</p></div>' : '');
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
    function frameRoute(dur) {
      if (!routeNodes || !Object.keys(routeNodes).length) return;
      var box = new THREE.Box3();
      Object.keys(routeNodes).forEach(function (id) {
        var p = routeNodes[id].pos.clone().add(anchor);
        box.expandByPoint(p);
      });
      var c = box.getCenter(new THREE.Vector3());
      var size = box.getSize(new THREE.Vector3());
      zoomFocus.copy(c);
      var fov = (cam.fov || 42) * Math.PI / 180;
      var span = Math.max(size.x, size.y, size.z * 0.85, 12);
      var dist = (span / (2 * Math.tan(fov / 2))) * 1.35 + 6;
      var dir = new THREE.Vector3(0.18, 0.72, 1).normalize();
      var to = c.clone().add(dir.multiplyScalar(dist));
      fly(to, c, dur || 1000);
    }

    /* ---------- 概览构建 ---------- */
    function ensureBuilt() {
      if (built) return;
      built = true;
      buildOverview();
      buildEquip();
      startLod();
    }

    function buildOverview() {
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

      /* 产品节点 */
      CATS.forEach(function (cat) {
        var items = D.products.filter(function (p) { return p.category === cat.id; });
        items.forEach(function (p, idx) {
          var z = laneInfo.filter(function (l) { return l.cat.id === cat.id; })[0].z;
          var x = -7.4 + idx * 3.35;
          var mat = new THREE.MeshStandardMaterial({ color: cat.color, emissive: cat.color, emissiveIntensity: 0.22, roughness: 0.45, metalness: 0.25 });
          var mesh = new THREE.Mesh(GEO.node, mat);
          mesh.position.set(x, 1.05, z);
          mesh.userData.productId = p.productId;
          OV.add(mesh);
          var pRing = new THREE.Mesh(GEO.ring, new THREE.MeshStandardMaterial({ color: 0x2a2f2c, emissive: catsById(cat.id).color, emissiveIntensity: 0, roughness: 0.5 }));
          pRing.rotation.x = Math.PI / 2;
          pRing.position.set(x, 0.14, z);
          OV.add(pRing);
          var lb = label(p.name, '#dce7ec', [1.9, 0.48, 1]);
          lb.position.set(x, 2.3, z);
          lb.visible = false;
          OV.add(lb);
          var proxy = new THREE.Mesh(GEO.proxy, new THREE.MeshBasicMaterial({ visible: false }));
          proxy.position.set(x, 1.05, z);
          proxy.userData.productId = p.productId;
          OV.add(proxy);
          productPickables.push(proxy);
          productNodes[p.productId] = { mesh: mesh, ring: pRing, label: lb, base: cat.color, proxy: proxy, cat: cat.id };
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
    function buildRoute() {
      clearGroup(RT);
      nodePickables.length = 0;
      routeNodes = {};
      routeLabels = [];
      nodePickables = [];
      var r = state.routeId ? D.getRoute(state.routeId) : null;
      if (!r) return;

      var nodeIds = {};
      (r.edgeIds || []).forEach(function (eid) {
        var e = EDGE[eid];
        if (!e) return;
        nodeIds[e.from] = true;
        nodeIds[e.to] = true;
      });
      var ids = Object.keys(nodeIds);
      var depth = {};
      ids.forEach(function (id) { depth[id] = 0; });
      for (var pass = 0; pass < ids.length; pass += 1) {
        (r.edgeIds || []).forEach(function (eid) {
          var e = EDGE[eid];
          if (!e) return;
          if (depth[e.to] < depth[e.from] + 1) depth[e.to] = depth[e.from] + 1;
        });
      }

      /* 按分支出现顺序稳定排序，减少交叉 */
      var order = {};
      var n = 0;
      (r.branches || []).forEach(function (b) {
        (b.edges || []).forEach(function (eid) {
          var e = EDGE[eid];
          if (!e) return;
          [e.from, e.to].forEach(function (id) { if (!(id in order)) order[id] = n++; });
        });
      });
      (r.tailEdges || []).forEach(function (eid) {
        var e = EDGE[eid];
        if (!e) return;
        [e.from, e.to].forEach(function (id) { if (!(id in order)) order[id] = n++; });
      });

      var byDepth = {};
      ids.forEach(function (id) {
        var d = depth[id];
        (byDepth[d] = byDepth[d] || []).push(id);
      });
      Object.keys(byDepth).forEach(function (d) {
        byDepth[d].sort(function (a, b) { return (order[a] || 0) - (order[b] || 0); });
      });

      var maxDepth = Object.keys(byDepth).length - 1;
      Object.keys(byDepth).forEach(function (d) {
        var list = byDepth[d];
        list.forEach(function (id, idx) {
          var node = D.getNode(id);
          if (!node) return;
          var x = (Number(d) - maxDepth / 2) * 4.4;
          var z = (idx - (list.length - 1) / 2) * 4.2;
          var color = NODE_COLOR[node.nodeType] || 0x9aa7ad;
          var mat = new THREE.MeshStandardMaterial({ color: color, emissive: color, emissiveIntensity: 0.18, roughness: 0.5, metalness: 0.2 });
          var mesh = new THREE.Mesh(GEO.node, mat);
          mesh.position.set(x, 1.05, z);
          mesh.userData.nodeId = id;
          RT.add(mesh);
          var ringMat = new THREE.MeshStandardMaterial({ color: 0x2a2f2c, emissive: 0xd8a24a, emissiveIntensity: 0, roughness: 0.5 });
          var ring = new THREE.Mesh(GEO.ring, ringMat);
          ring.rotation.x = Math.PI / 2;
          ring.position.set(x, 0.14, z);
          RT.add(ring);
          var lb = label(nodeLabel(id), node.nodeType === 'product' ? '#efc684' : '#dcebf2', [3.0, 0.78, 1]);
          lb.position.set(x, 3.5, z);
          if (lb.material) { lb.material.depthTest = false; lb.material.depthWrite = false; }
          lb.renderOrder = 12;
          RT.add(lb);
          routeLabels.push({ sprite: lb, id: id });
          var proxy = new THREE.Mesh(GEO.proxy, new THREE.MeshBasicMaterial({ visible: false }));
          proxy.position.set(x, 1.05, z);
          proxy.userData.nodeId = id;
          RT.add(proxy);
          nodePickables.push(proxy);
          routeNodes[id] = { mesh: mesh, ring: ring, label: lb, pos: new THREE.Vector3(x, 1.05, z), type: node.nodeType };
        });
      });

      (r.edgeIds || []).forEach(function (eid) {
        var e = EDGE[eid];
        if (!e || !routeNodes[e.from] || !routeNodes[e.to]) return;
        var a = routeNodes[e.from].pos.clone(); a.y = 1.05;
        var b = routeNodes[e.to].pos.clone(); b.y = 1.05;
        var dashed = e.relation === 'alternative' || e.relation === 'treatment';
        var color = e.relation === 'alternative' ? 0xd8a24a : e.relation === 'blend_component' ? 0xc2a6cf : e.relation === 'treatment' ? 0x8fb6ad : 0x4f7f92;
        var line = addLine(RT, a, b, color, dashed, 0.9);
        routeEdges.push(line);
        addArrow(RT, a, b, color);
      });

      var title = label(r.name, '#efc684', [3.6, 0.65, 1]);
      title.position.set(0, 5.7, -3.2);
      RT.add(title);
      var kind = label(r.kind === 'alternative' ? '替代路线（不是必经步骤）' : r.kind === 'blend' ? '调合路线 · 多组分汇合' : '主路线', '#9aa7ad', [3.0, 0.46, 1]);
      kind.position.set(0, 4.85, -3.2);
      RT.add(kind);
      routeLabels.push({ sprite: title, id: null });
      routeLabels.push({ sprite: kind, id: null });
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
        pn.mesh.visible = on;
        pn.ring.visible = on;
        pn.proxy.visible = on;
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
        pn.mesh.scale.setScalar(on ? 1.22 : hov ? 1.08 : 1);
        pn.mesh.material.emissiveIntensity = on ? 1.1 : hov ? 0.5 : 0.22;
        pn.ring.material.emissiveIntensity = on ? 1.6 : hov ? 0.7 : 0;
      });
      Object.keys(routeNodes).forEach(function (id) {
        var rn = routeNodes[id];
        var on = state.nodeId === id;
        rn.mesh.scale.setScalar(on ? 1.35 : 1);
        rn.mesh.material.emissiveIntensity = on ? 1.15 : 0.18;
        rn.ring.material.emissiveIntensity = on ? 1.8 : 0;
      });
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
      if (!routeId || !D.getRoute(routeId)) return;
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
      frameRoute(1000);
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
      var pid = nodeId.indexOf('n_p_') === 0 ? nodeId.slice(2) : null;
      if (!pid) {
        toast('该节点是物料/馏分/调合节点，没有工艺说明卡；点击工艺节点查看。');
        return;
      }
      state.nodeId = nodeId;
      persist();
      paintSelection(); render();
      var rn = routeNodes[nodeId];
      if (rn) {
        var wp = rn.pos.clone().add(anchor);
        zoomFocus.copy(wp);
        fly(new THREE.Vector3(wp.x + 3.2, wp.y + 3.4, wp.z + 4.4), wp, 850);
      }
      var pr = processInfo(pid);
      if (pr) emit('inspect_process', pr.name);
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
        if (s.routeId && D.getRoute(s.routeId)) {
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
        if (!pn.mesh.visible) { pn.label.visible = false; return; }
        /* 概览只给“当前选中/悬停”的产品挂标签；其余靠场景节点与右侧索引，避免标签互相遮盖。 */
        pn.label.visible = state.view === 'overview' && !!(state.productId === id || hoverProduct === id);
      });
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
      }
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

    /* 定位请求：业务 ID 全部来自当前选择；routeId 缺失时在产品的已审核路线中找包含该工艺的那一条。 */
    function routeHasProcess(r, pid) {
      var want = 'n_' + pid;
      var byId = {};
      ((D.graph && D.graph.edges) || []).forEach(function (e) { byId[e.edgeId] = e; });
      var ids = [];
      (r.branches || []).forEach(function (b) { (b.edges || []).forEach(function (id) { ids.push(id); }); });
      (r.tailEdges || []).forEach(function (id) { ids.push(id); });
      return ids.some(function (id) { var e = byId[id]; return e && (e.from === want || e.to === want); });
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
        var candidates = D.routesForProduct(state.productId).filter(function (r) { return routeHasProcess(r, pid); });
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
      stage.viewport.removeEventListener('wheel', onUserInput, true);
      clearGroup(OV);
      clearGroup(RT);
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

  global.ProductLineageExplore = { version: 1, create: create };
})(typeof window !== 'undefined' ? window : globalThis);
