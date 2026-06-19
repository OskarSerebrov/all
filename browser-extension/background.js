importScripts('storage.js');

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function calcTotals(session) {
  let totalWork = 0, totalPause = 0;
  for (const seg of session.segments) {
    const dur = (seg.end || Date.now()) - seg.start;
    if (seg.type === 'work') totalWork += dur;
    else totalPause += dur;
  }
  return { totalWork, totalPause };
}

chrome.runtime.onInstalled.addListener(async () => {
  const data = await Storage.getAll();
  if (!data.projects) await Storage.saveProjects([]);
  if (!data.history) await Storage.set({ history: [] });
  if (!data.settings) await Storage.saveSettings({ browserCloseBehavior: 'pause' });
});

chrome.runtime.onStartup.addListener(async () => {
  const session = await Storage.getActiveSession();
  if (!session || session.status === 'stopped') return;

  const settings = await Storage.getSettings();
  const now = Date.now();

  if (settings.browserCloseBehavior === 'stop') {
    // Finalize session
    const lastSeg = session.segments[session.segments.length - 1];
    if (lastSeg && !lastSeg.end) {
      lastSeg.end = now;
      if (lastSeg.type === 'work') session.accumulatedWork += now - session.currentSegmentStart;
      else session.accumulatedPause += now - session.currentSegmentStart;
    }
    const { totalWork, totalPause } = calcTotals(session);
    await Storage.addToHistory({ ...session, status: 'stopped', totalWork, totalPause });
    await Storage.clearActiveSession();
  } else {
    // Pause mode: add browser_gap segment, keep running
    const gapStart = session.currentSegmentStart;
    if (session.status === 'running') {
      session.accumulatedWork += gapStart ? (now - gapStart) : 0;
      session.segments.push({ type: 'browser_gap', start: gapStart, end: now });
    }
    session.currentSegmentStart = now;
    session.status = 'running';
    await Storage.saveActiveSession(session);
  }
});
