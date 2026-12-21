// Initial Room definitions for OGH & ORH - BLW Varanasi
export const INITIAL_ROOMS = [
  // OGH - 29 Rooms
  { id: '01', type: 'Standard', restricted: false, building: 'OGH', floor: 'Ground', beds: 2 },
  { id: '02', type: 'Standard', restricted: false, building: 'OGH', floor: 'Ground', beds: 2 },
  { id: '03', type: 'Standard', restricted: false, building: 'OGH', floor: 'Ground', beds: 2 },
  { id: '04', type: '4-Bedded', restricted: false, building: 'OGH', floor: 'Ground', beds: 4 },
  { id: '05', type: 'Standard', restricted: false, building: 'OGH', floor: 'Ground', beds: 2 },
  { id: '06', type: 'Standard', restricted: false, building: 'OGH', floor: 'Ground', beds: 2 },
  { id: '07', type: 'Standard', restricted: false, building: 'OGH', floor: 'Ground', beds: 2 },
  { id: '08', type: 'Standard', restricted: true, building: 'OGH', floor: 'Ground', beds: 2 },
  { id: '09', type: 'VIP', restricted: true, building: 'OGH', floor: 'Ground', beds: 2 },
  { id: '10', type: 'Standard', restricted: true, building: 'OGH', floor: 'Ground', beds: 2 },
  { id: '11', type: 'Standard', restricted: true, building: 'OGH', floor: 'Ground', beds: 2 },
  { id: '12', type: 'VIP', restricted: true, building: 'OGH', floor: 'Ground', beds: 2 },
  { id: '13', type: 'VVIP', restricted: true, building: 'OGH', floor: 'Ground', beds: 2, note: 'GM / Member / Minister' },
  { id: '14A', type: 'Semi-VIP', restricted: false, building: 'OGH', floor: 'First', beds: 2 },
  { id: '14B', type: '4-Bedded', restricted: false, building: 'OGH', floor: 'First', beds: 4 },
  { id: '15', type: '4-Bedded', restricted: false, building: 'OGH', floor: 'First', beds: 4 },
  { id: '16', type: 'Normal', restricted: false, building: 'OGH', floor: 'First', beds: 2 },
  { id: '17', type: 'Normal', restricted: false, building: 'OGH', floor: 'First', beds: 2 },
  { id: '18', type: 'Normal', restricted: false, building: 'OGH', floor: 'First', beds: 2 },
  { id: '19', type: '4-Bedded', restricted: false, building: 'OGH', floor: 'First', beds: 4 },
  { id: '20', type: 'Normal', restricted: false, building: 'OGH', floor: 'First', beds: 2 },
  { id: '21', type: 'Normal', restricted: false, building: 'OGH', floor: 'First', beds: 2 },
  { id: '22', type: 'Normal', restricted: false, building: 'OGH', floor: 'First', beds: 2 },
  { id: '23', type: '4-Bedded', restricted: false, building: 'OGH', floor: 'First', beds: 4 },
  { id: '24', type: '4-Bedded', restricted: false, building: 'OGH', floor: 'First', beds: 4 },
  { id: '25', type: 'VIP 4-Bedded', restricted: false, building: 'OGH', floor: 'First', beds: 4 },
  { id: '26', type: '4-Bedded', restricted: false, building: 'OGH', floor: 'First', beds: 4 },
  { id: '27', type: 'Standard', restricted: false, building: 'OGH', floor: 'First', beds: 2 },
  { id: '28', type: '4-Bedded', restricted: false, building: 'OGH', floor: 'First', beds: 4 },

  // ORH - 33 Rooms total (14 Offline + 19 PRAVAS Online)
  { id: '101', type: '2-Bedded', restricted: false, building: 'ORH', floor: 'First', beds: 2, note: 'Buffer' },
  { id: '107', type: '4-Bedded', restricted: false, building: 'ORH', floor: 'First', beds: 4, note: 'Offline Transit' },
  { id: '108', type: '4-Bedded', restricted: false, building: 'ORH', floor: 'First', beds: 4, note: 'Offline Transit' },
  { id: '109', type: '4-Bedded', restricted: false, building: 'ORH', floor: 'First', beds: 4, note: 'Offline Transit' },
  { id: '110', type: '4-Bedded', restricted: false, building: 'ORH', floor: 'First', beds: 4, note: 'Offline Transit' },
  { id: '203', type: '4-Bedded', restricted: false, building: 'ORH', floor: 'Second', beds: 4, note: 'Buffer' },
  { id: 'T1', type: '2-Bedded', restricted: false, building: 'ORH', floor: 'Transit', beds: 2, note: 'Offline Transit' },
  { id: 'T2', type: '2-Bedded', restricted: false, building: 'ORH', floor: 'Transit', beds: 2, note: 'Offline Transit' },
  { id: 'T3', type: '2-Bedded', restricted: false, building: 'ORH', floor: 'Transit', beds: 2, note: 'Offline Transit' },
  { id: 'T4', type: '2-Bedded', restricted: false, building: 'ORH', floor: 'Transit', beds: 2, note: 'Offline Transit' },
  { id: 'T5', type: '2-Bedded', restricted: false, building: 'ORH', floor: 'Transit', beds: 2, note: 'Offline Transit' },
  { id: 'T6', type: '2-Bedded', restricted: false, building: 'ORH', floor: 'Transit', beds: 2, note: 'Offline Transit' },
  { id: 'T7', type: '2-Bedded', restricted: false, building: 'ORH', floor: 'Transit', beds: 2, note: 'Offline Transit' },
  { id: 'T8', type: '2-Bedded', restricted: false, building: 'ORH', floor: 'Transit', beds: 2, note: 'Offline Transit' },

  // ORH Online (PRAVAS) - 19 Rooms (11 Auto-Allotment + 8 HO Quota; restricted so offline auto-allotment skips them)
  { id: '102', type: '4-Bedded', restricted: true, building: 'ORH', floor: 'First', beds: 4, note: 'PRAVAS Auto-Allotment' },
  { id: '103', type: '4-Bedded', restricted: true, building: 'ORH', floor: 'First', beds: 4, note: 'PRAVAS Auto-Allotment' },
  { id: '104', type: '2-Bedded', restricted: true, building: 'ORH', floor: 'First', beds: 2, note: 'PRAVAS HO Quota' },
  { id: '105', type: '4-Bedded', restricted: true, building: 'ORH', floor: 'First', beds: 4, note: 'PRAVAS HO Quota' },
  { id: '106', type: '2-Bedded', restricted: true, building: 'ORH', floor: 'First', beds: 2, note: 'PRAVAS Auto-Allotment • Suboptimal condition' },
  { id: '111', type: '2-Bedded', restricted: true, building: 'ORH', floor: 'First', beds: 2, note: 'PRAVAS HO Quota' },
  { id: '112', type: '2-Bedded', restricted: true, building: 'ORH', floor: 'First', beds: 2, note: 'PRAVAS HO Quota' },
  { id: '113', type: '2-Bedded', restricted: true, building: 'ORH', floor: 'First', beds: 2, note: 'PRAVAS HO Quota' },
  { id: '114', type: '2-Bedded', restricted: true, building: 'ORH', floor: 'First', beds: 2, note: 'PRAVAS Auto-Allotment' },
  { id: '201A', type: '4-Bedded', restricted: true, building: 'ORH', floor: 'Second', beds: 4, note: 'PRAVAS HO Quota • Superior condition' },
  { id: '201B', type: '4-Bedded', restricted: true, building: 'ORH', floor: 'Second', beds: 4, note: 'PRAVAS HO Quota • Superior condition' },
  { id: '202', type: '2-Bedded', restricted: true, building: 'ORH', floor: 'Second', beds: 2, note: 'PRAVAS Auto-Allotment' },
  { id: '204', type: '2-Bedded', restricted: true, building: 'ORH', floor: 'Second', beds: 2, note: 'PRAVAS Auto-Allotment' },
  { id: '205', type: '4-Bedded', restricted: true, building: 'ORH', floor: 'Second', beds: 4, note: 'PRAVAS Auto-Allotment' },
  { id: '206', type: '2-Bedded', restricted: true, building: 'ORH', floor: 'Second', beds: 2, note: 'PRAVAS Auto-Allotment' },
  { id: '207', type: '2-Bedded', restricted: true, building: 'ORH', floor: 'Second', beds: 2, note: 'PRAVAS Auto-Allotment' },
  { id: '208', type: '2-Bedded', restricted: true, building: 'ORH', floor: 'Second', beds: 2, note: 'PRAVAS HO Quota' },
  { id: '209', type: '2-Bedded', restricted: true, building: 'ORH', floor: 'Second', beds: 2, note: 'PRAVAS Auto-Allotment' },
  { id: '210', type: '2-Bedded', restricted: true, building: 'ORH', floor: 'Second', beds: 2, note: 'PRAVAS Auto-Allotment' },

  // New Delhi Rest Houses - 14 Rooms total (Anand Vihar, Tilak Bridge, NDLS, Abhinandan)
  { id: 'AV-1', type: 'VVIP', restricted: true, building: 'New Delhi', floor: 'Anand Vihar', beds: 2, note: 'Suite 1 • Reserved for GM (PRAVAS)' },
  { id: 'AV-2', type: 'Standard', restricted: false, building: 'New Delhi', floor: 'Anand Vihar', beds: 2, note: 'HO Quota (PRAVAS)' },
  { id: 'AV-3', type: 'Standard', restricted: false, building: 'New Delhi', floor: 'Anand Vihar', beds: 2, note: 'HO Quota (PRAVAS)' },
  { id: 'AV-4', type: 'Standard', restricted: false, building: 'New Delhi', floor: 'Anand Vihar', beds: 2, note: 'HO Quota (PRAVAS)' },
  { id: 'AV-5', type: 'Standard', restricted: false, building: 'New Delhi', floor: 'Anand Vihar', beds: 2, note: 'Auto Allotment (PRAVAS)' },
  { id: 'AV-6', type: 'Standard', restricted: false, building: 'New Delhi', floor: 'Anand Vihar', beds: 2, note: 'Auto Allotment (PRAVAS)' },
  { id: 'AV-7', type: 'Standard', restricted: false, building: 'New Delhi', floor: 'Anand Vihar', beds: 2, note: 'Auto Allotment (PRAVAS)' },
  { id: 'AV-8', type: 'Standard', restricted: false, building: 'New Delhi', floor: 'Anand Vihar', beds: 2, note: 'Auto Allotment (PRAVAS)' },
  { id: 'AV-9', type: 'Standard', restricted: false, building: 'New Delhi', floor: 'Anand Vihar', beds: 2, note: 'Auto Allotment (PRAVAS)' },
  { id: 'TB-1', type: 'Standard', restricted: false, building: 'New Delhi', floor: 'Tilak Bridge', beds: 2, note: 'Available for Allotment' },
  { id: 'TB-2', type: 'Standard', restricted: true, building: 'New Delhi', floor: 'Tilak Bridge', beds: 2, note: 'Occupied by Protocol Inspector' },
  { id: 'NDLS-1', type: 'Standard', restricted: false, building: 'New Delhi', floor: 'NDLS', beds: 2, note: 'New Delhi Railway Station' },
  { id: 'ABH-1', type: 'Standard', restricted: false, building: 'New Delhi', floor: 'Abhinandan', beds: 2, note: 'Operational (Offline)' },
  { id: 'ABH-2', type: 'Standard', restricted: true, building: 'New Delhi', floor: 'Abhinandan', beds: 2, note: 'Under Construction' },

  // Howrah (Kolkata) - 2 Rooms
  { id: '214', type: 'Standard', restricted: false, building: 'Howrah', floor: 'Howrah', beds: 2, note: 'Renovated • Satisfactory' },
  { id: '215', type: 'Standard', restricted: true, building: 'Howrah', floor: 'Howrah', beds: 2, note: 'Unsatisfactory (Exchange proposed)' },

  // Nainital - 1 Room
  { id: 'NT-1', type: 'Standard', restricted: false, building: 'Nainital', floor: 'Nainital', beds: 2, note: 'Nainital Rest House' },

  // Puri - 1 Room
  { id: 'PR-1', type: 'Standard', restricted: false, building: 'Puri', floor: 'Puri', beds: 2, note: 'Puri Rest House' }
];

