/**
 * Google Apps Script Web App for OGH / ORH Request Sheet
 *
 * Setup Instructions:
 * 1. Open your Google Sheet ("OGH ORH request") -> Extensions -> Apps Script.
 * 2. Replace any existing code in Code.gs with this entire file and Save.
 * 3. Click Deploy -> New deployment -> Select type: Web app.
 * 4. Set "Execute as" = Me, and "Who has access" = Anyone.
 * 5. Click Deploy, authorize permissions, and copy the Web App URL.
 * 6. Paste that Web App URL into the Requests tab (or Settings) in the BLW App.
 */

const SHEET_NAME = 'Sheet1';
const PRAVAS_SHEET_NAME = 'PRAVAS';

function getOrCreateTrackingColumns_(sheet) {
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim());

  const ensureCol = (title) => {
    let idx = headers.findIndex(h => h.toLowerCase() === title.toLowerCase());
    if (idx === -1) {
      idx = headers.length;
      headers.push(title);
      sheet.getRange(1, idx + 1).setValue(title);
    }
    return idx + 1; // 1-based column index
  };

  return {
    statusCol: ensureCol('Status'),
    roomsCol: ensureCol('Allotted Rooms'),
    bookedAtCol: ensureCol('Booked At')
  };
}

function formatCellDate_(val, tz) {
  if (!val) return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
  }
  const str = String(val).trim();
  // Convert DD-MM-YYYY or DD/MM/YYYY to YYYY-MM-DD
  const dmy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    const d = dmy[1].padStart(2, '0');
    const m = dmy[2].padStart(2, '0');
    return `${dmy[3]}-${m}-${d}`;
  }
  return str;
}

