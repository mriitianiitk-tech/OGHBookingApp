import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Plus,
  Trash2,
  ShieldAlert,
  RotateCcw,
  Search,
  Building,
  Save,
  Tag,
  Eye,
  EyeOff
} from 'lucide-react';
import { INITIAL_ROOMS, DEFAULT_ROOM_CONFIGS } from '../constants/initialRooms';

const ROOM_TYPES = [
  'Standard',
  'Normal',
  '2-Bedded',
  '4-Bedded',
  'Semi-VIP',
  'VIP',
  'VIP 4-Bedded',
  'VVIP',
  'Guest'
];

const FLOORS = ['Ground', 'First', 'Second', 'Transit'];
const PRESET_TAGS = ['VIP', 'VVIP', 'Guest', 'Buffer', 'Transit', 'Family', '4-Bedded'];

export default function RoomManagerModal({
  isOpen,
  onClose,
  rooms = [],
  buildings = ['OGH', 'ORH'],
  roomConfigs = {},
  currentBuilding = 'OGH',
  onSaveRoomsAndConfigs
}) {
  const [draftRooms, setDraftRooms] = useState([]);
  const [draftConfigs, setDraftConfigs] = useState({});
  const [buildingFilter, setBuildingFilter] = useState(currentBuilding);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [customTagInputs, setCustomTagInputs] = useState({});
  const [customLocationInput, setCustomLocationInput] = useState('');
  const [addError, setAddError] = useState('');

  const allBuildings = useMemo(() => {
    const set = new Set([...buildings]);
    draftRooms.forEach(r => {
      if (r.building) set.add(r.building);
    });
    return Array.from(set);
  }, [buildings, draftRooms]);

  const [newRoom, setNewRoom] = useState({
    building: currentBuilding,
    id: '',
    type: 'Standard',
    floor: 'Ground',
    beds: 2,
    restricted: false,
    hiddenInMatrix: false,
    priorityScore: '140',
    tags: [],
    note: ''
  });

  useEffect(() => {
    if (isOpen) {
      setDraftRooms(
        rooms.map(r => {
          const key = `${r.building}_${r.id}`;
          const score = r.priorityScore ?? roomConfigs[key] ?? '140';
          return {
            ...r,
            tags: Array.isArray(r.tags) ? [...r.tags] : [],
            priorityScore: String(score)
          };
        })
      );
      setDraftConfigs({ ...roomConfigs });
      setBuildingFilter(currentBuilding);
      setSearchQuery('');
      setShowAddForm(false);
      setAddError('');
    }
  }, [isOpen, rooms, roomConfigs, currentBuilding]);

  const filteredRooms = useMemo(() => {
    return draftRooms.filter(r => {
      if (buildingFilter !== 'ALL' && r.building !== buildingFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = [
          r.id,
          r.building,
          r.type,
          r.floor,
          r.note,
          ...(r.tags || [])
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [draftRooms, buildingFilter, searchQuery]);

  if (!isOpen) return null;

  const updateRoomField = (building, id, field, value) => {
    setDraftRooms(prev =>
      prev.map(r => {
        if (r.building !== building || r.id !== id) return r;
        const updated = { ...r, [field]: value };

        // Keep restricted and 1000 priority score aligned when toggled
        if (field === 'restricted') {
          if (value && Number(updated.priorityScore) < 1000) {
            updated.priorityScore = '1000';
          } else if (!value && Number(updated.priorityScore) >= 1000) {
            updated.priorityScore = '180';
          }
        }
        return updated;
      })
    );

    if (field === 'priorityScore' || field === 'restricted') {
      const key = `${building}_${id}`;
      setDraftConfigs(prev => {
        let nextScore = prev[key] || '140';
        if (field === 'priorityScore') nextScore = String(value);
        if (field === 'restricted') {
          nextScore = value
            ? '1000'
            : Number(prev[key]) >= 1000
              ? '180'
              : (prev[key] || '180');
        }
        return { ...prev, [key]: nextScore };
      });
    }
  };

  const handleRenameRoom = (building, oldId, rawNewId) => {
    const newId = rawNewId.trim();
    if (!newId || newId === oldId) return;

    const duplicate = draftRooms.some(
      r => r.building === building && r.id.toLowerCase() === newId.toLowerCase() && r.id !== oldId
    );
    if (duplicate) {
      alert(`Room "${newId}" already exists in ${building}.`);
      return;
    }

    setDraftRooms(prev =>
      prev.map(r => {
        if (r.building !== building || r.id !== oldId) return r;
        return {
          ...r,
          id: newId,
          bookings: (r.bookings || []).map(b => ({ ...b, roomId: newId }))
        };
      })
    );

    setDraftConfigs(prev => {
      const copy = { ...prev };
      const oldKey = `${building}_${oldId}`;
      const newKey = `${building}_${newId}`;
      if (copy[oldKey] !== undefined) {
        copy[newKey] = copy[oldKey];
        delete copy[oldKey];
      }
      return copy;
    });
  };

  const toggleRoomTag = (building, id, tag) => {
    setDraftRooms(prev =>
      prev.map(r => {
        if (r.building !== building || r.id !== id) return r;
        const currentTags = r.tags || [];
        const exists = currentTags.includes(tag);
        return {
          ...r,
          tags: exists ? currentTags.filter(t => t !== tag) : [...currentTags, tag]
        };
      })
    );
  };

  const handleAddCustomTag = (building, id) => {
    const key = `${building}_${id}`;
    const raw = (customTagInputs[key] || '').trim();
    if (!raw) return;
    setDraftRooms(prev =>
      prev.map(r => {
        if (r.building !== building || r.id !== id) return r;
        const currentTags = r.tags || [];
        if (currentTags.includes(raw)) return r;
        return { ...r, tags: [...currentTags, raw] };
      })
    );
    setCustomTagInputs(prev => ({ ...prev, [key]: '' }));
  };

  const handleAddRoom = (e) => {
    e.preventDefault();
    setAddError('');
    const targetBldg = newRoom.building === '__NEW__' ? customLocationInput.trim() : newRoom.building;
    if (!targetBldg) {
      setAddError('Please enter a Rest House / Location name.');
      return;
    }
    const cleanId = newRoom.id.trim();
    if (!cleanId) {
      setAddError('Room ID is required.');
      return;
    }

    const exists = draftRooms.some(
      r => r.building.toLowerCase() === targetBldg.toLowerCase() && r.id.toLowerCase() === cleanId.toLowerCase()
    );
    if (exists) {
      setAddError(`Room ${cleanId} already exists in ${targetBldg}.`);
      return;
    }

    const score = newRoom.restricted ? '1000' : String(Number(newRoom.priorityScore) || 140);
    const created = {
      id: cleanId,
      building: targetBldg,
      type: newRoom.type,
      floor: newRoom.floor,
      beds: Number(newRoom.beds) || 2,
      restricted: Boolean(newRoom.restricted),
      hiddenInMatrix: Boolean(newRoom.hiddenInMatrix),
      priorityScore: score,
      tags: [...newRoom.tags],
      note: newRoom.note.trim(),
      bookings: []
    };

    setDraftRooms(prev => [...prev, created]);
    setDraftConfigs(prev => ({
      ...prev,
      [`${created.building}_${created.id}`]: score
    }));
    setCustomLocationInput('');
    setBuildingFilter(targetBldg);

    setNewRoom({
      building: targetBldg,
      id: '',
      type: 'Standard',
      floor: 'Ground',
      beds: 2,
      restricted: false,
      hiddenInMatrix: false,
      priorityScore: '140',
      tags: [],
      note: ''
    });
    setShowAddForm(false);
  };

  const handleDeleteRoom = (room) => {
    const activeCount = (room.bookings || []).length;
    const msg =
      activeCount > 0
        ? `Room ${room.id} (${room.building}) has ${activeCount} booking(s). Deleting this room will remove those bookings too. Continue?`
        : `Delete Room ${room.id} (${room.building})?`;
    if (!window.confirm(msg)) return;

    setDraftRooms(prev => prev.filter(r => !(r.building === room.building && r.id === room.id)));
    setDraftConfigs(prev => {
      const copy = { ...prev };
      delete copy[`${room.building}_${room.id}`];
      return copy;
    });
  };

  const missingPravasCount = useMemo(() => {
    const existingKeys = new Set(
      draftRooms.map(r => `${String(r.building || '').toLowerCase()}__${String(r.id || '').toLowerCase()}`)
    );
    return INITIAL_ROOMS.filter(def => {
      const isPravasOrh = def.building === 'ORH' && String(def.note || '').toUpperCase().includes('PRAVAS');
      const key = `${def.building.toLowerCase()}__${def.id.toLowerCase()}`;
      return isPravasOrh && !existingKeys.has(key);
    }).length;
  }, [draftRooms]);

  const handleAddMissingPravasRooms = () => {
    const existingKeys = new Set(
      draftRooms.map(r => `${String(r.building || '').toLowerCase()}__${String(r.id || '').toLowerCase()}`)
    );
    const toAdd = INITIAL_ROOMS
      .filter(def => {
        const isPravasOrh = def.building === 'ORH' && String(def.note || '').toUpperCase().includes('PRAVAS');
        const key = `${def.building.toLowerCase()}__${def.id.toLowerCase()}`;
        return isPravasOrh && !existingKeys.has(key);
      })
      .map(def => ({
        ...def,
        tags: [],
        priorityScore: DEFAULT_ROOM_CONFIGS[`${def.building}_${def.id}`] || '1000',
        bookings: []
      }));

    if (toAdd.length === 0) return;
    setDraftRooms(prev => [...prev, ...toAdd]);
    setDraftConfigs(prev => {
      const next = { ...prev };
      toAdd.forEach(r => {
        next[`${r.building}_${r.id}`] = r.priorityScore;
      });
      return next;
    });
    setBuildingFilter('ORH');
  };

  const handleResetDefaults = () => {
    if (!window.confirm('Reset all room types, tags, notes, and priority scores to default? Existing bookings will be preserved for matching rooms.')) {
      return;
    }
    const resetRooms = INITIAL_ROOMS.map(def => {
      const existing = draftRooms.find(r => r.building === def.building && r.id === def.id);
      const key = `${def.building}_${def.id}`;
      return {
        ...def,
        tags: [],
        priorityScore: DEFAULT_ROOM_CONFIGS[key] || '140',
        bookings: existing ? existing.bookings || [] : []
      };
    });
    setDraftRooms(resetRooms);
    setDraftConfigs({ ...DEFAULT_ROOM_CONFIGS });
  };

  const handleSaveAll = () => {
    const finalConfigs = { ...draftConfigs };
    const finalRooms = draftRooms.map(r => {
      const key = `${r.building}_${r.id}`;
      const score = String(r.priorityScore || finalConfigs[key] || '140');
      finalConfigs[key] = score;
      return {
        ...r,
        priorityScore: score
      };
    });
    onSaveRoomsAndConfigs(finalRooms, finalConfigs);
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container large" style={{ maxWidth: 960 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <Building size={20} />
            <span>Room Manager (Types, Tags, Priority &amp; Rooms)</span>
          </h2>
          <button className="btn-close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* Top Controls */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {allBuildings.length <= 3 ? (
              <div className="segmented-tabs compact-tabs">
                {['ALL', ...allBuildings].map(b => (
                  <button
                    key={b}
                    type="button"
                    className={`segmented-tab ${buildingFilter === b ? 'active' : ''}`}
                    onClick={() => setBuildingFilter(b)}
                  >
                    <span>
                      {b === 'ALL' ? 'All' : b} (
                      {b === 'ALL' ? draftRooms.length : draftRooms.filter(r => r.building === b).length})
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <select
                className="custom-select-compact"
                value={buildingFilter}
                onChange={(e) => setBuildingFilter(e.target.value)}
              >
                <option value="ALL">All Locations ({draftRooms.length})</option>
                {allBuildings.map(b => (
                  <option key={b} value={b}>
                    {b} ({draftRooms.filter(r => r.building === b).length})
                  </option>
                ))}
              </select>
            )}

            <div className="search-pill-box" style={{ minWidth: 190 }}>
              <Search size={14} className="search-pill-icon" />
              <input
                type="text"
                className="search-pill-input"
                placeholder="Search room, tag, note..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {missingPravasCount > 0 && (
              <button
                type="button"
                className="btn btn-accent btn-sm"
                onClick={handleAddMissingPravasRooms}
                title="Add missing PRAVAS online BLW ORH rooms without disturbing existing bookings"
              >
                <Plus size={14} />
                <span>Add PRAVAS Rooms ({missingPravasCount})</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleResetDefaults}
              title="Restore default room list & scores"
            >
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setNewRoom(prev => ({
                  ...prev,
                  building: buildingFilter === 'ALL' ? currentBuilding : buildingFilter
                }));
                setShowAddForm(prev => !prev);
              }}
            >
              <Plus size={14} />
              <span>Add Room</span>
            </button>
          </div>
        </div>

        {/* Add New Room Panel */}
        {showAddForm && (
          <form onSubmit={handleAddRoom} className="rm-add-panel">
            <h4 style={{ fontSize: '0.88rem', fontWeight: 700, marginBottom: 10, color: 'var(--primary)' }}>
              Add New Room
            </h4>
            <div className="form-row">
              <div className="form-group">
                <label>Building / Location</label>
                <select
                  className="form-select"
                  value={newRoom.building}
                  onChange={(e) => setNewRoom({ ...newRoom, building: e.target.value })}
                >
                  {allBuildings.map(b => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                  <option value="__NEW__">+ New Location...</option>
                </select>
              </div>
              {newRoom.building === '__NEW__' && (
                <div className="form-group">
                  <label>New Location Name</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g., New Delhi, Puri, Nainital"
                    value={customLocationInput}
                    onChange={(e) => setCustomLocationInput(e.target.value)}
                    required
                  />
                </div>
              )}
              <div className="form-group">
                <label>Room No. / ID</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g., 29 or T9"
                  value={newRoom.id}
                  onChange={(e) => setNewRoom({ ...newRoom, id: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label>Type</label>
                <select
                  className="form-select"
                  value={newRoom.type}
                  onChange={(e) => setNewRoom({ ...newRoom, type: e.target.value })}
                >
                  {ROOM_TYPES.map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Floor</label>
                <select
                  className="form-select"
                  value={newRoom.floor}
                  onChange={(e) => setNewRoom({ ...newRoom, floor: e.target.value })}
                >
                  {FLOORS.map(f => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Beds</label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  className="form-input"
                  value={newRoom.beds}
                  onChange={(e) => setNewRoom({ ...newRoom, beds: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Priority Score</label>
                <input
                  type="number"
                  min="1"
                  max="1000"
                  className="form-input"
                  value={newRoom.priorityScore}
                  onChange={(e) => setNewRoom({ ...newRoom, priorityScore: e.target.value })}
                />
              </div>
            </div>

            <div className="form-row" style={{ alignItems: 'center' }}>
              <div className="form-group" style={{ flex: 2 }}>
                <label>Note</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Optional note (e.g., VIP Guest Suite)"
                  value={newRoom.note}
                  onChange={(e) => setNewRoom({ ...newRoom, note: e.target.value })}
                />
              </div>
              <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 18 }}>
                <input
                  type="checkbox"
                  id="newRoomRestricted"
                  checked={newRoom.restricted}
                  onChange={(e) =>
                    setNewRoom({
                      ...newRoom,
                      restricted: e.target.checked,
                      priorityScore: e.target.checked ? '1000' : '140'
                    })
                  }
                />
                <label htmlFor="newRoomRestricted" style={{ margin: 0, cursor: 'pointer' }}>
                  Restricted / Manual-Only
                </label>
              </div>
            </div>

            {addError && (
              <div style={{ color: '#ef4444', fontSize: '0.82rem', fontWeight: 600, marginBottom: 8 }}>
                {addError}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowAddForm(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                Create Room
              </button>
            </div>
          </form>
        )}

        {/* Editable Room List */}
        <div className="rm-list-scroll">
          {filteredRooms.map(room => {
            const key = `${room.building}_${room.id}`;
            const activeTags = room.tags || [];
            const extraTags = activeTags.filter(t => !PRESET_TAGS.includes(t));

            return (
              <div key={key} className="rm-room-row" style={room.hiddenInMatrix ? { opacity: 0.65 } : undefined}>
                <div className="rm-row-top">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className={`req-bldg-badge ${room.building === 'ORH' ? 'orh' : room.building === 'OGH' ? 'ogh' : 'other'}`}>
                      {room.building}
                    </span>
                    <input
                      type="text"
                      className="form-input rm-compact-input"
                      style={{ width: 110, fontWeight: 700 }}
                      defaultValue={room.id}
                      key={`rename_${room.building}_${room.id}`}
                      title="Edit Room No. / Name (press Enter or click outside to rename)"
                      onBlur={(e) => handleRenameRoom(room.building, room.id, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleRenameRoom(room.building, room.id, e.currentTarget.value);
                          e.currentTarget.blur();
                        }
                      }}
                    />
                    {(room.bookings || []).length > 0 && (
                      <span className="rm-booking-count">
                        {(room.bookings || []).length} booking(s)
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      type="button"
                      className={`rm-restrict-btn ${room.hiddenInMatrix ? 'active' : ''}`}
                      onClick={() => updateRoomField(room.building, room.id, 'hiddenInMatrix', !room.hiddenInMatrix)}
                      title={room.hiddenInMatrix ? 'Hidden from Room Matrix — Click to show' : 'Visible in Room Matrix — Click to hide'}
                    >
                      {room.hiddenInMatrix ? <EyeOff size={13} /> : <Eye size={13} />}
                      <span>{room.hiddenInMatrix ? 'Hidden' : 'Visible'}</span>
                    </button>

                    <button
                      type="button"
                      className={`rm-restrict-btn ${room.restricted ? 'active' : ''}`}
                      onClick={() => updateRoomField(room.building, room.id, 'restricted', !room.restricted)}
                      title="Toggle Restricted / Manual-Only (1000 priority score)"
                    >
                      <ShieldAlert size={13} />
                      <span>{room.restricted ? 'Manual-Only' : 'Auto-Eligible'}</span>
                    </button>

                    <button
                      type="button"
                      className="btn btn-danger btn-sm btn-icon-only"
                      onClick={() => handleDeleteRoom(room)}
                      title={`Delete Room ${room.id}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* Fields Grid */}
                <div className="rm-fields-grid">
                  <div>
                    <label className="rm-mini-label">Type</label>
                    <select
                      className="form-select rm-compact-input"
                      value={room.type || 'Standard'}
                      onChange={(e) => updateRoomField(room.building, room.id, 'type', e.target.value)}
                    >
                      {!ROOM_TYPES.includes(room.type) && room.type && (
                        <option value={room.type}>{room.type}</option>
                      )}
                      {ROOM_TYPES.map(t => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="rm-mini-label">Floor / Facility</label>
                    <input
                      type="text"
                      list="rm-floor-options"
                      className="form-input rm-compact-input"
                      value={room.floor || 'Ground'}
                      onChange={(e) => updateRoomField(room.building, room.id, 'floor', e.target.value)}
                    />
                    <datalist id="rm-floor-options">
                      {FLOORS.map(f => (
                        <option key={f} value={f} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="rm-mini-label">Beds</label>
                    <input
                      type="number"
                      min="1"
                      max="10"
                      className="form-input rm-compact-input"
                      value={room.beds || 2}
                      onChange={(e) => updateRoomField(room.building, room.id, 'beds', Number(e.target.value) || 2)}
                    />
                  </div>

                  <div>
                    <label className="rm-mini-label">Auto-Allot Score</label>
                    <input
                      type="number"
                      min="1"
                      max="1000"
                      className="form-input rm-compact-input"
                      value={room.priorityScore ?? '140'}
                      onChange={(e) => updateRoomField(room.building, room.id, 'priorityScore', e.target.value)}
                    />
                  </div>

                  <div className="rm-note-col">
                    <label className="rm-mini-label">Note</label>
                    <input
                      type="text"
                      className="form-input rm-compact-input"
                      placeholder="Room note..."
                      value={room.note || ''}
                      onChange={(e) => updateRoomField(room.building, room.id, 'note', e.target.value)}
                    />
                  </div>
                </div>

                {/* Tags Row */}
                <div className="rm-tags-row">
                  <span className="rm-mini-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, margin: 0 }}>
                    <Tag size={11} /> Tags:
                  </span>
                  {[...PRESET_TAGS, ...extraTags].map(tag => {
                    const active = activeTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        className={`rm-tag-pill ${active ? 'active' : ''}`}
                        onClick={() => toggleRoomTag(room.building, room.id, tag)}
                      >
                        {tag}
                      </button>
                    );
                  })}
                  <div className="rm-custom-tag-box">
                    <input
                      type="text"
                      placeholder="+ Tag"
                      value={customTagInputs[key] || ''}
                      onChange={(e) => setCustomTagInputs(prev => ({ ...prev, [key]: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomTag(room.building, room.id);
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => handleAddCustomTag(room.building, room.id)}
                      title="Add custom tag"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--card-border)' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={handleSaveAll}>
            <Save size={15} />
            <span>Save &amp; Sync Room Changes</span>
          </button>
        </div>
      </div>
    </div>
  );
}