// Generate default room priority score thresholds (1000 = Manual Only, never auto-allotted)
export const DEFAULT_ROOM_CONFIGS = {};
INITIAL_ROOMS.forEach(r => {
  let score = 100; // Base default for ORH transit
  if (r.building === 'OGH') {
    if (r.id === '13') {
      score = 1000; // 1000 = Highest Priority (Manual Only, never on auto)
    } else if (r.type.includes('VIP') && !r.type.includes('Semi')) {
      score = 250; // VIP Suites (09, 12, 25)
    } else if (r.type.includes('Semi-VIP')) {
      score = 220; // Semi-VIP (14A)
    } else if (r.floor === 'Ground') {
      score = 180; // Ground Floor Standard Suites
    } else {
      score = 140; // First Floor Standard Suites
    }
  } else if (r.building === 'ORH') {
    if (r.restricted) {
      score = 1000; // PRAVAS Online Rooms (Manual Only, never auto-allotted offline)
    } else if (['101', '203'].includes(r.id)) {
      score = 120; // ORH Buffer Suites
    } else {
      score = 100; // ORH Transit Suites
    }
  } else {
    score = r.restricted ? 1000 : 140;
  }
  DEFAULT_ROOM_CONFIGS[`${r.building}_${r.id}`] = score.toString();
});

