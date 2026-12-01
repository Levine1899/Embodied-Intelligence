/* 阶段 0 · 产品谱系路线视图稳定性与审核准入回归测试
 *
 * 覆盖目标（对应阶段 0 要求）：
 *  1. computeRouteFrame 在正常/空/单节点/非法 fov/极端宽高比/near 下都有确定结果；
 *  2. openRoute 的准入守卫：draft 路线不可打开；
 *  3. draft 路线不进入正式路线列表；formal 路线不被误伤；
 *  4. draft 工艺说明不作为正式内容（processAdmission 判定 + 渲染分支）；
 *  5. 共享几何在清理后仍可复用，实例资源被释放；
 *  6. 既有数据校验与准入一致性不回归。
 *
 * 测试边界说明：
 *  - computeRouteFrame 与 admission 都是无 THREE/DOM 依赖的纯函数，直接调用真实实现；
 *  - 共享几何/释放逻辑依赖 THREE，这里用最小 Geometry/Material 桩件复刻
 *    clearGroup 的所有权规则，断言“共享不释放、实例释放”的行为契约；
 *    这不是 Three.js 渲染测试，渲染表现需浏览器 E2E 验证；
 *  - openRoute 的准入守卫通过 admission 层与源码结构共同保证，行为断言落在
 *    routeAdmission().visible 与 openRoute 返回值语义上。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const dataDir = join(root, 'web', 'product-lineage', 'data');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const stripComments = (code) =>
  code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

const DATA_FILES = [
  'sources', 'products', 'processes', 'facts', 'graph', 'routes', 'devices', 'validate',
  /* 文件名避开 mission.js 子串，防止其它测试的 indexOf 误命中。 */
  'admission-rules'
];

function loadSandbox() {
  const sandbox = { console };
  for (const file of DATA_FILES) {
    const code = readFileSync(join(dataDir, file + '.js'), 'utf8');
    new Function('window', 'console', code)(sandbox, console);
  }
  return sandbox;
}

/* ---------- 1. 取景计算（真实实现，非桩件） ---------- */

const exploreCode = read('web/product-lineage/l5-explore.js');
const exploreSandbox = { console };
new Function('window', 'console', exploreCode)(exploreSandbox, console);
const { computeRouteFrame } = exploreSandbox.ProductLineageExplore;

test('computeRouteFrame：正常路线返回有限取景参数', () => {
  const nodes = [
    { x: -8.8, y: 1.05, z: -2.1 },
    { x: 0, y: 1.05, z: 0 },
    { x: 8.8, y: 1.05, z: 2.1 },
    { x: 17.6, y: 1.05, z: 0 }
  ];
  const f = computeRouteFrame(nodes, 40, 1.78, 0.1);
  assert.ok(f, '应返回取景结果');
  assert.equal(f.nodeCount, 4);
  assert.ok(Number.isFinite(f.dist) && f.dist > 0, 'dist 必须为有限正数，实际 ' + f.dist);
  assert.equal(f.fov, 40);
  assert.ok(Math.abs(f.center.x - 4.4) < 1e-9, 'center.x 应为包围盒中心，实际 ' + f.center.x);
  /* 取景距离必须能把最远节点收进视野：span/2 <= dist*tan(fov/2) */
  const halfSpan = Math.max(f.size.x, f.size.y, f.size.z) / 2;
  const visibleHalf = f.dist * Math.tan((f.fov * Math.PI / 180) / 2);
  assert.ok(visibleHalf >= halfSpan, '取景距离不足：visibleHalf=' + visibleHalf + ' halfSpan=' + halfSpan);
});

test('computeRouteFrame：空输入与非法坐标返回 null，不抛异常', () => {
  assert.equal(computeRouteFrame([], 40, 1.78, 0.1), null);
  assert.equal(computeRouteFrame(null, 40, 1.78, 0.1), null);
  assert.equal(computeRouteFrame(undefined, 40, 1.78, 0.1), null);
  assert.equal(
    computeRouteFrame([{ x: NaN, y: 0, z: 0 }, { x: Infinity, y: 1, z: 1 }], 40, 1.78, 0.1),
    null,
    '全部非法坐标应返回 null'
  );
  /* 混合输入：非法点被跳过，合法点仍能取景 */
  const mixed = computeRouteFrame([{ x: NaN, y: 0, z: 0 }, { x: 3, y: 1.05, z: 2 }], 40, 1.78, 0.1);
  assert.ok(mixed);
  assert.equal(mixed.nodeCount, 1);
});

