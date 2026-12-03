/* 展厅场景：独立 Three.js renderer / camera / scene（不接入生产 L5）。
 * 交互：左键拖动环绕（受限于展厅视角），滚轮缩放，点击拾取展品；
 * 拖动超过阈值不触发拾取；只对不可见代理体做 raycast，避免误触玻璃/细小零件。
 */
(function (global) {
  'use strict';

  var THREE = global.THREE;

  /* 主题：默认暖墨；business 为「商务科技蓝」分层蓝原型。
   * 产品材质色不随主题改变；琥珀仍只用于石油/待核验语义。 */
  var THEMED = global.document.documentElement.getAttribute('data-theme') === 'business';
  var THEME = THEMED ? {
    sceneBg: 0x08264a,
    hemiSky: 0x9cc4e4,
    hemiGround: 0x04101e,
    hemiIntensity: 0.62,
    key: 0xfff4e6,
    keyIntensity: 2.2,
    fill: 0xa9c5df,
    fillIntensity: 1.0,
    rim: 0x55c4d4,
    rimIntensity: 0.6,
    under: 0x4f7fa3,
    underIntensity: 0.3,
    exposure: 1.02,
    wall: 0x0a2b4f,
    seam: 0xe6b458,
    seamOpacity: 0.35,
    pillar: 0x0a2038,
    plinth: 0x123a61,
    plinthTop: 0x1a5082,
    plinthInset: 0x082642,
    plinthSide: 0x0e3358,
    floor: 0x0b2b50,
    platform: 0x113b63,
    platformEdge: 0x1f4a6e,
    floorRing: 0x1e4f7c,
    ringOpacity: 0.42,
    dust: 0x8fc5f2,
    dustOpacity: 0.30
  } : null;

  function themeColor(fallback, key) {
    return THEME ? THEME[key] : fallback;
  }

  var FRONT = [
    { productId: 'gasoline', x: -3.45, z: 1.52, row: 'front' },
    { productId: 'lpg', x: -1.15, z: 1.52, row: 'front' },
    { productId: 'asphalt', x: 1.15, z: 1.52, row: 'front' },
    { productId: 'paraffin_wax', x: 3.45, z: 1.52, row: 'front' }
  ];
  var BACK = [
    { productId: 'petroleum_coke', x: -2.30, z: -1.95, row: 'back' },
    { productId: 'ethylene', x: 0.00, z: -1.95, row: 'back' },
    { productId: 'synthetic_fiber', x: 2.30, z: -1.95, row: 'back' }
  ];

  function makeBackdropTexture() {
    var c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    var ctx = c.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 0, 512);
    if (THEMED) {
      g.addColorStop(0, '#0a2b4f');
      g.addColorStop(0.55, '#08264a');
      g.addColorStop(1, '#061c38');
    } else {
      g.addColorStop(0, '#0d1216');
      g.addColorStop(0.55, '#090d10');
      g.addColorStop(1, '#050708');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 512);

    var r = ctx.createRadialGradient(512, 190, 20, 512, 190, 420);
    if (THEMED) {
      r.addColorStop(0, 'rgba(40, 100, 160, 0.24)');
      r.addColorStop(0.45, 'rgba(30, 78, 128, 0.12)');
      r.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      r.addColorStop(0, 'rgba(76, 92, 103, 0.22)');
      r.addColorStop(0.45, 'rgba(46, 57, 65, 0.10)');
      r.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }
    ctx.fillStyle = r;
    ctx.fillRect(0, 0, 1024, 512);

    /* 极细的横向墙缝，提供尺度感 */
    ctx.strokeStyle = THEMED ? 'rgba(120, 180, 220, 0.10)' : 'rgba(196, 173, 137, 0.055)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 358);
    ctx.lineTo(1024, 358);
    ctx.stroke();

    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  function makeWordmarkTexture() {
    var c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    var ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 1024, 256);
    ctx.fillStyle = THEMED ? 'rgba(143, 197, 242, 0.14)' : 'rgba(206, 188, 160, 0.10)';
    ctx.textAlign = 'center';
    ctx.font = '500 84px "Times New Roman", Georgia, serif';
    ctx.fillText('PRODUCT ATLAS', 512, 118);
    ctx.font = '400 22px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = THEMED ? 'rgba(143, 197, 242, 0.08)' : 'rgba(206, 188, 160, 0.075)';
    var s = '石 油 产 品 · 数 字 展 厅';
    ctx.fillText(s, 512, 168);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function AtlasHall(opts) {
    this.opts = opts || {};
    this.container = this.opts.container;
    this.lib = this.opts.lib;
    this._ownsLib = false;
    this.data = this.opts.data;
    this.exhibits = [];
    this.byId = {};
    this.proxies = [];
    this.selectedId = null;
    this.hoveredId = null;
    this.active = true;
    this.needsRender = true;
    this.dragging = false;
    this.pointer = { down: false, moved: false, startX: 0, startY: 0, lastX: 0, lastY: 0, startTime: 0 };
    this.cam = {
      radius: 10.9,
      theta: 0,
      phi: 1.355,
      targetTheta: 0,
      targetPhi: 1.355,
      targetRadius: 10.9,
      lookY: 1.18
    };
    this.clock = new THREE.Clock();
    this._raf = null;
    this._disposed = false;
    this._tmpV = new THREE.Vector3();

    this.initRenderer();
    if (!this.lib) {
      if (!global.AtlasMaterials) throw new Error('AtlasMaterials 未加载');
      this.lib = global.AtlasMaterials.createLibrary(this.renderer);
      this._ownsLib = true;
    }
    this.initScene();
    this.buildArchitecture();
    this.buildExhibits();
    this.bindEvents();
    this.resize();
    this.render(0);
    this.animate = this.animate.bind(this);
    this._raf = requestAnimationFrame(this.animate);
  }

  AtlasHall.prototype.initRenderer = function () {
    var renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 1.8));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = THEMED ? 1.02 : 1.0;
    renderer.domElement.setAttribute('aria-label', '石油产品数字展厅三维场景');
    renderer.domElement.setAttribute('role', 'img');
    this.container.appendChild(renderer.domElement);
    this.renderer = renderer;
  };

  AtlasHall.prototype.initScene = function () {
    var bg = themeColor(0x070a0d, 'sceneBg');
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(bg);
    this.scene.fog = new THREE.FogExp2(bg, 0.028);

    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 80);
    this.camera.position.set(0, 3.46, 10.7);
    this.camera.lookAt(0, this.cam.lookY, 0);

    var hemi = new THREE.HemisphereLight(
      themeColor(0x9fb3c0, 'hemiSky'),
      themeColor(0x090b0d, 'hemiGround'),
      THEMED ? THEME.hemiIntensity : 0.55
    );
    this.scene.add(hemi);

    var key = new THREE.DirectionalLight(themeColor(0xe6edf4, 'key'), THEMED ? THEME.keyIntensity : 2.0);
    key.position.set(3.8, 6.2, 6.5);
    this.scene.add(key);

    var fill = new THREE.DirectionalLight(themeColor(0x9fc2da, 'fill'), THEMED ? THEME.fillIntensity : 1.0);
    fill.position.set(-6.2, 3.8, 3.5);
    this.scene.add(fill);

    var rim = new THREE.DirectionalLight(themeColor(0xc9a67c, 'rim'), THEMED ? THEME.rimIntensity : 0.75);
    rim.position.set(-1.5, 3.0, -7.0);
    this.scene.add(rim);

    var under = new THREE.DirectionalLight(themeColor(0x6d7f8c, 'under'), THEMED ? THEME.underIntensity : 0.35);
    under.position.set(0, -2, 4);
    this.scene.add(under);

    this.keyLight = key;
    this.rimLight = rim;
  };

  AtlasHall.prototype.buildArchitecture = function () {
    var lib = this.lib;
    var M = lib.materials;

    /* business：只替换“环境”材质；产品与黄铜/分类色保持原样（保留琥珀语义）。 */
    if (THEMED) {
      M.floor.color.setHex(0x0b2b50);
      M.floor.roughness = 0.62;
      M.floor.metalness = 0.12;
      M.platform.color.setHex(0x113b63);
      M.platform.roughness = 0.66;
      M.platform.metalness = 0.10;
      M.platformEdge.color.setHex(0x1f4a6e);
      M.wall.color.setHex(0x0a2b4f);
      M.plinth.color.setHex(0x123a61);
      M.plinthSide.color.setHex(0x0e3358);
      M.plinthTop.color.setHex(0x1a5082);
      M.plinthInset.color.setHex(0x082642);
      M.floorRing.color.setHex(0x1e4f7c);
      M.floorRing.opacity = 0.42;
      M.dust.color.setHex(0x8fc5f2);
      M.dust.opacity = 0.30;
    }

    /* 地面 */
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 34), M.floor);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -2);
    this.scene.add(floor);

    /* 背景墙 */
    var backdropTex = makeBackdropTexture();
    this._backdropTex = backdropTex;
    var wallMat = new THREE.MeshBasicMaterial({ map: backdropTex, fog: false });
    var wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 14), wallMat);
    wall.position.set(0, 6.0, -8.6);
    this.scene.add(wall);
    this._wallMat = wallMat;

    var wordMat = new THREE.MeshBasicMaterial({
      map: makeWordmarkTexture(),
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      fog: false
    });
    var word = new THREE.Mesh(new THREE.PlaneGeometry(11, 2.75), wordMat);
    word.position.set(0, 4.55, -8.45);
    this.scene.add(word);
    this._wordMat = wordMat;

    /* 地面环形镶嵌 */
    var ringGeo = new THREE.RingGeometry(5.35, 5.39, 128);
    var ring = new THREE.Mesh(ringGeo, M.floorRing);
    ring.rotation.x = -Math.PI / 2;
    ring.scale.set(1.18, 0.72, 1);
    ring.position.set(0, 0.006, 0.45);
    this.scene.add(ring);
    this._floorRingGeo = ringGeo;

    var ring2Geo = new THREE.RingGeometry(3.6, 3.625, 128);
    var ring2 = new THREE.Mesh(ring2Geo, M.floorRing);
    ring2.rotation.x = -Math.PI / 2;
    ring2.scale.set(1.12, 0.62, 1);
    ring2.position.set(0, 0.006, 0.25);
    this.scene.add(ring2);
    this._floorRing2Geo = ring2Geo;

    /* 后区台基 */
    var platform = new THREE.Mesh(new THREE.BoxGeometry(7.45, 0.45, 2.65), M.platform);
    platform.position.set(0, 0.225, -2.42);
    this.scene.add(platform);

    var step = new THREE.Mesh(new THREE.BoxGeometry(7.7, 0.15, 0.62), M.platform);
    step.position.set(0, 0.075, -0.99);
    this.scene.add(step);

    var stepEdge = new THREE.Mesh(new THREE.BoxGeometry(7.45, 0.01, 0.02), M.platformEdge);
    stepEdge.position.set(0, 0.458, -1.095);
    this.scene.add(stepEdge);

    /* 台基前沿的一条细光：暖色版是琥珀，ocean 版是低饱和青蓝 */
    var seamMat = new THREE.MeshBasicMaterial({
      color: themeColor(0xb8844c, 'seam'),
      transparent: true,
      opacity: THEMED ? THEME.seamOpacity : 0.30
    });
    var seam = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.006, 0.008), seamMat);
    seam.position.set(0, 0.452, -1.10);
    this.scene.add(seam);
    this._platformSeamMat = seamMat;

    /* 空气尘埃：静态点，不做逐帧物理 */
    var count = 150;
    var positions = new Float32Array(count * 3);
    for (var i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.sin(i * 12.9898) * 43758.5453 % 1) * 14 - 7;
      positions[i * 3 + 1] = ((Math.sin(i * 78.233) * 12345.6789 % 1) + 1) * 0.5 * 4.2 + 0.2;
      positions[i * 3 + 2] = (Math.cos(i * 39.425) * 24634.6345 % 1) * 8 - 5;
    }
    var dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    var dust = new THREE.Points(dustGeo, M.dust);
    this.scene.add(dust);
    this._dustGeo = dustGeo;

    /* 四周的暗色柱脚，给空间边界 */
    var pillarMat = new THREE.MeshStandardMaterial({
      color: themeColor(0x0f1417, 'pillar'),
      roughness: 0.82,
      metalness: 0.1
    });
    [-7.4, 7.4].forEach(function (x) {
      var p = new THREE.Mesh(new THREE.BoxGeometry(0.9, 7, 0.9), pillarMat);
      p.position.set(x, 3.5, -6.6);
      this.scene.add(p);
    }, this);
  };

  AtlasHall.prototype.buildExhibits = function () {
    var self = this;
    var lib = this.lib;
    var data = this.data;
    var layout = FRONT.concat(BACK);

    layout.forEach(function (slot) {
      var exhibit = data.exhibits.filter(function (e) { return e.productId === slot.productId; })[0];
      if (!exhibit) return;
      var product = data.product(slot.productId);
      if (!product) return;
      var category = data.categoryOf(product);
      var isBack = slot.row === 'back';
      var platformTop = isBack ? 0.45 : 0.0;

      var root = new THREE.Group();
      root.position.set(slot.x, platformTop, slot.z);
      var face = Math.atan2(0 - slot.x, 11 - slot.z);
      root.rotation.y = Math.max(-0.34, Math.min(0.34, face));
      self.scene.add(root);

      /* 展台 */
      var plinth = new THREE.Group();
      root.add(plinth);
      var base = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.84, 0.24, 64), lib.materials.plinth);
      base.position.y = 0.12;
      plinth.add(base);
      var lowerBand = new THREE.Mesh(new THREE.TorusGeometry(0.835, 0.006, 8, 64), lib.materials.brassDark);
      lowerBand.rotation.x = Math.PI / 2;
      lowerBand.position.y = 0.022;
      plinth.add(lowerBand);
      var top = new THREE.Mesh(new THREE.CylinderGeometry(0.755, 0.775, 0.035, 64), lib.materials.plinthTop);
      top.position.y = 0.258;
      plinth.add(top);
      var inset = new THREE.Mesh(new THREE.CylinderGeometry(0.70, 0.70, 0.006, 64), lib.materials.plinthInset);
      inset.position.y = 0.278;
      plinth.add(inset);

      /* 分类细环（不把产品本体染色） */
      var catRing = new THREE.Mesh(new THREE.TorusGeometry(0.762, 0.0065, 8, 64),
        new THREE.MeshBasicMaterial({ color: category.color, transparent: true, opacity: 0.62 }));
      catRing.rotation.x = Math.PI / 2;
      catRing.position.y = 0.279;
      plinth.add(catRing);

      /* 选中光环与地面光池 */
      var selectRing = new THREE.Mesh(new THREE.TorusGeometry(0.875, 0.010, 8, 72),
        new THREE.MeshBasicMaterial({
          color: category.color,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        }));
      selectRing.rotation.x = Math.PI / 2;
      selectRing.position.y = 0.012;
      root.add(selectRing);

      var pool = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.35), lib.poolMaterial(category.color));
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 0.008;
      pool.renderOrder = 1;
      root.add(pool);

      var shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), lib.materials.shadow);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.014;
      shadow.renderOrder = 2;
      root.add(shadow);

      /* 铭牌 */
      var plaqueBacking = new THREE.Mesh(new THREE.PlaneGeometry(0.705, 0.265), lib.materials.plinthInset);
      plaqueBacking.position.set(0, 0.172, 0.852);
      plaqueBacking.rotation.x = -0.15;
      root.add(plaqueBacking);
      var plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.232), lib.plaqueMaterial(exhibit, product, category));
      plaque.position.set(0, 0.175, 0.858);
      plaque.rotation.x = -0.15;
      root.add(plaque);

      /* 产品 */
      var productGroup = new THREE.Group();
      productGroup.position.y = 0.281;
      root.add(productGroup);
      var built;
      try {
        built = global.AtlasModels.build(exhibit.model, lib);
      } catch (err) {
        built = { group: new THREE.Group(), height: 0.5, fallback: true };
      }
      if (built.fallback) root.userData.fallback = true;
      productGroup.add(built.group);

      /* 透明拾取代理：产品主体 + 展台 */
      var proxyMat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false
      });
      var productScale = 1.10;
      var proxy = new THREE.Mesh(new THREE.CylinderGeometry(0.60, 0.60, Math.max(0.7, built.height * productScale + 0.12), 16), proxyMat);
      proxy.position.y = 0.281 + Math.max(0.35, built.height * productScale / 2 + 0.02);
      proxy.userData.exhibitId = exhibit.productId;
      root.add(proxy);
      self.proxies.push(proxy);
      self._proxyMats = self._proxyMats || [];
      self._proxyMats.push(proxyMat);

      var baseProxy = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.34, 16), proxyMat);
      baseProxy.position.y = 0.17;
      baseProxy.userData.exhibitId = exhibit.productId;
      root.add(baseProxy);
      self.proxies.push(baseProxy);

      /* 选中时才有支出的暖光 */
      var glowLight = new THREE.PointLight(category.color, 0, 2.6, 2);
      glowLight.position.set(0, 1.25, 0.55);
      root.add(glowLight);

      var record = {
        id: exhibit.productId,
        exhibit: exhibit,
        product: product,
        category: category,
        root: root,
        productGroup: productGroup,
        modelGroup: built.group,
        catRing: catRing,
        selectRing: selectRing,
        pool: pool,
        glowLight: glowLight,
        plinthTopY: platformTop + 0.281,
        baseProductY: 0.281,
        lift: 0,
        targetLift: 0,
        ringOpacity: 0,
        targetRingOpacity: 0,
        scale: productScale,
        targetScale: productScale,
        fallback: !!built.fallback
      };
      self.exhibits.push(record);
      self.byId[record.id] = record;
    });
  };

  AtlasHall.prototype.bindEvents = function () {
    var canvas = this.renderer.domElement;
    var self = this;

    canvas.addEventListener('pointerdown', function (ev) {
      if (!self.active) return;
      if (ev.button !== undefined && ev.button !== 0) return;
      self.pointer.down = true;
      self.pointer.moved = false;
      self.pointer.startX = self.pointer.lastX = ev.clientX;
      self.pointer.startY = self.pointer.lastY = ev.clientY;
      self.pointer.startTime = performance.now();
      canvas.setPointerCapture && canvas.setPointerCapture(ev.pointerId);
      canvas.classList.add('is-dragging');
    });

    canvas.addEventListener('pointermove', function (ev) {
      if (!self.active) return;
      if (self.pointer.down) {
        var dx = ev.clientX - self.pointer.lastX;
        var dy = ev.clientY - self.pointer.lastY;
        var total = Math.abs(ev.clientX - self.pointer.startX) + Math.abs(ev.clientY - self.pointer.startY);
        if (total > 6) self.pointer.moved = true;
        if (self.pointer.moved) {
          self.cam.targetTheta = THREE.MathUtils.clamp(self.cam.targetTheta - dx * 0.0021, -0.34, 0.34);
          self.cam.targetPhi = THREE.MathUtils.clamp(self.cam.targetPhi - dy * 0.0013, 1.255, 1.445);
          self.needsRender = true;
        }
        self.pointer.lastX = ev.clientX;
        self.pointer.lastY = ev.clientY;
        return;
      }

      /* 悬停检测：只对代理体，频率由浏览器 pointermove 决定，成本很低 */
      var hit = self.pick(ev.clientX, ev.clientY);
      var id = hit ? hit.userData.exhibitId : null;
      if (id !== self.hoveredId) {
        self.setHovered(id);
        self.pointer.cursor = id ? 'pointer' : 'grab';
        canvas.style.cursor = id ? 'pointer' : 'grab';
      }
    });

    function release(ev) {
      if (!self.pointer.down) return;
      self.pointer.down = false;
      canvas.classList.remove('is-dragging');
      var elapsed = performance.now() - self.pointer.startTime;
      var total = Math.abs(ev.clientX - self.pointer.startX) + Math.abs(ev.clientY - self.pointer.startY);
      if (!self.pointer.moved && total <= 6 && elapsed < 700) {
        var hit = self.pick(ev.clientX, ev.clientY);
        if (hit) {
          if (self.opts.onSelect) self.opts.onSelect(hit.userData.exhibitId);
        } else if (self.opts.onSelect) {
          self.opts.onSelect(null);
        }
      }
      self.pointer.moved = false;
    }

    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', function (ev) {
      self.pointer.down = false;
      self.pointer.moved = false;
      canvas.classList.remove('is-dragging');
    });

    canvas.addEventListener('pointerleave', function () {
      if (self.pointer.down) return;
      if (self.hoveredId) self.setHovered(null);
      canvas.style.cursor = 'grab';
    });

    canvas.addEventListener('wheel', function (ev) {
      if (!self.active) return;
      ev.preventDefault();
      self.cam.targetRadius = THREE.MathUtils.clamp(self.cam.targetRadius + ev.deltaY * 0.0035, 9.3, 13.2);
      self.needsRender = true;
    }, { passive: false });

    canvas.addEventListener('dblclick', function () {
      self.resetCamera();
    });

    canvas.style.cursor = 'grab';
    canvas.style.touchAction = 'none';

    this._onResize = function () { self.resize(); };
    global.addEventListener('resize', this._onResize);
    if (global.ResizeObserver) {
      this._ro = new ResizeObserver(this._onResize);
      this._ro.observe(this.container);
    }
  };

  AtlasHall.prototype.pick = function (clientX, clientY) {
    var rect = this.renderer.domElement.getBoundingClientRect();
    var x = ((clientX - rect.left) / rect.width) * 2 - 1;
    var y = -((clientY - rect.top) / rect.height) * 2 + 1;
    var ray = this._raycaster || (this._raycaster = new THREE.Raycaster());
    ray.setFromCamera({ x: x, y: y }, this.camera);
    var hits = ray.intersectObjects(this.proxies, false);
    return hits.length ? hits[0].object : null;
  };

  AtlasHall.prototype.setHovered = function (id) {
    this.hoveredId = id;
    this.exhibits.forEach(function (ex) {
      var on = ex.id === id;
      if (on) ex.catRing.material.opacity = 0.95;
      else if (ex.id !== this.selectedId) ex.catRing.material.opacity = 0.62;
    }, this);
    if (this.opts.onHover) this.opts.onHover(id);
    this.needsRender = true;
  };

  AtlasHall.prototype.setSelected = function (id) {
    this.selectedId = id || null;
    this.exhibits.forEach(function (ex) {
      var on = ex.id === this.selectedId;
      ex.targetLift = on ? 0.075 : 0;
      ex.targetScale = on ? 1.12 : 1.10;
      ex.pool.material.opacity = on ? 0.12 : 0.035;
      ex.targetRingOpacity = on ? 0.92 : 0;
      if (!on && ex.id !== this.hoveredId) ex.catRing.material.opacity = 0.62;
      if (on) ex.catRing.material.opacity = 1.0;
    }, this);
    this.needsRender = true;
    this.clock.getDelta();
  };

  AtlasHall.prototype.resetCamera = function () {
    this.cam.targetTheta = 0;
    this.cam.targetPhi = 1.355;
    this.cam.targetRadius = 10.9;
    this.needsRender = true;
  };

  AtlasHall.prototype.resize = function () {
    var rect = this.container.getBoundingClientRect();
    var w = Math.max(320, Math.floor(rect.width));
    var h = Math.max(240, Math.floor(rect.height));
    this.camera.aspect = w / h;
    /* 窄屏时稍微后退，避免两侧展台被裁切 */
    var narrow = w / h < 1.5;
    this.cam.baseRadius = narrow ? 11.8 : 10.9;
    this.cam.radius = this.cam.baseRadius;
    this.cam.targetRadius = this.cam.targetRadius || this.cam.baseRadius;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.needsRender = true;
  };

  AtlasHall.prototype.updateCamera = function () {
    var cam = this.cam;
    var k = 1 - Math.pow(0.0001, 0.016);
    cam.theta += (cam.targetTheta - cam.theta) * k;
    cam.phi += (cam.targetPhi - cam.phi) * k;
    cam.radius += (cam.targetRadius - cam.radius) * k;

    var sinPhi = Math.sin(cam.phi);
    var x = cam.radius * sinPhi * Math.sin(cam.theta);
    var y = cam.lookY + cam.radius * Math.cos(cam.phi);
    var z = cam.radius * sinPhi * Math.cos(cam.theta);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(x * 0.10, cam.lookY, 0.05);
    return Math.abs(cam.targetTheta - cam.theta) + Math.abs(cam.targetPhi - cam.phi) + Math.abs(cam.targetRadius - cam.radius) > 0.0005;
  };

  AtlasHall.prototype.animate = function (time) {
    if (this._disposed) return;
    this._raf = requestAnimationFrame(this.animate);
    var now = time || performance.now();
    var dt = Math.min(0.05, this.clock.getDelta());
    var moving = this.updateCamera();
    var animating = false;

    for (var i = 0; i < this.exhibits.length; i += 1) {
      var ex = this.exhibits[i];
      var liftDiff = ex.targetLift - ex.lift;
      if (Math.abs(liftDiff) > 0.0001) {
        ex.lift += liftDiff * Math.min(1, dt * 9);
        animating = true;
      }
      var scaleDiff = ex.targetScale - ex.scale;
      if (Math.abs(scaleDiff) > 0.0001) {
        ex.scale += scaleDiff * Math.min(1, dt * 9);
        animating = true;
      }
      var ringDiff = ex.targetRingOpacity - ex.ringOpacity;
      if (Math.abs(ringDiff) > 0.001) {
        ex.ringOpacity += ringDiff * Math.min(1, dt * 10);
        animating = true;
      } else {
        ex.ringOpacity = ex.targetRingOpacity;
      }
      ex.selectRing.material.opacity = ex.ringOpacity * (0.78 + Math.sin(now * 0.0022) * 0.12);
      ex.selectRing.scale.setScalar(1 + (1 - ex.ringOpacity) * 0.08);
      ex.productGroup.position.y = ex.baseProductY + ex.lift;
      ex.productGroup.scale.setScalar(ex.scale);
      ex.glowLight.intensity = ex.ringOpacity * 2.4;
      ex.glowLight.position.y = ex.baseProductY + ex.lift + 0.9;
    }

    if (this.active && (this.needsRender || moving || animating)) {
      this.renderer.render(this.scene, this.camera);
      this.needsRender = false;
    }
  };

  AtlasHall.prototype.render = function () {
    this.updateCamera();
    this.renderer.render(this.scene, this.camera);
  };

  AtlasHall.prototype.setActive = function (active) {
    this.active = !!active;
    if (active) this.needsRender = true;
  };

  AtlasHall.prototype.stats = function () {
    var info = this.renderer.info;
    return {
      triangles: info.render.triangles,
      calls: info.render.calls,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs ? info.programs.length : null
    };
  };

  AtlasHall.prototype.dispose = function () {
    this._disposed = true;
    if (this._raf) cancelAnimationFrame(this._raf);
    if (this._ro) this._ro.disconnect();
    if (this._onResize) global.removeEventListener('resize', this._onResize);
    this.scene.traverse(function (obj) {
      if (obj.geometry && obj.geometry.dispose) obj.geometry.dispose();
      var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(function (m) {
        if (m && m.dispose) m.dispose();
      });
    });
    if (this._backdropTex) this._backdropTex.dispose();
    if (this._wallMat) this._wallMat.dispose();
    if (this._wordMat) {
      if (this._wordMat.map) this._wordMat.map.dispose();
      this._wordMat.dispose();
    }
    if (this._ownsLib && this.lib && this.lib.dispose) this.lib.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  };

  global.AtlasHall = AtlasHall;
})(window);
