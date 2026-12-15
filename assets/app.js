const STORE_KEY = 'english_mock_exam_v2';
const MEDIA_DB = 'english-mock-exam-media';
const MEDIA_STORE = 'attachments';
const ADMIN_SESSION_KEY = 'english_mock_exam_admin';

const $ = id => document.getElementById(id);
const readStoredState = () => {
  const raw = localStorage.getItem(STORE_KEY);
  if (!raw) return { customExams: [], history: [] };
  const parsed = JSON.parse(raw);
  if (!parsed || !Array.isArray(parsed.customExams) || !Array.isArray(parsed.history)) {
    throw new Error('Dữ liệu thi đã lưu không đúng định dạng.');
  }
  return parsed;
};
const store = readStoredState();

let activeExam = null;
let activeItems = [];
let currentItem = 0;
let responses = {};
let timerId = null;
let secondsRemaining = 0;
let activeContextSection = -1;
let contextRequest = 0;
let objectUrls = [];
let editingExamId = null;

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}

function saveStore() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch (error) {
    console.error('Unable to save exam data to local storage.', error);
    alert('Không thể lưu dữ liệu trên trình duyệt. Hãy kiểm tra dung lượng lưu trữ còn trống.');
    throw error;
  }
}

function allExams() {
  return [...OFFICIAL_EXAMS, ...store.customExams];
}

function countAnswers(question) {
  return question.answer ? String(question.answer).split(' | ').length : 1;
}

function examItemCount(exam) {
  return exam.sections.reduce((total, section) =>
    total + section.questions.reduce((count, question) => count + countAnswers(question), 0), 0);
}

function sectionCategory(section) {
  if (section.category) return section.category;
  const name = String(section.name || '').toLowerCase();
  if (name.includes('listening') || name.includes('nghe')) return 'Listening';
  if (name.includes('reading') || name.includes('cloze') || name.includes('đọc')) return 'Reading';
  return 'Writing';
}

function setView(name) {
  if (timerId && !confirm('Bài thi đang diễn ra. Bạn muốn rời bài và hủy lượt làm hiện tại?')) return;
  stopTimer();
  document.querySelectorAll('.page-view').forEach(view => view.classList.toggle('hidden', view.id !== `${name}View`));
  document.querySelectorAll('[data-view-link]').forEach(button => button.classList.toggle('active', button.dataset.viewLink === name));
  if (name === 'home') renderExamCatalog();
  if (name === 'history') renderHistory();
  if (name === 'admin') renderAdmin();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.querySelectorAll('[data-view-link]').forEach(button => {
  button.addEventListener('click', () => setView(button.dataset.viewLink));
});

function setupFilters() {
  const topics = [...new Set(allExams().map(exam => exam.topic).filter(Boolean))].sort();
  const difficulties = [...new Set(allExams().map(exam => exam.difficulty).filter(Boolean))].sort();
  $('topicFilter').innerHTML = '<option value="">Tất cả chủ đề</option>' + topics.map(topic => `<option>${esc(topic)}</option>`).join('');
  $('difficultyFilter').innerHTML = '<option value="">Tất cả mức độ</option>' + difficulties.map(level => `<option>${esc(level)}</option>`).join('');
}

function renderExamCatalog() {
  setupFilters();
  const query = $('examSearch').value.trim().toLocaleLowerCase('vi');
  const topic = $('topicFilter').value;
  const difficulty = $('difficultyFilter').value;
  const exams = allExams().filter(exam =>
    (!topic || exam.topic === topic) &&
    (!difficulty || exam.difficulty === difficulty) &&
    (!query || `${exam.title} ${exam.topic || ''} ${exam.description || ''}`.toLocaleLowerCase('vi').includes(query))
  );
  $('examCount').textContent = `${exams.length} đề thi`;
  $('examList').innerHTML = exams.map(exam => {
    const categories = new Set(exam.sections.map(sectionCategory));
    const categoryNames = ['Listening', 'Reading', 'Writing'].filter(category => categories.has(category)).join(' · ');
    return `<article class="exam-card">
      <div class="card-tags"><span class="tag">${esc(exam.topic || 'Luyện tập')}</span><span class="tag gray">${esc(exam.difficulty || 'Tự chọn')}</span></div>
      <h3>${esc(exam.title)}</h3>
      <p>${esc(exam.description || 'Luyện tập theo cấu trúc đề thi.')}</p>
      <div class="exam-card-meta"><span>${examItemCount(exam)} câu</span><span>${Number(exam.duration) || 60} phút</span><span>${esc(categoryNames)}</span></div>
      <button class="button button-primary" type="button" data-start-exam="${esc(exam.id)}">Bắt đầu thi</button>
    </article>`;
  }).join('');
  $('emptyExams').classList.toggle('hidden', exams.length > 0);
  $('examList').querySelectorAll('[data-start-exam]').forEach(button => {
    button.addEventListener('click', () => startExam(allExams().find(exam => exam.id === button.dataset.startExam)));
  });
}

async function deleteMedia(id) {
  const database = await getMediaDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(MEDIA_STORE, 'readwrite');
    transaction.objectStore(MEDIA_STORE).delete(id);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error || new Error('Không thể xóa tệp đính kèm.')); };
  });
}

