import useSWRSubscription, { type SWRSubscriptionOptions } from 'swr/subscription';
import { fetchSummary, readTextStream } from '../shared/readTextStream.ts';

type Key = readonly ['summary', string];

function subscribe([, ticketId]: Key, { next }: SWRSubscriptionOptions<string, Error>) {
  const controller = new AbortController();
  (async () => {
    try {
      const response = await fetchSummary(ticketId, controller.signal);
      for await (const chunk of readTextStream(response)) {
        next(null, (prev) => (prev ?? '') + chunk);
      }
    } catch (error) {
      if (!controller.signal.aborted) next(error as Error);
    }
  })();
  return () => controller.abort();
}

export function useSummary(ticketId: string, options?: Parameters<typeof useSWRSubscription>[2]) {
  return useSWRSubscription<string, Error, Key>(['summary', ticketId], subscribe, options);
}
