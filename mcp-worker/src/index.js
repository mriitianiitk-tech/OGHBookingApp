/**
 * OGH / ORH Accommodation Decision-Support MCP Server (Read-Only)
 * Hosted on Cloudflare Workers (Streamable HTTP JSON-RPC 2.0)
 *
 * Environment Variables / Secrets:
 * - SUPABASE_URL (var in wrangler.jsonc)
 * - SUPABASE_KEY (secret: `wrangler secret put SUPABASE_KEY`)
 * - APPS_SCRIPT_URL (secret: `wrangler secret put APPS_SCRIPT_URL`)
 * - MCP_AUTH_TOKEN (optional secret: `wrangler secret put MCP_AUTH_TOKEN`)
 */

const PROTOCOL_VERSION = '2024-11-05';

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id',
      ...extraHeaders
    }
  });
}

async function fetchSupabaseRow(env, rowId) {
  const url = `${env.SUPABASE_URL}/rest/v1/app_data?id=eq.${encodeURIComponent(rowId)}&select=roomsJson`;
  const res = await fetch(url, {
    headers: {
      apikey: env.SUPABASE_KEY,
      Authorization: `Bearer ${env.SUPABASE_KEY}`
    }
  });
  if (!res.ok) {
    throw new Error(`Supabase error (${res.status}) fetching ${rowId}`);
  }
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0 || !rows[0].roomsJson) {
    return null;
  }
  return JSON.parse(rows[0].roomsJson);
}

async function fetchSheetRequests(env) {
  if (!env.APPS_SCRIPT_URL) {
    throw new Error('APPS_SCRIPT_URL secret is not configured on this Worker.');
  }
  const sep = env.APPS_SCRIPT_URL.includes('?') ? '&' : '?';
  const res = await fetch(`${env.APPS_SCRIPT_URL}${sep}_t=${Date.now()}`, { redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`Apps Script HTTP ${res.status}`);
  }
  const data = await res.json();
  if (!data.success) {
    throw new Error(data.error || 'Apps Script returned an error');
  }
  return (data.requests || []).map(r => ({
    ...r,
    building: /^ogh$/i.test(r.building || '') ? 'OGH' : /^orh$/i.test(r.building || '') ? 'ORH' : (r.building || 'OGH'),
    roomsAsked: Number(r.roomsAsked) || 1,
    status: r.status || 'Pending',
    dateFromISO: normalizeISO(r.dateFrom),
    dateToISO: normalizeISO(r.dateTo)
  }));
}

