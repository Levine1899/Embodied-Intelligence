/* 阶段 2 · 产品展品视觉配置回归测试
 *
 * 目标：
 *  1. 14 个正式 productId 都有视觉配置，且没有未知 ID；
 *  2. 视觉配置不夹带 facts / 审核结论字段，知识仍只来自 ProductLineageData；
 *  3. 模型库不引入自动旋转、定时器或挑战模式写入（select_product / picked）。
 *
 * 边界：这里只验证静态配置与职责边界，不启动 WebGL；
 *       模型几何、拾取与详情行为由浏览器 E2E 验证。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const visualsPath = join(root, 'web', 'product-lineage', 'product-visuals.js');
const source = readFileSync(visualsPath, 'utf8');
const stripComments = (code) =>
  code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

const sandbox = { THREE: {}, console };
new Function('window', 'console', source)(sandbox, console);
const ProductVisuals = sandbox.ProductVisuals;

const EXPECTED = [
  'gasoline', 'diesel', 'jet_fuel', 'lpg', 'lube_base_oil', 'asphalt', 'paraffin_wax',
  'petroleum_coke', 'naphtha', 'ethylene', 'propylene', 'polyethylene',
  'polypropylene', 'synthetic_fiber'
];

test('14 个产品 ID 与视觉配置一一对应', () => {
  assert.ok(ProductVisuals, 'ProductVisuals 应挂到 window');
  assert.deepEqual(Object.keys(ProductVisuals.config).sort(), EXPECTED.slice().sort());
  for (const id of EXPECTED) {
    assert.equal(ProductVisuals.has(id), true, id + ' 应有视觉配置');
    assert.ok(ProductVisuals.config[id].model, id + ' 必须有模型类型');
    assert.ok(ProductVisuals.shortFor(id), id + ' 必须有短名');
    assert.ok(ProductVisuals.captionFor(id), id + ' 必须有形态说明');
  }
});

test('视觉配置不夹带事实或审核字段', () => {
  const forbidden = ['definition', 'facts', 'factText', 'sourceRefs', 'reviewStatus', 'routeIds'];
  for (const id of EXPECTED) {
    const cfg = ProductVisuals.config[id];
    for (const key of forbidden) {
      assert.equal(key in cfg, false, id + ' 不应包含 ' + key);
    }
  }
});

test('模型库不写挑战模式，也不包含自动旋转', () => {
  const code = stripComments(source);
  assert.equal(/select_product|\bpicked\b/.test(code), false, '产品视觉库不得写挑战模式状态');
  assert.equal(/autoRotate|requestAnimationFrame|setInterval/.test(code), false, '产品视觉库不得自带旋转/帧循环');
});

test('未知 productId 返回 null，由生产全景回退球体', () => {
  assert.equal(ProductVisuals.build('unknown_product', null), null);
  assert.equal(ProductVisuals.has('unknown_product'), false);
});