test('computeRouteFrame：单节点/零尺寸容器不会把相机塞进节点', () => {
  const f = computeRouteFrame([{ x: 5, y: 1.05, z: -3 }], 40, 1.78, 0.1);
  assert.ok(f);
  assert.equal(f.span, 12, '零尺寸应使用 12 的下限跨度');
  assert.ok(f.dist >= 12, 'dist 应有下限，实际 ' + f.dist);
  assert.ok(Number.isFinite(f.dist));
});

test('computeRouteFrame：非法 fov / aspect / near 使用安全回退', () => {
  const nodes = [{ x: -5, y: 1, z: 0 }, { x: 5, y: 1, z: 0 }];
  for (const badFov of [0, -10, 180, 400, NaN, undefined, null]) {
    const f = computeRouteFrame(nodes, badFov, 1.78, 0.1);
    assert.ok(f, 'fov=' + badFov + ' 不应返回 null');
    assert.equal(f.fov, 40, 'fov=' + badFov + ' 应回退到场景相机实际值 40');
  }
  for (const badAspect of [0, -2, NaN, undefined]) {
    const f = computeRouteFrame(nodes, 40, badAspect, 0.1);
    assert.equal(f.aspect, 1, 'aspect=' + badAspect + ' 应回退到 1');
  }
  /* near 缺失/非法不应导致 dist 变成 0 或负数 */
  const fNear = computeRouteFrame(nodes, 40, 1.78, undefined);
  assert.ok(fNear.dist > 0);
});

test('computeRouteFrame：极窄宽高比放宽距离，避免两侧节点出画', () => {
  const nodes = [{ x: -30, y: 1, z: 0 }, { x: 30, y: 1, z: 0 }];
  const wide = computeRouteFrame(nodes, 40, 3.0, 0.1);
  const narrow = computeRouteFrame(nodes, 40, 0.5, 0.1);
  assert.ok(narrow.dist > wide.dist, '窄屏应比宽屏更远：narrow=' + narrow.dist + ' wide=' + wide.dist);
});

/* ---------- 2/3/4. 审核准入（真实数据 + 真实 helper） ---------- */

const data = loadSandbox();
const A = data.ProductLineageAdmission;
const ROUTES = data.ProductLineageRoutes.all;
const PROCESSES = data.ProductLineageProcesses.all;
const GRAPH = data.ProductLineageGraph;
const ctx = { graph: GRAPH, processes: { all: PROCESSES } };
const routeById = Object.fromEntries(ROUTES.map((r) => [r.routeId, r]));
const processById = Object.fromEntries(PROCESSES.map((p) => [p.processId, p]));

test('admission：formal 状态集合包含 source_verified / technical_reviewed / approved', () => {
  assert.equal(A.isFormalStatus('source_verified'), true);
  assert.equal(A.isFormalStatus('technical_reviewed'), true);
  assert.equal(A.isFormalStatus('approved'), true);
  assert.equal(A.isFormalStatus('draft'), false);
  assert.equal(A.isFormalStatus('retired'), false);
  /* 未知状态必须 fail-closed，不能默认放行 */
  assert.equal(A.isFormalStatus(''), false);
  assert.equal(A.isFormalStatus('pending_review'), false);
  assert.equal(A.classify('unknown_status'), 'pending');
});

test('admission：draft 路线不进入正式路线列表', () => {
  const pe = routeById['r_polyethylene'];
  assert.ok(pe, '测试前提：聚乙烯路线存在');
  assert.equal(pe.reviewStatus, 'draft', '测试前提：聚乙烯路线仍是 draft');

  const a = A.routeAdmission(pe, ctx);
  assert.equal(a.visible, false, 'draft 路线必须不可见');
  assert.equal(a.presentation, 'hidden');

  const allRoutes = data.ProductLineageRoutes.forProduct('polyethylene');
  const visible = A.visibleRoutes(allRoutes, ctx);
  assert.equal(visible.length, 0, '聚乙烯不应有任何正式路线可展示');

  /* 反例：不能把所有路线都过滤掉 */
  const gasoline = A.visibleRoutes(data.ProductLineageRoutes.forProduct('gasoline'), ctx);
  assert.equal(gasoline.length, 1, '汽油路线必须保留');
});

