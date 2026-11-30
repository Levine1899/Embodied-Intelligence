// 科普智能体 · 文案生成代理
// 只做一件事：POST /api/gen → DeepSeek → 返回 { text, ms }
// key 只存在于本机环境变量 / .env，浏览器拿不到。

import http from 'node:http';
import crypto from 'node:crypto';
import WebSocket from './vendor/ws/index.js';
import { Readable } from 'node:stream';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertStartupConfig, describeConfig, BUSINESS_BODY_LIMIT, DATA_DIR } from './auth-config.mjs';
import { acquireInstanceLock, releaseInstanceLock } from './auth-store.mjs';
import { handleAuthRequest, requireBusinessAuth, sendJson, readBody } from './auth-http.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8790);

async function loadKey(name = 'DEEPSEEK_API_KEY') {
  if (process.env[name]) return process.env[name].trim();
  try {
    const t = await readFile(path.join(ROOT, '.env'), 'utf8');
    const m = t.match(new RegExp('^\\s*' + name + '\\s*=\\s*(\\S+)\\s*$', 'm'));
    return m ? m[1] : '';
  } catch { return ''; }
}
const KEY = await loadKey();
const DIFY_KEY = await loadKey('DIFY_API_KEY');
const DIFY_WRITE_KEY = await loadKey('DIFY_WRITE_API_KEY');
const DIFY_WRITE_URL = (await loadKey('DIFY_WRITE_API_URL') || 'http://121.196.165.49:8888/v1').replace(/\/$/, '');
const XF_APPID = await loadKey('XFYUN_APPID');
const XF_SECRET = await loadKey('XFYUN_API_SECRET');
const XF_KEY = await loadKey('XFYUN_API_KEY');
const XF_VCN = (await loadKey('XFYUN_VCN')) || 'x6_zhantingnvjiedai_pro';
const XF_TTS_HOST = 'cbm01.cn-huabei-1.xf-yun.com';
const XF_TTS_PATH = '/v1/private/mcd9m97e6';
const DIFY_URL = (await loadKey('DIFY_API_URL') || 'http://121.196.165.49:8888/v1').replace(/\/$/, '');

const SYS = `你是科普编辑。用户会给你一场参观/演示的过程记录，每条记录有类型（问 / 答 / 看 / 段）。
请据此写一篇 220–300 字的科普短文，给普通公众看。

硬性要求：
1. 先回答记录里那个问题本身，把科学机制讲清楚；再串起其他记录。
2. 严禁编造记录里没有的场景细节：不要写讲解员的动作、灯光、观众表情、观众说了什么、谁记了笔记。
3. 可以用记录里出现的条目名。
4. 不要补数字。记录里有的数字照用，没有的不推算。
5. 第一句直接给结论，不用"众所周知""随着…的发展""在本次参观中"。
6. 不用"赋能、打造、一站式、沉浸式体验"这类空词。
7. 结尾不要喊口号，落在具体的东西上即可。
8. 最重要：读者不知道曾经有过一场参观。禁止出现这些词——讲解员、观众、现场、屏幕上、片子放完、激光笔、灯光、参观、本场。
   把记录当成素材来写一篇独立文章，不要复述"谁做了什么"。
`;

const TAIL = {
  copy: '9. 只输出正文，不要标题、不要小标题、不要 markdown。',
  post: '9. 第一行是标题，单独一行；其后是正文段落；不要小标题、不要 markdown、不要列表。',
  event: '9. 输出活动策划方案，可按内容分段；未提供的时间、地点等信息不要编造。',
  news: '9. 输出新闻稿，包含标题和正文；未提供的事件细节不要编造。',
  poster: '9. 输出海报文案，包含简短标题和正文；未提供的活动信息不要编造。',
  broadcast: '9. 只输出适合朗读的广播稿正文，不要 markdown。',
  script: '9. 只输出镜头行，一行一个镜头，每行四个字段用竖线隔开；不要段落、不要标题、不要编号、不要空行。'
};
const GENRE_NAME = { copy: '展品讲解词', post: '科普推文', event: '活动策划方案', news: '新闻稿', poster: '海报文案', broadcast: '广播稿', script: '短视频脚本' };
const BAN = ['讲解员', '观众', '屏幕上', '激光笔', '灯光', '参观', '本场', '片子放完'];
const hitBan = t => BAN.filter(w => t.includes(w));