function normalizeISO(dateStr) {
  if (!dateStr) return '';
  const s = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  const d = new Date(s);
  return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

function normalizePersonKey(rawName) {
  let s = String(rawName || '').trim();
  if (!s) return '';
  if (s.includes(',')) {
    const before = s.split(',')[0].trim();
    if (before.length >= 3) s = before;
  }
  s = s.replace(/\([^)]*\)/g, ' ');
  s = s.replace(/\+\s*\d+/g, ' ');
  s = s.replace(/\b(and|&)\s+family\b/gi, ' ');
  s = s.replace(/\b(shri|sh|smt|col|dr|er|mr|mrs|ms|prof|ex|retd|rtd)\b\.?/gi, ' ');
  return s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function evaluateRoomAtTime(room, refDate) {
  const refMs = refDate.getTime();
  const bookings = room.bookings || [];
  const active = bookings.find(b => {
    const s = new Date(b.checkIn).getTime();
    const e = new Date(b.checkOut).getTime();
    return s <= refMs && e >= refMs;
  });
  const upcoming24h = bookings
    .filter(b => {
      const s = new Date(b.checkIn).getTime();
      const diff = s - refMs;
      return diff > 0 && diff <= 24 * 60 * 60 * 1000;
    })
    .sort((a, b) => new Date(a.checkIn) - new Date(b.checkIn));

  let status = 'vacant';
  if (active) {
    status = active.category === 'Maintenance' ? 'maintenance' : 'occupied';
  } else if (upcoming24h.length > 0) {
    status = 'upcoming_24h';
  }

  return {
    id: room.id,
    building: room.building,
    type: room.type,
    floor: room.floor,
    beds: room.beds || 2,
    restricted: Boolean(room.restricted),
    priorityScore: Number(room.priorityScore || (room.restricted ? 1000 : 140)),
    tags: room.tags || [],
    note: room.note || '',
    status,
    activeBooking: active || null,
    next24hBooking: upcoming24h[0] || null
  };
}

function isRoomVacantInInterval(room, startMs, endMs) {
  return !(room.bookings || []).some(b => {
    const bStart = new Date(b.checkIn).getTime();
    const bEnd = new Date(b.checkOut).getTime();
    return startMs < bEnd && endMs > bStart;
  });
}

const TOOLS = [
  {
    name: 'get_room_inventory_and_status',
    description: 'Get live or future point-in-time room inventory, occupancy status (vacant, occupied, upcoming_24h, maintenance), and active bookings.',
    inputSchema: {
      type: 'object',
      properties: {
        building: { type: 'string', description: 'Optional rest house filter (e.g. OGH, ORH, New Delhi, Howrah, Nainital, Puri)' },
        atTime: { type: 'string', description: 'Optional ISO date-time (e.g. 2026-12-20T14:00:00). Defaults to current time.' },
        includeHidden: { type: 'boolean', description: 'Include rooms marked hidden in Room Matrix (default false)' }
      }
    }
  },
  {
    name: 'check_vacancy_for_interval',
    description: 'Find all rooms completely vacant across a check-in to check-out interval, sorted by priority score.',
    inputSchema: {
      type: 'object',
      required: ['checkIn', 'checkOut'],
      properties: {
        checkIn: { type: 'string', description: 'Check-in ISO date or datetime (e.g. 2026-12-20T14:00:00)' },
        checkOut: { type: 'string', description: 'Check-out ISO date or datetime (e.g. 2026-12-22T10:00:00)' },
        building: { type: 'string', description: 'Optional rest house filter (OGH, ORH, New Delhi, etc.)' },
        onlyAutoEligible: { type: 'boolean', description: 'Exclude restricted/manual-only rooms (default false)' }
      }
    }
  },
  {
    name: 'get_pending_requests_and_demand',
    description: 'Fetch accommodation requests from the Google Sheet and compute date-wise demand vs available room capacity.',
    inputSchema: {
      type: 'object',
      properties: {
        building: { type: 'string', description: 'Optional rest house filter' },
        includeBooked: { type: 'boolean', description: 'Include already booked requests (default false)' },
        includePast: { type: 'boolean', description: 'Include past-dated requests (default false)' }
      }
    }
  },
  {
    name: 'get_requester_history',
    description: 'Analyze repeat requesters (Referring Officer, Guest, or both) using merged aliases from Supabase: request counts, unique dates, rooms asked vs rooms got.',
    inputSchema: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['officer', 'guest', 'both'], description: 'Group by officer (default), guest, or both' },
        query: { type: 'string', description: 'Optional name filter' }
      }
    }
  },
  {
    name: 'recommend_allotment_for_request',
    description: 'Recommend best available rooms for a given checkIn/checkOut interval and roomsNeeded, flagging restricted/VIP rooms or capacity shortfalls.',
    inputSchema: {
      type: 'object',
      required: ['building', 'checkIn', 'checkOut'],
      properties: {
        building: { type: 'string', description: 'Rest house (e.g. OGH, ORH, New Delhi)' },
        checkIn: { type: 'string', description: 'Check-in ISO datetime' },
        checkOut: { type: 'string', description: 'Check-out ISO datetime' },
        roomsNeeded: { type: 'number', description: 'Number of rooms requested (default 1)' },
        preferVip: { type: 'boolean', description: 'Prioritize VIP/VVIP rooms first (default false)' }
      }
    }
  }
];