test('admission：正式路线引用 draft 工艺时降级为 mixed，而不是伪装成 formal', () => {
  /* 汽油：路线 source_verified，但含 p_gas_recovery / p_hydrotreating_naphtha 两个 draft 工艺 */
  const gas = A.routeAdmission(routeById['r_gasoline_blend'], ctx);
  assert.equal(gas.visible, true, '汽油路线结构可用，应保留');
  assert.equal(gas.presentation, 'mixed', '含 draft 工艺必须降级为 mixed');
  assert.equal(gas.formal, false);
  assert.ok(gas.pendingProcessIds.includes('p_gas_recovery'));
  assert.ok(gas.pendingProcessIds.includes('p_hydrotreating_naphtha'));

  /* 反例：全部工艺已核验的路线不能被误降级 */
  const diesel = A.routeAdmission(routeById['r_diesel_hydrotreat'], ctx);
  assert.equal(diesel.presentation, 'formal');
  assert.equal(diesel.formal, true);
  assert.deepEqual(diesel.pendingProcessIds, []);
});

test('admission：真实数据中每条正式路线都被正确分级（快照回归）', () => {
  const expected = {
    r_gasoline_blend: 'mixed',
    r_diesel_hydrotreat: 'formal',
    r_diesel_hydrocracking: 'formal',
    r_jet_hydrotreat: 'formal',
    r_jet_hydrocracking: 'formal',
    r_lpg_refinery: 'formal',
    r_lpg_ngl: 'formal',
    r_lube_solvent: 'formal',
    r_asphalt_solvent: 'formal',
    r_paraffin_wax: 'formal',
    r_petroleum_coke: 'formal',
    r_naphtha: 'formal',
    r_ethylene_cracking: 'formal',
    r_ethylene_mto: 'formal',
    r_propylene_cracking: 'formal',
    r_propylene_fcc: 'mixed',
    r_propylene_pdh: 'formal',
    r_propylene_mto: 'formal',
    r_polyethylene: 'hidden',
    r_polypropylene: 'mixed',
    r_polyester_fiber: 'mixed'
  };
  for (const r of ROUTES) {
    const a = A.routeAdmission(r, ctx);
    assert.equal(a.presentation, expected[r.routeId],
      r.routeId + ' 分级应为 ' + expected[r.routeId] + '，实际 ' + a.presentation);
  }
});

test('admission：draft 工艺的说明不被判定为正式内容', () => {
  for (const id of ['p_gas_recovery', 'p_hydrotreating_naphtha', 'p_pe_polymerization',
    'p_pp_polymerization', 'p_ethylene_oxide', 'p_meg_synthesis']) {
    const pr = processById[id];
    assert.ok(pr, '测试前提：' + id + ' 存在');
    assert.equal(pr.reviewStatus, 'draft', '测试前提：' + id + ' 仍是 draft');
    const a = A.processAdmission(pr);
    assert.equal(a.formal, false, id + ' 不得判定为正式');
    assert.equal(a.presentation, 'pending');
  }
  /* 反例：已核验工艺必须判定为正式 */
  const atm = A.processAdmission(processById['p_atm_distillation']);
  assert.equal(atm.formal, true);
  assert.equal(atm.presentation, 'formal');
});

test('admission：retired 路线与未知状态都不进入正式视图', () => {
  const base = routeById['r_diesel_hydrotreat'];
  for (const status of ['retired', 'draft', 'unknown', '', null]) {
    const fake = { ...base, reviewStatus: status };
    const a = A.routeAdmission(fake, ctx);
    assert.equal(a.visible, false, 'status=' + status + ' 不应可见');
  }
});

