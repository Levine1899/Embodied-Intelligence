/* 产品谱系状态（P0 契约）
 *
 * 只做一件事：保存“产品选择 / 模式 / 完成 / 路线”这类可序列化状态，
 * 供 L5 在退出、重入、刷新后恢复；不渲染、不写 SceneContext 事件、
 * 不改变相机与任务状态。
 *
 * 存储：sessionStorage 'kepu.productLineage.v1'（与 scene handoff 同生命周期）。
 * 兼容：数据损坏、版本不符、无 sessionStorage 时返回空白状态，绝不抛错。
 */
(function (global) {
  'use strict';

  var VERSION = 1;
  var KEY = 'kepu.productLineage.v1';
  var MAX_PRODUCTS = 100;

  var CATEGORIES = ['all', 'refining_product', 'specialty_oil_byproduct', 'petrochemical_feedstock', 'chemical_intermediate', 'downstream_material'];

  function blank() {
    return {
      version: VERSION,
      products: [],
      mode: 'challenge',
      routeId: null,
      processId: null,
      /* 产品探索（explore）的独立字段；与挑战的 products/picked 不共用。 */
      productId: null,
      exploreView: 'overview',
      category: 'all',
      drawerOpen: false,
      completed: false,
      updatedAt: 0
    };
  }

  function normalize(raw) {
    var out = blank();
    if (!raw || typeof raw !== 'object') return out;
    if (raw.version !== VERSION) return out;
    if (Array.isArray(raw.products)) {
      var seen = {};
      raw.products.forEach(function (value) {
        var n = Number(value);
        if (Number.isInteger(n) && n >= 0 && n < MAX_PRODUCTS && !seen[n]) {
          seen[n] = 1;
          out.products.push(n);
        }
      });
    }
    if (raw.mode === 'explore' || raw.mode === 'challenge') out.mode = raw.mode;
    if (typeof raw.routeId === 'string' && raw.routeId) out.routeId = raw.routeId;
    if (typeof raw.processId === 'string' && raw.processId) out.processId = raw.processId;
    if (typeof raw.productId === 'string' && raw.productId) out.productId = raw.productId;
    if (raw.exploreView === 'overview' || raw.exploreView === 'route') out.exploreView = raw.exploreView;
    if (CATEGORIES.indexOf(raw.category) >= 0) out.category = raw.category;
    if (typeof raw.drawerOpen === 'boolean') out.drawerOpen = raw.drawerOpen;
    out.completed = raw.completed === true;
    out.updatedAt = Number(raw.updatedAt) || 0;
    return out;
  }

  function storage() {
    try { return global.sessionStorage || null; } catch (e) { return null; }
  }

  function read() {
    var store = storage();
    if (!store) return blank();
    try {
      var raw = store.getItem(KEY);
      return raw ? normalize(JSON.parse(raw)) : blank();
    } catch (e) {
      return blank();
    }
  }

  var state = read();
  var listeners = [];

  function snapshot() {
    return JSON.parse(JSON.stringify(state));
  }

  function emit() {
    var snap = snapshot();
    listeners.slice().forEach(function (fn) {
      try { fn(snap); } catch (e) {}
    });
  }

  function persist() {
    state.updatedAt = Date.now();
    var store = storage();
    if (store) {
      try { store.setItem(KEY, JSON.stringify(state)); } catch (e) {}
    }
    emit();
    return snapshot();
  }

  function update(patch) {
    if (!patch || typeof patch !== 'object') return snapshot();
    if (Array.isArray(patch.products)) {
      state.products = normalize({ version: VERSION, products: patch.products }).products;
    }
    if (patch.mode === 'explore' || patch.mode === 'challenge') state.mode = patch.mode;
    if ('routeId' in patch) {
      state.routeId = typeof patch.routeId === 'string' && patch.routeId ? patch.routeId : null;
    }
    if ('processId' in patch) {
      state.processId = typeof patch.processId === 'string' && patch.processId ? patch.processId : null;
    }
    if ('productId' in patch) {
      state.productId = typeof patch.productId === 'string' && patch.productId ? patch.productId : null;
    }
    if (patch.exploreView === 'overview' || patch.exploreView === 'route') state.exploreView = patch.exploreView;
    if (CATEGORIES.indexOf(patch.category) >= 0) state.category = patch.category;
    if ('drawerOpen' in patch) state.drawerOpen = patch.drawerOpen !== false;
    if ('completed' in patch) state.completed = patch.completed === true;
    return persist();
  }

  function reset() {
    state = blank();
    var store = storage();
    if (store) {
      try { store.removeItem(KEY); } catch (e) {}
    }
    emit();
    return snapshot();
  }

  function addProduct(id) {
    var n = Number(id);
    if (!Number.isInteger(n) || n < 0 || n >= MAX_PRODUCTS) return snapshot();
    if (state.products.indexOf(n) >= 0) return snapshot();
    return update({ products: state.products.concat([n]) });
  }

  function removeProduct(id) {
    var n = Number(id);
    return update({
      products: state.products.filter(function (value) { return value !== n; })
    });
  }

  global.ProductLineageState = {
    VERSION: VERSION,
    KEY: KEY,
    get: snapshot,
    snapshot: snapshot,
    update: update,
    reset: reset,
    setProducts: function (list) { return update({ products: list || [] }); },
    addProduct: addProduct,
    removeProduct: removeProduct,
    setMode: function (mode) { return update({ mode: mode }); },
    setCompleted: function (completed) { return update({ completed: completed === true }); },
    setRoute: function (routeId, processId) {
      return update({
        routeId: routeId || null,
        processId: processId === undefined ? state.processId : processId
      });
    },
    subscribe: function (fn) {
      if (typeof fn !== 'function') return function () {};
      listeners.push(fn);
      return function () {
        var index = listeners.indexOf(fn);
        if (index >= 0) listeners.splice(index, 1);
      };
    }
  };
})(window);
