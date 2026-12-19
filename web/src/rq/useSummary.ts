import { experimental_streamedQuery as streamedQuery, useQuery } from '@tanstack/react-query';
import { fetchSummary, readTextStream } from '../shared/readTextStream.ts';

async function* streamSummary(ticketId: string, signal: AbortSignal) {
  const response = await fetchSummary(ticketId, signal);
  yield* readTextStream(response);
}

/** Variant used in the tests: a reducer that concatenates chunks into one string. */
export function useSummary(ticketId: string) {
  return useQuery({
    queryKey: ['summary', ticketId],
    queryFn: streamedQuery({
      streamFn: ({ signal }) => streamSummary(ticketId, signal),
      reducer: (text: string, chunk: string) => text + chunk,
      initialValue: '',
    }),
  });
}

/** Default variant: data is an array of chunks, joined at render time. */
export function useSummaryChunks(ticketId: string) {
  return useQuery({
    queryKey: ['summary-chunks', ticketId],
    queryFn: streamedQuery({
      streamFn: ({ signal }) => streamSummary(ticketId, signal),
    }),
  });
}
