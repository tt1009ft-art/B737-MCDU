(function (root) {
  'use strict';

  const nav = typeof module === 'object' ? require('../navigation') : root.McduNavigation;
  const types = ['WAYPOINT', 'NAVAID', 'AIRPORT'];
  const navaidTypes = ['VOR', 'VOR-DME', 'VORTAC', 'DME', 'TACAN', 'NDB', 'NDB-DME', 'ILS', 'LOC'];
  const initial = () => ({ temporary: [], supplemental: [], supplementalEffectiveDate: null });
  const limit = (type, newer) => ({ WAYPOINT: newer ? 40 : 20, NAVAID: 40, AIRPORT: 6 })[type] ?? null;
  const identity = (type, name) => type + ':' + name;
  const supplementalValid = layers => date(layers.supplementalEffectiveDate) !== null;
  const usage = (layers, type) => [...layers.temporary, ...layers.supplemental].filter(item => item.type === type).length;
  const idValid = (type, text) => (type === 'RUNWAY' ? /^RW(?:0[1-9]|[12]\d|3[0-6])[LRC]?(?:\/[A-Z0-9]{2,7})?$/ :
    type === 'WAYPOINT' ? /^[A-Z0-9]{1,6}$/ : /^[A-Z0-9]{1,7}$/).test(text);

  function date(text) {
    const compact = typeof text === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(text) ? text.replaceAll('-', '') : text;
    if (typeof compact !== 'string' || !/^20\d{6}$/.test(compact)) return null;
    const iso = compact.slice(0, 4) + '-' + compact.slice(4, 6) + '-' + compact.slice(6);
    const utc = new Date(iso);
    return Number.isFinite(+utc) && utc.toISOString().slice(0, 10) === iso ? iso : null;
  }

  const frequencyUnit = type => type?.startsWith('NDB') ? 'KHZ' : 'MHZ';
  const numberInput = (text, min, max) => /^-?\d+(?:\.\d+)?$/.test(text) && +text >= min && +text <= max ? +text : null;

  function parse(field, text, record) {
    if (field === 'coordinates') return nav.readCoordinate(text);
    if (field === 'classification') return navaidTypes.includes(text) ? text : null;
    if (field === 'frequency') {
      if (frequencyUnit(record.classification) === 'KHZ') return numberInput(text, 190, 1750);
      const uhf = ['DME', 'TACAN'].includes(record.classification) ? numberInput(text, 962, 1213) : null;
      return numberInput(text, 108, 118) ?? uhf;
    }
    if (field === 'elevationFt') return numberInput(text, -2000, 20000);
    if (field === 'variationDeg') return numberInput(text, -180, 180);
    if (field === 'reference') {
      const match = /^([A-Z0-9]{1,7})\/(\d{1,3})\/(\d{1,3}(?:\.\d)?)$/.exec(text);
      return match && +match[2] <= 360 && +match[3] > 0 ?
        { referenceIdentifier: match[1], radialDeg: nav.normalizeHeading(+match[2]), distanceNm: +match[3] } : null;
    }
    return null;
  }

  function permanent(database, type, name, near, airportName) {
    if (type === 'RUNWAY') {
      const [id, code] = name.slice(2).split('/');
      const airport = database.findPermanent(code || airportName, near, true);
      const runway = database.catalog.runways[airport?.airportRef]?.find(row => row[0] === id);
      if (!runway) return null;
      return { type, name: 'RW' + id, airport: airport.icao || airport.name, lat: runway[4]?.[0] ?? null,
        lon: runway[4]?.[1] ?? null, elevationFt: runway[4]?.[2] ?? null, lengthFt: runway[1],
        layer: 'permanent', dataSource: 'OurAirports' };
    }
    const matches = database.permanentMatches(name);
    const point = matches.filter(point => type === 'AIRPORT' ? point.type === 'APT' :
      type === 'WAYPOINT' ? point.type === 'FIX' : point.type !== 'APT' && point.type !== 'FIX')
      .reduce((best, point) => !best || near && nav.course(near, point).distance < nav.course(near, best).distance ? point : best, null);
    if (!point) return null;
    const row = database.catalog.navaidDetails?.get(point.name)?.find(row => row[1] === point.lat && row[2] === point.lon);
    return { ...point, name, type, layer: 'permanent', classification: type === 'NAVAID' ? point.type : null,
      frequency: point.type.startsWith('NDB') ? row?.[8]?.[2] ?? null : row?.[7]?.[0] ?? row?.[7]?.[1] ?? null, dataSource: type === 'WAYPOINT' ? 'FAA' : 'OurAirports' };
  }

  function find(layers, database, type, name, near, airportName, validSupplemental = supplementalValid(layers)) {
    const matches = layer => layers[layer].find(record => record.type === type && record.name === name);
    return permanent(database, type, name, near, airportName) || matches('temporary') ||
      (validSupplemental ? matches('supplemental') : null) || null;
  }

  function validRecord(record) {
    return types.includes(record?.type) && idValid(record.type, record.name ?? '') &&
      Number.isFinite(record.lat) && Math.abs(record.lat) <= 90 && Number.isFinite(record.lon) && Math.abs(record.lon) <= 180 &&
      (record.type !== 'NAVAID' || navaidTypes.includes(record.classification) &&
        (record.frequency == null || Number.isFinite(record.frequency) &&
          parse('frequency', String(record.frequency), record) !== null)) &&
      (record.elevationFt == null || typeof record.elevationFt === 'number' && parse('elevationFt', String(record.elevationFt), record) !== null) &&
      (record.variationDeg == null || typeof record.variationDeg === 'number' && parse('variationDeg', String(record.variationDeg), record) !== null) &&
      (record.reference == null || /^[A-Z0-9]{1,7}$/.test(record.reference.referenceIdentifier) &&
        Number.isFinite(record.reference.radialDeg) && record.reference.radialDeg >= 0 && record.reference.radialDeg < 360 &&
        Number.isFinite(record.reference.distanceNm) && record.reference.distanceNm > 0 && record.reference.distanceNm < 1000);
  }

  function store(layers, layer, record, database, newer) {
    if (!['temporary', 'supplemental'].includes(layer) || !validRecord(record)) return 'INVALID NAV DATA (SIM)';
    if (permanent(database, record.type, record.name)) return 'PERMANENT IDENT (SIM)';
    const same = item => identity(item.type, item.name) === identity(record.type, record.name);
    const other = layer === 'temporary' ? 'supplemental' : 'temporary';
    if (layers[other].some(same)) return 'DUPLICATE IDENT (SIM)';
    const index = layers[layer].findIndex(same);
    const used = usage(layers, record.type);
    if (index < 0 && used >= limit(record.type, newer)) return 'NAV STORAGE FULL (SIM)';
    const stored = { ...record, layer, dataSource: record.dataSource ?? 'USER ENTRY' };
    if (index === -1) layers[layer].push(stored);
    else layers[layer][index] = stored;
    return '';
  }

  function importSupplement(layers, payload, database, newer) {
    const effectivity = date(payload?.effectiveDate);
    if (!effectivity || !Array.isArray(payload.records) || !payload.records.length ||
        !['TRAINING', 'USER IMPORT', 'PUBLIC'].includes(payload.source) ||
        typeof payload.dataSource !== 'string' || !payload.dataSource.trim()) return 'INVALID SUPP UPLINK (SIM)';
    const work = { ...layers, supplemental: [...layers.supplemental] };
    const loaded = new Set();
    for (const item of payload.records) {
      if (!validRecord(item)) return 'INVALID NAV DATA (SIM)';
      const key = identity(item.type, item.name);
      if (loaded.has(key)) return 'DUPLICATE IDENT (SIM)';
      loaded.add(key);
      const { type, name, lat, lon, classification, frequency, elevationFt, variationDeg, reference } = item;
      const error = store(work, 'supplemental', { type, name, lat, lon, classification, frequency, elevationFt,
        variationDeg, reference, dataSource: payload.dataSource.trim() }, database, newer);
      if (error) return error;
    }
    layers.supplemental = work.supplemental;
    layers.supplementalEffectiveDate = effectivity;
    return '';
  }

  function point(layers, name, airportOnly) {
    const records = supplementalValid(layers) ? [...layers.temporary, ...layers.supplemental] : layers.temporary;
    const record = records.find(item => item.name === name && (!airportOnly || item.type === 'AIRPORT'));
    return record ? { ...record, type: record.type === 'AIRPORT' ? 'APT' : record.type === 'WAYPOINT' ? 'FIX' : record.classification } : null;
  }

  const api = { initial, types, idValid, date, limit, usage, supplementalValid, find, permanent, parse, store, importSupplement, point, frequencyUnit };
  if (typeof module === 'object') module.exports = api;
  else root.McduReferenceData = api;
})(globalThis);
