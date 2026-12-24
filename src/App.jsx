import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  getInitialLocalRooms, 
  saveLocalRooms, 
  getStoredRoomConfigs, 
  saveRoomConfigs,
  syncRoomConfigsFromRooms,
  mergeMissingDefaultLocations,
  getStoredCardSettings,
  saveCardSettings,
  getStoredRankPriority,
  saveRankPriority,
  getStoredRequesterAliases,
  saveRequesterAliases,
  getStoredLocationAliases,
  saveLocationAliases,
  resolveLocationAlias
} from './services/storageService';
import { 
  fetchCloudRooms, 
  saveCloudRooms, 
  subscribeToCloudChanges,
  fetchRequesterAliases,
  saveCloudRequesterAliases,
  fetchCloudScriptUrl,
  saveCloudScriptUrl,
  fetchLocationAliases,
  saveCloudLocationAliases
} from './services/supabaseClient';
import { STORAGE_KEYS } from './constants/initialRooms';
import {
  getRequestsScriptUrl,
  saveRequestsScriptUrl,
  getCachedRequests,
  saveCachedRequests,
  fetchSheetRequests,
  updateSheetRequestStatus,
  updateSheetRequestFields,
  normalizeToISODate,
  parseRemarksDetails,
  getCachedPravasBookings,
  fetchPravasBookings
} from './services/requestsService';

// Components
import Navbar from './components/Navbar';
import StatsOverview from './components/StatsOverview';
import RoomGrid from './components/RoomGrid';
import RequestsView from './components/RequestsView';
import BookingModal from './components/BookingModal';
import MultiRoomModal from './components/MultiRoomModal';
import SearchModal from './components/SearchModal';
import TimelineView from './components/TimelineView';
import AllotmentAssistant from './components/AllotmentAssistant';
import ReportsModal from './components/ReportsModal';
import SettingsModal from './components/SettingsModal';
import AllotmentSlipModal from './components/AllotmentSlipModal';
import RoomManagerModal from './components/RoomManagerModal';
import BatchReassignModal from './components/BatchReassignModal';
import LoginScreen from './components/LoginScreen';

