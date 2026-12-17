import { STORAGE_KEYS } from '../constants/initialRooms';

/**
 * Get/Set Google Apps Script Web App URL
 */
export function getRequestsScriptUrl() {
  return localStorage.getItem(STORAGE_KEYS.REQUESTS_SCRIPT_URL) || '';
}

export function saveRequestsScriptUrl(url) {
  localStorage.setItem(STORAGE_KEYS.REQUESTS_SCRIPT_URL, (url || '').trim());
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

    const normalized = (data.requests || []).map((req, idx) => ({
      ...req,
      id: `req_row_${req.rowIndex || idx + 2}`,
      building: normalizeBuilding(req.building),
      roomsAsked: Number(req.roomsAsked) || 1,
      status: req.status || 'Pending',
      dateFromISO: normalizeToISODate(req.dateFrom),
      dateToISO: normalizeToISODate(req.dateTo)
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
        action: status === 'Pending' ? 'markPending' : 'markBooked',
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
export function parseRemarksDetails(remarks) {
  const text = remarks || '';
  let checkInTime = '12:00';
  let checkOutTime = '10:00';
  let detectedCheckIn = false;
  let detectedCheckOut = false;

  // Look for "Check-in ..." segment up to comma/semicolon
  const inMatch = text.match(/check[-\s]?in\s*[:\-]?\s*([^,;]+)/i);
  if (inMatch) {
    const parsed = parseTimeMatch(inMatch[1]);
    if (parsed) {
      checkInTime = parsed;
      detectedCheckIn = true;
    }
  }

  const outMatch = text.match(/check[-\s]?out\s*[:\-]?\s*([^,;]+)/i);
  if (outMatch) {
    const parsed = parseTimeMatch(outMatch[1]);
    if (parsed) {
      checkOutTime = parsed;
      detectedCheckOut = true;
    }
  }

  // Extract 10-digit mobile number if present
  const mobMatch = text.match(/(?:mob|phone|contact|tel)[^0-9]*([6-9]\d{9})/i) || text.match(/\b([6-9]\d{9})\b/);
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
