/* 石油产品谱系 · 数据聚合入口（阶段 1）
 *
 * 依赖按顺序加载：
 *   sources.js → products.js → processes.js → facts.js → graph.js → routes.js → devices.js → validate.js
 * 本文件最后加载，把数据挂到 window.ProductLineageData，并提供校验与查询辅助。
 *
 * 本阶段不接 UI、不改 AI 链；后续阶段从这里取唯一正式数据。
 */
(function (global) {
  'use strict';

  var sources = global.ProductLineageSources;
  var products = global.ProductLineageProducts;
  var processes = global.ProductLineageProcesses;
  var facts = global.ProductLineageFacts;
  var graph = global.ProductLineageGraph;
  var routes = global.ProductLineageRoutes;
  var devices = global.ProductLineageDevices;
  var validate = global.ProductLineageValidate;

  function missing() {
    var names = [
      ['ProductLineageSources', sources],
      ['ProductLineageProducts', products],
      ['ProductLineageProcesses', processes],
      ['ProductLineageFacts', facts],
      ['ProductLineageGraph', graph],
      ['ProductLineageRoutes', routes],
      ['ProductLineageDevices', devices],
      ['ProductLineageValidate', validate]
    ];
    return names.filter(function (pair) { return !pair[1]; }).map(function (pair) { return pair[0]; });
  }

  var absent = missing();
  var result = null;
  var lastValidation = null;

  function runValidation() {
    if (absent.length) {
      return {
        ok: false,
        errors: [{ code: 'MODULE_MISSING', message: '缺少数据模块：' + absent.join(', '), ref: null }],
        warnings: [],
        stats: {}
      };
    }
    lastValidation = validate({
      sources: sources.all,
      products: products.all,
      processes: processes.all,
      facts: facts.all,
      graph: graph,
      routes: routes.all,
      devices: devices.all
    });
    return lastValidation;
  }

  result = runValidation();

  function byId(list, key) {
    var map = {};
    list.forEach(function (item) { map[item[key]] = item; });
    return map;
  }

  var productMap = byId(products.all, 'productId');
  var processMap = byId(processes.all, 'processId');
  var factMap = byId(facts.all, 'factId');
  var routeMap = byId(routes.all, 'routeId');
  var sourceMap = byId(sources.all, 'sourceId');
  var nodeMap = byId(graph.nodes, 'nodeId');

  global.ProductLineageData = {
    version: 1,
    stage: 1,
    sources: sources.all,
    products: products.all,
    processes: processes.all,
    facts: facts.all,
    graph: graph,
    routes: routes.all,
    devices: devices.all,
    validation: result,
    ok: result.ok,

    validate: runValidation,

    getProduct: function (id) { return productMap[id] || null; },
    getProcess: function (id) { return processMap[id] || null; },
    getFact: function (id) { return factMap[id] || null; },
    getRoute: function (id) { return routeMap[id] || null; },
    getSource: function (id) { return sourceMap[id] || null; },
    getNode: function (id) { return nodeMap[id] || null; },
    getDeviceMapping: function (processId) { return devices.get(processId); },
    getDevice: function (deviceId) { return devices.device(deviceId); },

    routesForProduct: function (productId) { return routes.forProduct(productId); },
    factsFor: function (subjectType, subjectId) {
      return facts.all.filter(function (f) { return f.subjectType === subjectType && f.subjectId === subjectId; });
    },
    sourcesForFact: function (factId) {
      var f = factMap[factId];
      if (!f) return [];
      return f.sourceRefs.map(function (id) { return sourceMap[id]; }).filter(Boolean);
    },
    locatableProcesses: function () {
      return processes.all.filter(function (p) {
        var m = devices.get(p.processId);
        return m && m.locatable;
      }).map(function (p) { return p.processId; });
    },
    browse: function () {
      return {
        products: products.all.map(function (p) {
          return { productId: p.productId, name: p.name, tier: p.tier, category: p.category, routes: p.routeIds.length };
        }),
        processes: processes.all.map(function (p) {
          var m = devices.get(p.processId);
          return { processId: p.processId, name: p.name, locatable: !!(m && m.locatable), mappingStatus: m ? m.mappingStatus : 'missing' };
        })
      };
    }
  };

  if (!result.ok && typeof console !== 'undefined' && console.error) {
    console.error('[product-lineage] 数据校验未通过：' + result.errors.length + ' 个错误');
    result.errors.slice(0, 20).forEach(function (e) { console.error('  - ' + e.code + ' ' + e.message); });
  }
})(typeof window !== 'undefined' ? window : globalThis);
