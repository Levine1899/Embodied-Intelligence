/* 产品展品视觉库（Stage 2）
 * 14 个 productId 的程序化模型与共享资源；视觉配置与 facts/路线知识分离。
 * 依赖全局 THREE；由 l5-explore.js 以只读方式使用。
 */
/* 展厅视觉资产：共享材质、程序化纹理、几何缓存与释放。
 * 所有模型通过本文件取材质/贴图，避免每个展品各自 new Material。
 */
(function (global) {
  'use strict';

  var THREE = global.THREE;
  if (!THREE) throw new Error('THREE 未加载');

  var PLINTH = '#171b1e';
  var BRASS = '#a8844f';

  function canvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function textureFrom(canvasEl, opts) {
    opts = opts || {};
    var t = new THREE.CanvasTexture(canvasEl);
    t.colorSpace = opts.color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = opts.anisotropy || 4;
    if (opts.repeat) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(opts.repeat[0], opts.repeat[1]);
    }
    t.needsUpdate = true;
    return t;
  }

  function spaced(ctx, text, x, y, gap) {
    var cx = x;
    for (var i = 0; i < text.length; i += 1) {
      ctx.fillText(text[i], cx, y);
      cx += ctx.measureText(text[i]).width + gap;
    }
    return cx;
  }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function radialAlpha(size, stops, color) {
    var c = canvas(size, size);
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    var t = textureFrom(c, { color: !!color });
    return t;
  }

  function buildNoise(size, contrast) {
    var c = canvas(size, size);
    var ctx = c.getContext('2d');
    var img = ctx.createImageData(size, size);
    var d = img.data;
    for (var i = 0; i < d.length; i += 4) {
      var v = 128 + (Math.random() - 0.5) * (contrast || 90);
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  function plaqueTexture(exhibit, product, category) {
    var w = 1024;
    var h = 360;
    var c = canvas(w, h);
    var ctx = c.getContext('2d');

    ctx.fillStyle = '#121619';
    ctx.fillRect(0, 0, w, h);

    var grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(255,255,255,0.035)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.008)');
    grad.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(206, 186, 154, 0.20)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);

    ctx.fillStyle = category.color;
    ctx.fillRect(40, 48, 6, 96);

    ctx.font = '500 34px "Times New Roman", Georgia, serif';
    ctx.fillStyle = category.color;
    ctx.textBaseline = 'top';
    ctx.fillText(exhibit.no, 68, 46);

    ctx.font = '600 88px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.fillStyle = '#ece7dc';
    ctx.fillText(product.name, 68, 104);

    ctx.font = '500 24px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.fillStyle = 'rgba(210, 203, 190, 0.62)';
    ctx.fillText(category.label, 70, 218);

    ctx.font = '400 18px "Times New Roman", Georgia, serif';
    ctx.fillStyle = 'rgba(210, 203, 190, 0.38)';
    spaced(ctx, category.en, 70, 258, 2.6);

    ctx.strokeStyle = 'rgba(206, 186, 154, 0.16)';
    ctx.beginPath();
    ctx.moveTo(70, 306);
    ctx.lineTo(w - 70, 306);
    ctx.stroke();

    ctx.font = '400 21px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.fillStyle = 'rgba(210, 203, 190, 0.52)';
    var caption = exhibit.caption || '';
    ctx.fillText(caption, 70, 320);

    return textureFrom(c, { color: true, anisotropy: 8 });
  }

  function gaugeTexture() {
    var c = canvas(256, 256);
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#ddd8cb';
    ctx.beginPath();
    ctx.arc(128, 128, 124, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#242a2d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(128, 128, 116, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.translate(128, 128);
    for (var i = 0; i <= 10; i += 1) {
      var a = -Math.PI * 0.78 + (i / 10) * Math.PI * 1.56;
      ctx.strokeStyle = i > 7 ? '#a74632' : '#30383c';
      ctx.lineWidth = i % 5 === 0 ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 88, Math.sin(a) * 88);
      ctx.lineTo(Math.cos(a) * 108, Math.sin(a) * 108);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = '#333b3e';
    ctx.font = '500 20px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MPa', 128, 182);

    ctx.fillStyle = '#a74632';
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(164, 76);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#a74632';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(128, 128, 7, 0, Math.PI * 2);
    ctx.fill();

    return textureFrom(c, { color: true, anisotropy: 8 });
  }

  function cryoLabelTexture() {
    var c = canvas(512, 256);
    var ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(12, 20, 25, 0.0)';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = 'rgba(185, 205, 214, 0.45)';
    ctx.lineWidth = 2;
    roundRect(ctx, 8, 8, 496, 240, 18);
    ctx.stroke();

    ctx.fillStyle = 'rgba(216, 230, 236, 0.86)';
    ctx.font = '600 70px "Times New Roman", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('C₂H₄', 256, 108);

    ctx.font = '500 24px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(180, 199, 208, 0.62)';
    spaced(ctx, 'ETHYLENE', 154, 152, 5);

    ctx.strokeStyle = 'rgba(180, 199, 208, 0.18)';
    ctx.beginPath();
    ctx.moveTo(96, 176);
    ctx.lineTo(416, 176);
    ctx.stroke();

    ctx.font = '400 20px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(180, 199, 208, 0.48)';
    spaced(ctx, 'CRYOGENIC STORAGE', 128, 200, 2.8);

    return textureFrom(c, { color: true, anisotropy: 8 });
  }

  function lpgLabelTexture() {
    var c = canvas(512, 512);
    var ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    ctx.fillStyle = 'rgba(236, 231, 219, 0.92)';
    ctx.font = '700 118px "Times New Roman", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('LPG', 256, 168);

    ctx.font = '500 34px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(236, 231, 219, 0.72)';
    ctx.fillText('液化石油气', 256, 226);

    ctx.strokeStyle = 'rgba(236, 231, 219, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(132, 264);
    ctx.lineTo(380, 264);
    ctx.stroke();

    /* 简易危险品菱形标记：仅作视觉识别，不声称具体 UN 编号。 */
    ctx.save();
    ctx.translate(256, 342);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = 'rgba(217, 148, 88, 0.78)';
    ctx.lineWidth = 4;
    ctx.strokeRect(-44, -44, 88, 88);
    ctx.restore();
    ctx.fillStyle = 'rgba(217, 148, 88, 0.86)';
    ctx.font = '600 30px "Microsoft YaHei", sans-serif';
    ctx.fillText('易燃', 256, 354);

    ctx.font = '400 17px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(236, 231, 219, 0.34)';
    spaced(ctx, 'LIQUEFIED PETROLEUM GAS', 138, 438, 2.1);

    return textureFrom(c, { color: true, anisotropy: 8 });
  }

  function gasolineLabelTexture() {
    var c = canvas(512, 256);
    var ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 256);
    ctx.strokeStyle = 'rgba(238, 228, 206, 0.5)';
    ctx.lineWidth = 2;
    roundRect(ctx, 8, 8, 496, 240, 14);
    ctx.stroke();

    ctx.fillStyle = 'rgba(240, 230, 208, 0.86)';
    ctx.font = '600 58px "Times New Roman", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('GASOLINE', 256, 98);

    ctx.font = '500 28px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(240, 230, 208, 0.62)';
    spaced(ctx, '汽油 · 取样样品', 162, 146, 3);

    ctx.font = '400 18px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(240, 230, 208, 0.36)';
    ctx.fillText('取样样品 · 视觉示意', 256, 204);

    return textureFrom(c, { color: true, anisotropy: 8 });
  }

  function yarnTexture() {
    var c = canvas(256, 256);
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#d8d2c4';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(255, 252, 243, 0.65)';
    ctx.lineWidth = 3;
    for (var i = -256; i < 512; i += 16) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 256, 256);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(120, 115, 104, 0.18)';
    ctx.lineWidth = 1;
    for (var j = -256; j < 512; j += 16) {
      ctx.beginPath();
      ctx.moveTo(j, 256);
      ctx.lineTo(j + 256, 0);
      ctx.stroke();
    }
    return textureFrom(c, { color: true, repeat: [3, 2], anisotropy: 8 });
  }

  function fabricTexture() {
    var c = canvas(128, 128);
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#e5dfd2';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    for (var i = 0; i < 128; i += 4) {
      ctx.beginPath();
      ctx.moveTo(i, 0); ctx.lineTo(i, 128);
      ctx.moveTo(0, i); ctx.lineTo(128, i);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(120, 112, 96, 0.16)';
    for (var j = 2; j < 128; j += 4) {
      ctx.beginPath();
      ctx.moveTo(j, 0); ctx.lineTo(j, 128);
      ctx.moveTo(0, j); ctx.lineTo(128, j);
      ctx.stroke();
    }
    return textureFrom(c, { color: true, repeat: [4, 4], anisotropy: 4 });
  }

  function createLibrary(renderer) {
    var maxAniso = renderer && renderer.capabilities ? renderer.capabilities.getMaxAnisotropy() : 4;

    var noise = textureFrom(buildNoise(256, 105));
    noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
    noise.repeat.set(4, 4);

    var noiseSoft = textureFrom(buildNoise(256, 46));
    noiseSoft.wrapS = noiseSoft.wrapT = THREE.RepeatWrapping;
    noiseSoft.repeat.set(3, 3);

    var shadowTex = radialAlpha(256, [
      [0, 'rgba(0,0,0,0.82)'],
      [0.52, 'rgba(0,0,0,0.42)'],
      [0.78, 'rgba(0,0,0,0.12)'],
      [1, 'rgba(0,0,0,0)']
    ], false);

    var poolTex = radialAlpha(256, [
      [0, 'rgba(255,255,255,0.85)'],
      [0.45, 'rgba(255,255,255,0.22)'],
      [1, 'rgba(255,255,255,0)']
    ], false);

    var plaqueTex = {};
    var gaugeTex = gaugeTexture();
    var cryoTex = cryoLabelTexture();
    var lpgTex = lpgLabelTexture();
    var gasTex = gasolineLabelTexture();
    var yarnTex = yarnTexture();
    var fabricTex = fabricTexture();

    var lib = {
      renderer: renderer,
      maxAniso: maxAniso,
      textures: {
        noise: noise,
        noiseSoft: noiseSoft,
        shadow: shadowTex,
        pool: poolTex,
        gauge: gaugeTex,
        cryo: cryoTex,
        lpg: lpgTex,
        gasoline: gasTex,
        yarn: yarnTex,
        fabric: fabricTex,
        plaque: plaqueTex
      },
      materials: {},
      geometries: {}
    };

    function plaqueFor(exhibit, product, category) {
      if (!plaqueTex[exhibit.productId]) {
        plaqueTex[exhibit.productId] = plaqueTexture(exhibit, product, category);
      }
      return plaqueTex[exhibit.productId];
    }

    lib.plaqueFor = plaqueFor;

    var M = lib.materials;
    M.plinth = new THREE.MeshStandardMaterial({ color: PLINTH, roughness: 0.58, metalness: 0.22 });
    M.plinthSide = new THREE.MeshStandardMaterial({ color: '#101416', roughness: 0.66, metalness: 0.18 });
    M.plinthTop = new THREE.MeshStandardMaterial({ color: '#23292d', roughness: 0.44, metalness: 0.28 });
    M.plinthInset = new THREE.MeshStandardMaterial({ color: '#0b0e10', roughness: 0.82, metalness: 0.1 });
    M.brass = new THREE.MeshStandardMaterial({ color: BRASS, roughness: 0.3, metalness: 0.92 });
    M.brassDark = new THREE.MeshStandardMaterial({ color: '#7d633d', roughness: 0.42, metalness: 0.82 });
    M.plaque = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.42,
      metalness: 0.12,
      map: null
    });
    M.steel = new THREE.MeshStandardMaterial({ color: '#8a96a0', roughness: 0.3, metalness: 0.82 });
    M.steelSoft = new THREE.MeshStandardMaterial({ color: '#9aa4ab', roughness: 0.44, metalness: 0.68 });
    M.steelDark = new THREE.MeshStandardMaterial({ color: '#3c464c', roughness: 0.42, metalness: 0.74 });
    M.galvanized = new THREE.MeshStandardMaterial({ color: '#aeb8bc', roughness: 0.5, metalness: 0.55 });
    M.iron = new THREE.MeshStandardMaterial({ color: '#2b3033', roughness: 0.62, metalness: 0.52 });
    M.rubber = new THREE.MeshStandardMaterial({ color: '#111315', roughness: 0.92, metalness: 0.05 });
    M.glass = new THREE.MeshPhysicalMaterial({
      color: 0xf2f5f4,
      roughness: 0.045,
      metalness: 0,
      transmission: 0.94,
      thickness: 0.28,
      ior: 1.5,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    M.glassRim = new THREE.MeshPhysicalMaterial({
      color: 0xdfe8e6,
      roughness: 0.12,
      metalness: 0,
      transmission: 0.6,
      thickness: 0.4,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    M.gasoline = new THREE.MeshPhysicalMaterial({
      color: 0x8d4a10,
      roughness: 0.16,
      metalness: 0.02,
      transmission: 0.36,
      thickness: 0.55,
      attenuationColor: new THREE.Color(0x6b2c04),
      attenuationDistance: 0.7,
      transparent: true,
      opacity: 0.94
    });
    M.gasolineSurface = new THREE.MeshPhysicalMaterial({
      color: 0xb8742b,
      roughness: 0.06,
      metalness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      transmission: 0.18,
      transparent: true,
      opacity: 0.9
    });
    M.asphalt = new THREE.MeshPhysicalMaterial({
      color: 0x0b0a0a,
      roughness: 0.24,
      metalness: 0.06,
      clearcoat: 1,
      clearcoatRoughness: 0.16,
      bumpMap: noise,
      bumpScale: 0.02,
      flatShading: false
    });
    M.asphaltFlow = new THREE.MeshPhysicalMaterial({
      color: 0x080707,
      roughness: 0.12,
      metalness: 0.04,
      clearcoat: 1,
      clearcoatRoughness: 0.08
    });
    M.wax = new THREE.MeshPhysicalMaterial({
      color: 0xf0e4c8,
      roughness: 0.34,
      metalness: 0,
      transmission: 0.3,
      thickness: 0.7,
      ior: 1.44,
      clearcoat: 0.5,
      clearcoatRoughness: 0.28,
      bumpMap: noiseSoft,
      bumpScale: 0.012
    });
    M.waxEdge = new THREE.MeshPhysicalMaterial({
      color: 0xf6ecd6,
      roughness: 0.28,
      metalness: 0,
      transmission: 0.22,
      thickness: 0.5,
      clearcoat: 0.6
    });
    M.coke = new THREE.MeshStandardMaterial({
      color: 0x1a1d1e,
      roughness: 0.92,
      metalness: 0.2,
      bumpMap: noise,
      bumpScale: 0.045,
      flatShading: true
    });
    M.cokeSheen = new THREE.MeshStandardMaterial({
      color: 0x25292a,
      roughness: 0.5,
      metalness: 0.5,
      flatShading: true
    });
    M.carbon = new THREE.MeshStandardMaterial({ color: 0x23272a, roughness: 0.34, metalness: 0.32 });
    M.hydrogen = new THREE.MeshStandardMaterial({ color: 0xe8e1d2, roughness: 0.38, metalness: 0.02 });
    M.bond = new THREE.MeshStandardMaterial({ color: 0xb9b2a2, roughness: 0.36, metalness: 0.38 });
    M.cryo = new THREE.MeshStandardMaterial({ color: 0xa8b2b8, roughness: 0.24, metalness: 0.86 });
    M.cryoBand = new THREE.MeshStandardMaterial({ color: 0x6f8fa0, roughness: 0.36, metalness: 0.55 });
    M.petFlake = new THREE.MeshPhysicalMaterial({
      color: 0xece6d8,
      roughness: 0.3,
      metalness: 0,
      transmission: 0.16,
      thickness: 0.3,
      clearcoat: 0.5
    });
    M.yarn = new THREE.MeshStandardMaterial({ color: 0xefe9dc, roughness: 0.72, metalness: 0.02, map: yarnTex });
    M.yarnFine = new THREE.MeshStandardMaterial({ color: 0xe6dfcf, roughness: 0.8, metalness: 0 });
    M.fabric = new THREE.MeshStandardMaterial({ color: 0xe8e1d2, roughness: 0.86, metalness: 0, map: fabricTex, side: THREE.DoubleSide });
    M.spool = new THREE.MeshStandardMaterial({ color: 0xb9b3a6, roughness: 0.48, metalness: 0.12 });
    M.floor = new THREE.MeshStandardMaterial({ color: 0x0b0f13, roughness: 0.72, metalness: 0.08 });
    M.wall = new THREE.MeshStandardMaterial({ color: 0x090c0f, roughness: 0.94, metalness: 0.02 });
    M.platform = new THREE.MeshStandardMaterial({ color: 0x11171b, roughness: 0.66, metalness: 0.08 });
    M.platformEdge = new THREE.MeshStandardMaterial({ color: 0x2a3135, roughness: 0.4, metalness: 0.4 });
    M.ring = new THREE.MeshBasicMaterial({ color: 0xc98a52, transparent: true, opacity: 0.5, side: THREE.DoubleSide });
    M.pool = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false });
    M.shadow = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.72, depthWrite: false });
    M.floorRing = new THREE.MeshBasicMaterial({ color: 0x2b3236, transparent: true, opacity: 0.32, side: THREE.DoubleSide });
    M.dust = new THREE.PointsMaterial({ color: 0xd6b98c, size: 0.018, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });

    var G = lib.geometries;
    G.box = new THREE.BoxGeometry(1, 1, 1);
    G.cyl = new THREE.CylinderGeometry(1, 1, 1, 48, 1, false);
    G.cylOpen = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true);
    G.sphere = new THREE.SphereGeometry(1, 40, 28);
    G.sphereLow = new THREE.SphereGeometry(1, 20, 14);
    G.plane = new THREE.PlaneGeometry(1, 1);
    G.planeDown = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    G.torus = new THREE.TorusGeometry(1, 0.03, 10, 80);

    function cached(key, build) {
      if (!G[key]) G[key] = build();
      return G[key];
    }

    function roundedBoxGeometry(w, h, d, r) {
      var key = 'rb_' + [w, h, d, r].join('_');
      return cached(key, function () {
        var shape = new THREE.Shape();
        var x = -w / 2 + r;
        var y = -h / 2 + r;
        var ww = w - r * 2;
        var hh = h - r * 2;
        shape.moveTo(x, y);
        shape.lineTo(x + ww, y);
        shape.quadraticCurveTo(x + ww + r, y, x + ww + r, y + r);
        shape.lineTo(x + ww + r, y + hh);
        shape.quadraticCurveTo(x + ww + r, y + hh + r, x + ww, y + hh + r);
        shape.lineTo(x, y + hh + r);
        shape.quadraticCurveTo(x - r, y + hh + r, x - r, y + hh);
        shape.lineTo(x - r, y + r);
        shape.quadraticCurveTo(x - r, y, x, y);
        var geo = new THREE.ExtrudeGeometry(shape, {
          depth: d,
          bevelEnabled: true,
          bevelSegments: 2,
          bevelSize: Math.max(0.001, r * 0.55),
          bevelThickness: Math.max(0.001, r * 0.55),
          curveSegments: 5,
          steps: 1
        });
        geo.translate(0, 0, -d / 2);
        geo.computeVertexNormals();
        return geo;
      });
    }

    lib.roundedBox = roundedBoxGeometry;

    function lathe(profile, segments) {
      var pts = profile.map(function (p) { return new THREE.Vector2(p[0], p[1]); });
      return new THREE.LatheGeometry(pts, segments || 48);
    }
    lib.lathe = lathe;

    function tube(points, radius, tubular) {
      var curve = new THREE.CatmullRomCurve3(points.map(function (p) { return new THREE.Vector3(p[0], p[1], p[2]); }));
      return new THREE.TubeGeometry(curve, tubular || 40, radius, 8, false);
    }
    lib.tube = tube;

    lib.poolMaterial = function (color) {
      return new THREE.MeshBasicMaterial({
        map: poolTex,
        color: color || 0xc98a52,
        transparent: true,
        opacity: 0.035,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
    };

    lib.plaqueMaterial = function (exhibit, product, category) {
      var tex = plaqueFor(exhibit, product, category);
      var m = M.plaque.clone();
      m.map = tex;
      m.needsUpdate = true;
      return m;
    };

    lib.dispose = function () {
      Object.keys(M).forEach(function (k) {
        var m = M[k];
        if (m && m.map && m.map.dispose) { /* shared map disposed below */ }
        if (m && m.dispose) m.dispose();
      });
      Object.keys(G).forEach(function (k) {
        if (G[k] && G[k].dispose) G[k].dispose();
      });
      Object.keys(lib.textures).forEach(function (k) {
        var t = lib.textures[k];
        if (t && t.dispose) t.dispose();
      });
      Object.keys(plaqueTex).forEach(function (k) {
        if (plaqueTex[k] && plaqueTex[k].dispose) plaqueTex[k].dispose();
      });
    };

    return lib;
  }

  global.PVLib = {
    createLibrary: createLibrary,
    create: createLibrary,
    plaqueTexture: plaqueTexture,
    gaugeTexture: gaugeTexture,
    textureFrom: textureFrom,
    canvas: canvas,
    roundRect: roundRect,
    spaced: spaced
  };
})(window);

