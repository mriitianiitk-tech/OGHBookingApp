import { STORAGE_KEYS } from '../constants/initialRooms';

export const DEFAULT_REQUESTS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbyvX-oaV1KmgspuT8qb4QinGdagNt9OrsPnNOatX72r6aRObIwEtFcKZnQ1F8Y_s7q3/exec';

/**
 * Get/Set Google Apps Script Web App URL (defaults to built-in URL)
 */
export function getRequestsScriptUrl() {
  const saved = localStorage.getItem(STORAGE_KEYS.REQUESTS_SCRIPT_URL);
  return (saved && saved.trim()) ? saved.trim() : DEFAULT_REQUESTS_SCRIPT_URL;
}

export function saveRequestsScriptUrl(url) {
  const trimmed = (url || '').trim();
  if (!trimmed || trimmed === DEFAULT_REQUESTS_SCRIPT_URL) {
    localStorage.removeItem(STORAGE_KEYS.REQUESTS_SCRIPT_URL);
  } else {
    localStorage.setItem(STORAGE_KEYS.REQUESTS_SCRIPT_URL, trimmed);
  }
}

/**
 * Cache requests locally for instant load & offline fallback
 */
export function getCachedRequests() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.REQUESTS_CACHE);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch (e) {
    console.warn('Failed to read cached requests:', e);
  }
  return [];
}

export function saveCachedRequests(requests) {
  try {
    localStorage.setItem(STORAGE_KEYS.REQUESTS_CACHE, JSON.stringify(requests));
  } catch (e) {
    console.warn('Failed to cache requests:', e);
  }
}

export function getCachedPravasBookings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PRAVAS_CACHE);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch (e) {
    console.warn('Failed to read cached PRAVAS bookings:', e);
  }
  return [];
}

export function saveCachedPravasBookings(bookings) {
  try {
    localStorage.setItem(STORAGE_KEYS.PRAVAS_CACHE, JSON.stringify(bookings || []));
  } catch (e) {
    console.warn('Failed to cache PRAVAS bookings:', e);
  }
}

/**
 * Fetch active BOOKED PRAVAS rows from Google Apps Script (?source=pravas&status=BOOKED)
 */
