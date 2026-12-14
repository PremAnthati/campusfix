import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { categories, priorities, statuses } from '../../shared/ticket-options.js';

const defaults = {
  title: '', location: '', description: '', category: 'Facilities', priority: 'Medium', status: 'Open',
};

export default function TicketDialog({ ticket, canDelete, onClose, onSave, onDelete }) {
  const dialog = useRef(null);
  const titleInput = useRef(null);
  const [values, setValues] = useState(() => Object.fromEntries(
    Object.keys(defaults).map(key => [key, ticket?.[key] ?? defaults[key]]),
  ));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    dialog.current.showModal();
    titleInput.current.focus();
  }, []);

  function change(event) {
    const { name, value } = event.target;
    setValues(previous => ({ ...previous, [name]: value }));
  }

  async function perform(action) {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await action();
      onClose();
    } catch (failure) {
      setError(failure);
      setBusy(false);
    }
  }

  function save(event) {
    event.preventDefault();
    perform(() => onSave(ticket?._id, values));
  }

  function errorProps(name) {
    return {
      'aria-invalid': Boolean(error?.fields?.[name]),
      'aria-describedby': error?.fields?.[name] ? `error-${name}` : undefined,
    };
  }

  function fieldError(name) {
    return error?.fields?.[name] && <small id={`error-${name}`} className="field-error">{error.fields[name]}</small>;
  }

  function select(name, label, options) {
    return (
      <label><span id={`label-${name}`}>{label}</span>
        <select aria-labelledby={`label-${name}`} name={name} value={values[name]} onChange={change} {...errorProps(name)}>
          {options.map(option => <option key={option}>{option}</option>)}
        </select>
        {fieldError(name)}
      </label>
    );
  }

  return (
    <dialog ref={dialog} onCancel={event => { event.preventDefault(); if (!busy) onClose(); }} aria-labelledby="dialog-title">
      <div className="dialog-header">
        <h2 id="dialog-title">{ticket ? 'Edit request' : 'New request'}</h2>
        <button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose} disabled={busy}><X size={20} /></button>
      </div>
      <form onSubmit={save}>
        <fieldset disabled={busy || confirmDelete}>
          <label>Issue title
            <input ref={titleInput} name="title" value={values.title} onChange={change} required minLength={3} maxLength={100} placeholder="e.g. Lights out in Room 204" {...errorProps('title')} />
            {fieldError('title')}
          </label>
          <label>Location
            <input name="location" value={values.location} onChange={change} required minLength={2} maxLength={80} placeholder="Building and room number" {...errorProps('location')} />
            {fieldError('location')}
          </label>
          <div className="form-grid">
            {select('category', 'Category', categories)}
            {select('priority', 'Priority', priorities)}
          </div>
          {ticket && select('status', 'Status', statuses)}
          <label>Description <span className="optional">(optional)</span>
            <textarea name="description" value={values.description} onChange={change} maxLength={1000} rows={3} placeholder="Add details that will help the maintenance team." {...errorProps('description')} />
            {fieldError('description')}
          </label>
        </fieldset>
        {error && <p className="notice error" role="alert">{error.message}</p>}
        {confirmDelete ? (
          <div className="delete-confirmation">
            <p>Delete “{ticket.title}” permanently?</p>
            <button type="button" className="button secondary" onClick={() => { setConfirmDelete(false); setError(null); }} disabled={busy}>Keep request</button>
            <button type="button" className="button danger" onClick={() => perform(() => onDelete(ticket._id))} disabled={busy}>{busy ? 'Deleting…' : 'Delete request'}</button>
          </div>
        ) : (
          <div className="dialog-actions">
            {ticket && canDelete && <button type="button" className="text-danger" onClick={() => setConfirmDelete(true)} disabled={busy}>Delete request</button>}
            <button type="button" className="button secondary cancel" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="submit" className="button primary" disabled={busy}>{busy ? 'Saving…' : ticket ? 'Save changes' : 'Create request'}</button>
          </div>
        )}
      </form>
    </dialog>
  );
}