/* 七个石油产品展品的程序化模型。
 * 设计原则：
 *   - 只用轻量几何与共享材质库；单件 1k–10k 三角形量级；
 *   - 不模拟真实流体/物理，液体用内胆+液面；沥青流挂用管状曲线；
 *   - 每个 builder 返回 { group, height }，失败由 hall 回退，不影响其他展品。
 */
(function (global) {
  'use strict';

  var THREE = global.THREE;

  function mesh(parent, geometry, material, x, y, z) {
    var m = new THREE.Mesh(geometry, material);
    m.position.set(x || 0, y || 0, z || 0);
    parent.add(m);
    return m;
  }

  function cylinder(parent, rTop, rBottom, h, mat, x, y, z, seg) {
    var geo = new THREE.CylinderGeometry(rTop, rBottom, h, seg || 32, 1, false);
    return mesh(parent, geo, mat, x, y, z);
  }

  function sphere(parent, r, mat, x, y, z, low) {
    var geo = new THREE.SphereGeometry(r, low ? 20 : 40, low ? 14 : 28);
    return mesh(parent, geo, mat, x, y, z);
  }

  function box(parent, w, h, d, mat, x, y, z) {
    var m = mesh(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
    return m;
  }

  function decal(parent, texture, w, h, x, y, z, opts) {
    opts = opts || {};
    var geo = new THREE.PlaneGeometry(w, h);
    var mat = new THREE.MeshStandardMaterial({
      map: texture,
      transparent: true,
      roughness: opts.roughness == null ? 0.52 : opts.roughness,
      metalness: opts.metalness == null ? 0.08 : opts.metalness,
      emissive: opts.emissive || 0x000000,
      emissiveIntensity: opts.emissiveIntensity == null ? 0 : opts.emissiveIntensity,
      depthWrite: false,
      alphaTest: 0.02,
      side: opts.side || THREE.FrontSide
    });
    var m = mesh(parent, geo, mat, x, y, z);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rz) m.rotation.z = opts.rz;
    m.renderOrder = 2;
    return m;
  }

  function dome(parent, radius, top, mat, y) {
    var geo = new THREE.SphereGeometry(radius, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    var m = mesh(parent, geo, mat, 0, y || 0, 0);
    if (!top) m.rotation.x = Math.PI;
    return m;
  }

  /* 把球体顶点按确定性噪声压扁/扰动，得到不规则块体（不依赖随机库）。 */
  function rockGeometry(radius, detail, seed, flatten) {
    var geo = new THREE.IcosahedronGeometry(radius, detail);
    var pos = geo.attributes.position;
    var v = new THREE.Vector3();
    for (var i = 0; i < pos.count; i += 1) {
      v.fromBufferAttribute(pos, i);
      var n = Math.sin(v.x * 9.1 + seed) * Math.cos(v.y * 7.7 - seed) * Math.sin(v.z * 8.3 + seed * 1.7);
      var n2 = Math.sin(v.x * 21.3 - seed * 2) * Math.cos(v.z * 19.1 + seed);
      var f = 1 + n * 0.13 + n2 * 0.045;
      v.multiplyScalar(f);
      v.y *= flatten == null ? 0.78 : flatten;
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function curveTube(points, radius, mat, parent) {
    var curve = new THREE.CatmullRomCurve3(points.map(function (p) { return new THREE.Vector3(p[0], p[1], p[2]); }));
    var geo = new THREE.TubeGeometry(curve, 36, radius, 8, false);
    return mesh(parent, geo, mat, 0, 0, 0);
  }

  var builders = {};

  builders.gasoline = function (lib) {
    var M = lib.materials;
    var g = new THREE.Group();

    /* 深色取样托盘 */
    cylinder(g, 0.34, 0.36, 0.035, M.iron, 0, 0.018, 0, 48);
    cylinder(g, 0.30, 0.31, 0.012, M.brassDark, 0, 0.04, 0, 48);

    /* 罐体：车削玻璃，厚底、收颈、翻边 */
    var jarProfile = [
      [0.000, 0.05],
      [0.250, 0.05],
      [0.268, 0.08],
      [0.268, 0.60],
      [0.250, 0.66],
      [0.205, 0.70],
      [0.120, 0.735],
      [0.105, 0.80],
      [0.118, 0.815],
      [0.118, 0.835],
      [0.098, 0.842],
      [0.094, 0.79],
      [0.098, 0.74],
      [0.185, 0.705],
      [0.235, 0.665],
      [0.246, 0.60],
      [0.246, 0.09],
      [0.225, 0.062],
      [0.000, 0.062]
    ];
    var jarGeo = lib.lathe(jarProfile, 56);
    var jar = mesh(g, jarGeo, M.glass, 0, 0.045, 0);
    jar.renderOrder = 1;

    /* 琥珀色液体：内胆 + 液面 */
    var liquidProfile = [
      [0.000, 0.075],
      [0.226, 0.075],
      [0.238, 0.10],
      [0.238, 0.57],
      [0.205, 0.605],
      [0.000, 0.61]
    ];
    var liquid = mesh(g, lib.lathe(liquidProfile, 48), M.gasoline, 0, 0.045, 0);
    liquid.renderOrder = 2;
    var surface = mesh(g, new THREE.CircleGeometry(0.218, 48), M.gasolineSurface, 0, 0.655, 0);
    surface.rotation.x = -Math.PI / 2;
    surface.renderOrder = 3;

    /* 玻璃高光条 */
    var highlight = mesh(g, new THREE.PlaneGeometry(0.026, 0.46), new THREE.MeshBasicMaterial({
      color: 0xfff3df,
      transparent: true,
      opacity: 0.16,
      depthWrite: false
    }), 0.205, 0.39, 0.145);
    highlight.rotation.y = -0.55;
    highlight.renderOrder = 4;

    /* 深色瓶盖与取样标签 */
    cylinder(g, 0.108, 0.11, 0.055, M.iron, 0, 0.86, 0, 40);
    cylinder(g, 0.095, 0.095, 0.008, M.steelDark, 0, 0.892, 0, 40);
    decal(g, lib.textures.gasoline, 0.24, 0.12, 0, 0.42, 0.246);
    /* 标签贴在弧面上时，略微前移以避免与玻璃穿插 */
    g.children[g.children.length - 1].position.z = 0.252;

    return { group: g, height: 0.95, radius: 0.4 };
  };

  builders.lpg = function (lib) {
    var M = lib.materials;
    var g = new THREE.Group();

    /* 底座圈 */
    cylinder(g, 0.335, 0.35, 0.09, M.steelDark, 0, 0.045, 0, 48);
    cylinder(g, 0.30, 0.32, 0.055, M.iron, 0, 0.10, 0, 48);

    /* 瓶身：直筒 + 上下封头 */
    cylinder(g, 0.315, 0.315, 0.78, M.steel, 0, 0.51, 0, 56);
    dome(g, 0.315, true, M.steel, 0.90);
    dome(g, 0.315, false, M.steel, 0.12);

    /* 焊缝与腰箍 */
    var seamMat = M.galvanized;
    var seam = new THREE.Mesh(new THREE.TorusGeometry(0.317, 0.006, 8, 56), seamMat);
    seam.rotation.x = Math.PI / 2;
    seam.position.y = 0.80;
    g.add(seam);
    var seam2 = seam.clone();
    seam2.position.y = 0.24;
    g.add(seam2);

    /* 护圈：三根立柱 + 顶部环 */
    for (var i = 0; i < 3; i += 1) {
      var a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      var post = cylinder(g, 0.015, 0.017, 0.27, M.steelDark, Math.cos(a) * 0.17, 1.03, Math.sin(a) * 0.17, 10);
      post.rotation.z = Math.cos(a) * 0.1;
      post.rotation.x = -Math.sin(a) * 0.1;
    }
    var collar = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.018, 10, 40), M.steelDark);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.16;
    g.add(collar);
    cylinder(g, 0.195, 0.195, 0.018, M.steelSoft, 0, 1.16, 0, 40);

    /* 阀门：黄铜阀体 + 手轮 */
    cylinder(g, 0.058, 0.07, 0.09, M.brass, 0, 1.005, 0, 24);
    cylinder(g, 0.035, 0.04, 0.12, M.brassDark, 0, 1.075, 0, 18);
    var wheel = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.012, 8, 24), M.brass);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.y = 1.14;
    g.add(wheel);
    for (var s = 0; s < 3; s += 1) {
      var bar = box(g, 0.14, 0.008, 0.014, M.brass, 0, 1.14, 0);
      bar.rotation.y = (s / 3) * Math.PI;
    }
    cylinder(g, 0.022, 0.022, 0.025, M.iron, 0, 1.155, 0, 16);

    /* 压力表：短管 + 表盘 */
    var pipe = cylinder(g, 0.018, 0.018, 0.16, M.brassDark, 0.10, 1.03, 0.10, 12);
    pipe.rotation.z = -Math.PI / 2.6;
    pipe.rotation.x = Math.PI / 5;
    var gaugeBody = cylinder(g, 0.082, 0.082, 0.035, M.steelSoft, 0.185, 1.02, 0.17, 32);
    gaugeBody.rotation.x = Math.PI / 2;
    gaugeBody.rotation.z = 0.32;
    var gauge = decal(g, lib.textures.gauge, 0.148, 0.148, 0.196, 1.02, 0.194, {
      roughness: 0.38,
      metalness: 0.05
    });
    gauge.rotation.x = 0;
    gauge.rotation.y = 0.0;
    gauge.rotation.z = -0.32;
    var gaugeRim = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.007, 8, 32), M.brass);
    gaugeRim.position.set(0.196, 1.02, 0.19);
    g.add(gaugeRim);

    /* 铭牌 + 危险标识 */
    decal(g, lib.textures.lpg, 0.42, 0.42, 0, 0.60, 0.318, {
      roughness: 0.62,
      metalness: 0.04
    });
    /* 弧形瓶身让铭牌略微倾斜贴向观察者 */
    g.children[g.children.length - 1].rotation.x = -0.02;

    /* 提手 */
    var handle = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.012, 8, 28, Math.PI), M.steelDark);
    handle.position.set(0, 1.205, 0);
    handle.rotation.z = 0;
    g.add(handle);

    return { group: g, height: 1.24, radius: 0.38 };
  };

  builders.asphalt = function (lib) {
    var M = lib.materials;
    var g = new THREE.Group();

    /* 金属浅盘 */
    cylinder(g, 0.43, 0.45, 0.035, M.steelDark, 0, 0.018, 0, 56);
    cylinder(g, 0.41, 0.42, 0.018, M.iron, 0, 0.042, 0, 56);
    var rim = new THREE.Mesh(new THREE.TorusGeometry(0.425, 0.014, 8, 56), M.steelSoft);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.055;
    g.add(rim);

    /* 主样块：压扁的不规则块体 */
    var mainGeo = rockGeometry(0.34, 3, 4.2, 0.52);
    var main = mesh(g, mainGeo, M.asphalt, 0, 0.26, 0);
    main.scale.set(1.08, 1, 0.86);
    main.rotation.y = 0.5;

    /* 次样块 + 黏连的小块 */
    var small = mesh(g, rockGeometry(0.15, 2, 1.7, 0.62), M.asphaltFlow, 0.24, 0.185, 0.16);
    small.rotation.y = -0.4;
    var pebble = mesh(g, rockGeometry(0.07, 1, 3.1, 0.7), M.asphaltFlow, -0.24, 0.11, 0.21);

    /* 流挂：从块体边缘垂到盘面，其中一条越过盘沿 */
    curveTube([
      [0.20, 0.28, 0.12],
      [0.30, 0.22, 0.20],
      [0.37, 0.15, 0.24],
      [0.42, 0.085, 0.25],
      [0.48, 0.072, 0.25]
    ], 0.024, M.asphaltFlow, g);
    curveTube([
      [-0.16, 0.22, 0.19],
      [-0.24, 0.15, 0.27],
      [-0.28, 0.095, 0.31]
    ], 0.017, M.asphaltFlow, g);
    curveTube([
      [0.05, 0.22, 0.24],
      [0.08, 0.12, 0.34],
      [0.09, 0.08, 0.39]
    ], 0.013, M.asphaltFlow, g);

    /* 盘面上的小片流延 */
    var pool = mesh(g, rockGeometry(0.15, 2, 8.2, 0.12), M.asphaltFlow, 0.22, 0.062, 0.22);
    pool.scale.set(1.1, 0.4, 0.8);

    /* 表面反光的小凸起 */
    var gloss = mesh(g, rockGeometry(0.08, 1, 6.4, 0.4), M.asphaltFlow, -0.05, 0.385, -0.03);

    return { group: g, height: 0.48, radius: 0.5 };
  };

  builders.wax = function (lib) {
    var M = lib.materials;
    var g = new THREE.Group();

    /* 木/石托盘 */
    cylinder(g, 0.38, 0.40, 0.028, M.iron, 0, 0.014, 0, 48);
    cylinder(g, 0.36, 0.37, 0.012, M.plinthTop, 0, 0.033, 0, 48);

    /* 三块叠放的蜡块 */
    var b1 = mesh(g, lib.roundedBox(0.52, 0.15, 0.34, 0.035), M.wax, -0.04, 0.115, 0);
    b1.rotation.y = -0.10;
    var b2 = mesh(g, lib.roundedBox(0.44, 0.13, 0.30, 0.03), M.wax, 0.045, 0.255, -0.015);
    b2.rotation.y = 0.12;
    b2.rotation.x = 0.02;
    var b3 = mesh(g, lib.roundedBox(0.30, 0.10, 0.24, 0.025), M.waxEdge, -0.01, 0.37, 0.02);
    b3.rotation.y = 0.24;

    /* 切片：一片斜靠在块体旁，一片平放 */
    var slice = mesh(g, lib.roundedBox(0.26, 0.018, 0.19, 0.008), M.waxEdge, 0.30, 0.16, 0.10);
    slice.rotation.z = -0.42;
    slice.rotation.y = 0.5;
    var slice2 = mesh(g, lib.roundedBox(0.22, 0.014, 0.16, 0.006), M.waxEdge, -0.30, 0.052, 0.16);
    slice2.rotation.y = -0.28;

    /* 蜡粒 */
    var grainGeo = new THREE.IcosahedronGeometry(0.03, 1);
    for (var i = 0; i < 9; i += 1) {
      var a = i * 2.399;
      var rr = 0.10 + (i % 3) * 0.055;
      var s = 0.85 + (i % 4) * 0.16;
      var gr = mesh(g, grainGeo, M.waxEdge, Math.cos(a) * rr + 0.24, 0.052, Math.sin(a) * rr + 0.12);
      gr.scale.setScalar(s);
      gr.rotation.set(i, i * 0.7, 0);
    }

    /* 蜡块棱边的一点高光，强化半透明感 */
    var inner = mesh(g, lib.roundedBox(0.40, 0.09, 0.24, 0.02), new THREE.MeshPhysicalMaterial({
      color: 0xfff6e4,
      roughness: 0.42,
      transmission: 0.45,
      thickness: 0.25,
      transparent: true,
      opacity: 0.45
    }), -0.02, 0.20, 0.06);
    inner.rotation.y = -0.06;

    return { group: g, height: 0.48, radius: 0.48 };
  };

  builders.coke = function (lib) {
    var M = lib.materials;
    var g = new THREE.Group();

    /* 生锈的浅钢盘 */
    cylinder(g, 0.40, 0.42, 0.03, M.steelDark, 0, 0.015, 0, 48);
    var rim = new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.012, 8, 48), M.iron);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.04;
    g.add(rim);

    /* 主焦块 */
    var rock = mesh(g, rockGeometry(0.36, 3, 2.3, 0.82), M.coke, -0.03, 0.30, 0);
    rock.scale.set(1.08, 0.92, 0.94);
    rock.rotation.set(0.2, 0.7, -0.1);

    /* 两块碎焦 */
    var r2 = mesh(g, rockGeometry(0.16, 2, 5.1, 0.72), M.coke, 0.27, 0.15, 0.16);
    r2.rotation.set(0.4, 1.2, 0.1);
    var r3 = mesh(g, rockGeometry(0.10, 1, 8.4, 0.68), M.cokeSheen, -0.27, 0.09, 0.20);
    r3.rotation.set(0.9, 0.4, 0.5);

    /* 孔洞：贴在主块表面的深色圆片（视觉气孔，不改变几何） */
    var poreMat = new THREE.MeshBasicMaterial({ color: 0x050607, transparent: true, opacity: 0.92, depthWrite: false });
    var pores = [
      [-0.12, 0.47, 0.30, 0.055],
      [0.14, 0.40, 0.32, 0.042],
      [0.23, 0.30, 0.24, 0.033],
      [-0.24, 0.31, 0.21, 0.026],
      [0.02, 0.55, 0.17, 0.024],
      [-0.05, 0.26, 0.34, 0.02],
      [0.30, 0.22, 0.05, 0.02]
    ];
    pores.forEach(function (p, i) {
      var c = mesh(g, new THREE.CircleGeometry(p[3], 16), poreMat, p[0], p[1], p[2]);
      c.lookAt(0, p[1], 0.9);
      c.rotateY(0.4 * (i % 2 ? 1 : -1));
    });

    /* 金属光泽的小面，表现焦块断口 */
    var sheen = mesh(g, rockGeometry(0.09, 1, 6.6, 0.5), M.cokeSheen, -0.20, 0.38, 0.18);
    sheen.scale.set(1, 0.35, 0.7);

    return { group: g, height: 0.60, radius: 0.46 };
  };

  builders.ethylene = function (lib) {
    var M = lib.materials;
    var g = new THREE.Group();

    /* 低温储存容器：立式杜瓦罐 */
    var tank = new THREE.Group();
    tank.position.set(-0.34, 0.20, 0.0);
    g.add(tank);
    cylinder(tank, 0.20, 0.20, 0.48, M.cryo, 0, 0.26, 0, 48);
    dome(tank, 0.20, true, M.cryo, 0.50);
    dome(tank, 0.20, false, M.cryo, 0.02);
    cylinder(tank, 0.215, 0.215, 0.055, M.cryoBand, 0, 0.22, 0, 48);
    cylinder(tank, 0.16, 0.17, 0.04, M.steelDark, 0, 0.02, 0, 48);
    cylinder(tank, 0.03, 0.03, 0.09, M.brass, 0.09, 0.57, 0.09, 16);
    var vwheel = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 8, 20), M.brass);
    vwheel.rotation.x = Math.PI / 2;
    vwheel.position.set(0.09, 0.63, 0.09);
    tank.add(vwheel);
    var tankLabel = decal(tank, lib.textures.cryo, 0.28, 0.14, 0, 0.30, 0.202, {
      roughness: 0.5,
      metalness: 0.12
    });
    tankLabel.renderOrder = 3;

    /* 分子模型支架 */
    cylinder(g, 0.11, 0.13, 0.03, M.iron, 0.30, 0.015, 0, 32);
    cylinder(g, 0.012, 0.012, 0.52, M.brass, 0.30, 0.28, 0, 10);
    cylinder(g, 0.045, 0.045, 0.018, M.brass, 0.30, 0.55, 0, 20);

    /* 乙烯球棍模型：平面 C=C，四个 C–H */
    var mol = new THREE.Group();
    mol.position.set(0.30, 0.86, 0);
    mol.rotation.y = -0.28;
    g.add(mol);
    var carbonGeo = new THREE.SphereGeometry(0.085, 24, 18);
    var c1 = mesh(mol, carbonGeo, M.carbon, -0.135, 0, 0);
    var c2 = mesh(mol, carbonGeo, M.carbon, 0.135, 0, 0);

    function bondBetween(a, b, radius, mat, offsetY) {
      var av = new THREE.Vector3(a[0], a[1] + (offsetY || 0), a[2]);
      var bv = new THREE.Vector3(b[0], b[1] + (offsetY || 0), b[2]);
      var dir = new THREE.Vector3().subVectors(bv, av);
      var len = dir.length();
      var geo = new THREE.CylinderGeometry(radius, radius, len, 10);
      var m = new THREE.Mesh(geo, mat);
      m.position.copy(av).addScaledVector(dir, 0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      mol.add(m);
      return m;
    }

    /* 双键：两根平行短棒 */
    bondBetween([-0.06, 0.025, 0], [0.06, 0.025, 0], 0.016, M.bond);
    bondBetween([-0.06, -0.025, 0], [0.06, -0.025, 0], 0.016, M.bond);

    var hPos = [
      [-0.30, 0.245, 0],
      [-0.30, -0.245, 0],
      [0.30, 0.245, 0],
      [0.30, -0.245, 0]
    ];
    hPos.forEach(function (h) {
      var c = h[0] < 0 ? [-0.135, 0, 0] : [0.135, 0, 0];
      bondBetween(c, h, 0.014, M.bond);
      var hs = mesh(mol, new THREE.SphereGeometry(0.052, 20, 14), M.hydrogen, h[0], h[1], h[2]);
    });

    /* 分子下方的柔和反光 */
    var glow = mesh(g, new THREE.PlaneGeometry(0.6, 0.25), new THREE.MeshBasicMaterial({
      map: lib.textures.pool,
      color: 0x9fb6c4,
      transparent: true,
      opacity: 0.10,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }), 0.30, 0.70, 0.02);
    glow.rotation.x = -Math.PI / 2;

    return { group: g, height: 1.10, radius: 0.46 };
  };

  builders.fiber = function (lib) {
    var M = lib.materials;
    var g = new THREE.Group();

    /* 长丝线轴：下法兰 + 纱卷 + 上法兰 */
    var spool = new THREE.Group();
    spool.position.set(-0.24, 0.0, -0.02);
    g.add(spool);
    cylinder(spool, 0.19, 0.20, 0.035, M.spool, 0, 0.055, 0, 40);
    cylinder(spool, 0.125, 0.125, 0.40, M.yarn, 0, 0.275, 0, 40);
    var wound = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.36, 40, 1, false), M.yarn);
    wound.position.y = 0.275;
    spool.add(wound);
    cylinder(spool, 0.19, 0.18, 0.032, M.spool, 0, 0.485, 0, 40);
    cylinder(spool, 0.035, 0.035, 0.58, M.steelSoft, 0, 0.29, 0, 16);
    cylinder(spool, 0.05, 0.05, 0.06, M.brass, 0, 0.59, 0, 20);

    /* 纤维束：从线轴顶部引出，经过导丝环，落到织物上方 */
    var guide = new THREE.Group();
    guide.position.set(0.10, 0.64, 0.05);
    g.add(guide);
    var ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.008, 8, 24), M.brass);
    ring.position.set(0, 0, 0);
    guide.add(ring);

    var strandMat = M.yarnFine;
    for (var i = 0; i < 7; i += 1) {
      var off = (i - 3) * 0.011;
      curveTube([
        [-0.10 + off, 0.60, 0.02],
        [-0.02 + off, 0.64, 0.055],
        [0.10 + off * 0.4, 0.62, 0.07],
        [0.24 + off * 0.2, 0.52, 0.09],
        [0.33 + off * 0.1, 0.36, 0.12]
      ], 0.004, strandMat, g);
    }

    /* 织物样片：轻微波浪的平面 + 细框 */
    var fabricGeo = new THREE.PlaneGeometry(0.46, 0.42, 16, 14);
    var pos = fabricGeo.attributes.position;
    for (var k = 0; k < pos.count; k += 1) {
      var x = pos.getX(k);
      var y = pos.getY(k);
      pos.setZ(k, Math.sin(x * 18) * 0.012 + Math.cos(y * 12) * 0.006);
    }
    fabricGeo.computeVertexNormals();
    var fabric = mesh(g, fabricGeo, M.fabric, 0.36, 0.40, 0.14);
    fabric.rotation.set(-0.12, -0.36, 0.06);

    /* 织物框 */
    var frameMat = M.brassDark;
    box(g, 0.50, 0.014, 0.014, frameMat, 0.36, 0.63, 0.10).rotation.y = -0.36;
    box(g, 0.50, 0.014, 0.014, frameMat, 0.36, 0.17, 0.10).rotation.y = -0.36;
    box(g, 0.014, 0.47, 0.014, frameMat, 0.13, 0.40, 0.15).rotation.y = -0.36;
    box(g, 0.014, 0.47, 0.014, frameMat, 0.59, 0.40, 0.15).rotation.y = -0.36;

    /* 底部散落的 PET 切片 */
    var flakeGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.008, 10);
    for (var f = 0; f < 6; f += 1) {
      var fl = mesh(g, flakeGeo, M.petFlake, 0.02 + (f % 3) * 0.06, 0.015, 0.26 + (f % 2) * 0.05);
      fl.rotation.set(0.1 * f, f * 0.9, 0.2 * f);
    }

    return { group: g, height: 0.70, radius: 0.48 };
  };

  function buildFallback(lib) {
    var M = lib.materials;
    var g = new THREE.Group();
    cylinder(g, 0.12, 0.16, 0.4, M.steelSoft, 0, 0.22, 0, 6);
    var top = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), M.brass);
    top.position.y = 0.5;
    g.add(top);
    return { group: g, height: 0.6, radius: 0.3, fallback: true };
  }

  function build(modelKey, lib) {
    var fn = builders[modelKey];
    if (!fn) return buildFallback(lib);
    try {
      var out = fn(lib);
      out.group.name = 'product-' + modelKey;
      return out;
    } catch (err) {
      if (global.console) console.error('[atlas] 模型构建失败，使用回退体', modelKey, err);
      return buildFallback(lib);
    }
  }

  function disposeGroup(group) {
    if (!group) return;
    group.traverse(function (obj) {
      if (!obj.isMesh) return;
      if (obj.geometry && obj.geometry.dispose) obj.geometry.dispose();
      var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(function (m) {
        if (!m) return;
        if (m.map && m.map.dispose) m.map.dispose();
        if (m.dispose) m.dispose();
      });
    });
  }

  global.PVModels = {
    build: build,
    dispose: disposeGroup,
    builders: builders,
    rockGeometry: rockGeometry
  };
})(window);

