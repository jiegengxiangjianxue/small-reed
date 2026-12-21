(() => {
  'use strict';

  const banks = window.REED_PRACTICE_BANKS || {};
  const storageKey = 'reed-practice-v1';
  const bankLabels = {
    calculus: '高等数学',
    politics: '政治',
    english: '英语',
    comprehensive: '数学专业综合',
  };
  const elements = {
    bank: document.getElementById('practice-bank'),
    topic: document.getElementById('practice-topic'),
    type: document.getElementById('practice-type'),
    count: document.getElementById('practice-count'),
    setup: document.getElementById('practice-setup'),
    start: document.getElementById('practice-start'),
    resume: document.getElementById('practice-resume'),
    wrong: document.getElementById('practice-wrong'),
    export: document.getElementById('practice-export'),
    importButton: document.getElementById('practice-import-button'),
    importFile: document.getElementById('practice-import'),
    status: document.getElementById('practice-status'),
    stats: document.getElementById('practice-stats'),
    card: document.getElementById('practice-card'),
    answerForm: document.getElementById('practice-answer-form'),
    number: document.getElementById('practice-question-number'),
    label: document.getElementById('practice-question-label'),
    stem: document.getElementById('practice-stem'),
    options: document.getElementById('practice-options'),
    written: document.getElementById('practice-written'),
    submit: document.getElementById('practice-submit'),
    reveal: document.getElementById('practice-reveal'),
    mastered: document.getElementById('practice-mastered'),
    unfamiliar: document.getElementById('practice-unfamiliar'),
    feedback: document.getElementById('practice-feedback'),
    answer: document.getElementById('practice-answer-text'),
    reference: document.getElementById('practice-answer'),
    explanation: document.getElementById('practice-explanation'),
    explanationText: document.getElementById('practice-explanation-text'),
    next: document.getElementById('practice-next'),
  };
  let state = readState();
  let session = null;

  function readState() {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey) || '{}');
      return value && typeof value === 'object' ? value : {};
    } catch (_) {
      return {};
    }
  }

  function saveState() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
      return true;
    } catch (_) {
      setStatus('浏览器未允许本地保存；本次关闭页面后进度会消失。');
      return false;
    }
  }

  function exportableState() {
    return { version: 1, banks: state.banks || {}, session: state.session || null };
  }

  function validIds(value) {
    return Array.isArray(value) && value.length <= 10000
      && value.every(id => typeof id === 'string' && id.length <= 120);
  }

  function validImportedState(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || value.version !== 1
        || !value.banks || typeof value.banks !== 'object' || Array.isArray(value.banks)) return null;
    const bankNames = Object.keys(value.banks);
    if (bankNames.some(name => !Object.prototype.hasOwnProperty.call(banks, name))) return null;
    for (const progress of Object.values(value.banks)) {
      if (!progress || typeof progress !== 'object' || Array.isArray(progress)
          || !validIds(progress.wrong) || !validIds(progress.mastered)
          || !Number.isSafeInteger(progress.attempts) || progress.attempts < 0
          || !Number.isSafeInteger(progress.correct) || progress.correct < 0) return null;
    }
    const saved = value.session;
    if (saved !== null && (!saved || typeof saved !== 'object' || Array.isArray(saved)
        || !Object.prototype.hasOwnProperty.call(banks, saved.bank) || !validIds(saved.ids)
        || !saved.ids.length || !Number.isSafeInteger(saved.index) || saved.index < 0
        || saved.index >= saved.ids.length || typeof saved.topic !== 'string'
        || typeof saved.wrongOnly !== 'boolean')) return null;
    return { version: 1, banks: value.banks, session: value.session };
  }

  function exportProgress() {
    const blob = new Blob([JSON.stringify(exportableState(), null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'reed-practice-progress.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 0);
    setStatus('进度已导出为 JSON 文件。');
  }

  async function importProgress(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const imported = validImportedState(JSON.parse(await file.text()));
      if (!imported) throw new Error('invalid progress');
      const previous = state;
      state = imported;
      if (!saveState()) state = previous;
      else location.reload();
    } catch (_) {
      setStatus('导入失败：文件不是有效的刷题进度，现有进度未变。');
    }
  }

  function bankQuestions(name = elements.bank.value) {
    return Array.isArray(banks[name]) ? banks[name] : [];
  }

  function bankProgress(name = elements.bank.value) {
    if (!state.banks || typeof state.banks !== 'object') state.banks = {};
    if (!state.banks[name] || typeof state.banks[name] !== 'object') {
      state.banks[name] = { wrong: [], mastered: [], attempts: 0, correct: 0 };
    }
    const value = state.banks[name];
    for (const key of ['wrong', 'mastered']) {
      if (!Array.isArray(value[key])) value[key] = [];
    }
    value.attempts = Number.isInteger(value.attempts) ? value.attempts : 0;
    value.correct = Number.isInteger(value.correct) ? value.correct : 0;
    return value;
  }

  function setStatus(message) {
    if (elements.status) elements.status.textContent = message;
  }

  function option(label, value) {
    const item = document.createElement('option');
    item.value = value;
    item.textContent = label;
    return item;
  }

  function updateTopics() {
    const topics = [...new Set(bankQuestions().map(question => question.topic).filter(Boolean))];
    const selected = elements.topic.value;
    elements.topic.replaceChildren(option('全科', 'all'));
    topics.sort((left, right) => left.localeCompare(right, 'zh-CN'))
      .forEach(topic => elements.topic.append(option(topic, topic)));
    if (topics.includes(selected)) elements.topic.value = selected;
    elements.wrong.disabled = bankProgress().wrong.length === 0;
    renderStats();
  }

  function renderStats() {
    const questions = bankQuestions();
    const progress = bankProgress();
    const wrong = filteredQuestions(true);
    elements.stats.textContent = `${bankLabels[elements.bank.value] || '当前科目'}：${questions.length} 题；已答 ${progress.attempts} 题；错题本 ${wrong.length} 题。`;
    elements.wrong.disabled = wrong.length === 0;
  }

  function shuffle(items) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index -= 1) {
      const other = Math.floor(Math.random() * (index + 1));
      [result[index], result[other]] = [result[other], result[index]];
    }
    return result;
  }

  function filteredQuestions(wrongOnly = false) {
    const topic = elements.topic.value;
    const type = elements.type.value;
    const progress = bankProgress();
    return bankQuestions().filter(question => (topic === 'all' || question.topic === topic)
      && (type === 'all' || (type === 'written' ? question.type === 'written' : question.type !== 'written'))
      && (!wrongOnly || progress.wrong.includes(question.id)));
  }

  function start(wrongOnly = false, savedSession = null) {
    const questions = filteredQuestions(wrongOnly);
    if (!questions.length) {
      setStatus(wrongOnly ? '当前科目暂无错题。先完成一组练习，错题会自动入本。' : '当前范围暂无题目。');
      return;
    }
    const ids = savedSession?.ids?.filter(id => questions.some(question => question.id === id));
    const count = elements.count.value === 'all' ? questions.length : Number(elements.count.value);
    session = savedSession && ids?.length ? {
      bank: elements.bank.value,
      topic: elements.topic.value,
      type: elements.type.value,
      ids,
      index: Math.min(Math.max(savedSession.index || 0, 0), ids.length - 1),
      wrongOnly: Boolean(savedSession.wrongOnly),
    } : {
      bank: elements.bank.value,
      topic: elements.topic.value,
      type: elements.type.value,
      ids: shuffle(questions).slice(0, count).map(question => question.id),
      index: 0,
      wrongOnly,
    };
    state.session = session;
    saveState();
    renderQuestion();
  }

  function currentQuestion() {
    if (!session) return null;
    return bankQuestions(session.bank).find(question => question.id === session.ids[session.index]) || null;
  }

  function setVisible(element, visible) {
    if (element) element.hidden = !visible;
  }

  function renderQuestion() {
    const question = currentQuestion();
    if (!question) {
      finish();
      return;
    }
    const total = session.ids.length;
    elements.number.textContent = `第 ${session.index + 1} / ${total} 题`;
    elements.label.textContent = `${bankLabels[session.bank] || session.bank} · ${question.topic} · ${question.type === 'written' ? '主观题' : question.type === 'multiple' ? '多选题' : '单选题'}`;
    elements.stem.textContent = question.stem;
    elements.options.replaceChildren();
    elements.written.value = '';
    elements.answer.textContent = question.answer;
    elements.explanationText.textContent = question.explanation;
    elements.feedback.textContent = '';
    elements.explanation.open = false;
    setVisible(elements.explanation, false);
    setVisible(elements.reference, false);
    elements.written.hidden = question.type !== 'written';
    elements.submit.hidden = question.type === 'written';
    elements.reveal.hidden = question.type !== 'written';
    elements.mastered.hidden = true;
    elements.unfamiliar.hidden = true;
    elements.next.hidden = true;
    setVisible(elements.answer, false);
    setVisible(elements.feedback, false);
    if (question.type !== 'written') {
      question.options.forEach((text, index) => {
        const label = document.createElement('label');
        label.className = 'practice-option';
        const input = document.createElement('input');
        input.type = question.type === 'multiple' ? 'checkbox' : 'radio';
        input.name = `practice-answer-${question.id}`;
        input.value = String(index);
        const letter = document.createElement('span');
        letter.className = 'practice-option-letter';
        letter.textContent = String.fromCharCode(65 + index);
        const content = document.createElement('span');
        content.textContent = text;
        label.append(input, letter, content);
        elements.options.append(label);
      });
    }
    setVisible(elements.card, true);
    setStatus('先作答，再看解析。客观题提交后即时反馈；主观题先自评。');
    elements.card.scrollIntoView({ block: 'start' });
  }

  function selectedAnswers() {
    return [...elements.options.querySelectorAll('input:checked')]
      .map(input => Number(input.value)).sort((left, right) => left - right);
  }

  function answersEqual(left, right) {
    return left.length === right.length && left.every((value, index) => value === right[index]);
  }

  function updateWrong(question, correct) {
    const progress = bankProgress(session.bank);
    progress.attempts += 1;
    if (correct) progress.correct += 1;
    progress.wrong = progress.wrong.filter(id => id !== question.id);
    if (!correct && !progress.wrong.includes(question.id)) progress.wrong.push(question.id);
    saveState();
    renderStats();
  }

  function submitObjective() {
    const question = currentQuestion();
    const selected = selectedAnswers();
    if (!question || !selected.length) {
      setStatus('先选择答案。');
      return;
    }
    const correct = answersEqual(selected, [...question.answer].sort((left, right) => left - right));
    updateWrong(question, correct);
    elements.options.querySelectorAll('input').forEach(input => { input.disabled = true; });
    elements.feedback.textContent = correct ? '答对。' : `未答对。参考答案：${question.answer.map(index => String.fromCharCode(65 + index)).join('、')}`;
    elements.feedback.dataset.result = correct ? 'correct' : 'wrong';
    setVisible(elements.feedback, true);
    setVisible(elements.explanation, true);
    elements.explanation.open = true;
    elements.submit.hidden = true;
    elements.next.hidden = false;
    setStatus(correct ? '本题已记为正确。' : '本题已放入错题本。看完解析再继续。');
  }

  function revealWritten() {
    if (!currentQuestion()) return;
    setVisible(elements.answer, true);
    setVisible(elements.reference, true);
    setVisible(elements.explanation, true);
    elements.mastered.hidden = false;
    elements.unfamiliar.hidden = false;
    elements.reveal.hidden = true;
    setStatus('对照参考答案后自评；主观题不做自动判分。');
  }

  function markWritten(mastered) {
    const question = currentQuestion();
    if (!question) return;
    const progress = bankProgress(session.bank);
    progress.attempts += 1;
    progress.wrong = progress.wrong.filter(id => id !== question.id);
    if (!mastered && !progress.wrong.includes(question.id)) progress.wrong.push(question.id);
    if (mastered && !progress.mastered.includes(question.id)) progress.mastered.push(question.id);
    saveState();
    renderStats();
    elements.feedback.textContent = mastered ? '已记为掌握。' : '已放入错题本。';
    elements.feedback.dataset.result = mastered ? 'correct' : 'wrong';
    setVisible(elements.feedback, true);
    elements.mastered.hidden = true;
    elements.unfamiliar.hidden = true;
    elements.next.hidden = false;
    setStatus(mastered ? '自评已保存。' : '自评已保存，下次可从错题本重做。');
  }

  function nextQuestion() {
    if (!session) return;
    if (session.index + 1 >= session.ids.length) {
      finish();
      return;
    }
    session.index += 1;
    state.session = session;
    saveState();
    renderQuestion();
  }

  function finish() {
    const progress = bankProgress(session?.bank || elements.bank.value);
    const total = session?.ids.length || 0;
    setVisible(elements.card, false);
    state.session = null;
    session = null;
    saveState();
    renderStats();
    elements.resume.hidden = true;
    setStatus(`本组完成：${total} 题。当前错题本 ${progress.wrong.length} 题，可继续按科重做。`);
  }

  function restore() {
    const saved = state.session;
    if (!saved || !Array.isArray(saved.ids) || !saved.ids.length || !banks[saved.bank]) return;
    elements.bank.value = saved.bank;
    updateTopics();
    if (saved.topic && [...elements.topic.options].some(optionItem => optionItem.value === saved.topic)) elements.topic.value = saved.topic;
    if (saved.type && [...elements.type.options].some(optionItem => optionItem.value === saved.type)) elements.type.value = saved.type;
    elements.resume.hidden = false;
    elements.resume.textContent = `继续上次（${saved.index + 1}/${saved.ids.length}）`;
    elements.resume.onclick = () => start(Boolean(saved.wrongOnly), saved);
  }

  function resetSession() {
    session = null;
    state.session = null;
    saveState();
    setVisible(elements.card, false);
    elements.resume.hidden = true;
  }

  function setupChanged() {
    resetSession();
    updateTopics();
    setStatus('范围或题型已更改。重新开始这一组即可。');
  }

  elements.bank.addEventListener('change', setupChanged);
  elements.topic.addEventListener('change', setupChanged);
  elements.type.addEventListener('change', setupChanged);
  elements.export.addEventListener('click', exportProgress);
  elements.importButton.addEventListener('click', () => elements.importFile.click());
  elements.importFile.addEventListener('change', importProgress);
  elements.setup.addEventListener('submit', event => { event.preventDefault(); start(false); });
  elements.wrong.addEventListener('click', () => start(true));
  elements.answerForm.addEventListener('submit', event => { event.preventDefault(); submitObjective(); });
  elements.reveal.addEventListener('click', revealWritten);
  elements.mastered.addEventListener('click', () => markWritten(true));
  elements.unfamiliar.addEventListener('click', () => markWritten(false));
  elements.next.addEventListener('click', nextQuestion);
  updateTopics();
  restore();
})();
