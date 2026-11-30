import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const src = fs.readFileSync(path.join(root, 'web/product-lineage/locate.js'), 'utf8');

function makeContext(overrides = {}) {
  const store = new Map();
  const doc = {
    createElement() {
      return { style: {}, className: '', textContent: '', appendChild() {}, removeChild() {}, set onclick(v) {} };
    },
    body: { appendChild() {}, removeChild() {} }
  };
  const win = {
    setTimeout, clearTimeout, console,
    sessionStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    document: doc,
    __l5active: true,
    __l4active: false,
    ...overrides
  };
  const context = vm.createContext({ window: win, globalThis: win, document: doc, console, setTimeout, clearTimeout, Promise, JSON, Date, Math });
  vm.runInContext(src, context, { filename: 'locate.js' });
  return { win, store, locateFactory: win.ProductLineageLocate };
}

const EDGES = [
  { edgeId: 'e_atm_feed', from: 'n_feed_crude', to: 'n_p_atm_distillation' },
  { edgeId: 'e_atm_naphtha', from: 'n_p_atm_distillation', to: 'n_feed_naphtha' },
  { edgeId: 'e_blend_naphtha', from: 'n_feed_naphtha', to: 'n_p_blending_gasoline' },
  { edgeId: 'e_ref_feed', from: 'n_feed_naphtha', to: 'n_p_catalytic_reforming' }
];

function makeData(overrides = {}) {
  const products = { gasoline: { productId: 'gasoline', name: '汽油' } };
  const routes = {
    r_gasoline_blend: {
      routeId: 'r_gasoline_blend', productId: 'gasoline', name: '汽油调合路线',
      branches: [{ edges: ['e_atm_feed', 'e_atm_naphtha', 'e_blend_naphtha'] }], tailEdges: []
    },
    r_other: { routeId: 'r_other', productId: 'diesel', name: '柴油路线', branches: [{ edges: ['e_atm_feed'] }], tailEdges: [] }
  };
  const processes = { p_atm_distillation: { processId: 'p_atm_distillation', name: '常压蒸馏' }, p_blending_gasoline: { processId: 'p_blending_gasoline', name: '汽油调合' } };
  const mappings = {
    p_atm_distillation: {
      processId: 'p_atm_distillation', deviceId: 'atmospheric_tower', deviceLabel: '常压塔',
      modelPath: 'assets/tower/tower.obj', hasRealModel: true, locatable: true,
      mappingStatus: 'verified', l4Hotspot: 'atm'
    },
    p_blending_gasoline: {
      processId: 'p_blending_gasoline', deviceId: null, deviceLabel: null, modelPath: null,
      hasRealModel: false, locatable: false, mappingStatus: 'none', l4Hotspot: null
    }
  };
  return {
    graph: { edges: EDGES },
    getProduct: (id) => products[id] || null,
    getRoute: (id) => routes[id] || null,
    getProcess: (id) => processes[id] || null,
    getDeviceMapping: (id) => mappings[id] || null,
    routesForProduct: (id) => Object.values(routes).filter((r) => r.productId === id),
    ...overrides
  };
}

function makeStage() {
  return {
    selectStage() { /* set by caller */ },
    levelHook() { return null; }
  };
}

const registry = { devices: [{ objectId: 'atmospheric_tower', displayName: '常压塔' }, { objectId: 'vacuum_tower', displayName: '减压塔' }] };

test('validate: product not found', () => {
  const { locateFactory } = makeContext();
  const svc = locateFactory.create({ D: makeData(), stage: makeStage(), registry });
  const r = svc.validate({ productId: 'nope', routeId: 'r_gasoline_blend', processId: 'p_atm_distillation' });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'product_not_found');
});

test('validate: route belongs to another product', () => {
  const { locateFactory } = makeContext();
  const svc = locateFactory.create({ D: makeData(), stage: makeStage(), registry });
  const r = svc.validate({ productId: 'gasoline', routeId: 'r_other', processId: 'p_atm_distillation' });
  assert.equal(r.code, 'route_not_in_product');
});

