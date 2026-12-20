import { Profiler, useState, type ComponentType } from 'react';
import { tickets, ticketById } from './tickets.ts';
import { config, double, markOpened, onRender } from './instrument.ts';
import './app.css';

export type SummaryPanelProps = { ticketId: string; panel: number };

const libraries = [
  { page: 'rq', label: 'React Query' },
  { page: 'swr', label: 'SWR' },
  { page: 'rtk', label: 'RTK Query' },
  { page: 'baseline', label: 'No library' },
];

const currentPage = () => location.pathname.split('/').pop()?.replace('.html', '') ?? '';

function withParam(key: string, value: string) {
  const params = new URLSearchParams(location.search);
  params.set(key, value);
  return `?${params}`;
}

function Switcher() {
  const page = currentPage();
  return (
    <nav className="switcher" aria-label="Library and settings">
      <div className="segmented">
        {libraries.map((l) => (
          <a key={l.page} href={`${l.page}.html${location.search}`} aria-current={l.page === page ? 'page' : undefined}>
            {l.label}
          </a>
        ))}
      </div>
      {page !== 'baseline' ? (
        <div className="segmented">
          <a href={withParam('config', 'default')} aria-current={config === 'default' ? 'page' : undefined}>
            Default settings
          </a>
          <a href={withParam('config', 'cached')} aria-current={config === 'cached' ? 'page' : undefined}>
            Keep answers
          </a>
        </div>
      ) : null}
    </nav>
  );
}

/** Ticket list + detail view. Each build passes in its own SummaryPanel. */
export function Dashboard({ title, SummaryPanel }: { title: string; SummaryPanel: ComponentType<SummaryPanelProps> }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const ticket = openId ? ticketById(openId) : undefined;
  const panels = double ? [0, 1] : [0];

  return (
    <main className="app">
      <header className="topbar">
        <div className="brand">
          <h1>Support queue</h1>
          <p>AI summaries streamed with {title}</p>
        </div>
        <Switcher />
      </header>

      {!ticket ? (
        <section aria-labelledby="queue-title">
          <div className="queue-heading">
            <h2 id="queue-title">Open tickets</h2>
            <span>{tickets.length} waiting</span>
          </div>
          <ul data-testid="ticket-list" className="queue">
            {tickets.map((t) => (
              <li key={t.id}>
                <button
                  className="ticket-row"
                  data-testid={`open-${t.id}`}
                  onClick={() => {
                    markOpened();
                    setOpenId(t.id);
                  }}
                >
                  <span className="subject">{t.subject}</span>
                  <span className="id">{t.id}</span>
                  <span className="preview">
                    <strong>{t.customer}</strong>: {t.body}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <article data-testid="ticket-detail">
          <button className="back" data-testid="back" onClick={() => setOpenId(null)}>
            <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M10 3.5 5.5 8l4.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Back to queue
          </button>
          <div className="detail">
            <header className="detail-head">
              <p className="meta">Ticket {ticket.id}</p>
              <h2>{ticket.subject}</h2>
            </header>
            <div className="letter">
              <p className="from">
                From <strong>{ticket.customer}</strong>
              </p>
              <p className="body">{ticket.body}</p>
            </div>
            <div className="summaries">
              {panels.map((i) => (
                <Profiler key={i} id={`summary-${i}`} onRender={onRender}>
                  <SummaryPanel ticketId={ticket.id} panel={i} />
                </Profiler>
              ))}
            </div>
          </div>
        </article>
      )}
    </main>
  );
}
