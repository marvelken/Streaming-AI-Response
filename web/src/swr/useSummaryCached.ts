// Variant 3 (workaround, not a documented SWR feature): remember finished answers
// in the SWR cache under a second key and stop subscribing once one exists.
import useSWR, { mutate } from 'swr';
import useSWRSubscription, { type SWRSubscriptionOptions } from 'swr/subscription';
import { fetchSummary, readTextStream } from '../shared/readTextStream.ts';

type Key = readonly ['summary', string];
const finalKey = (ticketId: string) => ['summary-final', ticketId] as const;

function subscribe([, ticketId]: Key, { next }: SWRSubscriptionOptions<string, Error>) {
  const controller = new AbortController();
  (async () => {
    try {
      next(null, ''); // drop text left over from an earlier, unfinished subscription
      let text = '';
      const response = await fetchSummary(ticketId, controller.signal);
      for await (const chunk of readTextStream(response)) {
        text += chunk;
        next(null, text);
      }
      await mutate(finalKey(ticketId), text, { revalidate: false });
    } catch (error) {
      if (!controller.signal.aborted) next(error as Error);
    }
  })();
  return () => controller.abort();
}

export function useSummaryCached(ticketId: string) {
  const { data: finalText } = useSWR<string>(finalKey(ticketId), null);
  const live = useSWRSubscription<string, Error, Key | null>(finalText === undefined ? ['summary', ticketId] : null, subscribe);
  return { data: finalText ?? live.data, error: live.error, streaming: finalText === undefined && !live.error };
}
