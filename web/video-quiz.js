export const QUIZ_STORAGE_KEY = 'scienceagent.videoQuiz.v1';
export const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

let cachedBankPromise = null;

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function getSelectedIndex(selectedMap, questionId) {
  if (!selectedMap) return undefined;
  if (selectedMap instanceof Map) return selectedMap.get(questionId);
  if (Object.prototype.hasOwnProperty.call(selectedMap, questionId)) {
    return selectedMap[questionId];
  }
  return undefined;
}

/**
 * 判分并逐题返回作答结果。
 * @param {Array<{id: string, answer: number}>} questions
 * @param {Map<string, number>|Record<string, number>} selectedMap
 */
export function gradeQuiz(questions, selectedMap) {
  const list = Array.isArray(questions) ? questions : [];
  let score = 0;
  let answeredCount = 0;
  const results = list.map(q => {
    const raw = getSelectedIndex(selectedMap, q.id);
    const selected = Number.isInteger(raw) ? raw : null;
    if (selected !== null) answeredCount += 1;
    const isCorrect = selected !== null && selected === q.answer;
    if (isCorrect) score += 1;
    return {
      id: q.id,
      selected,
      correct: q.answer,
      isCorrect
    };
  });
  const total = list.length;
  return {
    score,
    total,
    answeredCount,
    allAnswered: total > 0 && answeredCount === total,
    results
  };
}

/**
 * 读取本地测验记录，存储异常或 JSON 损坏时静默返回空对象。
 */