export default function App() {
  // Authentication & Theme State
  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    return localStorage.getItem(STORAGE_KEYS.LOGIN) === 'true';
  });

  const [theme, setTheme] = useState(() => {
    return localStorage.getItem(STORAGE_KEYS.THEME) || 'light';
  });

  // Building State (OGH vs ORH)
  const [currentBuilding, setCurrentBuilding] = useState('OGH');

  // Rooms and Configs State
  const [rooms, setRooms] = useState(() => getInitialLocalRooms());
  const [roomConfigs, setRoomConfigs] = useState(() => getStoredRoomConfigs());
  const [cardSettings, setCardSettings] = useState(() => getStoredCardSettings());
  const [rankPriority, setRankPriority] = useState(() => getStoredRankPriority());
  const [requesterAliases, setRequesterAliases] = useState(() => getStoredRequesterAliases());
  const [locationAliases, setLocationAliases] = useState(() => getStoredLocationAliases());

  // Cloud Sync State
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState('');

  // Top-level View Tab ('rooms' | 'requests')
  const [activeTab, setActiveTab] = useState('rooms');

  // Google Sheet Requests State
  const [scriptUrl, setScriptUrl] = useState(() => getRequestsScriptUrl());
  const [requests, setRequests] = useState(() => getCachedRequests());
  const [pravasBookings, setPravasBookings] = useState(() => getCachedPravasBookings());
  const [isRequestsLoading, setIsRequestsLoading] = useState(false);
  const [requestsError, setRequestsError] = useState('');
  const [requestsLastSynced, setRequestsLastSynced] = useState('');
  const [quickBookRequest, setQuickBookRequest] = useState(null);

  // Modals Visibility State
  const [bookingModalState, setBookingModalState] = useState({ isOpen: false, roomId: null, preIn: null, preOut: null });
  const [isMultiBookOpen, setIsMultiBookOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isTimelineOpen, setIsTimelineOpen] = useState(false);
  const [isAllotmentOpen, setIsAllotmentOpen] = useState(false);
  const [isReportsOpen, setIsReportsOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isRoomManagerOpen, setIsRoomManagerOpen] = useState(false);
  const [isBatchReassignOpen, setIsBatchReassignOpen] = useState(false);
  const [slipModalState, setSlipModalState] = useState({ isOpen: false, booking: null, room: null });
  const [timeSyncModal, setTimeSyncModal] = useState({
    isOpen: false,
    items: [],
    selectedKeys: []
  });

  // PWA Install State
  const [deferredPrompt, setDeferredPrompt] = useState(null);

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choiceResult = await deferredPrompt.userChoice;
      if (choiceResult.outcome === 'accepted') {
        console.log('User installed PWA');
      }
      setDeferredPrompt(null);
    } else {
      alert(
        'Install on Android / Smartphone:\n\n' +
        '1. Open Chrome or Edge on your phone.\n' +
        '2. Tap the three dots menu (⋮) in the top-right.\n' +
        '3. Select "Install app" or "Add to Home screen".\n\n' +
        'The BLW OGH app icon will appear directly on your home screen!'
      );
    }
  };

  // Apply Theme Attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_KEYS.THEME, theme);
  }, [theme]);

  // Merge helper for cloud rooms (preserves cloud room definitions, tags, priorityScore, added/deleted rooms, and bookings)
  const applyCloudRooms = useCallback((cloudRooms) => {
    const normalized = cloudRooms.map(r => ({
      ...r,
      tags: Array.isArray(r.tags) ? r.tags : [],
      bookings: Array.isArray(r.bookings) ? r.bookings : []
    }));
    const merged = mergeMissingDefaultLocations(normalized);
    setRooms(merged);
    saveLocalRooms(merged);
    setRoomConfigs(prevConfigs => {
      const nextConfigs = syncRoomConfigsFromRooms(merged, prevConfigs);
      saveRoomConfigs(nextConfigs);
      return nextConfigs;
    });
  }, []);

  // Initial Cloud Sync & Realtime Subscription
  useEffect(() => {
    let unsubscribe = null;

    const initCloud = async () => {
      setIsSyncing(true);
      const res = await fetchCloudRooms();
      if (res.success && Array.isArray(res.data) && res.data.length > 0) {
        applyCloudRooms(res.data);
        const now = new Date();
        setLastSyncTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      }
      const aliasRes = await fetchRequesterAliases();
      if (aliasRes.success && aliasRes.data) {
        setRequesterAliases(aliasRes.data);
        saveRequesterAliases(aliasRes.data);
      }
      const scriptRes = await fetchCloudScriptUrl();
      if (scriptRes.success && scriptRes.url) {
        saveRequestsScriptUrl(scriptRes.url);
        setScriptUrl(scriptRes.url);
      }
      const locRes = await fetchLocationAliases();
      if (locRes.success && locRes.data) {
        setLocationAliases(locRes.data);
        saveLocationAliases(locRes.data);
      }
      setIsSyncing(false);

      // Realtime listener
      unsubscribe = subscribeToCloudChanges((cloudRooms) => {
        if (Array.isArray(cloudRooms) && cloudRooms.length > 0) {
          applyCloudRooms(cloudRooms);
          const now = new Date();
          setLastSyncTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        }
      });
    };

    initCloud();

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [applyCloudRooms]);

  // Load Google Sheet Requests & live read-only PRAVAS bookings
  const loadRequestsFromSheet = useCallback(async (overrideUrl) => {
    const targetUrl = (overrideUrl !== undefined ? overrideUrl : scriptUrl).trim();
    if (!targetUrl) return;

    setIsRequestsLoading(true);
    setRequestsError('');
    const [reqRes, pravasRes] = await Promise.all([
      fetchSheetRequests(targetUrl),
      fetchPravasBookings(targetUrl)
    ]);
    if (reqRes.success) {
      setRequests(reqRes.requests);
      setRequestsLastSynced(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    } else {
      setRequestsError(reqRes.error || 'Could not fetch requests from Google Sheet.');
    }
    if (pravasRes.success) {
      setPravasBookings(pravasRes.bookings);
    }
    setIsRequestsLoading(false);
  }, [scriptUrl]);

  useEffect(() => {
    if (isLoggedIn && scriptUrl) {
      loadRequestsFromSheet(scriptUrl);
    }
  }, [isLoggedIn, scriptUrl, loadRequestsFromSheet]);

  const handleSaveScriptUrl = async (newUrl) => {
    const clean = (newUrl || '').trim();
    saveRequestsScriptUrl(clean);
    const effective = getRequestsScriptUrl();
    setScriptUrl(effective);
    await saveCloudScriptUrl(effective);
    if (effective) {
      loadRequestsFromSheet(effective);
    }
  };

  // Sync Helper to persist locally and push to Supabase
  const persistRooms = useCallback(async (updatedRooms) => {
    setRooms(updatedRooms);
    saveLocalRooms(updatedRooms);
    setIsSyncing(true);
    await saveCloudRooms(updatedRooms);
    setIsSyncing(false);
    const now = new Date();
    setLastSyncTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  }, []);

  // Downward Sync: Pull from Supabase Cloud
  const handlePullSync = async () => {
    setIsSyncing(true);
    const res = await fetchCloudRooms();
    if (res.success && Array.isArray(res.data) && res.data.length > 0) {
      applyCloudRooms(res.data);
      const now = new Date();
      setLastSyncTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    } else {
      alert('Cloud pull failed. Check your internet connection.');
    }
    setIsSyncing(false);
  };

  // Upward Sync: Push local rooms to Supabase Cloud
  const handlePushSync = async () => {
    if (!window.confirm('Push your current local bookings UP to Supabase Cloud? This will overwrite cloud data with your local state.')) {
      return;
    }
    setIsSyncing(true);
    const res = await saveCloudRooms(rooms);
    if (res && res.success) {
      const now = new Date();
      setLastSyncTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    } else {
      alert('Cloud push failed. Check your internet connection.');
    }
    setIsSyncing(false);
  };

  // Toggle Dark / Light Theme
  const handleToggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Logout Handler
  const handleLogout = () => {
    localStorage.removeItem(STORAGE_KEYS.LOGIN);
    setIsLoggedIn(false);
  };

  // Save, Update, or Move Single Room Booking
  const handleSaveBooking = (bookingData, editingId, originalLocation = null) => {
    const isMove =
      editingId &&
      originalLocation &&
      (originalLocation.roomId !== bookingData.roomId || originalLocation.building !== bookingData.building);

    const updatedRooms = rooms.map(r => {
      let currentBookings = [...(r.bookings || [])];

      if (isMove && r.id === originalLocation.roomId && r.building === originalLocation.building) {
        currentBookings = currentBookings.filter(b => b.id !== editingId);
        return { ...r, bookings: currentBookings };
      }

      if (r.id === bookingData.roomId && r.building === bookingData.building) {
        if (editingId && !isMove) {
          const index = currentBookings.findIndex(b => b.id === editingId);
          if (index !== -1) {
            currentBookings[index] = { ...bookingData, id: editingId };
          }
        } else {
          currentBookings.push({
            ...bookingData,
            id: editingId || `bk_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`
          });
        }
        return { ...r, bookings: currentBookings };
      }
      return r;
    });

    persistRooms(updatedRooms);
  };

  // Delete Single Booking
  const handleDeleteBooking = (roomId, bookingId) => {
    if (!window.confirm('Are you sure you want to remove this booking?')) return;

    const updatedRooms = rooms.map(r => {
      if (r.id === roomId && r.building === currentBuilding) {
        return {
          ...r,
          bookings: (r.bookings || []).filter(b => b.id !== bookingId)
        };
      }
      return r;
    });

    persistRooms(updatedRooms);
  };

  // Save Multi-Room Delegation Bookings (also handles Quick Book & Change Booking from Requests)
  const handleSaveMultiBookings = async (newBookings, requestMeta = null) => {
    const updatedRooms = rooms.map(r => {
      let nextBookings = [...(r.bookings || [])];

      // If changing booking for an existing request, remove previous bookings tied to this request
      if (requestMeta && requestMeta.isChangingBooking && requestMeta.requestId) {
        const prevTokens = String(requestMeta.previousAllottedRooms || '')
          .split(',')
          .map(s => s.trim())
          .filter(Boolean);
        const roomToken = `${r.building}-${r.id}`;
        nextBookings = nextBookings.filter(b => {
          if (b.requestId && b.requestId === requestMeta.requestId) return false;
          if (prevTokens.includes(roomToken) && b.name === requestMeta.name) return false;
          return true;
        });
      }

      const matchingBookings = newBookings.filter(nb => nb.roomId === r.id && nb.building === r.building);
      if (matchingBookings.length > 0) {
        nextBookings = [
          ...nextBookings,
          ...matchingBookings.map(nb => ({
            ...nb,
            requestId: requestMeta?.requestId || undefined,
            id: `mb_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`
          }))
        ];
      }

      return { ...r, bookings: nextBookings };
    });

    persistRooms(updatedRooms);

    if (requestMeta && requestMeta.rowIndex) {
      const offlineTokens = newBookings.map(b => `${b.building}-${b.roomId}`);
      const customBuilding = requestMeta.targetBuilding || requestMeta.building || 'OGH';
      const customTokens = (requestMeta.customRooms || []).map(cr =>
        cr.includes('-') ? cr : `${customBuilding}-${cr}`
      );
      const allottedRoomsList = [...offlineTokens, ...customTokens];
      const allottedRoomsStr = allottedRoomsList.join(', ');
      const nextStatus = allottedRoomsList.length === 0 ? 'Pending' : 'Booked';
      const bookedAtStr =
        nextStatus === 'Booked'
          ? new Date().toLocaleString('en-IN', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
              hour12: false
            })
          : '';

      // Update local state & cache immediately
      setRequests(prev => {
        const next = prev.map(req =>
          req.rowIndex === requestMeta.rowIndex
            ? { ...req, status: nextStatus, allottedRooms: allottedRoomsStr, bookedAt: bookedAtStr }
            : req
        );
        saveCachedRequests(next);
        return next;
      });

      // Write back to Google Sheet
      const wbRes = await updateSheetRequestStatus({
        scriptUrl,
        rowIndex: requestMeta.rowIndex,
        status: nextStatus,
        allottedRooms: allottedRoomsStr,
        bookedAt: bookedAtStr
      });

      if (!wbRes.success) {
        setRequestsError(`Updated in app, but Google Sheet write-back failed: ${wbRes.error}`);
      }
    }
  };

  // Link an existing manual booking to a pending request and write back to Google Sheet
  const handleLinkExistingBooking = async (request, selectedBookingItems) => {
    if (!request || !request.rowIndex || !selectedBookingItems || selectedBookingItems.length === 0) return;

    const allottedRoomsStr = selectedBookingItems
      .map(item => `${item.building}-${item.roomId}`)
      .join(', ');
    const bookedAtStr = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });

    setRequests(prev => {
      const next = prev.map(req =>
        req.rowIndex === request.rowIndex
          ? { ...req, status: 'Booked', allottedRooms: allottedRoomsStr, bookedAt: bookedAtStr }
          : req
      );
      saveCachedRequests(next);
      return next;
    });

    const wbRes = await updateSheetRequestStatus({
      scriptUrl,
      rowIndex: request.rowIndex,
      status: 'Booked',
      allottedRooms: allottedRoomsStr,
      bookedAt: bookedAtStr
    });

    if (!wbRes.success) {
      setRequestsError(`Linked in app, but Google Sheet write-back failed: ${wbRes.error}`);
    }
  };

  // Edit fields of a request (including status & allottedRooms) and write back to Google Sheet via Apps Script
  const handleUpdateRequest = async (req, updates, meta = {}) => {
    if (!req || !req.rowIndex) {
      return { success: false, error: 'Invalid request row.' };
    }

    const res = await updateSheetRequestFields({
      scriptUrl,
      rowIndex: req.rowIndex,
      updates
    });

    if (!res.success) {
      setRequestsError(`Failed to update request in Google Sheet: ${res.error}`);
      return res;
    }

    // Remove bookings from Room Matrix for any rooms removed in EditRequestModal,
    // or all linked bookings if status was changed from Booked to Pending/Cancelled/Refused.
    const removedTokens = meta.removedRoomTokens || [];
    const wasBooked = ['booked', 'allotted'].includes(String(req.status || '').toLowerCase());
    const nowNotBooked = updates.status && !['booked', 'allotted'].includes(String(updates.status).toLowerCase());
    const tokensToClear = nowNotBooked && wasBooked
      ? String(req.allottedRooms || '').split(',').map(s => s.trim()).filter(Boolean)
      : removedTokens;

    if (tokensToClear.length > 0 || (nowNotBooked && wasBooked)) {
      const cleanedRooms = rooms.map(r => {
        const roomToken = `${r.building}-${r.id}`;
        const shouldCheckRoom = tokensToClear.includes(roomToken) || tokensToClear.includes(r.id);
        if (!shouldCheckRoom && !(nowNotBooked && wasBooked)) return r;

        const filtered = (r.bookings || []).filter(b => {
          if (nowNotBooked && wasBooked && b.requestId && b.requestId === req.id) return false;
          if (shouldCheckRoom) {
            if (b.requestId && b.requestId === req.id) return false;
            if (b.name && req.guestName && b.name.toLowerCase().includes(req.guestName.toLowerCase().split(',')[0].trim())) {
              return false;
            }
          }
          return true;
        });
        return filtered.length !== (r.bookings || []).length ? { ...r, bookings: filtered } : r;
      });
      persistRooms(cleanedRooms);
    }

    const normalizeBuilding = (raw) => {
      const val = String(raw || '').trim();
      if (!val) return 'OGH';
      if (/^ogh$/i.test(val)) return 'OGH';
      if (/^orh$/i.test(val)) return 'ORH';
      return val;
    };

    const nextDateFromISO = normalizeToISODate(updates.dateFrom) || req.dateFromISO;
    const nextDateToISO = normalizeToISODate(updates.dateTo) || req.dateToISO;

    const updated = requests.map(r => {
      if (r.id !== req.id) return r;
      return {
        ...r,
        ...updates,
        building: normalizeBuilding(updates.building),
        roomsAsked: Math.max(1, Number(updates.roomsAsked) || 1),
        dateFromISO: nextDateFromISO,
        dateToISO: nextDateToISO
      };
    });

    setRequests(updated);
    saveCachedRequests(updated);
    setRequestsError('');
    return { success: true };
  };

  // Refuse a pending request and write back Status = Refused to Google Sheet
  const handleRefuseRequest = async (req) => {
    if (!req || !req.rowIndex) return;
    const reason = window.prompt(
      `Refuse request for "${req.guestName}"?\nOptional reason (leave blank if none):`,
      ''
    );
    if (reason === null) return; // User cancelled

    const cleanReason = reason.trim();
    const refusedAtStr = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });

    setRequests(prev => {
      const next = prev.map(item =>
        item.rowIndex === req.rowIndex
          ? { ...item, status: 'Refused', allottedRooms: cleanReason, bookedAt: refusedAtStr }
          : item
      );
      saveCachedRequests(next);
      return next;
    });

    const wbRes = await updateSheetRequestStatus({
      scriptUrl,
      rowIndex: req.rowIndex,
      status: 'Refused',
      allottedRooms: cleanReason,
      bookedAt: refusedAtStr
    });

    if (!wbRes.success) {
      setRequestsError(`Marked Refused in app, but Google Sheet write-back failed: ${wbRes.error}`);
    }
  };

  // Cancel a pending or booked request (and optionally remove linked room bookings)
  const handleCancelRequest = async (req) => {
    if (!req || !req.rowIndex) return;
    const reason = window.prompt(
      `Cancel request for "${req.guestName}"?\nOptional cancellation reason (leave blank if none):`,
      ''
    );
    if (reason === null) return;

    const isBooked = ['booked', 'allotted'].includes(String(req.status || '').toLowerCase());
    if (isBooked && window.confirm(`Also remove the allotted room booking(s) (${req.allottedRooms || req.guestName}) from the Room Matrix?`)) {
      const tokens = String(req.allottedRooms || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);

      const cleanedRooms = rooms.map(r => {
        const roomToken = `${r.building}-${r.id}`;
        const filtered = (r.bookings || []).filter(b => {
          if (b.requestId && b.requestId === req.id) return false;
          if (tokens.includes(roomToken) && b.name === req.guestName) return false;
          return true;
        });
        return filtered.length !== (r.bookings || []).length ? { ...r, bookings: filtered } : r;
      });
      persistRooms(cleanedRooms);
    }

    const cleanReason = reason.trim();
    const cancelledAtStr = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });

    setRequests(prev => {
      const next = prev.map(item =>
        item.rowIndex === req.rowIndex
          ? { ...item, status: 'Cancelled', allottedRooms: cleanReason, bookedAt: cancelledAtStr }
          : item
      );
      saveCachedRequests(next);
      return next;
    });

    const wbRes = await updateSheetRequestStatus({
      scriptUrl,
      rowIndex: req.rowIndex,
      status: 'Cancelled',
      allottedRooms: cleanReason,
      bookedAt: cancelledAtStr
    });

    if (!wbRes.success) {
      setRequestsError(`Marked Cancelled in app, but Google Sheet write-back failed: ${wbRes.error}`);
    }
  };

  // Reset a booked/refused/cancelled request back to Pending
  const handleResetRequestStatus = async (req) => {
    if (!window.confirm(`Mark request for "${req.guestName}" back to Pending?`)) return;

    setRequests(prev => {
      const next = prev.map(item =>
        item.rowIndex === req.rowIndex
          ? { ...item, status: 'Pending', allottedRooms: '', bookedAt: '' }
          : item
      );
      saveCachedRequests(next);
      return next;
    });

    const wbRes = await updateSheetRequestStatus({
      scriptUrl,
      rowIndex: req.rowIndex,
      status: 'Pending'
    });
    if (!wbRes.success) {
      setRequestsError(`Updated locally, but Google Sheet write-back failed: ${wbRes.error}`);
    }
  };

  // 1. Scan for mismatches and open multi-checkbox modal
  const handleSyncBookingTimesFromSheet = () => {
    const bookedReqs = resolvedRequests.filter(r =>
      ['booked', 'allotted'].includes(String(r.status || '').toLowerCase()) &&
      r.dateFromISO && r.dateToISO
    );

    const toLocalISODate = (iso) => {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    const fmtLocal = (iso) => {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '?';
      return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    };

    const cleanToken = (t) => String(t || '').replace(/\s*\([^)]*\)\s*/g, '').trim().toLowerCase();

    const items = [];
    rooms.forEach((rm, roomIndex) => {
      const roomToken = `${rm.building}-${rm.id}`.toLowerCase();
      (rm.bookings || []).forEach(b => {
        if (b.source === 'PRAVAS') return;

        const bInDate = toLocalISODate(b.checkIn);
        const bOutDate = toLocalISODate(b.checkOut);
        if (!bInDate || !bOutDate) return;

        const bNameLow = String(b.name || '').toLowerCase();
        const roomMatches = (req) =>
          String(req.allottedRooms || '').split(',').map(cleanToken).includes(roomToken);
        const nameMatches = (req) => {
          const first = String(req.guestName || '').toLowerCase().split(',')[0].trim();
          return Boolean(first && (bNameLow.includes(first) || first.includes(bNameLow)));
        };

        // Priority 1: Same room + exact same check-in & check-out dates
        let candidates = bookedReqs.filter(req =>
          roomMatches(req) && req.dateFromISO === bInDate && req.dateToISO === bOutDate
        );
        let matchReq = candidates.length === 1
          ? candidates[0]
          : candidates.find(nameMatches) || candidates[0];

        // Priority 2: Same guest name + exact same dates (if room was reassigned in app)
        if (!matchReq) {
          matchReq = bookedReqs.find(req =>
            nameMatches(req) && req.dateFromISO === bInDate && req.dateToISO === bOutDate
          );
        }
        if (!matchReq) return;

        const parsed = parseRemarksDetails(matchReq.remarks, matchReq.checkInTime, matchReq.checkOutTime, matchReq.contactNo);
        if (!parsed.detectedCheckIn && !parsed.detectedCheckOut) return;

        // Keep the booking's existing calendar dates and update only the times
        const newIn = new Date(`${bInDate}T${parsed.checkInTime}:00`);
        const newOut = new Date(`${bOutDate}T${parsed.checkOutTime}:00`);
        if (isNaN(newIn.getTime()) || isNaN(newOut.getTime())) return;

        if (new Date(b.checkIn).getTime() === newIn.getTime() && new Date(b.checkOut).getTime() === newOut.getTime()) return;

        const key = `${rm.building}-${rm.id}__${b.id}`;
        items.push({
          key,
          roomIndex,
          bookingId: b.id,
          matchedReqId: matchReq.id,
          roomLabel: `${rm.building}-${rm.id}`,
          guestName: b.name || matchReq.guestName || 'Guest',
          oldLabel: `${fmtLocal(b.checkIn)} → ${fmtLocal(b.checkOut)}`,
          newLabel: `${fmtLocal(newIn.toISOString())} → ${fmtLocal(newOut.toISOString())}`,
          newInISO: newIn.toISOString(),
          newOutISO: newOut.toISOString()
        });
      });
    });

    if (items.length === 0) {
      alert('All saved room bookings already match the Sheet timings!');
      return;
    }

    setTimeSyncModal({
      isOpen: true,
      items,
      selectedKeys: items.map(i => i.key)
    });
  };

  // 2. Apply ONLY the checked items (and repair stale requestId) and persist
  const handleConfirmTimeSync = async () => {
    const selectedSet = new Set(timeSyncModal.selectedKeys);
    const chosen = timeSyncModal.items.filter(i => selectedSet.has(i.key));
    if (chosen.length === 0) return;

    const byKey = new Map(chosen.map(i => [`${i.roomIndex}__${i.bookingId}`, i]));
    const updatedRooms = rooms.map((rm, rIdx) => ({
      ...rm,
      bookings: (rm.bookings || []).map(b => {
        const hit = byKey.get(`${rIdx}__${b.id}`);
        return hit
          ? { ...b, checkIn: hit.newInISO, checkOut: hit.newOutISO, requestId: hit.matchedReqId }
          : b;
      })
    }));

    setTimeSyncModal({ isOpen: false, items: [], selectedKeys: [] });
    await persistRooms(updatedRooms);
    alert(`Updated timings for ${chosen.length} booking(s) and synced to cloud.`);
  };

  // Apply a staged batch of room moves/swaps atomically and sync affected requests to Google Sheet
  const handleApplyBatchMoves = async (moves = []) => {
    if (!Array.isArray(moves) || moves.length === 0) return;

    const moveByBookingId = new Map(moves.map(m => [m.bookingId, m]));
    const affectedRequestIds = new Set();

    // 1. Collect all moved bookings (never move PRAVAS read-only bookings)
    const bookingsToInsert = new Map(); // roomKey -> array of bookings
    const cleanedRooms = rooms.map(r => {
      const remaining = [];
      (r.bookings || []).forEach(b => {
        const move = moveByBookingId.get(b.id);
        if (move && b.source !== 'PRAVAS') {
          if (b.requestId) affectedRequestIds.add(b.requestId);
          const movedBooking = { ...b, roomId: move.toRoomId, building: move.toBuilding };
          const targetKey = `${move.toBuilding}__${move.toRoomId}`;
          if (!bookingsToInsert.has(targetKey)) bookingsToInsert.set(targetKey, []);
          bookingsToInsert.get(targetKey).push(movedBooking);
        } else {
          remaining.push(b);
        }
      });
      return { ...r, bookings: remaining };
    });

    // 2. Insert moved bookings into destination rooms
    const updatedRooms = cleanedRooms.map(r => {
      const targetKey = `${r.building}__${r.id}`;
      const incoming = bookingsToInsert.get(targetKey) || [];
      if (incoming.length === 0) return r;
      return { ...r, bookings: [...r.bookings, ...incoming] };
    });

    persistRooms(updatedRooms);

    // 3. For any affected Google Sheet requests (via b.requestId OR matching allotted room + guest name), update Allotted Rooms
    const requestsToUpdate = requests.filter(req => {
      if (affectedRequestIds.has(req.id)) return true;
      return moves.some(m => {
        const oldToken = `${m.fromBuilding}-${m.fromRoomId}`;
        const prevTokens = String(req.allottedRooms || '').split(',').map(s => s.trim());
        return prevTokens.includes(oldToken) && m.booking.name && req.guestName && m.booking.name === req.guestName;
      });
    });

    if (requestsToUpdate.length === 0) return;

    const updatedRequestsList = requests.map(req => {
      const match = requestsToUpdate.find(u => u.id === req.id);
      if (!match) return req;

      const newTokens = [];
      updatedRooms.forEach(r => {
        const hasLinked = (r.bookings || []).some(b => {
          if (b.requestId && b.requestId === req.id) return true;
          const prevTokens = String(req.allottedRooms || '').split(',').map(s => s.trim());
          const wasMovedForThisReq = moves.some(
            m => m.bookingId === b.id && prevTokens.includes(`${m.fromBuilding}-${m.fromRoomId}`) && m.booking.name === req.guestName
          );
          return wasMovedForThisReq;
        });
        if (hasLinked) newTokens.push(`${r.building}-${r.id}`);
      });

      if (newTokens.length === 0) return req;
      return { ...req, allottedRooms: newTokens.join(', ') };
    });

    setRequests(updatedRequestsList);
    saveCachedRequests(updatedRequestsList);

    for (const origReq of requestsToUpdate) {
      const nextReq = updatedRequestsList.find(r => r.id === origReq.id);
      if (!nextReq || nextReq.allottedRooms === origReq.allottedRooms) continue;
      const wbRes = await updateSheetRequestStatus({
        scriptUrl,
        rowIndex: nextReq.rowIndex,
        status: nextReq.status || 'Booked',
        allottedRooms: nextReq.allottedRooms,
        bookedAt: nextReq.bookedAt
      });
      if (!wbRes.success) {
        setRequestsError(`Moved rooms in app, but failed to update Sheet row ${nextReq.rowIndex}: ${wbRes.error}`);
      }
    }
  };

  // Save Room Configs
  const handleSaveRoomConfigs = (newConfigs) => {
    setRoomConfigs(newConfigs);
    saveRoomConfigs(newConfigs);
  };

  // Save Room Manager changes (rooms + configs) locally and sync to Supabase
  const handleSaveRoomsAndConfigs = (updatedRooms, updatedConfigs) => {
    setRoomConfigs(updatedConfigs);
    saveRoomConfigs(updatedConfigs);
    persistRooms(updatedRooms);
  };

  // Update Room Matrix Card Display settings
  const handleUpdateCardSettings = (nextSettings) => {
    setCardSettings(nextSettings);
    saveCardSettings(nextSettings);
  };

  // Update Request Rank Priority Order
  const handleUpdateRankPriority = (nextOrder) => {
    setRankPriority(nextOrder);
    saveRankPriority(nextOrder);
  };

  // Update & Sync Merged Requester Aliases
  const handleUpdateRequesterAliases = async (nextAliases) => {
    setRequesterAliases(nextAliases);
    saveRequesterAliases(nextAliases);
    await saveCloudRequesterAliases(nextAliases);
  };

  // Update & Sync Location Aliases
  const handleUpdateLocationAliases = async (nextAliases) => {
    setLocationAliases(nextAliases);
    saveLocationAliases(nextAliases);
    await saveCloudLocationAliases(nextAliases);
  };

  // Open Room Booking Modal
  const handleOpenBookingModal = (roomId, preIn = null, preOut = null) => {
    setBookingModalState({ isOpen: true, roomId, preIn, preOut });
  };

  // Print Allotment Slip
  const handlePrintSlip = (booking, room) => {
    setSlipModalState({ isOpen: true, booking, room });
  };

  if (!isLoggedIn) {
    return <LoginScreen onLoginSuccess={() => setIsLoggedIn(true)} />;
  }

  // Live read-only overlay of PRAVAS bookings onto matching rooms across all buildings.
  // Never persisted into `rooms` or Supabase `state`.
  const displayRooms = rooms.map(r => {
    const rBuilding = String(r.building || '').trim().toLowerCase();
    const rId = String(r.id || '').trim().toLowerCase();
    const fullRoomId = `${rBuilding}-${rId}`;

    const matchedPravas = pravasBookings.filter(pb => {
      if (!pb.checkIn || !pb.checkOut || !pb.roomId) return false;
      const pbBuilding = resolveLocationAlias(pb.building || 'ORH', locationAliases).trim().toLowerCase();
      if (pbBuilding !== rBuilding) return false;

      const pbRoomId = String(pb.roomId).trim().toLowerCase();
      return pbRoomId === rId || pbRoomId === fullRoomId;
    });

    if (matchedPravas.length === 0) return r;
    return {
      ...r,
      bookings: [...(r.bookings || []).filter(b => b.source !== 'PRAVAS'), ...matchedPravas]
    };
  });

  const selectedRoom = displayRooms.find(
    r => r.id === bookingModalState.roomId && r.building === currentBuilding
  );

  const resolvedRequests = useMemo(() => {
    return requests.map(req => ({
      ...req,
      building: resolveLocationAlias(req.building, locationAliases)
    }));
  }, [requests, locationAliases]);

  const allBuildings = useMemo(() => {
    const set = new Set(['OGH', 'ORH']);
    rooms.forEach(r => {
      if (r.building) set.add(r.building);
    });
    resolvedRequests.forEach(req => {
      if (req.building) set.add(req.building);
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
  }, [rooms, resolvedRequests]);

  const now = new Date();
  const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const pendingRequestsCount = resolvedRequests.filter(r => {
    const st = String(r.status || '').toLowerCase();
    const isHandled = ['booked', 'allotted', 'refused'].includes(st);
    const endISO = r.dateToISO || r.dateFromISO;
    const isPast = Boolean(endISO && endISO < todayISO);
    return !isHandled && !isPast;
  }).length;

  return (
    <div className="app-container">
      {/* Top Navigation Bar with Integrated View Tabs */}
      <Navbar 
        activeTab={activeTab}
        onSwitchTab={setActiveTab}
        pendingRequestsCount={pendingRequestsCount}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        lastSyncTime={lastSyncTime}
        isSyncing={isSyncing}
        onPullSync={handlePullSync}
        onPushSync={handlePushSync}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onLogout={handleLogout}
        onInstallPwa={handleInstallPwa}
        canInstallPwa={Boolean(deferredPrompt)}
      />

      {activeTab === 'rooms' ? (
        /* Main Interactive Room Matrix with Integrated Clean Status Bar */
        <RoomGrid 
          rooms={displayRooms}
          buildings={allBuildings}
          currentBuilding={currentBuilding}
          cardSettings={cardSettings}
          onUpdateCardSettings={handleUpdateCardSettings}
          onSwitchBuilding={setCurrentBuilding}
          onOpenBookingModal={handleOpenBookingModal}
          onOpenAllotmentModal={() => setIsAllotmentOpen(true)}
          onOpenMultiBookModal={() => {
            setQuickBookRequest(null);
            setIsMultiBookOpen(true);
          }}
          onOpenSearchModal={() => setIsSearchOpen(true)}
          onOpenTimelineModal={() => setIsTimelineOpen(true)}
          onOpenReportsModal={() => setIsReportsOpen(true)}
          onOpenRoomManagerModal={() => setIsRoomManagerOpen(true)}
          onOpenBatchReassignModal={() => setIsBatchReassignOpen(true)}
        />
      ) : (
        /* Requests Dashboard & Date-wise Summary */
        <RequestsView
          requests={resolvedRequests}
          rooms={rooms}
          rankPriority={rankPriority}
          requesterAliases={requesterAliases}
          onUpdateRequesterAliases={handleUpdateRequesterAliases}
          scriptUrl={scriptUrl}
          isLoading={isRequestsLoading}
          syncError={requestsError}
          lastFetchedAt={requestsLastSynced}
          onSaveScriptUrl={handleSaveScriptUrl}
          onRefresh={() => loadRequestsFromSheet()}
          onQuickBook={(reqData) => {
            setQuickBookRequest(reqData);
            setIsMultiBookOpen(true);
          }}
          onLinkExistingBooking={handleLinkExistingBooking}
          onRefuseRequest={handleRefuseRequest}
          onCancelRequest={handleCancelRequest}
          onResetRequestStatus={handleResetRequestStatus}
          onUpdateRequest={handleUpdateRequest}
          onSyncBookingTimes={handleSyncBookingTimesFromSheet}
        />
      )}

      {/* --- MODALS --- */}

      {/* Selective Booking Timing Sync Modal */}
      {timeSyncModal.isOpen && (
        <div className="modal-overlay" onClick={() => setTimeSyncModal(prev => ({ ...prev, isOpen: false }))}>
          <div
            className="modal-content"
            style={{ maxWidth: 640, width: '95%', maxHeight: '82vh', display: 'flex', flexDirection: 'column', padding: '1.25rem' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0 }}>Sync Booking Timings from Sheet ({timeSyncModal.items.length})</h3>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setTimeSyncModal(prev => ({ ...prev, selectedKeys: prev.items.map(i => i.key) }))}
                >
                  Select All
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setTimeSyncModal(prev => ({ ...prev, selectedKeys: [] }))}
                >
                  Clear All
                </button>
              </div>
            </div>

            <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1rem' }}>
              {timeSyncModal.items.map(item => {
                const checked = timeSyncModal.selectedKeys.includes(item.key);
                return (
                  <label
                    key={item.key}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '0.65rem',
                      padding: '0.6rem 0.75rem',
                      borderRadius: 8,
                      border: '1px solid var(--border-color, #e2e8f0)',
                      background: checked ? 'rgba(59, 130, 246, 0.08)' : 'transparent',
                      cursor: 'pointer'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setTimeSyncModal(prev => ({
                          ...prev,
                          selectedKeys: checked
                            ? prev.selectedKeys.filter(k => k !== item.key)
                            : [...prev.selectedKeys, item.key]
                        }))
                      }
                      style={{ marginTop: 3 }}
                    />
                    <div style={{ fontSize: '0.88rem', lineHeight: 1.4 }}>
                      <div><strong>{item.roomLabel}</strong> — {item.guestName}</div>
                      <div style={{ fontSize: '0.8rem', opacity: 0.85 }}>
                        <span style={{ textDecoration: 'line-through', color: '#ef4444' }}>{item.oldLabel}</span>
                        {'  ⇒  '}
                        <strong style={{ color: '#10b981' }}>{item.newLabel}</strong>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setTimeSyncModal(prev => ({ ...prev, isOpen: false }))}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={timeSyncModal.selectedKeys.length === 0}
                onClick={handleConfirmTimeSync}
              >
                Sync Selected ({timeSyncModal.selectedKeys.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Single Room Booking Drawer */}
      <BookingModal 
        isOpen={bookingModalState.isOpen}
        onClose={() => setBookingModalState({ isOpen: false, roomId: null, preIn: null, preOut: null })}
        room={selectedRoom}
        rooms={displayRooms}
        buildings={allBuildings}
        currentBuilding={currentBuilding}
        onSaveBooking={handleSaveBooking}
        onDeleteBooking={handleDeleteBooking}
        onPrintSlip={handlePrintSlip}
      />

      {/* Multi-Room Delegation Modal (also used for Quick Book) */}
      <MultiRoomModal 
        isOpen={isMultiBookOpen}
        onClose={() => {
          setIsMultiBookOpen(false);
          setQuickBookRequest(null);
        }}
        rooms={displayRooms}
        buildings={allBuildings}
        currentBuilding={currentBuilding}
        onSaveMultiBookings={handleSaveMultiBookings}
        initialRequestData={quickBookRequest}
      />

      {/* Quick Search Vacancy Modal */}
      <SearchModal 
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        rooms={displayRooms}
        currentBuilding={currentBuilding}
        onSelectRoomToBook={handleOpenBookingModal}
      />

      {/* 14-Day Timeline Gantt Modal */}
      <TimelineView 
        isOpen={isTimelineOpen}
        onClose={() => setIsTimelineOpen(false)}
        rooms={displayRooms}
        requests={resolvedRequests}
        currentBuilding={currentBuilding}
        onApplyBatchMoves={handleApplyBatchMoves}
      />

      {/* Smart Auto-Allotment Engine Modal */}
      <AllotmentAssistant 
        isOpen={isAllotmentOpen}
        onClose={() => setIsAllotmentOpen(false)}
        rooms={rooms}
        roomConfigs={roomConfigs}
        onSaveRoomConfigs={handleSaveRoomConfigs}
        onCommitPlan={persistRooms}
        currentBuilding={currentBuilding}
      />

      {/* Bilingual Reports Modal */}
      <ReportsModal 
        isOpen={isReportsOpen}
        onClose={() => setIsReportsOpen(false)}
        rooms={displayRooms}
        currentBuilding={currentBuilding}
      />

      {/* Settings & CSV Backup Modal */}
      <SettingsModal 
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        rooms={rooms}
        onRestoreRooms={persistRooms}
        cardSettings={cardSettings}
        onUpdateCardSettings={handleUpdateCardSettings}
        rankPriority={rankPriority}
        onUpdateRankPriority={handleUpdateRankPriority}
        locationAliases={locationAliases}
        onUpdateLocationAliases={handleUpdateLocationAliases}
      />

      {/* Individual Allotment Slip / Gate Pass Modal */}
      <AllotmentSlipModal 
        isOpen={slipModalState.isOpen}
        onClose={() => setSlipModalState({ isOpen: false, booking: null, room: null })}
        booking={slipModalState.booking}
        room={slipModalState.room}
      />

      {/* Room Manager Modal */}
      <RoomManagerModal
        isOpen={isRoomManagerOpen}
        onClose={() => setIsRoomManagerOpen(false)}
        rooms={rooms}
        buildings={allBuildings}
        roomConfigs={roomConfigs}
        currentBuilding={currentBuilding}
        onSaveRoomsAndConfigs={handleSaveRoomsAndConfigs}
      />

      {/* Batch Reassign Rooms Modal (Drag & Drop + Touch Tap-to-Move + Swap) */}
      <BatchReassignModal
        isOpen={isBatchReassignOpen}
        onClose={() => setIsBatchReassignOpen(false)}
        rooms={displayRooms}
        currentBuilding={currentBuilding}
        onApplyBatchMoves={handleApplyBatchMoves}
      />
    </div>
  );
}
