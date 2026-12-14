import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowUpRight, CircleCheck, ClipboardList, Clock3, Files, MapPin, Plus, Search, Wrench,
} from 'lucide-react';
import { ticketRequest } from './api.js';
import AuthGate from './AuthGate.jsx';
import TicketDialog from './TicketDialog.jsx';
import { priorities, statusClass, statuses } from '../../shared/ticket-options.js';
import './styles.css';

const comparisons = [
  ['Total requests', 'all', Files, 'total'],
  ['Open', 'Open', ClipboardList, 'open'],
  ['In progress', 'In progress', Clock3, 'progress'],
  ['Resolved', 'Resolved', CircleCheck, 'resolved'],
];
const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

function Dashboard({ user, onSignOut, signingOut, signOutError }) {
  const [tickets, setTickets] = useState([]);
  const [status, setStatus] = useState('all');
  const [priority, setPriority] = useState('all');
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const [feedback, setFeedback] = useState('');
  const newRequest = useRef(null);
  const dialogTrigger = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    ticketRequest('', { signal: controller.signal })
      .then(data => setTickets(data.tickets))
      .catch(error => {
        if (!controller.signal.aborted) setLoadError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reload]);

  const searchTerm = search.trim().toLowerCase();
  const visible = tickets.filter(ticket =>
    (status === 'all' || ticket.status === status)
    && (priority === 'all' || ticket.priority === priority)
    && [ticket.title, ticket.location, ticket.category].some(value => value.toLowerCase().includes(searchTerm))
  );

  function openDialog(event, ticket) {
    dialogTrigger.current = event.currentTarget;
    setFeedback('');
    setDialog({ ticket });
  }

  function closeDialog() {
    setDialog(null);
    requestAnimationFrame(() => {
      const trigger = dialogTrigger.current;
      (trigger?.isConnected ? trigger : newRequest.current)?.focus();
    });
  }

  async function saveTicket(id, body) {
    const { ticket } = await ticketRequest(id ? `/${id}` : '', { method: id ? 'PATCH' : 'POST', body });
    setTickets(previous => id ? previous.map(item => item._id === id ? ticket : item) : [ticket, ...previous]);
    if (!id) clearFilters();
    setFeedback(id ? 'Request updated.' : 'Request created.');
  }

  async function deleteTicket(id) {
    await ticketRequest(`/${id}`, { method: 'DELETE' });
    setTickets(previous => previous.filter(item => item._id !== id));
    setFeedback('Request deleted.');
  }

  function clearFilters() {
    setStatus('all');
    setPriority('all');
    setSearch('');
  }

  return (
    <>
      <header className="topbar">
        <div className="shell topbar-inner">
          <div className="brand"><span className="brand-mark"><Wrench size={21} aria-hidden="true" /></span>CampusFix</div>
          <div className="account-menu">
            <div className="account-details"><span>{user.email}</span><span>{user.role === 'admin' ? 'Administrator' : 'Staff'}</span></div>
            <button type="button" className="button secondary" onClick={onSignOut} disabled={signingOut}>{signingOut ? 'Signing out…' : 'Sign out'}</button>
          </div>
        </div>
      </header>
      <main className="shell">
        {signOutError && <p className="notice error auth-notice" role="alert">{signOutError}</p>}
        <section className="intro">
          <div>
            <h1>Maintenance desk</h1>
            <p>Log campus issues and track them from report to resolution.</p>
          </div>
          <button ref={newRequest} type="button" className="button primary new-request" onClick={event => openDialog(event)} disabled={loading || Boolean(loadError)}><Plus size={19} aria-hidden="true" /> New request</button>
        </section>

        <section className="stats" aria-label="Request summary">
          {comparisons.map(([label, value, Icon, tone]) => (
            <button type="button" className="stat" key={value} aria-pressed={status === value} onClick={() => setStatus(value)}>
              <span className={`stat-icon ${tone}`}><Icon size={19} aria-hidden="true" /></span>
              <span className="stat-label">{label}</span>
              <strong>{loading || loadError ? '–' : value === 'all' ? tickets.length : tickets.filter(ticket => ticket.status === value).length}</strong>
            </button>
          ))}
        </section>

        <section className="requests" aria-labelledby="requests-heading">
          <div className="requests-heading">
            <h2 id="requests-heading">Requests</h2>
            {!loading && !loadError && <span className="count" aria-live="polite">{visible.length} {visible.length === 1 ? 'request' : 'requests'}</span>}
          </div>
          <div className="filters">
            <label className="search"><Search size={18} aria-hidden="true" /><input type="search" aria-label="Search requests" placeholder="Search by issue, location, or category" value={search} onChange={event => setSearch(event.target.value)} /></label>
            <select aria-label="Filter by status" value={status} onChange={event => setStatus(event.target.value)}>
              <option value="all">All statuses</option>
              {statuses.map(value => <option key={value}>{value}</option>)}
            </select>
            <select aria-label="Filter by priority" value={priority} onChange={event => setPriority(event.target.value)}>
              <option value="all">All priorities</option>
              {priorities.map(value => <option key={value}>{value}</option>)}
            </select>
          </div>
          {loading && <p className="empty" role="status">Loading requests…</p>}
          {loadError && (
            <div className="empty">
              <p role="alert">{loadError}</p>
              <button type="button" className="button secondary" onClick={() => { setLoading(true); setLoadError(''); setReload(value => value + 1); }}>Try again</button>
            </div>
          )}
          {!loading && !loadError && (visible.length ? (
            <div className="table-scroll">
              <table role="table">
                <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Issue</th><th role="columnheader" scope="col">Category</th><th role="columnheader" scope="col">Priority</th><th role="columnheader" scope="col">Status</th><th role="columnheader" scope="col">Reported</th><th role="columnheader" scope="col"><span className="sr-only">Actions</span></th></tr></thead>
                <tbody role="rowgroup">
                  {visible.map(ticket => (
                    <tr role="row" key={ticket._id}>
                      <td role="cell"><strong>{ticket.title}</strong><span className="location"><MapPin size={13} aria-hidden="true" />{ticket.location}</span></td>
                      <td role="cell">{ticket.category}</td>
                      <td role="cell"><span className={`priority ${ticket.priority.toLowerCase()}`}>{ticket.priority}</span></td>
                      <td role="cell"><span className={`badge ${statusClass[ticket.status]}`}>{ticket.status}</span></td>
                      <td role="cell"><time dateTime={ticket.createdAt}>{dateFormat.format(new Date(ticket.createdAt))}</time></td>
                      <td role="cell"><button type="button" className="icon-button row-action" aria-label={`Edit ${ticket.title}`} onClick={event => openDialog(event, ticket)}><ArrowUpRight size={19} aria-hidden="true" /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">
              <ClipboardList size={25} aria-hidden="true" />
              <h3>{tickets.length ? 'No matching requests' : 'No requests yet'}</h3>
              {tickets.length ? <button type="button" className="button secondary" onClick={clearFilters}>Clear filters</button> : <p>Use New request to report your first issue.</p>}
            </div>
          ))}
        </section>
        <div className="feedback" role="status">{feedback && <span><CircleCheck size={16} aria-hidden="true" />{feedback}</span>}</div>
      </main>
      {dialog && <TicketDialog ticket={dialog.ticket} canDelete={user.role === 'admin'} onSave={saveTicket} onDelete={deleteTicket} onClose={closeDialog} />}
    </>
  );
}

createRoot(document.getElementById('root')).render(<AuthGate Dashboard={Dashboard} />);
