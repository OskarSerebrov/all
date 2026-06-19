let timerInterval = null;
let state = null; // activeSession
let projects = [];

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function pad2(n) { return String(n).padStart(2, '0'); }

function formatHMS(ms) {
  if (ms < 0) ms = 0;
  const s = Math.floor(ms / 1000);
  return `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}`;
}

function formatHM(ms) {
  if (ms < 0) ms = 0;
  const m = Math.floor(ms / 60000);
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
}

function formatTime(ts) {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function timeStrToTs(timeStr, dateStr) {
  const [h, m] = timeStr.split(':').map(Number);
  const d = new Date(dateStr + 'T00:00:00');
  d.setHours(h, m, 0, 0);
  return d.getTime();
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function calcWorkMs(session) {
  if (!session) return 0;
  let acc = session.accumulatedWork || 0;
  if (session.status === 'running' && session.currentSegmentStart) {
    acc += Date.now() - session.currentSegmentStart;
  }
  return acc;
}

function calcPauseMs(session) {
  if (!session) return 0;
  let acc = session.accumulatedPause || 0;
  if (session.status === 'paused' && session.currentSegmentStart) {
    acc += Date.now() - session.currentSegmentStart;
  }
  return acc;
}

async function calcTodayTotalMs() {
  const today = todayStr();
  const history = await Storage.getHistory();
  let total = 0;
  for (const s of history) {
    if (s.date !== today) continue;
    total += s.totalWork || 0;
  }
  if (state && state.date === today) {
    total += calcWorkMs(state);
  }
  return total;
}

function updateTimerUI() {
  const display = document.getElementById('timer-display');
  const timeEl = document.getElementById('timer-time');
  const statusEl = document.getElementById('timer-status');
  const pauseEl = document.getElementById('stat-pause');

  display.className = 'timer-display';

  if (!state || state.status === 'stopped') {
    display.classList.add('idle');
    timeEl.textContent = '00:00:00';
    statusEl.textContent = 'ОЖИДАНИЕ';
    pauseEl.textContent = '00:00';
    return;
  }

  if (state.status === 'running') {
    display.classList.add('running');
    timeEl.textContent = formatHMS(calcWorkMs(state));
    statusEl.textContent = 'РАБОТА';
    pauseEl.textContent = formatHM(state.accumulatedPause || 0);
  } else if (state.status === 'paused') {
    display.classList.add('paused');
    timeEl.textContent = formatHMS(state.accumulatedWork || 0);
    statusEl.textContent = 'ПАУЗА ' + formatHMS(calcPauseMs(state));
    pauseEl.textContent = formatHM(calcPauseMs(state));
  }
}

async function updateTotalUI() {
  const total = await calcTodayTotalMs();
  document.getElementById('stat-total').textContent = formatHM(total);
}

function updateButtons() {
  const btnStart  = document.getElementById('btn-start');
  const btnPause  = document.getElementById('btn-pause');
  const btnResume = document.getElementById('btn-resume');
  const btnStop   = document.getElementById('btn-stop');

  const isIdle    = !state || state.status === 'stopped';
  const isRunning = state && state.status === 'running';
  const isPaused  = state && state.status === 'paused';

  btnStart.style.display  = isIdle ? '' : 'none';
  btnPause.style.display  = isRunning ? '' : 'none';
  btnResume.style.display = isPaused ? '' : 'none';
  btnStop.disabled = isIdle;
}

function startTick() {
  stopTick();
  timerInterval = setInterval(() => {
    updateTimerUI();
    updateTotalUI();
  }, 1000);
}

function stopTick() {
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
}

// ── Actions ──────────────────────────────────────────────────────────────────

async function actionStart() {
  const project = document.getElementById('project-select').value || null;
  const now = Date.now();
  state = {
    id: genId(),
    project,
    date: todayStr(),
    status: 'running',
    accumulatedWork: 0,
    accumulatedPause: 0,
    currentSegmentStart: now,
    segments: []
  };
  await Storage.saveActiveSession(state);
  updateButtons();
  updateTimerUI();
  startTick();
}

async function actionPause() {
  if (!state || state.status !== 'running') return;
  const now = Date.now();
  const dur = now - state.currentSegmentStart;
  state.accumulatedWork += dur;
  state.segments.push({ type: 'work', start: state.currentSegmentStart, end: now });
  state.status = 'paused';
  state.currentSegmentStart = now;
  await Storage.saveActiveSession(state);
  stopTick();
  updateButtons();
  updateTimerUI();
  updateTotalUI();
}

async function actionResume() {
  if (!state || state.status !== 'paused') return;
  const now = Date.now();
  const dur = now - state.currentSegmentStart;
  state.accumulatedPause += dur;
  state.segments.push({ type: 'pause', start: state.currentSegmentStart, end: now });
  state.status = 'running';
  state.currentSegmentStart = now;
  await Storage.saveActiveSession(state);
  updateButtons();
  updateTimerUI();
  startTick();
}

async function actionStop() {
  if (!state) return;
  const now = Date.now();
  if (state.status === 'running') {
    const dur = now - state.currentSegmentStart;
    state.accumulatedWork += dur;
    state.segments.push({ type: 'work', start: state.currentSegmentStart, end: now });
  } else if (state.status === 'paused') {
    const dur = now - state.currentSegmentStart;
    state.accumulatedPause += dur;
    state.segments.push({ type: 'pause', start: state.currentSegmentStart, end: now });
  }
  state.status = 'stopped';
  const totalWork = state.accumulatedWork;
  const totalPause = state.accumulatedPause;
  await Storage.addToHistory({ ...state, totalWork, totalPause });
  await Storage.clearActiveSession();
  state = null;
  stopTick();
  updateButtons();
  updateTimerUI();
  await updateTotalUI();
  await renderHistory();
}

// ── History Rendering ─────────────────────────────────────────────────────────

function segLabel(type) {
  if (type === 'work') return 'Работа';
  if (type === 'pause') return 'Пауза';
  return 'Перерыв';
}

function segClass(type) {
  if (type === 'work') return 'work-seg';
  if (type === 'pause') return 'pause-seg';
  return 'gap-seg';
}

async function renderHistory() {
  const container = document.getElementById('history-container');
  const history = await Storage.getHistory();
  const today = todayStr();

  // Build day → sessions map for last N days shown
  const dayMap = {};

  // Add active session segments to today
  if (state && state.date === today) {
    dayMap[today] = { sessions: [state], isActive: true };
  }

  for (const s of history) {
    if (!dayMap[s.date]) dayMap[s.date] = { sessions: [], isActive: false };
    dayMap[s.date].sessions.push(s);
  }

  // Show only today + up to 3 previous days
  const dates = Object.keys(dayMap).sort((a, b) => b.localeCompare(a)).slice(0, 4);

  container.innerHTML = '';

  for (const date of dates) {
    const { sessions, isActive } = dayMap[date];
    const isToday = date === today;
    const label = isToday ? 'Сегодня' : (date === getPrevDay(today) ? 'Вчера' : date);

    let dayWork = 0;
    const allSegs = [];
    for (const sess of sessions) {
      for (const seg of sess.segments) {
        if (seg.type === 'work') dayWork += (seg.end || Date.now()) - seg.start;
        allSegs.push({ seg, sessId: sess.id, date: sess.date });
      }
    }
    if (isActive && state && state.status === 'running') {
      dayWork += Date.now() - state.currentSegmentStart;
    }

    const section = document.createElement('div');
    section.className = 'day-section';

    section.innerHTML = `
      <div class="day-header">
        <span>${label}</span>
        <span style="display:flex;align-items:center;gap:8px">
          <span class="day-header-total">${formatHM(dayWork)}</span>
          <span class="day-chevron">▾</span>
        </span>
      </div>
      <div class="day-body"></div>
    `;

    const body = section.querySelector('.day-body');
    const header = section.querySelector('.day-header');
    header.addEventListener('click', () => section.classList.toggle('collapsed'));

    for (let i = 0; i < allSegs.length; i++) {
      const { seg, sessId, date: segDate } = allSegs[i];
      const dur = (seg.end || Date.now()) - seg.start;
      const isRunning = !seg.end;

      const item = document.createElement('div');
      item.className = `segment-item ${segClass(seg.type)}`;
      item.innerHTML = `
        <span class="seg-time">${formatTime(seg.start)}–${seg.end ? formatTime(seg.end) : '…'}</span>
        <span class="seg-dur">${isRunning ? '● ' + segLabel(seg.type) : formatHM(dur)}</span>
        <span class="seg-type-label" style="font-size:10px;color:var(--text-dim)">${segLabel(seg.type)}</span>
        <span class="seg-actions">
          <button class="btn-seg edit" title="Изменить">✎</button>
          <button class="btn-seg del" title="Удалить">✕</button>
        </span>
      `;

      item.querySelector('.edit').addEventListener('click', () =>
        openSegModal('edit', { seg, sessId, segDate, index: i })
      );
      item.querySelector('.del').addEventListener('click', () =>
        deleteSegment(sessId, seg, segDate)
      );

      body.appendChild(item);
    }

    // Add segment button
    const addBtn = document.createElement('button');
    addBtn.className = 'btn-add-seg';
    addBtn.textContent = '+ Добавить сегмент';
    addBtn.addEventListener('click', () => openSegModal('add', { date }));
    body.appendChild(addBtn);

    container.appendChild(section);
  }
}

function getPrevDay(dateStr) {
  const d = new Date(dateStr);
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

// ── Segment Modal ─────────────────────────────────────────────────────────────

let modalSegCtx = null;

function openSegModal(mode, ctx) {
  modalSegCtx = { mode, ...ctx };
  const modal = document.getElementById('modal-seg');
  document.getElementById('modal-seg-title').textContent =
    mode === 'edit' ? 'Редактировать сегмент' : 'Добавить сегмент';

  document.getElementById('seg-date').value = ctx.date || ctx.segDate || todayStr();
  document.getElementById('seg-session-id').value = ctx.sessId || '';
  document.getElementById('seg-index').value = ctx.index !== undefined ? ctx.index : '';

  if (mode === 'edit' && ctx.seg) {
    document.getElementById('seg-type').value = ctx.seg.type;
    document.getElementById('seg-start').value = toTimeInput(ctx.seg.start);
    document.getElementById('seg-end').value = ctx.seg.end ? toTimeInput(ctx.seg.end) : '';
  } else {
    document.getElementById('seg-type').value = 'work';
    document.getElementById('seg-start').value = '';
    document.getElementById('seg-end').value = '';
  }

  modal.classList.add('open');
}

function toTimeInput(ts) {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

async function saveSegModal() {
  const { mode, sessId, seg: origSeg, index } = modalSegCtx;
  const date = document.getElementById('seg-date').value;
  const type = document.getElementById('seg-type').value;
  const startStr = document.getElementById('seg-start').value;
  const endStr = document.getElementById('seg-end').value;

  if (!startStr) return;

  const newSeg = {
    type,
    start: timeStrToTs(startStr, date),
    end: endStr ? timeStrToTs(endStr, date) : null
  };
  if (!newSeg.end) delete newSeg.end;

  if (mode === 'add') {
    // Add to active session or create entry in history
    if (state && state.date === date) {
      state.segments.push(newSeg);
      recalcSession(state);
      await Storage.saveActiveSession(state);
    } else {
      const history = await Storage.getHistory();
      let daySession = history.find(s => s.date === date);
      if (!daySession) {
        daySession = { id: genId(), project: null, date, status: 'stopped', segments: [], totalWork: 0, totalPause: 0 };
        history.unshift(daySession);
      }
      daySession.segments.push(newSeg);
      recalcSession(daySession);
      await Storage.set({ history });
    }
  } else {
    // Edit existing
    if (state && state.id === sessId) {
      state.segments[index] = newSeg;
      recalcSession(state);
      await Storage.saveActiveSession(state);
    } else {
      const history = await Storage.getHistory();
      const sess = history.find(s => s.id === sessId);
      if (sess) {
        sess.segments[index] = newSeg;
        recalcSession(sess);
        await Storage.set({ history });
      }
    }
  }

  closeSegModal();
  await renderHistory();
  await updateTotalUI();
  updateTimerUI();
}

async function deleteSegment(sessId, seg, date) {
  if (state && state.id === sessId) {
    state.segments = state.segments.filter(s => s !== seg);
    recalcSession(state);
    await Storage.saveActiveSession(state);
  } else {
    const history = await Storage.getHistory();
    const sess = history.find(s => s.id === sessId);
    if (sess) {
      sess.segments = sess.segments.filter(s => s.start !== seg.start || s.type !== seg.type);
      recalcSession(sess);
      await Storage.set({ history });
    }
  }
  await renderHistory();
  await updateTotalUI();
  updateTimerUI();
}

function recalcSession(sess) {
  let tw = 0, tp = 0;
  for (const s of sess.segments) {
    if (!s.end) continue;
    const d = s.end - s.start;
    if (s.type === 'work') tw += d;
    else tp += d;
  }
  sess.totalWork = tw;
  sess.totalPause = tp;
  sess.accumulatedWork = tw;
  sess.accumulatedPause = tp;
}

function closeSegModal() {
  document.getElementById('modal-seg').classList.remove('open');
  modalSegCtx = null;
}

// ── Projects ──────────────────────────────────────────────────────────────────

async function loadProjects() {
  projects = await Storage.getProjects();
  populateProjectSelects();
}

function populateProjectSelects() {
  const sel = document.getElementById('project-select');
  const rSel = document.getElementById('report-project');

  const currentVal = sel.value;
  sel.innerHTML = '<option value="">Без проекта</option>';
  rSel.innerHTML = '<option value="__all__">Все проекты</option>';

  for (const p of projects) {
    sel.innerHTML += `<option value="${p}">${p}</option>`;
    rSel.innerHTML += `<option value="${p}">${p}</option>`;
  }
  if (currentVal) sel.value = currentVal;
}

async function addProject(name) {
  name = name.trim();
  if (!name || projects.includes(name)) return;
  projects.push(name);
  await Storage.saveProjects(projects);
  populateProjectSelects();
  document.getElementById('project-select').value = name;
}

// ── Report Download ───────────────────────────────────────────────────────────

async function downloadReport() {
  const period = document.querySelector('.btn-period.active').dataset.period;
  const project = document.getElementById('report-project').value;

  const history = await Storage.getHistory();
  const all = [...history];
  if (state) all.push({ ...state, totalWork: calcWorkMs(state), totalPause: calcPauseMs(state) });

  const md = generateReport(all, { period, project });
  const blob = new Blob([md], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const today = todayStr();
  const proj = project === '__all__' ? 'all' : project || 'no-project';
  a.href = url;
  a.download = `report-${proj}-${period}-${today}.md`;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Init ──────────────────────────────────────────────────────────────────────

async function init() {
  state = await Storage.getActiveSession();
  await loadProjects();

  // Restore project selector
  if (state && state.project) {
    document.getElementById('project-select').value = state.project;
  }

  updateButtons();
  updateTimerUI();
  await updateTotalUI();
  await renderHistory();

  if (state && state.status === 'running') startTick();

  // Bind tab switching
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(`tab-${tab.dataset.tab}`).classList.add('active');
    });
  });

  // Timer buttons
  document.getElementById('btn-start').addEventListener('click', actionStart);
  document.getElementById('btn-pause').addEventListener('click', actionPause);
  document.getElementById('btn-resume').addEventListener('click', actionResume);
  document.getElementById('btn-stop').addEventListener('click', actionStop);

  // Settings
  document.getElementById('btn-settings').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  // New project
  document.getElementById('btn-new-project').addEventListener('click', () => {
    document.getElementById('modal-project').classList.add('open');
    document.getElementById('new-project-name').value = '';
    setTimeout(() => document.getElementById('new-project-name').focus(), 50);
  });
  document.getElementById('btn-project-save').addEventListener('click', async () => {
    const name = document.getElementById('new-project-name').value;
    await addProject(name);
    document.getElementById('modal-project').classList.remove('open');
  });
  document.getElementById('btn-project-cancel').addEventListener('click', () => {
    document.getElementById('modal-project').classList.remove('open');
  });
  document.getElementById('new-project-name').addEventListener('keydown', async e => {
    if (e.key === 'Enter') {
      await addProject(e.target.value);
      document.getElementById('modal-project').classList.remove('open');
    }
  });

  // Segment modal
  document.getElementById('btn-seg-save').addEventListener('click', saveSegModal);
  document.getElementById('btn-seg-cancel').addEventListener('click', closeSegModal);

  // Period buttons
  document.querySelectorAll('.btn-period').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.btn-period').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  // Download
  document.getElementById('btn-download').addEventListener('click', downloadReport);

  // Project change updates session
  document.getElementById('project-select').addEventListener('change', async e => {
    if (state) {
      state.project = e.target.value || null;
      await Storage.saveActiveSession(state);
    }
  });
}

document.addEventListener('DOMContentLoaded', init);