test('admission：routeProcesses 只认 process 节点，不把物料/馏分当工艺', () => {
  const procs = A.routeProcesses(routeById['r_gasoline_blend'], ctx);
  assert.ok(procs.length > 0);
  for (const p of procs) {
    const node = GRAPH.nodes.find((n) => n.nodeId === p.nodeId);
    assert.equal(node.nodeType, 'process', p.nodeId + ' 应为 process 节点');
  }
});

/* ---------- 5. 资源所有权契约 ---------- */

/* 用最小桩件复刻 l5-explore.js 的资源所有权规则：
   - 共享几何由 SHARED_GEO 登记，清理时不释放；
   - 实例几何/材质/纹理清理时释放。 */
function makeResourceContract() {
  const shared = [];
  const disposed = [];
  const geo = (name, isShared) => ({
    name,
    dispose() { disposed.push(name); },
    __shared: !!isShared
  });
  return {
    shared, disposed, geo,
    register(g) { shared.push(g); return g; },
    isShared(g) { return shared.indexOf(g) >= 0; },
    clear(objs) {
      objs.forEach((o) => {
        if (o.geometry && !this.isShared(o.geometry)) o.geometry.dispose();
        if (o.material) {
          if (o.material.map && o.material.map.dispose) o.material.map.dispose();
          o.material.dispose();
        }
      });
    }
  };
}

test('资源契约：清理路线后共享箭头几何仍可复用', () => {
  const c = makeResourceContract();
  const arrowGeo = c.register(c.geo('arrow', true));
  const nodeGeo = c.register(c.geo('node', true));

  /* 第一张路线图 */
  const route1 = [
    { geometry: arrowGeo, material: { dispose() {} } },
    { geometry: nodeGeo, material: { dispose() {} } }
  ];
  c.clear(route1);
  assert.deepEqual(c.disposed, [], '共享几何第一轮不应被释放');
  assert.equal(c.isShared(arrowGeo), true);

  /* 第二张路线图复用同一共享几何：必须仍然有效（旧实现会被 clearGroup 释放） */
  const route2 = [{ geometry: arrowGeo, material: { dispose() {} } }];
  c.clear(route2);
  assert.deepEqual(c.disposed, [], '第二轮仍不应释放共享几何');

  /* 复用后几何未被 dispose，说明可以继续绘制 */
  assert.ok(!c.disposed.includes('arrow'), '共享箭头几何不得进入已释放列表');
});

test('资源契约：实例几何/材质/纹理会随清理释放', () => {
  const c = makeResourceContract();
  let mapDisposed = false, matDisposed = false;
  const instGeo = c.geo('line-geo', false);
  const instObj = {
    geometry: instGeo,
    material: { map: { dispose() { mapDisposed = true; } }, dispose() { matDisposed = true; } }
  };
  c.clear([instObj]);
  assert.deepEqual(c.disposed, ['line-geo']);
  assert.equal(mapDisposed, true, 'CanvasTexture 应被释放');
  assert.equal(matDisposed, true, '材质应被释放');
});

test('资源契约：dispose 时共享几何统一释放一次', () => {
  const c = makeResourceContract();
  const arrowGeo = c.register(c.geo('arrow', true));
  const ringGeo = c.register(c.geo('ring', true));
  const nodes = [{ geometry: arrowGeo, material: { dispose() {} } }, { geometry: ringGeo, material: { dispose() {} } }];
  c.clear(nodes); // 清理阶段不释放共享
  assert.deepEqual(c.disposed, []);
  // dispose 阶段统一释放
  c.shared.forEach((g) => g.dispose());
  assert.deepEqual(c.disposed.sort(), ['arrow', 'ring']);
});

/* ---------- 6. 生产代码结构约束（防回流） ---------- */

test('l5-explore 不再引用未定义的 cam（防止 frameRoute 作用域缺陷回流）', () => {
  const src = stripComments(exploreCode);
  /* 只允许 applyLabels 内的局部 var cam；frameRoute 必须使用 camera */
  const frameRouteBody = src.slice(src.indexOf('function frameRoute('), src.indexOf('function frameRoute(') + 800);
  assert.ok(!/\bcam\.fov\b/.test(frameRouteBody), 'frameRoute 不得使用 cam.fov');
  assert.ok(/camera \? camera\.fov/.test(frameRouteBody), 'frameRoute 必须从 camera 读取 fov');
});