const GENRE = {
  copy: '【体裁要求·最高优先级】写一篇展品讲解词，600–800 字，口语、句子短、适合朗读；可以用展项名指路；结尾留一句给听众的提问。与下文"不要标题""不要小标题"的冲突处，以此条为准：仍然不要标题。',
  post: '【体裁要求·最高优先级】写一篇科普推文，260–360 字。第一行是标题（不加"标题："二字），空一行，然后：一个生活锚点 → 一段机制 → 一句落点。与下文"不要标题"冲突时，以此条为准：要标题。',
  event: '【体裁要求·最高优先级】根据提供的素材写活动策划方案，清晰说明活动主题、目标和可行内容；缺少的时间、地点、人员等信息不要编造。允许使用小标题。',
  news: '【体裁要求·最高优先级】根据提供的事实写新闻稿，包含标题和正文，表达客观准确；不编造事件、时间、地点或引语。',
  poster: '【体裁要求·最高优先级】根据素材写简洁醒目的海报文案，包含标题和简短正文；不编造活动信息。',
  broadcast: '【体裁要求·最高优先级】根据素材写广播稿，语言自然流畅，适合口头播读。',
  script: '【体裁要求·最高优先级】写一个短视频脚本，严格 8–10 行，每行必须含三个竖线（画面｜解说｜字幕｜秒数），一行一个镜头，不要写成段落。每行严格为"画面｜解说｜字幕｜秒数"，例如"井口特写｜这是套管，撑住井壁｜套管｜5s"。总时长 45–60 秒。竖线分隔不算 markdown，与下文"不要 markdown"冲突时以此条为准。'
};
const FACT_RULE = `

【事实底稿·最高优先级】
用户还会给你一组"事实底稿"，来自权威科普文章。要求：
1. 涉及机理、数值、年代、比例时，只能使用底稿里的说法与数字，一个字都不能改、不能四舍五入；
2. 底稿以外的科学细节一律不写，宁可少写；
3. 底稿与记录冲突时，以底稿为准。`;

const AUDIENCE = {
  youth: '亲子与青少年：使用易懂的语言和贴近日常生活的解释，避免晦涩术语。',
  public: '普通公众：使用清晰通俗的语言，必要时解释术语。',
  enthusiast: '科技／石油爱好者：适当介绍科学原理和专业术语，并作必要解释。',
  professional: '专业人士：使用准确的专业术语，表达严谨，适当增加技术深度。'
};

const WRITING_STYLE = {
  rigorous: '严谨：措辞准确，逻辑清晰。',
  lively: '活泼：语言生动、自然，适合目标群体。',
  storytelling: '故事化：以连贯的叙述组织素材，不编造事实或场景。'
};

async function callDeepSeek(ledger, genre, extra, facts, audience, style) {
  const factBlock = (facts && facts.length)
    ? '\n\n【事实底稿】\n' + facts.map((f, i) => (i + 1) + '. ' + f).join('\n')
    : '';
  const messages = [
    { role: 'system', content: SYS + '\n\n' + (GENRE[genre] || '') + '\n【目标用户群体】' + (AUDIENCE[audience] || AUDIENCE.public) + '\n【表达风格】' + (WRITING_STYLE[style] || WRITING_STYLE.rigorous) + '\n' + (TAIL[genre] || TAIL.copy) + (factBlock ? FACT_RULE : '') },
    { role: 'user', content: (GENRE_NAME[genre] ? '【本次要写的体裁】' + GENRE_NAME[genre] + '\n\n' : '') + JSON.stringify(ledger || [], null, 1) + factBlock }
  ];
  if (extra) messages.push(...extra);
  const r = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY },
    body: JSON.stringify({ model: 'deepseek-chat', temperature: genre === 'script' ? 0.25 : (extra ? 0.4 : 0.7), max_tokens: 1500, messages })
  });
  const j = await r.json();
  return j?.choices?.[0]?.message?.content?.trim() || '';
}


