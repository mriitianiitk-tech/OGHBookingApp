import React from 'react';
import { Crown, Wrench, Clock, CalendarClock, UserCheck } from 'lucide-react';

export default function RoomCard({ room, referenceTime, displayPreference, cardSettings = {}, onClick }) {
  const {
    showNote = true,
    showRoomType = true,
    showFloor = true,
    showBeds = true,
    showVipBadge = true,
    showFooter = true
  } = cardSettings;

  const now = referenceTime instanceof Date && !isNaN(referenceTime.getTime()) ? referenceTime : new Date();

  // Find currently active booking
  const activeBooking = (room.bookings || []).find(b => {
    const start = new Date(b.checkIn);
    const end = new Date(b.checkOut);
    return start <= now && end >= now;
  });

  // Find bookings arriving within next 24 hours
  const upcoming24hBookings = (room.bookings || [])
    .filter(b => {
      const start = new Date(b.checkIn);
      const diffMs = start.getTime() - now.getTime();
      return diffMs > 0 && diffMs <= 24 * 60 * 60 * 1000;
    })
    .sort((a, b) => new Date(a.checkIn) - new Date(b.checkIn));

  const nextBooking = upcoming24hBookings[0];

  // Count all future scheduled bookings
  const futureBookingsCount = (room.bookings || []).filter(b => new Date(b.checkIn) > now).length;

  // Status computation:
  // - Occupied: shade of red
  // - Vacant + arrival in 24h: shade of yellow
  // - Vacant: shade of green
  // - Maintenance / Blocked: muted neutral slate
  let status = 'vacant';
  if (activeBooking) {
    if (activeBooking.category === 'Maintenance') status = 'blocked';
    else if (activeBooking.category === 'Reserved') status = 'reserved';
    else status = 'occupied';
  } else if (nextBooking) {
    status = 'upcoming-24h';
  }

  // Format short time/date string (strictly DD/MM/YYYY or DD/MM)
  const formatShortTime = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    const isToday = d.toDateString() === now.toDateString();
    const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (isToday) return `Today ${time}`;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return `${day}/${month} ${time}`;
  };

  // Determine text content for the clean card
  let primaryText = 'Available';
  let secondaryText = `${room.floor || 'Ground'} Floor`;

  if (status === 'occupied') {
    if (displayPreference === 'ref' && activeBooking.reference) {
      primaryText = activeBooking.reference;
      secondaryText = activeBooking.name ? `Guest: ${activeBooking.name}` : (activeBooking.place || 'Occupied');
    } else {
      primaryText = activeBooking.name || 'Occupied';
      secondaryText = activeBooking.place || (activeBooking.reference ? `Ref: ${activeBooking.reference}` : activeBooking.designation || 'On Duty');
    }
  } else if (status === 'upcoming-24h') {
    primaryText = nextBooking.name || 'Reserved';
    secondaryText = `Arr: ${formatShortTime(nextBooking.checkIn)}`;
  } else if (status === 'blocked') {
    primaryText = 'Under Maintenance';
    secondaryText = activeBooking?.name || activeBooking?.purpose || 'Out of order';
  } else if (status === 'reserved') {
    primaryText = activeBooking?.name || 'Reserved (Contingency)';
    secondaryText = 'Contingency Reserve';
  } else {
    // Vacant
    const floorLabel = ['Ground', 'First', 'Second', 'Third'].includes(room.floor)
      ? `${room.floor} Fl`
      : (room.floor || 'Ground Fl');
    primaryText = showRoomType ? (room.type || 'Vacant') : 'Vacant';

    const secondaryParts = [];
    if (showFloor && floorLabel) secondaryParts.push(floorLabel);
    if (showNote && room.note) {
      secondaryParts.push(room.note);
    } else if (showBeds) {
      secondaryParts.push(`${room.beds || 2} Beds`);
    }
    secondaryText = secondaryParts.join(' • ');
  }

  const tags = Array.isArray(room.tags) ? room.tags : [];
  const hasTag = (needle) => tags.some(t => t.toLowerCase() === needle.toLowerCase());
  const isVVIP = room.id === '13' || (room.type || '').includes('VVIP') || hasTag('VVIP');
  const isVIP = ((room.type || '').includes('VIP') || hasTag('VIP')) && !isVVIP;
  const isGuestRoom = (room.type || '').toLowerCase() === 'guest' || hasTag('Guest');
  const isPravasBooking =
    (status === 'occupied' && activeBooking?.source === 'PRAVAS') ||
    (status === 'upcoming-24h' && nextBooking?.source === 'PRAVAS');
  const roomNoteStr = String(room.note || '');
  const isPravasRoom = roomNoteStr.toUpperCase().includes('PRAVAS');
  const pravasPoolType = isPravasRoom
    ? /auto[-\s]?allotment/i.test(roomNoteStr)
      ? 'AA'
      : /\bho\b/i.test(roomNoteStr)
        ? 'HO'
        : null
    : null;

  return (
    <div 
      className={`room-card-compact ${status}`} 
      onClick={() => onClick(room.id)}
      role="button"
      tabIndex={0}
      title={`Room ${room.id} (${room.building}) - Click to manage booking`}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onClick(room.id); }}
    >
      {/* Top Header Row: Room Number & Quick Status / VIP Badges */}
      <div className="card-top-row">
        <div className="room-id-badge">
          <span className={`room-num ${String(room.id || '').length > 3 ? 'long-id' : ''}`}>{room.id}</span>
          {showVipBadge && (
            isVVIP ? (
              <span className="vip-crown-pill vvip" title="VVIP Suite">
                <Crown size={10} /> VVIP
              </span>
            ) : isVIP ? (
              <span className="vip-crown-pill vip" title="VIP Suite">
                <Crown size={10} /> VIP
              </span>
            ) : isGuestRoom ? (
              <span className="vip-crown-pill guest" title="Guest Suite">
                Guest
              </span>
            ) : null
          )}
          {isPravasBooking && (
            <span className="pravas-pill" title="Synced live from PRAVAS sheet (read-only)">
              PRAVAS
            </span>
          )}
          {pravasPoolType && (
            <span
              className={`pravas-pool-pill ${pravasPoolType === 'HO' ? 'ho' : 'aa'}`}
              title={pravasPoolType === 'HO' ? 'PRAVAS HO Quota' : 'PRAVAS Auto Allotment'}
            >
              {pravasPoolType === 'HO' ? 'HO' : 'Auto Allotment'}
            </span>
          )}
        </div>

        <div className="card-status-pill">
          {status === 'occupied' && (
            <span
              className="status-label occupied"
              title={`1 active + ${futureBookingsCount} upcoming booking(s)`}
            >
              {futureBookingsCount > 0 ? `1 + ${futureBookingsCount} Next` : '1 Active'}
            </span>
          )}
          {status === 'upcoming-24h' && (
            <span className="status-label upcoming" title="Check-in arriving within 24 hours">
              <Clock size={10} /> In 24h
            </span>
          )}
          {status === 'vacant' && (
            <span className="status-label vacant">Vacant</span>
          )}
          {status === 'blocked' && (
            <span className="status-label blocked">
              <Wrench size={10} /> Maint
            </span>
          )}
          {status === 'reserved' && (
            <span className="status-label reserved">
              Reserved
            </span>
          )}
        </div>
      </div>

      {/* Main Content Info */}
      <div className="card-body-content">
        <div className="primary-title" title={primaryText}>
          {primaryText}
        </div>
        {secondaryText && (
          <div className="secondary-subtitle" title={secondaryText}>
            {secondaryText}
          </div>
        )}
      </div>

      {/* Bottom Footer Row: Schedule indicators */}
      {showFooter && (
        <div className="card-bottom-row">
          {status === 'occupied' && activeBooking?.checkOut && (
            <span className="footer-checkout" title={`Checkout: ${formatShortTime(activeBooking.checkOut)}`}>
              Out: {formatShortTime(activeBooking.checkOut)}
            </span>
          )}
          {status === 'upcoming-24h' && (
            <span className="footer-upcoming-guest">
              {nextBooking.reference ? `Ref: ${nextBooking.reference}` : 'Confirmed Allotment'}
            </span>
          )}
          {status === 'vacant' && futureBookingsCount > 0 && (
            <span className="footer-future-count">
              <CalendarClock size={10} /> {futureBookingsCount} future
            </span>
          )}
          {status === 'vacant' && futureBookingsCount === 0 && (
            <span className="footer-available-hint">Ready to allot</span>
          )}
          {status === 'blocked' && (
            <span className="footer-checkout">Service hold</span>
          )}
          {status === 'reserved' && activeBooking?.checkOut && (
            <span className="footer-checkout">
              Until: {formatShortTime(activeBooking.checkOut)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
