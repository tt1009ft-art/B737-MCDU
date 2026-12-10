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
    gpsBiasL: 'GPS L training position error', gpsBiasR: 'GPS R training position error',
    busL: 'Electrical L', busR: 'Electrical R', fmc1: 'FMC 1', fmc2: 'FMC 2',
    cdu: 'CDU 1', cdu2: 'CDU 2', gpsL: 'GPS L', gpsR: 'GPS R',
    adiruL: 'ADIRU L', adiruR: 'ADIRU R', radio: 'Radio navigation', fcc: 'Flight control computer (SIM)'
  };

  function status(power, failure = false, validity = true, dataStatus = 'READY') {
    return { power, failure, validity: power && !failure && validity,
      dataStatus: failure ? 'FAIL' : !power ? 'OFF' : dataStatus };
  }

  function source(cdu, selector) {
    if (selector === 'BOTH ON L') return 'fmc1';
    if (selector === 'BOTH ON R') return 'fmc2';
    return cdu === 'cdu2' ? 'fmc2' : 'fmc1';
  }

  function failed(faults, id, legacy) {
    return faultInjection.enabled(faults, id, legacy);
  }

  function read({ power, boot, faults, selector, cdu, legacy, ground }) {
    const isFailed = id => failed(faults, id, legacy);
    const left = status(power, isFailed('busL'));
    const right = status(power, isFailed('busR'));
    const bus = id => (id.endsWith('2') || id.endsWith('R') ? right : left).validity;
    const component = id => status(bus(id), isFailed(id), !boot, boot ? 'TEST' : 'READY');
    const components = Object.fromEntries(
      ['fmc1', 'fmc2', 'cdu', 'cdu2', 'gpsL', 'gpsR', 'adiruL', 'adiruR'].map(id => [id, component(id)])
    );
    for (const id of ['fmc1', 'fmc2']) {
      const fmc = components[id];
      fmc.programInvalid = isFailed(id + 'Ofp');
      if (fmc.validity && fmc.programInvalid) {
        fmc.validity = false;
        fmc.dataStatus = 'OP PROGRAM INVALID';
      }
    }
    components.electricalL = left;
    components.electricalR = right;
    components.sourceSelect = status(left.validity || right.validity);
    components.radio = status(left.validity || right.validity, isFailed('radio'), !boot, boot ? 'TEST' : 'READY');
    for (const side of ['L', 'R']) {
      const supply = side === 'L' ? left : right;
      components['navPanel' + side] = status(supply.validity && !isFailed('navPanelDc' + side), isFailed('navPanel' + side), !boot);
      components['navReceiver' + side] = status(supply.validity, isFailed('radio') || isFailed('navReceiver' + side), !boot);
      components['adfReceiver' + side] = status(supply.validity, isFailed('radio') || isFailed('adfReceiver' + side), !boot);
      components['dmeReceiver' + side] = status(supply.validity, isFailed('radio') || isFailed('dmeReceiver' + side), !boot);
    }
    components.fcc = status(left.validity || right.validity, isFailed('fcc'), !boot);
    components.cds = status(left.validity || right.validity, isFailed('deu') || isFailed('du'), !boot);
    components.bite = status(left.validity || right.validity, false, ground && !boot, boot ? 'TEST' : ground ? 'READY' : 'INHIBITED');
    const navigationPrimary = selector === 'BOTH ON R' ? 'fmc2' : 'fmc1';
    const navigationSecondary = selector === 'NORMAL' ? 'fmc2' : navigationPrimary;
    return { components, source: source(cdu, selector), cdu, boot, navigationPrimary, navigationSecondary };
  }

  const api = { faultLabels, status, source, failed, read };
  if (typeof module === 'object') module.exports = api;
  else root.McduHardware = api;
})(globalThis);
