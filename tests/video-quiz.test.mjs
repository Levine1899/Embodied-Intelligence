import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { promises as fsp } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  QUIZ_STORAGE_KEY,
  formatQuizBadge,
  gradeQuiz,
  loadQuizBank,
  readQuizProgress,
  saveQuizProgress
} from '../web/video-quiz.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB_DIR = path.join(ROOT_DIR, 'web');

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    }
  };
}

test('video-quizzes.json 为目录中每部视频提供两到三道题和解析', async () => {
  const [catalogRaw, quizRaw] = await Promise.all([
    fsp.readFile(path.join(WEB_DIR, 'video-catalog.json'), 'utf8'),
    fsp.readFile(path.join(WEB_DIR, 'video-quizzes.json'), 'utf8')
  ]);
  const catalog = JSON.parse(catalogRaw);
  const quizzes = JSON.parse(quizRaw);

  const validIds = new Set(catalog.flatMap(group => group.videos.map(v => v.id)));
  const quizVideoIds = Object.keys(quizzes);
  assert.deepEqual(new Set(quizVideoIds), validIds, '题库必须覆盖视频目录且不能包含未知视频');

  for (const videoId of quizVideoIds) {
    const entry = quizzes[videoId];
    assert.ok(Array.isArray(entry.questions), `${videoId} 缺少 questions 数组`);
    assert.ok(entry.questions.length >= 2 && entry.questions.length <= 3, `${videoId} 题量应在 2~3 之间`);

    const seenQIds = new Set();
    for (const q of entry.questions) {
      assert.equal(typeof q.id, 'string');
      assert.ok(q.id.trim().length > 0);
      assert.ok(!seenQIds.has(q.id), `${videoId} 存在重复题目 ID: ${q.id}`);
      seenQIds.add(q.id);

      assert.equal(typeof q.question, 'string');
      assert.ok(q.question.trim().length > 0);
      assert.doesNotMatch(q.question, /视频/, `${videoId}/${q.id} 题干不得包含“视频”`);
      assert.ok(Array.isArray(q.options) && q.options.length === 4, `${videoId}/${q.id} 必须有 4 个选项`);
      const trimmedOpts = q.options.map(opt => String(opt).trim());
      assert.ok(trimmedOpts.every(Boolean), `${videoId}/${q.id} 存在空选项`);
      assert.equal(new Set(trimmedOpts).size, 4, `${videoId}/${q.id} 存在重复选项`);

      assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4, `${videoId}/${q.id} 答案索引非法`);
      assert.equal(typeof q.explanation, 'string');
      assert.ok(q.explanation.trim().length > 0, `${videoId}/${q.id} 缺少解析`);
    }
  }
});

test('gradeQuiz 准确计算未完成、全对、部分对与全错状态', () => {
  const questions = [
    { id: 'q1', answer: 1 },
    { id: 'q2', answer: 0 },
    { id: 'q3', answer: 3 }
  ];

  const partial = gradeQuiz(questions, new Map([['q1', 1], ['q2', 2]]));
  assert.equal(partial.allAnswered, false);
  assert.equal(partial.answeredCount, 2);
  assert.equal(partial.score, 1);
  assert.equal(partial.total, 3);
  assert.equal(partial.results[0].isCorrect, true);
  assert.equal(partial.results[1].isCorrect, false);
  assert.equal(partial.results[2].selected, null);

  const allRight = gradeQuiz(questions, { q1: 1, q2: 0, q3: 3 });
  assert.equal(allRight.allAnswered, true);
  assert.equal(allRight.score, 3);

  const allWrong = gradeQuiz(questions, new Map([['q1', 0], ['q2', 2], ['q3', 1]]));
  assert.equal(allWrong.allAnswered, true);
  assert.equal(allWrong.score, 0);
});

test('readQuizProgress / saveQuizProgress 持久化并在异常输入时安全降级', () => {
  const storage = createMemoryStorage();
  assert.deepEqual(readQuizProgress(storage), {});

  const saved = saveQuizProgress('vid-1', 2, 3, storage);
  assert.equal(saved.score, 2);
  assert.equal(saved.total, 3);
  assert.ok(typeof saved.answeredAt === 'number');

  const loaded = readQuizProgress(storage);
  assert.equal(loaded['vid-1'].score, 2);
  assert.equal(loaded['vid-1'].total, 3);

  const broken = createMemoryStorage({ [QUIZ_STORAGE_KEY]: '{invalid-json' });
  assert.deepEqual(readQuizProgress(broken), {});

  const throwing = {
    getItem() { throw new Error('denied'); },
    setItem() { throw new Error('quota'); }
  };
  assert.deepEqual(readQuizProgress(throwing), {});
  const fallback = saveQuizProgress('vid-2', 1, 3, throwing);
  assert.equal(fallback.score, 1);
});

test('formatQuizBadge 与 loadQuizBank 容错行为正确', async () => {
  assert.equal(formatQuizBadge(null), '含小测');
  assert.equal(formatQuizBadge({ score: 2, total: 3 }), '已测 2/3');

  const okBank = await loadQuizBank(async () => ({
    ok: true,
    async json() { return { demo: { questions: [] } }; }
  }));
  assert.deepEqual(okBank, { demo: { questions: [] } });

  const httpFail = await loadQuizBank(async () => ({ ok: false }));
  assert.deepEqual(httpFail, {});

  const netFail = await loadQuizBank(async () => { throw new Error('network error'); });
  assert.deepEqual(netFail, {});
});

test('video.html 包含测验容器且保留 auth-guard 与 auth.css', async () => {
  const html = await fsp.readFile(path.join(WEB_DIR, 'video.html'), 'utf8');
  assert.match(html, /id="video-quiz"/);
  assert.match(html, /id="quiz-jump-btn"/);
  assert.match(html, /id="quiz-intro-status"[^>]*role="status"/);
  assert.match(html, /assets\/site\/auth-guard\.js/);
  assert.match(html, /assets\/site\/auth\.css/);
});
