import { configureStore } from '@reduxjs/toolkit';
import { summaryApi } from './api.ts';

export const store = configureStore({
  reducer: { [summaryApi.reducerPath]: summaryApi.reducer },
  middleware: (getDefault) => getDefault().concat(summaryApi.middleware),
});
