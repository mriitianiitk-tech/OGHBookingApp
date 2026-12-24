import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  RefreshCw,
  CalendarDays,
  CheckCircle2,
  Clock,
  Zap,
  Search,
  X,
  Link2,
  Building,
  BedDouble,
  ClipboardList,
  AlertCircle,
  Settings2,
  RotateCcw,
  History,
  ArrowUpDown,
  Users,
  XCircle,
  ChevronDown,
  Ban,
  ArrowLeftRight,
  Pencil
} from 'lucide-react';
import LinkBookingModal from './LinkBookingModal';
import EditRequestModal from './EditRequestModal';
import RequesterSummary from './RequesterSummary';
import { DEFAULT_RANK_PRIORITY } from '../services/storageService';
import {
  buildDateWiseSummary,
  formatDisplayDate,
  getDashboardCategoryBucket,
  mapSheetCategoryToApp,
  parseRemarksDetails
} from '../services/requestsService';

export default function RequestsView({
  requests = [],
  rooms = [],
  rankPriority = DEFAULT_RANK_PRIORITY,
  requesterAliases = {},
  onUpdateRequesterAliases,
  scriptUrl = '',
  isLoading = false,
  syncError = '',
  lastFetchedAt = '',
  onSaveScriptUrl,
  onRefresh,
  onQuickBook,
  onLinkExistingBooking,
  onRefuseRequest,
  onCancelRequest,
  onResetRequestStatus,
  onUpdateRequest,
  onSyncBookingTimes
}) {
  const [subView, setSubView] = useState('requests'); // 'requests' | 'requesters'
  const [buildingFilter, setBuildingFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'BOOKED' | 'REFUSED' | 'CANCELLED'
  const [sortBy, setSortBy] = useState('sheet'); // 'sheet' | 'rank' | 'date' | 'rooms'
  const [showPast, setShowPast] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDateFilter, setSelectedDateFilter] = useState('');
  const [showConfig, setShowConfig] = useState(!scriptUrl);
  const [urlInput, setUrlInput] = useState(scriptUrl);
  const [linkingRequest, setLinkingRequest] = useState(null);
  const [editingRequest, setEditingRequest] = useState(null);
  const [openActionMenuId, setOpenActionMenuId] = useState(null);
  const actionMenuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (actionMenuRef.current && !actionMenuRef.current.contains(e.target)) {
        setOpenActionMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const now = new Date();
  const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const isPastRequest = (req) => {
    const endISO = req.dateToISO || req.dateFromISO;
    return Boolean(endISO && endISO < todayISO);
  };

  const availableBuildings = useMemo(() => {
    const set = new Set();
    requests.forEach(r => {
      if (r.building) set.add(r.building);
    });
    const list = Array.from(set);
    list.sort((a, b) => {
      if (a === 'OGH') return -1;
      if (b === 'OGH') return 1;
      if (a === 'ORH') return -1;
      if (b === 'ORH') return 1;
      return a.localeCompare(b);
    });
    return list;
  }, [requests]);

  const isBookedStatus = (status) => {
    const s = String(status || '').trim().toLowerCase();
    return s === 'booked' || s === 'allotted';
  };

  const isRefusedStatus = (status) => {
    return String(status || '').trim().toLowerCase() === 'refused';
  };

  const isCancelledStatus = (status) => {
    return String(status || '').trim().toLowerCase() === 'cancelled';
  };

  const isPendingStatus = (status) =>
    !isBookedStatus(status) && !isRefusedStatus(status) && !isCancelledStatus(status);

  // Requests filtered by building + past visibility (used for Dashboard KPIs & Date-wise summary)
  const buildingScopedRequests = useMemo(() => {
    return requests.filter(r => {
      if (buildingFilter !== 'ALL' && r.building !== buildingFilter) return false;
      if (!showPast && isPastRequest(r)) return false;
      return true;
    });
  }, [requests, buildingFilter, showPast, todayISO]);

  const pastRequestsCount = useMemo(() => {
    return requests.filter(r => {
      if (buildingFilter !== 'ALL' && r.building !== buildingFilter) return false;
      return isPastRequest(r);
    }).length;
  }, [requests, buildingFilter, todayISO]);

  // 1. Rank score: prefers Sheet's editable Rank Config priority (Col T), falls back to app's rankPriority list
  const getRankScore = (req) => {
    if (typeof req?.rankPriority === 'number' && !isNaN(req.rankPriority) && req.rankPriority > 0) {
      return req.rankPriority;
    }
    const val = String(req?.rank || '').trim().toLowerCase();
    if (!val) return 9999;
    const exactIdx = rankPriority.findIndex(r => r.toLowerCase() === val);
    if (exactIdx !== -1) return exactIdx + 1;
    const partialIdx = rankPriority.findIndex(
      r => val.includes(r.toLowerCase()) || r.toLowerCase().includes(val)
    );
    return partialIdx !== -1 ? partialIdx + 1 : 9998;
  };

  // 2. Category tie-breaker: On Duty (1) > Self / Personal (2) > Guest (3) > Other (4)
  const getCategoryScore = (catStr) => {
    const c = String(catStr || '').trim().toLowerCase();
    if (c.includes('duty')) return 1;
    if (c === 'self' || c.includes('personal')) return 2;
    if (c.includes('guest')) return 3;
    return 4;
  };

  // 3. Option 1 Comparator: Rank Priority -> Category -> Earlier Request Received At (FCFS) -> Sheet row
  const compareByOption1Priority = (a, b) => {
    const rankDiff = getRankScore(a) - getRankScore(b);
    if (rankDiff !== 0) return rankDiff;
    const catDiff = getCategoryScore(a.category) - getCategoryScore(b.category);
    if (catDiff !== 0) return catDiff;
    const fcfsDiff = (a.receivedAtMs || Number.MAX_SAFE_INTEGER) - (b.receivedAtMs || Number.MAX_SAFE_INTEGER);
    if (fcfsDiff !== 0) return fcfsDiff;
    return (a.rowIndex || 0) - (b.rowIndex || 0);
  };

  // Requests filtered by building + status + search + optional date click, then sorted
  const filteredRequests = useMemo(() => {
    const list = buildingScopedRequests.filter(r => {
      const booked = isBookedStatus(r.status);
      const refused = isRefusedStatus(r.status);
      const cancelled = isCancelledStatus(r.status);
      if (statusFilter === 'ACTIVE' && (refused || cancelled)) return false;
      if (statusFilter === 'PENDING' && (booked || refused || cancelled)) return false;
      if (statusFilter === 'BOOKED' && !booked) return false;
      if (statusFilter === 'REFUSED' && !refused) return false;
      if (statusFilter === 'CANCELLED' && !cancelled) return false;

      if (selectedDateFilter) {
        if (!r.dateFromISO || !r.dateToISO) return false;
        if (selectedDateFilter < r.dateFromISO || selectedDateFilter > r.dateToISO) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = [
          r.guestName,
          r.referringOfficer,
          r.rank,
          r.remarks,
          r.building,
          r.category,
          r.allottedRooms
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    if (sortBy === 'rank') {
      return [...list].sort(compareByOption1Priority);
    }
    if (sortBy === 'date') {
      return [...list].sort((a, b) => (a.dateFromISO || '').localeCompare(b.dateFromISO || ''));
    }
    if (sortBy === 'rooms') {
      return [...list].sort((a, b) => (Number(b.roomsAsked) || 1) - (Number(a.roomsAsked) || 1));
    }
    return list;
  }, [buildingScopedRequests, statusFilter, searchQuery, selectedDateFilter, sortBy, rankPriority]);

  const datePriorityMeta = useMemo(() => {
    if (!selectedDateFilter) return {};

    // Compare all active (Booked + Pending) OGH & ORH requests overlapping the selected date
    const activeOnDate = requests
      .filter(r => {
        if (isRefusedStatus(r.status) || isCancelledStatus(r.status)) return false;
        if (!r.dateFromISO) return false;
        const endISO = r.dateToISO || r.dateFromISO;
        return selectedDateFilter >= r.dateFromISO && selectedDateFilter <= endISO;
      })
      .sort(compareByOption1Priority);

    const meta = {};
    const toDayNum = (iso) => Math.floor(new Date(`${iso}T00:00:00`).getTime() / 86400000);

    activeOnDate.forEach((req, idx) => {
      const booked = isBookedStatus(req.status);
      const outrankedBooked = !booked
        ? activeOnDate.slice(idx + 1).filter(other => isBookedStatus(other.status))
        : [];
      const higherPending = booked
        ? activeOnDate.slice(0, idx).filter(other => !isBookedStatus(other.status))
        : [];

      const startDay = toDayNum(req.dateFromISO);
      const endDay = toDayNum(req.dateToISO || req.dateFromISO);
      const curDay = toDayNum(selectedDateFilter);
      const totalDays = Math.max(1, endDay - startDay + 1);
      const dayIndex = Math.min(totalDays, Math.max(1, curDay - startDay + 1));

      meta[req.id] = {
        orderNum: idx + 1,
        outranksBookedCount: outrankedBooked.length,
        outrankedByPendingCount: higherPending.length,
        stayLabel: `Day ${dayIndex} of ${totalDays}`
      };
    });

    return meta;
  }, [requests, selectedDateFilter, rankPriority]);

  // Dashboard KPI metrics
  const kpis = useMemo(() => {
    const stats = {
      totalRequests: buildingScopedRequests.length,
      pendingRequests: 0,
      bookedRequests: 0,
      refusedRequests: 0,
      cancelledRequests: 0,
      totalRooms: 0,
      pendingRooms: 0,
      bookedRooms: 0,
      refusedRooms: 0,
      cancelledRooms: 0,
      byCategory: {
        'On Duty': { req: 0, rooms: 0 },
        Personal: { req: 0, rooms: 0 },
        Guest: { req: 0, rooms: 0 },
        Unspecified: { req: 0, rooms: 0 }
      }
    };

    buildingScopedRequests.forEach(r => {
      const roomsCount = Number(r.roomsAsked) || 1;
      const booked = isBookedStatus(r.status);
      const refused = isRefusedStatus(r.status);
      const cancelled = isCancelledStatus(r.status);
      const bucket = getDashboardCategoryBucket(r.category);

      stats.totalRooms += roomsCount;
      if (booked) {
        stats.bookedRequests += 1;
        stats.bookedRooms += roomsCount;
      } else if (refused) {
        stats.refusedRequests += 1;
        stats.refusedRooms += roomsCount;
      } else if (cancelled) {
        stats.cancelledRequests += 1;
        stats.cancelledRooms += roomsCount;
      } else {
        stats.pendingRequests += 1;
        stats.pendingRooms += roomsCount;
      }

      stats.byCategory[bucket].req += 1;
      stats.byCategory[bucket].rooms += roomsCount;
    });

    return stats;
  }, [buildingScopedRequests]);

  // Date-wise summary (Date From inclusive AND Date To inclusive; corresponds with buildingFilter, statusFilter & showPast)
  const dateSummary = useMemo(() => {
    const scoped =
      statusFilter === 'PENDING'
        ? buildingScopedRequests.filter(r => isPendingStatus(r.status))
        : statusFilter === 'BOOKED'
          ? buildingScopedRequests.filter(r => isBookedStatus(r.status))
          : statusFilter === 'REFUSED'
            ? buildingScopedRequests.filter(r => isRefusedStatus(r.status))
            : statusFilter === 'CANCELLED'
              ? buildingScopedRequests.filter(r => isCancelledStatus(r.status))
              : buildingScopedRequests;
    const summary = buildDateWiseSummary(scoped);
    return showPast ? summary : summary.filter(row => row.date >= todayISO);
  }, [buildingScopedRequests, statusFilter, showPast, todayISO]);

  const handleSaveUrl = (e) => {
    e.preventDefault();
    onSaveScriptUrl(urlInput.trim());
    setShowConfig(false);
  };

  const handleQuickBookClick = (req, isChanging = false) => {
    const parsed = parseRemarksDetails(req.remarks, req.checkInTime, req.checkOutTime, req.contactNo);
    const dateFrom = req.dateFromISO || new Date().toISOString().slice(0, 10);
    const dateTo = req.dateToISO || dateFrom;

    onQuickBook({
      rowIndex: req.rowIndex,
      requestId: req.id,
      building: req.building || 'OGH',
      category: mapSheetCategoryToApp(req.category),
      name: req.guestName || '',
      reference: req.rank ? `${req.referringOfficer} (${req.rank})` : (req.referringOfficer || ''),
      mobile: parsed.mobile || '',
      place: '',
      arrivalFrom: '',
      checkIn: `${dateFrom}T${parsed.checkInTime}`,
      checkOut: `${dateTo}T${parsed.checkOutTime}`,
      roomsAsked: req.roomsAsked || 1,
      remarks: req.remarks || '',
      detectedCheckIn: parsed.detectedCheckIn,
      detectedCheckOut: parsed.detectedCheckOut,
      isChangingBooking: isChanging,
      previousAllottedRooms: req.allottedRooms || ''
    });
  };

  const formatWeekday = (isoDate) => {
    const d = new Date(`${isoDate}T00:00:00`);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-IN', { weekday: 'short' });
  };

  return (
    <div className="requests-view-wrapper">
      {/* Sub-view Switcher: Requests & Dates vs Requester Summary */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div className="segmented-tabs compact-tabs">
          <button
            type="button"
            className={`segmented-tab ${subView === 'requests' ? 'active' : ''}`}
            onClick={() => setSubView('requests')}
          >
            <ClipboardList size={14} />
            <span>Requests &amp; Dates</span>
          </button>
          <button
            type="button"
            className={`segmented-tab ${subView === 'requesters' ? 'active' : ''}`}
            onClick={() => setSubView('requesters')}
          >
            <Users size={14} />
            <span>Requester Summary</span>
          </button>
        </div>

        {lastFetchedAt && !syncError && (
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Last synced: <strong>{lastFetchedAt}</strong>
          </div>
        )}
      </div>

      {/* Top Bar: Building Filter, Status Filter, Search & Sync */}
      <div className="clean-top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {/* Dynamic Location / Building Filter */}
          {availableBuildings.length <= 3 ? (
            <div className="segmented-tabs">
              {['ALL', ...availableBuildings].map(b => (
                <button
                  key={b}
                  className={`segmented-tab ${buildingFilter === b ? 'active' : ''}`}
                  onClick={() => setBuildingFilter(b)}
                >
                  <Building size={14} />
                  <span>
                    {b === 'ALL' ? 'All' : b}{' '}
                    <span className="tab-count">
                      ({b === 'ALL' ? requests.length : requests.filter(r => r.building === b).length})
                    </span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <select
              className="custom-select-compact"
              value={buildingFilter}
              onChange={(e) => setBuildingFilter(e.target.value)}
              title="Filter by Rest House / Location"
            >
              <option value="ALL">All Locations ({requests.length})</option>
              {availableBuildings.map(b => (
                <option key={b} value={b}>
                  {b} ({requests.filter(r => r.building === b).length})
                </option>
              ))}
            </select>
          )}

          {subView === 'requests' && (
            <>
              {/* Pending / All Filter */}
              <div className="segmented-tabs">
                <button
                  className={`segmented-tab ${statusFilter === 'ALL' ? 'active' : ''}`}
                  onClick={() => setStatusFilter('ALL')}
                >
                  <span>All ({buildingScopedRequests.length})</span>
                </button>
                <button
                  className={`segmented-tab ${statusFilter === 'PENDING' ? 'active' : ''}`}
                  onClick={() => setStatusFilter('PENDING')}
                >
                  <Clock size={14} />
                  <span>Pending Only ({kpis.pendingRequests})</span>
                </button>
              </div>

              {/* Show Past Toggle */}
              <button
                type="button"
                className={`btn btn-sm ${showPast ? 'btn-accent' : 'btn-secondary'}`}
                onClick={() => setShowPast(prev => !prev)}
                title="Show or hide past dates and past requests"
              >
                <History size={14} />
                <span>{showPast ? 'Showing Past' : `Show Past (${pastRequestsCount})`}</span>
              </button>
            </>
          )}
        </div>

        {/* Right Actions: Search, Refresh, Script Setup */}
        <div className="clean-action-toolbar">
          {subView === 'requests' && (
            <div className="search-pill-box">
              <Search size={14} className="search-pill-icon" />
              <input
                type="text"
                className="search-pill-input"
                placeholder="Search guest, officer, remarks..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="search-pill-clear"
                  onClick={() => setSearchQuery('')}
                  title="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          )}

          <button
            className="btn btn-primary btn-sm"
            onClick={onRefresh}
            disabled={isLoading || !scriptUrl}
            title="Sync latest requests from Google Sheet"
          >
            <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
            <span>{isLoading ? 'Syncing...' : 'Sync Sheet'}</span>
          </button>

          {onSyncBookingTimes && (
            <button
              className="btn btn-secondary btn-sm"
              onClick={onSyncBookingTimes}
              disabled={isLoading}
              title="Fix saved room booking timings from Google Sheet"
            >
              <Clock size={14} />
              <span>Sync Times</span>
            </button>
          )}

          <button
            className={`btn btn-sm ${showConfig ? 'btn-accent' : 'btn-secondary'}`}
            onClick={() => {
              setUrlInput(scriptUrl);
              setShowConfig(prev => !prev);
            }}
            title="Configure Google Apps Script Web App URL"
          >
            <Settings2 size={14} />
            <span>Sheet Link</span>
          </button>
        </div>
      </div>

      {/* Apps Script Configuration Panel */}
      {showConfig && (
        <div className="req-config-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <h4 style={{ fontSize: '0.92rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Link2 size={16} color="var(--primary)" />
              <span>Google Apps Script Web App Connection</span>
            </h4>
            {scriptUrl && (
              <button className="btn-close" onClick={() => setShowConfig(false)}>
                <X size={16} />
              </button>
            )}
          </div>
          <form onSubmit={handleSaveUrl} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="url"
              className="form-input"
              style={{ flex: 1, minWidth: 260 }}
              placeholder="https://script.google.com/macros/s/.../exec"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              required
            />
            <button type="submit" className="btn btn-primary btn-sm">
              Save &amp; Sync
            </button>
          </form>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 8, lineHeight: 1.5 }}>
            Deploy <code>google-apps-script/Code.gs</code> inside your Google Sheet (<strong>Extensions &rarr; Apps Script &rarr; Deploy &rarr; Web app</strong>, Execute as: <em>Me</em>, Access: <em>Anyone</em>) and paste the Web App URL above.
          </p>
        </div>
      )}

      {/* Sync Error */}
      {syncError && (
        <div className="req-error-banner">
          <AlertCircle size={16} />
          <span>{syncError}</span>
        </div>
      )}

      {subView === 'requesters' ? (
        <RequesterSummary
          requests={buildingFilter === 'ALL' ? requests : requests.filter(r => r.building === buildingFilter)}
          aliases={requesterAliases}
          onUpdateAliases={onUpdateRequesterAliases}
          onEditRequest={onUpdateRequest ? (req) => setEditingRequest(req) : undefined}
        />
      ) : (
        <>
          {/* KPI Dashboard Cards */}
      <div className="req-kpi-grid">
        <div className="req-kpi-card">
          <div className="req-kpi-label">
            <ClipboardList size={15} />
            <span>Total Requests</span>
          </div>
          <div className="req-kpi-value">{kpis.totalRequests}</div>
          <div className="req-kpi-sub">
            <span className="req-pill pending">{kpis.pendingRequests} Pending</span>
            <span className="req-pill booked">{kpis.bookedRequests} Booked</span>
            {kpis.refusedRequests > 0 && (
              <span className="req-pill refused">{kpis.refusedRequests} Refused</span>
            )}
            {kpis.cancelledRequests > 0 && (
              <span className="req-pill refused">{kpis.cancelledRequests} Cancelled</span>
            )}
          </div>
        </div>

        <div className="req-kpi-card">
          <div className="req-kpi-label">
            <BedDouble size={15} />
            <span>Total Rooms Asked</span>
          </div>
          <div className="req-kpi-value">{kpis.totalRooms}</div>
          <div className="req-kpi-sub">
            <span className="req-pill pending">{kpis.pendingRooms} Pending</span>
            <span className="req-pill booked">{kpis.bookedRooms} Allotted</span>
          </div>
        </div>

        <div className="req-kpi-card">
          <div className="req-kpi-label">
            <span>Category Breakdown (Rooms)</span>
          </div>
          <div className="req-cat-breakdown">
            <div>
              <span className="cat-dot duty" /> On Duty: <strong>{kpis.byCategory['On Duty'].rooms}</strong>{' '}
              <span className="muted">({kpis.byCategory['On Duty'].req} req)</span>
            </div>
            <div>
              <span className="cat-dot private" /> Personal / Self: <strong>{kpis.byCategory.Personal.rooms}</strong>{' '}
              <span className="muted">({kpis.byCategory.Personal.req} req)</span>
            </div>
            <div>
              <span className="cat-dot guest" /> Guest: <strong>{kpis.byCategory.Guest.rooms}</strong>{' '}
              <span className="muted">({kpis.byCategory.Guest.req} req)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Date-Wise Room Summary (Date From & Date To Inclusive) */}
      <div className="req-section-card">
        <div className="req-section-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CalendarDays size={18} color="var(--primary)" />
            <div>
              <h3 style={{ fontSize: '0.98rem', fontWeight: 700 }}>
                Date-Wise Rooms Requested Summary
              </h3>
              <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                Inclusive of both Date From &amp; Date To. Click any date row to filter requests below.
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <select
              className="custom-select-compact"
              value={buildingFilter}
              onChange={(e) => setBuildingFilter(e.target.value)}
              title="Select Rest House for Summary & Requests"
            >
              <option value="ALL">All Rest Houses</option>
              {availableBuildings.map(b => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>

            {selectedDateFilter && (
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedDateFilter('')}
              >
                <X size={13} />
                <span>Clear Date ({formatDisplayDate(selectedDateFilter)})</span>
              </button>
            )}
          </div>
        </div>

        {dateSummary.length === 0 ? (
          <div className="empty-rooms-state" style={{ padding: 24 }}>
            No date-wise request data to display.
          </div>
        ) : (
          <div className="req-table-scroll">
            <table className="req-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Requests</th>
                  <th>Rooms Requested</th>
                  <th>Booking Pending</th>
                  <th>Rooms Booked</th>
                </tr>
              </thead>
              <tbody>
                {dateSummary.map(row => {
                  const isSelected = selectedDateFilter === row.date;
                  const isPastRow = row.date < todayISO;
                  return (
                    <tr
                      key={row.date}
                      className={`${isSelected ? 'req-row-selected' : 'req-row-clickable'} ${isPastRow ? 'is-past' : ''}`}
                      onClick={() => setSelectedDateFilter(isSelected ? '' : row.date)}
                    >
                      <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                        {formatDisplayDate(row.date)}{' '}
                        <span style={{ fontWeight: 500, color: 'var(--text-muted)', fontSize: '0.76rem' }}>
                          ({formatWeekday(row.date)})
                        </span>
                      </td>
                      <td>{row.totalRequests}</td>
                      <td>
                        <span className="req-rooms-count">{row.totalRooms}</span>
                      </td>
                      <td>
                        <span className="req-pill pending">{row.pendingRooms}</span>
                      </td>
                      <td>
                        <span className="req-pill booked">{row.bookedRooms}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Requests Received List */}
      <div className="req-section-card">
        <div className="req-section-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ClipboardList size={18} color="var(--primary)" />
            <h3 style={{ fontSize: '0.98rem', fontWeight: 700 }}>
              Requests Received ({filteredRequests.length})
            </h3>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <select
              className="custom-select-compact"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              title="Filter requests by status"
            >
              <option value="ALL">Status: All ({buildingScopedRequests.length})</option>
              <option value="ACTIVE">Active (Booked + Pending) ({kpis.bookedRequests + kpis.pendingRequests})</option>
              <option value="PENDING">Pending ({kpis.pendingRequests})</option>
              <option value="BOOKED">Booked ({kpis.bookedRequests})</option>
              <option value="REFUSED">Refused ({kpis.refusedRequests})</option>
              <option value="CANCELLED">Cancelled ({kpis.cancelledRequests})</option>
            </select>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <ArrowUpDown size={14} color="var(--text-muted)" />
              <select
                className="custom-select-compact"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                title="Sort requests"
              >
                <option value="sheet">Sort: Sheet Order</option>
                <option value="rank">Sort: Rank Priority</option>
                <option value="date">Sort: Check-in Date</option>
                <option value="rooms">Sort: Rooms Asked</option>
              </select>
            </div>
          </div>
        </div>

        {filteredRequests.length === 0 ? (
          <div className="empty-rooms-state" style={{ padding: 28 }}>
            {!scriptUrl
              ? 'Connect your Google Apps Script Web App URL above to load requests.'
              : 'No requests match the selected filters.'}
          </div>
        ) : (
          <div className="req-cards-list">
            {filteredRequests.map(req => {
              const booked = isBookedStatus(req.status);
              const refused = isRefusedStatus(req.status);
              const cancelled = isCancelledStatus(req.status);
              const pending = !booked && !refused && !cancelled;
              const past = isPastRequest(req);
              const parsed = parseRemarksDetails(req.remarks, req.checkInTime, req.checkOutTime, req.contactNo);
              const menuOpen = openActionMenuId === req.id;

              // Resolve allotted room numbers (from req.allottedRooms or matching Room Matrix bookings)
              let allottedRoomTokens = String(req.allottedRooms || '')
                .split(',')
                .map(s => s.trim())
                .filter(Boolean);
              if (booked && allottedRoomTokens.length === 0 && rooms.length > 0) {
                const reqStart = req.dateFromISO ? new Date(`${req.dateFromISO}T00:00:00`).getTime() : 0;
                const reqEnd = req.dateToISO ? new Date(`${req.dateToISO}T23:59:59`).getTime() : 0;
                const matched = [];
                rooms.forEach(rm => {
                  const hasMatch = (rm.bookings || []).some(b => {
                    if (b.requestId && b.requestId === req.id) return true;
                    if (!req.guestName || !b.name) return false;
                    const sameName = b.name.toLowerCase().includes(req.guestName.toLowerCase().split(',')[0].trim());
                    if (!sameName) return false;
                    if (!reqStart || !reqEnd) return true;
                    const bStart = new Date(b.checkIn).getTime();
                    const bEnd = new Date(b.checkOut).getTime();
                    return bStart <= reqEnd && bEnd >= reqStart;
                  });
                  if (hasMatch) matched.push(`${rm.building}-${rm.id}`);
                });
                allottedRoomTokens = matched;
              }

              return (
                <div key={req.id} className={`req-item-card ${booked ? 'is-booked' : (refused || cancelled) ? 'is-refused' : ''} ${past ? 'is-past' : ''}`}>
                  <div className="req-item-main">
                    <div className="req-item-top">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span className={`req-status-badge ${booked ? 'booked' : (refused || cancelled) ? 'refused' : 'pending'}`}>
                          {booked ? <CheckCircle2 size={13} /> : refused ? <XCircle size={13} /> : cancelled ? <Ban size={13} /> : <Clock size={13} />}
                          <span>{booked ? 'Booked' : refused ? 'Refused' : cancelled ? 'Cancelled' : 'Pending'}</span>
                        </span>
                        {booked && allottedRoomTokens.length > 0 && allottedRoomTokens.map(roomTag => (
                          <span key={roomTag} className="req-allotted-room-pill">
                            Room {roomTag}
                          </span>
                        ))}
                        <span className={`req-bldg-badge ${req.building === 'ORH' ? 'orh' : req.building === 'OGH' ? 'ogh' : 'other'}`}>
                          {req.building}
                        </span>
                        <span className="req-cat-badge">
                          {req.category || 'Unspecified'}
                          {String(req.category || '').toLowerCase() === 'self' ? ' → Personal' : ''}
                        </span>
                        <span className="req-rooms-badge">
                          <BedDouble size={13} />
                          <span>{req.roomsAsked} {req.roomsAsked === 1 ? 'Room' : 'Rooms'}</span>
                        </span>
                        {selectedDateFilter && datePriorityMeta[req.id] && (
                          <>
                            <span className="req-priority-num-badge" title={`Rank Priority: ${getRankScore(req)}`}>
                              #{datePriorityMeta[req.id].orderNum} • P{getRankScore(req)}
                            </span>
                            <span className="req-stay-day-badge">
                              {datePriorityMeta[req.id].stayLabel}
                            </span>
                            {datePriorityMeta[req.id].outranksBookedCount > 0 && (
                              <span className="req-bump-alert-badge">
                                ⚡ Outranks {datePriorityMeta[req.id].outranksBookedCount} booked
                              </span>
                            )}
                            {datePriorityMeta[req.id].outrankedByPendingCount > 0 && (
                              <span className="req-shift-candidate-badge">
                                ⇄ Shift candidate ({datePriorityMeta[req.id].outrankedByPendingCount} higher pending)
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      <div className="req-dates-chip">
                        <CalendarDays size={13} />
                        <span>
                          {formatDisplayDate(req.dateFromISO || req.dateFrom)} &rarr; {formatDisplayDate(req.dateToISO || req.dateTo)}
                        </span>
                      </div>
                    </div>

                    <div className="req-guest-title">{req.guestName}</div>

                    <div className="req-meta-row">
                      {req.referringOfficer && (
                        <span>
                          <strong>Ref:</strong> {req.referringOfficer}
                          {req.rank ? ` (${req.rank})` : ''}
                        </span>
                      )}
                      {(parsed.detectedCheckIn || parsed.detectedCheckOut) && (
                        <span className="req-time-hint">
                          Detected Time: {parsed.checkInTime} &rarr; {parsed.checkOutTime}
                        </span>
                      )}
                    </div>

                    {req.remarks && (
                      <div className="req-remarks-box">
                        <strong>Remarks:</strong> {req.remarks}
                      </div>
                    )}

                    {booked && (req.allottedRooms || req.bookedAt) && (
                      <div className="req-allotted-info">
                        <CheckCircle2 size={14} />
                        <span>
                          Allotted Rooms: <strong>{req.allottedRooms || 'Confirmed'}</strong>
                          {req.bookedAt ? ` • Booked at ${req.bookedAt}` : ''}
                        </span>
                      </div>
                    )}

                    {(refused || cancelled) && (
                      <div className="req-refused-info">
                        {cancelled ? <Ban size={14} /> : <XCircle size={14} />}
                        <span>
                          {cancelled ? 'Cancelled' : 'Refused'}
                          {req.allottedRooms ? `: ${req.allottedRooms}` : ''}
                          {req.bookedAt ? ` • ${req.bookedAt}` : ''}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="req-item-actions" ref={menuOpen ? actionMenuRef : undefined}>
                    {pending && (
                      <>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => handleQuickBookClick(req, false)}
                          title="Open Multi-Room Booking pre-filled with this request"
                        >
                          <Zap size={14} />
                          <span>Quick Book</span>
                        </button>

                        {onLinkExistingBooking && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => setLinkingRequest(req)}
                            title="Link to an existing booking in the Room Matrix"
                          >
                            <Link2 size={14} />
                            <span>Link Existing</span>
                          </button>
                        )}
                      </>
                    )}

                    {booked && (
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleQuickBookClick(req, true)}
                        title="Change allotted rooms or dates for this booked request"
                      >
                        <ArrowLeftRight size={14} />
                        <span>Change Booking</span>
                      </button>
                    )}

                    {/* Unified Actions Dropdown */}
                    <div className="dropdown-anchor">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setOpenActionMenuId(menuOpen ? null : req.id)}
                      >
                        <span>Actions</span>
                        <ChevronDown size={13} />
                      </button>

                      {menuOpen && (
                        <div className="dropdown-popover right">
                          {onUpdateRequest && (
                            <button
                              type="button"
                              className="dropdown-item"
                              onClick={() => { setOpenActionMenuId(null); setEditingRequest(req); }}
                            >
                              <Pencil size={14} color="var(--primary)" />
                              <span>Edit Request</span>
                            </button>
                          )}

                          {(refused || cancelled) && (
                            <button
                              type="button"
                              className="dropdown-item"
                              onClick={() => { setOpenActionMenuId(null); handleQuickBookClick(req, false); }}
                            >
                              <Zap size={14} color="var(--primary)" />
                              <span>Book Again</span>
                            </button>
                          )}

                          {booked && (
                            <button
                              type="button"
                              className="dropdown-item"
                              onClick={() => { setOpenActionMenuId(null); handleQuickBookClick(req, true); }}
                            >
                              <ArrowLeftRight size={14} color="var(--primary)" />
                              <span>Change Booking</span>
                            </button>
                          )}

                          {pending && onRefuseRequest && (
                            <button
                              type="button"
                              className="dropdown-item danger"
                              onClick={() => { setOpenActionMenuId(null); onRefuseRequest(req); }}
                            >
                              <XCircle size={14} />
                              <span>Refuse Request</span>
                            </button>
                          )}

                          {(pending || booked) && onCancelRequest && (
                            <button
                              type="button"
                              className="dropdown-item danger"
                              onClick={() => { setOpenActionMenuId(null); onCancelRequest(req); }}
                            >
                              <Ban size={14} />
                              <span>{booked ? 'Cancel Booking & Request' : 'Cancel Request'}</span>
                            </button>
                          )}

                          {!pending && onResetRequestStatus && (
                            <button
                              type="button"
                              className="dropdown-item"
                              onClick={() => { setOpenActionMenuId(null); onResetRequestStatus(req); }}
                            >
                              <RotateCcw size={14} />
                              <span>Mark Pending</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Link Existing Booking Modal */}
      <LinkBookingModal
        isOpen={Boolean(linkingRequest)}
        onClose={() => setLinkingRequest(null)}
        request={linkingRequest}
        rooms={rooms}
        onConfirmLink={onLinkExistingBooking}
      />
        </>
      )}

      {/* Edit Request Modal (shared by Requests tab and Requester Summary) */}
      <EditRequestModal
        isOpen={Boolean(editingRequest)}
        onClose={() => setEditingRequest(null)}
        request={editingRequest}
        rooms={rooms}
        availableBuildings={availableBuildings}
        onSave={onUpdateRequest}
      />
    </div>
  );
}