export const STORAGE_KEYS = {
  DATA: 'blw_accomm_data_v5',
  CONFIG: 'blw_room_config',
  LOGIN: 'blw_logged_in',
  CRED: 'blw_credentials',
  THEME: 'blw_theme',
  ALLOTMENT_SETTINGS: 'blw_allotment_settings_v7',
  REQUESTS_SCRIPT_URL: 'blw_requests_script_url',
  REQUESTS_CACHE: 'blw_requests_cache_v1',
  CARD_DISPLAY_SETTINGS: 'blw_card_display_settings_v1',
  RANK_PRIORITY_ORDER: 'blw_rank_priority_order_v1',
  REQUESTER_ALIASES: 'blw_requester_aliases_v1',
  LOCATION_ALIASES: 'blw_location_aliases_v1',
  DISMISSED_REQUESTER_PAIRS: 'blw_dismissed_requester_pairs_v1',
  PRAVAS_CACHE: 'blw_pravas_cache_v1'
};

export const CATEGORIES = [
  { value: 'On Duty', label: 'On Duty (Official / सरकारी)', color: 'var(--cat-duty)' },
  { value: 'Private', label: 'Private (प्राइवेट)', color: 'var(--cat-private)' },
  { value: 'Private PSU', label: 'Private PSU (प्राइवेट पीएसयू)', color: '#0d9488' },
  { value: 'Guest', label: 'Guest (अतिथि)', color: 'var(--cat-guest)' },
  { value: 'Reserved', label: 'Reserved (Contingency / आरक्षित)', color: '#6366f1' },
  { value: 'Maintenance', label: 'Blocked for Maintenance', color: 'var(--blocked)' }
];
