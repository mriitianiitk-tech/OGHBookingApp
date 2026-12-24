import React, { useState, useEffect, useRef } from 'react';
import RoomCard from './RoomCard';
import { 
  Building, 
  Sparkles, 
  CalendarRange, 
  Search, 
  Users, 
  FileSpreadsheet,
  SlidersHorizontal,
  ChevronDown,
  Wrench,
  X,
  Building2,
  CalendarClock,
  ArrowLeftRight
} from 'lucide-react';

export default function RoomGrid({
  rooms = [],
  buildings = ['OGH', 'ORH'],
  currentBuilding = 'OGH',
  cardSettings = {},
  onUpdateCardSettings,
  onSwitchBuilding,
  onOpenBookingModal,
  onOpenAllotmentModal,
  onOpenMultiBookModal,
  onOpenSearchModal,
  onOpenTimelineModal,
  onOpenReportsModal,
  onOpenRoomManagerModal,
  onOpenBatchReassignModal
}) {
  const [displayPreference, setDisplayPreference] = useState('name');
  const [filterType, setFilterType] = useState('all');
  const [poolFilter, setPoolFilter] = useState('all'); // 'all' | 'offline' | 'pravas'
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [toolsOpen, setToolsOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const [snapshotTime, setSnapshotTime] = useState(''); // '' = Live Now, else 'YYYY-MM-DDTHH:mm'
  const [searchOpen, setSearchOpen] = useState(false);

  const toolsRef = useRef(null);
  const filterRef = useRef(null);
  const snapshotRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (toolsRef.current && !toolsRef.current.contains(e.target)) {
        setToolsOpen(false);
      }
      if (filterRef.current && !filterRef.current.contains(e.target)) {
        setFilterOpen(false);
      }
      if (snapshotRef.current && !snapshotRef.current.contains(e.target)) {
        setSnapshotOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) +
    (filterType !== 'all' ? 1 : 0) +
    (poolFilter !== 'all' ? 1 : 0) +
    (displayPreference !== 'name' ? 1 : 0);

  const parsedSnapshot = snapshotTime ? new Date(snapshotTime) : null;
  const isSnapshotActive = Boolean(parsedSnapshot && !isNaN(parsedSnapshot.getTime()));
  const now = isSnapshotActive ? parsedSnapshot : new Date();

  const formatSnapshotChip = (dt) => {
    const d = String(dt.getDate()).padStart(2, '0');
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    return `${d}/${m} ${hh}:${mm}`;
  };

  const formatSnapshotFull = (dt) => {
    return dt.toLocaleString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
  };

  const toLocalInputString = (dt) => {
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${d}T${hh}:${mm}`;
  };

  const applyPresetOffset = (daysOffset, fixedHour = null) => {
    const base = new Date();
    base.setDate(base.getDate() + daysOffset);
    if (fixedHour !== null) {
      base.setHours(fixedHour, 0, 0, 0);
    }
    setSnapshotTime(toLocalInputString(base));
  };

  const visibleRooms = rooms.filter(r => !r.hiddenInMatrix);
  const buildingRooms = visibleRooms.filter(r => r.building === currentBuilding);

  // Compute live room status counts for current building
  let vacantCount = 0;
  let occupiedCount = 0;
  let upcoming24hCount = 0;
  let blockedCount = 0;
  let reservedCount = 0;

  buildingRooms.forEach(room => {
    const activeBooking = (room.bookings || []).find(b => {
      const bIn = new Date(b.checkIn);
      const bOut = new Date(b.checkOut);
      return bIn <= now && bOut >= now;
    });

    // Upcoming in next 24 hours (including currently occupied rooms)
    const hasUpcoming = (room.bookings || []).some(b => {
      const bIn = new Date(b.checkIn);
      const diffMs = bIn.getTime() - now.getTime();
      return diffMs > 0 && diffMs <= 24 * 60 * 60 * 1000;
    });
    if (hasUpcoming) {
      upcoming24hCount++;
    }

    if (activeBooking) {
      if (activeBooking.category === 'Maintenance') {
        blockedCount++;
      } else if (activeBooking.category === 'Reserved') {
        reservedCount++;
      } else {
        occupiedCount++;
      }
    } else if (!hasUpcoming) {
      vacantCount++;
    }
  });

  // Filter rooms based on type, status pill, and search query
  const filteredRooms = buildingRooms.filter(room => {
    // 1. Room Type / Tag Filter
    const roomTags = Array.isArray(room.tags) ? room.tags.map(t => t.toLowerCase()) : [];
    if (filterType === 'vip' && !(room.type || '').includes('VIP') && !roomTags.includes('vip') && !roomTags.includes('vvip')) return false;
    if (filterType === 'guest' && (room.type || '').toLowerCase() !== 'guest' && !roomTags.includes('guest')) return false;
    if (filterType === '4bedded' && !(room.type || '').includes('4-Bedded') && !roomTags.includes('4-bedded')) return false;
    if (filterType === 'ground' && room.floor !== 'Ground') return false;

    // 1b. Pool Filter (All / Offline / PRAVAS Online)
    if (poolFilter !== 'all') {
      const isPravasRoom = String(room.note || '').toUpperCase().includes('PRAVAS');
      if (poolFilter === 'pravas' && !isPravasRoom) return false;
      if (poolFilter === 'offline' && isPravasRoom) return false;
    }

    // 2. Status Pill Filter (vacant / occupied / upcoming / blocked)
    if (statusFilter !== 'all') {
      const activeBooking = (room.bookings || []).find(b => {
        const bIn = new Date(b.checkIn);
        const bOut = new Date(b.checkOut);
        return bIn <= now && bOut >= now;
      });

      if (statusFilter === 'occupied') {
        if (!activeBooking || activeBooking.category === 'Maintenance' || activeBooking.category === 'Reserved') return false;
      } else if (statusFilter === 'reserved') {
        if (!activeBooking || activeBooking.category !== 'Reserved') return false;
      } else if (statusFilter === 'blocked') {
        if (!activeBooking || activeBooking.category !== 'Maintenance') return false;
      } else if (statusFilter === 'upcoming') {
        // Show any room that has an upcoming booking arriving in next 24h (including occupied)
        const hasUpcoming = (room.bookings || []).some(b => {
          const bIn = new Date(b.checkIn);
          const diffMs = bIn.getTime() - now.getTime();
          return diffMs > 0 && diffMs <= 24 * 60 * 60 * 1000;
        });
        if (!hasUpcoming) return false;
      } else if (statusFilter === 'vacant') {
        if (activeBooking) return false;
        const hasUpcoming = (room.bookings || []).some(b => {
          const bIn = new Date(b.checkIn);
          const diffMs = bIn.getTime() - now.getTime();
          return diffMs > 0 && diffMs <= 24 * 60 * 60 * 1000;
        });
        if (hasUpcoming) return false;
      }
    }

    // 3. Search Query Filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchId = room.id.toLowerCase().includes(q);
      const matchType = room.type.toLowerCase().includes(q);
      const matchOccupant = (room.bookings || []).some(b => 
        (b.name && b.name.toLowerCase().includes(q)) ||
        (b.reference && b.reference.toLowerCase().includes(q)) ||
        (b.place && b.place.toLowerCase().includes(q))
      );
      if (!matchId && !matchType && !matchOccupant) return false;
    }

    return true;
  });

  const isPravasRoom = (room) => String(room.note || '').toUpperCase().includes('PRAVAS');
  const offlineRooms = filteredRooms.filter(r => !isPravasRoom(r));
  const pravasRooms = filteredRooms.filter(r => isPravasRoom(r));
  const showPoolDivider = offlineRooms.length > 0 && pravasRooms.length > 0;

  return (
    <div className="room-grid-wrapper">
      {/* Row 2 (Single Compact Row): Building Switcher + Tools Dropdown + Filter Dropdown + Search Toggle */}
      <div className="clean-top-bar single-row-bar">
        {/* Dynamic Building / Rest House Switcher */}
        {buildings.length <= 2 ? (
          <div className="segmented-tabs compact-tabs">
            {buildings.map(b => (
              <button 
                key={b}
                className={`segmented-tab ${currentBuilding === b ? 'active' : ''}`}
                onClick={() => onSwitchBuilding(b)}
              >
                <Building size={14} />
                <span>{b} <span className="tab-count">({visibleRooms.filter(r => r.building === b).length})</span></span>
              </button>
            ))}
          </div>
        ) : (
          <select
            className="custom-select-compact"
            style={{ fontWeight: 700, maxWidth: '175px' }}
            value={currentBuilding}
            onChange={(e) => onSwitchBuilding(e.target.value)}
            title="Select Rest House / Location"
          >
            {buildings.map(b => (
              <option key={b} value={b}>
                {b} ({visibleRooms.filter(r => r.building === b).length})
              </option>
            ))}
          </select>
        )}

        {/* Right Controls: Tools Dropdown, Filter Dropdown, Search Toggle */}
        <div className="compact-controls-group">
          {/* Tools Dropdown */}
          <div className="dropdown-anchor" ref={toolsRef}>
            <button
              type="button"
              className={`btn btn-primary btn-sm ${toolsOpen ? 'active' : ''}`}
              onClick={() => { setToolsOpen(prev => !prev); setFilterOpen(false); setSnapshotOpen(false); }}
            >
              <Wrench size={14} />
              <span>Tools</span>
              <ChevronDown size={13} />
            </button>

            {toolsOpen && (
              <div className="dropdown-popover right">
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => { onOpenAllotmentModal(); setToolsOpen(false); }}
                >
                  <Sparkles size={14} color="#7c3aed" />
                  <span>Auto-Allot</span>
                </button>
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => { onOpenMultiBookModal(); setToolsOpen(false); }}
                >
                  <Users size={14} color="var(--primary)" />
                  <span>Multi-Room</span>
                </button>
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => { onOpenSearchModal(); setToolsOpen(false); }}
                >
                  <Search size={14} />
                  <span>Vacancy Search</span>
                </button>
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => { onOpenTimelineModal(); setToolsOpen(false); }}
                >
                  <CalendarRange size={14} />
                  <span>Timeline</span>
                </button>
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => { onOpenReportsModal(); setToolsOpen(false); }}
                >
                  <FileSpreadsheet size={14} />
                  <span>Reports</span>
                </button>
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => { onOpenBatchReassignModal(); setToolsOpen(false); }}
                >
                  <ArrowLeftRight size={14} color="#0284c7" />
                  <span>Batch Reassign Rooms</span>
                </button>
                <div className="dropdown-divider" />
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => { onOpenRoomManagerModal(); setToolsOpen(false); }}
                >
                  <Building2 size={14} color="var(--primary)" />
                  <span>Room Manager</span>
                </button>
              </div>
            )}
          </div>

          {/* Filter Dropdown */}
          <div className="dropdown-anchor" ref={filterRef}>
            <button
              type="button"
              className={`btn btn-secondary btn-sm ${activeFilterCount > 0 ? 'filter-active-btn' : ''}`}
              onClick={() => { setFilterOpen(prev => !prev); setToolsOpen(false); setSnapshotOpen(false); }}
            >
              <SlidersHorizontal size={14} />
              <span>Filter</span>
              {activeFilterCount > 0 && (
                <span className="filter-count-dot">{activeFilterCount}</span>
              )}
              <ChevronDown size={13} />
            </button>

            {filterOpen && (
              <div className="dropdown-popover right filter-popover">
                <div className="filter-popover-section">
                  <div className="filter-popover-label">Status</div>
                  <div className="filter-chips-wrap">
                    <button
                      type="button"
                      className={`filter-mini-chip ${statusFilter === 'all' ? 'active' : ''}`}
                      onClick={() => setStatusFilter('all')}
                    >
                      All ({buildingRooms.length})
                    </button>
                    <button
                      type="button"
                      className={`filter-mini-chip vacant ${statusFilter === 'vacant' ? 'active' : ''}`}
                      onClick={() => setStatusFilter(statusFilter === 'vacant' ? 'all' : 'vacant')}
                    >
                      Vacant ({vacantCount})
                    </button>
                    <button
                      type="button"
                      className={`filter-mini-chip occupied ${statusFilter === 'occupied' ? 'active' : ''}`}
                      onClick={() => setStatusFilter(statusFilter === 'occupied' ? 'all' : 'occupied')}
                    >
                      Occupied ({occupiedCount})
                    </button>
                    <button
                      type="button"
                      className={`filter-mini-chip upcoming ${statusFilter === 'upcoming' ? 'active' : ''}`}
                      onClick={() => setStatusFilter(statusFilter === 'upcoming' ? 'all' : 'upcoming')}
                    >
                      In 24h ({upcoming24hCount})
                    </button>
                    {reservedCount > 0 && (
                      <button
                        type="button"
                        className={`filter-mini-chip reserved ${statusFilter === 'reserved' ? 'active' : ''}`}
                        onClick={() => setStatusFilter(statusFilter === 'reserved' ? 'all' : 'reserved')}
                      >
                        Reserved ({reservedCount})
                      </button>
                    )}
                    {blockedCount > 0 && (
                      <button
                        type="button"
                        className={`filter-mini-chip ${statusFilter === 'blocked' ? 'active' : ''}`}
                        onClick={() => setStatusFilter(statusFilter === 'blocked' ? 'all' : 'blocked')}
                      >
                        Maint ({blockedCount})
                      </button>
                    )}
                  </div>
                </div>

                <div className="filter-popover-section">
                  <div className="filter-popover-label">Room Pool</div>
                  <div className="filter-chips-wrap">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'offline', label: 'Offline' },
                      { id: 'pravas', label: 'PRAVAS Online' }
                    ].map(p => (
                      <button
                        key={p.id}
                        type="button"
                        className={`filter-mini-chip ${poolFilter === p.id ? 'active' : ''}`}
                        onClick={() => setPoolFilter(p.id)}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="filter-popover-section">
                  <div className="filter-popover-label">Room Type</div>
                  <select
                    className="form-select"
                    style={{ padding: '6px 10px', fontSize: '0.82rem' }}
                    value={filterType}
                    onChange={(e) => setFilterType(e.target.value)}
                  >
                    <option value="all">All Types</option>
                    <option value="vip">VIP / VVIP</option>
                    <option value="guest">Guest</option>
                    <option value="4bedded">4-Bedded</option>
                    <option value="ground">Ground Floor</option>
                  </select>
                </div>

                <div className="filter-popover-section">
                  <div className="filter-popover-label">Card Display</div>
                  <select
                    className="form-select"
                    style={{ padding: '6px 10px', fontSize: '0.82rem' }}
                    value={displayPreference}
                    onChange={(e) => setDisplayPreference(e.target.value)}
                  >
                    <option value="name">Guest Name</option>
                    <option value="ref">Reference</option>
                  </select>
                  {onUpdateCardSettings && (
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        marginTop: 4,
                        cursor: 'pointer'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={cardSettings.showNote !== false}
                        onChange={(e) =>
                          onUpdateCardSettings({ ...cardSettings, showNote: e.target.checked })
                        }
                      />
                      <span>Show Room Note</span>
                    </label>
                  )}
                </div>

                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ width: '100%', marginTop: 4 }}
                    onClick={() => {
                      setStatusFilter('all');
                      setFilterType('all');
                      setPoolFilter('all');
                      setDisplayPreference('name');
                    }}
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Date/Time Vacancy Snapshot Picker */}
          <div className="dropdown-anchor" ref={snapshotRef}>
            <button
              type="button"
              className={`btn btn-sm ${isSnapshotActive ? 'btn-accent' : 'btn-secondary'}`}
              onClick={() => { setSnapshotOpen(prev => !prev); setToolsOpen(false); setFilterOpen(false); }}
              title="View room vacancy snapshot at any future date & time"
            >
              <CalendarClock size={14} />
              <span>{isSnapshotActive ? formatSnapshotChip(now) : 'Live'}</span>
              <ChevronDown size={13} />
            </button>

            {snapshotOpen && (
              <div className="dropdown-popover right filter-popover">
                <div className="filter-popover-section">
                  <div className="filter-popover-label">Vacancy Snapshot Date &amp; Time</div>
                  <input
                    type="datetime-local"
                    className="form-input"
                    style={{ padding: '6px 8px', fontSize: '0.82rem' }}
                    value={snapshotTime || toLocalInputString(new Date())}
                    onChange={(e) => setSnapshotTime(e.target.value)}
                  />
                </div>

                <div className="filter-popover-section">
                  <div className="filter-popover-label">Quick Presets</div>
                  <div className="filter-chips-wrap">
                    <button
                      type="button"
                      className={`filter-mini-chip ${!isSnapshotActive ? 'active' : ''}`}
                      onClick={() => { setSnapshotTime(''); setSnapshotOpen(false); }}
                    >
                      Live Now
                    </button>
                    <button
                      type="button"
                      className="filter-mini-chip"
                      onClick={() => applyPresetOffset(0, 18)}
                    >
                      Today 18:00
                    </button>
                    <button
                      type="button"
                      className="filter-mini-chip"
                      onClick={() => applyPresetOffset(1, 10)}
                    >
                      +1 Day 10:00
                    </button>
                    <button
                      type="button"
                      className="filter-mini-chip"
                      onClick={() => applyPresetOffset(2, 14)}
                    >
                      +2 Days 14:00
                    </button>
                    <button
                      type="button"
                      className="filter-mini-chip"
                      onClick={() => applyPresetOffset(3, 14)}
                    >
                      +3 Days 14:00
                    </button>
                  </div>
                </div>

                {isSnapshotActive && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ width: '100%' }}
                    onClick={() => { setSnapshotTime(''); setSnapshotOpen(false); }}
                  >
                    Reset to Live Now
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Search Toggle Button */}
          <button
            type="button"
            className={`btn btn-sm btn-icon-only ${searchOpen || searchQuery ? 'btn-accent' : 'btn-secondary'}`}
            onClick={() => setSearchOpen(prev => !prev)}
            title="Search room or guest"
          >
            <Search size={14} />
          </button>
        </div>
      </div>

      {/* Expandable Search Input (only shown when Search button is toggled) */}
      {(searchOpen || searchQuery) && (
        <div className="expandable-search-row">
          <div className="search-pill-box" style={{ width: '100%' }}>
            <Search size={14} className="search-pill-icon" />
            <input
              type="text"
              className="search-pill-input"
              placeholder="Search room, guest, reference..."
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery ? (
              <button
                type="button"
                className="search-pill-clear"
                onClick={() => setSearchQuery('')}
                title="Clear search"
              >
                <X size={13} />
              </button>
            ) : (
              <button
                type="button"
                className="search-pill-clear"
                onClick={() => setSearchOpen(false)}
                title="Close search"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Active Future Snapshot Banner */}
      {isSnapshotActive && (
        <div className="snapshot-active-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <CalendarClock size={15} />
            <span>
              Viewing vacancy snapshot for <strong>{formatSnapshotFull(now)}</strong>
              {' '}— Vacant: <strong>{vacantCount}</strong>, Occupied: <strong>{occupiedCount}</strong>, In 24h: <strong>{upcoming24hCount}</strong>
            </span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setSnapshotTime('')}
          >
            Back to Live Now
          </button>
        </div>
      )}

      {/* Compact Room Grid */}
      {showPoolDivider ? (
        <>
          <div className="room-pool-divider">
            <span>Offline Rooms ({offlineRooms.length})</span>
          </div>
          <div className="room-grid-compact">
            {offlineRooms.map(room => (
              <RoomCard
                key={`${room.building}_${room.id}`}
                room={room}
                referenceTime={now}
                displayPreference={displayPreference}
                cardSettings={cardSettings}
                onClick={onOpenBookingModal}
              />
            ))}
          </div>

          <div className="room-pool-divider pravas">
            <span>PRAVAS Online Rooms ({pravasRooms.length})</span>
          </div>
          <div className="room-grid-compact">
            {pravasRooms.map(room => (
              <RoomCard
                key={`${room.building}_${room.id}`}
                room={room}
                referenceTime={now}
                displayPreference={displayPreference}
                cardSettings={cardSettings}
                onClick={onOpenBookingModal}
              />
            ))}
          </div>
        </>
      ) : (
        <div className="room-grid-compact">
          {filteredRooms.map(room => (
            <RoomCard
              key={`${room.building}_${room.id}`}
              room={room}
              referenceTime={now}
              displayPreference={displayPreference}
              cardSettings={cardSettings}
              onClick={onOpenBookingModal}
            />
          ))}
        </div>
      )}

      {filteredRooms.length === 0 && (
        <div className="empty-rooms-state">
          {buildingRooms.length === 0 ? (
            <>
              <div>No rooms configured yet for <strong>{currentBuilding}</strong>.</div>
              {onOpenRoomManagerModal && (
                <button
                  className="btn btn-primary btn-sm"
                  style={{ marginTop: 10 }}
                  onClick={onOpenRoomManagerModal}
                >
                  <Building2 size={14} />
                  <span>Add Rooms in Room Manager</span>
                </button>
              )}
            </>
          ) : (
            <>
              No rooms match the selected criteria.
              {statusFilter !== 'all' && (
                <button 
                  className="btn btn-secondary btn-sm" 
                  style={{ display: 'inline-block', marginLeft: 10 }}
                  onClick={() => { setStatusFilter('all'); setFilterType('all'); setSearchQuery(''); }}
                >
                  Reset Filters
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
