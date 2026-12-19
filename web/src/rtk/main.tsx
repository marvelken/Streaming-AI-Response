import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { Dashboard } from '../shared/Dashboard.tsx';
import { config } from '../shared/instrument.ts';
import { store } from './store.ts';
import { SummaryPanel } from './SummaryPanel.tsx';

createRoot(document.getElementById('root')!).render(
  <Provider store={store}>
    <Dashboard title={`RTK Query, ${config}`} SummaryPanel={SummaryPanel} />
  </Provider>,
);
