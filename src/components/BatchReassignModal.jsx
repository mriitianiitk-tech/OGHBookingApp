import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  ArrowLeftRight,
  Lock,
  Undo2,
  Save,
  AlertTriangle,
  Search,
  Check,
  GripVertical
} from 'lucide-react';
import { formatDateTimeDDMMYYYY } from '../utils/dateUtils';

export function computeStagedRoomState(rooms, pendingMoves) {
  // Returns Map<roomKey, Array<{ booking, origBuilding, origRoomId, curBuilding, curRoomId, isMoved }>>
  const map = new Map();
  rooms.forEach(r => {
    map.set(`${r.building}__${r.id}`, []);
  });

  rooms.forEach(r => {
    (r.bookings || []).forEach(b => {
      const move = pendingMoves[b.id];
      const curBuilding = move ? move.toBuilding : r.building;
      const curRoomId = move ? move.toRoomId : r.id;
      const targetKey = `${curBuilding}__${curRoomId}`;
      if (!map.has(targetKey)) map.set(targetKey, []);
      map.get(targetKey).push({
        booking: b,
        origBuilding: r.building,
        origRoomId: r.id,
        curBuilding,
        curRoomId,
        isMoved: Boolean(move && (move.toBuilding !== r.building || move.toRoomId !== r.id))
      });
    });
  });

  return map;
}

export function detectStagedConflicts(stagedMap) {
  const conflicts = [];
  const conflictingIds = new Set();

  stagedMap.forEach((items, roomKey) => {
    for (let i = 0; i < items.length; i++) {
      const a = items[i];
      const aStart = new Date(a.booking.checkIn).getTime();
      const aEnd = new Date(a.booking.checkOut).getTime();
      if (isNaN(aStart) || isNaN(aEnd)) continue;

      for (let j = i + 1; j < items.length; j++) {
        const b = items[j];
        const bStart = new Date(b.booking.checkIn).getTime();
        const bEnd = new Date(b.booking.checkOut).getTime();
        if (isNaN(bStart) || isNaN(bEnd)) continue;

        if (aStart < bEnd && aEnd > bStart) {
          // Only flag if at least one of the two bookings is staged/moved
          if (a.isMoved || b.isMoved) {
            conflicts.push({ roomKey, a, b });
            conflictingIds.add(a.booking.id);
            conflictingIds.add(b.booking.id);
          }
        }
      }
    }
  });

  return { conflicts, conflictingIds };
}

