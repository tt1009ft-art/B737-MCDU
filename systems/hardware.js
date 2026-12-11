(function (root) {
  'use strict';

  const faultInjection = typeof module === 'object' ? require('./fault-injection.js') : root.McduFaultInjection;

  const faultLabels = {
    fmc1Ofp: 'FMC 1 OFP invalid', fmc2Ofp: 'FMC 2 OFP invalid',
    airframePin: 'Airframe program pin parity', enginePin: 'Engine program pin parity',
    performanceDatabase: 'Performance database missing', pinPerformanceMismatch: 'Pin performance data mismatch',
    navDatabase: 'Navigation database missing', navCrossCompare: 'Navigation database cross compare',
    ofpCrossCompare: 'OFP cross compare',
    acarsMu: 'ACARS Management Unit',
    ndMap: 'ND map data invalid (SIM)', ndMapNcd: 'ND map data NCD (SIM)',
    ndRange: 'ND range response missing (SIM)', ndVertical: 'ND vertical data invalid (SIM)',
    navPanelL: 'NAV 1 control panel', navPanelR: 'NAV 2 control panel',
    navPanelDcL: 'NAV 1 panel 28V DC missing', navPanelDcR: 'NAV 2 panel 28V DC missing',
    navReceiverL: 'NAV 1 receiver', navReceiverR: 'NAV 2 receiver',
    dmeReceiverL: 'DME 1 interrogator', dmeReceiverR: 'DME 2 interrogator',
    adfReceiverL: 'ADF 1 receiver (SIM)', adfReceiverR: 'ADF 2 receiver (SIM)',
    dmeReceiverDcL: 'DME 1 power unavailable (SIM)', dmeReceiverDcR: 'DME 2 power unavailable (SIM)',
    adiruIrL: 'ADIRU L IR failure (SIM)', adiruIrR: 'ADIRU R IR failure (SIM)',
    adiruAdrL: 'ADIRU L ADR failure (SIM)', adiruAdrR: 'ADIRU R ADR failure (SIM)',
    adiruAcL: 'ADIRU L AC loss (SIM)', adiruAcR: 'ADIRU R AC loss (SIM)',
    adiruDcL: 'ADIRU L DC loss (SIM)', adiruDcR: 'ADIRU R DC loss (SIM)',
    adiruLowDcL: 'ADIRU L low DC voltage (SIM)', adiruLowDcR: 'ADIRU R low DC voltage (SIM)',
    swHotBatteryBus:'SW HOT BATTERY BUS unavailable (SIM)', equipmentCooling:'Equipment cooling failure (SIM)',
    irsMotionL: 'IRS L motion (SIM)', irsMotionR: 'IRS R motion (SIM)',
    fdau: 'FDAU fault (SIM)', eecL: 'EEC L fault (SIM)', eecR: 'EEC R fault (SIM)', apuEcu: 'APU ECU fault (SIM)', fqis: 'FQIS fault (SIM)', autothrottle: 'A/T fault (SIM)',
    deu2: 'DEU 2 fault (SIM)', duCaptIn: 'CAPT INBD DU fault (SIM)', duFoIn: 'FO INBD DU fault (SIM)', duFoOut: 'FO OUTBD DU fault (SIM)', duUpper: 'UPPER DU fault (SIM)', duLower: 'LOWER DU fault (SIM)', efisL: 'EFIS L fault (SIM)', efisR: 'EFIS R fault (SIM)',
    gpsBiasL: 'GPS L undetected bias (SIM)', gpsBiasR: 'GPS R undetected bias (SIM)',
    gpsDegradedL: 'GPS L detected degradation (SIM)', gpsDegradedR: 'GPS R detected degradation (SIM)',
    busL: 'AC Standby Bus', busR: 'AC Transfer Bus 2', fmc1: 'FMC 1', fmc2: 'FMC 2',
    cdu: 'CDU 1', cdu2: 'CDU 2', gpsL: 'GPS L signal fail', gpsR: 'GPS R signal fail',
    adiruL: 'ADIRU L', adiruR: 'ADIRU R', radio: 'Radio navigation', fcc: 'Flight control computer (SIM)'
  };

  function status(power, failure = false, validity = true, dataStatus = 'READY') {
    return { power, failure, validity: power && !failure && validity,
      dataStatus: failure ? 'FAIL' : !power ? 'OFF' : dataStatus };
  }

  const standby = 'AC_STANDBY';
  const transfer2 = 'AC_TRANSFER_2';
  const both = Object.freeze([standby, transfer2]);

  // FMC/CDU buses follow the supplied scope. The other LRU feeds retain the
  // existing training supplies under explicit names pending ATA verification.
  const powerSources = Object.freeze({
    fmc1: standby, fmc2: transfer2, cdu: standby, cdu2: transfer2,
    gpsL: standby, gpsR: transfer2, adiruL: standby, adiruR: transfer2,
    navPanelL: standby, navPanelR: transfer2,
    navReceiverL: standby, navReceiverR: transfer2,
    adfReceiverL: standby, adfReceiverR: transfer2,
    dmeReceiverL: standby, dmeReceiverR: transfer2,
    sourceSelect: both, radio: both, fcc: both, cds: both, bite: both
  });
  const powerLossFaults = {
    navPanelL: 'navPanelDcL', navPanelR: 'navPanelDcR',
    dmeReceiverL: 'dmeReceiverDcL', dmeReceiverR: 'dmeReceiverDcR'
  };
  const radioEquipment = new Set(['navReceiverL', 'navReceiverR', 'adfReceiverL', 'adfReceiverR', 'dmeReceiverL', 'dmeReceiverR']);

  function sources(selector) {
    const forced = selector === 'BOTH ON R' ? 'fmc2' : selector === 'BOTH ON L' ? 'fmc1' : null;
    const primary = forced ?? 'fmc1';
    return {
      primary, secondary: primary === 'fmc1' ? 'fmc2' : 'fmc1',
      cdu: { cdu: primary, cdu2: primary },
      nd: { CAPT: forced ?? 'fmc1', FO: forced ?? 'fmc2' },
      dfcs: forced ?? 'fmc1', autothrottle: forced ?? 'fmc1'
    };
  }

  function failed(faults, id, legacy) {
    return faultInjection.enabled(faults, id, legacy);
  }

  function read({ power, boot, faults, selector, cdu, legacy, ground }) {
    const isFailed = id => failed(faults, id, legacy);
    const buses = { [standby]: status(power, isFailed('busL')), [transfer2]: status(power, isFailed('busR')) };
    const busPowered = feed => [].concat(feed).some(name => buses[name].validity);
    const components = Object.fromEntries(Object.entries(powerSources).map(([id, feed]) => {
      const supply = busPowered(feed) && !isFailed(powerLossFaults[id]);
      const failure = id === 'cds' ? isFailed('deu') || isFailed('du') :
        isFailed(id) || radioEquipment.has(id) && isFailed('radio');
      const validity = (id === 'sourceSelect' || !boot) && (id !== 'bite' || ground);
      const dataStatus = boot && id !== 'sourceSelect' ? 'TEST' : id === 'bite' && !ground ? 'INHIBITED' : 'READY';
      return [id, { ...status(supply, failure, validity, dataStatus), powerSource: feed }];
    }));
    for (const id of ['fmc1', 'fmc2']) {
      const fmc = components[id];
      fmc.programInvalid = isFailed(id + 'Ofp');
      if (fmc.validity && fmc.programInvalid) {
        fmc.validity = false;
        fmc.dataStatus = 'OP PROGRAM INVALID';
      }
    }
    for (const side of ['L', 'R']) {
      const gps = components['gps' + side];
      gps.detectedDegradation = isFailed('gpsDegraded' + side);
      gps.undetectedBias = isFailed('gpsBias' + side);
    }
    components.electricalL = buses[standby];
    components.electricalR = buses[transfer2];
    const routing = sources(selector);
    const primaryAvailable = components[routing.primary].validity;
    const singleFmc = power && !boot && primaryAvailable && !components[routing.secondary].validity;
    return { components, buses, routing, source: routing.cdu[cdu] ?? routing.primary, cdu, boot,
      navigationPrimary: routing.primary, navigationSecondary: routing.secondary, singleFmc,
      fmcWarning: power && !boot && (!primaryAvailable || singleFmc && selector === 'NORMAL') };
  }

  const api = { faultLabels, status, powerSources, sources, failed, read };
  if (typeof module === 'object') module.exports = api;
  else root.McduHardware = api;
})(globalThis);
