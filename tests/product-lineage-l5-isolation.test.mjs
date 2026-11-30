/* 阶段 3 · L5 双模式隔离的静态契约测试
 *
 * 不启动浏览器；只检查代码/加载顺序里的关键“不能做/必须做”：
 *  - 探索模块绝不发送 select_product，也不写挑战的 picked / setNodeDone；
 *  - 探索入口/挑战入口/默认入口齐全，旧 enter() 仍是挑战；
 *  - Mission 与旧导览显式请求 challenge；
 *  - sandbox 的数据脚本 → 探索模块 → l5.js 加载顺序正确。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

/* 只检查真实代码：注释里描述“不发 select_product”不能算违规。 */
const stripComments = (code) =>
  code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

const EXPLORE = stripComments(read('../web/product-lineage/l5-explore.js'));
const L5 = stripComments(read('../web/levels/l5.js'));
const MISSION = stripComments(read('../web/mission.js'));
const JOURNEY = stripComments(read('../web/journey.js'));
const SANDBOX = stripComments(read('../web/sandbox.html'));

test('explore module never sends challenge events or mutates picked', () => {
  assert.ok(EXPLORE.includes("inspect_product"), 'explore 应发送 inspect_product');
  assert.ok(EXPLORE.includes("inspect_process"), 'explore 应发送 inspect_process');
  assert.ok(!EXPLORE.includes("select_product"), 'explore 不得出现 select_product');
  assert.ok(!EXPLORE.includes('picked.add'), 'explore 不得写 picked');
  assert.ok(!EXPLORE.includes('setNodeDone'), 'explore 不得调用 setNodeDone');
  assert.ok(!EXPLORE.includes('__l5active'), 'explore 不得直接操作挑战的 active 标记');
});

test('l5 keeps legacy enter() as challenge and adds explicit mode entries', () => {
  assert.ok(L5.includes("function enter() { return enterWithMode('challenge'); }"), '旧 enter 必须是 challenge');
  assert.ok(L5.includes('function enterExplore()'), '需要 enterExplore');
  assert.ok(L5.includes('function enterChallenge()'), '需要 enterChallenge');
  assert.ok(L5.includes('function enterDefault()'), '需要默认入口');
  assert.ok(L5.includes("req === 'challenge' ? 'challenge' : 'explore'"), '默认入口默认探索');
  assert.ok(/__lvlEntry\(4,\s*'进入 05 产品去向',\s*enterDefault\)/.test(L5), 'hook 必须注册 enterDefault');
  assert.ok(L5.includes('enterExplore: enterExplore'), '__l5 必须暴露 enterExplore');
  assert.ok(L5.includes('enterChallenge: enterChallenge'), '__l5 必须暴露 enterChallenge');
  assert.ok(L5.includes("if (mode !== 'challenge') return;"), '挑战拾取必须带 mode 守卫');
});

test('mission and journey request challenge mode explicitly', () => {
  assert.ok(MISSION.includes("__l5PendingMode='challenge'") || MISSION.includes('__l5PendingMode = \'challenge\''));
  assert.ok(JOURNEY.includes('__l5PendingMode'));
});

test('sandbox loads data and explore before l5 and keeps old scripts', () => {
  const idxSources = SANDBOX.indexOf('product-lineage/data/sources.js');
  const idxExplore = SANDBOX.indexOf('product-lineage/l5-explore.js');
  const idxL5 = SANDBOX.indexOf('levels/l5.js');
  const idxMission = SANDBOX.indexOf('mission.js');
  const idxAiactions = SANDBOX.indexOf('ai-actions.js');
  assert.ok(idxSources > 0 && idxExplore > idxSources, '数据必须早于探索模块');
  assert.ok(idxL5 > idxExplore, 'l5.js 必须在探索模块之后');
  assert.ok(idxMission > idxL5, 'mission 仍在 l5 之后');
  assert.ok(idxAiactions > idxExplore, '旧 ai-actions 仍被加载');
  assert.ok(SANDBOX.includes('lineage-ui.css'), '必须加载探索 UI 样式');
});
