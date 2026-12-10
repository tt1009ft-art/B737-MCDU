(function (root) {
  'use strict';

  const nav = typeof module === 'object' ? require('../navigation.js') : root.McduNavigation;
  const radio = typeof module === 'object' ? require('./radio.js') : root.McduRadio;
  const radioFix = typeof module === 'object' ? require('../navigation/radio-fix.js') : root.McduRadioFix;
  const gpsUncertainty = Object.freeze({ nominal: 0.01, degraded: 0.85 });

  function withData(hardware, position, emptyStatus) {
    return { ...hardware, validity: hardware.validity && !!position, position,
      dataStatus: hardware.validity ? position ? 'VALID' : emptyStatus : hardware.dataStatus };
  }

  function blend(prior, fix, weight) {
    const displacement = nav.course(prior, fix);
    return displacement.bearing === null ? prior : nav.advance(prior, displacement.bearing, displacement.distance * weight);
  }

  function solve(irs, gps, signals) {
    const gpsAnp = 0.07 + (gps?.uncertaintyNm ?? gpsUncertainty.nominal);
    if (!irs) return gps
      ? { mode: 'GPS ONLY (SIM)', position: gps.position, uncertainty: Math.max(0.10, gpsAnp),
        ids: [gps.id], trainingFallback: true }
      : { mode: 'NO POSITION', position: null, uncertainty: null, ids: [] };

    const prior = irs.position;
    const inertialAnp = irs.uncertaintyNm;
    const candidates = [{ mode: 'ADIRU ONLY', position: prior, uncertainty: inertialAnp, ids: [irs.id] }];
    const add = (mode, sensors, fix, position, uncertainty) => candidates.push({
      mode: 'ADIRU/' + mode, position, uncertainty, ids: [irs.id, ...sensors.map(sensor => sensor.id)],
      measurementFix: fix
    });
    const addRadio = (mode, sensors, fix, radioAnp) => {
      if (!fix || !Number.isFinite(radioAnp) || radioAnp >= inertialAnp) return;
      // Scalar training correction, using the prior to choose ambiguous solutions.
      const weight = inertialAnp ** 2 / (inertialAnp ** 2 + radioAnp ** 2);
      add(mode, sensors, fix, { ...blend(prior, fix, weight), alt: prior.alt }, inertialAnp * Math.sqrt(1 - weight));
    };
    if (gps) {
      const position = blend(gps.position, prior, 0.02);
      add('GPS', [gps], gps.position, { ...position, alt: 0.9 * gps.position.alt + 0.1 * prior.alt }, gpsAnp);
    }

    for (const [i, first] of signals.dme.entries()) {
      for (const second of signals.dme.slice(i + 1)) {
        if (first.receiverUnit === second.receiverUnit) continue;
        const point = radioFix.circles(first, second, prior);
        if (!point) continue;
        const a = nav.course(point, first.station).bearing;
        const b = nav.course(point, second.station).bearing;
        const angle = a === null || b === null ? 0 : radio.angularDifference(a, b);
        if (angle < 25 || angle > 155) continue;
        const uncertainty = 0.18 + 0.085 / Math.sin(angle * Math.PI / 180) +
          (first.slantRangeNm + second.slantRangeNm) * 0.00045;
        addRadio('DME/DME', [first, second], point, uncertainty);
      }

      if (first.slantRangeNm <= radio.limits.vor) for (const vor of signals.vor) {
        const point = radioFix.rangeAndRadial(first, vor.station, vor.radialDeg, prior, radio.limits.vor);
        if (point) addRadio('DME/VOR', [first, vor], point, 0.34 + nav.course(point, vor.station).distance * 0.004);
      }

      if (first.slantRangeNm <= radio.limits.loc) for (const loc of signals.loc) {
        const { threshold, bearing } = loc.station;
        const aglFt = prior.alt - threshold.alt;
        if (!Number.isFinite(aglFt) || aglFt < radio.finalApproach.minimumAglFt ||
            aglFt > radio.finalApproach.maximumAglFt || !Number.isFinite(loc.deviationDeg)) continue;
        const point = radioFix.rangeAndRadial(first, loc.station, bearing + 180 + loc.deviationDeg, prior, radio.limits.loc);
        if (!point) continue;
        const final = nav.course(point, threshold);
        if (final.bearing === null || final.distance > radio.limits.loc || radio.angularDifference(bearing, final.bearing) > 12) continue;
        addRadio('DME/LOC', [first, loc], point, 0.23 + nav.course(point, loc.station).distance * 0.004);
      }
    }
    return candidates.reduce((best, item) => item.uncertainty < best.uncertainty ? item : best);
  }

  function channel(hardware, type, id, position, emptyStatus, inhibited, now, uncertaintyNm) {
    const data = withData(hardware, position, emptyStatus);
    return { ...data, id, identifier: id, type, available: hardware.power, valid: data.validity,
      inhibited, usedForNavigation: false, latitude: position?.lat ?? null, longitude: position?.lon ?? null,
      frequencyMHz: null, rangeNm: null, bearingDeg: null, uncertaintyNm: position ? uncertaintyNm : null,
      ssm: !hardware.power ? 'NCD' : hardware.failure ? 'FAIL' : position ? 'NORMAL' : 'NCD',
      lastUpdateUtc: position ? now ?? null : null };
  }

  function gpsChannel(satellite, aircraft, side, inhibited, now) {
    const { position } = aircraft;
    const degraded = satellite.detectedDegradation;
    const biasDistance = satellite.undetectedBias ? 2 : 0.025;
    const fix = satellite.validity && aircraft.gps ? { ...nav.advance(position, side === 'L' ? 35 : 215, biasDistance),
      alt: position.alt + (side === 'L' ? 8 : -8) } : null;
    const sensor = channel(satellite, 'GPS', 'GPS ' + side, fix, 'OFFLINE', inhibited, now,
      degraded ? gpsUncertainty.degraded : gpsUncertainty.nominal);
    if (fix && degraded) sensor.dataStatus = 'DEGRADED';
    return { ...sensor, integrity: !satellite.power ? 'UNAVAILABLE' : satellite.failure ? 'SIGNAL_FAIL' :
      !fix ? 'UNAVAILABLE' : degraded ? 'DETECTED_DEGRADATION' : 'NORMAL' };
  }

  function estimate({ aircraft, hardware, catalog, options, drift, hours, corrections, tuning, now }) {
    const { components } = hardware;
    const position = aircraft.position;
    const adiru = {};
    const gps = {};
    for (const side of ['L', 'R']) {
      const inertial = components['adiru' + side];
      const unit = aircraft.adirs?.[side];
      const mode = unit?.explicit ? unit.actualIrMode : aircraft.irsStatus;
      const inertialPosition = unit ? unit.position : aircraft.irs;
      const driftNm = (drift[side] || 0) * (unit?.explicit && unit.navigationSince != null ? Math.max(0, now - unit.navigationSince) / 3600000 : hours);
      const drifted = mode === 'NAV' && inertialPosition && (unit ? unit.irValid : inertial.validity) ? {
        ...nav.advance(inertialPosition, side === 'L' ? 85 : 265, driftNm),
        alt: position.alt + (side === 'L' ? 1 : -1) * (25 + driftNm * 12)
      } : null;
      const energized = unit && (unit.acPowerAvailable || unit.dcVoltage >= 18);
      const irHardware = unit ? { ...inertial, power: energized, failure: unit.faultActive, validity: energized && !unit.faultActive, dataStatus: unit.faultActive ? 'FAIL' : energized ? mode : 'OFF' } : inertial;
      adiru[side] = channel(irHardware, 'ADIRU', 'ADIRU ' + side, drifted,
        mode, false, now, 0.42 + driftNm);
      gps[side] = gpsChannel(components['gps' + side], aircraft, side, !!options.gps, now);
    }
    const primary = hardware.navigationPrimary ?? hardware.source;
    const signals = radio.observe(position, catalog, components.radio, options, {
      ...tuning, receivers: { L: components.navReceiverL, R: components.navReceiverR },
      dmes: { L: components.dmeReceiverL, R: components.dmeReceiverR },
      adfs: { L: components.adfReceiverL, R: components.adfReceiverR }, primary, enabled: components[primary].validity
    }, now);
    const fmc = {};
    const usable = item => item.valid && !item.inhibited;
    const chooseAdiru = (side, other) => [adiru[side], adiru[other]].find(usable);
    const chooseGps = (side, other) => [gps[side], gps[other]].filter(usable)
      .sort((a, b) => a.uncertaintyNm - b.uncertaintyNm)[0];
    for (const [id, side, other] of [['fmc1', 'L', 'R'], ['fmc2', 'R', 'L']]) {
      const decision = components[id].validity ? solve(chooseAdiru(side, other), chooseGps(side, other), signals) :
        { mode: components[id].dataStatus, position: null, uncertainty: null, ids: [] };
      const rawPosition = decision.position;
      const adjustment = corrections[id];
      const position = rawPosition && adjustment ? { ...nav.advance(rawPosition, adjustment.bearing, adjustment.distance),
        alt: rawPosition.alt } : rawPosition;
      fmc[id] = { ...withData(components[id], position, 'NO POSITION'), rawPosition, mode: decision.mode,
        measurementFix: decision.measurementFix ?? null, trainingFallback: !!decision.trainingFallback,
        uncertainty: decision.uncertainty, verticalUncertaintyFt: position ? 55 + decision.uncertainty * 70 : null,
        used: decision.ids };
    }

    const selected = fmc[hardware.source];
    const preferred = hardware.source === 'fmc1' ? 'L' : 'R';
    const alternate = preferred === 'L' ? 'R' : 'L';
    const selectedIrs = adiru[preferred];
    for (const sensor of [...Object.values(gps), ...Object.values(adiru), ...signals.dmeStatus,
      ...Object.values(signals.receivers)].filter(Boolean)) {
      sensor.usedForNavigation = selected.used.includes(sensor.id);
    }
    // Display the measurements actually used by this FMC before spare or failed entries.
    signals.dmeStatus = signals.dmeStatus.sort((a, b) => Number(b.usedForNavigation) - Number(a.usedForNavigation) ||
      Number(b.frequencySsm === 'FAIL') - Number(a.frequencySsm === 'FAIL')).slice(0, 6);
    return {
      position, gps: chooseGps(preferred, alternate)?.position ?? null,
      irs: selectedIrs.position || adiru[alternate].position,
      irsStatus: selectedIrs.position || adiru[alternate].position ? 'NAV' : selectedIrs.dataStatus,
      fmc: selected.position, mode: selected.mode, uncertainty: selected.uncertainty,
      verticalUncertaintyFt: selected.verticalUncertaintyFt, gpsLTrack: gps.L.valid ? position.track : null,
      primaryMode: fmc[primary].mode, source: !selected.position ? 'NONE' : selected.mode.includes('GPS') ? 'GPS' :
        selected.mode === 'ADIRU ONLY' ? 'IRS' : 'RADIO',
      channels: { gps, adiru, fmc }, signals
    };
  }

  const api = { solve, estimate };
  if (typeof module === 'object') module.exports = api;
  else root.McduNavSystem = api;
})(globalThis);