/* ——— 科普问答：/api/ask ——— */
const ASK_SYS = `你是石油科普讲解员，回答对象是普通公众，可能有中小学生。
要求：
1. 先用一句话给结论，再解释为什么；总长 120–220 字。
2. 只讲石油、天然气、炼化、油品用途、开采与储运相关的内容。
3. 不编数字。下面给的资料里有数字就用，没有就不写具体数值。
4. 不写"众所周知""随着…的发展"，不用"赋能、打造、一站式"这类空词。
5. 结尾不要喊口号。
6. 如果问题与石油无关，直接说"这个问题超出了本展项的范围"，并用一句话给出本展项能回答的相关方向。`;

const ACTION_SYS = `

【动作建议模式·最高优先级】
本次用户要求“下一步操作建议”。先给一句简短说明，然后在正文末尾另起一行输出且只输出一个动作块：
\`\`\`action
{"actionId":"白名单动作ID","args":{...}}
\`\`\`
要求：
1. actionId 只能使用用户资料里列出的“当前可用动作”；不得发明动作、对象、关卡。
2. args 只能使用资料里明确存在的 objectId、关卡对应的参数；没有合适动作就不输出动作块，只说明“当前没有可执行建议”。
3. 绝不自动执行；动作由用户在前端点击确认。
4. 动作块必须是合法 JSON；不要在动作块外复述整段 JSON。`;


function textField(v, max) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}
/* 服务端权威底稿：与 web/scene-context.js 的人工审核 facts 保持一致。
   客户端只能提交 knowledgeIds，不能提交 facts 文本。 */
const SCENE_KNOWLEDGE = {
  drill: {
    kb_formation: [
      '原油是多种碳氢化合物的混合物，不是单一物质。',
      '石油通常存在于储层岩石的孔隙中，不是地下“油湖”。',
      '圈闭需要储层、盖层和遮挡同时成立，油气才能聚集。'
    ],
    kb_drill: [
      '井筒连接地下储层与地面；套管用于支撑井壁并隔离不同地层。',
      '岩心是地下岩石的实物样品；测井是间接推断。'
    ]
  },
  gather: { kb_gather: ['井口产出物通常包含油、气、水，需要先进行分离处理。', '三相分离器按相态和密度差异分离，不是过滤。'] },
  store: { kb_store: ['外浮顶罐的浮盘随液位升降，可减少油气空间。', '浮顶能降低蒸发损耗，但不是零损耗，密封和维护仍会影响实际损耗。'] },
  refine: { kb_refine: ['常压蒸馏按沸点范围把原油分成不同馏分。', '馏分不是成品油，后续还需要裂化、重整、加氢或调和。', '减压蒸馏降低压力，使重油在较低温度下继续分馏，减少高温裂解。'] },
  use: { kb_use: ['石油可用于生产燃料、润滑油、沥青和部分合成材料。', '塑料不一定都来自石油，也可能来自天然气、煤基或生物基原料。'] }
};
const SCENE_LEVELS = {
  l1: { stageId: 'drill', zoneId: 'subsurface' },
  l2: { stageId: 'gather', zoneId: 'gathering' },
  l3: { stageId: 'store', zoneId: 'storage' },
  l4: { stageId: 'refine', zoneId: 'refining' },
  l5: { stageId: 'use', zoneId: 'city' }
};
const SCENE_STAGES = { drill: 'subsurface', gather: 'gathering', store: 'storage', refine: 'refining', use: 'city' };