export default function BatchReassignModal({
  isOpen,
  onClose,
  rooms = [],
  currentBuilding = 'OGH',
  onApplyBatchMoves
}) {
  const [scope, setScope] = useState('building'); // 'building' | 'all'
  const [poolFilter, setPoolFilter] = useState('all'); // 'all' | 'offline' | 'pravas'
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingMoves, setPendingMoves] = useState({});
  const [history, setHistory] = useState([]);
  const [draggedItem, setDraggedItem] = useState(null);
  const [selectedTapItem, setSelectedTapItem] = useState(null); // mobile tap-to-move
  const [dropTargetKey, setDropTargetKey] = useState('');
  const [allowOverlap, setAllowOverlap] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setScope('building');
      setPoolFilter('all');
      setSearchQuery('');
      setPendingMoves({});
      setHistory([]);
      setDraggedItem(null);
      setSelectedTapItem(null);
      setDropTargetKey('');
      setAllowOverlap(false);
    }
  }, [isOpen]);

  const nowMs = Date.now();

  const visibleRooms = useMemo(() => {
    return rooms.filter(r => {
      if (r.hiddenInMatrix) return false;
      if (scope === 'building' && r.building !== currentBuilding) return false;
      const isPravasRoom = String(r.note || '').toUpperCase().includes('PRAVAS');
      if (poolFilter === 'offline' && isPravasRoom) return false;
      if (poolFilter === 'pravas' && !isPravasRoom) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchRoom = `${r.building} ${r.id} ${r.type}`.toLowerCase().includes(q);
        const matchBooking = (r.bookings || []).some(b =>
          `${b.name || ''} ${b.reference || ''}`.toLowerCase().includes(q)
        );
        if (!matchRoom && !matchBooking) return false;
      }
      return true;
    });
  }, [rooms, scope, currentBuilding, poolFilter, searchQuery]);

  const stagedMap = useMemo(() => computeStagedRoomState(rooms, pendingMoves), [rooms, pendingMoves]);
  const { conflicts, conflictingIds } = useMemo(() => detectStagedConflicts(stagedMap), [stagedMap]);
  const moveList = Object.values(pendingMoves);

  if (!isOpen) return null;

  const stageMove = (item, toBuilding, toRoomId) => {
    if (!item || item.booking.source === 'PRAVAS') return;
    if (item.curBuilding === toBuilding && item.curRoomId === toRoomId) {
      setSelectedTapItem(null);
      return;
    }

    setHistory(prev => [...prev, pendingMoves]);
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
    setHistory(prev => [...prev, pendingMoves]);
    setPendingMoves(prev => {
      const next = { ...prev };
      // Swap A's original/current slot with B's
      const targetForA = { building: b.origBuilding, roomId: b.origRoomId };
      const targetForB = { building: a.origBuilding, roomId: a.origRoomId };

      if (targetForA.building === a.origBuilding && targetForA.roomId === a.origRoomId) {
        delete next[a.booking.id];
      } else {
        next[a.booking.id] = {
          bookingId: a.booking.id,
          booking: a.booking,
          fromBuilding: a.origBuilding,
          fromRoomId: a.origRoomId,
          toBuilding: targetForA.building,
          toRoomId: targetForA.roomId
        };
      }

      if (targetForB.building === b.origBuilding && targetForB.roomId === b.origRoomId) {
        delete next[b.booking.id];
      } else {
        next[b.booking.id] = {
          bookingId: b.booking.id,
          booking: b.booking,
          fromBuilding: b.origBuilding,
          fromRoomId: b.origRoomId,
          toBuilding: targetForB.building,
          toRoomId: targetForB.roomId
        };
      }
      return next;
    });
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setPendingMoves(prev);
    setHistory(h => h.slice(0, -1));
  };

  const handleDiscardAll = () => {
    setPendingMoves({});
    setHistory([]);
    setSelectedTapItem(null);
    setAllowOverlap(false);
  };

  const handleApply = () => {
    if (moveList.length === 0) return;
    if (conflicts.length > 0 && !allowOverlap) return;
    onApplyBatchMoves(moveList);
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container xlarge" style={{ maxWidth: 1120 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <ArrowLeftRight size={20} />
            <span>Batch Room Reassign (Drag &amp; Drop / Tap to Move)</span>
          </h2>
          <button type="button" className="btn-close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* Controls Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div className="segmented-tabs compact-tabs">
              <button
                type="button"
                className={`segmented-tab ${scope === 'building' ? 'active' : ''}`}
                onClick={() => setScope('building')}
              >
                Within {currentBuilding}
              </button>
              <button
                type="button"
                className={`segmented-tab ${scope === 'all' ? 'active' : ''}`}
                onClick={() => setScope('all')}
              >
                All Buildings
              </button>
            </div>

            <div className="segmented-tabs compact-tabs">
              {[
                { id: 'all', label: 'All' },
                { id: 'offline', label: 'Offline' },
                { id: 'pravas', label: 'PRAVAS' }
              ].map(p => (
                <button
                  key={p.id}
                  type="button"
                  className={`segmented-tab ${poolFilter === p.id ? 'active' : ''}`}
                  onClick={() => setPoolFilter(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="search-pill-box" style={{ minWidth: 190 }}>
              <Search size={14} className="search-pill-icon" />
              <input
                type="text"
                className="search-pill-input"
                placeholder="Search room or guest..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Desktop: Drag booking card to another room &bull; Mobile: Tap booking, then tap target room
          </div>
        </div>

        {/* Selected Tap-to-Move Banner (Mobile helper) */}
        {selectedTapItem && (
          <div className="batch-tap-banner">
            <span>
              Moving <strong>{selectedTapItem.booking.name}</strong> (from {selectedTapItem.curBuilding}-{selectedTapItem.curRoomId}) — tap any target room below
            </span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedTapItem(null)}>
              Cancel Selection
            </button>
          </div>
        )}

        {/* Staged Moves Summary & Conflicts */}
        {moveList.length > 0 && (
          <div className="batch-staged-bar">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <strong style={{ fontSize: '0.82rem', color: 'var(--primary)' }}>
                {moveList.length} Staged Move{moveList.length > 1 ? 's' : ''}:
              </strong>
              {moveList.map(m => (
                <span key={m.bookingId} className="batch-move-chip">
                  {m.booking.name}: {m.fromBuilding === m.toBuilding ? `${m.fromRoomId} → ${m.toRoomId}` : `${m.fromBuilding}-${m.fromRoomId} → ${m.toBuilding}-${m.toRoomId}`}
                </span>
              ))}
            </div>

            {conflicts.length > 0 && (
              <div className="batch-conflict-box">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#dc2626', marginBottom: 6 }}>
                  <AlertTriangle size={15} />
                  <span>{conflicts.length} Overlap Conflict{conflicts.length > 1 ? 's' : ''} Detected:</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {conflicts.map((c, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: '0.78rem' }}>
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
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, fontSize: '0.78rem', fontWeight: 700, color: '#dc2626', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={allowOverlap}
                    onChange={(e) => setAllowOverlap(e.target.checked)}
                  />
                  <span>Allow intentional overlap (override conflict)</span>
                </label>
              </div>
            )}
          </div>
        )}

        {/* Rooms Drop-Target Grid */}
        <div className="batch-rooms-grid">
          {visibleRooms.map(room => {
            const roomKey = `${room.building}__${room.id}`;
            const activeAndUpcoming = (stagedMap.get(roomKey) || [])
              .filter(item => {
                const endMs = new Date(item.booking.checkOut).getTime();
                return !isNaN(endMs) && endMs >= nowMs;
              })
              .sort((a, b) => new Date(a.booking.checkIn) - new Date(b.booking.checkIn));

            const isDropTarget = dropTargetKey === roomKey;
            const canTapDrop = selectedTapItem && !(selectedTapItem.curBuilding === room.building && selectedTapItem.curRoomId === room.id);

            return (
              <div
                key={roomKey}
                className={`batch-room-col ${isDropTarget ? 'is-drop-target' : ''} ${canTapDrop ? 'is-tap-target' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropTargetKey(roomKey);
                }}
                onDragLeave={() => {
                  if (dropTargetKey === roomKey) setDropTargetKey('');
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggedItem) {
                    stageMove(draggedItem, room.building, room.id);
                  }
                }}
                onClick={() => {
                  if (canTapDrop) {
                    stageMove(selectedTapItem, room.building, room.id);
                  }
                }}
              >
                <div className="batch-room-header">
                  <div>
                    <strong>{room.building} {room.id}</strong>
                    <span className="batch-room-type"> &bull; {room.type}</span>
                  </div>
                  <span className="batch-room-count">{activeAndUpcoming.length}</span>
                </div>

                <div className="batch-room-body">
                  {activeAndUpcoming.length === 0 ? (
                    <div className="batch-room-empty">
                      {canTapDrop ? 'Tap here to move' : 'Drop booking here'}
                    </div>
                  ) : (
                    activeAndUpcoming.map(item => {
                      const b = item.booking;
                      const isPravas = b.source === 'PRAVAS';
                      const isConflict = conflictingIds.has(b.id);
                      const isTapSelected = selectedTapItem?.booking?.id === b.id;

                      return (
                        <div
                          key={b.id}
                          draggable={!isPravas}
                          onDragStart={() => {
                            if (!isPravas) {
                              setDraggedItem(item);
                              setSelectedTapItem(null);
                            }
                          }}
                          onDragEnd={() => {
                            setDraggedItem(null);
                            setDropTargetKey('');
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isPravas) return;
                            if (isTapSelected) {
                              setSelectedTapItem(null);
                            } else if (selectedTapItem && selectedTapItem.booking.id !== b.id) {
                              // One-step tap swap when tapping another booking
                              handleSwapPair(selectedTapItem, item);
                              setSelectedTapItem(null);
                            } else {
                              setSelectedTapItem(item);
                            }
                          }}
                          className={`batch-booking-card ${isPravas ? 'is-locked' : ''} ${item.isMoved ? 'is-moved' : ''} ${isConflict ? 'is-conflict' : ''} ${isTapSelected ? 'is-selected' : ''}`}
                          title={isPravas ? 'PRAVAS booking (read-only, cannot be moved)' : 'Drag to move, or tap to select & move/swap'}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 4 }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 700, fontSize: '0.8rem' }}>
                              {isPravas ? <Lock size={11} /> : <GripVertical size={12} color="var(--text-muted)" />}
                              <span>{b.name || 'Occupied'}</span>
                            </span>
                            {isPravas && <span className="pravas-pill">PRAVAS</span>}
                            {isTapSelected && <Check size={13} color="var(--primary)" />}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 2 }}>
                            {formatDateTimeDDMMYYYY(new Date(b.checkIn))} &rarr; {formatDateTimeDDMMYYYY(new Date(b.checkOut))}
                          </div>
                          {item.isMoved && (
                            <div style={{ fontSize: '0.67rem', fontWeight: 700, color: 'var(--primary)', marginTop: 2 }}>
                              Moved from {item.origBuilding === item.curBuilding ? item.origRoomId : `${item.origBuilding}-${item.origRoomId}`}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--card-border)' }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" disabled={history.length === 0} onClick={handleUndo}>
              <Undo2 size={14} />
              <span>Undo</span>
            </button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={moveList.length === 0} onClick={handleDiscardAll}>
              Discard All
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={moveList.length === 0 || (conflicts.length > 0 && !allowOverlap)}
              onClick={handleApply}
            >
              <Save size={15} />
              <span>Apply All Moves ({moveList.length})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
