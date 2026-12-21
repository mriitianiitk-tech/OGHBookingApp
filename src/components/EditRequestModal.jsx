import React, { useState, useEffect, useMemo } from 'react';
import { X, Pencil, Save, AlertCircle, Plus, BedDouble } from 'lucide-react';

const COMMON_CATEGORIES = ['On Duty', 'Self', 'Personal', 'Private', 'Private PSU', 'Guest'];
const COMMON_BUILDINGS = ['OGH', 'ORH', 'New Delhi', 'Howrah', 'Nainital', 'Puri'];
const STATUS_OPTIONS = ['Pending', 'Booked', 'Refused', 'Cancelled'];

export default function EditRequestModal({
  isOpen,
  onClose,
  request,
  rooms = [],
  availableBuildings = [],
  onSave
}) {
  const [guestName, setGuestName] = useState('');
  const [referringOfficer, setReferringOfficer] = useState('');
  const [rank, setRank] = useState('');
  const [building, setBuilding] = useState('OGH');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [roomsAsked, setRoomsAsked] = useState(1);
  const [category, setCategory] = useState('');
  const [remarks, setRemarks] = useState('');
  const [status, setStatus] = useState('Pending');
  const [allottedTokens, setAllottedTokens] = useState([]);
  const [initialTokens, setInitialTokens] = useState([]);
  const [newRoomInput, setNewRoomInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isOpen && request) {
      setGuestName(request.guestName || '');
      setReferringOfficer(request.referringOfficer || '');
      setRank(request.rank || '');
      setBuilding(request.building || 'OGH');
      setDateFrom(request.dateFromISO || request.dateFrom || '');
      setDateTo(request.dateToISO || request.dateTo || '');
      setRoomsAsked(Number(request.roomsAsked) || 1);
      setCategory(request.category || '');
      setRemarks(request.remarks || '');
      setStatus(request.status || 'Pending');
      const tokens = String(request.allottedRooms || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      setAllottedTokens(tokens);
      setInitialTokens(tokens);
      setNewRoomInput('');
      setErrorMsg('');
      setIsSaving(false);
    }
  }, [isOpen, request]);

  const buildingOptions = useMemo(() => {
    const set = new Set([...COMMON_BUILDINGS, ...availableBuildings]);
    return Array.from(set).filter(Boolean);
  }, [availableBuildings]);

  if (!isOpen || !request) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!guestName.trim()) {
      setErrorMsg('Guest Name is required.');
      return;
    }
    if (dateFrom && dateTo && dateFrom > dateTo) {
      setErrorMsg('Date From cannot be after Date To.');
      return;
    }

    const updates = {
      guestName: guestName.trim(),
      referringOfficer: referringOfficer.trim(),
      rank: rank.trim(),
      building: building.trim() || 'OGH',
      dateFrom: dateFrom.trim(),
      dateTo: dateTo.trim(),
      roomsAsked: Math.max(1, Number(roomsAsked) || 1),
      category: category.trim(),
      remarks: remarks.trim(),
      status: status,
      allottedRooms: allottedTokens.join(', ')
    };

    const removedRoomTokens = initialTokens.filter(t => !allottedTokens.includes(t));

    try {
      setIsSaving(true);
      const res = await onSave(request, updates, { removedRoomTokens });
      if (res && res.success === false) {
        setErrorMsg(res.error || 'Failed to save changes.');
        setIsSaving(false);
        return;
      }
      setIsSaving(false);
      onClose();
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to save changes.');
      setIsSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={isSaving ? undefined : onClose}>
      <div className="modal-container" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 620 }}>
        <div className="modal-header">
          <h2>
            <Pencil size={18} />
            <span>Edit Request (Row {request.rowIndex})</span>
          </h2>
          <button type="button" className="btn-close" onClick={onClose} disabled={isSaving}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {errorMsg && (
            <div className="req-error-banner" style={{ margin: 0 }}>
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Guest Name *</label>
              <input
                type="text"
                className="form-input"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Referring Officer</label>
              <input
                type="text"
                className="form-input"
                value={referringOfficer}
                onChange={(e) => setReferringOfficer(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Rank of Referring Officer</label>
              <input
                type="text"
                className="form-input"
                value={rank}
                onChange={(e) => setRank(e.target.value)}
                placeholder="e.g. PCME, Dy.CEE"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Building / Location</label>
              <input
                type="text"
                className="form-input"
                list="edit-req-buildings"
                value={building}
                onChange={(e) => setBuilding(e.target.value)}
              />
              <datalist id="edit-req-buildings">
                {buildingOptions.map(b => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </div>

            <div className="form-group">
              <label className="form-label">Date From</label>
              <input
                type="date"
                className="form-input"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Date To</label>
              <input
                type="date"
                className="form-input"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Rooms Asked</label>
              <input
                type="number"
                min="1"
                max="50"
                className="form-input"
                value={roomsAsked}
                onChange={(e) => setRoomsAsked(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Category</label>
              <input
                type="text"
                className="form-input"
                list="edit-req-categories"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="On Duty / Personal / Guest"
              />
              <datalist id="edit-req-categories">
                {COMMON_CATEGORIES.map(c => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          </div>

          {/* Booked / Allotted Rooms & Status Management */}
          <div style={{
            background: 'var(--bg-subtle)',
            border: '1px solid var(--card-border)',
            borderRadius: 'var(--radius-sm)',
            padding: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 10
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <strong style={{ fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: 6, color: 'var(--primary)' }}>
                <BedDouble size={15} />
                <span>Booking Status &amp; Allotted Rooms</span>
              </strong>
              <select
                className="form-select"
                style={{ width: 'auto', padding: '4px 10px', fontSize: '0.82rem' }}
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                {STATUS_OPTIONS.map(st => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>

            {allottedTokens.length > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {allottedTokens.map(token => (
                  <span
                    key={token}
                    className="req-allotted-room-pill"
                    style={{ gap: 6, padding: '3px 8px' }}
                  >
                    <span>{token}</span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = allottedTokens.filter(t => t !== token);
                        setAllottedTokens(next);
                        if (next.length === 0 && status.toLowerCase() === 'booked') {
                          setStatus('Pending');
                        }
                      }}
                      title={`Remove ${token}`}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'inherit',
                        cursor: 'pointer',
                        fontWeight: 800,
                        padding: 0,
                        lineHeight: 1
                      }}
                    >
                      &times;
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                No rooms currently allotted.
              </div>
            )}

            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                list="edit-req-room-suggestions"
                className="form-input"
                style={{ flex: 1, padding: '5px 10px', fontSize: '0.82rem' }}
                placeholder={`Add room (e.g., ${building}-09 or online 102)`}
                value={newRoomInput}
                onChange={(e) => setNewRoomInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const raw = newRoomInput.trim();
                    if (!raw) return;
                    const token = raw.includes('-') ? raw : `${building}-${raw}`;
                    if (!allottedTokens.includes(token)) {
                      setAllottedTokens(prev => [...prev, token]);
                      if (status.toLowerCase() === 'pending') setStatus('Booked');
                    }
                    setNewRoomInput('');
                  }
                }}
              />
              <datalist id="edit-req-room-suggestions">
                {rooms
                  .filter(r => r.building === building && !r.hiddenInMatrix)
                  .map(r => (
                    <option key={`${r.building}-${r.id}`} value={`${r.building}-${r.id}`} />
                  ))}
              </datalist>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  const raw = newRoomInput.trim();
                  if (!raw) return;
                  const token = raw.includes('-') ? raw : `${building}-${raw}`;
                  if (!allottedTokens.includes(token)) {
                    setAllottedTokens(prev => [...prev, token]);
                    if (status.toLowerCase() === 'pending') setStatus('Booked');
                  }
                  setNewRoomInput('');
                }}
              >
                <Plus size={14} />
                <span>Add</span>
              </button>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Remarks</label>
            <textarea
              className="form-input"
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Check-in/out time, mobile number, special notes..."
            />
          </div>

          <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', margin: 0 }}>
            Changes will be updated in the app and written back to your Google Sheet (requires updated <code>Code.gs</code> deployed).
          </p>

          <div className="modal-footer" style={{ padding: '12px 0 0', marginTop: 4 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isSaving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSaving}>
              <Save size={15} />
              <span>{isSaving ? 'Saving...' : 'Save Changes & Sync'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