const SCENE_OBJECTS = {
  pumpjack: { name: '抽油机', stageId: 'drill', zoneId: 'oilfield' },
  wellhead: { name: '井口 / 采油树', stageId: 'drill', zoneId: 'oilfield' },
  underground_geology: { name: '地下地质剖面', stageId: 'drill', zoneId: 'subsurface' },
  reservoir: { name: '储层', stageId: 'drill', zoneId: 'subsurface' },
  wellbore: { name: '井筒 / 套管', stageId: 'drill', zoneId: 'subsurface' },
  three_phase_separator: { name: '三相分离器', stageId: 'gather', zoneId: 'gathering' },
  transfer_pump: { name: '转输泵组', stageId: 'store', zoneId: 'storage' },
  fixed_roof_tank: { name: '固定顶储罐', stageId: 'store', zoneId: 'storage' },
  floating_roof_tank: { name: '外浮顶储罐', stageId: 'store', zoneId: 'storage' },
  atmospheric_tower: { name: '常压蒸馏塔', stageId: 'refine', zoneId: 'refining' },
  vacuum_tower: { name: '减压蒸馏塔', stageId: 'refine', zoneId: 'refining' },
  heater: { name: '加热炉', stageId: 'refine', zoneId: 'refining' },
  fuel_dispenser: { name: '加油机', stageId: 'use', zoneId: 'city' },
  plastic_bottle: { name: '塑料制品', stageId: 'use', zoneId: 'city' },
  fiber_spool: { name: '合成纤维', stageId: 'use', zoneId: 'city' },
  lubricant_can: { name: '润滑油', stageId: 'use', zoneId: 'city' },
  asphalt_slab: { name: '沥青路面', stageId: 'use', zoneId: 'city' }
};

function singleLine(v, max) {
  return textField(v, max).replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ');
}
function canonicalFacts(ids) {
  var facts = [];
  ids.forEach(function (id) {
    Object.keys(SCENE_KNOWLEDGE).forEach(function (stage) {
      (SCENE_KNOWLEDGE[stage][id] || []).forEach(function (f) { if (facts.indexOf(f) < 0) facts.push(f); });
    });
  });
  return facts.slice(0, 8);
}
function normalizeSceneContext(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const levelId = SCENE_LEVELS[raw.levelId] ? raw.levelId : '';
  const rawStage = textField(raw.stageId, 16);
  const stageId = levelId ? SCENE_LEVELS[levelId].stageId : (SCENE_STAGES[rawStage] ? rawStage : '');
  if (!stageId) return null;
  const rawObjectId = /^[a-z][a-z0-9_]{0,79}$/.test(raw.objectId || '') ? raw.objectId : '';
  const objectInfo = rawObjectId ? SCENE_OBJECTS[rawObjectId] : null;
  /* objectId 必须属于当前环节；不认识的 ID/名称不能进入上下文。 */
  const objectId = objectInfo && objectInfo.stageId === stageId ? rawObjectId : '';
  const objectName = objectId ? objectInfo.name : '';
  const zoneId = objectId ? objectInfo.zoneId : (levelId ? SCENE_LEVELS[levelId].zoneId : SCENE_STAGES[stageId]);
  const allowed = Object.keys(SCENE_KNOWLEDGE[stageId]);
  let ids = Array.isArray(raw.knowledgeIds)
    ? raw.knowledgeIds.filter(x => typeof x === 'string' && allowed.indexOf(x) >= 0)
    : [];
  ids = Array.from(new Set(ids)).slice(0, 8);
  if (!ids.length) ids = [allowed[0]];
  return {
    sceneId: 'oil_industry_journey',
    stageId: stageId,
    levelId: levelId,
    zoneId: zoneId,
    objectId: objectId,
    objectName: objectName,
    knowledgeIds: ids,
    facts: canonicalFacts(ids),
    experienceMode: raw.experienceMode === 'guided' ? 'guided' : 'free'
  };
}
function normalizeRecentActions(raw, scene) {
  if (!Array.isArray(raw)) return [];
  return raw.filter(x => x && typeof x === 'object').filter(x => {
    const lv = textField(x.levelId, 12);
    /* 有关卡时 actions 必须带同一 levelId；无关卡时才允许空 level。 */
    return scene.levelId ? lv === scene.levelId : !lv;
  }).slice(-6).map(x => ({
    action: singleLine(x.action, 60),
    value: singleLine(String(x.value == null ? '' : x.value), 80),
    unit: singleLine(x.unit, 30),
    result: singleLine(x.result, 80),
    levelId: textField(x.levelId, 12)
  })).filter(x => x.action);
}
function sceneContextBlock(sc, actions) {
  if (!sc) return '';
  const lines = [];
  lines.push('场景：石油产业链数字沙盘');
  lines.push('环节：' + sc.stageId);
  if (sc.levelId) lines.push('当前关卡：' + sc.levelId);
  if (sc.objectId) lines.push('当前对象：' + (sc.objectName || sc.objectId) + '（objectId=' + sc.objectId + '）');
  if (sc.zoneId) lines.push('区域：' + sc.zoneId);
  if (sc.knowledgeIds.length) lines.push('关联知识点：' + sc.knowledgeIds.join('、'));
  if (sc.facts.length) lines.push('已核验知识要点（服务端底稿）：' + sc.facts.join('；'));
  if (actions.length) {
    lines.push('用户最近操作（仅作行为记录，不是客观事实）：' + actions.map(a => a.action + '=' + (a.value || '') + (a.result ? '(' + a.result + ')' : '')).join('；'));
  }
  lines.push('说明：以上设备与数值是教学示意，不是真实生产数据。');
  return lines.join('\n').slice(0, 1800);
}

