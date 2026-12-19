import { createRoot } from 'react-dom/client';
import { Dashboard } from '../shared/Dashboard.tsx';
import { config, variant } from '../shared/instrument.ts';
import { SummaryPanel, SummaryPanelWorkaround } from './SummaryPanel.tsx';

const workaround = variant === 'workaround';

createRoot(document.getElementById('root')!).render(
  <Dashboard
    title={workaround ? 'SWR, cache workaround variant' : `SWR, ${config}`}
    SummaryPanel={workaround ? SummaryPanelWorkaround : SummaryPanel}
  />,
);
