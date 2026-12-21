import React, { useState, useMemo } from 'react';
import {
  Users,
  Search,
  X,
  Merge,
  Split,
  ChevronDown,
  ChevronUp,
  Sparkles,
  CheckSquare,
  Square,
  Pencil,
  EyeOff,
  RotateCcw
} from 'lucide-react';
import {
  buildRequesterSummary,
  findSimilarRequesterPairs,
  formatDisplayDate,
  getDismissedRequesterPairs,
  saveDismissedRequesterPairs
} from '../services/requestsService';

export default function RequesterSummary({
  requests = [],
  aliases = {},
  onUpdateAliases,
  onEditRequest
}) {
  const [groupMode, setGroupMode] = useState('officer'); // 'officer' | 'guest' | 'both'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroupKeys, setSelectedGroupKeys] = useState([]);
  const [mergeNameInput, setMergeNameInput] = useState('');
  const [showMergeBox, setShowMergeBox] = useState(false);
  const [expandedKey, setExpandedKey] = useState('');

  // Rename single/merged group state
  const [renamingGroupKey, setRenamingGroupKey] = useState('');
  const [renameInput, setRenameInput] = useState('');

  // Suggestion review & dismiss state
  const [dismissedPairIds, setDismissedPairIds] = useState(() => getDismissedRequesterPairs());
  const [activeSuggestionId, setActiveSuggestionId] = useState('');
  const [suggestionCanonicalName, setSuggestionCanonicalName] = useState('');

  // Includes all requests (past + upcoming) by default
  const groups = useMemo(() => {
    return buildRequesterSummary(requests, groupMode, aliases);
  }, [requests, groupMode, aliases]);

  const suggestions = useMemo(() => {
    return findSimilarRequesterPairs(groups, dismissedPairIds);
  }, [groups, dismissedPairIds]);

  const filteredGroups = useMemo(() => {
    if (!searchQuery.trim()) return groups;
    const q = searchQuery.toLowerCase();
    return groups.filter(g => {
      const hay = [
        g.displayName,
        ...g.rawNames,
        ...g.ranks,
        ...g.buildings
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [groups, searchQuery]);

  const toggleSelectGroup = (groupKey) => {
    setSelectedGroupKeys(prev => {
      const next = prev.includes(groupKey)
        ? prev.filter(k => k !== groupKey)
        : [...prev, groupKey];

      if (next.length >= 2) {
        const firstSelected = groups.find(g => g.groupKey === next[0]);
        if (firstSelected && !mergeNameInput) {
          setMergeNameInput(firstSelected.displayName);
        }
      }
      return next;
    });
  };

  const handleOpenMerge = () => {
    const selected = groups.filter(g => selectedGroupKeys.includes(g.groupKey));
    if (selected.length < 2) return;
    setMergeNameInput(selected[0].displayName);
    setShowMergeBox(true);
  };

  const handleConfirmMerge = (e) => {
    e.preventDefault();
    const canonical = mergeNameInput.trim();
    if (!canonical) return;

    const selected = groups.filter(g => selectedGroupKeys.includes(g.groupKey));
    const nextAliases = { ...aliases };
    selected.forEach(g => {
      g.normKeys.forEach(nk => {
        nextAliases[nk] = canonical;
      });
    });

    onUpdateAliases(nextAliases);
    setSelectedGroupKeys([]);
    setShowMergeBox(false);
    setMergeNameInput('');
  };

  const handleStartRenameGroup = (group) => {
    setRenamingGroupKey(group.groupKey);
    setRenameInput(group.displayName);
  };

  const handleConfirmRenameGroup = (e, group) => {
    e.preventDefault();
    const canonical = renameInput.trim();
    if (!canonical) return;

    const nextAliases = { ...aliases };
    group.normKeys.forEach(nk => {
      nextAliases[nk] = canonical;
    });
    onUpdateAliases(nextAliases);
    setRenamingGroupKey('');
    setRenameInput('');
  };

  const handleOpenSuggestionMerge = (pair) => {
    setActiveSuggestionId(pair.id);
    setSuggestionCanonicalName(pair.groupA.displayName);
  };

  const handleConfirmSuggestionMerge = (e, pair) => {
    e.preventDefault();
    const canonical = suggestionCanonicalName.trim();
    if (!canonical) return;

    const nextAliases = { ...aliases };
    [...pair.groupA.normKeys, ...pair.groupB.normKeys].forEach(nk => {
      nextAliases[nk] = canonical;
    });
    onUpdateAliases(nextAliases);
    setActiveSuggestionId('');
    setSuggestionCanonicalName('');
  };

  const handleDismissSuggestion = (pairId) => {
    const next = Array.from(new Set([...dismissedPairIds, pairId]));
    setDismissedPairIds(next);
    saveDismissedRequesterPairs(next);
    if (activeSuggestionId === pairId) {
      setActiveSuggestionId('');
      setSuggestionCanonicalName('');
    }
  };

  const handleRestoreDismissedSuggestions = () => {
    setDismissedPairIds([]);
    saveDismissedRequesterPairs([]);
  };

  const handleUnmergeGroup = (group) => {
    if (!window.confirm(`Unmerge / reset "${group.displayName}" back into original separate entries?`)) return;
    const nextAliases = { ...aliases };
    group.normKeys.forEach(nk => {
      delete nextAliases[nk];
    });
    onUpdateAliases(nextAliases);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Top Controls: Mode Switcher + Search + Merge Action */}
      <div className="req-section-card" style={{ padding: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div className="segmented-tabs compact-tabs">
              {[
                { id: 'officer', label: 'Referring Officer' },
                { id: 'guest', label: 'Guest' },
                { id: 'both', label: 'Both Combined' }
              ].map(m => (
                <button
                  key={m.id}
                  type="button"
                  className={`segmented-tab ${groupMode === m.id ? 'active' : ''}`}
                  onClick={() => {
                    setGroupMode(m.id);
                    setSelectedGroupKeys([]);
                    setShowMergeBox(false);
                    setActiveSuggestionId('');
                    setRenamingGroupKey('');
                  }}
                >
                  <span>{m.label}</span>
                </button>
              ))}
            </div>

            <div className="search-pill-box" style={{ minWidth: 210 }}>
              <Search size={14} className="search-pill-icon" />
              <input
                type="text"
                className="search-pill-input"
                placeholder="Search requester, rank..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button type="button" className="search-pill-clear" onClick={() => setSearchQuery('')}>
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {selectedGroupKeys.length >= 2 && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleOpenMerge}
              >
                <Merge size={14} />
                <span>Merge Selected ({selectedGroupKeys.length})</span>
              </button>
            )}
            {selectedGroupKeys.length > 0 && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => { setSelectedGroupKeys([]); setShowMergeBox(false); }}
              >
                Clear Selection
              </button>
            )}
          </div>
        </div>

        {/* Inline Merge Confirmation Box */}
        {showMergeBox && selectedGroupKeys.length >= 2 && (
          <form
            onSubmit={handleConfirmMerge}
            style={{
              marginTop: 12,
              padding: 12,
              borderRadius: 'var(--radius-sm)',
              background: 'var(--primary-glow)',
              border: '1px solid var(--primary)',
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10
            }}
          >
            <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--primary)' }}>
              Merge {selectedGroupKeys.length} entries as:
            </span>
            <input
              type="text"
              className="form-input"
              style={{ flex: 1, minWidth: 200 }}
              value={mergeNameInput}
              onChange={(e) => setMergeNameInput(e.target.value)}
              placeholder="Canonical name..."
              required
            />
            <button type="submit" className="btn btn-primary btn-sm">
              Confirm Merge &amp; Sync
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowMergeBox(false)}>
              Cancel
            </button>
          </form>
        )}
      </div>

      {/* Similar Name Suggestions */}
      {(suggestions.length > 0 || dismissedPairIds.length > 0) && (
        <div className="req-section-card" style={{ borderColor: suggestions.length > 0 ? 'var(--primary)' : 'var(--card-border)', padding: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: suggestions.length > 0 ? 8 : 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.86rem', fontWeight: 700, color: suggestions.length > 0 ? 'var(--primary)' : 'var(--text-muted)' }}>
              <Sparkles size={15} />
              <span>
                {suggestions.length > 0
                  ? 'Suggested Similar Requesters (Choose Name or Dismiss)'
                  : 'All similar requester suggestions dismissed'}
              </span>
            </div>
            {dismissedPairIds.length > 0 && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ padding: '2px 8px', fontSize: '0.74rem' }}
                onClick={handleRestoreDismissedSuggestions}
              >
                <RotateCcw size={12} />
                <span>Restore Dismissed ({dismissedPairIds.length})</span>
              </button>
            )}
          </div>

          {suggestions.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {suggestions.map(pair => {
                  const isActive = activeSuggestionId === pair.id;
                  return (
                    <div
                      key={pair.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8,
                        padding: '6px 10px',
                        borderRadius: 'var(--radius-sm)',
                        background: isActive ? 'var(--primary-glow)' : 'var(--bg-subtle)',
                        border: `1px solid ${isActive ? 'var(--primary)' : 'var(--card-border)'}`,
                        fontSize: '0.8rem'
                      }}
                    >
                      <span>
                        <strong>{pair.groupA.displayName}</strong> &harr; <strong>{pair.groupB.displayName}</strong>
                      </span>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ padding: '2px 8px', fontSize: '0.74rem' }}
                        onClick={() => handleOpenSuggestionMerge(pair)}
                      >
                        <Merge size={12} />
                        <span>Merge</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '2px 8px', fontSize: '0.74rem' }}
                        onClick={() => handleDismissSuggestion(pair.id)}
                        title="Not the same person — hide this suggestion"
                      >
                        <EyeOff size={12} />
                        <span>Dismiss</span>
                      </button>
                    </div>
                  );
                })}
              </div>

              {activeSuggestionId && (() => {
                const activePair = suggestions.find(p => p.id === activeSuggestionId);
                if (!activePair) return null;
                return (
                  <form
                    onSubmit={(e) => handleConfirmSuggestionMerge(e, activePair)}
                    style={{
                      padding: 12,
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--primary-glow)',
                      border: '1px solid var(--primary)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8
                    }}
                  >
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--primary)' }}>
                      Pick which name to keep (or type a corrected name):
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${suggestionCanonicalName === activePair.groupA.displayName ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => setSuggestionCanonicalName(activePair.groupA.displayName)}
                      >
                        {activePair.groupA.displayName}
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${suggestionCanonicalName === activePair.groupB.displayName ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => setSuggestionCanonicalName(activePair.groupB.displayName)}
                      >
                        {activePair.groupB.displayName}
                      </button>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <input
                        type="text"
                        className="form-input"
                        style={{ flex: 1, minWidth: 200 }}
                        value={suggestionCanonicalName}
                        onChange={(e) => setSuggestionCanonicalName(e.target.value)}
                        placeholder="Canonical name to keep..."
                        required
                      />
                      <button type="submit" className="btn btn-primary btn-sm">
                        Confirm Merge &amp; Sync
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => { setActiveSuggestionId(''); setSuggestionCanonicalName(''); }}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* Requester Summary Table */}
      <div className="req-section-card">
        <div className="req-section-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Users size={18} color="var(--primary)" />
            <div>
              <h3 style={{ fontSize: '0.98rem', fontWeight: 700 }}>
                Requester Summary ({filteredGroups.length})
              </h3>
              <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                Select 2+ rows to merge, use the pencil icon to rename a requester, or click a row to view &amp; edit individual requests.
              </p>
            </div>
          </div>
        </div>

        {filteredGroups.length === 0 ? (
          <div className="empty-rooms-state" style={{ padding: 24 }}>
            No requester data available.
          </div>
        ) : (
          <div className="req-table-scroll">
            <table className="req-table">
              <thead>
                <tr>
                  <th style={{ width: 34 }}></th>
                  <th>Requester</th>
                  <th>Requests</th>
                  <th>Dates</th>
                  <th>Rooms Asked</th>
                  <th>Rooms Got</th>
                  <th>Pending</th>
                  <th style={{ width: 72 }}></th>
                </tr>
              </thead>
              <tbody>
                {filteredGroups.map(g => {
                  const isChecked = selectedGroupKeys.includes(g.groupKey);
                  const isExpanded = expandedKey === g.groupKey;
                  const isRenaming = renamingGroupKey === g.groupKey;

                  return (
                    <React.Fragment key={g.groupKey}>
                      <tr
                        className={isChecked ? 'req-row-selected' : 'req-row-clickable'}
                        onClick={() => setExpandedKey(isExpanded ? '' : g.groupKey)}
                      >
                        <td onClick={(e) => { e.stopPropagation(); toggleSelectGroup(g.groupKey); }}>
                          {isChecked ? <CheckSquare size={16} color="var(--primary)" /> : <Square size={16} color="var(--text-muted)" />}
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <strong>{g.displayName}</strong>
                            {g.isMerged && (
                              <button
                                type="button"
                                className="rm-tag-pill active"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, border: 'none' }}
                                onClick={(e) => { e.stopPropagation(); handleUnmergeGroup(g); }}
                                title="Merged / renamed alias — Click to unmerge/reset"
                              >
                                <Split size={11} />
                                <span>Merged</span>
                              </button>
                            )}
                            {g.ranks.length > 0 && (
                              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                ({g.ranks.join(', ')})
                              </span>
                            )}
                          </div>
                          {g.rawNames.length > 1 && (
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>
                              Also seen as: {g.rawNames.slice(0, 3).join(' | ')}{g.rawNames.length > 3 ? ` +${g.rawNames.length - 3}` : ''}
                            </div>
                          )}
                        </td>
                        <td><strong>{g.requestCount}</strong></td>
                        <td>{g.uniqueDatesCount}</td>
                        <td><span className="req-rooms-count">{g.roomsAsked}</span></td>
                        <td><span className="req-pill booked">{g.roomsGot}</span></td>
                        <td><span className="req-pill pending">{g.pendingRooms}</span></td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '3px 6px' }}
                              onClick={() => handleStartRenameGroup(g)}
                              title="Rename this requester (reversible alias)"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 2 }}
                              onClick={() => setExpandedKey(isExpanded ? '' : g.groupKey)}
                              title={isExpanded ? 'Collapse history' : 'Expand history'}
                            >
                              {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isRenaming && (
                        <tr>
                          <td colSpan={8} style={{ background: 'var(--primary-glow)', padding: '10px 14px' }}>
                            <form
                              onSubmit={(e) => handleConfirmRenameGroup(e, g)}
                              style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}
                            >
                              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--primary)' }}>
                                Rename alias for &ldquo;{g.displayName}&rdquo;:
                              </span>
                              <input
                                type="text"
                                className="form-input"
                                style={{ flex: 1, minWidth: 200 }}
                                value={renameInput}
                                onChange={(e) => setRenameInput(e.target.value)}
                                placeholder="Correct display name..."
                                required
                                autoFocus
                              />
                              <button type="submit" className="btn btn-primary btn-sm">
                                Save Alias
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => { setRenamingGroupKey(''); setRenameInput(''); }}
                              >
                                Cancel
                              </button>
                            </form>
                          </td>
                        </tr>
                      )}

                      {isExpanded && (
                        <tr>
                          <td colSpan={8} style={{ background: 'var(--bg-subtle)', padding: '10px 14px' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                              {g.requests.map(r => {
                                const booked = ['booked', 'allotted'].includes(String(r.status || '').toLowerCase());
                                const refused = String(r.status || '').toLowerCase() === 'refused';
                                const cancelled = String(r.status || '').toLowerCase() === 'cancelled';
                                return (
                                  <div
                                    key={r.id}
                                    style={{
                                      display: 'flex',
                                      justifyContent: 'space-between',
                                      alignItems: 'center',
                                      flexWrap: 'wrap',
                                      gap: 8,
                                      padding: '6px 10px',
                                      borderRadius: 6,
                                      background: 'var(--bg-surface)',
                                      border: '1px solid var(--card-border)',
                                      fontSize: '0.8rem'
                                    }}
                                  >
                                    <div>
                                      <strong>{formatDisplayDate(r.dateFromISO || r.dateFrom)} &rarr; {formatDisplayDate(r.dateToISO || r.dateTo)}</strong>
                                      {' · '}
                                      <span className={`req-bldg-badge ${r.building === 'ORH' ? 'orh' : r.building === 'OGH' ? 'ogh' : 'other'}`}>
                                        {r.building}
                                      </span>
                                      {' · '}
                                      <span>{r.guestName}</span>
                                      {r.referringOfficer && (
                                        <span style={{ color: 'var(--text-muted)' }}> (Ref: {r.referringOfficer})</span>
                                      )}
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                      <span>Asked: <strong>{r.roomsAsked}</strong></span>
                                      <span className={`req-status-badge ${booked ? 'booked' : (refused || cancelled) ? 'refused' : 'pending'}`}>
                                        {booked
                                          ? `Booked${r.allottedRooms ? ` (${r.allottedRooms})` : ''}`
                                          : cancelled
                                            ? 'Cancelled'
                                            : refused
                                              ? 'Refused'
                                              : 'Pending'}
                                      </span>
                                      {onEditRequest && (
                                        <button
                                          type="button"
                                          className="btn btn-secondary btn-sm"
                                          style={{ padding: '2px 8px', fontSize: '0.74rem' }}
                                          onClick={() => onEditRequest(r)}
                                          title="Edit this request in Google Sheet"
                                        >
                                          <Pencil size={12} />
                                          <span>Edit</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