export async function fetchPravasBookings(scriptUrl) {
  const url = (scriptUrl || getRequestsScriptUrl()).trim();
  if (!url) {
    return { success: false, error: 'Google Apps Script Web App URL is not configured.' };
  }

  try {
    const separator = url.includes('?') ? '&' : '?';
    const response = await fetch(`${url}${separator}source=pravas&status=BOOKED&_t=${Date.now()}`, {
      method: 'GET',
      redirect: 'follow'
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    if (!data.success) {
      throw new Error(data.error || 'Apps Script returned an error fetching PRAVAS.');
    }

    const normalized = (data.bookings || []).map(b => {
      const dateFromISO = normalizeToISODate(b.dateFrom);
      const dateToISO = normalizeToISODate(b.dateTo);
      const inTime = parseTimeMatch(b.checkInTime) || '12:00';
      const outTime = parseTimeMatch(b.checkOutTime) || '12:00';

      const checkInDate = dateFromISO ? new Date(`${dateFromISO}T${inTime}:00`) : null;
      const checkOutDate = dateToISO ? new Date(`${dateToISO}T${outTime}:00`) : null;

      return {
        ...b,
        id: `pravas_${b.referenceId}_${b.roomId || ''}`,
        source: 'PRAVAS',
        category: mapSheetCategoryToApp(b.bookingType || b.quota || 'On Duty'),
        name: b.occupantName || b.officerName || 'PRAVAS Guest',
        place: b.officerDesignation || '',
        arrivalFrom: b.officerZone || '',
        reference: b.officerName ? `${b.officerName} (PRAVAS ${b.referenceId})` : `PRAVAS ${b.referenceId}`,
        mobile: b.mobile || '',
        checkIn: checkInDate && !isNaN(checkInDate.getTime()) ? checkInDate.toISOString() : '',
        checkOut: checkOutDate && !isNaN(checkOutDate.getTime()) ? checkOutDate.toISOString() : ''
      };
    });

    saveCachedPravasBookings(normalized);
    return { success: true, bookings: normalized };
  } catch (err) {
    return { success: false, error: err.message || 'Failed to fetch PRAVAS bookings.' };
  }
}

/**
 * Fetch requests from the Google Apps Script Web App
 */
export async function fetchSheetRequests(scriptUrl) {
  const url = (scriptUrl || getRequestsScriptUrl()).trim();
  if (!url) {
    return { success: false, error: 'Google Apps Script Web App URL is not configured.' };
  }

  try {
    const separator = url.includes('?') ? '&' : '?';
    const response = await fetch(`${url}${separator}_t=${Date.now()}`, {
      method: 'GET',
      redirect: 'follow'
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    if (!data.success) {
      throw new Error(data.error || 'Apps Script returned an error.');
    }

    const normalizeBuilding = (raw) => {
      const val = String(raw || '').trim();
      if (!val) return 'OGH';
      if (/^ogh$/i.test(val)) return 'OGH';
      if (/^orh$/i.test(val)) return 'ORH';
      return val;
    };

    const parseReceivedAtMs = (raw) => {
      const s = String(raw || '').trim();
      if (!s) return Number.MAX_SAFE_INTEGER;
      // Matches "DD/MM/YYYY, HH:mm" or "DD/MM/YYYY"
      const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:[,\s]+(\d{1,2}):(\d{2}))?/);
      if (m) {
        const [, dd, mm, yyyy, hh = '23', min = '59'] = m;
        return new Date(Number(yyyy), Number(mm) - 1, Number(dd), Number(hh), Number(min)).getTime();
      }
      const parsed = Date.parse(s);
      return isNaN(parsed) ? Number.MAX_SAFE_INTEGER : parsed;
    };

    const normalized = (data.requests || []).map((req, idx) => ({
      ...req,
      id: `req_row_${req.rowIndex || idx + 2}`,
      building: normalizeBuilding(req.building),
      roomsAsked: Number(req.roomsAsked) || 1,
      status: req.status || 'Pending',
      dateFromISO: normalizeToISODate(req.dateFrom),
      dateToISO: normalizeToISODate(req.dateTo),
      rankPriority: req.rankPriority !== null && req.rankPriority !== undefined && req.rankPriority !== ''
        ? Number(req.rankPriority)
        : null,
      requestReceivedAt: req.requestReceivedAt || '',
      receivedAtMs: parseReceivedAtMs(req.requestReceivedAt)
    }));

    saveCachedRequests(normalized);
    return { success: true, requests: normalized };
  } catch (err) {
    return { success: false, error: err.message || 'Failed to fetch from Google Sheet.' };
  }
}

/**
 * Write back booking status to Google Sheet via Apps Script Web App
 * Uses text/plain to avoid CORS preflight with Apps Script.
 */
export async function updateSheetRequestStatus({
  scriptUrl,
  rowIndex,
  status = 'Booked',
  allottedRooms = [],
  bookedAt
}) {
  const url = (scriptUrl || getRequestsScriptUrl()).trim();
  if (!url) {
    return { success: false, error: 'Google Apps Script Web App URL is not configured.' };
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify({
        action:
          status === 'Pending'
            ? 'markPending'
            : status === 'Refused'
              ? 'markRefused'
              : status === 'Cancelled'
                ? 'markCancelled'
                : 'markBooked',
        rowIndex,
        status,
        allottedRooms,
        bookedAt
      }),
      redirect: 'follow'
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    if (!data.success) {
      throw new Error(data.error || 'Failed to update Google Sheet.');
    }

    return { success: true, data };
  } catch (err) {
    return { success: false, error: err.message || 'Failed to write back to Google Sheet.' };
  }
}

/**
 * Update editable fields of a request row in the Google Sheet via Apps Script Web App.
 * Uses text/plain to avoid CORS preflight with Apps Script.
 */
export async function updateSheetRequestFields({
  scriptUrl,
  rowIndex,
  updates = {}
}) {
  const url = (scriptUrl || getRequestsScriptUrl()).trim();
  if (!url) {
    return { success: false, error: 'Google Apps Script Web App URL is not configured.' };
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify({
        action: 'updateRequest',
        rowIndex,
        updates
      }),
      redirect: 'follow'
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    if (!data.success) {
      throw new Error(data.error || 'Failed to update request in Google Sheet.');
    }

    return { success: true, data };
  } catch (err) {
    return { success: false, error: err.message || 'Failed to update request in Google Sheet.' };
  }
}

/**
 * Persist dismissed similar-requester suggestion pairs locally
 */
export function getDismissedRequesterPairs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DISMISSED_REQUESTER_PAIRS);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch (e) {
    console.warn('Failed to read dismissed requester pairs:', e);
  }
  return [];
}

