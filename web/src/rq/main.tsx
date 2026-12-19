import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Dashboard } from '../shared/Dashboard.tsx';
import { config, variant } from '../shared/instrument.ts';
import { SummaryPanel, SummaryPanelChunks } from './SummaryPanel.tsx';

const queryClient = new QueryClient(
  config === 'cached' ? { defaultOptions: { queries: { staleTime: Infinity, gcTime: 60 * 60 * 1000 } } } : {},
);

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <Dashboard
      title={`React Query, ${config}${variant === 'chunks' ? ', array variant' : ''}`}
      SummaryPanel={variant === 'chunks' ? SummaryPanelChunks : SummaryPanel}
    />
  </QueryClientProvider>,
);