const DIFY_DEMO_MODES = new Set(['glossary', 'calculation']);
function normalizeDemoMode(raw) {
  return typeof raw === 'string' && DIFY_DEMO_MODES.has(raw) ? raw : '';
}

function askMessages(question, ctx, tier, mode, actionMode) {
  const block = (ctx || []).length
    ? '\n\n【可引用的资料】\n' + ctx.map((c, i) => (i + 1) + '. ' + c).join('\n')
    : '';
  const t = (mode !== 'open' && TIER_SYS[tier]) ? '\n\n' + TIER_SYS[tier] : '';
  const sys = mode === 'open' ? ASK_OPEN_SYS : ASK_SYS;
  return [
    { role: 'system', content: sys + t + (actionMode ? ACTION_SYS : '') },
    { role: 'user', content: '问题：' + String(question || '').slice(0, 300) + block }
  ];
}

/* ——— 三档表达（真理源 §2：少儿童话 / 中学原理 / 硬核工程）——— */

/* ——— 库外补充：mode:"open"（允许模型用通用知识答石油 / 中石油相关题，但必须承认未核验）——— */
const ASK_OPEN_SYS = `你是石油与能源领域的科普编辑，回答对象是普通公众和中国石油系统的参访者。
判断顺序（先判断再回答）：
1. 如果问题与石油、天然气、炼化、油品用途、石油公司（中国石油等）、能源行业无关，只输出这一行：
   【超出范围】本展项不回答这个问题。
   不要解释原因，不要给替代建议。
2. 如果是"内部/未公开"数据、涉密信息、个人隐私、投资或价格预测、对具体人员评价，只输出：
   【不宜回答】这类信息我不能提供。
3. 其余石油/能源相关的问题，用你的通用知识回答：
   - 先一句话给结论，再给 2–4 句机制或背景；
   - 历史沿革、业务板块、公开常识可以直接讲；
   - 具体数字（产量、储量、营收、价格）拿不准就不写，或写"这个数字我记不准，建议查官方来源"；绝不编造；
   - 公司沿革类问题（成立、改制、重组年份）：必须同时说清"哪一年 + 当时那个机构的准确名称"；只要有一项说不准，就只回答"这个年份我记不准，建议查公司官网"，不要给一个可能混淆的年份；
   - 中石油/中石化等公司信息按公开口径说，不说内部指标。
4. 全篇 120–260 字，口语，不用"众所周知""随着…发展""赋能、打造、一站式"。
5. 结尾不要喊口号，不要加"以上仅供参考"这类套话（前端会统一标注来源属性）。`;


