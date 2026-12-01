#!/usr/bin/env node
/* 石油产品谱系 · 数据校验 CLI（阶段 1）
 *
 * 用法：
 *   node scienceagent/tools/validate-product-lineage.mjs
 *   node scienceagent/tools/validate-product-lineage.mjs --json
 *   node scienceagent/tools/validate-product-lineage.mjs --quiet
 *
 * 退出码：0 = 通过；1 = 有错误；2 = 加载失败。
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const dataDir = join(root, 'web', 'product-lineage', 'data');

const FILES = [
  'sources.js',
  'products.js',
  'processes.js',
  'facts.js',
  'graph.js',
  'routes.js',
  'devices.js',
  'validate.js',
  /* 准入 helper：与浏览器加载顺序一致，CLI 也校验它可加载。
     文件名刻意避开 mission.js 子串，防止测试里 indexOf('mission.js') 误命中。 */
  'admission-rules.js'
];

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const quiet = args.includes('--quiet');

function load() {
  const sandbox = { console };
  for (const file of FILES) {
    const code = readFileSync(join(dataDir, file), 'utf8');
    const run = new Function('window', 'console', code);
    run(sandbox, console);
  }
  return sandbox;
}

let sandbox;
try {
  sandbox = load();
} catch (err) {
  console.error('加载数据失败：' + (err && err.message ? err.message : err));
  process.exit(2);
}

const validate = sandbox.ProductLineageValidate;
if (typeof validate !== 'function') {
  console.error('缺少 ProductLineageValidate（validate.js 未正确加载）');
  process.exit(2);
}

const result = validate({
  sources: sandbox.ProductLineageSources.all,
  products: sandbox.ProductLineageProducts.all,
  processes: sandbox.ProductLineageProcesses.all,
  facts: sandbox.ProductLineageFacts.all,
  graph: sandbox.ProductLineageGraph,
  routes: sandbox.ProductLineageRoutes.all,
  devices: sandbox.ProductLineageDevices.all
});

if (asJson) {
  console.log(JSON.stringify(result, null, 2));
} else if (result.ok) {
  console.log('✓ 产品谱系数据校验通过');
  if (!quiet) {
    console.log('  来源 ' + result.stats.sources + ' · 产品 ' + result.stats.products + ' · 工艺 ' + result.stats.processes + ' · 事实 ' + result.stats.facts);
    console.log('  图节点 ' + result.stats.nodes + ' · 图边 ' + result.stats.edges + ' · 路线 ' + result.stats.routes);
    console.log('  可定位工艺：' + (result.stats.locatableProcesses.join(', ') || '（无）'));
    if (result.warnings.length) console.log('  警告 ' + result.warnings.length + ' 条');
  }
} else {
  console.error('✗ 产品谱系数据校验失败：' + result.errors.length + ' 个错误，' + result.warnings.length + ' 个警告');
  const limit = quiet ? 10 : result.errors.length;
  result.errors.slice(0, limit).forEach((e) => {
    console.error('  [' + e.code + '] ' + e.message + (e.ref ? '  (' + e.ref + ')' : ''));
  });
  if (result.errors.length > limit) console.error('  … 共 ' + result.errors.length + ' 条，去掉 --quiet 可看全部');
}

process.exit(result.ok ? 0 : 1);