export function readQuizProgress(storage = defaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') return {};
  try {
    const raw = storage.getItem(QUIZ_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * 保存指定视频的测验成绩。
 */
export function saveQuizProgress(videoId, score, total, storage = defaultStorage()) {
  const record = {
    score: Number(score) || 0,
    total: Number(total) || 0,
    answeredAt: Date.now()
  };
  if (!videoId || !storage || typeof storage.setItem !== 'function') return record;
  try {
    const progress = readQuizProgress(storage);
    progress[videoId] = record;
    storage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // 忽略隐私模式或配额限制，不阻塞测验结果展示
  }
  return record;
}

/**
 * 格式化测验状态角标。
 */
export function formatQuizBadge(record) {
  if (record && Number.isFinite(record.total) && record.total > 0) {
    return `已测 ${record.score}/${record.total}`;
  }
  return '含小测';
}

/**
 * 加载并缓存静态题库；加载失败时静默降级返回空对象。
 */
export async function loadQuizBank(fetcher) {
  const fetchImpl = fetcher ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') return {};

  const requestBank = async () => {
    try {
      const response = await fetchImpl('video-quizzes.json');
      if (!response?.ok) return {};
      const data = await response.json();
      return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    } catch {
      return {};
    }
  };

  if (fetcher) return requestBank();
  if (!cachedBankPromise) cachedBankPromise = requestBank();
  return cachedBankPromise;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function summaryMessage(score, total) {
  if (score === total) return '全部答对！你已经掌握了本节视频的核心知识点。';
  if (score > 0) return '还不错！可以结合下方解析巩固错题，或点击「回看本节讲解」重新温习。';
  return '建议先点击错题下方的「回看本节讲解」再温习一遍，然后重新测验。';
}

/**
 * 创建播放页课后小测控制器。
 */
export function createVideoQuizController({
  section,
  jumpButton,
  intro,
  introStatus,
  quizBank = {},
  onRewatch,
  onNextVideo,
  onProgressChange,
  storage
}) {
  let currentVideo = null;
  let currentQuestions = [];
  let hasNextVideo = false;
  let answers = new Map();
  let submitted = false;
  let progressMap = readQuizProgress(storage);
  let lastResult = null;

  function currentRecord() {
    return currentVideo ? progressMap[currentVideo.id] : null;
  }

  function scrollToQuiz() {
    if (!section || section.hidden) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    const heading = section.querySelector('#video-quiz-title');
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
  }

  function openQuiz() {
    if (!section || !currentQuestions.length) return;
    if (section.hidden) render();
    jumpButton?.setAttribute('aria-expanded', 'true');
    scrollToQuiz();
  }

  jumpButton?.addEventListener('click', openQuiz);

  function render() {
    const total = currentQuestions.length;
    const graded = submitted ? (lastResult ?? gradeQuiz(currentQuestions, answers)) : gradeQuiz(currentQuestions, answers);
    const record = currentRecord();

    // Header
    const head = el('div', 'quiz-head');
    const titleWrap = el('div', 'quiz-title-wrap');
    titleWrap.append(
      el('span', 'quiz-kicker', '课后小测'),
      Object.assign(el('h2', '', '检验本节掌握程度'), { id: 'video-quiz-title' }),
      el('p', 'quiz-subtitle', `对应《${currentVideo.title}》，共 ${total} 道单选题，答完可查看解析并在错题处回看讲解。`)
    );

    const statusPillText = submitted
      ? `本次得分 ${graded.score} / ${total}`
      : (record && record.total > 0 ? `上次成绩 ${record.score} / ${record.total}` : `${total} 题 · 单选`);
    const statusPill = el('span', 'quiz-status-pill', statusPillText);
    if (submitted && graded.score === total) statusPill.classList.add('is-perfect');
    head.append(titleWrap, statusPill);

    const fragment = document.createDocumentFragment();
    fragment.append(head);

    // Submitted summary bar
    if (submitted) {
      const summary = el('div', 'quiz-summary');
      summary.setAttribute('role', 'status');
      summary.setAttribute('aria-live', 'polite');
      summary.classList.add(graded.score === total ? 'is-perfect' : 'is-review');
      summary.append(
        el('strong', 'quiz-summary-score', `答对 ${graded.score} / ${total} 题`),
        el('span', 'quiz-summary-msg', summaryMessage(graded.score, total))
      );
      fragment.append(summary);
    }

    // Question list
    const list = el('ol', 'quiz-list');
    currentQuestions.forEach((q, qIdx) => {
      const item = el('li', 'quiz-item');
      const result = graded.results[qIdx];
      if (submitted) {
        item.classList.add(result.isCorrect ? 'is-correct' : 'is-wrong');
      }

      const fieldset = el('fieldset', 'quiz-fieldset');
      const legend = el('legend', 'quiz-question');
      legend.append(
        el('span', 'quiz-num', String(qIdx + 1).padStart(2, '0')),
        el('span', 'quiz-question-text', q.question)
      );
      fieldset.append(legend);

      const optionsBox = el('div', 'quiz-options');
      q.options.forEach((optText, optIdx) => {
        const label = el('label', 'quiz-option');
        const input = document.createElement('input');
        input.type = 'radio';
        input.className = 'quiz-radio sr-only';
        input.name = `quiz-q-${q.id}`;
        input.value = String(optIdx);
        input.checked = answers.get(q.id) === optIdx;
        input.disabled = submitted;

        if (!submitted && input.checked) label.classList.add('is-selected');
        if (submitted) {
          if (optIdx === q.answer) label.classList.add('is-correct');
          else if (result.selected === optIdx) label.classList.add('is-wrong');
        }

        input.addEventListener('change', () => {
          if (submitted) return;
          answers.set(q.id, optIdx);
          render();
        });

        label.append(
          input,
          el('span', 'quiz-option-letter', OPTION_LETTERS[optIdx] ?? String(optIdx + 1)),
          el('span', 'quiz-option-text', optText)
        );

        if (submitted) {
          if (optIdx === q.answer && result.selected === optIdx) {
            label.append(el('span', 'quiz-option-tag is-correct', '回答正确'));
          } else if (optIdx === q.answer) {
            label.append(el('span', 'quiz-option-tag is-correct', '正确答案'));
          } else if (result.selected === optIdx) {
            label.append(el('span', 'quiz-option-tag is-wrong', '你的选择'));
          }
        }

        optionsBox.append(label);
      });

      fieldset.append(optionsBox);
      item.append(fieldset);

      if (submitted) {
        const exp = el('div', `quiz-explanation ${result.isCorrect ? 'is-correct' : 'is-wrong'}`);
        const expText = el('p', 'quiz-explanation-text');
        expText.append(
          el('strong', '', `${result.isCorrect ? '解析' : `错题解析（正确答案 ${OPTION_LETTERS[q.answer]}）`}：`),
          document.createTextNode(q.explanation)
        );
        exp.append(expText);

        if (!result.isCorrect) {
          const rewatchBtn = el('button', 'quiz-rewatch-btn', '↺ 回看本节讲解');
          rewatchBtn.type = 'button';
          rewatchBtn.addEventListener('click', () => {
            if (typeof onRewatch === 'function') onRewatch(currentVideo, q);
          });
          exp.append(rewatchBtn);
        }
        item.append(exp);
      }

      list.append(item);
    });
    fragment.append(list);

    // Footer
    const footer = el('div', 'quiz-footer');
    if (!submitted) {
      const hintText = graded.allAnswered
        ? `已全部完成 ${total} 道题，点击提交即可查看解析`
        : `已作答 ${graded.answeredCount} / ${total} 题，请完成全部 ${total} 道题后提交`;
      const hint = el('p', 'quiz-footer-hint', hintText);
      const submitBtn = el('button', 'quiz-btn-primary', '提交答案');
      submitBtn.type = 'button';
      submitBtn.disabled = !graded.allAnswered;
      submitBtn.addEventListener('click', () => {
        if (!graded.allAnswered) return;
        submitted = true;
        lastResult = gradeQuiz(currentQuestions, answers);
        const saved = saveQuizProgress(currentVideo.id, lastResult.score, lastResult.total, storage);
        progressMap[currentVideo.id] = saved;
        if (typeof onProgressChange === 'function') {
          onProgressChange(currentVideo.id, saved);
        }
        render();
      });
      footer.append(hint, submitBtn);
    } else {
      const hasWrong = graded.score < total;
      const hint = el('p', 'quiz-footer-hint', hasWrong ? '错题已保留在上方，回看视频后可随时重新测验。' : '本节测验已完成，可以继续下一节视频。');
      const actions = el('div', 'quiz-footer-actions');

      if (hasWrong && typeof onRewatch === 'function') {
        const rewatchAllBtn = el('button', 'quiz-btn-secondary', '↺ 回看本节讲解');
        rewatchAllBtn.type = 'button';
        rewatchAllBtn.addEventListener('click', () => onRewatch(currentVideo, null));
        actions.append(rewatchAllBtn);
      }

      const retryBtn = el('button', 'quiz-btn-secondary', '重新测验');
      retryBtn.type = 'button';
      retryBtn.addEventListener('click', () => {
        answers = new Map();
        submitted = false;
        lastResult = null;
        render();
        scrollToQuiz();
      });
      actions.append(retryBtn);

      if (hasNextVideo && typeof onNextVideo === 'function') {
        const nextBtn = el('button', 'quiz-btn-primary', '看下一节 →');
        nextBtn.type = 'button';
        nextBtn.addEventListener('click', () => onNextVideo());
        actions.append(nextBtn);
      }
      footer.append(hint, actions);
    }
    fragment.append(footer);

    section.replaceChildren(fragment);
    section.hidden = false;
  }

  return {
    setVideo(video, options = {}) {
      currentVideo = video ?? null;
      hasNextVideo = Boolean(options.hasNextVideo);
      answers = new Map();
      submitted = false;
      lastResult = null;

      const entry = currentVideo ? quizBank[currentVideo.id] : null;
      currentQuestions = Array.isArray(entry?.questions) && entry.questions.length ? entry.questions : [];
      if (section) {
        section.hidden = true;
        section.replaceChildren();
      }
      if (intro) intro.hidden = !currentQuestions.length;
      if (introStatus) introStatus.textContent = `${currentQuestions.length} 道单选题 · 提交后可看解析`;
      jumpButton?.setAttribute('aria-expanded', 'false');
      return currentQuestions.length > 0;
    },
    setHasNextVideo(flag) {
      hasNextVideo = Boolean(flag);
      if (submitted) render();
    },
    notifyVideoEnded() {
      if (!currentQuestions.length || !section?.hidden || !introStatus) return;
      introStatus.textContent = `本节已播完 · ${currentQuestions.length} 道单选题`;
    }
  };
}