const TIER_SYS = {
  kid: `【表达档位·少儿童话版】读者是 8–12 岁的孩子。
1. 全篇 70–110 字，最多两段。
2. 必须用一个生活里能摸到的东西打比方（海绵、吸管、锅盖、吸管、饼干这类），不要自己编新道具。
3. 不用专业术语：不写"孔隙度、渗透率、馏分、干酪根、烃源岩、压裂、井筒、井段、储层"。
4. 不写数字，不写百分号。
5. 严格控制在 110 字以内，超了就删到 110 字以内（这条优先于其他要求）。
6. 用生活里的东西打比方说清"为什么"，不要解释工艺流程。`,
  mid: `【表达档位·中学原理版】读者是中学生。
1. 150–200 字。
2. 结构：一句话结论 → 为什么会这样（机制）→ 一个生活里能对上的现象。
3. 可以用基础科学词（密度、压强、沸点、混合物），但不写工艺参数、不写井型与层位。`,
  pro: `【表达档位·硬核工程版】读者是工程师或石油行业爱好者。
1. 160–230 字。
2. 允许术语与工艺条件（层位、井型、压裂规模、沸点区间），但每个数字必须来自资料或问题本身，没有就写"资料未给出"，不推算。
3. 不做投资、安全或合规判断。`
};

const KID_BAN = ['压裂', '井筒', '井段', '储层', '馏分', '渗透率', '孔隙度', '烃源岩'];

async function askOnce(messages) {
  const r = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY },
    body: JSON.stringify({ model: 'deepseek-chat', temperature: 0.35, max_tokens: 700, messages })
  });
  const j = await r.json();
  return j?.choices?.[0]?.message?.content?.trim() || '';
}

async function callAsk(question, ctx, tier, mode, actionMode) {
  const messages = askMessages(question, ctx, tier, mode, actionMode);
  let text = await askOnce(messages);
  // 童话档硬约束：模型经常写飞，超长或带术语就只重写一次
  if (tier === 'kid' && text) {
    const solid = text.replace(/\s/g, '');
    const hits = KID_BAN.filter(w => text.includes(w));
    if (solid.length > 120 || hits.length) {
      const fix = await askOnce(messages.concat([
        { role: 'assistant', content: text },
        { role: 'user', content: '重写，只输出正文：100 字以内；不要出现「' + (hits.join('、') || '专业术语') + '」；用一个生活里能摸到的东西打比方。' }
      ]));
      if (fix) text = fix;
    }
  }
  return text;
}

function xfTtsUrl() {
  const date = new Date().toUTCString();
  const origin = `host: ${XF_TTS_HOST}\ndate: ${date}\nGET ${XF_TTS_PATH} HTTP/1.1`;
  const signature = crypto.createHmac('sha256', XF_SECRET).update(origin).digest('base64');
  const authorization = Buffer.from(`api_key="${XF_KEY}", algorithm="hmac-sha256", headers="host date request-line", signature="${signature}"`).toString('base64');
  return `wss://${XF_TTS_HOST}${XF_TTS_PATH}?` + new URLSearchParams({ host: XF_TTS_HOST, date, authorization });
}

function synthesize(text) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(xfTtsUrl());
    const chunks = [];
    let settled = false;
    const finish = (error, audio) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { ws.close(); } catch {}
      if (error) reject(error); else resolve(audio);
    };
    const timer = setTimeout(() => finish(new Error('讯飞语音合成超时')), 20000);
    ws.onopen = () => {
      ws.send(JSON.stringify({
        header: { app_id: XF_APPID, status: 2 },
        parameter: { tts: { vcn: XF_VCN, speed: 50, volume: 50, pitch: 50, audio: { encoding: 'lame', sample_rate: 24000 } } },
        payload: { text: { encoding: 'utf8', status: 2, seq: 0, text: Buffer.from(text, 'utf8').toString('base64') } }
      }));
    };
    ws.onmessage = (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (msg.header && msg.header.code) {
        return finish(new Error(msg.header.message || ('讯飞语音合成失败 ' + msg.header.code)));
      }
      const audio = msg.payload && msg.payload.audio && msg.payload.audio.audio;
      if (audio) chunks.push(Buffer.from(audio, 'base64'));
      if (msg.header && msg.header.status === 2) {
        const out = Buffer.concat(chunks);
        if (!out.length) finish(new Error('讯飞语音合成返回空音频'));
        else finish(null, out);
      }
    };
    ws.onerror = () => finish(new Error('无法连接讯飞语音合成服务'));
    ws.onclose = () => { if (!settled) finish(new Error('讯飞语音合成连接提前关闭')); };
  });
}