$('examSearch').addEventListener('input', renderExamCatalog);
$('topicFilter').addEventListener('change', renderExamCatalog);
$('difficultyFilter').addEventListener('change', renderExamCatalog);

function buildQuestionItems(exam) {
  const result = [];
  exam.sections.forEach((section, sectionIndex) => {
    section.questions.forEach((question, questionIndex) => {
      const answers = question.answer ? String(question.answer).split(' | ') : [''];
      const blankNumbers = [...String(question.prompt).matchAll(/\((\d+)(?:-[^)]+)?\)([^()\n]*?)_{2,}/g)].map(match => Number(match[1]));
      answers.forEach((answer, answerIndex) => {
        result.push({
          id: `${sectionIndex}-${questionIndex}-${answerIndex}`,
          section,
          sectionIndex,
          question,
          questionIndex,
          answer,
          answerIndex,
          answerCount: answers.length,
          sourceNumber: blankNumbers[answerIndex] || Number(String(question.prompt).match(/^\s*(\d+)\./)?.[1]) || null,
          points: Number.isFinite(Number(question.points)) && Number(question.points) >= 0 ? Number(question.points) / answers.length : 1,
          essay: question.type === 'essay',
          options: question.optionsByAnswer?.[answerIndex] || (answers.length === 1 ? question.options : null)
        });
      });
    });
  });
  return result;
}

function splitReadingPrompt(prompt) {
  const match = String(prompt).match(/^Bài đọc:\s*([\s\S]*?)\n{2,}(\d+\.\s[\s\S]*)$/);
  if (!match) return { context: '', question: String(prompt) };
  return { context: match[1], question: match[2] };
}

