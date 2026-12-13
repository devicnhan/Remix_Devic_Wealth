import './index.css';
import './styles/dashboard.css';
import Chart from 'chart.js/auto';
import {createIcons, icons} from 'lucide';
import {bootDashboardApp, showDashboardToast} from './legacy/dashboardCore';
import {initPwaLifecycle} from './pwa/pwaLifecycle';

const win = window as unknown as Record<string, unknown>;
win.Chart = Chart;
win.lucide = {
  createIcons: () => createIcons({icons}),
};

async function startApp(): Promise<void> {
  await bootDashboardApp();
  initPwaLifecycle((msg, type) => {
    showDashboardToast(msg, type);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    void startApp();
  });
} else {
  void startApp();
}
