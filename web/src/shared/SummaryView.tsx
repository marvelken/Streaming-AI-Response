import { useLayoutEffect } from 'react';
import { double, markError, markText } from './instrument.ts';

type Props = { panel: number; text: string; error?: unknown; streaming?: boolean };

/** Presentational summary panel shared by all builds. */
export function SummaryView({ panel, text, error, streaming }: Props) {
  useLayoutEffect(() => markText(panel, text.length), [panel, text]);
  const message = error ? (error instanceof Error ? error.message : String(error)) : '';
  useLayoutEffect(() => {
    if (message) markError(panel, message);
  }, [panel, message]);
  return (
    <section className="summary" data-testid="summary-panel" data-panel={panel} aria-live="polite" aria-busy={streaming || undefined}>
      <div className="summary-head">
        <h3>AI summary{double ? `, panel ${panel + 1}` : ''}</h3>
        {streaming ? (
          <small className="status streaming" data-testid="summary-streaming">
            Writing
          </small>
        ) : null}
      </div>
      {message ? (
        <p role="alert" className="summary-error" data-testid="summary-error">
          Error: {message}
        </p>
      ) : null}
      {text ? (
        <div className={`summary-body${streaming ? ' streaming' : ''}`}>
          <p className="summary-text" data-testid="summary-text">
            {text}
          </p>
        </div>
      ) : !message ? (
        <p className="summary-empty" data-testid="summary-empty">
          Waiting for the first words of the summary.
        </p>
      ) : null}
    </section>
  );
}
