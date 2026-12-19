import { SummaryView } from '../shared/SummaryView.tsx';
import type { SummaryPanelProps } from '../shared/Dashboard.tsx';
import { config } from '../shared/instrument.ts';
import { useSummary } from './useSummary.ts';
import { useSummaryCached } from './useSummaryCached.ts';

// `cached` config: documented SWR options that sound like "keep the answer".
const cachedOptions = { revalidateOnMount: false, revalidateIfStale: false, revalidateOnFocus: false, dedupingInterval: 60 * 60 * 1000 };

export function SummaryPanel({ ticketId, panel }: SummaryPanelProps) {
  const { data, error } = useSummary(ticketId, config === 'cached' ? cachedOptions : undefined);
  return <SummaryView panel={panel} text={data ?? ''} error={error} />;
}

export function SummaryPanelWorkaround({ ticketId, panel }: SummaryPanelProps) {
  const { data, error, streaming } = useSummaryCached(ticketId);
  return <SummaryView panel={panel} text={data ?? ''} error={error} streaming={streaming} />;
}