function startExam(exam) {
  if (!exam) return;
  clearObjectUrls();
  activeExam = exam;
  activeItems = buildQuestionItems(exam);
  currentItem = 0;
  responses = {};
  activeContextSection = -1;
  $('liveExamTitle').textContent = exam.title;
  $('liveExamSubtitle').textContent = `${exam.topic || 'Luyện tập'} · ${activeItems.length} câu · ${Number(exam.duration) || 60} phút`;
  $('examBadge').textContent = 'ĐANG LÀM BÀI';
  $('questionNav').innerHTML = activeItems.map((item, index) =>
    `<button type="button" data-question-index="${index}" aria-label="Đi tới câu ${index + 1}" title="${esc(item.section.name)}">${index + 1}</button>`
  ).join('');
  $('questionNav').querySelectorAll('[data-question-index]').forEach(button => {
    button.addEventListener('click', () => showQuestion(Number(button.dataset.questionIndex)));
  });
  const sectionButtons = [];
  exam.sections.forEach((section, index) => {
    const firstItem = activeItems.findIndex(item => item.sectionIndex === index);
    if (firstItem >= 0) sectionButtons.push(`<button type="button" class="section-jump" data-section-index="${firstItem}">${esc(sectionCategory(section))} · ${esc(section.name)}</button>`);
  });
  $('sectionNav').innerHTML = sectionButtons.join('');
  $('sectionNav').querySelectorAll('[data-section-index]').forEach(button => {
    button.addEventListener('click', () => showQuestion(Number(button.dataset.sectionIndex)));
  });
  $('homeView').classList.add('hidden');
  $('historyView').classList.add('hidden');
  $('adminView').classList.add('hidden');
  $('resultView').classList.add('hidden');
  $('examView').classList.remove('hidden');
  document.querySelectorAll('[data-view-link]').forEach(button => button.classList.toggle('active', button.dataset.viewLink === 'home'));
  secondsRemaining = Math.max(1, Number(exam.duration) || 60) * 60;
  showTimer();
  timerId = setInterval(() => {
    secondsRemaining -= 1;
    showTimer();
    if (secondsRemaining <= 0) finishExam(true);
  }, 1000);
  window.onbeforeunload = () => 'Bài thi đang diễn ra.';
  showQuestion(0);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showTimer() {
  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  $('timer').textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function stopTimer() {
  if (timerId) clearInterval(timerId);
  timerId = null;
  window.onbeforeunload = null;
}

function clearObjectUrls() {
  objectUrls.forEach(url => URL.revokeObjectURL(url));
  objectUrls = [];
}

function responseIsAnswered(item) {
  return String(responses[item.id] || '').trim().length > 0;
}

function updateQuestionProgress() {
  const answeredCount = activeItems.filter(responseIsAnswered).length;
  $('progressLabel').textContent = `${answeredCount} / ${activeItems.length} câu đã làm`;
  $('progressBar').style.width = `${activeItems.length ? Math.round(answeredCount / activeItems.length * 100) : 0}%`;
  $('questionNav').querySelectorAll('[data-question-index]').forEach((button, index) => {
    button.classList.toggle('answered', responseIsAnswered(activeItems[index]));
    button.classList.toggle('current', index === currentItem);
    button.classList.toggle('essay-question', activeItems[index].essay);
  });
}

function showQuestion(index) {
  if (!activeItems[index]) return;
  currentItem = index;
  const item = activeItems[index];
  const previous = activeItems[index - 1];
  if (previous?.sectionIndex !== item.sectionIndex) {
    activeContextSection = -1;
    renderSectionContext(item.section, item.sectionIndex);
  }
  const parsed = splitReadingPrompt(item.question.prompt);
  const prompt = parsed.question.replace(/^\s*\d+\.\s*/, '');
  const hasOptions = item.options?.length || item.question.type === 'choice';
  const sourceLabel = item.sourceNumber ? ` · Số ${item.sourceNumber} trong đề` : '';
  $('questionBody').innerHTML = `<div class="question-meta"><span class="question-number">CÂU ${index + 1} · ${esc(item.section.name)}${sourceLabel}</span><span class="question-points">${item.essay ? 'Tự luận' : `${Number(item.points.toFixed(2))} điểm`}</span></div><div class="question-prompt" id="activePrompt"></div><div id="activeAnswer"></div>`;
  const promptElement = $('activePrompt');
  const inserted = !hasOptions && item.answerCount > 1 && insertInlineAnswer(promptElement, prompt, item);
  if (!inserted) promptElement.textContent = prompt;
  if (hasOptions) {
    renderChoices(item, $('activeAnswer'));
  } else if (!inserted) {
    renderTextAnswer(item, $('activeAnswer'));
  }
  $('previousQuestion').disabled = index === 0;
  $('nextQuestion').textContent = index === activeItems.length - 1 ? 'Đến phần nộp bài' : 'Câu tiếp theo';
  $('questionPosition').textContent = `${index + 1} / ${activeItems.length}`;
  updateQuestionProgress();
  window.scrollTo({ top: $('examView').offsetTop, behavior: 'smooth' });
}

function insertInlineAnswer(container, prompt, item) {
  const blankPattern = /\((\d+)(-[^)]+)?\)([^()\n]*?)_{2,}/g;
  let match;
  let lastIndex = 0;
  let inserted = false;
  while ((match = blankPattern.exec(prompt)) !== null) {
    container.append(document.createTextNode(prompt.slice(lastIndex, match.index)));
    if (Number(match[1]) === item.sourceNumber) {
      container.append(document.createTextNode(`(${match[1]}${match[2] || ''})${match[3]}`));
      const input = document.createElement('input');
      input.className = 'inline-blank';
      input.type = 'text';
      input.autocomplete = 'off';
      input.setAttribute('aria-label', `Câu ${item.sourceNumber}`);
      input.value = responses[item.id] || '';
      bindAnswerInput(input, item);
      container.append(input);
      inserted = true;
    } else {
      container.append(document.createTextNode(match[0]));
    }
    lastIndex = blankPattern.lastIndex;
  }
  container.append(document.createTextNode(prompt.slice(lastIndex)));
  return inserted;
}

function renderTextAnswer(item, container) {
  const input = document.createElement(item.essay ? 'textarea' : 'input');
  input.className = `answer-input${item.essay ? ' long-answer' : ''}`;
  input.type = 'text';
  input.autocomplete = 'off';
  input.placeholder = item.essay ? 'Nhập câu trả lời của bạn...' : 'Nhập câu trả lời...';
  input.value = responses[item.id] || '';
  bindAnswerInput(input, item);
  container.append(input);
  if (!item.answer && !item.essay) container.insertAdjacentHTML('beforeend', '<div class="answer-note">Đáp án cho câu này chưa có trong tài liệu gốc.</div>');
  else if (item.question.optionsByAnswer && !item.options?.length) {
    container.insertAdjacentHTML('beforeend', '<div class="answer-note">Các lựa chọn cho câu này không có trong tài liệu gốc; hãy nhập chữ cái đáp án.</div>');
  }
}

function renderChoices(item, container) {
  const options = item.options?.length ? item.options : ['A', 'B', 'C', 'D'];
  const group = document.createElement('div');
  group.className = 'choice-list';
  options.forEach((option, index) => {
    const value = String(option).match(/^\s*([A-D])[\.\)]/)?.[1] || String.fromCharCode(65 + index);
    const label = document.createElement('label');
    label.className = 'choice-option';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = `answer-${item.id}`;
    input.value = value;
    input.checked = responses[item.id] === value;
    input.addEventListener('change', () => {
      responses[item.id] = value;
      updateQuestionProgress();
    });
    const text = document.createElement('span');
    text.textContent = option;
    label.append(input, text);
    group.append(label);
  });
  container.append(group);
  if (item.question.type === 'choice' && !item.options?.length) {
    const note = document.createElement('div');
    note.className = 'answer-note';
    note.textContent = 'Tài liệu gốc chỉ cung cấp các lựa chọn A/B/C/D cho câu này.';
    container.append(note);
  }
}

function bindAnswerInput(input, item) {
  input.addEventListener('input', () => {
    responses[item.id] = input.value;
    updateQuestionProgress();
  });
}

