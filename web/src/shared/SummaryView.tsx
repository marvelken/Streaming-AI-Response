import { useLayoutEffect } from 'react';
import { markError, markText } from './instrument.ts';

type Props = { panel: number; text: string; error?: unknown; streaming?: boolean };

/** Presentational summary panel shared by all builds. */
export function SummaryView({ panel, text, error, streaming }: Props) {
  useLayoutEffect(() => markText(panel, text.length), [panel, text]);
  const message = error ? (error instanceof Error ? error.message : String(error)) : '';
  useLayoutEffect(() => {
    if (message) markError(panel, message);
  }, [panel, message]);
  return (
    <section className="summary" data-testid="summary-panel" data-panel={panel}>
      <h3>
        AI summary {streaming ? <small data-testid="summary-streaming">(streaming)</small> : null}
      </h3>
      {message ? (
        <p role="alert" data-testid="summary-error" style={{ color: '#b00020' }}>
          Error: {message}
        </p>
      ) : null}
      {text ? (
        <p data-testid="summary-text" style={{ whiteSpace: 'pre-wrap' }}>
          {text}
        </p>
      ) : !message ? (
        <p data-testid="summary-empty">Waiting for summary...</p>
      ) : null}
    </section>
  );
}
