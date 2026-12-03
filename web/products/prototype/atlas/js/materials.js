/* 展厅视觉资产：共享材质、程序化纹理、几何缓存与释放。
 * 所有模型通过本文件取材质/贴图，避免每个展品各自 new Material。
 */
(function (global) {
  'use strict';

  var THREE = global.THREE;
  if (!THREE) throw new Error('THREE 未加载');

  var PLINTH = '#171b1e';
  var BRASS = '#a8844f';
  var OCEAN = global.document.documentElement.getAttribute('data-theme') === 'ocean';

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

    ctx.fillStyle = OCEAN ? '#123a61' : '#121619';
    ctx.fillRect(0, 0, w, h);

    var grad = ctx.createLinearGradient(0, 0, w, h);
    if (OCEAN) {
      grad.addColorStop(0, 'rgba(255,255,255,0.9)');
      grad.addColorStop(0.6, 'rgba(214,240,255,0.35)');
      grad.addColorStop(1, 'rgba(160,214,240,0.22)');
    } else {
      grad.addColorStop(0, 'rgba(255,255,255,0.035)');
      grad.addColorStop(0.6, 'rgba(255,255,255,0.008)');
      grad.addColorStop(1, 'rgba(0,0,0,0.12)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = OCEAN ? 'rgba(143, 197, 242, 0.55)' : 'rgba(206, 186, 154, 0.20)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);

    ctx.fillStyle = category.color;
    ctx.fillRect(40, 48, 6, 96);

    ctx.font = '500 34px "Times New Roman", Georgia, serif';
    ctx.fillStyle = category.color;
    ctx.textBaseline = 'top';
    ctx.fillText(exhibit.no, 68, 46);

    ctx.font = '600 88px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.fillStyle = OCEAN ? '#f4f8fc' : '#ece7dc';
    ctx.fillText(product.name, 68, 104);

    ctx.font = '500 24px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.fillStyle = OCEAN ? 'rgba(194, 210, 227, 0.86)' : 'rgba(210, 203, 190, 0.62)';
    ctx.fillText(category.label, 70, 218);

    ctx.font = '400 18px "Times New Roman", Georgia, serif';
    ctx.fillStyle = OCEAN ? 'rgba(143, 197, 242, 0.65)' : 'rgba(210, 203, 190, 0.38)';
    spaced(ctx, category.en, 70, 258, 2.6);

    ctx.strokeStyle = OCEAN ? 'rgba(143, 197, 242, 0.30)' : 'rgba(206, 186, 154, 0.16)';
    ctx.beginPath();
    ctx.moveTo(70, 306);
    ctx.lineTo(w - 70, 306);
    ctx.stroke();

    ctx.font = '400 21px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.fillStyle = OCEAN ? 'rgba(147, 172, 197, 0.78)' : 'rgba(210, 203, 190, 0.52)';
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
    ctx.fillText('仅用于原型视觉展示', 256, 204);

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

  global.AtlasMaterials = {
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
