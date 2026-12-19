import { createApi, fakeBaseQuery } from '@reduxjs/toolkit/query/react';
import { fetchSummary, readTextStream } from '../shared/readTextStream.ts';
import { config } from '../shared/instrument.ts';

export const summaryApi = createApi({
  reducerPath: 'summaryApi',
  baseQuery: fakeBaseQuery(),
  ...(config === 'cached' ? { keepUnusedDataFor: 60 * 60 } : {}),
  endpoints: (build) => ({
    getSummary: build.query<string, string>({
      // The query itself resolves immediately with an empty string...
      queryFn: () => ({ data: '' }),
      // ...and the stream is written into the cache entry while it lives.
      async onCacheEntryAdded(ticketId, { updateCachedData, cacheDataLoaded, cacheEntryRemoved }) {
        const controller = new AbortController();
        try {
          await cacheDataLoaded;
          const streaming = (async () => {
            const response = await fetchSummary(ticketId, controller.signal);
            for await (const chunk of readTextStream(response)) {
              updateCachedData((text) => text + chunk);
            }
          })();
          streaming.catch((error) => {
            if (!controller.signal.aborted) console.error('summary stream failed', error);
          });
        } catch {
          // cacheEntryRemoved resolved before cacheDataLoaded
        }
        await cacheEntryRemoved;
        controller.abort();
      },
    }),
  }),
});

export const { useGetSummaryQuery } = summaryApi;
