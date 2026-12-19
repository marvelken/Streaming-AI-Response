import { SummaryView } from '../shared/SummaryView.tsx';
import type { SummaryPanelProps } from '../shared/Dashboard.tsx';
import { useGetSummaryQuery } from './api.ts';

export function SummaryPanel({ ticketId, panel }: SummaryPanelProps) {
  const { data, error } = useGetSummaryQuery(ticketId);
  return <SummaryView panel={panel} text={data ?? ''} error={error} />;
}