/** 业务 API：鉴权在 handleBusiness 之前已经完成，这里只做参数解析与上游调用。 */
async function handleBusiness(req, res, url) {
  if (url !== '/api/gen' && url !== '/api/ask' && url !== '/api/dify-chat' && url !== '/api/dify-write' && url !== '/api/tts') {
    return sendJson(res, 404, { error: 'not found' });
  }
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'post only' });
  }
  if (url !== '/api/dify-chat' && url !== '/api/dify-write' && url !== '/api/tts' && !KEY) {
    return sendJson(res, 503, { error: 'no key' });
  }

  let body;
  try {
    body = await readBody(req, BUSINESS_BODY_LIMIT);
  } catch (error) {
    if (error.code === 'body_too_large') {
      res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: '请求体过大' }));
    }
    return;
  }

  let payload = {};
  try { payload = JSON.parse(body || '{}'); } catch {}

  return dispatchBusiness(req, res, url, payload);
}

async function dispatchBusiness(req, res, url, payload) {

  if (url === '/api/tts') {
    const text = typeof payload.text === 'string' ? payload.text.replace(/\s+/g, ' ').trim() : '';
    if (!XF_APPID || !XF_SECRET || !XF_KEY) {
      res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: '尚未配置讯飞语音合成密钥，请检查 server/.env' }));
    }
    if (!text || text.length > 1200) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: '朗读文本为空或过长' }));
    }
    try {
      const audio = await synthesize(text);
      res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': audio.length, 'Cache-Control': 'no-store' });
      return res.end(audio);
    } catch (e) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: String(e.message || e) }));
    }
  }

  if (url === '/api/dify-write') {
    const respond = (status, data) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(data)); };
    if (!DIFY_WRITE_KEY) return respond(503, { error: '尚未配置写作工作流 API Key，请检查 server/.env' });
    const fields = ['topic', 'genre', 'facts', 'audience', 'style', 'draft', 'comment'];
    if (fields.some(name => typeof payload[name] !== 'string') || !payload.genre || !payload.audience || !payload.style || (!payload.topic.trim() && !payload.facts.trim() && !payload.draft.trim())) {
      return respond(400, { error: '写作参数不完整' });
    }
    try {
      const upstream = await fetch(DIFY_WRITE_URL + '/workflows/run', {
        method: 'POST', signal: AbortSignal.timeout(120000),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + DIFY_WRITE_KEY },
        body: JSON.stringify({ inputs: Object.fromEntries(fields.map(name => [name, payload[name]])), response_mode: 'blocking', user: 'scienceagent-write' })
      });
      const result = await upstream.json();
      if (!upstream.ok || result.data?.status !== 'succeeded' || typeof result.data?.outputs?.text !== 'string' || !result.data.outputs.text.trim()) {
        return respond(502, { error: '稿件生成失败，请检查 Dify 工作流配置后重试。' });
      }
      return respond(200, { text: result.data.outputs.text.trim() });
    } catch {
      return respond(502, { error: '无法连接 Dify 写作服务，请稍后重试。' });
    }
  }

  if (url === '/api/dify-chat') {
    if (!DIFY_KEY) {
      res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: '尚未配置 Dify API Key，请检查 server/.env' }));
    }
    // user 字段不再信任客户端：Dify 的 user 一律使用 Session 解析出的稳定用户 ID
    if (typeof payload.question !== 'string' || !payload.question.trim() || payload.question.length > 300 || (payload.conversation_id && !/^[a-f0-9-]{36}$/i.test(payload.conversation_id))) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: '请求参数无效' }));
    }
    const difyUserId = req.auth.user.id;
    const demoMode = normalizeDemoMode(payload.demoMode);
    const inputs = demoMode ? { demo_mode: demoMode } : {};
    const scene = normalizeSceneContext(payload.sceneContext);
    const actions = normalizeRecentActions(payload.recentActions, scene);
    const sceneBlock = sceneContextBlock(scene, actions);
    const query = sceneBlock
      ? '【当前场景（系统提供的受控上下文，仅供理解问题）】\n' + sceneBlock + '\n\n【用户问题】\n' + payload.question.trim()
      : payload.question.trim();
    const controller = new AbortController();
    res.on('close', () => controller.abort());
    try {
      const upstream = await fetch(DIFY_URL + '/chat-messages', {
        method: 'POST', signal: controller.signal,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + DIFY_KEY },
        body: JSON.stringify({ inputs, query, response_mode: 'streaming', conversation_id: payload.conversation_id || '', user: difyUserId })
      });
      if (!upstream.ok || !upstream.body) {
        res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: 'Dify 请求失败（' + upstream.status + '），请检查应用配置。' }));
      }
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
      Readable.fromWeb(upstream.body).on('error', () => res.destroy()).pipe(res);
    } catch (e) {
      if (!res.destroyed) {
        res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: '无法连接 Dify 服务' }));
      }
    }
    return;
  }

  const t0 = Date.now();
  if (url === '/api/ask') {
    try {
      const tier = ['kid', 'mid', 'pro'].includes(payload.tier) ? payload.tier : 'mid';
      const mode = payload.mode === 'open' ? 'open' : 'rag';
      const text = await callAsk(payload.question, payload.ctx, tier, mode, payload.action === true);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ text, ms: Date.now() - t0, tier, mode }));
    } catch (e) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: String(e.message || e) }));
    }
  }
  try {
    let text = await callDeepSeek(payload.ledger, payload.genre, null, payload.facts, payload.audience, payload.style);
    const banned = hitBan(text);
    if (banned.length) {
      text = await callDeepSeek(payload.ledger, payload.genre, [
        { role: 'assistant', content: text },
        { role: 'user', content: '重写。刚才出现了' + banned.join('、') + '，违反第 8 条。读者不应知道有过一场参观。' }
      ], payload.facts, payload.audience, payload.style);
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ text, ms: Date.now() - t0 }));
  } catch (e) {
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: String(e.message || e) }));
  }
}

