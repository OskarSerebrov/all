let projects = [];

async function loadSettings() {
  const settings = await Storage.getSettings();
  const val = settings.browserCloseBehavior || 'pause';
  document.querySelector(`input[name="browser-close"][value="${val}"]`).checked = true;
}

async function saveSettings() {
  const val = document.querySelector('input[name="browser-close"]:checked').value;
  await Storage.saveSettings({ browserCloseBehavior: val });
  showBanner();
}

async function loadProjects() {
  projects = await Storage.getProjects();
  renderProjects();
}

function renderProjects() {
  const list = document.getElementById('projects-list');
  list.innerHTML = '';
  if (projects.length === 0) {
    list.innerHTML = '<div style="color:var(--text-dim);font-size:13px;margin-bottom:10px">Нет сохранённых проектов</div>';
    return;
  }
  for (let i = 0; i < projects.length; i++) {
    const item = document.createElement('div');
    item.className = 'project-item';
    item.innerHTML = `
      <span class="project-name">${projects[i]}</span>
      <span class="project-actions">
        <button class="btn-small del" data-i="${i}">Удалить</button>
      </span>
    `;
    item.querySelector('.del').addEventListener('click', () => deleteProject(i));
    list.appendChild(item);
  }
}

async function deleteProject(index) {
  projects.splice(index, 1);
  await Storage.saveProjects(projects);
  renderProjects();
  showBanner();
}

async function addProject() {
  const input = document.getElementById('new-project-input');
  const name = input.value.trim();
  if (!name || projects.includes(name)) return;
  projects.push(name);
  await Storage.saveProjects(projects);
  input.value = '';
  renderProjects();
  showBanner();
}

function showBanner() {
  const banner = document.getElementById('save-banner');
  banner.style.display = 'block';
  setTimeout(() => { banner.style.display = 'none'; }, 2000);
}

async function init() {
  await loadSettings();
  await loadProjects();

  document.querySelectorAll('input[name="browser-close"]').forEach(r => {
    r.addEventListener('change', saveSettings);
  });

  document.getElementById('btn-add-project').addEventListener('click', addProject);
  document.getElementById('new-project-input').addEventListener('keydown', async e => {
    if (e.key === 'Enter') await addProject();
  });

  document.getElementById('btn-clear-history').addEventListener('click', async () => {
    if (confirm('Удалить всю историю времени? Это действие необратимо.')) {
      await Storage.set({ history: [] });
      showBanner();
    }
  });
}

document.addEventListener('DOMContentLoaded', init);