async function renderSectionContext(section, sectionIndex) {
  if (activeContextSection === sectionIndex) return;
  activeContextSection = sectionIndex;
  const request = ++contextRequest;
  const contextElement = $('questionContext');
  contextElement.innerHTML = '';
  contextElement.classList.add('hidden');
  const question = section.questions[0];
  const parsed = question ? splitReadingPrompt(question.prompt) : { context: '' };
  const hasContext = Boolean(section.instructions || section.passage || parsed.context || section.imageId || section.image || section.audioId || section.audio);
  if (!hasContext) return;
  const details = document.createElement('details');
  details.open = true;
  details.innerHTML = `<summary>${section.passage || parsed.context ? 'Đọc/nghe nội dung phần thi' : 'Hướng dẫn phần thi'}</summary>`;
  const content = document.createElement('div');
  content.className = 'context-copy';
  content.textContent = [section.instructions, section.passage || parsed.context].filter(Boolean).join('\n\n');
  details.append(content);
  contextElement.append(details);
  contextElement.classList.remove('hidden');
  if (section.audio) {
    const audio = document.createElement('audio');
    audio.controls = true;
    audio.preload = 'none';
    audio.src = section.audio;
    audio.className = 'audio-player';
    contextElement.append(audio);
  } else if (section.audioId) {
    const blob = await readMedia(section.audioId);
    if (request !== contextRequest) return;
    if (blob) {
      const audio = document.createElement('audio');
      audio.controls = true;
      audio.preload = 'none';
      audio.src = createObjectUrl(blob);
      audio.className = 'audio-player';
      contextElement.append(audio);
    } else {
      showMediaError(contextElement, 'Không tìm thấy tệp nghe đã lưu trên trình duyệt này.');
    }
  }
  const imageId = section.imageId;
  if (section.image || imageId) {
    const image = document.createElement('img');
    image.alt = `Hình minh họa: ${section.name}`;
    image.className = 'context-image';
    if (section.image) image.src = section.image;
    else {
      const blob = await readMedia(imageId);
      if (request !== contextRequest) return;
      if (blob) image.src = createObjectUrl(blob);
      else {
        showMediaError(contextElement, 'Không tìm thấy hình ảnh đã lưu trên trình duyệt này.');
        return;
      }
    }
    contextElement.append(image);
  }
}

function showMediaError(container, message) {
  const note = document.createElement('p');
  note.className = 'answer-note';
  note.textContent = message;
  container.append(note);
}

function createObjectUrl(blob) {
  const url = URL.createObjectURL(blob);
  objectUrls.push(url);
  return url;
}

$('previousQuestion').addEventListener('click', () => showQuestion(currentItem - 1));
$('nextQuestion').addEventListener('click', () => {
  if (currentItem < activeItems.length - 1) showQuestion(currentItem + 1);
  else $('submitExam').focus();
});
$('leaveExam').addEventListener('click', () => setView('home'));
$('submitExam').addEventListener('click', () => finishExam(false));

