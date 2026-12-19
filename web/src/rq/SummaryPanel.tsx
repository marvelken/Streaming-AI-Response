import { SummaryView } from '../shared/SummaryView.tsx';
import type { SummaryPanelProps } from '../shared/Dashboard.tsx';
import { useSummary, useSummaryChunks } from './useSummary.ts';

export function SummaryPanel({ ticketId, panel }: SummaryPanelProps) {
  const { data, error, fetchStatus } = useSummary(ticketId);
  return <SummaryView panel={panel} text={data ?? ''} error={error} streaming={fetchStatus === 'fetching'} />;
}

export function SummaryPanelChunks({ ticketId, panel }: SummaryPanelProps) {
  const { data, error, fetchStatus } = useSummaryChunks(ticketId);
  return <SummaryView panel={panel} text={data?.join('') ?? ''} error={error} streaming={fetchStatus === 'fetching'} />;
}
