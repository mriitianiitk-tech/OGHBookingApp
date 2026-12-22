import React, { useState, useEffect } from 'react';
import { CATEGORIES } from '../constants/initialRooms';
import { X, CheckSquare, Square, Users } from 'lucide-react';

export default function MultiRoomModal({
  isOpen,
  onClose,
  rooms = [],
  buildings = ['OGH', 'ORH'],
  currentBuilding = 'OGH',
  onSaveMultiBookings,
  initialRequestData = null
}) {
  const [targetBuilding, setTargetBuilding] = useState(currentBuilding);
  const [formData, setFormData] = useState({
    category: 'On Duty',
    name: '',
    reference: '',
    mobile: '',
    place: '',
    arrivalFrom: '',
    checkIn: '',
    checkOut: ''
  });

  const [selectedRoomIds, setSelectedRoomIds] = useState([]);
  const [reservedRoomIds, setReservedRoomIds] = useState([]);
  const [customRoomNumbers, setCustomRoomNumbers] = useState('');
  const [roomPoolFilter, setRoomPoolFilter] = useState('offline'); // 'offline' | 'pravas' | 'all'
  const [allowOverlap, setAllowOverlap] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (isOpen) {
      if (initialRequestData) {
        setTargetBuilding(initialRequestData.building || currentBuilding);
        setFormData({
          category: initialRequestData.category || 'Guest',
          name: initialRequestData.name || '',
          reference: initialRequestData.reference || '',
          mobile: initialRequestData.mobile || '',
          place: initialRequestData.place || '',
          arrivalFrom: initialRequestData.arrivalFrom || '',
          checkIn: initialRequestData.checkIn || '',
          checkOut: initialRequestData.checkOut || ''
        });

        // Pre-select existing allotted rooms when changing a booking
        if (initialRequestData.isChangingBooking && initialRequestData.previousAllottedRooms) {
          const bldg = initialRequestData.building || currentBuilding;
          const tokens = String(initialRequestData.previousAllottedRooms)
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);
          const offlineIds = new Set(
            rooms.filter(r => r.building === bldg && !r.hiddenInMatrix).map(r => r.id)
          );
          const preSelected = [];
          const customList = [];
          tokens.forEach(tok => {
            const stripped = tok.startsWith(`${bldg}-`) ? tok.slice(bldg.length + 1) : tok;
            if (offlineIds.has(stripped)) {
              preSelected.push(stripped);
            } else {
              customList.push(tok);
            }
          });
          setSelectedRoomIds(preSelected);
          setCustomRoomNumbers(customList.join(', '));
        } else {
          setSelectedRoomIds([]);
          setCustomRoomNumbers('');
        }
      } else {
        setTargetBuilding(currentBuilding);
        const now = new Date();
        const localNow = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        const tmrw = new Date(now.getTime() + 24 * 60 * 60 * 1000 - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

        setFormData({
          category: 'On Duty',
          name: '',
          reference: '',
          mobile: '',
          place: '',
          arrivalFrom: '',
          checkIn: localNow,
          checkOut: tmrw
        });
        setSelectedRoomIds([]);
        setReservedRoomIds([]);
        setCustomRoomNumbers('');
      }
      setRoomPoolFilter('offline');
      setAllowOverlap(false);
      setErrorMessage('');
    }
  }, [isOpen, initialRequestData, currentBuilding, rooms]);

  if (!isOpen) return null;

  const isMaintenance = formData.category === 'Maintenance';
  const isReserved = formData.category === 'Reserved';
  const isBlockOrReserve = isMaintenance || isReserved;

  // Compute all rooms for targetBuilding along with any overlapping bookings for the chosen interval
  const getRoomsWithConflicts = () => {
    const start = formData.checkIn ? new Date(formData.checkIn).getTime() : NaN;
    const end = formData.checkOut ? new Date(formData.checkOut).getTime() : NaN;
    const validInterval = !isNaN(start) && !isNaN(end) && start < end;

    return rooms
      .filter(r => {
        if (r.building !== targetBuilding || r.hiddenInMatrix) return false;
        const isPravasRoom = String(r.note || '').toUpperCase().includes('PRAVAS');
        if (roomPoolFilter === 'offline' && isPravasRoom) return false;
        if (roomPoolFilter === 'pravas' && !isPravasRoom) return false;
        return true;
      })
      .map(r => {
        const conflicts = validInterval
          ? (r.bookings || []).filter(b => {
              // Ignore the request's own existing booking when changing booking
              if (initialRequestData?.isChangingBooking && initialRequestData?.requestId && b.requestId === initialRequestData.requestId) {
                return false;
              }
              const bStart = new Date(b.checkIn).getTime();
              const bEnd = new Date(b.checkOut).getTime();
              return start < bEnd && end > bStart;
            })
          : [];
        return { room: r, conflicts };
      })
      .sort((a, b) => (a.conflicts.length > 0 ? 1 : 0) - (b.conflicts.length > 0 ? 1 : 0));
  };

  const roomsWithConflicts = getRoomsWithConflicts();
  const availableRooms = roomsWithConflicts.filter(x => x.conflicts.length === 0).map(x => x.room);
  const selectedConflicts = roomsWithConflicts.filter(
    x => selectedRoomIds.includes(x.room.id) && x.conflicts.length > 0
  );

  const toggleRoomSelection = (roomId) => {
    setSelectedRoomIds(prev => 
      prev.includes(roomId) ? prev.filter(id => id !== roomId) : [...prev, roomId]
    );
    setReservedRoomIds(prev => prev.filter(id => id !== roomId));
  };

  const toggleReservedRoomSelection = (roomId) => {
    setReservedRoomIds(prev =>
      prev.includes(roomId) ? prev.filter(id => id !== roomId) : [...prev, roomId]
    );
    setSelectedRoomIds(prev => prev.filter(id => id !== roomId));
  };

  const handleSelectAll = () => {
    if (selectedRoomIds.length === availableRooms.length) {
      setSelectedRoomIds([]);
    } else {
      setSelectedRoomIds(availableRooms.map(r => r.id));
    }
  };

  const customRoomsList = customRoomNumbers
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  const totalSelectedCount = selectedRoomIds.length + customRoomsList.length + reservedRoomIds.length;

  const handleSubmit = (e) => {
    e.preventDefault();
    const start = new Date(formData.checkIn).getTime();
    const end = new Date(formData.checkOut).getTime();
    if (isNaN(start) || isNaN(end) || start >= end) {
      setErrorMessage('Check-out time must be after check-in time.');
      return;
    }

    if (totalSelectedCount === 0 && !initialRequestData?.isChangingBooking) {
      setErrorMessage('Please select at least one room or enter a custom/online room number.');
      return;
    }

    if (selectedConflicts.length > 0 && !allowOverlap) {
      setErrorMessage('Selected room(s) have overlapping bookings. Check "Allow intentional overlap" below to override.');
      return;
    }

    const bookingsToCreate = selectedRoomIds.map(roomId => ({
      ...formData,
      name: isMaintenance
        ? (formData.name?.trim() || 'Maintenance')
        : isReserved
          ? 'Reserved (Contingency)'
          : formData.name,
      reference: isBlockOrReserve ? '' : formData.reference,
      mobile: isBlockOrReserve ? '' : formData.mobile,
      place: isBlockOrReserve ? '' : formData.place,
      arrivalFrom: isBlockOrReserve ? '' : formData.arrivalFrom,
      roomId,
      building: targetBuilding,
      checkIn: new Date(formData.checkIn).toISOString(),
      checkOut: new Date(formData.checkOut).toISOString()
    }));

    const reservedBookingsToCreate = reservedRoomIds.map(roomId => ({
      category: 'Reserved',
      name: 'Reserved (Contingency)',
      reference: '',
      mobile: '',
      place: '',
      arrivalFrom: '',
      roomId,
      building: targetBuilding,
      checkIn: new Date(formData.checkIn).toISOString(),
      checkOut: new Date(formData.checkOut).toISOString()
    }));

    const allBookingsToCreate = [...bookingsToCreate, ...reservedBookingsToCreate];
    const requestPayload = initialRequestData
      ? {
          ...initialRequestData,
          targetBuilding,
          customRooms: customRoomsList
        }
      : null;

    onSaveMultiBookings(allBookingsToCreate, requestPayload);
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container large" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <Users size={20} />
            <span>
              {initialRequestData ? `Quick Book Request (${targetBuilding})` : `Multi-Room Delegation Booking (${targetBuilding})`}
            </span>
          </h2>
          <button className="btn-close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {initialRequestData && (
          <div style={{
            background: 'var(--primary-glow)',
            border: '1px solid var(--primary)',
            borderRadius: 'var(--radius-sm)',
            padding: '10px 14px',
            marginBottom: 14,
            fontSize: '0.84rem'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontWeight: 700, color: 'var(--primary)' }}>
              <span>Rooms Requested: {initialRequestData.roomsAsked} ({targetBuilding})</span>
              <span>
                Times: {initialRequestData.detectedCheckIn ? 'Auto-detected Check-in' : 'Default Check-in'} / {initialRequestData.detectedCheckOut ? 'Auto-detected Check-out' : 'Default Check-out'} (editable below)
              </span>
            </div>
            {initialRequestData.remarks && (
              <div style={{ marginTop: 4, color: 'var(--text-main)', fontSize: '0.8rem' }}>
                <strong>Remarks:</strong> {initialRequestData.remarks}
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* Guest Details */}
          <div style={{ background: 'var(--bg-subtle)', padding: 16, borderRadius: 'var(--radius-sm)', marginBottom: 16 }}>
            <h4 style={{ fontSize: '0.88rem', fontWeight: 700, marginBottom: 12, color: 'var(--primary)' }}>
              1. Guest / Delegation Information
            </h4>

            <div className="form-row">
              <div className="form-group">
                <label>Building</label>
                <select
                  className="form-select"
                  value={targetBuilding}
                  onChange={(e) => {
                    setTargetBuilding(e.target.value);
                    setSelectedRoomIds([]);
                  }}
                >
                  {Array.from(new Set([...buildings, targetBuilding].filter(Boolean))).map(b => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Category</label>
                <select 
                  className="form-select"
                  value={formData.category}
                  onChange={(e) => {
                    const nextCat = e.target.value;
                    setFormData(prev => ({
                      ...prev,
                      category: nextCat,
                      name: nextCat === 'Reserved' ? '' : prev.name
                    }));
                  }}
                >
                  {CATEGORIES.map(c => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>

              {!isBlockOrReserve ? (
                <div className="form-group" style={{ flex: 2 }}>
                  <label>Group / Leader Name</label>
                  <input 
                    type="text" 
                    className="form-input" 
                    required 
                    placeholder="e.g., Railway Inspection Delegation"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                </div>
              ) : (
                <div className="form-group" style={{ flex: 2 }}>
                  <label>{isReserved ? 'Contingency / Reserve Note (Optional)' : 'Maintenance Reason (Optional)'}</label>
                  <input 
                    type="text" 
                    className="form-input" 
                    placeholder={isReserved ? 'e.g., GM Visit Contingency' : 'e.g., Renovation'}
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                </div>
              )}
            </div>

            {!isBlockOrReserve && (
              <div className="form-row">
                <div className="form-group">
                  <label>Designation</label>
                  <input 
                    type="text" 
                    className="form-input" 
                    placeholder="Designation"
                    value={formData.place}
                    onChange={(e) => setFormData({ ...formData, place: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>From Where</label>
                  <input 
                    type="text" 
                    className="form-input" 
                    placeholder="Origin Station/City"
                    value={formData.arrivalFrom}
                    onChange={(e) => setFormData({ ...formData, arrivalFrom: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Reference</label>
                  <input 
                    type="text" 
                    className="form-input" 
                    placeholder="Ref Officer"
                    value={formData.reference}
                    onChange={(e) => setFormData({ ...formData, reference: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Mobile</label>
                  <input 
                    type="tel" 
                    className="form-input" 
                    placeholder="Mobile number"
                    value={formData.mobile}
                    onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Schedule */}
          <div style={{ background: 'var(--bg-subtle)', padding: 16, borderRadius: 'var(--radius-sm)', marginBottom: 16 }}>
            <h4 style={{ fontSize: '0.88rem', fontWeight: 700, marginBottom: 12, color: 'var(--primary)' }}>
              2. Schedule Interval
            </h4>
            <div className="form-row">
              <div className="form-group">
                <label>Check-in Time</label>
                <input 
                  type="datetime-local" 
                  className="form-input" 
                  required
                  value={formData.checkIn}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormData(prev => ({ ...prev, checkIn: val }));
                  }}
                />
              </div>
              <div className="form-group">
                <label>Check-out Time</label>
                <input 
                  type="datetime-local" 
                  className="form-input" 
                  required
                  value={formData.checkOut}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormData(prev => ({ ...prev, checkOut: val }));
                  }}
                />
              </div>
            </div>
          </div>

          {/* Room Selection */}
          <div style={{ background: 'var(--bg-subtle)', padding: 16, borderRadius: 'var(--radius-sm)', marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h4 style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--primary)' }}>
                3. Select Rooms ({selectedRoomIds.length} Selected • {availableRooms.length} Vacant)
              </h4>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div className="segmented-tabs compact-tabs">
                  {[
                    { id: 'offline', label: 'Offline' },
                    { id: 'pravas', label: 'PRAVAS' },
                    { id: 'all', label: 'All' }
                  ].map(p => (
                    <button
                      key={p.id}
                      type="button"
                      className={`segmented-tab ${roomPoolFilter === p.id ? 'active' : ''}`}
                      onClick={() => setRoomPoolFilter(p.id)}
                      style={{ padding: '3px 9px', fontSize: '0.74rem' }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                {availableRooms.length > 0 && (
                  <button 
                    type="button" 
                    className="btn btn-secondary btn-sm"
                    onClick={handleSelectAll}
                  >
                    {selectedRoomIds.length === availableRooms.length ? 'Deselect All' : 'Select All Vacant'}
                  </button>
                )}
              </div>
            </div>

            {roomsWithConflicts.length === 0 ? (
              <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)' }}>
                No rooms configured for {targetBuilding}.
              </div>
            ) : (
              <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', 
                gap: 10,
                maxHeight: 240,
                overflowY: 'auto',
                padding: 4
              }}>
                {roomsWithConflicts.map(({ room: r, conflicts }) => {
                  const isChecked = selectedRoomIds.includes(r.id);
                  const hasConflict = conflicts.length > 0;
                  return (
                    <div 
                      key={r.id} 
                      onClick={() => toggleRoomSelection(r.id)}
                      title={hasConflict ? `Conflict: ${conflicts.map(c => c.name).join(', ')}` : 'Vacant'}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 8,
                        padding: '8px 10px',
                        background: isChecked
                          ? (hasConflict ? 'rgba(239, 68, 68, 0.14)' : 'var(--primary-glow)')
                          : (hasConflict ? 'rgba(245, 158, 11, 0.08)' : 'var(--bg-surface)'),
                        border: `1px solid ${isChecked ? (hasConflict ? '#ef4444' : 'var(--primary)') : (hasConflict ? 'rgba(245, 158, 11, 0.45)' : 'var(--card-border)')}`,
                        borderRadius: 'var(--radius-sm)',
                        cursor: 'pointer',
                        transition: 'all 0.15s'
                      }}
                    >
                      <div style={{ paddingTop: 2 }}>
                        {isChecked ? <CheckSquare size={16} color={hasConflict ? '#ef4444' : 'var(--primary)'} /> : <Square size={16} color="var(--text-muted)" />}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>Room {r.id}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{r.type}</div>
                        {hasConflict && (
                          <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#d97706', marginTop: 2 }}>
                            Overlap: {conflicts[0].name}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {initialRequestData && (
              <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--card-border)' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: 4 }}>
                  Custom / Online Room Number(s) (Optional — not added to offline Room Matrix)
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g., 102, 103, 201A (comma-separated)"
                  value={customRoomNumbers}
                  onChange={(e) => setCustomRoomNumbers(e.target.value)}
                />
              </div>
            )}
          </div>

          {/* Section 4: Optional Contingency Reserved Rooms for Request */}
          {initialRequestData && availableRooms.length > 0 && (
            <div style={{ background: 'rgba(99, 102, 241, 0.08)', border: '1px solid rgba(99, 102, 241, 0.3)', padding: 14, borderRadius: 'var(--radius-sm)', marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <h4 style={{ fontSize: '0.86rem', fontWeight: 700, color: '#4f46e5', margin: 0 }}>
                  4. Reserve Contingency Room(s) ({reservedRoomIds.length} Selected)
                </h4>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  Copies request dates/time; guest name hidden on card &amp; report
                </span>
              </div>
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
                gap: 8,
                maxHeight: 150,
                overflowY: 'auto',
                padding: 2
              }}>
                {availableRooms
                  .filter(r => !selectedRoomIds.includes(r.id))
                  .map(r => {
                    const isRes = reservedRoomIds.includes(r.id);
                    return (
                      <div
                        key={`res_${r.id}`}
                        onClick={() => toggleReservedRoomSelection(r.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '6px 10px',
                          background: isRes ? 'rgba(99, 102, 241, 0.16)' : 'var(--bg-surface)',
                          border: `1px solid ${isRes ? '#6366f1' : 'var(--card-border)'}`,
                          borderRadius: 'var(--radius-sm)',
                          cursor: 'pointer'
                        }}
                      >
                        {isRes ? <CheckSquare size={15} color="#6366f1" /> : <Square size={15} color="var(--text-muted)" />}
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>Room {r.id}</div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{r.type}</div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {selectedConflicts.length > 0 && (
            <div style={{
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              borderRadius: 'var(--radius-sm)',
              padding: '10px 12px',
              marginBottom: 12,
              fontSize: '0.82rem'
            }}>
              <div style={{ fontWeight: 700, color: '#dc2626', marginBottom: 4 }}>
                Booking Intersection Warning:
              </div>
              <div style={{ color: 'var(--text-main)', marginBottom: 8 }}>
                {selectedConflicts.map(x => `Room ${x.room.id} (${x.conflicts.map(c => c.name).join(', ')})`).join(' • ')} already has a booking during this interval.
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, cursor: 'pointer', color: '#dc2626' }}>
                <input
                  type="checkbox"
                  checked={allowOverlap}
                  onChange={(e) => {
                    setAllowOverlap(e.target.checked);
                    if (e.target.checked) setErrorMessage('');
                  }}
                />
                <span>Allow intentional overlap (override conflict)</span>
              </label>
            </div>
          )}

          {errorMessage && (
            <div style={{ color: 'var(--booked)', fontSize: '0.84rem', fontWeight: 600, marginBottom: 12 }}>
              {errorMessage}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={totalSelectedCount === 0 && !initialRequestData?.isChangingBooking}>
              {totalSelectedCount === 0 && initialRequestData?.isChangingBooking
                ? 'Remove All Rooms & Mark Pending'
                : `Confirm All ${totalSelectedCount} Room(s)`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
