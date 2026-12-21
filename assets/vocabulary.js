(() => {
  'use strict';

  const words = Array.isArray(window.REED_VOCABULARY) ? window.REED_VOCABULARY : [];
  const storageKey = 'reed-vocabulary-v1';
  const stageLabels = { all: '全部词表', entry: '入学 2,100 词', core: '基础 500 词', extend: '拓展 400 词' };
  const elements = {
    setup: document.getElementById('vocab-setup'),
    stage: document.getElementById('vocab-stage'),
    mode: document.getElementById('vocab-mode'),
    count: document.getElementById('vocab-count'),
    start: document.getElementById('vocab-start'),
    resume: document.getElementById('vocab-resume'),
    wrong: document.getElementById('vocab-wrong'),
    export: document.getElementById('vocab-export'),
    importButton: document.getElementById('vocab-import-button'),
    importInput: document.getElementById('vocab-import'),
    status: document.getElementById('vocab-status'),
    stats: document.getElementById('vocab-stats'),
    card: document.getElementById('vocab-card'),
    questionNumber: document.getElementById('vocab-question-number'),
    prompt: document.getElementById('vocab-prompt'),
    word: document.getElementById('vocab-word'),
    meta: document.getElementById('vocab-meta'),
    meaning: document.getElementById('vocab-meaning'),
    meaningText: document.getElementById('vocab-meaning-text'),
    answerForm: document.getElementById('vocab-answer-form'),
    answer: document.getElementById('vocab-answer'),
    showMeaning: document.getElementById('vocab-show-meaning'),
    mastered: document.getElementById('vocab-mastered'),
    unfamiliar: document.getElementById('vocab-unfamiliar'),
    next: document.getElementById('vocab-next'),
    feedback: document.getElementById('vocab-feedback'),
  };
  const wordById = new Map(words.map((item) => [item.id, item]));
  let state = { version: 1, progress: { wrong: [], mastered: [], attempts: 0, correct: 0 }, session: null };
  let queue = [];
  let current = null;
  let judged = false;
  let meaningShown = false;

  function setStatus(text) {
    elements.status.textContent = text;
  }

  function setFeedback(text, visible = true) {
    elements.feedback.textContent = text;
    elements.feedback.hidden = !visible;
  }

  function cleanIds(values) {
    if (!Array.isArray(values)) throw new Error('词条 ID 列表格式错误');
    if (values.some((id) => typeof id !== 'string' || !wordById.has(id))) {
      throw new Error('词条 ID 不存在');
    }
    if (new Set(values).size !== values.length) throw new Error('词条 ID 重复');
    return values;
  }

  function normaliseState(value) {
    if (!value || value.version !== 1 || !value.progress
        || typeof value.progress !== 'object' || Array.isArray(value.progress)) {
      throw new Error('进度版本不支持');
    }
    const progress = value.progress;
    const session = value.session;
    const next = {
      version: 1,
      progress: {
        wrong: cleanIds(progress.wrong),
        mastered: cleanIds(progress.mastered),
        attempts: Number.isInteger(progress.attempts) && progress.attempts >= 0 ? progress.attempts : 0,
        correct: Number.isInteger(progress.correct) && progress.correct >= 0 ? progress.correct : 0,
      },
      session: null,
    };
    if (session !== null && session !== undefined) {
      if (!session || !['all', 'entry', 'core', 'extend'].includes(session.stage)
          || !['card', 'spelling'].includes(session.mode)
          || !Array.isArray(session.ids) || !Number.isInteger(session.index)) {
        throw new Error('续做记录格式错误');
      }
      const ids = cleanIds(session.ids);
      if (ids.length !== session.ids.length || session.index < 0 || session.index >= ids.length) {
        throw new Error('续做记录已失效');
      }
      next.session = {
        stage: session.stage,
        mode: session.mode,
        count: session.count === 'all' ? 'all' : Number(session.count) || ids.length,
        wrongOnly: Boolean(session.wrongOnly),
        ids,
        index: session.index,
      };
    }
    return next;
  }

  function load() {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      state = normaliseState(JSON.parse(raw));
      if (state.session) elements.resume.hidden = false;
    } catch (error) {
      state = { version: 1, progress: { wrong: [], mastered: [], attempts: 0, correct: 0 }, session: null };
      setStatus('进度记录无法读取；可继续临时练习，导入新备份前不会覆盖本机数据。');
    }
  }

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch (error) {
      setStatus('本机存储不可用；本组仍可练习，但刷新后不会续做。');
    }
  }

  function updateStats() {
    const progress = state.progress;
    elements.stats.textContent = `${words.length} 词；已练 ${progress.attempts} 次；记住/拼写正确 ${progress.correct}；错词 ${progress.wrong.length}。`;
  }

  function shuffled(items) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [result[index], result[swap]] = [result[swap], result[index]];
    }
    return result;
  }

  function eligible(stage, wrongOnly) {
    return words.filter((item) => (stage === 'all' || item.stage === stage)
      && (!wrongOnly || state.progress.wrong.includes(item.id)));
  }

  function selectedCount(value, length) {
    return value === 'all' ? length : Math.min(Number(value) || 10, length);
  }

  function start(wrongOnly = false) {
    const stage = elements.stage.value;
    const source = shuffled(eligible(stage, wrongOnly));
    if (!source.length) {
      elements.card.hidden = true;
      setStatus(wrongOnly ? '当前词表没有错词；先做一组并标记“还不熟”。' : '当前词表没有可用词条。');
      return;
    }
    queue = source.slice(0, selectedCount(elements.count.value, source.length));
    state.session = {
      stage,
      mode: elements.mode.value,
      count: elements.count.value,
      wrongOnly,
      ids: queue.map((item) => item.id),
      index: 0,
    };
    elements.resume.hidden = true;
    save();
    render();
  }

  function resume() {
    if (!state.session) {
      setStatus('没有可续做的背词记录。');
      return;
    }
    queue = state.session.ids.map((id) => wordById.get(id)).filter(Boolean);
    if (!queue.length || state.session.index >= queue.length) {
      state.session = null;
      elements.resume.hidden = true;
      save();
      setStatus('续做记录已失效，请重新开始。');
      return;
    }
    elements.stage.value = state.session.stage;
    elements.mode.value = state.session.mode;
    render();
  }

  function currentIndex() {
    return state.session ? state.session.index : 0;
  }

  function render() {
    current = queue[currentIndex()];
    if (!current) {
      finish();
      return;
    }
    judged = false;
    meaningShown = false;
    elements.card.hidden = false;
    elements.questionNumber.textContent = `第 ${currentIndex() + 1} / ${queue.length} 词`;
    elements.meta.textContent = `${stageLabels[current.stage]} · 词表第 ${current.order} 词`;
    elements.meaningText.textContent = current.meaning || '词义待补';
    elements.meaning.hidden = true;
    elements.feedback.hidden = true;
    elements.mastered.hidden = true;
    elements.unfamiliar.hidden = true;
    elements.next.hidden = true;
    elements.answer.value = '';
    elements.answerForm.hidden = state.session.mode !== 'spelling';
    elements.showMeaning.hidden = state.session.mode !== 'card';
    elements.prompt.setAttribute('tabindex', '-1');
    if (state.session.mode === 'spelling') {
      elements.prompt.textContent = '看中文释义，写出英文词。只按标准词形匹配。';
      elements.word.textContent = current.meaning || '词义待补';
      elements.word.lang = 'zh-CN';
      elements.showMeaning.hidden = true;
      elements.answer.focus();
    } else {
      elements.prompt.textContent = '先想中文，再显示释义。';
      elements.word.textContent = current.display || current.word;
      elements.word.lang = 'en';
      elements.showMeaning.focus();
    }
    setStatus(`当前：${stageLabels[state.session.stage]} · ${state.session.mode === 'spelling' ? '看义拼写' : '英词看义'}。`);
    save();
  }

  function showMeaning() {
    if (!current || judged) return;
    meaningShown = true;
    elements.meaning.hidden = false;
    elements.showMeaning.hidden = true;
    elements.mastered.hidden = false;
    elements.unfamiliar.hidden = false;
    elements.mastered.focus();
  }

  function updateProgress(known) {
    const wrong = new Set(state.progress.wrong);
    const mastered = new Set(state.progress.mastered);
    state.progress.attempts += 1;
    if (known) {
      state.progress.correct += 1;
      wrong.delete(current.id);
      mastered.add(current.id);
    } else {
      wrong.add(current.id);
      mastered.delete(current.id);
    }
    state.progress.wrong = [...wrong];
    state.progress.mastered = [...mastered];
    updateStats();
    save();
  }

  function judgeCard(known) {
    if (!current || judged || !meaningShown) return;
    judged = true;
    updateProgress(known);
    setFeedback(known ? '已记住，移出错词。' : '已记入错词，下次可只复习错词。');
    elements.mastered.hidden = true;
    elements.unfamiliar.hidden = true;
    elements.next.hidden = false;
    elements.next.focus();
  }

  function normaliseAnswer(value) {
    return value.trim().toLowerCase().replace(/[’‘]/g, "'");
  }

  function acceptedSpellings(item) {
    return [...new Set([item.word, item.display]
      .flatMap((value) => String(value || '').split(/[\/、,，]/))
      .map(normaliseAnswer)
      .filter(Boolean))];
  }

  function judgeSpelling(event) {
    event.preventDefault();
    if (!current || judged) return;
    const answer = normaliseAnswer(elements.answer.value);
    if (!answer) {
      setFeedback('请先输入英文词。');
      return;
    }
    judged = true;
    const correct = acceptedSpellings(current).includes(answer);
    updateProgress(correct);
    elements.word.textContent = current.display || current.word;
    elements.word.lang = 'en';
    elements.meaning.hidden = false;
    elements.answer.disabled = true;
    elements.answerForm.querySelector('button').disabled = true;
    elements.next.hidden = false;
    elements.next.focus();
    setFeedback(correct ? '拼写正确。' : `未匹配本题拼写。标准词形：${current.display || current.word}`);
    elements.prompt.textContent = '标准词形与中文释义：';
  }

  function next() {
    if (!judged || !state.session) return;
    elements.answer.disabled = false;
    elements.answerForm.querySelector('button').disabled = false;
    state.session.index += 1;
    if (state.session.index >= queue.length) {
      finish();
      return;
    }
    render();
  }

  function finish() {
    elements.card.hidden = true;
    state.session = null;
    elements.resume.hidden = true;
    save();
    setStatus('本组完成。可重新开始，或点击“只复习错词”。');
    updateStats();
    elements.start.focus();
  }

  function exportProgress() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'reed-vocabulary-progress.json';
    link.click();
    URL.revokeObjectURL(link.href);
    setStatus('进度备份已生成。');
  }

  async function importProgress(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 1000000) {
      setStatus('导入失败：文件超过 1 MB。');
      return;
    }
    try {
      const imported = normaliseState(JSON.parse(await file.text()));
      state = imported;
      queue = [];
      current = null;
      elements.card.hidden = true;
      elements.resume.hidden = !state.session;
      updateStats();
      save();
      setStatus('进度已导入；点击“继续上次”恢复未完成组。');
    } catch (error) {
      setStatus('导入失败：文件格式或词条版本不正确；本机原进度未改。');
    }
  }

  function init() {
    if (!words.length) {
      elements.start.disabled = true;
      elements.wrong.disabled = true;
      setStatus('词库加载失败，请刷新页面。');
      return;
    }
    load();
    updateStats();
    elements.setup.addEventListener('submit', (event) => { event.preventDefault(); start(false); });
    elements.resume.addEventListener('click', resume);
    elements.wrong.addEventListener('click', () => start(true));
    elements.export.addEventListener('click', exportProgress);
    elements.importButton.addEventListener('click', () => elements.importInput.click());
    elements.importInput.addEventListener('change', importProgress);
    elements.showMeaning.addEventListener('click', showMeaning);
    elements.mastered.addEventListener('click', () => judgeCard(true));
    elements.unfamiliar.addEventListener('click', () => judgeCard(false));
    elements.answerForm.addEventListener('submit', judgeSpelling);
    elements.next.addEventListener('click', next);
  }

  init();
})();
