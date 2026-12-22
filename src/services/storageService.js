import { STORAGE_KEYS, INITIAL_ROOMS, DEFAULT_ROOM_CONFIGS } from '../constants/initialRooms';

/**
 * Load initial rooms state from localStorage or defaults
 */
/**
 * Merge newly added default locations (e.g. New Delhi, Howrah, Nainital, Puri)
 * AND missing default PRAVAS online rooms into an existing saved room list
 * without disturbing existing rooms or bookings.
 */
export function mergeMissingDefaultLocations(existingRooms = []) {
  const existingBuildings = new Set(existingRooms.map(r => r.building));
  const existingKeys = new Set(
    existingRooms.map(r => `${String(r.building || '').toLowerCase()}__${String(r.id || '').toLowerCase()}`)
  );

  const missingRooms = INITIAL_ROOMS
    .filter(def => {
      const key = `${def.building.toLowerCase()}__${def.id.toLowerCase()}`;
      if (existingKeys.has(key)) return false;
      const isNewBuilding = !existingBuildings.has(def.building);
      const isPravasOrh = def.building === 'ORH' && String(def.note || '').toUpperCase().includes('PRAVAS');
      return isNewBuilding || isPravasOrh;
    })
    .map(def => ({
      ...def,
      tags: Array.isArray(def.tags) ? def.tags : [],
      priorityScore: DEFAULT_ROOM_CONFIGS[`${def.building}_${def.id}`] || (def.restricted ? '1000' : '140'),
      bookings: []
    }));

  if (missingRooms.length === 0) return existingRooms;
  return [...existingRooms, ...missingRooms];
}

/**
 * Strip read-only PRAVAS live overlay bookings before persisting to localStorage / Supabase.
 */
export function stripPravasOverlayBookings(rooms = []) {
  return rooms.map(r => ({
    ...r,
    bookings: (r.bookings || []).filter(b => b.source !== 'PRAVAS')
  }));
}

export function getInitialLocalRooms() {
  const savedData = localStorage.getItem(STORAGE_KEYS.DATA);
  if (savedData) {
    try {
      const parsed = JSON.parse(savedData);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const normalized = parsed.map(r => ({
          ...r,
          tags: Array.isArray(r.tags) ? r.tags : [],
          bookings: Array.isArray(r.bookings) ? r.bookings : []
        }));
        const merged = mergeMissingDefaultLocations(normalized);
        if (merged.length !== normalized.length) {
          saveLocalRooms(merged);
        }
        return merged;
      }
    } catch (e) {
      console.error('Error parsing local storage room data', e);
    }
  }
  return INITIAL_ROOMS.map(r => ({ ...r, tags: [], bookings: [] }));
}

/**
 * Derive roomConfigs map from rooms that carry priorityScore, preserving fallbacks
 */
export function syncRoomConfigsFromRooms(rooms, currentConfigs = {}) {
  const next = { ...DEFAULT_ROOM_CONFIGS, ...currentConfigs };
  rooms.forEach(r => {
    const key = `${r.building}_${r.id}`;
    if (r.priorityScore !== undefined && r.priorityScore !== null && r.priorityScore !== '') {
      next[key] = String(r.priorityScore);
    } else if (r.restricted && !next[key]) {
      next[key] = '1000';
    }
  });
  return next;
}

/**
 * Save rooms state to localStorage
 */
export function saveLocalRooms(rooms) {
  try {
    const clean = stripPravasOverlayBookings(rooms);
    localStorage.setItem(STORAGE_KEYS.DATA, JSON.stringify(clean));
  } catch (e) {
    console.error('Error saving rooms to local storage', e);
  }
}

import { DEFAULT_SETTINGS } from '../algorithms/autoAllotment';

/**
 * Load room configuration (minimum priority scores)
 */
