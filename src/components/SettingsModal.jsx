import React, { useState } from 'react';
import { exportToCSV, parseCSVBackup, DEFAULT_CARD_SETTINGS, DEFAULT_RANK_PRIORITY, DEFAULT_LOCATION_ALIASES } from '../services/storageService';
import { STORAGE_KEYS } from '../constants/initialRooms';
import { X, KeyRound, Download, Upload, ShieldCheck, Database, Check, LayoutGrid, ArrowUp, ArrowDown, Plus, RotateCcw, Award, MapPin } from 'lucide-react';

export default function SettingsModal({
  isOpen,
  onClose,
  rooms = [],
  onRestoreRooms,
  cardSettings = DEFAULT_CARD_SETTINGS,
  onUpdateCardSettings,
  rankPriority = DEFAULT_RANK_PRIORITY,
  onUpdateRankPriority,
  locationAliases = DEFAULT_LOCATION_ALIASES,
  onUpdateLocationAliases
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [credUpdated, setCredUpdated] = useState(false);
  const [newRankInput, setNewRankInput] = useState('');
  const [newAliasFrom, setNewAliasFrom] = useState('');
  const [newAliasTo, setNewAliasTo] = useState('');

  if (!isOpen) return null;

  const handleUpdateCredentials = (e) => {
    e.preventDefault();
    if (!username || !password) {
      alert('Please provide both username and password.');
      return;
    }

    const newCreds = { u: username, p: password };
    localStorage.setItem(STORAGE_KEYS.CRED, JSON.stringify(newCreds));
    setCredUpdated(true);
    setTimeout(() => setCredUpdated(false), 3000);
    setUsername('');
    setPassword('');
  };

  const handleExportCSV = () => {
    exportToCSV(rooms);
  };

  const handleRestoreFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const csvContent = evt.target.result;
      const res = parseCSVBackup(csvContent, rooms);
      if (res.success) {
        onRestoreRooms(res.rooms);
        alert(`Successfully restored ${res.count} booking records from CSV backup!`);
        onClose();
      } else {
        alert(res.message || 'Failed to parse CSV backup.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <Database size={20} />
            <span>System Settings & Data Backup</span>
          </h2>
          <button className="btn-close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* Room Matrix Card Display Settings */}
        {onUpdateCardSettings && (
          <div style={{ background: 'var(--bg-subtle)', padding: 18, borderRadius: 'var(--radius-sm)', marginBottom: 20 }}>
            <h4 style={{ fontSize: '0.92rem', fontWeight: 700, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
              <LayoutGrid size={16} />
              <span>Room Matrix Card Display</span>
            </h4>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 12 }}>
              Choose which details are displayed on room cards in the Room Matrix.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
              {[
                { key: 'showRoomType', label: 'Show Room Type' },
                { key: 'showNote', label: 'Show Room Note' },
                { key: 'showFloor', label: 'Show Floor / Facility' },
                { key: 'showBeds', label: 'Show Bed Count' },
                { key: 'showVipBadge', label: 'Show VIP / Guest Badges' },
                { key: 'showFooter', label: 'Show Card Footer' }
              ].map(item => (
                <label
                  key={item.key}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    background: 'var(--bg-surface)',
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--card-border)'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(cardSettings[item.key])}
                    onChange={(e) => onUpdateCardSettings({ ...cardSettings, [item.key]: e.target.checked })}
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Request Rank Priority Order */}
        {onUpdateRankPriority && (
          <div style={{ background: 'var(--bg-subtle)', padding: 18, borderRadius: 'var(--radius-sm)', marginBottom: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h4 style={{ fontSize: '0.92rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, margin: 0 }}>
                <Award size={16} />
                <span>Request Rank Priority Order (Highest to Lowest)</span>
              </h4>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onUpdateRankPriority([...DEFAULT_RANK_PRIORITY])}
                title="Reset rank priority to default"
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </button>
            </div>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 12 }}>
              Used when sorting requests by Rank Priority in the Requests tab.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
              {rankPriority.map((rankName, idx) => (
                <div
                  key={`${rankName}_${idx}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--card-border)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '6px 10px',
                    fontSize: '0.84rem',
                    fontWeight: 600
                  }}
                >
                  <span>
                    <span style={{ color: 'var(--primary)', marginRight: 8 }}>#{idx + 1}</span>
                    {rankName}
                  </span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm btn-icon-only"
                      disabled={idx === 0}
                      onClick={() => {
                        const next = [...rankPriority];
                        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                        onUpdateRankPriority(next);
                      }}
                      title="Move up"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm btn-icon-only"
                      disabled={idx === rankPriority.length - 1}
                      onClick={() => {
                        const next = [...rankPriority];
                        [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                        onUpdateRankPriority(next);
                      }}
                      title="Move down"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm btn-icon-only"
                      onClick={() => {
                        onUpdateRankPriority(rankPriority.filter((_, i) => i !== idx));
                      }}
                      title="Remove rank"
                    >
                      <X size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                className="form-input"
                placeholder="Add custom rank (e.g., PHOD, GM, CRB)"
                value={newRankInput}
                onChange={(e) => setNewRankInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const trimmed = newRankInput.trim();
                    if (trimmed && !rankPriority.some(r => r.toLowerCase() === trimmed.toLowerCase())) {
                      onUpdateRankPriority([...rankPriority, trimmed]);
                      setNewRankInput('');
                    }
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  const trimmed = newRankInput.trim();
                  if (trimmed && !rankPriority.some(r => r.toLowerCase() === trimmed.toLowerCase())) {
                    onUpdateRankPriority([...rankPriority, trimmed]);
                    setNewRankInput('');
                  }
                }}
              >
                <Plus size={14} />
                <span>Add</span>
              </button>
            </div>
          </div>
        )}

        {/* Location / Rest House Aliases (Merge Locations) */}
        {onUpdateLocationAliases && (
          <div style={{ background: 'var(--bg-subtle)', padding: 18, borderRadius: 'var(--radius-sm)', marginBottom: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h4 style={{ fontSize: '0.92rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, margin: 0 }}>
                <MapPin size={16} />
                <span>Location / Rest House Aliases (Merge Locations)</span>
              </h4>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onUpdateLocationAliases({ ...DEFAULT_LOCATION_ALIASES })}
                title="Reset location aliases to default"
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </button>
            </div>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 12 }}>
              Merge duplicate location names from the Google Sheet (e.g., <code>New Delhi ORH</code> &rarr; <code>New Delhi</code>). Synced across all devices.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
              {Object.entries(locationAliases).length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No location aliases configured.</div>
              ) : (
                Object.entries(locationAliases).map(([aliasName, targetName]) => (
                  <div
                    key={aliasName}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--card-border)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '6px 10px',
                      fontSize: '0.84rem',
                      fontWeight: 600
                    }}
                  >
                    <span>
                      <span>{aliasName}</span>
                      <span style={{ color: 'var(--primary)', margin: '0 8px' }}>&rarr;</span>
                      <strong>{targetName}</strong>
                    </span>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm btn-icon-only"
                      onClick={() => {
                        const copy = { ...locationAliases };
                        delete copy[aliasName];
                        onUpdateLocationAliases(copy);
                      }}
                      title="Remove alias"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                type="text"
                className="form-input"
                style={{ flex: 1, minWidth: 140 }}
                placeholder="Sheet Name (e.g., Kolkata)"
                value={newAliasFrom}
                onChange={(e) => setNewAliasFrom(e.target.value)}
              />
              <input
                type="text"
                list="location-target-options"
                className="form-input"
                style={{ flex: 1, minWidth: 140 }}
                placeholder="Merge into (e.g., Howrah)"
                value={newAliasTo}
                onChange={(e) => setNewAliasTo(e.target.value)}
              />
              <datalist id="location-target-options">
                {Array.from(new Set(rooms.map(r => r.building).filter(Boolean))).map(b => (
                  <option key={b} value={b} />
                ))}
              </datalist>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  const from = newAliasFrom.trim();
                  const to = newAliasTo.trim();
                  if (from && to && from.toLowerCase() !== to.toLowerCase()) {
                    onUpdateLocationAliases({ ...locationAliases, [from]: to });
                    setNewAliasFrom('');
                    setNewAliasTo('');
                  }
                }}
              >
                <Plus size={14} />
                <span>Merge</span>
              </button>
            </div>
          </div>
        )}

        {/* Change Credentials */}
        <div style={{ background: 'var(--bg-subtle)', padding: 18, borderRadius: 'var(--radius-sm)', marginBottom: 20 }}>
          <h4 style={{ fontSize: '0.92rem', fontWeight: 700, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            <KeyRound size={16} />
            <span>Administrator Credentials</span>
          </h4>

          <form onSubmit={handleUpdateCredentials}>
            <div className="form-group">
              <label>New Admin Username</label>
              <input 
                type="text" 
                className="form-input" 
                placeholder="Enter new username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>New Admin Password</label>
              <input 
                type="password" 
                className="form-input" 
                placeholder="Enter new password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button type="submit" className="btn btn-primary btn-sm">
                Update Login Credentials
              </button>
              {credUpdated && (
                <span style={{ fontSize: '0.8rem', color: 'var(--available)', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Check size={14} /> Credentials Updated!
                </span>
              )}
            </div>
          </form>
        </div>

        {/* Backup & Restore */}
        <div style={{ background: 'var(--bg-subtle)', padding: 18, borderRadius: 'var(--radius-sm)' }}>
          <h4 style={{ fontSize: '0.92rem', fontWeight: 700, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldCheck size={16} />
            <span>Data Preservation & CSV Backup</span>
          </h4>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 16 }}>
            Download a full CSV archive of all guest house bookings, or restore previous records from any saved CSV backup.
          </p>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button className="btn btn-secondary" style={{ flex: 1 }} onClick={handleExportCSV}>
              <Download size={15} />
              <span>Download CSV Backup</span>
            </button>

            <label className="btn btn-primary" style={{ flex: 1, cursor: 'pointer', position: 'relative' }}>
              <Upload size={15} />
              <span>Restore from CSV</span>
              <input 
                type="file" 
                accept=".csv" 
                onChange={handleRestoreFile} 
                style={{ position: 'absolute', opacity: 0, inset: 0, cursor: 'pointer' }}
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