function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const source = (e && e.parameter && e.parameter.source)
      ? String(e.parameter.source).trim().toLowerCase()
      : '';
    if (source === 'pravas') {
      const statusFilter = (e && e.parameter && e.parameter.status)
        ? String(e.parameter.status).trim().toUpperCase()
        : '';
      const bookings = getPravasBookings_(ss, statusFilter);
      return ContentService
        .createTextOutput(JSON.stringify({ success: true, source: 'pravas', bookings: bookings }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    const sheet = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];
    const tz = ss.getSpreadsheetTimeZone();
    const data = sheet.getDataRange().getValues();
    const displayData = sheet.getDataRange().getDisplayValues();

    if (data.length <= 1) {
      return ContentService
        .createTextOutput(JSON.stringify({ success: true, requests: [] }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    const headers = data[0].map(h => String(h).trim().toLowerCase());
    const findCol = (candidates) => {
      for (let i = 0; i < candidates.length; i++) {
        const idx = headers.indexOf(candidates[i].toLowerCase());
        if (idx !== -1) return idx;
      }
      return -1;
    };

    const colMap = {
      dateFrom: findCol(['date from']),
      dateTo: findCol(['date to']),
      building: findCol(['ogh / orh', 'ogh/orh', 'building']),
      guestName: findCol(['name of guest', 'guest name', 'name']),
      roomsAsked: findCol(['no. of rooms asked', 'rooms asked', 'rooms']),
      category: findCol(['on duty / personal / guest', 'category']),
      referringOfficer: findCol(['referring officer']),
      rank: findCol(['rank', 'rank of referring officer']),
      rankPriority: findCol(['rank priority']),
      requestReceivedAt: findCol(['request received at']),
      checkInTime: findCol(['check-in time', 'checkin time']),
      checkOutTime: findCol(['check-out time', 'checkout time']),
      contactNo: findCol(['contact no.', 'contact no', 'mobile', 'phone']),
      remarks: findCol(['remarks']),
      status: findCol(['status']),
      allottedRooms: findCol(['allotted rooms']),
      bookedAt: findCol(['booked at'])
    };

    const requests = [];
    for (let r = 1; r < data.length; r++) {
      const row = data[r];
      const guestName = colMap.guestName !== -1 ? String(row[colMap.guestName] || '').trim() : '';
      const dateFrom = colMap.dateFrom !== -1 ? formatCellDate_(row[colMap.dateFrom], tz) : '';
      const dateTo = colMap.dateTo !== -1 ? formatCellDate_(row[colMap.dateTo], tz) : '';

      // Skip completely empty rows
      if (!guestName && !dateFrom && !dateTo) continue;

      const rawStatus = colMap.status !== -1 ? String(row[colMap.status] || '').trim() : '';

      const rawBuilding = colMap.building !== -1 ? String(row[colMap.building] || '').trim() : 'OGH';
      const normalizedBuilding = /^ogh$/i.test(rawBuilding)
        ? 'OGH'
        : /^orh$/i.test(rawBuilding)
          ? 'ORH'
          : (rawBuilding || 'OGH');

      requests.push({
        rowIndex: r + 1, // 1-based sheet row number
        dateFrom: dateFrom,
        dateTo: dateTo,
        building: normalizedBuilding,
        guestName: guestName,
        roomsAsked: colMap.roomsAsked !== -1 ? (Number(row[colMap.roomsAsked]) || 1) : 1,
        category: colMap.category !== -1 ? String(row[colMap.category] || '').trim() : '',
        referringOfficer: colMap.referringOfficer !== -1 ? String(row[colMap.referringOfficer] || '').trim() : '',
        rank: colMap.rank !== -1 ? String(row[colMap.rank] || '').trim() : '',
        rankPriority: colMap.rankPriority !== -1 && row[colMap.rankPriority] !== ''
          ? Number(row[colMap.rankPriority])
          : null,
        requestReceivedAt: colMap.requestReceivedAt !== -1
          ? (row[colMap.requestReceivedAt] instanceof Date
              ? Utilities.formatDate(row[colMap.requestReceivedAt], tz, 'dd/MM/yyyy, HH:mm')
              : String(row[colMap.requestReceivedAt] || '').trim())
          : '',
        checkInTime: colMap.checkInTime !== -1 ? String(displayData[r][colMap.checkInTime] || '').trim() : '',
        checkOutTime: colMap.checkOutTime !== -1 ? String(displayData[r][colMap.checkOutTime] || '').trim() : '',
        contactNo: colMap.contactNo !== -1 ? String(displayData[r][colMap.contactNo] || '').trim() : '',
        remarks: colMap.remarks !== -1 ? String(row[colMap.remarks] || '').trim() : '',
        status: rawStatus || 'Pending',
        allottedRooms: colMap.allottedRooms !== -1 ? String(row[colMap.allottedRooms] || '').trim() : '',
        bookedAt: colMap.bookedAt !== -1 ? String(row[colMap.bookedAt] || '').trim() : ''
      });
    }

    return ContentService
      .createTextOutput(JSON.stringify({ success: true, requests: requests }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents || '{}');
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];
    const cols = getOrCreateTrackingColumns_(sheet);

    const rowIndex = Number(payload.rowIndex);
    if (!rowIndex || rowIndex < 2) {
      throw new Error('Invalid rowIndex provided.');
    }

    if (payload.action === 'markBooked') {
      const statusText = payload.status || 'Booked';
      const roomsText = Array.isArray(payload.allottedRooms)
        ? payload.allottedRooms.join(', ')
        : String(payload.allottedRooms || '');
      const bookedAtText = payload.bookedAt || Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd-MM-yyyy HH:mm');

      sheet.getRange(rowIndex, cols.statusCol).setValue(statusText);
      sheet.getRange(rowIndex, cols.roomsCol).setValue(roomsText);
      sheet.getRange(rowIndex, cols.bookedAtCol).setValue(bookedAtText);

      return ContentService
        .createTextOutput(JSON.stringify({
          success: true,
          rowIndex: rowIndex,
          status: statusText,
          allottedRooms: roomsText,
          bookedAt: bookedAtText
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (payload.action === 'markRefused') {
      const reasonText = String(payload.allottedRooms || payload.reason || '');
      const refusedAtText = payload.bookedAt || Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd-MM-yyyy HH:mm');

      sheet.getRange(rowIndex, cols.statusCol).setValue('Refused');
      sheet.getRange(rowIndex, cols.roomsCol).setValue(reasonText);
      sheet.getRange(rowIndex, cols.bookedAtCol).setValue(refusedAtText);

      return ContentService
        .createTextOutput(JSON.stringify({
          success: true,
          rowIndex: rowIndex,
          status: 'Refused',
          allottedRooms: reasonText,
          bookedAt: refusedAtText
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (payload.action === 'markCancelled') {
      const reasonText = String(payload.allottedRooms || payload.reason || '');
      const cancelledAtText = payload.bookedAt || Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd-MM-yyyy HH:mm');

      sheet.getRange(rowIndex, cols.statusCol).setValue('Cancelled');
      sheet.getRange(rowIndex, cols.roomsCol).setValue(reasonText);
      sheet.getRange(rowIndex, cols.bookedAtCol).setValue(cancelledAtText);

      return ContentService
        .createTextOutput(JSON.stringify({
          success: true,
          rowIndex: rowIndex,
          status: 'Cancelled',
          allottedRooms: reasonText,
          bookedAt: cancelledAtText
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (payload.action === 'markPending') {
      sheet.getRange(rowIndex, cols.statusCol).setValue('Pending');
      sheet.getRange(rowIndex, cols.roomsCol).setValue('');
      sheet.getRange(rowIndex, cols.bookedAtCol).setValue('');

      return ContentService
        .createTextOutput(JSON.stringify({ success: true, rowIndex: rowIndex, status: 'Pending' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (payload.action === 'updateRequest') {
      const updates = payload.updates || {};
      const lastCol = Math.max(sheet.getLastColumn(), 1);
      const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim().toLowerCase());
      const findCol1Based = (candidates) => {
        for (let i = 0; i < candidates.length; i++) {
          const idx = headers.indexOf(candidates[i].toLowerCase());
          if (idx !== -1) return idx + 1;
        }
        return -1;
      };

      const trackingCols = getOrCreateTrackingColumns_(sheet);
      const editableMap = {
        dateFrom: findCol1Based(['date from']),
        dateTo: findCol1Based(['date to']),
        building: findCol1Based(['ogh / orh', 'ogh/orh', 'building']),
        guestName: findCol1Based(['name of guest', 'guest name', 'name']),
        roomsAsked: findCol1Based(['no. of rooms asked', 'rooms asked', 'rooms']),
        category: findCol1Based(['on duty / personal / guest', 'category']),
        referringOfficer: findCol1Based(['referring officer']),
        rank: findCol1Based(['rank of referring officer', 'rank']),
        remarks: findCol1Based(['remarks']),
        status: trackingCols.statusCol,
        allottedRooms: trackingCols.roomsCol
      };

      const updatedFields = {};
      Object.keys(editableMap).forEach(field => {
        const colIdx = editableMap[field];
        if (colIdx === -1) return;
        if (!Object.prototype.hasOwnProperty.call(updates, field)) return;

        let val = updates[field];
        if (field === 'roomsAsked') {
          val = Math.max(1, Number(val) || 1);
        } else {
          val = String(val === null || val === undefined ? '' : val).trim();
        }
        sheet.getRange(rowIndex, colIdx).setValue(val);
        updatedFields[field] = val;
      });

      return ContentService
        .createTextOutput(JSON.stringify({
          success: true,
          rowIndex: rowIndex,
          updates: updatedFields
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    throw new Error('Unsupported action: ' + payload.action);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function formatCellTime_(val, tz) {
  if (!val) return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz, 'HH:mm');
  }
  return String(val).trim();
}

function getPravasBookings_(ss, statusFilter) {
  const sheet = ss.getSheetByName(PRAVAS_SHEET_NAME);
  if (!sheet) return [];
  const tz = ss.getSpreadsheetTimeZone();
  const data = sheet.getDataRange().getValues();
  const displayData = sheet.getDataRange().getDisplayValues();
  if (data.length <= 1) return [];

  const headers = data[0].map(h => String(h).trim().toLowerCase());
  const col = (name) => headers.indexOf(name.toLowerCase());
  const idx = {
    referenceId: col('reference id'),
    bookingStatus: col('booking status'),
    roomStatus: col('room status'),
    quota: col('quota'),
    bookingType: col('booking type'),
    building: col('app building'),
    location: col('app location'),
    roomId: col('app room id'),
    pravasOrhName: col('pravas orh name'),
    pravasRoomNumber: col('pravas room number'),
    dateFrom: col('date from'),
    checkInTime: col('check-in time'),
    dateTo: col('date to'),
    checkOutTime: col('check-out time'),
    bookedPeriod: col('booked period'),
    durationDays: col('duration (days)'),
    numberOfRooms: col('number of rooms'),
    officerName: col('name of officer'),
    officerDesignation: col('designation of officer'),
    officerZone: col('zone of officer'),
    serviceStatus: col('service status'),
    occupantName: col('name of occupant'),
    mobile: col('mobile number'),
    bookingDateTime: col('booking date & time'),
    bookingInstruction: col('booking instruction'),
    amount: col('amount (tentative)'),
    paidAmount: col('paid amount (tentative)'),
    refundAmount: col('refund amount')
  };

  const getStr = (row, i) => (i !== -1 && row[i] !== null && row[i] !== undefined) ? String(row[i]).trim() : '';
  const getNum = (row, i) => (i !== -1 && row[i] !== '') ? (Number(row[i]) || 0) : 0;

  const bookings = [];
  for (let r = 1; r < data.length; r++) {
    const row = data[r];
    const referenceId = getStr(row, idx.referenceId);
    if (!referenceId) continue;

    const bookingStatus = getStr(row, idx.bookingStatus).toUpperCase();
    if (statusFilter && bookingStatus !== statusFilter) continue;

    bookings.push({
      rowIndex: r + 1,
      referenceId: referenceId,
      bookingStatus: bookingStatus,
      roomStatus: getStr(row, idx.roomStatus).toUpperCase(),
      quota: getStr(row, idx.quota),
      bookingType: getStr(row, idx.bookingType),
      building: getStr(row, idx.building),
      location: getStr(row, idx.location),
      roomId: getStr(row, idx.roomId),
      pravasOrhName: getStr(row, idx.pravasOrhName),
      pravasRoomNumber: getStr(row, idx.pravasRoomNumber),
      dateFrom: idx.dateFrom !== -1 ? formatCellDate_(row[idx.dateFrom], tz) : '',
      checkInTime: idx.checkInTime !== -1 ? String(displayData[r][idx.checkInTime] || '').trim() : '',
      dateTo: idx.dateTo !== -1 ? formatCellDate_(row[idx.dateTo], tz) : '',
      checkOutTime: idx.checkOutTime !== -1 ? String(displayData[r][idx.checkOutTime] || '').trim() : '',
      bookedPeriod: getStr(row, idx.bookedPeriod),
      durationDays: getNum(row, idx.durationDays),
      numberOfRooms: getNum(row, idx.numberOfRooms) || 1,
      officerName: getStr(row, idx.officerName),
      officerDesignation: getStr(row, idx.officerDesignation),
      officerZone: getStr(row, idx.officerZone),
      serviceStatus: getStr(row, idx.serviceStatus),
      occupantName: getStr(row, idx.occupantName),
      mobile: getStr(row, idx.mobile),
      bookingDateTime: getStr(row, idx.bookingDateTime),
      bookingInstruction: getStr(row, idx.bookingInstruction),
      amount: getNum(row, idx.amount),
      paidAmount: getNum(row, idx.paidAmount),
      refundAmount: getNum(row, idx.refundAmount)
    });
  }
  return bookings;
}