function compareAnswer(userAnswer, expected) {
  const normalize = value => String(value || '').toLocaleLowerCase('en')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘]/g, "'")
    .replace(/[-–—]/g, ' ')
    .replace(/[.,!?;:()"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const user = normalize(userAnswer);
  if (!user) return false;
  return String(expected).split('/').some(answer => normalize(answer) === user);
}

function finishExam(autoSubmitted) {
  if (!activeExam || !activeItems.length) return;
  const unanswered = activeItems.filter(item => !responseIsAnswered(item)).length;
  if (!autoSubmitted && unanswered && !confirm(`Bạn còn ${unanswered} câu chưa trả lời. Vẫn nộp bài chứ?`)) return;
  if (!autoSubmitted && !unanswered && !confirm('Bạn chắc chắn muốn nộp bài?')) return;
  stopTimer();
  const resultDetails = activeItems.map((item, index) => {
    const user = String(responses[item.id] || '').trim();
    const hasKey = Boolean(item.answer);
    const gradable = !item.essay && hasKey;
    const correct = gradable && compareAnswer(user, item.answer);
    return {
      number: index + 1,
      section: item.section.name,
      prompt: splitReadingPrompt(item.question.prompt).question.replace(/^\s*\d+\.\s*/, ''),
      user,
      answer: item.answer,
      points: item.points,
      correct,
      gradable,
      essay: item.essay
    };
  });
  const scored = resultDetails.filter(detail => detail.gradable);
  const score = scored.reduce((sum, detail) => sum + (detail.correct ? detail.points : 0), 0);
  const maxScore = scored.reduce((sum, detail) => sum + detail.points, 0);
  const record = {
    id: `result-${Date.now()}`,
    examId: activeExam.id,
    title: activeExam.title,
    date: new Date().toISOString(),
    score,
    maxScore,
    correctCount: scored.filter(detail => detail.correct).length,
    wrongCount: scored.filter(detail => !detail.correct).length,
    ungradedCount: resultDetails.length - scored.length,
    autoSubmitted,
    details: resultDetails
  };
  store.history.unshift(record);
  saveStore();
  clearObjectUrls();
  $('examView').classList.add('hidden');
  $('resultView').classList.remove('hidden');
  document.querySelectorAll('[data-view-link]').forEach(button => button.classList.toggle('active', button.dataset.viewLink === 'home'));
  renderResult(record);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderResult(record) {
  $('resultTitle').textContent = record.autoSubmitted ? 'Thời gian đã kết thúc' : 'Bài thi đã hoàn thành';
  const manualScoreNote = record.ungradedCount ? ' · Câu tự luận/chưa có đáp án không tính vào điểm tự động.' : '';
  $('resultSubtitle').textContent = `${record.title} · ${new Date(record.date).toLocaleString('vi-VN')}${record.autoSubmitted ? ' · Bài được tự động nộp khi hết giờ.' : ''}${manualScoreNote}`;
  $('resultSummary').innerHTML = [
    [`${Number(record.score.toFixed(2))} / ${Number(record.maxScore.toFixed(2))}`, 'Điểm tự động chấm'],
    [record.correctCount, 'Câu đúng'],
    [record.wrongCount, 'Câu sai'],
    [record.ungradedCount, 'Câu tự luận/chưa có đáp án']
  ].map(([value, label]) => `<div class="score-tile"><strong>${esc(value)}</strong><span>${esc(label)}</span></div>`).join('');
  $('resultDetails').innerHTML = record.details.map(detail => {
    const status = detail.gradable ? (detail.correct ? 'correct' : 'incorrect') : 'ungraded';
    const statusText = detail.gradable ? (detail.correct ? 'Đúng' : 'Chưa đúng') : (detail.essay ? 'Tự đối chiếu' : 'Chưa có đáp án');
    const reference = detail.answer ? esc(detail.answer) : 'Chưa có đáp án tham khảo trong tài liệu gốc.';
    return `<article class="result-item ${status}">
      <div class="result-item-head"><span>Câu ${detail.number} · ${esc(detail.section)}</span><span>${statusText}${detail.gradable ? ` · ${detail.correct ? Number(detail.points.toFixed(2)) : 0}/${Number(detail.points.toFixed(2))} điểm` : ''}</span></div>
      <p>${esc(detail.prompt)}</p>
      <p class="muted">Bạn trả lời: ${esc(detail.user || '(bỏ trống)')}</p>
      <p class="answer-reference">Đáp án tham khảo: ${reference}</p>
    </article>`;
  }).join('');
  $('retryExam').onclick = () => startExam(allExams().find(exam => exam.id === record.examId) || OFFICIAL_EXAMS[0]);
}

$('backToExams').addEventListener('click', () => setView('home'));

function renderHistory() {
  $('historyList').innerHTML = store.history.map(record => `
    <article class="history-entry">
      <div><h3>${esc(record.title)}</h3><p>${new Date(record.date).toLocaleString('vi-VN')} · ${record.correctCount} đúng · ${record.wrongCount} sai${record.ungradedCount ? ` · ${record.ungradedCount} tự luận/chưa có đáp án` : ''}</p></div>
      <div class="history-score">${Number(record.score.toFixed(2))} / ${Number(record.maxScore.toFixed(2))} điểm <button class="history-open" data-result-id="${esc(record.id)}" type="button">Xem lại</button></div>
    </article>`).join('');
  $('emptyHistory').classList.toggle('hidden', store.history.length > 0);
  $('historyList').querySelectorAll('[data-result-id]').forEach(button => {
    button.addEventListener('click', () => {
      const record = store.history.find(entry => entry.id === button.dataset.resultId);
      if (!record) return;
      $('historyView').classList.add('hidden');
      $('resultView').classList.remove('hidden');
      renderResult(record);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

$('clearHistory').addEventListener('click', () => {
  if (!store.history.length || !confirm('Xóa toàn bộ lịch sử làm bài trên trình duyệt này?')) return;
  store.history = [];
  saveStore();
  renderHistory();
});

function getMediaDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(MEDIA_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(MEDIA_STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Không thể mở kho lưu tệp trên trình duyệt.'));
  });
}

async function saveMedia(id, blob) {
  const database = await getMediaDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(MEDIA_STORE, 'readwrite');
    transaction.objectStore(MEDIA_STORE).put(blob, id);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error || new Error('Không thể lưu tệp đính kèm.')); };
  });
}

async function readMedia(id) {
  const database = await getMediaDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(MEDIA_STORE, 'readonly');
    const request = transaction.objectStore(MEDIA_STORE).get(id);
    request.onsuccess = () => { database.close(); resolve(request.result || null); };
    request.onerror = () => { database.close(); reject(request.error || new Error('Không thể đọc tệp đính kèm.')); };
  });
}

function isAdminUnlocked() {
  return sessionStorage.getItem(ADMIN_SESSION_KEY) === 'true';
}

function renderAdmin() {
  $('adminLock').classList.toggle('hidden', isAdminUnlocked());
  $('adminWorkspace').classList.toggle('hidden', !isAdminUnlocked());
  if (isAdminUnlocked()) renderAdminExamList();
}

$('adminLoginForm').addEventListener('submit', event => {
  event.preventDefault();
  const password = localStorage.getItem('english_mock_exam_admin_password') || 'admin123';
  if ($('adminPassword').value !== password) {
    $('adminLoginMessage').textContent = 'Mật khẩu chưa đúng.';
    return;
  }
  sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
  $('adminPassword').value = '';
  $('adminLoginMessage').textContent = '';
  renderAdmin();
});