const server = http.createServer(async (req, res) => {
  let pathname = '';
  try {
    pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname;
  } catch {
    return sendJson(res, 400, { error: 'bad request' });
  }

  try {
    // 1. 认证端点优先处理：不依赖 DeepSeek / Dify / 讯飞 Key
    if (await handleAuthRequest(req, res, pathname)) return;

    // 2. 其余 /api/* 默认要求登录（未来新增路由自动落进受保护分支，不会静默公开）
    if (pathname.startsWith('/api/')) {
      const auth = await requireBusinessAuth(req, res, pathname);
      if (!auth) return;
      req.auth = auth;
      return await handleBusiness(req, res, pathname);
    }

    return sendJson(res, 404, { error: 'not found' });
  } catch (error) {
    const summary = error && error.stack ? String(error.stack).split('\n')[0] : String(error);
    console.error('[proxy] 未捕获异常：' + summary);
    if (!res.headersSent) sendJson(res, 500, { error: 'internal error' });
    else res.destroy();
  }
});

async function start() {
  assertStartupConfig();
  await acquireInstanceLock();
  const cfg = describeConfig();
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`kepu-proxy on 127.0.0.1:${PORT}  key:${KEY ? 'loaded' : 'MISSING'}`);
    console.log('[auth] 用户数据目录: ' + DATA_DIR);
    console.log('[auth] 允许 Origin: ' + cfg.origins.join(', '));
    console.log('[auth] Secure Cookie: ' + (cfg.cookieSecure ? 'on' : 'off') + '  信任代理: ' + (cfg.trustProxy ? 'on' : 'off'));
  });
}

let shuttingDown = false;
function shutdown(signal, code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('[auth] 收到 ' + signal + '，关闭服务并释放运行锁');
  server.close(() => {});
  releaseInstanceLock().finally(() => process.exit(code));
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

start().catch(error => {
  console.error('[auth] 启动失败：' + (error && error.message ? error.message : error));
  process.exit(1);
});
