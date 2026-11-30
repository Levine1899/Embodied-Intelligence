/* 阶段 7 · 外部静态审查 P1/P2 修复的回归测试
 *
 * 覆盖：
 *  - P1-01 M5 只接受“本次新增 + 石油路线产品”；玻璃/棉花/水泥/食盐不得完成；
 *  - P1-02 烷基化不再把整股 LPG 直接作为进料，改为 LPG → 气体分馏 → C4 馏分；
 *  - P1-03 丙烯路线包含 FCC 来源，且 PDH/MTO 仍为替代路线；
 *  - P1-04 产品详情只展示已核验事实，draft 内容不再冒充已核验；
 *  - P2-01/P2-02 L4 返回后清理上下文、定位失败有回退。
 *
 * 不启动浏览器；数据用与 product-lineage-data.test.mjs 相同的 IIFE 加载方式。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const stripComments = (code) =>
  code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

const L5 = stripComments(read('web/levels/l5.js'));
const MISSION = stripComments(read('web/mission.js'));
const EXPLORE = stripComments(read('web/product-lineage/l5-explore.js'));
const LOCATE = stripComments(read('web/product-lineage/locate.js'));
const L4 = stripComments(read('web/levels/l4.js'));

function loadData() {
  const sandbox = { console };
  for (const file of ['sources', 'products', 'processes', 'facts', 'graph', 'routes', 'devices']) {
    const code = readFileSync(join(root, 'web/product-lineage/data', file + '.js'), 'utf8');
    new Function('window', 'console', code)(sandbox, console);
  }
  return sandbox;
}
const data = loadData();

test('P1-01 M5 只接受新增的石油路线产品', () => {
  const glass = ['glass', 'cotton', 'cement', 'salt'];
  for (const id of glass) {
    const m = L5.match(new RegExp("id: '" + id + "',\\s*name: '[^']+',\\s*oil: (true|false)"));
    assert.ok(m, 'L5 ITEMS 应包含 ' + id);
    assert.equal(m[1], 'false', id + ' 必须是 oil:false');
  }
  for (const id of ['gasoline', 'diesel', 'jet_fuel', 'asphalt', 'plastics', 'paraffin_wax']) {
    const m = L5.match(new RegExp("id: '" + id + "',\\s*name: '[^']+',\\s*oil: (true|false)"));
    assert.ok(m, 'L5 ITEMS 应包含 ' + id);
    assert.equal(m[1], 'true', id + ' 必须是 oil:true');
  }
  assert.match(L5, /lastPick = \{ index: i, id: it\.id, name: it\.name, oil: !!it\.oil, picked: !wasPicked \}/);
  assert.match(MISSION, /var lp = \(global\.__l5 && global\.__l5\.lastPick\) \|\| null;/);
  assert.match(MISSION, /if \(!lp\.oil\)/);
  assert.match(MISSION, /picked\.indexOf\(lp\.index\) >= 0/);
  assert.match(MISSION, /不是石油路线产品/);
  assert.match(MISSION, /mode !== 'challenge'/);
});

test('P1-02 烷基化进料改为 C4 馏分，汽油路线不再直连整股 LPG', () => {
  const p = data.ProductLineageProcesses.all;
  const alk = p.find((x) => x.processId === 'p_alkylation');
  const gas = p.find((x) => x.processId === 'p_gas_recovery');
  assert.ok(alk && gas, '需要烷基化与气体分馏工艺');
  assert.deepEqual(alk.inputs, ['n_c4_fraction'], '烷基化进料应为 C4 馏分');
  assert.ok(!alk.inputs.includes('n_lpg'), '烷基化不得直接吃整股 LPG');
  assert.deepEqual(gas.inputs, ['n_lpg']);
  assert.deepEqual(gas.outputs, ['n_c3_fraction', 'n_c4_fraction']);

  const edges = data.ProductLineageGraph.edges.map((e) => e.edgeId);
  for (const id of ['e_gr_feed', 'e_gr_c3', 'e_gr_c4', 'e_alk_feed_c4']) {
    assert.ok(edges.includes(id), '缺少边 ' + id);
  }
  assert.ok(!edges.includes('e_alk_feed'), '旧的 LPG→烷基化边必须删除');

  const blend = data.ProductLineageRoutes.all.find((r) => r.routeId === 'r_gasoline_blend');
  const branch = blend.branches.find((b) => b.branchId === 'b_alkylate');
  assert.ok(branch.edges.includes('e_gr_feed') && branch.edges.includes('e_gr_c4'));
  assert.ok(!branch.edges.includes('e_alk_feed'));

  const f = data.ProductLineageFacts.all.find((x) => x.factId === 'f_alkyl_role');
  assert.match(f.factText, /异丁烷/);
  assert.match(f.factText, /整股 LPG 不能直接作为烷基化进料/);
});

test('P1-03 丙烯有 FCC 路线，FCC 气体经分馏到 C3', () => {
  const prop = data.ProductLineageProducts.all.find((x) => x.productId === 'propylene');
  assert.ok(prop.routeIds.includes('r_propylene_fcc'), '丙烯 routeIds 必须包含 FCC 路线');

  const routes = data.ProductLineageRoutes.all;
  const fcc = routes.find((r) => r.routeId === 'r_propylene_fcc');
  const pdh = routes.find((r) => r.routeId === 'r_propylene_pdh');
  const mto = routes.find((r) => r.routeId === 'r_propylene_mto');
  assert.ok(fcc && pdh && mto);
  assert.equal(pdh.kind, 'alternative', 'PDH 仍应是替代路线');
  assert.equal(mto.kind, 'alternative', 'MTO 仍应是替代路线');
  for (const id of ['e_fcc_feed_vgo', 'e_fcc_lpg', 'e_gr_feed', 'e_gr_c3', 'e_c3_feed', 'e_c3_propylene']) {
    assert.ok(fcc.edgeIds.includes(id), 'FCC 丙烯路线缺少 ' + id);
  }
});

test('P1-04 产品详情只渲染已核验事实', () => {
  assert.match(EXPLORE, /function textsOf\(type\)/);
  assert.match(EXPLORE, /reviewStatus === 'source_verified'/);
  assert.match(EXPLORE, /尚未完成来源核验，暂不展示/);
  assert.match(EXPLORE, /verifiedFacts/);
  /* 用户要求移除“来源已核验”等徽标：详情抽屉不再渲染状态标签。 */
  assert.ok(!/pl5-badges/.test(EXPLORE), '详情抽屉不再渲染来源徽标');
  assert.ok(!/部分待核验/.test(EXPLORE), '详情抽屉不再渲染核验状态文案');
  /* 不得再无条件读取产品级 definition/characteristics/uses */
  assert.ok(!/esc\(p\.definition\)/.test(EXPLORE), '不得直接渲染 p.definition');
  assert.ok(!/esc\(p\.characteristics\)/.test(EXPLORE), '不得直接渲染 p.characteristics');
});

test('P2-01/P2-02 返回清理与定位失败回退已接入', () => {
  assert.match(LOCATE, /function recoverAfterFailure\(/);
  assert.match(LOCATE, /function clearReturn\(/);
  assert.match(LOCATE, /notifyL4Exit/);
  assert.match(L4, /__plLocate\.notifyL4Exit\(\)/);
  assert.ok((LOCATE.match(/recoverAfterFailure\(/g) || []).length >= 5, '失败分支应统一走恢复逻辑');
});