test('validate: process not in route', () => {
  const { locateFactory } = makeContext();
  const svc = locateFactory.create({ D: makeData(), stage: makeStage(), registry });
  const r = svc.validate({ productId: 'gasoline', routeId: 'r_gasoline_blend', processId: 'p_hydrocracking' });
  assert.equal(r.code, 'process_not_in_route');
});

test('validate: process without reviewed device mapping', () => {
  const { locateFactory } = makeContext();
  const svc = locateFactory.create({ D: makeData(), stage: makeStage(), registry });
  const r = svc.validate({ productId: 'gasoline', routeId: 'r_gasoline_blend', processId: 'p_blending_gasoline' });
  assert.equal(r.code, 'no_device_mapping');
});

test('validate: device missing from registry', () => {
  const { locateFactory } = makeContext();
  const svc = locateFactory.create({ D: makeData(), stage: makeStage(), registry: { devices: [] } });
  const r = svc.validate({ productId: 'gasoline', routeId: 'r_gasoline_blend', processId: 'p_atm_distillation' });
  assert.equal(r.code, 'device_not_registered');
});

test('validate: valid request', () => {
  const { locateFactory } = makeContext();
  const svc = locateFactory.create({ D: makeData(), stage: makeStage(), registry });
  const r = svc.validate({ productId: 'gasoline', routeId: 'r_gasoline_blend', processId: 'p_atm_distillation', deviceId: 'atmospheric_tower' });
  assert.equal(r.ok, true);
  assert.equal(r.mapping.l4Hotspot, 'atm');
});

test('locate: success selects L4 hotspot and saves return context', async () => {
  const { locateFactory, win } = makeContext();
  const stage = {
    selectStage() {
      setTimeout(() => {
        win.__l4active = true;
        win.__l4 = {
          loaded: true,
          hotspotPoint: () => ({ x: 10, y: 20 }),
          selectHotspot(id) { this.selectedHotspot = id; },
          exit() { win.__l4active = false; }
        };
      }, 5);
    },
    levelHook() { return function () {}; }
  };
  const svc = locateFactory.create({
    D: makeData(), stage, registry,
    onLeave() { win.__l5active = false; },
    timeouts: { exitL5: 200, enterL4: 400, model: 400, verify: 300 }
  });
  const res = await svc.locate({ productId: 'gasoline', routeId: 'r_gasoline_blend', processId: 'p_atm_distillation', deviceId: 'atmospheric_tower' });
  assert.equal(res.ok, true);
  assert.equal(win.__l4.selectedHotspot, 'atm');
  assert.equal(svc.getReturn().processId, 'p_atm_distillation');
});

test('locate: model not loaded yields model_unavailable', async () => {
  const { locateFactory, win } = makeContext();
  const stage = {
    selectStage() {
      setTimeout(() => {
        win.__l4active = true;
        win.__l4 = { loaded: false, hotspotPoint: () => null, selectHotspot() {} };
      }, 5);
    },
    levelHook() { return function () {}; }
  };
  const svc = locateFactory.create({
    D: makeData(), stage, registry,
    onLeave() { win.__l5active = false; },
    timeouts: { exitL5: 200, enterL4: 300, model: 120, verify: 100 }
  });
  const res = await svc.locate({ productId: 'gasoline', routeId: 'r_gasoline_blend', processId: 'p_atm_distillation' });
  assert.equal(res.ok, false);
  assert.equal(res.code, 'model_unavailable');
});

test('locate: cancellation wins over pending wait', async () => {
  const { locateFactory, win } = makeContext();
  const svc = locateFactory.create({
    D: makeData(), registry,
    stage: makeStage(),
    onLeave() { /* keep __l5active true so the wait hangs */ },
    timeouts: { exitL5: 5000, enterL4: 5000, model: 5000, verify: 5000 }
  });
  const p = svc.locate({ productId: 'gasoline', routeId: 'r_gasoline_blend', processId: 'p_atm_distillation' });
  const c = svc.cancel('user cancelled');
  assert.equal(c.code, 'locate_cancelled');
  const res = await p;
  assert.equal(res.ok, false);
  assert.equal(res.code, 'locate_cancelled');
});