export function saveDismissedRequesterPairs(pairIds) {
  try {
    localStorage.setItem(STORAGE_KEYS.DISMISSED_REQUESTER_PAIRS, JSON.stringify(pairIds || []));
  } catch (e) {
    console.warn('Failed to save dismissed requester pairs:', e);
  }
}

/**
 * Normalize DD-MM-YYYY, DD/MM/YYYY, or YYYY-MM-DD to YYYY-MM-DD
 */
export function normalizeToISODate(dateStr) {
  if (!dateStr) return '';
  const trimmed = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const dmy = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }

  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '';
}

/**
 * Format YYYY-MM-DD to DD-MM-YYYY for display
 */
export function formatDisplayDate(isoDate) {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

/**
 * Map Sheet Category to App Category
 * User rule: "self" maps to "Private" (Personal / प्राइवेट)
 */
export function mapSheetCategoryToApp(rawCategory) {
  const val = (rawCategory || '').trim().toLowerCase();
  if (val.includes('duty')) return 'On Duty';
  if (val.includes('psu')) return 'Private PSU';
  if (val.includes('self') || val.includes('personal') || val.includes('private')) return 'Private';
  if (val.includes('guest')) return 'Guest';
  return 'Guest';
}

/**
 * Normalize category label for dashboard grouping
 */
export function getDashboardCategoryBucket(rawCategory) {
  const val = (rawCategory || '').trim().toLowerCase();
  if (val.includes('duty')) return 'On Duty';
  if (val.includes('self') || val.includes('personal') || val.includes('private')) return 'Personal';
  if (val.includes('guest')) return 'Guest';
  return 'Unspecified';
}

/**
 * Convert a keyword or 12h/24h time string into HH:MM (24-hour)
 */
function parseTimeMatch(str) {
  if (!str) return null;
  const s = str.trim().toLowerCase();

  // Keyword hints
  if (s.includes('morning')) return '09:00';
  if (s.includes('noon') && !s.includes('after')) return '12:00';
  if (s.includes('afternoon')) return '13:00';
  if (s.includes('evening')) return '18:00';
  if (s.includes('night')) return '21:00';

  // 24h or 12h numeric time: e.g. "14:00", "8 pm", "15:00 hrs", "06:30"
  const ampmMatch = s.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
  if (ampmMatch) {
    let h = parseInt(ampmMatch[1], 10);
    const m = ampmMatch[2] ? parseInt(ampmMatch[2], 10) : 0;
    const period = ampmMatch[3].toLowerCase();
    if (period === 'pm' && h < 12) h += 12;
    if (period === 'am' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  const hhmmMatch = s.match(/(\d{1,2}):(\d{2})/);
  if (hhmmMatch) {
    const h = Math.min(23, Math.max(0, parseInt(hhmmMatch[1], 10)));
    const m = Math.min(59, Math.max(0, parseInt(hhmmMatch[2], 10)));
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  return null;
}

/**
 * Auto-detect check-in time, check-out time, and mobile number from Remarks
 */
export function parseRemarksDetails(remarks, sheetCheckIn = '', sheetCheckOut = '', sheetContact = '') {
  const text = remarks || '';
  let checkInTime = '12:00';
  let checkOutTime = '10:00';
  let detectedCheckIn = false;
  let detectedCheckOut = false;

  // 1. Prefer dedicated Sheet columns (Check-in Time / Check-out Time)
  const colIn = parseTimeMatch(sheetCheckIn);
  if (colIn) {
    checkInTime = colIn;
    detectedCheckIn = true;
  } else {
    const inMatch = text.match(/check[-\s]?in\s*[:\-]?\s*([^,;]+)/i);
    const parsed = inMatch ? parseTimeMatch(inMatch[1]) : null;
    if (parsed) {
      checkInTime = parsed;
      detectedCheckIn = true;
    }
  }

  const colOut = parseTimeMatch(sheetCheckOut);
  if (colOut) {
    checkOutTime = colOut;
    detectedCheckOut = true;
  } else {
    const outMatch = text.match(/check[-\s]?out\s*[:\-]?\s*([^,;]+)/i);
    const parsed = outMatch ? parseTimeMatch(outMatch[1]) : null;
    if (parsed) {
      checkOutTime = parsed;
      detectedCheckOut = true;
    }
  }

  // 2. Prefer dedicated Contact No. column, else extract from Remarks
  const sheetMob = String(sheetContact || '').match(/([6-9]\d{9})/);
  const mobMatch = sheetMob || text.match(/(?:mob|phone|contact|tel)[^0-9]*([6-9]\d{9})/i) || text.match(/\b([6-9]\d{9})\b/);
  const mobile = mobMatch ? mobMatch[1] : '';

  return {
    checkInTime,
    checkOutTime,
    detectedCheckIn,
    detectedCheckOut,
    mobile
  };
}

/**
 * Build date-wise room summary (Date From inclusive AND Date To inclusive)
 */
export function buildDateWiseSummary(requests) {
  const dateMap = new Map();

  requests.forEach(req => {
    if (!req.dateFromISO || !req.dateToISO) return;
    const start = new Date(`${req.dateFromISO}T00:00:00`);
    const end = new Date(`${req.dateToISO}T00:00:00`);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) return;

    const bucket = getDashboardCategoryBucket(req.category);
    const roomsCount = Number(req.roomsAsked) || 1;
    const isBooked = String(req.status || '').toLowerCase() === 'booked' || String(req.status || '').toLowerCase() === 'allotted';

    // Iterate inclusive of both start and end
    const cur = new Date(start);
    let safety = 0;
    while (cur <= end && safety < 180) {
      const y = cur.getFullYear();
      const m = String(cur.getMonth() + 1).padStart(2, '0');
      const d = String(cur.getDate()).padStart(2, '0');
      const iso = `${y}-${m}-${d}`;

      if (!dateMap.has(iso)) {
        dateMap.set(iso, {
          date: iso,
          totalRequests: 0,
          totalRooms: 0,
          pendingRooms: 0,
          bookedRooms: 0,
          byBuilding: {},
          byCategory: {
            'On Duty': { requests: 0, rooms: 0 },
            Personal: { requests: 0, rooms: 0 },
            Guest: { requests: 0, rooms: 0 },
            Unspecified: { requests: 0, rooms: 0 }
          }
        });
      }

      const entry = dateMap.get(iso);
      entry.totalRequests += 1;
      entry.totalRooms += roomsCount;
      if (isBooked) {
        entry.bookedRooms += roomsCount;
      } else {
        entry.pendingRooms += roomsCount;
      }
      const bldg = req.building || 'OGH';
      entry.byBuilding[bldg] = (entry.byBuilding[bldg] || 0) + roomsCount;
      entry.byCategory[bucket].requests += 1;
      entry.byCategory[bucket].rooms += roomsCount;

      cur.setDate(cur.getDate() + 1);
      safety++;
    }
  });

  return Array.from(dateMap.values()).sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Normalize a person name (Referring Officer or Guest) for auto-matching minor differences.
 */
export function normalizePersonKey(rawName) {
  let s = String(rawName || '').trim();
  if (!s) return '';

  // Take text before first comma (strips designations like ", DyCEE/Insp, BLW")
  if (s.includes(',')) {
    const beforeComma = s.split(',')[0].trim();
    if (beforeComma.length >= 3) {
      s = beforeComma;
    }
  }

  // Remove parentheticals like (Rtd), (IRTS 1996), (Retd. IRSE)
  s = s.replace(/\([^)]*\)/g, ' ');
  // Remove "+ 1", "and Family", "& Family"
  s = s.replace(/\+\s*\d+/g, ' ');
  s = s.replace(/\b(and|&)\s+family\b/gi, ' ');

  // Remove honorifics/titles
  s = s.replace(/\b(shri|sh|smt|col|dr|er|mr|mrs|ms|prof|ex|retd|rtd)\b\.?/gi, ' ');

  // Keep alphanumeric + spaces, collapse whitespace
  s = s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return s;
}

/**
 * Group all requests by requester (mode: 'officer' | 'guest' | 'both')
 * using auto-normalization + manual alias merges.
 */
export function buildRequesterSummary(requests = [], mode = 'officer', aliases = {}) {
  const groups = new Map();

  const addContribution = (rawName, req, roleLabel) => {
    const cleanRaw = String(rawName || '').trim();
    if (!cleanRaw) return;

    const normKey = normalizePersonKey(cleanRaw) || cleanRaw.toLowerCase();
    const mergedDisplay = aliases[normKey];
    const groupKey = mergedDisplay ? `merged::${mergedDisplay.toLowerCase()}` : `norm::${normKey}`;

    if (!groups.has(groupKey)) {
      groups.set(groupKey, {
        groupKey,
        displayName: mergedDisplay || cleanRaw.split(',')[0].trim() || cleanRaw,
        isMerged: Boolean(mergedDisplay),
        normKeys: new Set(),
        rawNames: new Set(),
        roles: new Set(),
        ranks: new Set(),
        buildings: new Set(),
        requestIds: new Set(),
        uniqueDates: new Set(),
        requestCount: 0,
        roomsAsked: 0,
        roomsGot: 0,
        pendingRooms: 0,
        requests: []
      });
    }

    const g = groups.get(groupKey);
    g.normKeys.add(normKey);
    g.rawNames.add(cleanRaw);
    g.roles.add(roleLabel);
    if (req.rank) g.ranks.add(req.rank);
    if (req.building) g.buildings.add(req.building);

    // Avoid double-counting the same request if mode === 'both' and officer === guest
    if (g.requestIds.has(req.id)) return;
    g.requestIds.add(req.id);

    const asked = Number(req.roomsAsked) || 1;
    const isBooked = ['booked', 'allotted'].includes(String(req.status || '').toLowerCase());
    let got = 0;
    if (isBooked) {
      if (req.allottedRooms && req.allottedRooms.trim()) {
        got = req.allottedRooms.split(',').filter(x => x.trim()).length || asked;
      } else {
        got = asked;
      }
    }

    g.requestCount += 1;
    g.roomsAsked += asked;
    g.roomsGot += got;
    if (!isBooked) {
      g.pendingRooms += asked;
    }

    // Add all dates inclusive from dateFromISO to dateToISO
    if (req.dateFromISO && req.dateToISO) {
      const start = new Date(`${req.dateFromISO}T00:00:00`);
      const end = new Date(`${req.dateToISO}T00:00:00`);
      if (!isNaN(start.getTime()) && !isNaN(end.getTime()) && start <= end) {
        const cur = new Date(start);
        let safety = 0;
        while (cur <= end && safety < 180) {
          const iso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
          g.uniqueDates.add(iso);
          cur.setDate(cur.getDate() + 1);
          safety++;
        }
      }
    }

    g.requests.push(req);
  };

  requests.forEach(req => {
    if (mode === 'officer') {
      addContribution(req.referringOfficer || 'Unspecified Officer', req, 'Referring Officer');
    } else if (mode === 'guest') {
      addContribution(req.guestName || 'Unspecified Guest', req, 'Guest');
    } else {
      if (req.referringOfficer) addContribution(req.referringOfficer, req, 'Referring Officer');
      if (req.guestName) addContribution(req.guestName, req, 'Guest');
    }
  });

  return Array.from(groups.values())
    .map(g => ({
      ...g,
      normKeys: Array.from(g.normKeys),
      rawNames: Array.from(g.rawNames),
      roles: Array.from(g.roles),
      ranks: Array.from(g.ranks),
      buildings: Array.from(g.buildings),
      uniqueDatesCount: g.uniqueDates.size
    }))
    .sort((a, b) => b.requestCount - a.requestCount || b.roomsAsked - a.roomsAsked);
}

/**
 * Find pairs of requester groups that look like the same person (for user-reviewed merge suggestions).
 */
export function findSimilarRequesterPairs(groups = [], dismissedIds = []) {
  const dismissedSet = new Set(dismissedIds || []);
  const stopWords = new Set(['railway', 'board', 'director', 'office', 'officer', 'family', 'india', 'blw', 'rds', 'rdso', 'gm', 'crb', 'station', 'division']);
  const getTokens = (name) =>
    normalizePersonKey(name)
      .split(' ')
      .filter(w => w.length >= 3 && !stopWords.has(w));

  const suggestions = [];
  for (let i = 0; i < groups.length; i++) {
    const tokensA = getTokens(groups[i].displayName);
    if (tokensA.length === 0) continue;

    for (let j = i + 1; j < groups.length; j++) {
      const tokensB = getTokens(groups[j].displayName);
      if (tokensB.length === 0) continue;

      const pairId = [groups[i].groupKey, groups[j].groupKey].sort().join('__');
      if (dismissedSet.has(pairId)) continue;

      const shared = tokensA.filter(t => tokensB.includes(t));
      const lastA = tokensA[tokensA.length - 1];
      const lastB = tokensB[tokensB.length - 1];
      const firstA = tokensA[0];
      const firstB = tokensB[0];

      // Suggest if they share >= 2 meaningful words, OR same last name + matching first initial
      const sameLastAndInitial =
        lastA.length >= 4 &&
        lastA === lastB &&
        firstA[0] === firstB[0];

      if (shared.length >= 2 || sameLastAndInitial) {
        suggestions.push({
          id: pairId,
          groupA: groups[i],
          groupB: groups[j]
        });
      }
    }
  }
  return suggestions.slice(0, 8);
}