function renderAdminExamList() {
  const rows = [
    ...OFFICIAL_EXAMS.map(exam => `<article class="admin-exam-row"><div><strong>${esc(exam.title)}</strong><small>Đề gốc · Không chỉnh sửa trực tiếp · ${examItemCount(exam)} câu</small></div><div class="admin-actions"><button type="button" data-clone-official="${esc(exam.id)}">Sao chép để chỉnh sửa</button></div></article>`),
    ...store.customExams.map(exam => `<article class="admin-exam-row"><div><strong>${esc(exam.title)}</strong><small>${esc(exam.topic || 'Luyện tập')} · ${examItemCount(exam)} câu</small></div><div class="admin-actions"><button type="button" data-edit-exam="${esc(exam.id)}">Chỉnh sửa</button><button type="button" class="danger" data-delete-exam="${esc(exam.id)}">Xóa</button></div></article>`)
  ];
  $('adminExamList').innerHTML = rows.join('');
  $('adminExamList').querySelectorAll('[data-clone-official]').forEach(button => button.addEventListener('click', () => {
    const exam = OFFICIAL_EXAMS.find(entry => entry.id === button.dataset.cloneOfficial);
    if (exam) openBuilder(exam, true);
  }));
  $('adminExamList').querySelectorAll('[data-edit-exam]').forEach(button => button.addEventListener('click', () => {
    const exam = store.customExams.find(entry => entry.id === button.dataset.editExam);
    if (exam) openBuilder(exam, false);
  }));
  $('adminExamList').querySelectorAll('[data-delete-exam]').forEach(button => button.addEventListener('click', () => {
    if (!confirm('Xóa đề thi này khỏi trình duyệt hiện tại?')) return;
    deleteCustomExam(button.dataset.deleteExam);
  }));
}

async function deleteCustomExam(id) {
  const exam = store.customExams.find(entry => entry.id === id);
  if (!exam) return;
  try {
    const mediaIds = [...new Set(exam.sections.flatMap(section => [section.audioId, section.imageId]).filter(Boolean))];
    for (const mediaId of mediaIds) await deleteMedia(mediaId);
    store.customExams = store.customExams.filter(entry => entry.id !== id);
    saveStore();
    renderAdminExamList();
    renderExamCatalog();
  } catch (error) {
    console.error('Unable to delete the exam and its attachments.', error);
    alert('Không thể xóa đề thi hoặc tệp đính kèm khỏi trình duyệt.');
  }
}

