(function (root) {
  'use strict';

  const nav = typeof module === 'object' ? require('../navigation') : root.McduNavigation;
  const efis = typeof module === 'object' ? require('./efis-state') : root.McduEfisState;
  const symbols = typeof module === 'object' ? require('../display/nd/symbology') : root.McduNdSymbols;
  const ranges = Object.freeze([5, 10, 20, 40, 80, 160, 320, 640]);
  const modes = Object.freeze(['APP', 'VOR', 'MAP', 'PLAN']);
  const initial = (defaultRange = 40, side = 'CAPT') => ({ ...efis.initial(side), mode: 'MAP', mapFormat: 'EXPANDED',
    rangeNm: ranges.includes(defaultRange) ? defaultRange : 40,
    bearingL: 'OFF', bearingR: 'OFF', STA: false, WPT: false, ARPT: false, DATA: false, WXR: false, TERR: false, TFC: false });

  function preferences(saved) {
    const state = initial(saved?.rangeNm, saved?.side === 'FO' ? 'FO' : 'CAPT');
    if (!saved) return state;
    for (const key of ['STA','WPT','ARPT','DATA','WXR','TERR','TFC','POS']) state[key] = saved[key] === true;
    efis.restore(state, saved);
    if (modes.includes(saved.mode)) state.mode = saved.mode;
    if (saved.mapFormat === 'CENTERED') state.mapFormat = saved.mapFormat;
    for (const key of ['bearingL', 'bearingR']) {
      if (['OFF', 'VOR', 'ADF'].includes(saved[key])) state[key] = saved[key];
    }
    return state;
  }

  const review = () => ({ revision: null, index: null });
  const transport = () => ({ source: null, received: null, requested: null, rangePending: false });
  const nextSet = route => (route?.waypoints ?? []).flatMap((leg, index) => leg.point ? [index] : []);
  const reviewMode = (config, route) => config.mode === 'PLAN' && nextSet(route).length > 0;

  function selection(state, route, revision, activeIndex) {
    const indices = nextSet(route);
    const chosen = state.revision === revision && indices.includes(state.index) ? state.index :
      indices.find(index => index >= activeIndex) ?? indices.at(-1) ?? null;
    return chosen;
  }

  function step(state, route, revision, activeIndex) {
    const indices = nextSet(route);
    const current = selection(state, route, revision, activeIndex);
    return { revision, index: indices[indices.indexOf(current) + 1] ?? indices[0] ?? null };
  }

  const legId = (revision, index) => index == null ? null : revision + '/' + index;

  function read(transport, config, system, route, faults, acknowledgement) {
    const navDisplay = system.hardware.components.cds;
    const source = system.hardware.routing?.nd[config.side] ?? system.hardware.source;
    const channel = system.snapshot.channels.fmc[source];
    const hasPower = navDisplay.power;
    const position = channel?.position ?? null;
    const mapDataStatus = faults.mapInvalid || navDisplay.failure || channel?.failure || channel?.programInvalid ? 'INVALID' :
      !navDisplay.validity || !channel?.validity || !position || !route.databaseValid || faults.mapNcd ? 'NCD' : 'VALID';
    if (transport.source !== source) {
      transport.source = source;
      transport.received = null;
    }
    if (transport.requested !== null && transport.requested !== config.rangeNm) transport.rangePending = true;
    transport.requested = config.rangeNm;
    if (acknowledgement && mapDataStatus === 'VALID' && !faults.range) {
      transport.received = config.rangeNm;
      transport.rangePending = false;
    }
    const rangeDataValid = transport.received === config.rangeNm;
    const mapHidden = mapDataStatus !== 'VALID' || !rangeDataValid;
    const vertical = symbols.vertical(system.vertical, system.onGround, faults.vertical, mapDataStatus === 'VALID');
    const performance = system.monitoring.performance;
    const lateralAnp = system.hardware.routing ? channel?.uncertainty ?? null : performance.lateralAnpNm;
    const alerts = [];
    if (Number.isFinite(lateralAnp) && Number.isFinite(performance.lateralRnpNm) &&
        lateralAnp > performance.lateralRnpNm) alerts.push('UNABLE REQD NAV PERF - RNP');
    if (transport.rangePending && !rangeDataValid) alerts.push('MAP RANGE DISAGREE');
    if (mapDataStatus !== 'VALID') alerts.push('MAP');
    if (vertical.flag) alerts.push('VTK');

    const planMode = config.mode === 'PLAN';
    const variation = !planMode && Number.isFinite(route.variationDeg) ? route.variationDeg : null;
    const convert = course => Number.isFinite(course) ? nav.normalizeHeading(course - (variation ?? 0)) : null;
    const { heading, track, speed } = system.snapshot.position;
    const ir = system.snapshot.adirs?.[config.side === 'FO' ? 'R' : 'L'];
    const radioMode=['APP','VOR'].includes(config.mode);
    const directionValid=!ir||(radioMode?ir.headingValid:ir.trackValid);
    const attMag=ir?.selectedMode==='ATT'&&ir.headingValid?ir.manualHeadingDeg:null;
    const trueDirection=radioMode?(attMag!==null?(variation===null?null:nav.normalizeHeading(attMag+variation)):heading):track;
    const displayedDirection=radioMode&&attMag!==null?attMag:convert(trueDirection);
    const useMag=variation!==null||radioMode&&attMag!==null;
    if (!directionValid) alerts.push(['APP','VOR'].includes(config.mode) ? 'HDG' : 'TRK');
    const index = selection(route.review, route.reviewRoute, route.reviewKey, route.reviewActiveIndex);
    const reviewFix = planMode && index !== null ? route.reviewRoute.waypoints[index] : null;
    const overlayModes = config.mode === 'MAP' || planMode;
    return {
      ...config, sourceFmc: source, navigationMode: channel?.mode, power: hasPower,
      mapDataStatus, rangeDataValid, requestedRangeNm: config.rangeNm, receivedMapRangeNm: transport.received,
      mapDataValid: mapDataStatus === 'VALID', mapHidden, overlayModes,
      displayFormat: planMode ? 'PLAN' : config.mapFormat + ' ' + config.mode,
      verticalDeviationStatus: vertical.status, verticalDeviationFt: vertical.ft,
      verticalDeviationValid: vertical.draw, alerts, weatherAllowed: efis.weatherAllowed(config),
      lateralAnpNm: lateralAnp, lateralRnpNm: performance.lateralRnpNm,
      northReference: useMag?'MAG':'TRUE', variationDeg: variation,
      directionValid, orientationTrue: planMode?0:directionValid?trueDirection:null, orientationDisplay:planMode?0:directionValid?displayedDirection:null,
      position, center: planMode ? reviewFix?.point ?? route.review.anchor : position, reviewLegIndex: index,
      centeredWaypointId: reviewFix ? legId(route.reviewKey.split('|').slice(0, 2).join('/'), index) : null, centeredWaypoint: reviewFix?.name ?? null,
      headingTrue: ir && !ir.headingValid ? null : ir?.irOutputs?.trueHeading ?? (ir?.selectedMode==='ATT'?null:heading), headingMagnetic: ir?.irOutputs?.magneticHeading ?? (ir && !ir.headingValid || variation===null?null:convert(heading)), headingDisplay: ir && !ir.headingValid?null:ir?.irOutputs?.magneticHeading??convert(heading),
      trackTrue: ir && !ir.trackValid?null:track, trackMagnetic: ir && !ir.trackValid || variation===null?null:convert(track),
      groundSpeedKt: ir&&!ir.trackValid?null:speed, tasKt:ir&&!ir.adrValid?null:system.monitoring.air.tasKt, wind:ir&&(!ir.irValid||!ir.adrValid)?null:system.monitoring.air.wind,
      activePrediction: system.monitoring.summary.to, selectedHeadingTrue: route.selectedHeadingTrue,
      turnRateDegPerSec: route.turnRateDegPerSec, utc: system.now, ...route.layers,
      positionValid: !!position, activeIndex: route.activeIndex, routeRevision: route.revision,
      receipts: system.snapshot.signals.receivers, adf: system.snapshot.signals.adf, channels: system.snapshot.channels,
      radioInstrument: route.radioInstrument, radioTest: route.radioTest
    };
  }

  const api = { initial, ranges, modes, preferences, transport, review, reviewMode, selection, step, legId, read };
  if (typeof module === 'object') module.exports = api;
  else root.McduNdBus = api;
})(globalThis);
