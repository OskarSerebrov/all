function formatDuration(ms) {
  if (ms <= 0) return '0м';
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (h > 0 && m > 0) return `${h}ч ${m}м`;
  if (h > 0) return `${h}ч`;
  return `${m}м`;
}

function formatTime(ts) {
  const d = new Date(ts);
  return d.toTimeString().slice(0, 5);
}

function segTypeLabel(type) {
  if (type === 'work') return 'Работа';
  if (type === 'pause') return 'Пауза';
  return 'Перерыв (браузер)';
}

function generateReport(sessions, { period, project }) {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);

  let filtered = sessions.filter(s => {
    if (project && project !== '__all__' && s.project !== project) return false;
    if (period === 'today') return s.date === todayStr;
    if (period === 'week') {
      const d = new Date(s.date);
      const diff = (now - d) / 86400000;
      return diff < 7;
    }
    return true;
  });

  if (filtered.length === 0) return '# Нет данных за выбранный период\n';

  // Group by project then date
  const byProject = {};
  for (const s of filtered) {
    const proj = s.project || '(без проекта)';
    if (!byProject[proj]) byProject[proj] = {};
    if (!byProject[proj][s.date]) byProject[proj][s.date] = [];
    byProject[proj][s.date].push(s);
  }

  const periodLabel = period === 'today' ? todayStr
    : period === 'week' ? `Неделя до ${todayStr}`
    : 'Всё время';

  let md = `# Отчёт по времени — ${periodLabel}\n\n`;

  for (const [proj, dates] of Object.entries(byProject)) {
    md += `## Проект: ${proj}\n\n`;
    for (const [date, daySessions] of Object.entries(dates).sort()) {
      md += `### ${date}\n\n`;
      md += `| Тип | Начало | Конец | Длительность |\n`;
      md += `|-----|--------|-------|-------------|\n`;
      let dayWork = 0, dayPause = 0;
      for (const sess of daySessions) {
        for (const seg of sess.segments) {
          if (!seg.end) continue;
          const dur = seg.end - seg.start;
          if (seg.type === 'work') dayWork += dur;
          else if (seg.type === 'pause') dayPause += dur;
          md += `| ${segTypeLabel(seg.type)} | ${formatTime(seg.start)} | ${formatTime(seg.end)} | ${formatDuration(dur)} |\n`;
        }
      }
      md += `\n**Итого работа:** ${formatDuration(dayWork)}  \n`;
      md += `**Итого паузы:** ${formatDuration(dayPause)}\n\n`;
    }
  }

  return md;
}
