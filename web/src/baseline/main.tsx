import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { Dashboard, type SummaryPanelProps } from '../shared/Dashboard.tsx';
import { SummaryView } from '../shared/SummaryView.tsx';
import { fetchSummary, readTextStream } from '../shared/readTextStream.ts';

// Plain React, no data library. Used as the bundle-size baseline.
function SummaryPanel({ ticketId, panel }: SummaryPanelProps) {
  const [text, setText] = useState('');
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    const controller = new AbortController();
    setText('');
    (async () => {
      try {
        for await (const chunk of readTextStream(await fetchSummary(ticketId, controller.signal))) setText((t) => t + chunk);
      } catch (e) {
        if (!controller.signal.aborted) setError(e);
      }
    })();
    return () => controller.abort();
  }, [ticketId]);
  return <SummaryView panel={panel} text={text} error={error} />;
}

createRoot(document.getElementById('root')!).render(<Dashboard title="baseline" SummaryPanel={SummaryPanel} />);
