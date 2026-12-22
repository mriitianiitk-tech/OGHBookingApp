import React, { useState, useRef, useEffect } from 'react';
import { 
  X, 
  ChevronLeft, 
  ChevronRight, 
  Printer, 
  Calendar, 
  ZoomIn, 
  ZoomOut, 
  User, 
  Clock, 
  Phone, 
  MapPin, 
  ShieldCheck,
  BarChart3,
  Layers,
  ArrowLeftRight,
  Undo2,
  Save,
  AlertTriangle,
  Lock
} from 'lucide-react';
import { formatDateDDMMYYYY, formatDateTimeDDMMYYYY } from '../utils/dateUtils';
import { parseRemarksDetails } from '../services/requestsService';
import { computeStagedRoomState, detectStagedConflicts } from './BatchReassignModal';

const ZOOM_PRESETS = [3, 5, 7, 14, 21];

export default function TimelineView({
  isOpen,
  onClose,
  rooms = [],
  requests = [],
  currentBuilding = 'OGH',
  onSelectBooking,
  onApplyBatchMoves
}) {
  const [timelineMode, setTimelineMode] = useState('rooms'); // 'rooms' | 'cumulative'
  const [selectedSegment, setSelectedSegment] = useState(null);
  const [batchMoveMode, setBatchMoveMode] = useState(false);
  const [moveScope, setMoveScope] = useState('building'); // 'building' | 'all'
  const [pendingMoves, setPendingMoves] = useState({});
  const [moveHistory, setMoveHistory] = useState([]);
  const [draggedItem, setDraggedItem] = useState(null);
  const [selectedTapItem, setSelectedTapItem] = useState(null);
  const [dropTargetKey, setDropTargetKey] = useState('');
  const [allowOverlap, setAllowOverlap] = useState(false);
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });

  // Default Zoom View: 5 Days (4-5 days)
  const [daysCount, setDaysCount] = useState(5);

  // Rich Tooltip State
  const [activeTooltip, setActiveTooltip] = useState(null);

  if (!isOpen) return null;

  const buildingRooms = rooms.filter(r => {
    if (r.hiddenInMatrix) return false;
    if (batchMoveMode && moveScope === 'all') return true;
    return r.building === currentBuilding;
  });
  const totalCapacity = Math.max(rooms.filter(r => r.building === currentBuilding && !r.hiddenInMatrix).length, 1);

  const stagedMap = computeStagedRoomState(rooms, pendingMoves);
  const { conflicts, conflictingIds } = detectStagedConflicts(stagedMap);
  const moveList = Object.values(pendingMoves);

  const stageMove = (item, toBuilding, toRoomId) => {
    if (!item || item.booking.source === 'PRAVAS') return;
    if (item.curBuilding === toBuilding && item.curRoomId === toRoomId) {
      setSelectedTapItem(null);
      return;
    }
    setMoveHistory(prev => [...prev, pendingMoves]);
    setPendingMoves(prev => {
      const next = { ...prev };
      if (toBuilding === item.origBuilding && toRoomId === item.origRoomId) {
        delete next[item.booking.id];
      } else {
        next[item.booking.id] = {
          bookingId: item.booking.id,
          booking: item.booking,
          fromBuilding: item.origBuilding,
          fromRoomId: item.origRoomId,
          toBuilding,
          toRoomId
        };
      }
      return next;
    });
    setSelectedTapItem(null);
    setDraggedItem(null);
    setDropTargetKey('');
  };

  const handleSwapPair = (a, b) => {
    if (a.booking.source === 'PRAVAS' || b.booking.source === 'PRAVAS') return;
    setMoveHistory(prev => [...prev, pendingMoves]);
    setPendingMoves(prev => {
      const next = { ...prev };
      if (b.origBuilding === a.origBuilding && b.origRoomId === a.origRoomId) {
        delete next[a.booking.id];
      } else {
        next[a.booking.id] = {
          bookingId: a.booking.id,
          booking: a.booking,
          fromBuilding: a.origBuilding,
          fromRoomId: a.origRoomId,
          toBuilding: b.origBuilding,
          toRoomId: b.origRoomId
        };
      }
      if (a.origBuilding === b.origBuilding && a.origRoomId === b.origRoomId) {
        delete next[b.booking.id];
      } else {
        next[b.booking.id] = {
          bookingId: b.booking.id,
          booking: b.booking,
          fromBuilding: b.origBuilding,
          fromRoomId: b.origRoomId,
          toBuilding: a.origBuilding,
          toRoomId: a.origRoomId
        };
      }
      return next;
    });
  };

  // Generate array of visible dates BEFORE buildCumulativeSegments uses timelineStartMs / timelineEndMs
  const dates = [];
  for (let i = 0; i < daysCount; i++) {
    const d = new Date(startDate.getTime() + i * 86400000);
    dates.push(d);
  }

  const timelineStartMs = startDate.getTime();
  const timelineEndMs = timelineStartMs + daysCount * 86400000;
  const totalTimelineDuration = daysCount * 86400000;

  const buildCumulativeSegments = () => {
    const boundaries = new Set([timelineStartMs, timelineEndMs]);

    const activeBookings = [];
    buildingRooms.forEach(r => {
      (r.bookings || []).forEach(b => {
        const s = new Date(b.checkIn).getTime();
        const e = new Date(b.checkOut).getTime();
        if (isNaN(s) || isNaN(e) || e <= timelineStartMs || s >= timelineEndMs) return;
        const cs = Math.max(timelineStartMs, s);
        const ce = Math.min(timelineEndMs, e);
        if (cs < ce) {
          boundaries.add(cs);
          boundaries.add(ce);
          activeBookings.push({ start: cs, end: ce });
        }
      });
    });

    const pendingReqs = [];
    requests.forEach(req => {
      if ((req.building || 'OGH') !== currentBuilding) return;
      const st = String(req.status || '').toLowerCase();
      if (st === 'booked' || st === 'allotted' || st === 'refused' || st === 'cancelled') return;
      if (!req.dateFromISO || !req.dateToISO) return;

      const parsed = parseRemarksDetails(req.remarks);
      const inTime = parsed.detectedCheckIn ? parsed.checkInTime : '00:00';
      const outTime = parsed.detectedCheckOut ? parsed.checkOutTime : '23:59';
      const s = new Date(`${req.dateFromISO}T${inTime}:00`).getTime();
      const e = new Date(`${req.dateToISO}T${outTime}:00`).getTime();
      if (isNaN(s) || isNaN(e) || e <= timelineStartMs || s >= timelineEndMs) return;
      const cs = Math.max(timelineStartMs, s);
      const ce = Math.min(timelineEndMs, e);
      if (cs < ce) {
        boundaries.add(cs);
        boundaries.add(ce);
        pendingReqs.push({ start: cs, end: ce, roomsAsked: Number(req.roomsAsked) || 1 });
      }
    });

    const sorted = Array.from(boundaries).sort((a, b) => a - b);
    const rawSegments = [];
    for (let i = 0; i < sorted.length - 1; i++) {
      const segStart = sorted[i];
      const segEnd = sorted[i + 1];
      if (segEnd - segStart < 60000) continue;
      const mid = (segStart + segEnd) / 2;

      const bookedCount = activeBookings.filter(b => b.start <= mid && b.end >= mid).length;
      const reqRoomsCount = pendingReqs
        .filter(r => r.start <= mid && r.end >= mid)
        .reduce((sum, r) => sum + r.roomsAsked, 0);

      rawSegments.push({
        start: segStart,
        end: segEnd,
        bookedCount,
        reqRoomsCount,
        totalDemand: bookedCount + reqRoomsCount
      });
    }

    const merged = [];
    rawSegments.forEach(seg => {
      const prev = merged[merged.length - 1];
      if (prev && prev.bookedCount === seg.bookedCount && prev.reqRoomsCount === seg.reqRoomsCount) {
        prev.end = seg.end;
      } else {
        merged.push({ ...seg });
      }
    });
    return merged;
  };

  const getIntensityColor = (count) => {
    const ratio = count / totalCapacity;
    if (count === 0) return '#10b981';
    if (ratio >= 1) return '#dc2626';
    if (ratio >= 0.75) return '#ea580c';
    if (ratio >= 0.5) return '#d97706';
    return '#0284c7';
  };

  const cumulativeSegments = timelineMode === 'cumulative' ? buildCumulativeSegments() : [];
  const highDemandSegments = cumulativeSegments.filter(
    s => s.totalDemand > 0 && (s.totalDemand / totalCapacity >= 0.75 || s.totalDemand >= totalCapacity)
  );

  // Navigation handlers
  const handlePrev = () => {
    const shiftDays = Math.max(1, daysCount - 1);
    setStartDate(new Date(startDate.getTime() - shiftDays * 86400000));
  };

  const handleNext = () => {
    const shiftDays = Math.max(1, daysCount - 1);
    setStartDate(new Date(startDate.getTime() + shiftDays * 86400000));
  };

  const handleToday = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    setStartDate(d);
  };

  // Zoom handlers
  const handleZoomIn = () => {
    const currentIdx = ZOOM_PRESETS.indexOf(daysCount);
    if (currentIdx > 0) {
      setDaysCount(ZOOM_PRESETS[currentIdx - 1]);
    } else if (daysCount > 3) {
      setDaysCount(3);
    }
  };

  const handleZoomOut = () => {
    const currentIdx = ZOOM_PRESETS.indexOf(daysCount);
    if (currentIdx >= 0 && currentIdx < ZOOM_PRESETS.length - 1) {
      setDaysCount(ZOOM_PRESETS[currentIdx + 1]);
    } else if (daysCount < 21) {
      setDaysCount(14);
    }
  };

  const getCategoryColor = (cat) => {
    switch (cat) {
      case 'On Duty':
      case 'Official':
        return 'var(--cat-duty)';
      case 'Private':
        return 'var(--cat-private)';
      case 'Private PSU':
        return '#0d9488';
      case 'Reserved':
        return '#6366f1';
      case 'Guest':
        return 'var(--cat-guest)';
      case 'Maintenance':
        return 'var(--cat-maint)';
      default:
        return 'var(--booked)';
    }
  };

  // Calculate day column width dynamically based on zoom
  const dayColMinWidth = daysCount <= 3 ? 240 : daysCount <= 5 ? 180 : daysCount <= 7 ? 130 : 80;
  const totalTrackMinWidth = Math.max(880, daysCount * dayColMinWidth);

  const now = new Date();

  // Tooltip mouse handlers
  const handleBarMouseEnter = (e, booking, room) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setActiveTooltip({
      booking,
      room,
      x: rect.left + rect.width / 2,
      y: rect.top - 8
    });
  };

  const handleBarMouseMove = (e) => {
    if (activeTooltip) {
      setActiveTooltip(prev => prev ? {
        ...prev,
        x: e.clientX,
        y: e.clientY - 12
      } : null);
    }
  };

  const handleBarMouseLeave = () => {
    setActiveTooltip(null);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container xlarge" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-header">
          <h2>
            <Calendar size={20} />
            <span>{currentBuilding} Timeline ({daysCount}-Day Horizon)</span>
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div className="segmented-tabs compact-tabs">
              <button
                type="button"
                className={`segmented-tab ${timelineMode === 'rooms' ? 'active' : ''}`}
                onClick={() => setTimelineMode('rooms')}
              >
                <Layers size={14} />
                <span>Room Timeline</span>
              </button>
              <button
                type="button"
                className={`segmented-tab ${timelineMode === 'cumulative' ? 'active' : ''}`}
                onClick={() => { setTimelineMode('cumulative'); setBatchMoveMode(false); }}
              >
                <BarChart3 size={14} />
                <span>Cumulative Bookings &amp; Requests</span>
              </button>
            </div>
            {timelineMode === 'rooms' && onApplyBatchMoves && (
              <button
                type="button"
                className={`btn btn-sm ${batchMoveMode ? 'btn-accent' : 'btn-secondary'}`}
                onClick={() => {
                  setBatchMoveMode(prev => !prev);
                  setSelectedTapItem(null);
                }}
              >
                <ArrowLeftRight size={14} />
                <span>{batchMoveMode ? 'Batch Move ON' : 'Batch Move'}</span>
              </button>
            )}
            <button className="btn-close" onClick={onClose}>
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Staged Batch Move Controls Bar */}
        {timelineMode === 'rooms' && batchMoveMode && (
          <div className="batch-staged-bar" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div className="segmented-tabs compact-tabs">
                  <button
                    type="button"
                    className={`segmented-tab ${moveScope === 'building' ? 'active' : ''}`}
                    onClick={() => setMoveScope('building')}
                  >
                    Within {currentBuilding}
                  </button>
                  <button
                    type="button"
                    className={`segmented-tab ${moveScope === 'all' ? 'active' : ''}`}
                    onClick={() => setMoveScope('all')}
                  >
                    All Buildings
                  </button>
                </div>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  Drag bar to another row (or tap bar → tap row). PRAVAS bars are locked.
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={moveHistory.length === 0}
                  onClick={() => {
                    const prev = moveHistory[moveHistory.length - 1];
                    setPendingMoves(prev);
                    setMoveHistory(h => h.slice(0, -1));
                  }}
                >
                  <Undo2 size={13} />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={moveList.length === 0}
                  onClick={() => {
                    setPendingMoves({});
                    setMoveHistory([]);
                    setAllowOverlap(false);
                    setSelectedTapItem(null);
                  }}
                >
                  Discard
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={moveList.length === 0 || (conflicts.length > 0 && !allowOverlap)}
                  onClick={() => {
                    onApplyBatchMoves(moveList);
                    setPendingMoves({});
                    setMoveHistory([]);
                    setAllowOverlap(false);
                    setBatchMoveMode(false);
                  }}
                >
                  <Save size={13} />
                  <span>Apply Moves ({moveList.length})</span>
                </button>
              </div>
            </div>

            {selectedTapItem && (
              <div className="batch-tap-banner" style={{ marginTop: 8, marginBottom: 0 }}>
                <span>
                  Selected <strong>{selectedTapItem.booking.name}</strong> ({selectedTapItem.curBuilding}-{selectedTapItem.curRoomId}) — tap any destination room row (or another booking to swap)
                </span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedTapItem(null)}>
                  Cancel
                </button>
              </div>
            )}

            {moveList.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {moveList.map(m => (
                  <span key={m.bookingId} className="batch-move-chip">
                    {m.booking.name}: {m.fromBuilding === m.toBuilding ? `${m.fromRoomId} → ${m.toRoomId}` : `${m.fromBuilding}-${m.fromRoomId} → ${m.toBuilding}-${m.toRoomId}`}
                  </span>
                ))}
              </div>
            )}

            {conflicts.length > 0 && (
              <div className="batch-conflict-box" style={{ marginTop: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#dc2626', marginBottom: 4 }}>
                  <AlertTriangle size={14} />
                  <span>{conflicts.length} Overlap Conflict{conflicts.length > 1 ? 's' : ''}:</span>
                </div>
                {conflicts.map((c, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: '0.78rem', marginTop: 4 }}>
                    <span>
                      <strong>{c.a.curBuilding}-{c.a.curRoomId}:</strong> {c.a.booking.name} overlaps {c.b.booking.name}
                    </span>
                    {c.a.booking.source !== 'PRAVAS' && c.b.booking.source !== 'PRAVAS' && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ padding: '2px 8px', fontSize: '0.72rem' }}
                        onClick={() => handleSwapPair(c.a, c.b)}
                      >
                        <ArrowLeftRight size={12} />
                        <span>Swap Rooms</span>
                      </button>
                    )}
                  </div>
                ))}
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, fontSize: '0.76rem', fontWeight: 700, color: '#dc2626', cursor: 'pointer' }}>
                  <input type="checkbox" checked={allowOverlap} onChange={(e) => setAllowOverlap(e.target.checked)} />
                  <span>Allow intentional overlap (override conflict)</span>
                </label>
              </div>
            )}
          </div>
        )}

        {/* Toolbar: Navigation, Zoom Controls, and Category Legend */}
        <div className="timeline-toolbar-bar">
          {/* Navigation Controls */}
          <div className="timeline-control-group">
            <button className="btn btn-secondary btn-sm" onClick={handlePrev} title="Previous Days">
              <ChevronLeft size={16} />
            </button>
            <button className="btn btn-secondary btn-sm" onClick={handleToday} title="Jump to Today">
              Today
            </button>
            <button className="btn btn-secondary btn-sm" onClick={handleNext} title="Next Days">
              <ChevronRight size={16} />
            </button>
            <span className="timeline-date-range-badge">
              {formatDateDDMMYYYY(startDate)} — {formatDateDDMMYYYY(dates[dates.length - 1])}
            </span>
          </div>

          {/* Zoom In / Zoom Out Controls */}
          <div className="timeline-zoom-group">
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>Zoom:</span>
            <button 
              className="btn btn-secondary btn-sm" 
              onClick={handleZoomIn} 
              disabled={daysCount <= 3}
              title="Zoom In (Fewer days, wider bars)"
            >
              <ZoomIn size={14} />
            </button>
            <button 
              className="btn btn-secondary btn-sm" 
              onClick={handleZoomOut} 
              disabled={daysCount >= 21}
              title="Zoom Out (More days)"
            >
              <ZoomOut size={14} />
            </button>

            {/* Quick Zoom Preset Buttons */}
            <div className="timeline-preset-pills">
              <button 
                className={`preset-pill ${daysCount === 3 ? 'active' : ''}`}
                onClick={() => setDaysCount(3)}
              >
                3D
              </button>
              <button 
                className={`preset-pill ${daysCount === 5 ? 'active' : ''}`}
                onClick={() => setDaysCount(5)}
                title="Default 5-Day View"
              >
                5D (Default)
              </button>
              <button 
                className={`preset-pill ${daysCount === 7 ? 'active' : ''}`}
                onClick={() => setDaysCount(7)}
              >
                7D
              </button>
              <button 
                className={`preset-pill ${daysCount === 14 ? 'active' : ''}`}
                onClick={() => setDaysCount(14)}
              >
                14D
              </button>
            </div>
          </div>

          {/* Category / Intensity Color Legend */}
          {timelineMode === 'rooms' ? (
            <div className="timeline-legend-group">
              <div className="legend-item"><span style={{ background: 'var(--cat-duty)' }} /> Duty</div>
              <div className="legend-item"><span style={{ background: 'var(--cat-private)' }} /> Private</div>
              <div className="legend-item"><span style={{ background: '#0d9488' }} /> Private PSU</div>
              <div className="legend-item"><span style={{ background: 'var(--cat-guest)' }} /> Guest</div>
              <div className="legend-item"><span style={{ background: '#6366f1' }} /> Reserved</div>
              <div className="legend-item"><span style={{ background: 'var(--cat-maint)' }} /> Maint</div>
            </div>
          ) : (
            <div className="timeline-legend-group">
              <div className="legend-item"><span style={{ background: '#10b981' }} /> 0</div>
              <div className="legend-item"><span style={{ background: '#0284c7' }} /> &lt;50%</div>
              <div className="legend-item"><span style={{ background: '#d97706' }} /> 50–74%</div>
              <div className="legend-item"><span style={{ background: '#ea580c' }} /> 75–99%</div>
              <div className="legend-item"><span style={{ background: '#dc2626' }} /> 100%+</div>
            </div>
          )}
        </div>

        {/* Gantt Matrix Chart Container */}
        <div className="timeline-card" style={{ maxHeight: '62vh', overflowY: 'auto' }}>
          <div style={{ minWidth: totalTrackMinWidth }}>
            {/* Header Days Row */}
            <div className="timeline-header-row">
              {dates.map((d, index) => {
                const isToday = d.toDateString() === now.toDateString();
                const dayName = d.toLocaleDateString(undefined, { weekday: 'short' });
                return (
                  <div key={index} className={`timeline-day-header ${isToday ? 'today' : ''}`} style={{ minWidth: dayColMinWidth }}>
                    <div style={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}>{dayName}</div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 800 }}>
                      {d.getDate()} <span style={{ fontSize: '0.72rem', fontWeight: 500 }}>{d.toLocaleString('default', { month: 'short' })}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Room Rows */}
            {timelineMode === 'rooms' ? (
              buildingRooms.map(room => {
                const roomKey = `${room.building}__${room.id}`;
                const roomItems = batchMoveMode
                  ? (stagedMap.get(roomKey) || [])
                  : (room.bookings || []).map(b => ({
                      booking: b,
                      origBuilding: room.building,
                      origRoomId: room.id,
                      curBuilding: room.building,
                      curRoomId: room.id,
                      isMoved: false
                    }));
                const isDropTarget = batchMoveMode && dropTargetKey === roomKey;
                const canTapDrop = batchMoveMode && selectedTapItem && !(selectedTapItem.curBuilding === room.building && selectedTapItem.curRoomId === room.id);

                return (
                  <div
                    key={roomKey}
                    className={`timeline-row ${isDropTarget ? 'is-drop-target' : ''} ${canTapDrop ? 'is-tap-target' : ''}`}
                    onDragOver={(e) => {
                      if (!batchMoveMode) return;
                      e.preventDefault();
                      setDropTargetKey(roomKey);
                    }}
                    onDragLeave={() => {
                      if (dropTargetKey === roomKey) setDropTargetKey('');
                    }}
                    onDrop={(e) => {
                      if (!batchMoveMode) return;
                      e.preventDefault();
                      if (draggedItem) stageMove(draggedItem, room.building, room.id);
                    }}
                    onClick={() => {
                      if (canTapDrop) stageMove(selectedTapItem, room.building, room.id);
                    }}
                  >
                    <div className="timeline-room-label">
                      <span style={{ fontWeight: 800, fontSize: '0.92rem' }}>
                        {moveScope === 'all' && batchMoveMode ? `${room.building} ${room.id}` : `Room ${room.id}`}
                      </span>
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{room.type}</span>
                    </div>

                    <div className="timeline-track" style={{ minWidth: totalTrackMinWidth - 100 }}>
                      {/* Grid Lines for Each Day */}
                      {dates.map((_, idx) => (
                        <div 
                          key={idx} 
                          className="timeline-grid-line" 
                          style={{ left: `${(idx / daysCount) * 100}%` }} 
                        />
                      ))}

                      {/* Booking Blocks */}
                      {roomItems.map(item => {
                        const b = item.booking;
                        const bStart = new Date(b.checkIn).getTime();
                        const bEnd = new Date(b.checkOut).getTime();

                        if (bEnd > timelineStartMs && bStart < timelineEndMs) {
                          const displayStart = Math.max(bStart, timelineStartMs);
                          const displayEnd = Math.min(bEnd, timelineEndMs);

                          const offsetMs = displayStart - timelineStartMs;
                          const durationMs = displayEnd - displayStart;

                          const leftPct = (offsetMs / totalTimelineDuration) * 100;
                          const widthPct = Math.max((durationMs / totalTimelineDuration) * 100, 1.2);
                          const bg = getCategoryColor(b.category);
                          const isPravas = b.source === 'PRAVAS';
                          const isConflict = batchMoveMode && conflictingIds.has(b.id);
                          const isTapSelected = selectedTapItem?.booking?.id === b.id;

                          return (
                            <div 
                              key={b.id} 
                              draggable={batchMoveMode && !isPravas}
                              onDragStart={(e) => {
                                if (!batchMoveMode || isPravas) return;
                                e.stopPropagation();
                                setDraggedItem(item);
                                setSelectedTapItem(null);
                                setActiveTooltip(null);
                              }}
                              onDragEnd={() => {
                                setDraggedItem(null);
                                setDropTargetKey('');
                              }}
                              className={`timeline-bar ${batchMoveMode && isPravas ? 'is-locked' : ''} ${item.isMoved ? 'is-moved' : ''} ${isConflict ? 'is-conflict' : ''} ${isTapSelected ? 'is-selected' : ''}`}
                              style={{
                                left: `${leftPct}%`,
                                width: `${widthPct}%`,
                                background: isConflict ? '#dc2626' : bg,
                                cursor: batchMoveMode ? (isPravas ? 'not-allowed' : 'grab') : 'pointer',
                                outline: isTapSelected ? '2px solid #000' : item.isMoved ? '2px dashed #fff' : 'none'
                              }}
                              onMouseEnter={(e) => handleBarMouseEnter(e, b, room)}
                              onMouseMove={handleBarMouseMove}
                              onMouseLeave={handleBarMouseLeave}
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveTooltip(null);
                                if (batchMoveMode) {
                                  if (isPravas) return;
                                  if (isTapSelected) {
                                    setSelectedTapItem(null);
                                  } else if (selectedTapItem && selectedTapItem.booking.id !== b.id) {
                                    handleSwapPair(selectedTapItem, item);
                                    setSelectedTapItem(null);
                                  } else {
                                    setSelectedTapItem(item);
                                  }
                                } else if (onSelectBooking) {
                                  onSelectBooking(room.id, b);
                                }
                              }}
                            >
                              {isPravas && <Lock size={11} style={{ marginRight: 4, flexShrink: 0 }} />}
                              <span style={{ fontWeight: 700 }}>{b.name || 'Occupied'}</span>
                              {item.isMoved && <span style={{ marginLeft: 5, fontSize: '0.68rem' }}>({item.origRoomId}&rarr;{item.curRoomId})</span>}
                              {!batchMoveMode && b.place && <span style={{ opacity: 0.85, marginLeft: 6, fontSize: '0.72rem' }}>• {b.place}</span>}
                            </div>
                          );
                        }
                        return null;
                      })}
                    </div>
                  </div>
                );
              })
            ) : (
              <div>
                {[
                  { id: 'total', label: 'Total Demand', sub: `Cap: ${totalCapacity}`, getVal: s => s.totalDemand },
                  { id: 'booked', label: 'Booked Rooms', sub: 'Confirmed', getVal: s => s.bookedCount },
                  { id: 'req', label: 'Pending Req.', sub: 'Rooms Asked', getVal: s => s.reqRoomsCount }
                ].map(rowDef => (
                  <div key={rowDef.id} className="timeline-row">
                    <div className="timeline-room-label">
                      <span style={{ fontWeight: 800, fontSize: '0.82rem' }}>{rowDef.label}</span>
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{rowDef.sub}</span>
                    </div>

                    <div className="timeline-track" style={{ minWidth: totalTrackMinWidth - 100, height: 42 }}>
                      {dates.map((_, idx) => (
                        <div
                          key={idx}
                          className="timeline-grid-line"
                          style={{ left: `${(idx / daysCount) * 100}%` }}
                        />
                      ))}

                      {cumulativeSegments.map((seg, idx) => {
                        const leftPct = ((seg.start - timelineStartMs) / totalTimelineDuration) * 100;
                        const widthPct = ((seg.end - seg.start) / totalTimelineDuration) * 100;
                        const val = rowDef.getVal(seg);
                        const bg = getIntensityColor(val);
                        const isSelected = selectedSegment && selectedSegment.start === seg.start && selectedSegment.end === seg.end;

                        return (
                          <div
                            key={idx}
                            onClick={() => setSelectedSegment(seg)}
                            title={`${formatDateTimeDDMMYYYY(new Date(seg.start))} → ${formatDateTimeDDMMYYYY(new Date(seg.end))} | Booked: ${seg.bookedCount}, Pending Req: ${seg.reqRoomsCount}, Total: ${seg.totalDemand}/${totalCapacity}`}
                            style={{
                              position: 'absolute',
                              left: `${leftPct}%`,
                              width: `${widthPct}%`,
                              top: 6,
                              bottom: 6,
                              backgroundColor: bg,
                              color: '#ffffff',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '0.78rem',
                              fontWeight: 800,
                              borderRight: '1px solid rgba(255,255,255,0.35)',
                              cursor: 'pointer',
                              outline: isSelected ? '2px solid var(--text-main)' : 'none',
                              overflow: 'hidden',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {widthPct > 2.2 ? val : ''}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Cumulative Selected Segment Details + High Demand Periods */}
        {timelineMode === 'cumulative' && (
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {selectedSegment && (
              <div style={{
                background: 'var(--primary-glow)',
                border: '1px solid var(--primary)',
                borderRadius: 'var(--radius-sm)',
                padding: '8px 12px',
                fontSize: '0.82rem',
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8
              }}>
                <span>
                  <strong>Selected Period:</strong> {formatDateTimeDDMMYYYY(new Date(selectedSegment.start))} &rarr; {formatDateTimeDDMMYYYY(new Date(selectedSegment.end))}
                </span>
                <span>
                  Booked: <strong>{selectedSegment.bookedCount}</strong> | Pending Req: <strong>{selectedSegment.reqRoomsCount}</strong> | Total: <strong>{selectedSegment.totalDemand} / {totalCapacity}</strong>
                  {selectedSegment.totalDemand > totalCapacity && (
                    <strong style={{ color: '#dc2626', marginLeft: 8 }}>
                      (Shortfall: {selectedSegment.totalDemand - totalCapacity})
                    </strong>
                  )}
                </span>
              </div>
            )}

            <div style={{
              background: 'var(--bg-subtle)',
              border: '1px solid var(--card-border)',
              borderRadius: 'var(--radius-sm)',
              padding: '10px 14px',
              fontSize: '0.82rem'
            }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>
                High Booking &amp; Request Periods (&ge; 75% of {totalCapacity} rooms):
              </div>
              {highDemandSegments.length === 0 ? (
                <div style={{ color: 'var(--text-muted)' }}>
                  No high-demand periods (&ge; 75% capacity) in this {daysCount}-day window.
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {highDemandSegments.map((seg, idx) => (
                    <span
                      key={idx}
                      onClick={() => setSelectedSegment(seg)}
                      style={{
                        cursor: 'pointer',
                        padding: '4px 10px',
                        borderRadius: 'var(--radius-sm)',
                        background: seg.totalDemand >= totalCapacity ? 'rgba(220, 38, 38, 0.14)' : 'rgba(234, 88, 12, 0.14)',
                        border: `1px solid ${seg.totalDemand >= totalCapacity ? 'rgba(220, 38, 38, 0.4)' : 'rgba(234, 88, 12, 0.4)'}`,
                        color: seg.totalDemand >= totalCapacity ? '#dc2626' : '#ea580c',
                        fontWeight: 600
                      }}
                    >
                      {formatDateTimeDDMMYYYY(new Date(seg.start))} &rarr; {formatDateTimeDDMMYYYY(new Date(seg.end))}:{' '}
                      <strong>{seg.totalDemand}/{totalCapacity}</strong> ({seg.bookedCount}B + {seg.reqRoomsCount}R)
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Rich Floating Hover Tooltip */}
        {activeTooltip && (
          <div 
            className="timeline-floating-tooltip"
            style={{
              position: 'fixed',
              left: `${Math.min(window.innerWidth - 300, Math.max(16, activeTooltip.x - 140))}px`,
              top: `${Math.max(10, activeTooltip.y - 170)}px`,
              zIndex: 99999,
              pointerEvents: 'none'
            }}
          >
            <div className="tooltip-header">
              <span className="tooltip-room-title">
                Room {activeTooltip.room.id} ({activeTooltip.room.building}) • {activeTooltip.room.type}
              </span>
              <span className="tooltip-cat-badge" style={{ background: getCategoryColor(activeTooltip.booking.category) }}>
                {activeTooltip.booking.category}
              </span>
            </div>

            <div className="tooltip-guest-name">
              {activeTooltip.booking.name || 'Occupant / Guest'}
            </div>

            {activeTooltip.booking.place && (
              <div className="tooltip-row">
                <span className="tooltip-label">Designation:</span>
                <span className="tooltip-val">{activeTooltip.booking.place}</span>
              </div>
            )}

            {activeTooltip.booking.reference && (
              <div className="tooltip-row">
                <span className="tooltip-label">Guest of (Ref):</span>
                <span className="tooltip-val">{activeTooltip.booking.reference}</span>
              </div>
            )}

            {activeTooltip.booking.mobile && (
              <div className="tooltip-row">
                <span className="tooltip-label">Mobile:</span>
                <span className="tooltip-val">{activeTooltip.booking.mobile}</span>
              </div>
            )}

            <div className="tooltip-dates-block">
              <div>
                <strong>Check-In:</strong> {formatDateTimeDDMMYYYY(activeTooltip.booking.checkIn)}
              </div>
              <div>
                <strong>Check-Out:</strong> {formatDateTimeDDMMYYYY(activeTooltip.booking.checkOut)}
              </div>
            </div>

            <div className="tooltip-click-hint">
              Click bar to manage this room booking
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
