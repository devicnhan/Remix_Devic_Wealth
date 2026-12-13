import { bootDashboardApp, showDashboardToast } from './dashboardCore.js';
import { initStandalonePwaLifecycle } from './pwaLifecycle.js';

async function startStandalone() {
  await bootDashboardApp();
  initStandalonePwaLifecycle((msg, type) => showDashboardToast(msg, type));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => void startStandalone());
} else {
  void startStandalone();
}