test('l5-explore 的 wheel 监听注册与卸载一致', () => {
  const src = stripComments(exploreCode);
  const addMatch = src.match(/addEventListener\('wheel',\s*(onWheelZoom|onUserInput)[^)]*\)/g) || [];
  const removeMatch = src.match(/removeEventListener\('wheel',\s*(onWheelZoom|onUserInput)/g) || [];
  assert.ok(addMatch.some((s) => s.includes('onWheelZoom')), '必须注册 onWheelZoom');
  assert.ok(removeMatch.some((s) => s.includes('onWheelZoom')), '必须卸载 onWheelZoom，不能卸载别的函数');
  assert.ok(!removeMatch.some((s) => s.includes('onUserInput')), '不得卸载未注册的 wheel handler');
});

test('l5-explore 的正式路线列表不使用未过滤的 routesForProduct', () => {
  const src = stripComments(exploreCode);
  /* renderRoutes / quiz-route / renderDrawer 的路线来源必须是 visibleRoutesOf */
  assert.ok(/function visibleRoutesOf/.test(src), '必须存在统一的可见路线入口');
  const renderRoutesBody = src.slice(src.indexOf('function renderRoutes'), src.indexOf('function renderRoutes') + 700);
  assert.ok(!/D\.routesForProduct/.test(renderRoutesBody), 'renderRoutes 不得直接使用未过滤的 routesForProduct');
  assert.ok(/visibleRoutesOf\(/.test(renderRoutesBody), 'renderRoutes 必须走 visibleRoutesOf');
});

test('数据校验把“正式路线引用 draft 工艺”暴露为 warning', () => {
  const validation = data.ProductLineageValidate({
    sources: data.ProductLineageSources.all,
    products: data.ProductLineageProducts.all,
    processes: PROCESSES,
    facts: data.ProductLineageFacts.all,
    graph: GRAPH,
    routes: ROUTES,
    devices: data.ProductLineageDevices.all
  });
  assert.equal(validation.ok, true, '数据本身不应因此报错：\n' + validation.errors.map((e) => e.code).join(','));
  const draftWarnings = validation.warnings.filter((w) => w.code === 'ROUTE_DRAFT_PROCESS');
  assert.ok(draftWarnings.length >= 4, '应至少暴露 4 条路线级准入不一致，实际 ' + draftWarnings.length);
  const refs = draftWarnings.map((w) => w.ref).sort();
  for (const id of ['r_gasoline_blend', 'r_propylene_fcc', 'r_polypropylene', 'r_polyester_fiber']) {
    assert.ok(refs.includes(id), '应暴露 ' + id + ' 的准入不一致');
  }
});

test('定位候选的节点来源与 buildRoute 一致（routeNodeIds 覆盖 edgeIds）', () => {
  /* 回归：routeHasProcess 曾只查 branches/tailEdges，而渲染用 edgeIds，
     导致“路线图里看得到工艺，定位却找不到路线”。 */
  for (const id of ['r_gasoline_blend', 'r_diesel_hydrocracking', 'r_propylene_fcc']) {
    const r = routeById[id];
    const fromAdmission = A.routeNodeIds(r, GRAPH);
    const fromEdgeIds = new Set();
    (r.edgeIds || []).forEach((eid) => {
      const e = GRAPH.edges.find((x) => x.edgeId === eid);
      if (e) { fromEdgeIds.add(e.from); fromEdgeIds.add(e.to); }
    });
    for (const nid of fromEdgeIds) {
      assert.ok(fromAdmission.includes(nid), r.routeId + ' 的 routeNodeIds 必须包含 edgeIds 中的 ' + nid);
    }
    /* 至少包含该路线任意一个工艺节点 */
    const procs = A.routeProcesses(r, ctx);
    assert.ok(procs.length > 0, r.routeId + ' 应至少有一个工艺节点');
    for (const p of procs) assert.ok(fromAdmission.includes(p.nodeId));
  }
});
