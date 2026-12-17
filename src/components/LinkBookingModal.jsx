import React, { useState, useMemo, useEffect } from 'react';
import { X, Link2, Search, CheckSquare, Square, CalendarDays, Building } from 'lucide-react';
import { formatDisplayDate } from '../services/requestsService';

export default function LinkBookingModal({
  isOpen,
  onClose,
  request,
  rooms = [],
  onConfirmLink
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKeys, setSelectedKeys] = useState([]);

  useEffect(() => {
    if (isOpen) {
      setSearchQuery('');
      setSelectedKeys([]);
    }
  }, [isOpen, request]);

  const allBookings = useMemo(() => {
    if (!request) return [];
    const reqStart = request.dateFromISO ? new Date(`${request.dateFromISO}T00:00:00`).getTime() : 0;
    const reqEnd = request.dateToISO ? new Date(`${request.dateToISO}T23:59:59`).getTime() : 0;
    const reqNameWords = (request.guestName || '')
      .toLowerCase()
      .split(/\s+/)
      .filter(w => w.length > 2);

    const list = [];
    rooms.forEach(room => {
      (room.bookings || []).forEach(b => {
        if (b.category === 'Maintenance') return;
        const bStart = new Date(b.checkIn).getTime();
        const bEnd = new Date(b.checkOut).getTime();
        const overlapsDates = reqStart && reqEnd ? (bStart <= reqEnd && bEnd >= reqStart) : false;
        const sameBuilding = room.building === request.building;
        const bName = (b.name || '').toLowerCase();
        const nameMatch = reqNameWords.some(w => bName.includes(w));

        list.push({
          key: `${room.building}_${room.id}_${b.id}`,
          roomId: room.id,
          building: room.building,
          roomType: room.type,
          booking: b,
          overlapsDates,
          sameBuilding,
          nameMatch,
          score: (nameMatch ? 4 : 0) + (overlapsDates ? 2 : 0) + (sameBuilding ? 1 : 0)
        });
      });
    });

    return list.sort((a, b) => b.score - a.score || new Date(a.booking.checkIn) - new Date(b.booking.checkIn));
  }, [rooms, request]);

  const filteredBookings = useMemo(() => {
    if (!searchQuery.trim()) return allBookings;
    const q = searchQuery.toLowerCase();
    return allBookings.filter(item => {
      const hay = [
        item.roomId,
        item.building,
        item.booking.name,
        item.booking.reference,
        item.booking.mobile,
        item.booking.category
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [allBookings, searchQuery]);

  if (!isOpen || !request) return null;

  const toggleSelect = (key) => {
    setSelectedKeys(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  const handleConfirm = () => {
    const chosen = allBookings.filter(item => selectedKeys.includes(item.key));
    if (chosen.length === 0) return;
    onConfirmLink(request, chosen);
    onClose();
  };

  const formatShortDT = (iso) => {
    if (!iso) return '-';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container large" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <Link2 size={20} />
            <span>Link Existing Booking to Request</span>
          </h2>
          <button className="btn-close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* Request Context */}
        <div style={{
          background: 'var(--bg-subtle)',
          border: '1px solid var(--card-border)',
          borderRadius: 'var(--radius-sm)',
          padding: '10px 14px',
          marginBottom: 14,
          fontSize: '0.84rem'
        }}>
          <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: 4 }}>
            {request.guestName}
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', color: 'var(--text-muted)' }}>
            <span><strong>Building:</strong> {request.building}</span>
            <span><strong>Rooms Asked:</strong> {request.roomsAsked}</span>
            <span>
              <strong>Dates:</strong> {formatDisplayDate(request.dateFromISO || request.dateFrom)} &rarr; {formatDisplayDate(request.dateToISO || request.dateTo)}
            </span>
          </div>
        </div>

        {/* Search */}
        <div className="search-pill-box" style={{ marginBottom: 12 }}>
          <Search size={14} className="search-pill-icon" />
          <input
            type="text"
            className="search-pill-input"
            placeholder="Search existing bookings by guest, room, reference..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button type="button" className="search-pill-clear" onClick={() => setSearchQuery('')}>
              <X size={13} />
            </button>
          )}
        </div>

        {/* Bookings List */}
        <div style={{ maxHeight: '46vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filteredBookings.length === 0 ? (
            <div className="empty-rooms-state" style={{ padding: 24 }}>
              No existing bookings found in Room Matrix.
            </div>
          ) : (
            filteredBookings.map(item => {
              const isChecked = selectedKeys.includes(item.key);
              return (
                <div
                  key={item.key}
                  onClick={() => toggleSelect(item.key)}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    border: `1px solid ${isChecked ? 'var(--primary)' : 'var(--card-border)'}`,
                    background: isChecked ? 'var(--primary-glow)' : 'var(--bg-subtle)',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ paddingTop: 2 }}>
                    {isChecked ? <CheckSquare size={16} color="var(--primary)" /> : <Square size={16} color="var(--text-muted)" />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                      <span className={`req-bldg-badge ${item.building === 'ORH' ? 'orh' : 'ogh'}`}>
                        <Building size={11} style={{ marginRight: 3, verticalAlign: 'middle' }} />
                        {item.building} Room {item.roomId}
                      </span>
                      <strong style={{ fontSize: '0.9rem' }}>{item.booking.name || 'Unnamed'}</strong>
                      {item.overlapsDates && (
                        <span className="req-pill booked" style={{ fontSize: '0.68rem' }}>Dates Overlap</span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <CalendarDays size={12} />
                        {formatShortDT(item.booking.checkIn)} &rarr; {formatShortDT(item.booking.checkOut)}
                      </span>
                      {item.booking.reference && <span>Ref: {item.booking.reference}</span>}
                      {item.booking.category && <span>{item.booking.category}</span>}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--card-border)' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={selectedKeys.length === 0}
            onClick={handleConfirm}
          >
            <Link2 size={15} />
            <span>Confirm Match ({selectedKeys.length}) &amp; Mark Booked</span>
          </button>
        </div>
      </div>
    </div>
  );
}
