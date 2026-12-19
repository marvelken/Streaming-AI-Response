import { Profiler, useState, type ComponentType } from 'react';
import { tickets, ticketById } from './tickets.ts';
import { double, markOpened, onRender } from './instrument.ts';

export type SummaryPanelProps = { ticketId: string; panel: number };

/** Ticket list + detail view. Each build passes in its own SummaryPanel. */
export function Dashboard({ title, SummaryPanel }: { title: string; SummaryPanel: ComponentType<SummaryPanelProps> }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const ticket = openId ? ticketById(openId) : undefined;
  const panels = double ? [0, 1] : [0];

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 760, margin: '24px auto', padding: '0 16px' }}>
      <h1 style={{ fontSize: 20 }}>Support dashboard ({title})</h1>
      {!ticket ? (
        <ul data-testid="ticket-list" style={{ listStyle: 'none', padding: 0 }}>
          {tickets.map((t) => (
            <li key={t.id} style={{ margin: '8px 0' }}>
              <button
                data-testid={`open-${t.id}`}
                onClick={() => {
                  markOpened();
                  setOpenId(t.id);
                }}
              >
                {t.id}: {t.subject}
              </button>{' '}
              <span style={{ color: '#666' }}>{t.customer}</span>
            </li>
          ))}
        </ul>
      ) : (
        <article data-testid="ticket-detail">
          <button data-testid="back" onClick={() => setOpenId(null)}>
            Back
          </button>
          <h2 style={{ fontSize: 18 }}>
            {ticket.id}: {ticket.subject}
          </h2>
          <p style={{ color: '#444' }}>{ticket.body}</p>
          {panels.map((i) => (
            <Profiler key={i} id={`summary-${i}`} onRender={onRender}>
              <SummaryPanel ticketId={ticket.id} panel={i} />
            </Profiler>
          ))}
        </article>
      )}
    </main>
  );
}