async function handleToolCall(name, args = {}, env) {
  if (name === 'get_room_inventory_and_status') {
    const rooms = (await fetchSupabaseRow(env, 'state')) || [];
    const refDate = args.atTime ? new Date(args.atTime) : new Date();
    const filtered = rooms.filter(r => {
      if (!args.includeHidden && r.hiddenInMatrix) return false;
      if (args.building && r.building.toLowerCase() !== args.building.toLowerCase()) return false;
      return true;
    });
    const evaluated = filtered.map(r => evaluateRoomAtTime(r, refDate));
    const summary = {
      atTime: refDate.toISOString(),
      total: evaluated.length,
      vacant: evaluated.filter(r => r.status === 'vacant').length,
      occupied: evaluated.filter(r => r.status === 'occupied').length,
      upcoming_24h: evaluated.filter(r => r.status === 'upcoming_24h').length,
      maintenance: evaluated.filter(r => r.status === 'maintenance').length
    };
    return { summary, rooms: evaluated };
  }

  if (name === 'check_vacancy_for_interval') {
    const startMs = new Date(args.checkIn).getTime();
    const endMs = new Date(args.checkOut).getTime();
    if (isNaN(startMs) || isNaN(endMs) || startMs >= endMs) {
      throw new Error('Invalid checkIn / checkOut interval');
    }
    const rooms = (await fetchSupabaseRow(env, 'state')) || [];
    const vacant = rooms
      .filter(r => {
        if (r.hiddenInMatrix) return false;
        if (args.building && r.building.toLowerCase() !== args.building.toLowerCase()) return false;
        if (args.onlyAutoEligible && r.restricted) return false;
        return isRoomVacantInInterval(r, startMs, endMs);
      })
      .map(r => ({
        id: r.id,
        building: r.building,
        type: r.type,
        floor: r.floor,
        beds: r.beds || 2,
        restricted: Boolean(r.restricted),
        priorityScore: Number(r.priorityScore || (r.restricted ? 1000 : 140)),
        tags: r.tags || [],
        note: r.note || ''
      }))
      .sort((a, b) => a.priorityScore - b.priorityScore);

    return { checkIn: args.checkIn, checkOut: args.checkOut, totalVacant: vacant.length, vacantRooms: vacant };
  }

  if (name === 'get_pending_requests_and_demand') {
    const [requests, rooms] = await Promise.all([
      fetchSheetRequests(env),
      fetchSupabaseRow(env, 'state')
    ]);
    const todayISO = new Date().toISOString().slice(0, 10);

    const filtered = requests.filter(r => {
      if (args.building && r.building.toLowerCase() !== args.building.toLowerCase()) return false;
      const isBooked = ['booked', 'allotted'].includes(String(r.status || '').toLowerCase());
      if (!args.includeBooked && isBooked) return false;
      const endISO = r.dateToISO || r.dateFromISO;
      if (!args.includePast && endISO && endISO < todayISO) return false;
      return true;
    });

    const dateMap = new Map();
    filtered.forEach(req => {
      if (!req.dateFromISO || !req.dateToISO) return;
      const cur = new Date(`${req.dateFromISO}T00:00:00`);
      const end = new Date(`${req.dateToISO}T00:00:00`);
      let safety = 0;
      while (cur <= end && safety < 120) {
        const iso = cur.toISOString().slice(0, 10);
        if (!dateMap.has(iso)) {
          dateMap.set(iso, { date: iso, requests: 0, roomsAsked: 0 });
        }
        const entry = dateMap.get(iso);
        entry.requests += 1;
        entry.roomsAsked += req.roomsAsked;
        cur.setDate(cur.getDate() + 1);
        safety++;
      }
    });

    const dateSummary = Array.from(dateMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(row => {
        const noon = new Date(`${row.date}T12:00:00Z`);
        const matchingRooms = (rooms || []).filter(rm => {
          if (rm.hiddenInMatrix) return false;
          if (args.building && rm.building.toLowerCase() !== args.building.toLowerCase()) return false;
          return true;
        });
        const vacantAtNoon = matchingRooms.filter(rm => evaluateRoomAtTime(rm, noon).status === 'vacant').length;
        return {
          ...row,
          vacantRoomsInApp: vacantAtNoon,
          shortfall: Math.max(0, row.roomsAsked - vacantAtNoon)
        };
      });

    return { totalRequests: filtered.length, dateWiseDemandVsCapacity: dateSummary, requests: filtered };
  }

  if (name === 'get_requester_history') {
    const [requests, aliases] = await Promise.all([
      fetchSheetRequests(env),
      fetchSupabaseRow(env, 'requester_aliases')
    ]);
    const aliasMap = aliases || {};
    const mode = args.mode || 'officer';
    const groups = new Map();

    requests.forEach(req => {
      const names = [];
      if (mode === 'officer') names.push(req.referringOfficer || 'Unspecified');
      else if (mode === 'guest') names.push(req.guestName || 'Unspecified');
      else {
        if (req.referringOfficer) names.push(req.referringOfficer);
        if (req.guestName) names.push(req.guestName);
      }

      names.forEach(raw => {
        const nk = normalizePersonKey(raw) || raw.toLowerCase();
        const merged = aliasMap[nk];
        const gKey = merged ? `m::${merged.toLowerCase()}` : `n::${nk}`;
        if (!groups.has(gKey)) {
          groups.set(gKey, {
            requester: merged || raw.split(',')[0].trim(),
            requestIds: new Set(),
            uniqueDates: new Set(),
            requests: 0,
            roomsAsked: 0,
            roomsGot: 0,
            pendingRooms: 0,
            ranks: new Set()
          });
        }
        const g = groups.get(gKey);
        if (req.rank) g.ranks.add(req.rank);
        if (g.requestIds.has(req.id)) return;
        g.requestIds.add(req.id);
        g.requests += 1;
        g.roomsAsked += req.roomsAsked;
        const isBooked = ['booked', 'allotted'].includes(String(req.status || '').toLowerCase());
        if (isBooked) g.roomsGot += req.roomsAsked;
        else g.pendingRooms += req.roomsAsked;

        if (req.dateFromISO && req.dateToISO) {
          const cur = new Date(`${req.dateFromISO}T00:00:00`);
          const end = new Date(`${req.dateToISO}T00:00:00`);
          let safety = 0;
          while (cur <= end && safety < 120) {
            g.uniqueDates.add(cur.toISOString().slice(0, 10));
            cur.setDate(cur.getDate() + 1);
            safety++;
          }
        }
      });
    });

    let list = Array.from(groups.values()).map(g => ({
      requester: g.requester,
      requests: g.requests,
      uniqueDates: g.uniqueDates.size,
      roomsAsked: g.roomsAsked,
      roomsGot: g.roomsGot,
      pendingRooms: g.pendingRooms,
      ranks: Array.from(g.ranks)
    }));

    if (args.query) {
      const q = args.query.toLowerCase();
      list = list.filter(x => x.requester.toLowerCase().includes(q));
    }

    list.sort((a, b) => b.requests - a.requests || b.roomsAsked - a.roomsAsked);
    return { mode, totalRequesters: list.length, requesters: list };
  }

  if (name === 'recommend_allotment_for_request') {
    const startMs = new Date(args.checkIn).getTime();
    const endMs = new Date(args.checkOut).getTime();
    const needed = Number(args.roomsNeeded) || 1;
    if (isNaN(startMs) || isNaN(endMs) || startMs >= endMs) {
      throw new Error('Invalid checkIn / checkOut interval');
    }

    const rooms = (await fetchSupabaseRow(env, 'state')) || [];
    const available = rooms
      .filter(r => !r.hiddenInMatrix && r.building.toLowerCase() === args.building.toLowerCase() && isRoomVacantInInterval(r, startMs, endMs))
      .map(r => ({
        id: r.id,
        type: r.type,
        floor: r.floor,
        beds: r.beds || 2,
        restricted: Boolean(r.restricted),
        priorityScore: Number(r.priorityScore || (r.restricted ? 1000 : 140)),
        note: r.note || ''
      }))
      .sort((a, b) => {
        if (args.preferVip) {
          const aVip = (a.type || '').includes('VIP') ? 0 : 1;
          const bVip = (b.type || '').includes('VIP') ? 0 : 1;
          if (aVip !== bVip) return aVip - bVip;
        }
        if (a.restricted !== b.restricted) return a.restricted ? 1 : -1;
        return a.priorityScore - b.priorityScore;
      });

    return {
      building: args.building,
      roomsNeeded: needed,
      availableCount: available.length,
      canFulfill: available.length >= needed,
      recommendedRooms: available.slice(0, needed),
      otherAvailableRooms: available.slice(needed)
    };
  }

  throw new Error(`Unknown tool: ${name}`);
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id'
        }
      });
    }

    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/health') {
      return jsonResponse({ ok: true, service: 'ogh-booking-mcp', mode: 'read-only' });
    }

    if (env.MCP_AUTH_TOKEN) {
      const auth = request.headers.get('Authorization') || '';
      if (auth !== `Bearer ${env.MCP_AUTH_TOKEN}`) {
        return jsonResponse({ error: 'Unauthorized' }, 401);
      }
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Use POST for MCP JSON-RPC requests or GET /health' }, 405);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
    }

    const { id = null, method, params = {} } = body;

    try {
      if (method === 'initialize') {
        return jsonResponse({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: { tools: {} },
            serverInfo: { name: 'ogh-booking-mcp', version: '1.0.0' }
          }
        });
      }

      if (method === 'notifications/initialized') {
        return new Response(null, { status: 202 });
      }

      if (method === 'ping') {
        return jsonResponse({ jsonrpc: '2.0', id, result: {} });
      }

      if (method === 'tools/list') {
        return jsonResponse({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
      }

      if (method === 'tools/call') {
        const result = await handleToolCall(params.name, params.arguments || {}, env);
        return jsonResponse({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
          }
        });
      }

      return jsonResponse({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` }
      }, 404);
    } catch (err) {
      return jsonResponse({
        jsonrpc: '2.0',
        id,
        error: { code: -32000, message: err.message || 'Internal error' }
      }, 500);
    }
  }
};
