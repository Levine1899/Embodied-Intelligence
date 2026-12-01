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

  global.AtlasModels = {
    build: build,
    dispose: disposeGroup,
    builders: builders,
    rockGeometry: rockGeometry
  };
})(window);