export function getStoredRoomConfigs() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.CONFIG);
    if (saved) {
      const parsed = JSON.parse(saved);
      // Migrate legacy pay level values (e.g. 11, 13, 14, 15, 17) to priority scores
      const hasLegacyLevels = Object.values(parsed).some(v => {
        const num = parseInt(v, 10);
        return !isNaN(num) && num > 0 && num <= 25;
      });

      if (hasLegacyLevels) {
        const migrated = {};
        Object.keys(DEFAULT_ROOM_CONFIGS).forEach(key => {
          const oldVal = parseInt(parsed[key] || 13, 10);
          if (key === 'OGH_13' || oldVal >= 17) migrated[key] = '1000';
          else if (oldVal >= 15) migrated[key] = '250';
          else if (oldVal === 14) migrated[key] = '220';
          else if (oldVal === 13) migrated[key] = '180';
          else migrated[key] = '100';
        });
        localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(migrated));
        return migrated;
      }

      return { ...DEFAULT_ROOM_CONFIGS, ...parsed };
    }
  } catch (e) {
    console.error('Error reading room configs', e);
  }
  return { ...DEFAULT_ROOM_CONFIGS };
}

/**
 * Save room configurations to local storage
 */
export function saveRoomConfigs(configs) {
  localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(configs));
}

export const DEFAULT_CARD_SETTINGS = {
  showNote: true,
  showRoomType: true,
  showFloor: true,
  showBeds: true,
  showVipBadge: true,
  showFooter: true
};

export function getStoredCardSettings() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.CARD_DISPLAY_SETTINGS);
    if (saved) {
      return { ...DEFAULT_CARD_SETTINGS, ...JSON.parse(saved) };
    }
  } catch (e) {
    console.warn('Error reading card display settings:', e);
  }
  return { ...DEFAULT_CARD_SETTINGS };
}

export function saveCardSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEYS.CARD_DISPLAY_SETTINGS, JSON.stringify(settings));
  } catch (e) {
    console.warn('Error saving card display settings:', e);
  }
}

export const DEFAULT_RANK_PRIORITY = [
  'GoI Art. 1-6 (Constitutional Head)',
  'GoI Art. 7 (Union Cabinet Minister)',
  'GoI Art. 8/11 (Lt. Governor)',
  'GoI Art. 9-10 (SC Judge / MoS)',
  'GoI Art. 11-17 (Cabinet Secy / HC CJ / Chiefs)',
  'GoI Art. 21 (Member of Parliament)',
  'GoI Art. 23 (Railway Board / Apex)',
  'GoI Art. 23 (Retd Railway Board / Apex)',
  'GoI Art. 23 (Non-Railway Secy / Apex)',
  'HAG+ / GM',
  'Retd HAG+ / GM',
  'HAG',
  'Retd HAG',
  'Non-Railway HAG (Addl. Secy / ADG)',
  'Retd Non-Railway HAG',
  'SAG',
  'Retd SAG',
  'Non-Railway SAG (JS / IG / VC)',
  'Retd Non-Railway SAG',
  'Selection Grade',
  'Retd Selection Grade',
  'Non-Railway SG (DIG / Commandant / Col)',
  'Retd Non-Railway SG',
  'JA Grade',
  'Retd JA Grade',
  'Non-Railway JA Grade',
  'Senior Scale',
  'Retd Senior Scale',
  'Non-Railway Senior Scale',
  'Junior Scale',
  'Retd Junior Scale',
  'Non-Railway Junior Scale',
  'Non Railway'
];

export function getStoredRankPriority() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.RANK_PRIORITY_ORDER);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Error reading rank priority order:', e);
  }
  return [...DEFAULT_RANK_PRIORITY];
}

export function saveRankPriority(order) {
  try {
    localStorage.setItem(STORAGE_KEYS.RANK_PRIORITY_ORDER, JSON.stringify(order));
  } catch (e) {
    console.warn('Error saving rank priority order:', e);
  }
}

export function getStoredRequesterAliases() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.REQUESTER_ALIASES);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) {
    console.warn('Error reading requester aliases:', e);
  }
  return {};
}

export function saveRequesterAliases(aliases) {
  try {
    localStorage.setItem(STORAGE_KEYS.REQUESTER_ALIASES, JSON.stringify(aliases || {}));
  } catch (e) {
    console.warn('Error saving requester aliases:', e);
  }
}

export const DEFAULT_LOCATION_ALIASES = {
  'New Delhi ORH': 'New Delhi'
};

export function getStoredLocationAliases() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.LOCATION_ALIASES);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Error reading location aliases:', e);
  }
  return { ...DEFAULT_LOCATION_ALIASES };
}