function openBuilder(exam = null, clone = false) {
  editingExamId = exam && !clone ? exam.id : null;
  $('examBuilder').reset();
  $('sectionsEditor').innerHTML = '';
  $('builderMessage').textContent = '';
  $('builderMode').textContent = editingExamId ? 'CHỈNH SỬA ĐỀ' : (clone ? 'BẢN SAO CÓ THỂ CHỈNH SỬA' : 'ĐỀ MỚI');
  $('builderTitle').textContent = editingExamId ? 'Chỉnh sửa đề thi' : 'Tạo đề thi';
  $('builderExamTitle').value = clone ? `${exam.title} - Bản chỉnh sửa` : (exam?.title || '');
  $('builderTopic').value = exam?.topic || '';
  $('builderDifficulty').value = exam?.difficulty || 'Trung bình';
  $('builderDuration').value = exam?.duration || 60;
  $('builderDescription').value = clone ? `${exam.description || ''} (Bản sao chỉnh sửa)` : (exam?.description || '');
  (exam?.sections || []).forEach(section => addBuilderSection(section));
  $('examBuilder').classList.remove('hidden');
  $('examBuilder').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('newExamButton').addEventListener('click', () => openBuilder());
$('cancelBuilder').addEventListener('click', () => {
  $('examBuilder').classList.add('hidden');
  editingExamId = null;
});

function addBuilderSection(section = {}) {
  const element = document.createElement('div');
  element.className = 'admin-section';
  element.dataset.audioId = section.audioId || '';
  element.dataset.imageId = section.imageId || '';
  element.dataset.audio = section.audio || '';
  element.innerHTML = `<div class="admin-section-head"><h4>Phần thi</h4><button type="button" class="remove-section">Xóa phần</button></div>
    <div class="admin-section-grid">
      <label class="field"><span>Nhóm kỹ năng</span><select class="section-category"><option>Listening</option><option>Reading</option><option>Writing</option></select></label>
      <label class="field"><span>Tên phần thi *</span><input class="section-name" required placeholder="Ví dụ: Listening - Part 1"></label>
    </div>
    <label class="field"><span>Hướng dẫn</span><input class="section-instructions" placeholder="Hướng dẫn làm phần thi"></label>
    <label class="field"><span>Bài đọc hoặc nội dung chung (nếu có)</span><textarea class="section-passage" placeholder="Nội dung bài đọc..."></textarea></label>
    <div class="upload-row">
      <label class="field"><span>File nghe MP3</span><input class="section-audio" type="file" accept="audio/mpeg,audio/mp3,audio/*"><small class="file-state audio-state">${section.audioId ? 'Đã có file nghe lưu trên trình duyệt.' : (section.audio ? `File có sẵn: ${esc(section.audio)}` : 'File MP3 lưu cục bộ bằng IndexedDB.')}</small></label>
      <label class="field"><span>Hình ảnh (không bắt buộc)</span><input class="section-image" type="file" accept="image/*"><small class="file-state image-state">${section.imageId || section.image ? 'Đã có hình ảnh.' : 'Hỗ trợ ảnh cho bài đọc.'}</small></label>
    </div>
    <div class="question-editors"></div>
    <button class="button button-outline add-question" type="button">+ Thêm câu hỏi</button>`;
  element.querySelector('.section-category').value = section.category || (section.name ? sectionCategory(section) : 'Listening');
  element.querySelector('.section-name').value = section.name || '';
  element.querySelector('.section-instructions').value = section.instructions || '';
  element.querySelector('.section-passage').value = section.passage || '';
  element.querySelector('.remove-section').addEventListener('click', () => element.remove());
  element.querySelector('.add-question').addEventListener('click', () => addBuilderQuestion(element));
  element.querySelector('.section-audio').addEventListener('change', event => {
    element.querySelector('.audio-state').textContent = event.target.files[0]?.name || 'File nghe lưu cục bộ bằng IndexedDB.';
  });
  element.querySelector('.section-image').addEventListener('change', event => {
    element.querySelector('.image-state').textContent = event.target.files[0]?.name || 'Hỗ trợ ảnh cho bài đọc.';
  });
  $('sectionsEditor').append(element);
  (section.questions || []).forEach(question => addBuilderQuestion(element, question));
  if (!section.questions?.length) addBuilderQuestion(element);
}

function addBuilderQuestion(sectionElement, question = {}) {
  const element = document.createElement('div');
  element.className = 'question-editor';
  element.innerHTML = `<div class="question-editor-head"><strong>Câu hỏi</strong><button type="button" class="remove-question">Xóa câu</button></div>
    <label class="field"><span>Nội dung câu hỏi *</span><textarea class="question-prompt" required placeholder="Nhập câu hỏi, có thể thêm đoạn văn hoặc câu cần hoàn thành."></textarea></label>
    <div class="question-editor-grid">
      <label class="field"><span>Đáp án / tham khảo</span><textarea class="question-answer" placeholder="Để trống nếu chưa có đáp án. Dùng / cho các cách viết được chấp nhận."></textarea></label>
      <label class="field"><span>Điểm</span><input class="question-points" type="number" min="0" step="0.5" value="1"></label>
      <label class="field"><span>Dạng câu</span><select class="question-type"><option value="text">Điền từ / trả lời ngắn</option><option value="choice">Trắc nghiệm</option><option value="essay">Viết tự do</option></select></label>
    </div>
    <label class="field choice-field"><span>Các lựa chọn trắc nghiệm</span><textarea class="question-options" rows="3" placeholder="Mỗi dòng một lựa chọn; nếu câu có nhiều ô trống, mỗi dòng là một ô và ngăn lựa chọn bằng dấu |."></textarea></label>
    <small class="muted">Nếu bỏ trống đáp án, câu sẽ được đánh dấu là chưa có đáp án và không tính điểm tự động.</small>`;
  element.querySelector('.question-prompt').value = question.prompt || '';
  element.querySelector('.question-answer').value = question.answer || '';
  element.querySelector('.question-points').value = question.points ?? 1;
  element.querySelector('.question-type').value = question.type || 'text';
  element.querySelector('.question-options').value = question.optionsByAnswer
    ? question.optionsByAnswer.map(options => options.join(' | ')).join('\n')
    : (question.options || []).join('\n');
  element.querySelector('.remove-question').addEventListener('click', () => element.remove());
  sectionElement.querySelector('.question-editors').append(element);
}

function readBuilder() {
  const title = $('builderExamTitle').value.trim();
  const duration = Number($('builderDuration').value);
  const sectionElements = [...$('sectionsEditor').querySelectorAll('.admin-section')];
  if (!title) throw new Error('Vui lòng nhập tên đề thi.');
  if (!Number.isFinite(duration) || duration < 1) throw new Error('Thời gian làm bài phải lớn hơn 0.');
  if (!sectionElements.length) throw new Error('Thêm ít nhất một phần thi.');
  const sections = sectionElements.map((element, index) => {
    const name = element.querySelector('.section-name').value.trim();
    if (!name) throw new Error(`Nhập tên cho phần thi ${index + 1}.`);
    const questionElements = [...element.querySelectorAll('.question-editor')];
    if (!questionElements.length) throw new Error(`Thêm ít nhất một câu hỏi cho phần "${name}".`);
    const questions = questionElements.map((questionElement, questionIndex) => {
      const prompt = questionElement.querySelector('.question-prompt').value.trim();
      const points = Number(questionElement.querySelector('.question-points').value);
      if (!prompt) throw new Error(`Nhập nội dung câu ${questionIndex + 1} trong phần "${name}".`);
      if (!Number.isFinite(points) || points < 0) throw new Error(`Điểm câu ${questionIndex + 1} không hợp lệ.`);
      const question = {
        prompt,
        answer: questionElement.querySelector('.question-answer').value.trim(),
        points,
        type: questionElement.querySelector('.question-type').value
      };
      const optionLines = questionElement.querySelector('.question-options').value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      if (question.answer.includes(' | ') && optionLines.length) {
        question.optionsByAnswer = optionLines.map(line => line.split(/\s+\|\s+/).map(option => option.trim()).filter(Boolean));
      } else if (question.type === 'choice') {
        question.options = optionLines;
      }
      return question;
    });
    return {
      category: element.querySelector('.section-category').value,
      name,
      instructions: element.querySelector('.section-instructions').value.trim(),
      passage: element.querySelector('.section-passage').value.trim(),
      audio: element.dataset.audio || null,
      audioId: element.dataset.audioId || '',
      image: null,
      imageId: element.dataset.imageId || '',
      audioFile: element.querySelector('.section-audio').files[0] || null,
      imageFile: element.querySelector('.section-image').files[0] || null,
      questions
    };
  });
  return {
    id: editingExamId || `custom-${Date.now()}`,
    title,
    description: $('builderDescription').value.trim(),
    topic: $('builderTopic').value.trim() || 'Tự tạo',
    difficulty: $('builderDifficulty').value,
    duration,
    sections
  };
}

$('examBuilder').addEventListener('submit', async event => {
  event.preventDefault();
  $('builderMessage').textContent = '';
  try {
    const exam = readBuilder();
    for (const section of exam.sections) {
      if (section.audioFile) {
        section.audioId = `media-${crypto.randomUUID ? crypto.randomUUID() : Date.now() + Math.random()}`;
        section.audio = null;
        await saveMedia(section.audioId, section.audioFile);
      }
      if (section.imageFile) {
        section.imageId = `media-${crypto.randomUUID ? crypto.randomUUID() : Date.now() + Math.random()}`;
        await saveMedia(section.imageId, section.imageFile);
      }
      delete section.audioFile;
      delete section.imageFile;
    }
    const existingIndex = store.customExams.findIndex(entry => entry.id === exam.id);
    if (existingIndex >= 0) store.customExams[existingIndex] = exam;
    else store.customExams.push(exam);
    saveStore();
    $('examBuilder').classList.add('hidden');
    editingExamId = null;
    renderAdminExamList();
    renderExamCatalog();
    alert('Đã lưu đề thi trên trình duyệt này.');
  } catch (error) {
    console.error('Unable to save exam.', error);
    $('builderMessage').textContent = error.message || 'Không thể lưu đề thi.';
  }
});

$('addSection').addEventListener('click', () => addBuilderSection());

function previewSectionMedia(section, type, file) {
  if (file) return Promise.resolve(createObjectUrl(file));
  const mediaId = type === 'audio' ? section.audioId : section.imageId;
  if (!mediaId) return Promise.resolve(section[type] || '');
  return readMedia(mediaId).then(blob => blob ? createObjectUrl(blob) : '');
}

$('previewExam').addEventListener('click', async () => {
  $('builderMessage').textContent = '';
  try {
    const exam = readBuilder();
    $('previewTitle').textContent = exam.title;
    $('previewContent').innerHTML = `<p class="muted">${esc(exam.description)} · ${exam.duration} phút · ${examItemCount(exam)} câu</p>` +
      exam.sections.map((section, sectionIndex) => `<section class="preview-section"><h3>${esc(section.name)} <span class="tag gray">${esc(section.category)}</span></h3>
        <p>${esc(section.instructions)}</p>${section.passage ? `<p>${esc(section.passage)}</p>` : ''}
        <div class="preview-media" data-preview-media="${sectionIndex}"></div>
        ${section.questions.map((question, index) => `<div class="preview-question"><strong>Câu ${index + 1}.</strong> ${esc(question.prompt)}<small>${question.type === 'essay' ? 'Tự luận' : `${question.points} điểm`}${question.answer ? ` · Đáp án tham khảo: ${esc(question.answer)}` : ' · Chưa có đáp án'}</small>${question.options?.length ? `<small>${question.options.map(esc).join(' · ')}</small>` : ''}</div>`).join('')}
      </section>`).join('');
    $('previewDialog').showModal();
    for (let index = 0; index < exam.sections.length; index += 1) {
      const section = exam.sections[index];
      const audioFile = $('sectionsEditor').querySelectorAll('.section-audio')[index].files[0];
      const imageFile = $('sectionsEditor').querySelectorAll('.section-image')[index].files[0];
      const mediaBox = $('previewContent').querySelector(`[data-preview-media="${index}"]`);
      const audioSrc = await previewSectionMedia(section, 'audio', audioFile);
      if (audioSrc) mediaBox.insertAdjacentHTML('beforeend', `<audio controls class="audio-player" src="${esc(audioSrc)}"></audio>`);
      const imageSrc = await previewSectionMedia(section, 'image', imageFile);
      if (imageSrc) mediaBox.insertAdjacentHTML('beforeend', `<img class="context-image" alt="Hình minh họa" src="${esc(imageSrc)}">`);
    }
  } catch (error) {
    $('builderMessage').textContent = error.message || 'Không thể tạo bản xem trước.';
  }
});

$('closePreview').addEventListener('click', () => $('previewDialog').close());
$('previewDialog').addEventListener('close', () => {
  clearObjectUrls();
});

function init() {
  renderExamCatalog();
  renderHistory();
  renderAdmin();
}

init();