/* 产品展品视觉配置与 7 个扩展建模器（与 Stage 1 的 7 个基础建模器合并为一个模块）。
 * 只使用程序化几何与共享材质；不读取 facts / routes，不改变任何审核准入数据。
 */
(function (global) {
  'use strict';

  var THREE = global.THREE;
  if (!THREE) throw new Error('THREE 未加载');

  var CONFIG = {
    gasoline: { model: 'gasoline', color: 0xc98a52, short: '汽油', tag: '取样罐', caption: '透明取样罐 / 琥珀液体' },
    diesel: { model: 'diesel', color: 0xb98945, short: '柴油', tag: '样品桶', caption: '工业样品桶 / 深金液体' },
    jet_fuel: { model: 'jet_fuel', color: 0xd8c189, short: '航空煤油', tag: '涡轮环', caption: '浅稻草色样品罐 / 涡轮环' },
    lpg: { model: 'lpg', color: 0x8b9aa3, short: '液化石油气', tag: '压力钢瓶', caption: '立式压力钢瓶 / 阀门护圈压力表' },
    lube_base_oil: { model: 'lube_base_oil', color: 0xc9b176, short: '润滑油基础油', tag: '取样桶', caption: '基础油样桶 / 浅琥珀' },
    asphalt: { model: 'asphalt', color: 0x6b6258, short: '石油沥青', tag: '黏稠样块', caption: '黑亮黏稠样块 / 流挂' },
    paraffin_wax: { model: 'wax', color: 0xe8e0cc, short: '石蜡', tag: '蜡块切片', caption: '乳白蜡块 / 蜡粒切片' },
    petroleum_coke: { model: 'coke', color: 0x6d6a64, short: '石油焦', tag: '多孔焦块', caption: '不规则多孔炭质焦块' },
    naphtha: { model: 'naphtha', color: 0xd8c98a, short: '石脑油', tag: '馏分样品', caption: '浅黄馏分样品罐 / 石化原料' },
    ethylene: { model: 'ethylene', color: 0x9fb6c4, short: '乙烯', tag: 'C₂H₄ 球棍', caption: 'C₂H₄ 球棍 / 低温容器' },
    propylene: { model: 'propylene', color: 0xb3a6c9, short: '丙烯', tag: 'C₃H₆ 球棍', caption: 'C₃H₆ 球棍 / 压力储存' },
    polyethylene: { model: 'polyethylene', color: 0xd6d2c4, short: '聚乙烯', tag: '颗粒 / 薄膜', caption: '乳白树脂颗粒 / 薄膜短管' },
    polypropylene: { model: 'polypropylene', color: 0xcfd5d6, short: '聚丙烯', tag: '颗粒 / 注塑件', caption: '树脂颗粒 / 注塑件与编织纤维' },
    synthetic_fiber: { model: 'fiber', color: 0xe8e1d2, short: '聚酯纤维', tag: '长丝 / 织物', caption: '长丝线轴 / 纤维束与织物样片' }
  };

  var EXTRA = {};

  function begin() { return new THREE.Group(); }
  function add(g, geo, mat, x, y, z) {
    var m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    g.add(m);
    return m;
  }
  function cyl(g, rt, rb, h, mat, x, y, z, seg) {
    return add(g, new THREE.CylinderGeometry(rt, rb, h, seg || 24), mat, x, y, z);
  }
  function sph(g, r, mat, x, y, z, low) {
    return add(g, new THREE.SphereGeometry(r, low ? 16 : 28, low ? 10 : 18), mat, x, y, z);
  }
  function box(g, w, h, d, mat, x, y, z) {
    return add(g, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  }
  function torus(g, r, tube, mat, x, y, z, rx, ry, rz) {
    var m = add(g, new THREE.TorusGeometry(r, tube, 8, 36), mat, x, y, z);
    m.rotation.set(rx || 0, ry || 0, rz || 0);
    return m;
  }
  function bond(g, a, b, radius, mat) {
    var dir = new THREE.Vector3().subVectors(b, a);
    var len = dir.length();
    if (!len) return null;
    var m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 8), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    g.add(m);
    return m;
  }
  function tagTexture(title, sub) {
    var w = 512;
    var h = 176;
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    var ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(12, 17, 19, 0.92)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(203, 184, 151, 0.42)';
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = 'rgba(239, 231, 214, 0.94)';
    ctx.font = '600 58px "Times New Roman", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, w / 2, 70);
    ctx.font = '500 28px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.fillStyle = 'rgba(190, 202, 205, 0.72)';
    ctx.fillText(sub, w / 2, 126);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  }
  function decal(g, tex, w, h, x, y, z) {
    var mat = new THREE.MeshStandardMaterial({
      map: tex, transparent: true, depthWrite: false, alphaTest: 0.02,
      roughness: 0.55, metalness: 0.08
    });
    var m = add(g, new THREE.PlaneGeometry(w, h), mat, x, y, z);
    m.renderOrder = 2;
    return m;
  }
  function strawMaterial() {
    return new THREE.MeshPhysicalMaterial({
      color: 0xd8bd72, roughness: 0.2, metalness: 0.02,
      transmission: 0.18, thickness: 0.5, transparent: true, opacity: 0.9
    });
  }
  function amberMaterial(dark) {
    return new THREE.MeshPhysicalMaterial({
      color: dark ? 0x6d3812 : 0x9a5a1a, roughness: 0.18, metalness: 0.02,
      transmission: 0.2, thickness: 0.5, transparent: true, opacity: 0.92
    });
  }

  EXTRA.diesel = function (lib) {
    var M = lib.materials;
    var g = begin();
    cyl(g, 0.30, 0.31, 0.58, M.steelDark, 0, 0.29, 0, 28);
    cyl(g, 0.32, 0.32, 0.035, M.steelSoft, 0, 0.585, 0, 28);
    cyl(g, 0.27, 0.27, 0.02, M.steel, 0, 0.607, 0, 28);
    torus(g, 0.305, 0.012, M.steelSoft, 0, 0.18, 0, Math.PI / 2);
    torus(g, 0.305, 0.012, M.steelSoft, 0, 0.43, 0, Math.PI / 2);
    box(g, 0.18, 0.30, 0.025, new THREE.MeshStandardMaterial({ color: 0x14181a, roughness: 0.28, metalness: 0.45 }), 0, 0.33, 0.292);
    box(g, 0.13, 0.24, 0.012, amberMaterial(true), 0, 0.33, 0.307);
    decal(g, tagTexture('DIESEL', '柴油样品'), 0.24, 0.082, 0, 0.33, 0.318);
    cyl(g, 0.035, 0.035, 0.10, M.brass, 0.18, 0.63, 0.08, 10);
    torus(g, 0.13, 0.016, M.steelSoft, 0, 0.575, 0.10, 0, 0, 0);
    cyl(g, 0.05, 0.05, 0.035, M.steelDark, -0.18, 0.61, 0.02, 12);
    return { group: g, height: 0.82, radius: 0.38 };
  };

  EXTRA.jet_fuel = function (lib) {
    var M = lib.materials;
    var g = begin();
    var glass = lib.lathe([[0, 0.02], [0.17, 0.02], [0.18, 0.06], [0.18, 0.60], [0.15, 0.66], [0.12, 0.68], [0.12, 0.72]], 32);
    add(g, glass, M.glass, 0, 0, 0);
    var liquid = lib.lathe([[0, 0.04], [0.15, 0.04], [0.16, 0.08], [0.16, 0.52], [0.13, 0.56], [0, 0.56]], 32);
    add(g, liquid, strawMaterial(), 0, 0.04, 0);
    torus(g, 0.178, 0.012, M.steelSoft, 0, 0.12, 0, Math.PI / 2);
    torus(g, 0.178, 0.012, M.steelSoft, 0, 0.54, 0, Math.PI / 2);
    cyl(g, 0.125, 0.14, 0.08, M.steelDark, 0, 0.76, 0, 20);
    cyl(g, 0.06, 0.06, 0.04, M.brass, 0, 0.81, 0, 12);
    decal(g, tagTexture('JET A-1', '航空煤油'), 0.22, 0.075, 0, 0.38, 0.172);

    var turbine = new THREE.Group();
    turbine.position.set(0.46, 0.47, -0.08);
    turbine.rotation.y = -0.42;
    g.add(turbine);
    torus(turbine, 0.21, 0.026, M.steel, 0, 0, 0, 0, 0, 0);
    cyl(turbine, 0.07, 0.07, 0.05, M.brass, 0, 0, 0, 16);
    for (var i = 0; i < 8; i += 1) {
      var b = box(turbine, 0.04, 0.15, 0.07, M.steelSoft, 0.13, 0, 0);
      b.rotation.z = i * Math.PI / 4;
      b.position.set(Math.cos(i * Math.PI / 4) * 0.13, Math.sin(i * Math.PI / 4) * 0.13, 0);
    }
    cyl(g, 0.025, 0.03, 0.40, M.steelDark, 0.46, 0.22, -0.08, 10);
    cyl(g, 0.11, 0.12, 0.025, M.iron, 0.46, 0.012, -0.08, 20);
    return { group: g, height: 0.96, radius: 0.62 };
  };

  EXTRA.lube_base_oil = function (lib) {
    var M = lib.materials;
    var g = begin();
    cyl(g, 0.34, 0.34, 0.46, M.steelSoft, 0, 0.23, 0, 28);
    cyl(g, 0.34, 0.34, 0.035, M.steelDark, 0, 0.465, 0, 28);
    cyl(g, 0.29, 0.29, 0.02, M.steel, 0, 0.487, 0, 28);
    torus(g, 0.345, 0.012, M.steelDark, 0, 0.14, 0, Math.PI / 2);
    torus(g, 0.345, 0.012, M.steelDark, 0, 0.34, 0, Math.PI / 2);
    box(g, 0.17, 0.18, 0.025, new THREE.MeshStandardMaterial({ color: 0x121618, roughness: 0.3, metalness: 0.4 }), 0, 0.30, 0.335);
    box(g, 0.12, 0.13, 0.012, amberMaterial(false), 0, 0.30, 0.350);
    decal(g, tagTexture('BASE OIL', '润滑油基础油'), 0.25, 0.085, 0, 0.30, 0.361);
    cyl(g, 0.035, 0.035, 0.08, M.brass, 0.20, 0.52, 0.06, 10);
    return { group: g, height: 0.64, radius: 0.38 };
  };

  EXTRA.naphtha = function (lib) {
    var M = lib.materials;
    var g = begin();
    var glass = lib.lathe([[0, 0.02], [0.19, 0.02], [0.20, 0.06], [0.20, 0.62], [0.16, 0.68], [0.12, 0.70], [0.12, 0.74]], 32);
    add(g, glass, M.glass, 0, 0, 0);
    var liquid = lib.lathe([[0, 0.04], [0.17, 0.04], [0.18, 0.08], [0.18, 0.48], [0.15, 0.52], [0, 0.52]], 32);
    add(g, liquid, strawMaterial(), 0, 0.04, 0);
    torus(g, 0.185, 0.011, M.steelSoft, 0, 0.12, 0, Math.PI / 2);
    cyl(g, 0.12, 0.13, 0.06, M.steelDark, 0, 0.78, 0, 20);
    cyl(g, 0.05, 0.05, 0.035, M.brass, 0, 0.82, 0, 12);
    decal(g, tagTexture('NAPHTHA', '石脑油馏分'), 0.21, 0.072, 0, 0.34, 0.192);
    return { group: g, height: 0.86, radius: 0.32 };
  };

  EXTRA.propylene = function (lib) {
    var M = lib.materials;
    var g = begin();
    var x0 = -0.30;
    sph(g, 0.26, M.cryo, x0, 0.32, 0);
    torus(g, 0.265, 0.016, M.cryoBand, x0, 0.32, 0, Math.PI / 2);
    for (var i = 0; i < 3; i += 1) {
      var a = i * Math.PI * 2 / 3;
      cyl(g, 0.022, 0.026, 0.16, M.steelDark, x0 + Math.cos(a) * 0.17, 0.09, Math.sin(a) * 0.17, 8);
    }
    cyl(g, 0.035, 0.045, 0.08, M.brass, x0, 0.62, 0, 10);
    decal(g, tagTexture('C₃H₆', '丙烯 · 压力储存'), 0.30, 0.10, x0, 0.33, 0.262);

    var mx = 0.31;
    var my = 0.78;
    var c1 = new THREE.Vector3(mx - 0.15, my + 0.05, 0);
    var c2 = new THREE.Vector3(mx, my + 0.15, 0);
    var c3 = new THREE.Vector3(mx + 0.15, my + 0.05, 0);
    sph(g, 0.075, M.carbon, c1.x, c1.y, c1.z);
    sph(g, 0.075, M.carbon, c2.x, c2.y, c2.z);
    sph(g, 0.075, M.carbon, c3.x, c3.y, c3.z);
    bond(g, c1, c2, 0.018, M.bond);
    bond(g, new THREE.Vector3(c1.x, c1.y, 0.022), new THREE.Vector3(c2.x, c2.y, 0.022), 0.013, M.bond);
    bond(g, c2, c3, 0.018, M.bond);
    var hs = [[-0.24, 0.17], [-0.22, -0.06], [0, 0.30], [0.23, 0.18], [0.23, -0.06], [0.08, -0.07]];
    hs.forEach(function (p) {
      var h = new THREE.Vector3(mx + p[0] * 0.95, my + p[1] * 0.95, 0);
      sph(g, 0.044, M.hydrogen, h.x, h.y, h.z, true);
      bond(g, new THREE.Vector3(mx + p[0] * 0.35, my + p[1] * 0.35, 0), h, 0.011, M.bond);
    });
    cyl(g, 0.03, 0.05, 0.40, M.steelDark, mx, 0.23, 0, 10);
    cyl(g, 0.14, 0.16, 0.025, M.iron, mx, 0.012, 0, 20);
    return { group: g, height: 1.08, radius: 0.55 };
  };

  EXTRA.polyethylene = function (lib) {
    var M = lib.materials;
    var g = begin();
    var pelletMat = new THREE.MeshStandardMaterial({ color: 0xe9e4d6, roughness: 0.42, metalness: 0.02 });
    var pts = [[-0.30, 0.06, 0.12], [-0.20, 0.07, -0.10], [-0.12, 0.06, 0.20], [-0.04, 0.08, -0.14],
      [0.05, 0.06, 0.15], [0.14, 0.07, -0.02], [0.23, 0.06, -0.16], [0.30, 0.07, 0.08],
      [-0.25, 0.13, 0.02], [-0.10, 0.14, 0.05], [0.04, 0.13, -0.04], [0.18, 0.14, 0.12],
      [-0.03, 0.19, 0.04], [0.12, 0.19, -0.08], [0.25, 0.13, 0.02], [0.02, 0.06, 0.23]];
    pts.forEach(function (p, i) { sph(g, 0.055 + (i % 3) * 0.006, pelletMat, p[0], p[1], p[2], true); });

    var filmGeo = new THREE.PlaneGeometry(0.44, 0.30, 8, 5);
    var pos = filmGeo.attributes.position;
    for (var i = 0; i < pos.count; i += 1) {
      var x = pos.getX(i);
      var y = pos.getY(i);
      pos.setZ(i, Math.sin(x * 9 + y * 7) * 0.035);
    }
    filmGeo.computeVertexNormals();
    var film = add(g, filmGeo, new THREE.MeshPhysicalMaterial({
      color: 0xf1ecdf, roughness: 0.28, metalness: 0.01, transparent: true,
      opacity: 0.55, side: THREE.DoubleSide, transmission: 0.2, thickness: 0.2
    }), 0.10, 0.43, 0.20);
    film.rotation.x = -0.35;
    film.rotation.y = -0.25;

    var pipe = cyl(g, 0.10, 0.10, 0.40, new THREE.MeshStandardMaterial({ color: 0xd8d4c7, roughness: 0.4 }), -0.24, 0.11, -0.10, 20);
    pipe.rotation.z = Math.PI / 2;
    torus(g, 0.102, 0.01, M.steelSoft, -0.39, 0.11, -0.10, 0, Math.PI / 2, 0);
    torus(g, 0.102, 0.01, M.steelSoft, -0.09, 0.11, -0.10, 0, Math.PI / 2, 0);
    return { group: g, height: 0.66, radius: 0.52 };
  };

  EXTRA.polypropylene = function (lib) {
    var M = lib.materials;
    var g = begin();
    var pelletMat = new THREE.MeshStandardMaterial({ color: 0xdfe2de, roughness: 0.45, metalness: 0.03 });
    var pts = [[-0.28, 0.06, 0.10], [-0.18, 0.07, -0.12], [-0.08, 0.06, 0.16], [0.02, 0.08, -0.10],
      [-0.22, 0.13, 0.02], [-0.10, 0.14, 0.05], [0.01, 0.13, -0.04], [-0.03, 0.19, 0.03]];
    pts.forEach(function (p, i) { sph(g, 0.055 + (i % 2) * 0.006, pelletMat, p[0], p[1], p[2], true); });

    var crateMat = new THREE.MeshStandardMaterial({ color: 0x92a3a3, roughness: 0.55, metalness: 0.04 });
    box(g, 0.38, 0.20, 0.30, crateMat, 0.22, 0.11, -0.02);
    for (var i = 0; i < 3; i += 1) {
      box(g, 0.04, 0.20, 0.30, crateMat, 0.08 + i * 0.14, 0.22, -0.02);
      box(g, 0.38, 0.035, 0.31, crateMat, 0.22, 0.05 + i * 0.07, -0.02);
    }
    var part = box(g, 0.20, 0.10, 0.13, new THREE.MeshStandardMaterial({ color: 0xb9c4c1, roughness: 0.38 }), -0.23, 0.36, 0.08);
    part.rotation.y = 0.35;
    cyl(g, 0.035, 0.035, 0.16, M.steelSoft, -0.23, 0.47, 0.08, 10);
    for (var j = 0; j < 6; j += 1) {
      var f = cyl(g, 0.012, 0.012, 0.38, M.yarnFine, 0.10, 0.36 + j * 0.018, -0.20, 8);
      f.rotation.z = Math.PI / 2;
    }
    return { group: g, height: 0.70, radius: 0.52 };
  };

  function createLibrary(renderer) {
    var lib = global.PVLib.createLibrary(renderer);
    lib.materials.productBase = new THREE.MeshStandardMaterial({ color: 0x1b2023, roughness: 0.62, metalness: 0.28 });
    lib.geometries.productBase = new THREE.CylinderGeometry(0.60, 0.64, 0.10, 28);
    lib.__shared = {
      materials: new Set(Object.keys(lib.materials).map(function (k) { return lib.materials[k]; })),
      geometries: new Set(Object.keys(lib.geometries).map(function (k) { return lib.geometries[k]; })),
      textures: new Set(Object.keys(lib.textures).map(function (k) { return lib.textures[k]; }))
    };
    return lib;
  }

  function build(productId, lib) {
    var cfg = CONFIG[productId];
    if (!cfg || !lib) return null;
    var out = null;
    try {
      out = EXTRA[cfg.model] ? EXTRA[cfg.model](lib) : global.PVModels.build(cfg.model, lib);
    } catch (err) {
      if (global.console && console.warn) console.warn('[product-visuals] 建模失败，使用回退：' + productId, err);
      out = null;
    }
    if (!out || !out.group) return null;
    var h = out.height || 1;
    var scale = Math.max(0.62, Math.min(1.55, 0.95 / h));
    out.group.scale.setScalar(scale);
    out.group.name = 'product-visual-' + productId;
    out.group.userData.productId = productId;
    out.group.userData.modelKind = cfg.model;
    return { group: out.group, height: h * scale, radius: (out.radius || 0.4) * scale, scale: scale, fallback: !!out.fallback, key: cfg.model };
  }

  function disposeModel(lib, root) {
    if (!root || !lib || !lib.__shared) return;
    var shared = lib.__shared;
    var seenG = new Set();
    var seenM = new Set();
    root.traverse(function (o) {
      if (!o.isMesh) return;
      if (o.geometry && !shared.geometries.has(o.geometry) && !seenG.has(o.geometry)) {
        seenG.add(o.geometry);
        o.geometry.dispose();
      }
      var mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(function (m) {
        if (!m || shared.materials.has(m) || seenM.has(m)) return;
        seenM.add(m);
        if (m.map && !shared.textures.has(m.map)) m.map.dispose();
        m.dispose();
      });
    });
  }

  function disposeLibrary(lib) {
    if (!lib) return;
    if (typeof lib.dispose === 'function') lib.dispose();
    lib.__shared = null;
  }

  global.ProductVisuals = {
    version: 1,
    config: CONFIG,
    createLibrary: createLibrary,
    build: build,
    disposeModel: disposeModel,
    disposeLibrary: disposeLibrary,
    captionFor: function (id) { return CONFIG[id] ? CONFIG[id].caption : ''; },
    shortFor: function (id) { return CONFIG[id] ? CONFIG[id].short : ''; },
    tagFor: function (id) { return CONFIG[id] ? CONFIG[id].tag : ''; },
    colorFor: function (id) { return CONFIG[id] ? CONFIG[id].color : 0x8a8f8e; },
    has: function (id) { return !!CONFIG[id]; }
  };
})(window);
