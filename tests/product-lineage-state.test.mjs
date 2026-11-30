import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const SOURCE = new URL('../web/product-lineage/state.js', import.meta.url);

function memoryStorage() {
  const map = new Map();
  return {
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(String(key), String(value)); },
    removeItem(key) { map.delete(String(key)); },
    get size() { return map.size; }
  };
}

function load(storage) {
  const code = fs.readFileSync(SOURCE, 'utf8');
  const win = { sessionStorage: storage || memoryStorage() };
  /* 在宿主 realm 里执行，模拟浏览器页面：避免 vm 跨 realm 数组原型导致 deepStrictEqual 误判。 */
  const run = new Function('window', code);
  run(win);
  return win.ProductLineageState;
}

test('defaults are blank and stable', () => {
  const state = load().get();
  assert.equal(state.version, 1);
  assert.deepEqual(state.products, []);
  assert.equal(state.mode, 'challenge');
  assert.equal(state.routeId, null);
  assert.equal(state.processId, null);
  assert.equal(state.productId, null);
  assert.equal(state.exploreView, 'overview');
  assert.equal(state.category, 'all');
  assert.equal(state.drawerOpen, false);
  assert.equal(state.completed, false);
});

test('explore fields survive a reload and ignore invalid values', () => {
  const storage = memoryStorage();
  const first = load(storage);
  first.update({ productId: 'gasoline', exploreView: 'route', category: 'refining_product', drawerOpen: true });
  const state = load(storage).get();
  assert.equal(state.productId, 'gasoline');
  assert.equal(state.exploreView, 'route');
  assert.equal(state.category, 'refining_product');
  assert.equal(state.drawerOpen, true);

  const api = load(memoryStorage());
  api.update({ exploreView: 'bogus', category: 'bogus' });
  assert.equal(api.get().exploreView, 'overview');
  assert.equal(api.get().category, 'all');
  api.update({ productId: null });
  assert.equal(api.get().productId, null);
});

test('products are normalized: integers only, deduped, bounded', () => {
  const api = load();
  const state = api.setProducts([1, 1, 2, '3', -1, 'x', 3.5, 100, 999]);
  assert.deepEqual(state.products, [1, 2, 3]);
});

test('add/remove keep legacy "select only adds" semantics', () => {
  const api = load();
  api.addProduct(4);
  api.addProduct(4);
  api.addProduct(7);
  assert.deepEqual(api.get().products, [4, 7]);
  api.removeProduct(4);
  assert.deepEqual(api.get().products, [7]);
});

test('mode and completion only accept known values', () => {
  const api = load();
  api.setMode('explore');
  assert.equal(api.get().mode, 'explore');
  api.setMode('bogus');
  assert.equal(api.get().mode, 'explore');
  api.setCompleted(true);
  assert.equal(api.get().completed, true);
});

test('state survives a reload through sessionStorage', () => {
  const storage = memoryStorage();
  const first = load(storage);
  first.setProducts([0, 5]);
  first.setMode('explore');
  first.setRoute('route:fuel', 'process:atmospheric_tower');

  const second = load(storage);
  const state = second.get();
  assert.deepEqual(state.products, [0, 5]);
  assert.equal(state.mode, 'explore');
  assert.equal(state.routeId, 'route:fuel');
  assert.equal(state.processId, 'process:atmospheric_tower');
});

test('corrupt or version-mismatched storage falls back to blank', () => {
  const storage = memoryStorage();
  storage.setItem('kepu.productLineage.v1', '{not json');
  assert.deepEqual(load(storage).get().products, []);

  storage.setItem('kepu.productLineage.v1', JSON.stringify({ version: 2, products: [1] }));
  assert.deepEqual(load(storage).get().products, []);
});

test('reset clears both memory and storage', () => {
  const storage = memoryStorage();
  const api = load(storage);
  api.setProducts([1]);
  api.setCompleted(true);
  api.reset();
  assert.deepEqual(api.get().products, []);
  assert.equal(api.get().completed, false);
  assert.equal(storage.size, 0);
});

test('subscribe fires and can be cancelled', () => {
  const api = load();
  const seen = [];
  const off = api.subscribe((snap) => seen.push(snap.products.length));
  api.setProducts([2]);
  off();
  api.setProducts([2, 3]);
  assert.deepEqual(seen, [1]);
});
