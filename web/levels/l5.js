/* 关卡 05｜产品去向 —— 同样长在 V2 的场景里
   台面上摆 10 件东西，挑出「石油化工常见下游产品」的那几件。
   多选判断：点亮选中的，点「确认」校验。

   P0 接口契约（与 docs/product-lineage/04-p0-fixes.md 对齐）：
   - 模式：challenge（默认，知识挑战）/ explore（产品探索，只发 inspect_product）；
   - 事件：select_product = 新增选择；deselect_product = 取消选择（挑战内）；
           inspect_product = 探索查看，绝不参与 M5 判定；
   - 来源：source = 'user' | 'ai' | 'route'，随 setInteraction 的第 4 参传入，
           Mission 只接受 user（或未标记）的 select_product；
   - 状态：window.ProductLineageState（sessionStorage 'kepu.productLineage.v1'）
           在退出/重入/刷新后恢复选择与完成态，退出不清空选择。 */
(function () {
  const stage = window.__stage;
  if (!stage || !window.__lvlEntry) return;
  const THREE = window.THREE;

  let G = null, camera = null, baseScene = null, anchor = null;
  let factoryGroup = null, factoryVisible = true;
  const pickables = [];
  const built = {};
  let explore = null;        // 产品谱系探索模块（阶段 3）
  let phase = 'idle';        // idle | enter | exit
  let mode = 'challenge';
  let modeTouched = false;

  /* oil = true 表示石油化工常见下游产品；不表示只能由石油生产。
     id 是稳定产品标识，供谱系/定位适配层引用，不依赖数组下标。 */
  const ITEMS = [
    { id: 'gasoline', name: '汽油', oil: true, shape: 'box' },
    { id: 'diesel', name: '柴油', oil: true, shape: 'cyl' },
    { id: 'jet_fuel', name: '航空煤油', oil: true, shape: 'box' },
    { id: 'asphalt', name: '沥青', oil: true, shape: 'sphere' },
    { id: 'plastics', name: '塑料制品', oil: true, shape: 'box' },
    { id: 'paraffin_wax', name: '石蜡', oil: true, shape: 'cyl' },
    { id: 'glass', name: '玻璃', oil: false, shape: 'box' },
    { id: 'cotton', name: '棉花', oil: false, shape: 'sphere' },
    { id: 'cement', name: '水泥', oil: false, shape: 'cyl' },
    { id: 'salt', name: '食盐', oil: false, shape: 'cone' }
  ];

  function build() {
    baseScene = stage.baseScene;
    const nodes = stage.nodes || [];
    const p = nodes[4] || new THREE.Vector3(-5, 0, 5);
    anchor = new THREE.Vector3(p.x, 0, p.z);

    G = new THREE.Group();
    G.position.copy(anchor);
    baseScene.add(G);
    if (window.__lvlGroup) window.__lvlGroup(4, G);

    const mNeutral = new THREE.MeshStandardMaterial({ color: 0x57594d, emissive: 0x16130b, emissiveIntensity: 0.3, roughness: 0.55, metalness: 0.35 });
    const mPad = new THREE.MeshStandardMaterial({ color: 0x252420, roughness: 0.95 });

    const pad = new THREE.Mesh(new THREE.BoxGeometry(13, 0.14, 7.4), mPad);
    pad.position.set(0, 0.03, 0);
    G.add(pad);

    const cols = 5;
    ITEMS.forEach(function (it, i) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const x = (col - (cols - 1) / 2) * 2.95;
      const z = row === 0 ? -2.0 : 2.2;

      const g = new THREE.Group();
      g.position.set(x, 0.1, z);
      g.userData.objectId = 'product:' + it.id;

      const m = mNeutral.clone();
      let mesh;
      if (it.shape === 'box') mesh = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), m);
      else if (it.shape === 'cyl') mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.95, 20), m);
      else if (it.shape === 'cone') mesh = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.0, 20), m);
      else mesh = new THREE.Mesh(new THREE.SphereGeometry(0.58, 20, 14), m);
      mesh.position.y = 0.62;
      mesh.userData.objectId = 'product:' + it.id;
      g.add(mesh);

      /* 选中时的环 */
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.055, 8, 26),
        new THREE.MeshStandardMaterial({ color: 0x40382a, emissive: 0xd8a24a, emissiveIntensity: 0.16, roughness: 0.5 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.12;
      g.add(ring);

      const lb = window.__lvlLabel(it.name, '#c9d6dc');
      lb.scale.set(1.6, 0.5, 1);
      lb.position.set(0, 1.85, 0);
      g.add(lb);

      const proxy = new THREE.Mesh(new THREE.SphereGeometry(0.8, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
      proxy.position.set(x, 0.75, z);
      proxy.userData.item = i;
      proxy.userData.objectId = 'product:' + it.id;
      G.add(proxy);
      pickables.push(proxy);

      G.add(g);
      it.mesh = mesh;
      it.ring = ring;
      it.ringMat = ring.material;
    });

    const title = window.__lvlLabel('哪些是常见石油路线产品？', '#f0a22e');
    title.scale.set(3.1, 0.72, 1);
    title.position.set(0, 4.2, -1.5);
    G.add(title);

    return built;
  }

  /* ---------- 相机 ---------- */
  let flyHandle = null;
  function fly(from, fromT, to, toT, dur, done) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { camera.position.copy(to); camera.lookAt(toT); flyHandle = null; if (typeof done === 'function') done(); return; }
    const t0 = performance.now();
    if (flyHandle) cancelAnimationFrame(flyHandle);
    const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    (function step() {
      const k = Math.min(1, (performance.now() - t0) / dur);
      const e = ease(k);
      camera.position.lerpVectors(from, to, e);
      camera.lookAt(new THREE.Vector3().lerpVectors(fromT, toT, e));
      if (k < 1) flyHandle = requestAnimationFrame(step);
      else { flyHandle = null; if (done) done(); }
    })();
  }

  /* ---------- UI ---------- */
  const ui = document.createElement('div');
  ui.className = 'lvl';
  ui.innerHTML = [
    '<div class="lvl__bar"><span class="lvl__step">05 / 05</span><b>产品去向 · 挑出石油化工常见下游产品</b><span class="lvl__hint" id="l5-hint">镜头正在靠近产品台…</span></div>',
    '<div class="lvl__act lvl2" id="l5-act" hidden>',
    '<div class="lvl2__head"><div><span class="lvl2__eyebrow">产品去向</span><b>挑出石油路线产品</b></div><span class="lvl2__state" id="l5-state">已选 0</span></div>',
    '<p class="lvl2__lede">这些是同一批出厂的东西。选出常见的石油化工下游产品。</p>',
    '<div class="lvl2__step">',
    '<div class="lvl2__stephead"><span class="lvl2__num">1</span><b>选择产品</b><span class="lvl2__stepnote">点按钮，或点场景标签</span></div>',
    '<div class="lvl__chips" id="l5-chips" role="group" aria-label="选择产品">',
    ITEMS.map(function (it, i) { return '<button type="button" class="lvl__chip" data-item="' + i + '">' + it.name + '</button>'; }).join(''),
    '</div>',
    '</div>',
    '<div class="lvl2__step">',
    '<div class="lvl2__stephead"><span class="lvl2__num">2</span><b>确认选择</b><span class="lvl2__stepnote">多选判断</span></div>',
    '<div class="lvl__row"><b id="l5-count">已选 0</b><button type="button" class="lvl__btn" id="l5-check">确认选择</button></div>',
    '</div>',
    '<div class="lvl__out"><span id="l5-note">还没选</span></div>',
    '</div>',
    '<button type="button" class="lvl__back" id="l5-back">返回总览</button>'
  ].join('');
  stage.viewport.appendChild(ui);

  const hint = ui.querySelector('#l5-hint');
  const act = ui.querySelector('#l5-act');
  const countEl = ui.querySelector('#l5-count');
  const note = ui.querySelector('#l5-note');
  const checkBtn = ui.querySelector('#l5-check');
  const stateEl = ui.querySelector('#l5-state');
  const chips = Array.prototype.slice.call(ui.querySelectorAll('#l5-chips .lvl__chip'));
  const back = ui.querySelector('#l5-back');

  const picked = new Set();
  /* 最近一次点击的物品（含 oil 属性），供 Mission 判断“新增的是不是石油路线产品”。 */
  let lastPick = null;
  let completed = false;
  /* challenge：知识挑战（旧语义）；explore：产品探索（只 inspect，不参与 M5）。
     入口默认由 enterDefault() 决定：普通导航=探索，Mission/导览=挑战。 */

  function refreshCount() {
    countEl.textContent = '已选 ' + picked.size;
    if (stateEl) stateEl.textContent = completed ? '已完成' : '已选 ' + picked.size;
    chips.forEach(function (b) {
      const i = Number(b.getAttribute('data-item'));
      b.classList.toggle('on', picked.has(i));
      b.setAttribute('aria-pressed', picked.has(i) ? 'true' : 'false');
    });
  }

  function paintItem(i, on) {
    const it = ITEMS[i];
    if (!it) return;
    it.ringMat.emissiveIntensity = on ? 1.8 : 0;
    it.ringMat.emissive.setHex(0xd8a24a);
    it.mesh.material.color.setHex(on ? 0x6a5426 : 0x3a3830);
    it.mesh.scale.setScalar(on ? 1.14 : 1);
  }

  function setMode(next) {
    mode = next === 'explore' ? 'explore' : 'challenge';
    modeTouched = true;
    if (window.ProductLineageState) window.ProductLineageState.setMode(mode);
    /* 关卡内原地切换：显隐两组对象/UI，不重复进入、不重复注册监听。 */
    if (window.__l5active === true && stage.isLevel()) applyMode();
    return mode;
  }

  function applyMode() {
    if (mode === 'explore') {
      if (!explore) ensureExplore();
      var ok = false;
      try { ok = explore ? explore.show() : false; }
      catch (err) { console.error('[l5] explore show failed', err); ok = false; }
      if (!ok) {
        if (explore) { try { explore.dispose(); } catch (e) {} explore = null; }
        mode = 'challenge';
        if (window.ProductLineageState) window.ProductLineageState.setMode('challenge');
      }
    }
    if (mode === 'explore') {
      ui.classList.remove('on');
      act.hidden = true;
      document.body.classList.add('in-level');
      if (G) G.visible = false;
      /* __lvlEntry 的包装器会在回调返回后再把本关分组置为可见，下一拍再压一次。 */
      setTimeout(function () { if (mode === 'explore' && window.__l5active && G) G.visible = false; }, 0);
      return;
    }
    if (explore) explore.hide();
    if (G) G.visible = true;
    ui.classList.add('on');
    applyState();
    act.hidden = false;
    phase = 'enter';
    fly(camera.position.clone(), new THREE.Vector3(anchor.x, 1.6, anchor.z),
      new THREE.Vector3(anchor.x, 11.5, anchor.z + 10.5), new THREE.Vector3(anchor.x, 1.2, anchor.z), 1200, function () {
        phase = 'idle';
        hint.textContent = completed ? '已完成 · 石油不只是燃料' : '点出石油化工常见下游产品';
      });
  }

  function getMode() { return mode; }

  /* 恢复选择与完成态。模式只在“尚未被显式 setMode”时恢复，
     避免 Mission 先 setMode('challenge') 后被持久化的 explore 覆盖。 */
  function applyState() {
    if (window.ProductLineageState) {
      const saved = window.ProductLineageState.get();
      picked.clear();
      (saved.products || []).forEach(function (i) { if (ITEMS[i]) picked.add(i); });
      completed = saved.completed === true;
      if (!modeTouched && (saved.mode === 'explore' || saved.mode === 'challenge')) mode = saved.mode;
    }
    ITEMS.forEach(function (it, i) { paintItem(i, picked.has(i)); });
    ui.classList.toggle('done', completed);
    checkBtn.disabled = completed;
    back.classList.toggle('pulse', completed);
    back.textContent = completed ? '完成，返回总览 →' : '返回总览';
    hint.textContent = completed ? '已完成 · 石油不只是燃料' : '点出石油化工常见下游产品';
    note.textContent = completed
      ? '六件常见石油路线产品；塑料等也可能来自天然气、煤基或生物基原料'
      : (picked.size ? '已选 ' + picked.size + ' 件' : '还没选');
    refreshCount();
  }

  function persistPicked() {
    if (window.ProductLineageState) {
      window.ProductLineageState.update({ products: Array.from(picked), completed: completed });
    }
  }

  function emitProduct(action, it, unit, source) {
    if (!stage.setInteraction) return;
    /* 只有非用户来源才写 result，保持旧事件的第 4 参为 undefined。 */
    stage.setInteraction(action, it.name, unit, source === 'user' ? undefined : source);
  }

  function toggle(i, opts) {
    const it = ITEMS[i];
    if (!it) return;
    const source = (opts && opts.source) || 'user';
    /* 探索：只记录 inspect_product，不改变 picked，也不会完成 M5。 */
    if (mode === 'explore') {
      emitProduct('inspect_product', it, 'explore', source);
      note.textContent = it.name + ' · 探索查看（不计入 M5 挑战）';
      return;
    }
    const wasPicked = picked.has(i);
    if (wasPicked) picked.delete(i);
    else picked.add(i);
    lastPick = { index: i, id: it.id, name: it.name, oil: !!it.oil, picked: !wasPicked };
    paintItem(i, !wasPicked);
    refreshCount();
    emitProduct(wasPicked ? 'deselect_product' : 'select_product', it, picked.size + ' 件', source);
    note.textContent = '已选 ' + picked.size + ' 件';
    persistPicked();
  }

  chips.forEach(function (b) {
    b.addEventListener('click', function () { toggle(Number(b.getAttribute('data-item'))); });
  });

  checkBtn.addEventListener('click', function () {
    if (completed) return;
    const oilIdx = ITEMS.map(function (it, i) { return it.oil ? i : -1; }).filter(function (i) { return i >= 0; });
    const missing = oilIdx.filter(function (i) { return !picked.has(i); });
    const extra = Array.from(picked).filter(function (i) { return !ITEMS[i].oil; });

    if (!missing.length && !extra.length) {
      complete();
      return;
    }
    const parts = [];
    if (missing.length) parts.push('漏了 ' + missing.map(function (i) { return ITEMS[i].name; }).join('、'));
    if (extra.length) parts.push('多了 ' + extra.map(function (i) { return ITEMS[i].name; }).join('、'));
    hint.textContent = '再想想 · ' + parts.join('，');
    note.textContent = parts.join('；');
  });

  function complete() {
    completed = true;
    ui.classList.add('done');
    hint.textContent = '已完成 · 石油不只是燃料';
    ITEMS.forEach(function (it, i) { paintItem(i, it.oil); });
    const log = (window.__leadai && window.__leadai.ledger) || [];
    log.push({ k: '看', t: '产品去向：石油制品与它以外的东西' });
    log.push({ k: '动手', t: '挑出石油化工常见下游产品', d: picked.size + ' 件' });
    if (stage.setNodeDone) stage.setNodeDone(4, true);
    back.classList.add('pulse');
    back.textContent = '完成，返回总览 →';
    checkBtn.disabled = true;
    persistPicked();
    refreshCount();
    note.textContent = '六件常见石油路线产品；塑料等也可能来自天然气、煤基或生物基原料';
  }

  /* ---------- 拾取 ---------- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  stage.viewport.addEventListener('pointerup', function (e) {
    if (mode !== 'challenge') return;
    if (!stage.isLevel() || window.__l5active !== true) return;
    if (performance.now() - (window.__stageDragAt || 0) < 300) return;
    if (e.target.closest('.lvl')) return;
    const rect = stage.viewport.getBoundingClientRect();
    ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    if (hit) toggle(hit.object.userData.item);
  });

  /* ---------- 进 / 出 ---------- */
  function ensureCamera() {
    if (!camera) camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
    camera.aspect = (stage.viewport.clientWidth || 800) / (stage.viewport.clientHeight || 480);
    camera.updateProjectionMatrix();
  }

  /* ---------- 产品谱系探索模块 ---------- */
  function ensureExplore() {
    if (!window.ProductLineageExplore) return null;
    if (explore) return explore;
    explore = window.ProductLineageExplore.create({
      THREE: THREE,
      stage: stage,
      anchor: anchor,
      getCamera: function () { return camera; },
      fly: function (from, fromT, to, toT, dur, done) {
        phase = 'enter';
        fly(from, fromT, to, toT, dur, function () { phase = 'idle'; if (done) done(); });
      },
      interrupt: function () {
        if (phase === 'enter' && flyHandle) {
          cancelAnimationFrame(flyHandle);
          flyHandle = null;
          phase = 'idle';
        }
      },
      isActive: function () { return window.__l5active === true && stage.isLevel() && mode === 'explore'; },
      onRequestChallenge: function () { setMode('challenge'); },
      onExit: function () { exit(); },
      onLocate: locateInRefining
    });
    return explore;
  }

  function enterWithMode(next) {
    if (stage.isLevel()) return false;
    if (!G) build();
    ensureCamera();
    ensureExplore();
    mode = next === 'explore' ? 'explore' : 'challenge';
    modeTouched = true;
    if (window.ProductLineageState) window.ProductLineageState.setMode(mode);
    applyState();

    /* 产品台近景里有厂区地面/工艺管线穿过，会遮挡“航空煤油”；本关只留产品台/谱系。 */
    factoryGroup = stage.scene && stage.scene.getObjectByName ? stage.scene.getObjectByName('industry-sandbox') : null;
    if (factoryGroup) {
      factoryVisible = factoryGroup.visible;
      factoryGroup.visible = false;
    }

    const startPos = stage.camera.position.clone();
    const startT = new THREE.Vector3(anchor.x, 1.4, anchor.z);
    camera.position.copy(startPos);
    camera.lookAt(startT);

    stage.use(baseScene, camera);
    if (stage.setOverviewVisible) stage.setOverviewVisible(false);
    window.__l5active = true;
    document.body.classList.add('in-level');

    if (mode === 'explore') {
      var ok = false;
      try { ok = explore ? explore.show() : false; }
      catch (err) { console.error('[l5] explore enter failed', err); ok = false; }
      if (!ok) {
        if (explore) { try { explore.dispose(); } catch (e) {} explore = null; }
        mode = 'challenge';
        if (window.ProductLineageState) window.ProductLineageState.setMode('challenge');
      }
    }
    if (mode === 'explore') {
      ui.classList.remove('on');
      act.hidden = true;
      if (G) G.visible = false;
      setTimeout(function () { if (mode === 'explore' && window.__l5active && G) G.visible = false; }, 0);
      return true;
    }

    if (explore) explore.hide();
    if (G) G.visible = true;
    ui.classList.add('on');
    applyState();
    hint.textContent = '镜头正在靠近产品台…';
    refreshCount();
    phase = 'enter';
    fly(startPos, startT,
      new THREE.Vector3(anchor.x, 11.5, anchor.z + 10.5), new THREE.Vector3(anchor.x, 1.2, anchor.z), 1800, function () {
        phase = 'idle';
        hint.textContent = '点出石油化工常见下游产品';
        act.hidden = false;
      });
    return true;
  }

  /* 旧语义：enter() 仍是知识挑战，供旧调用方/AI/任务直接使用。 */
  function enter() { return enterWithMode('challenge'); }
  function enterExplore() { return enterWithMode('explore'); }
  function enterChallenge() { return enterWithMode('challenge'); }

  /* 新入口：普通导航默认探索；Mission/旧导览通过 __l5PendingMode 请求挑战。 */
  function enterDefault() {
    var req = window.__l5PendingMode || null;
    window.__l5PendingMode = null;
    return enterWithMode(req === 'challenge' ? 'challenge' : 'explore');
  }

  function exit(after) {
    if (phase === 'enter' && flyHandle) {
      cancelAnimationFrame(flyHandle);
      flyHandle = null;
    }
    phase = 'exit';
    if (explore) explore.hide();
    if (factoryGroup) {
      factoryGroup.visible = factoryVisible;
      factoryGroup = null;
    }
    act.hidden = true;
    ui.classList.remove('on', 'done');
    document.body.classList.remove('in-level');
    window.__l5active = false;
    fly(camera.position.clone(), new THREE.Vector3(anchor.x, 1.6, anchor.z),
      new THREE.Vector3(anchor.x, 11, anchor.z + 20), new THREE.Vector3(0, 1.2, 0), 1500, function () {
        phase = 'idle';
        if (stage.setOverviewVisible) stage.setOverviewVisible(true);
        stage.back();
        const seg = document.querySelector('#stages [data-stage="4"]');
        if (seg) seg.classList.add('done-level');
        if (typeof after === 'function') {
          try { after(); } catch (err) { console.error('[l5] exit callback failed', err); }
        }
      });
  }

  /* 谱系产品的“工艺定位”：经阶段 4 适配层校验产品/路线/工艺/设备关系，
     退出 L5 后进入 04 炼化，等待 L4 真实就绪再选热点；失败只报错、不吞异常。 */
  var locateService = null;
  function ensureLocateService() {
    if (locateService || !window.ProductLineageLocate) return locateService;
    locateService = window.ProductLineageLocate.create({
      D: window.ProductLineageData,
      stage: stage,
      registry: window.PETRO_REGISTRY,
      onLeave: function () { exit(); }
    });
    window.__plLocate = locateService;
    return locateService;
  }

  function locateInRefining(req) {
    if (!req || !req.processId) return Promise.resolve({ ok: false, code: 'process_not_in_route' });
    var svc = ensureLocateService();
    if (!svc) {
      console.error('[l5] ProductLineageLocate 未加载，无法定位');
      return Promise.resolve({ ok: false, code: 'scene_not_ready' });
    }
    return svc.locate(req).then(function (res) {
      if (!res.ok) console.warn('[l5] locate failed:', res.code, res.message);
      return res;
    });
  }

  function screenPoint(i) {
    var it = ITEMS[i]; if (!it || !camera || !stage || !stage.viewport) return null;
    var v = new THREE.Vector3(); it.mesh.getWorldPosition(v); v.project(camera);
    var r = stage.viewport.getBoundingClientRect();
    return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height, visible: v.z > -1 && v.z < 1 };
  }

  back.onclick = exit;
  /* 旧入口走默认模式：普通导航=探索，Mission/导览通过 window.__l5PendingMode 请求挑战。 */
  window.__lvlEntry(4, '进入 05 产品去向', enterDefault);
  window.__l5 = {
    enter: enter,
    enterExplore: enterExplore,
    enterChallenge: enterChallenge,
    exit: exit,
    toggle: toggle,
    setMode: setMode,
    getMode: getMode,
    getExploreState: function () { return explore ? explore.getState() : null; },
    isActive: function () { return window.__l5active === true && !!stage.isLevel(); },
    get state() { return { mode: mode, picked: Array.from(picked), completed: completed }; },
    get lastPick() { return lastPick; },
    select: function (i, opts) { if (!picked.has(i)) toggle(i, opts); },
    reset: function () {
      picked.clear();
      completed = false;
      mode = 'challenge';
      modeTouched = false;
      window.__l5PendingMode = null;
      if (explore) {
        try { explore.hide(); } catch (err) { console.error('[l5] explore reset failed', err); }
      }
      if (window.ProductLineageState) window.ProductLineageState.reset();
      ITEMS.forEach(function (it, i) { paintItem(i, false); });
      ui.classList.remove('done');
      checkBtn.disabled = false;
      back.classList.remove('pulse');
      back.textContent = '返回总览';
      hint.textContent = '点出石油化工常见下游产品';
      note.textContent = '还没选';
      refreshCount();
    },
    get picked() { return Array.from(picked); },
    /* 定位适配层的最小能力：把相机飞到产品节点并返回屏幕坐标。
       产品目前是程序化几何（无 assets/models 资产），objectId 形如 product:gasoline。 */
    focusProduct: function (i) {
      var it = ITEMS[i]; if (!it || !camera || !it.mesh) return null;
      var target = new THREE.Vector3(); it.mesh.getWorldPosition(target);
      var from = camera.position.clone();
      var fromT = new THREE.Vector3(anchor.x, 1.4, anchor.z);
      fly(from, fromT, new THREE.Vector3(target.x, target.y + 2.4, target.z + 3.4), target, 900);
      return screenPoint(i);
    },
    screenPoint: screenPoint
  };

  /* 评审/截图用入口：?pl5=explore|challenge 时自动进入对应模式，不改变默认导航语义。 */
  try {
    var pl5Mode = new URLSearchParams(window.location.search).get('pl5');
    if (pl5Mode === 'explore' || pl5Mode === 'challenge') {
      window.setTimeout(function () {
        try {
          if (stage.isLevel()) return;
          window.__l5PendingMode = pl5Mode;
          var hook = stage.levelHook ? stage.levelHook(4) : null;
          if (hook) hook();
        } catch (err) {
          window.__pl5AutoError = { message: err && err.message, stack: err && String(err.stack) };
          console.error('[l5] pl5 自动进入失败', err);
        }
      }, 900);
    }
  } catch (err) {
    console.warn('[l5] pl5 参数解析失败，忽略自动进入', err);
  }
})();
