/* 石油产品谱系 · 工艺路线 → L4 设备定位适配层（阶段 4）
 *
 * 只做三件事：
 *   1. 校验 product → route → process → device 的业务关系（全部来自阶段 1 正式数据 + PETRO_REGISTRY）；
 *   2. 通过现有 stage.selectStage/levelHook 进入 L4，等待真实就绪（不写死延时）；
 *   3. 调 __l4.selectHotspot 并在返回时恢复 L5 业务 ID（不保存 Object3D 引用）。
 *
 * 不新增场景管理，不改 L4 原有馏分/热点/剖面行为；L4 只多一个“返回产品谱系”按钮。
 */
(function (global) {
  'use strict';

  var CODES = {
    product_not_found: '产品不存在',
    route_not_in_product: '该路线不属于当前产品',
    process_not_in_route: '该工艺节点不属于当前路线',
    no_device_mapping: '该工艺没有已审核的三维设备映射',
    device_not_registered: '设备未在正式注册表中登记',
    model_unavailable: '目标设备模型未加载',
    scene_not_ready: '场景尚未就绪',
    context_expired: '场景上下文已过期',
    locate_cancelled: '定位已取消',
    locate_failed: '定位未成功'
  };

  var RETURN_KEY = 'kepu.productLineage.locate.v1';

  function fail(code, detail) {
    return { ok: false, code: code, message: CODES[code] || code, detail: detail || null };
  }

  function waitUntil(fn, timeout, token, interval) {
    return new Promise(function (resolve) {
      var started = Date.now();
      (function tick() {
        if (token && token.cancelled) return resolve(false);
        var v = false;
        try { v = fn(); } catch (e) { v = false; }
        if (v) return resolve(true);
        if (Date.now() - started >= timeout) return resolve(false);
        setTimeout(tick, interval || 80);
      })();
    });
  }

  function routeEdgeIds(route) {
    var ids = [];
    (route.branches || []).forEach(function (b) {
      (b.edges || []).forEach(function (id) { ids.push(id); });
    });
    (route.tailEdges || []).forEach(function (id) { ids.push(id); });
    return ids;
  }

  function routeNodeIds(D, route) {
    var edges = (D.graph && D.graph.edges) || [];
    var byId = {};
    edges.forEach(function (e) { byId[e.edgeId] = e; });
    var set = {};
    routeEdgeIds(route).forEach(function (id) {
      var e = byId[id];
      if (!e) return;
      set[e.from] = true;
      set[e.to] = true;
    });
    return set;
  }

  function create(opts) {
    opts = opts || {};
    var D = opts.D || global.ProductLineageData;
    var stage = opts.stage || global.__stage || null;
    var timeouts = opts.timeouts || {};
    var current = null;
    var returning = null;
    var seq = 0;
    var returnCtx = readReturn();
    var returnEl = null;
    var toastEl = null;

    function toast(msg) {
      if (typeof opts.onToast === 'function') { try { opts.onToast(msg); } catch (e) {} }
      try {
        if (!toastEl) {
          toastEl = document.createElement('div');
          toastEl.className = 'pl-lineage-toast';
          toastEl.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:9999;padding:10px 16px;border:1px solid rgba(216,162,74,.6);border-radius:6px;background:rgba(14,19,22,.95);color:#e8d9b8;font-size:13px;display:none';
          document.body.appendChild(toastEl);
        }
        toastEl.textContent = msg;
        toastEl.style.display = 'block';
        clearTimeout(toastEl._t);
        toastEl._t = setTimeout(function () { toastEl.style.display = 'none'; }, 2600);
      } catch (e) {}
    }

    function registryDevice(deviceId) {
      var reg = opts.registry || global.PETRO_REGISTRY;
      var list = (reg && reg.devices) || [];
      for (var i = 0; i < list.length; i += 1) if (list[i].objectId === deviceId) return list[i];
      return null;
    }

    function validate(req) {
      req = req || {};
      if (!D) return fail('scene_not_ready', 'ProductLineageData 未加载');
      var product = D.getProduct(req.productId);
      if (!product) return fail('product_not_found', req.productId);
      var route = D.getRoute(req.routeId);
      if (!route || route.productId !== req.productId) return fail('route_not_in_product', req.routeId);
      var nodes = routeNodeIds(D, route);
      var nodeId = 'n_' + req.processId;
      if (!req.processId || !nodes[nodeId] || !D.getProcess(req.processId)) return fail('process_not_in_route', req.processId);
      var mapping = D.getDeviceMapping(req.processId);
      if (!mapping || !mapping.locatable || mapping.mappingStatus !== 'verified' || !mapping.hasRealModel || !mapping.l4Hotspot) {
        return fail('no_device_mapping', req.processId);
      }
      if (req.deviceId && req.deviceId !== mapping.deviceId) return fail('device_not_registered', req.deviceId);
      var device = registryDevice(mapping.deviceId);
      if (!device) return fail('device_not_registered', mapping.deviceId);
      if (!stage) return fail('scene_not_ready');
      return { ok: true, code: 'ok', product: product, route: route, process: D.getProcess(req.processId), mapping: mapping, device: device };
    }

    function readReturn() {
      try {
        var raw = global.sessionStorage && global.sessionStorage.getItem(RETURN_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
    }

    function saveReturn(req, v) {
      returnCtx = {
        productId: req.productId, routeId: req.routeId, processId: req.processId,
        deviceId: v.mapping.deviceId, hotspot: v.mapping.l4Hotspot, at: Date.now()
      };
      try { global.sessionStorage && global.sessionStorage.setItem(RETURN_KEY, JSON.stringify(returnCtx)); } catch (e) {}
    }

    function clearReturn() {
      returnCtx = null;
      try { global.sessionStorage && global.sessionStorage.removeItem(RETURN_KEY); } catch (e) {}
      unmountReturn();
    }

    function mountReturn() {
      if (!returnCtx || !global.__l4active) return;
      if (returnEl) { returnEl.textContent = '← 返回产品谱系'; return; }
      try {
        returnEl = document.createElement('button');
        returnEl.type = 'button';
        returnEl.className = 'pl-lineage-return';
        returnEl.textContent = '← 返回产品谱系';
        returnEl.style.cssText = 'position:fixed;right:56px;bottom:92px;z-index:9998;padding:9px 14px;border:1px solid rgba(216,162,74,.7);border-radius:6px;background:rgba(14,19,22,.94);color:#e8d9b8;font-size:13px;cursor:pointer';
        returnEl.onclick = function () { returnToLineage(); };
        document.body.appendChild(returnEl);
      } catch (e) {}
    }

    function unmountReturn() {
      if (returnEl && returnEl.parentNode) returnEl.parentNode.removeChild(returnEl);
      returnEl = null;
    }

    function recoverAfterFailure(code, detail) {
      if (current) current = null;
      if (global.__l4active) {
        mountReturn();
        toast((CODES[code] || code) + '；可点“返回产品谱系”回到探索');
        return fail(code, detail);
      }
      /* L4 未成功进入：尝试恢复 L5 探索原状态（业务状态仍在 ProductLineageState）。 */
      try {
        global.__l5PendingMode = 'explore';
        var tries = 0;
        (function back() {
          if (global.__l5active) { toast(CODES[code] || code); return; }
          if (tries++ >= 3) { toast((CODES[code] || code) + '；请从顶部导航返回终端产品'); return; }
          try { if (stage && stage.selectStage) stage.selectStage(4, true); } catch (e) {}
          var h = stage && stage.levelHook ? stage.levelHook(4) : null;
          if (h) { try { h(); } catch (e) {} }
          global.setTimeout(back, 600);
        })();
      } catch (e) {}
      return fail(code, detail);
    }

    function locate(req) {
      var v = validate(req);
      if (!v.ok) { toast(v.message); return Promise.resolve(v); }
      if (current) current.cancelled = true;
      var token = { id: ++seq, cancelled: false };
      current = token;
      saveReturn(req, v);

      return new Promise(function (resolve) {
        if (!opts.onLeave) { resolve(recoverAfterFailure('scene_not_ready', 'onLeave 未提供')); return; }
        toast('正在前往 04 炼化定位 ' + (v.mapping.deviceLabel || v.mapping.deviceId) + '…');
        opts.onLeave();
        waitUntil(function () { return global.__l5active !== true; }, timeouts.exitL5 || 5000, token).then(function (left) {
          if (!left) return resolve(token.cancelled ? fail('locate_cancelled') : recoverAfterFailure('scene_not_ready', 'L5 未退出'));
          if (!stage || !stage.selectStage) return resolve(recoverAfterFailure('scene_not_ready', 'selectStage 不存在'));
          /* 等退场过渡真正结束，再切 L4；否则 selectStage/hook 会落在过渡中而静默失效。 */
          waitUntil(function () {
            return !(stage.isLevel && stage.isLevel()) && !global.__l4active;
          }, 6000, token).then(function (settled) {
            if (!settled) return resolve(token.cancelled ? fail('locate_cancelled') : recoverAfterFailure('scene_not_ready', '场景过渡未完成'));
            var tries = 0;
            function entered() {
              waitUntil(function () {
                var l4 = global.__l4;
                return !!(l4 && l4.loaded && l4.hotspotPoint && l4.hotspotPoint(v.mapping.l4Hotspot));
              }, timeouts.model || 12000, token).then(function (ready) {
                if (!ready) return resolve(token.cancelled ? fail('locate_cancelled') : recoverAfterFailure('model_unavailable', v.mapping.modelPath));
                var l4 = global.__l4;
                if (!l4 || !l4.selectHotspot) return resolve(recoverAfterFailure('locate_failed', 'selectHotspot 不存在'));
                try { l4.selectHotspot(v.mapping.l4Hotspot); } catch (e) { return resolve(recoverAfterFailure('locate_failed', e && e.message)); }
                waitUntil(function () {
                  return l4.selectedHotspot === undefined ? !!(l4.hotspotPoint && l4.hotspotPoint(v.mapping.l4Hotspot)) : l4.selectedHotspot === v.mapping.l4Hotspot;
                }, timeouts.verify || 1500, token).then(function (verified) {
                  if (!verified) return resolve(token.cancelled ? fail('locate_cancelled') : recoverAfterFailure('locate_failed', '热点未选中'));
                  var focusP = (l4 && typeof l4.focusHotspot === 'function')
                    ? l4.focusHotspot(v.mapping.l4Hotspot)
                    : Promise.resolve(false);
                  Promise.resolve(focusP).catch(function () { return false; }).then(function (focused) {
                    if (token.cancelled) return resolve(fail('locate_cancelled'));
                    if (current === token) current = null;
                    mountReturn();
                    resolve({ ok: true, code: 'ok', message: '已定位', request: req, mapping: v.mapping, device: v.device, focused: focused === true });
                  });
                });
              });
            }
            function enterTry() {
              if (global.__l4active) return entered();
              if (tries++ >= 3) return resolve(token.cancelled ? fail('locate_cancelled') : recoverAfterFailure('scene_not_ready', 'L4 未就绪'));
              try { stage.selectStage(3, true); } catch (e) {}
              var h = stage.levelHook ? stage.levelHook(3) : null;
              if (h) { try { h(); } catch (e) {} }
              global.setTimeout(enterTry, 700);
            }
            enterTry();
          });
        });
      });
    }

    function cancel(reason) {
      if (current) { current.cancelled = true; current = null; }
      return { ok: false, code: 'locate_cancelled', message: reason || CODES.locate_cancelled };
    }

    function returnToLineage() {
      if (returning) return returning;
      if (!global.__l4active || !global.__l4) { toast('不在 04 炼化场景中'); return Promise.resolve(fail('scene_not_ready')); }
      unmountReturn();
      /* 返回前把稳定业务 ID 写回谱系状态，L5 restore() 才能恢复路线与节点高亮。 */
      try {
        if (global.ProductLineageState && returnCtx) {
          global.ProductLineageState.update({
            mode: 'explore',
            productId: returnCtx.productId,
            routeId: returnCtx.routeId,
            processId: returnCtx.processId || null,
            exploreView: 'route',
            drawerOpen: true
          });
        }
      } catch (e) {}
      global.__l4.exit();
      var token = { cancelled: false };
      returning = waitUntil(function () { return global.__l4active !== true; }, 6000, token).then(function (left) {
        if (!left) return false;
        /* 等 L4 退场动画结束再切 L5，避免 selectStage 落在过渡中。 */
        return waitUntil(function () {
          return !(stage && stage.isLevel && stage.isLevel()) && !global.__l5active;
        }, 6000, token);
      }).then(function (settled) {
        if (!settled) return false;
        global.__l5PendingMode = 'explore';
        return new Promise(function (resolveEnter) {
          var tries = 0;
          function go() {
            if (global.__l5active) return resolveEnter(true);
            if (tries++ >= 3) return resolveEnter(false);
            try { if (stage && stage.selectStage) stage.selectStage(4, true); } catch (e) {}
            var h = stage && stage.levelHook ? stage.levelHook(4) : null;
            if (h) { try { h(); } catch (e) {} }
            global.setTimeout(go, 700);
          }
          go();
        });
      }).then(function (ok) {
        returning = null;
        if (ok && global.__l5) {
          try {
            if (global.__l5.getMode && global.__l5.getMode() !== 'explore' && global.__l5.enterExplore) global.__l5.enterExplore();
          } catch (e) {}
        }
        if (ok) clearReturn();
        else mountReturn();
        return ok ? { ok: true } : fail('scene_not_ready', 'L5 未恢复');
      });
      return returning;
    }

    /* L4 普通退出（非“返回产品谱系”触发）时清掉旧返回上下文，避免下次进入出现陈旧按钮。 */
    function notifyL4Exit() {
      if (returning) return;
      clearReturn();
      if (current) current = null;
    }

    return {
      version: 1,
      validate: validate,
      locate: locate,
      cancel: cancel,
      mountReturn: mountReturn,
      unmountReturn: unmountReturn,
      returnToLineage: returnToLineage,
      notifyL4Exit: notifyL4Exit,
      hasReturn: function () { return !!returnCtx; },
      clearReturn: clearReturn,
      getReturn: function () { return returnCtx ? JSON.parse(JSON.stringify(returnCtx)) : null; }
    };
  }

  global.ProductLineageLocate = { version: 1, create: create, CODES: CODES };
})(typeof window !== 'undefined' ? window : globalThis);