export function saveLocationAliases(aliases) {
  try {
    localStorage.setItem(STORAGE_KEYS.LOCATION_ALIASES, JSON.stringify(aliases || {}));
  } catch (e) {
    console.warn('Error saving location aliases:', e);
  }
}

export function resolveLocationAlias(rawLocation, aliases = DEFAULT_LOCATION_ALIASES) {
  const clean = String(rawLocation || '').trim();
  if (!clean) return 'OGH';
  const lower = clean.toLowerCase();
  for (const [alias, target] of Object.entries(aliases || {})) {
    if (alias.trim().toLowerCase() === lower && target && target.trim()) {
      return target.trim();
    }
  }
  return clean;
}

/**
 * Save Allotment Engine v7 settings
 */
export function getStoredAllotmentSettings() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.ALLOTMENT_SETTINGS);
    if (saved) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
    }
  } catch (e) {
    console.error('Error reading allotment settings', e);
  }
  return { ...DEFAULT_SETTINGS };
}

/**
 * Save Allotment Engine v7 settings
 */
export function saveAllotmentSettings(settings) {
  localStorage.setItem(STORAGE_KEYS.ALLOTMENT_SETTINGS, JSON.stringify(settings));
}

/**
 * Export full CSV backup
 */
export function exportToCSV(rooms) {
  let csv = 'BookingID,Building,RoomID,Category,Name,Reference,Mobile,Place,FromWhere,CheckIn,CheckOut\n';
  rooms.forEach(r => {
    (r.bookings || []).forEach(b => {
      const clean = (val) => (val || '').toString().replace(/"/g, '""');
      csv += `"${b.id}","${r.building}","${r.id}","${b.category || ''}","${clean(b.name)}","${clean(b.reference)}","${clean(b.mobile)}","${clean(b.place)}","${clean(b.arrivalFrom)}","${b.checkIn}","${b.checkOut}"\n`;
    });
  });

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `BLW_Accommodation_Backup_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Parse CSV Backup text into structured booking objects
 */
export function parseCSVBackup(csvText, currentRooms) {
  const lines = csvText.split(/\r?\n/).filter(line => line.trim().length > 0);
  if (lines.length <= 1) return { success: false, message: 'CSV file is empty or missing data.' };

  // Skip header line
  const dataRows = lines.slice(1);
  const updatedRooms = currentRooms.map(r => ({ ...r, bookings: [] }));
  let importedCount = 0;

  dataRows.forEach(row => {
    // CSV parser handling quoted strings
    const cols = [];
    let inQuote = false;
    let val = '';
    for (let c of row) {
      if (c === '"') {
        inQuote = !inQuote;
      } else if (c === ',' && !inQuote) {
        cols.push(val.trim());
        val = '';
      } else {
        val += c;
      }
    }
    cols.push(val.trim());

    if (cols.length >= 9) {
      const id = cols[0].replace(/"/g, '');
      const building = cols[1].replace(/"/g, '');
      const roomId = cols[2].replace(/"/g, '');
      const category = cols[3].replace(/"/g, '');
      const name = cols[4].replace(/"/g, '');
      const reference = cols[5].replace(/"/g, '');
      const mobile = cols[6].replace(/"/g, '');
      const place = cols[7].replace(/"/g, '');

      let arrivalFrom = '';
      let checkIn = '';
      let checkOut = '';

      if (cols.length >= 11) {
        // New 11-column format
        arrivalFrom = cols[8].replace(/"/g, '');
        checkIn = cols[9].replace(/"/g, '');
        checkOut = cols[10].replace(/"/g, '');
      } else {
        // Legacy 10-column format
        arrivalFrom = '';
        checkIn = cols[8].replace(/"/g, '');
        checkOut = cols[9].replace(/"/g, '');
      }

      const room = updatedRooms.find(r => r.id === roomId && r.building === building);
      if (room && name) {
        room.bookings.push({
          id: id || `${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
          roomId,
          building,
          category: category || 'On Duty',
          name,
          reference,
          mobile,
          place,
          arrivalFrom,
          checkIn,
          checkOut
        });
        importedCount++;
      }
    }
  });

  return { success: true, count: importedCount, rooms: updatedRooms };
}
