import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/* 阶段 1：产品谱系数据完整性测试。
 *
 * 数据文件是浏览器 IIFE（挂 window.*），这里用 new Function('window', code) 在宿主 realm 里执行，
 * 避免 vm 跨 realm 的数组/对象原型差异导致 deepStrictEqual 误判。
 */
const here = dirname(fileURLToPath(import.meta.url));
const dataDir = resolve(here, '..', 'web', 'product-lineage', 'data');
const FILES = [
  'sources.js',
  'products.js',
  'processes.js',
  'facts.js',
  'graph.js',
  'routes.js',
  'devices.js',
  'validate.js'
];

function loadData() {
  const sandbox = { console };
  for (const file of FILES) {
    const code = readFileSync(join(dataDir, file), 'utf8');
    const run = new Function('window', 'console', code);
    run(sandbox, console);
  }
  return sandbox;
}

const data = loadData();
const validate = data.ProductLineageValidate;
const validation = validate({
  sources: data.ProductLineageSources.all,
  products: data.ProductLineageProducts.all,
  processes: data.ProductLineageProcesses.all,
  facts: data.ProductLineageFacts.all,
  graph: data.ProductLineageGraph,
  routes: data.ProductLineageRoutes.all,
  devices: data.ProductLineageDevices.all
});

test('八个数据模块均已加载并挂到 window', () => {
  assert.equal(typeof data.ProductLineageSources, 'object');
  assert.equal(typeof data.ProductLineageProducts, 'object');
  assert.equal(typeof data.ProductLineageProcesses, 'object');
  assert.equal(typeof data.ProductLineageFacts, 'object');
  assert.equal(typeof data.ProductLineageGraph, 'object');
  assert.equal(typeof data.ProductLineageRoutes, 'object');
  assert.equal(typeof data.ProductLineageDevices, 'object');
  assert.equal(typeof validate, 'function');
});

test('数据校验通过（DAG/来源/事实/路线/设备）', () => {
  assert.deepEqual(validation.errors, [], '校验错误：\n' + validation.errors.map((e) => e.code + ' ' + e.message).join('\n'));
  assert.equal(validation.ok, true);
});

test('首期范围数量正确', () => {
  assert.equal(data.ProductLineageProducts.all.length, 14);
  assert.equal(data.ProductLineageSources.all.length, 23);
  assert.equal(data.ProductLineageProcesses.all.length, 29);
  assert.equal(data.ProductLineageRoutes.all.length, 20);
  assert.equal(data.ProductLineageGraph.nodes.length, 73);
  assert.equal(data.ProductLineageGraph.edges.length, 87);
  assert.equal(data.ProductLineageDevices.all.length, 29);
});

test('A/B/C 三类产品齐全且层级不混', () => {
  const byId = Object.fromEntries(data.ProductLineageProducts.all.map((p) => [p.productId, p]));
  assert.equal(byId.gasoline.tier, 'A');
  assert.equal(byId.diesel.tier, 'A');
  assert.equal(byId.jet_fuel.tier, 'A');
  ['lpg', 'lube_base_oil', 'asphalt', 'paraffin_wax', 'petroleum_coke'].forEach((id) => assert.equal(byId[id].tier, 'B'));
  ['naphtha', 'ethylene', 'propylene', 'polyethylene', 'polypropylene', 'synthetic_fiber'].forEach((id) => assert.equal(byId[id].tier, 'C'));
  assert.equal(byId.naphtha.category, 'petrochemical_feedstock');
  assert.equal(byId.ethylene.category, 'chemical_intermediate');
  assert.equal(byId.polyethylene.category, 'downstream_material');
  assert.equal(byId.synthetic_fiber.category, 'downstream_material');
});

test('汽油是多组分调合路线，而不是单线', () => {
  const route = data.ProductLineageRoutes.get('r_gasoline_blend');
  assert.ok(route, '缺少 r_gasoline_blend');
  assert.ok(route.branches.length >= 5, '汽油调合路线至少应有 5 条组分分支');
  const blendIns = data.ProductLineageGraph.edges.filter((e) => e.to === 'n_gasoline_blend' && e.relation === 'blend_component');
  assert.ok(blendIns.length >= 5, '汽油调合池至少应有 5 条 blend_component 输入');
  assert.equal(route.mergeNode, 'n_gasoline_blend');
});

test('替代路线单独表达，且不是串联必经步骤', () => {
  const alternatives = data.ProductLineageRoutes.all.filter((r) => r.kind === 'alternative');
  assert.ok(alternatives.length >= 4, '至少应有 NGL/PDH/MTO 等替代路线');
  for (const route of alternatives) {
    const hasAltEdge = route.edgeIds.some((id) => {
      const edge = data.ProductLineageGraph.edges.find((e) => e.edgeId === id);
      return edge && edge.relation === 'alternative';
    });
    assert.equal(hasAltEdge, true, route.routeId + ' 缺少 alternative 边');
  }
});

test('下游化工材料不直接挂在常减压蒸馏下', () => {
  const forbidden = new Set(['n_p_atm_distillation', 'n_p_vacuum_distillation']);
  ['n_ethylene', 'n_propylene', 'n_polyethylene', 'n_polypropylene', 'n_synthetic_fiber'].forEach((target) => {
    const bad = data.ProductLineageGraph.edges.filter((e) => e.to === target && forbidden.has(e.from));
    assert.deepEqual(bad, [], target + ' 被错误地直接连到常减压蒸馏');
  });
});

test('每条产品都至少有一条路线与一条事实', () => {
  for (const product of data.ProductLineageProducts.all) {
    assert.ok(product.routeIds.length >= 1, product.productId + ' 缺少路线');
    assert.ok(product.factIds.length >= 1, product.productId + ' 缺少事实');
    for (const routeId of product.routeIds) {
      const route = data.ProductLineageRoutes.get(routeId);
      assert.ok(route, product.productId + ' 引用了不存在的路线 ' + routeId);
      assert.equal(route.productId, product.productId);
    }
  }
});

test('设备映射：只有常压塔/减压塔可定位，其余显式 none', () => {
  const locatable = data.ProductLineageDevices.locatableProcessIds().sort();
  assert.deepEqual(locatable, ['p_atm_distillation', 'p_vacuum_distillation']);
  for (const mapping of data.ProductLineageDevices.all) {
    assert.ok(['verified', 'partial', 'visual_only', 'none'].includes(mapping.mappingStatus), mapping.mappingId + ' mappingStatus 非法');
    if (!mapping.locatable) assert.equal(mapping.mappingStatus, 'none', mapping.mappingId + ' 不可定位却未标 none');
  }
});

test('事实来源等级：source_verified 不含 D 级来源', () => {
  const sourceById = Object.fromEntries(data.ProductLineageSources.all.map((s) => [s.sourceId, s]));
  for (const fact of data.ProductLineageFacts.all) {
    if (fact.reviewStatus !== 'source_verified') continue;
    for (const sid of fact.sourceRefs) {
      const source = sourceById[sid];
      assert.ok(source, fact.factId + ' 引用了不存在的来源 ' + sid);
      assert.notEqual(source.grade, 'D', fact.factId + ' 仅由 D 级来源支撑却标为 source_verified');
    }
  }
});

test('探索/挑战隔离相关契约未泄漏到数据层', () => {
  // 阶段 1 只产出数据；不得出现把产品直接绑定到某台装置已加载模型的声明。
  for (const mapping of data.ProductLineageDevices.all) {
    if (mapping.locatable) {
      assert.ok(mapping.modelPath && mapping.modelPath.endsWith('.obj'), mapping.mappingId + ' 声称可定位却没有模型资源');
    }
  }
});
