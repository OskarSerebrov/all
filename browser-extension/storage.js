const Storage = {
  async get(keys) {
    return new Promise(resolve => chrome.storage.local.get(keys, resolve));
  },
  async set(data) {
    return new Promise(resolve => chrome.storage.local.set(data, resolve));
  },
  async getAll() {
    return this.get(null);
  },

  async getProjects() {
    const { projects = [] } = await this.get('projects');
    return projects;
  },
  async saveProjects(projects) {
    await this.set({ projects });
  },

  async getActiveSession() {
    const { activeSession = null } = await this.get('activeSession');
    return activeSession;
  },
  async saveActiveSession(session) {
    await this.set({ activeSession: session });
  },
  async clearActiveSession() {
    await this.set({ activeSession: null });
  },

  async getHistory() {
    const { history = [] } = await this.get('history');
    return history;
  },
  async addToHistory(session) {
    const history = await this.getHistory();
    history.unshift(session);
    await this.set({ history });
  },

  async getSettings() {
    const { settings = { browserCloseBehavior: 'pause' } } = await this.get('settings');
    return settings;
  },
  async saveSettings(settings) {
    await this.set({ settings });
  }
};
