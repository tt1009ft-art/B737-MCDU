(function (root) {
  'use strict';

  const field = (...args) => root.McduPerfInitPage.field(...args);
  const mass = root.McduWeight.display;
  const wind = root.McduPerfInputs.displayWind;

  function render({ performance: m, stored: db, catalog, completion }, { F, T, L, A, P }) {
    const p = db.perf;
    const { status, payload, revision } = db.perfAcars.takeoff;
    const staleUplink = status === 'REVIEW_PENDING' && revision !== p.takeoffRevision;
    const review = status === 'REVIEW_PENDING' && !staleUplink;
    const pending = review ? payload : {};
    const fieldValue = (label, key, value, blank, uplink) => ({
      ...field(F, label, key, uplink == null ? value : uplink, blank), smallValue: uplink != null
    });

    if (catalog >= 1) {
      const slope = pending.runwaySlope ?? p.runwaySlope;
      const heading = m.runwayKnown ? m.runwayHeading : pending.runwayHeading ?? m.runwayHeading;
      const runway = slope === null && heading === null ? '' :
        (slope === null ? '-----' : (slope < 0 ? 'D' : 'U') + Math.abs(slope)) + '/' +
        (heading === null ? '---' : String(Math.round(heading)).padStart(3, '0'));
      const temperature = root.McduN1LimitPage.temperature(F, m);
      if (pending.assumedTemperatureC != null || pending.outsideAirTemperatureC != null) {
        temperature.v = (pending.assumedTemperatureC ?? p.assumedTemperatureC ?? '---') + '/' +
          (pending.outsideAirTemperatureC ?? m.outsideAirTemperatureC ?? '---');
        temperature.smallValue = true;
      }
      return { variant: 'TAKEOFF REF#2', indicator: '2/2', total: 2, rows: P(
        [fieldValue('RW/WIND', 'takeoffWind', wind(p.takeoffWind, 1), '---/---', pending.takeoffWind ? wind(pending.takeoffWind, 1) : null)],
        [{ ...field(F, 'RW SLOPE/HDG' + (m.runwayKnown ? ' T' : ''), 'slope', runway),
          smallValue: pending.runwaySlope != null || !m.runwayKnown && pending.runwayHeading != null }, temperature],
        [], [field(F, 'ACCEL HEIGHT FT', 'acceleration', p.accelerationHeightFt),
          field(F, 'ENG OUT ACCEL FT', 'engineOutAcceleration', p.engineOutAccelerationHeightFt)],
        [], [L('<INDEX', 'INIT/REF INDEX')]
      ) };
    }

    const speed = name => {
      if (p.qrhMode) return { ...field(F, name.toUpperCase(), name, '', ''), visible: false, acceptWhileBlank: true };
      const value = m.speeds[name];
      const candidate = value.status === 'CANDIDATE' ? value.calculatedValueKt : null;
      const preview = pending[name] ?? candidate;
      const confirmed = value.status === 'CONFIRMED' ? value.confirmedValueKt : value.status === 'STALE' ? 'STALE' : null;
      const cell = fieldValue(name.toUpperCase(), name, confirmed, '□□□', preview);
      if (candidate !== null && !review) cell.selectAction = { action: 'perf-confirm-speed', arg: name };
      if (confirmed === 'STALE') cell.copy = false;
      return cell;
    };
    const selected = root.McduTakeoff.nextPage(completion, completion.routeStructure, !!m.runwayId);
    const destination = { 'POS INIT': 'POS INIT', 'PERF INIT': 'PERF INIT', 'RTE 1': 'ROUTE',
      DEPARTURES: 'DEPARTURE', 'INIT/REF INDEX': 'INDEX' }[selected];
    const pendingRequest = ['REQUESTED','UPLINK_RECEIVED','REVIEW_PENDING'].includes(status);
    const takeoffN1 = T(m.takeoffThrustMode + (m.assumedTemperatureC === null ? ' N1 SIM' : ' SEL N1 SIM'),
      pending.takeoffN1Limit == null ? root.McduN1LimitPage.limitText(m.thrust.takeoffLimit) : pending.takeoffN1Limit.toFixed(1));
    takeoffN1.smallValue = pending.takeoffN1Limit != null;
    const unit = m.config.weightUnit;
    return { variant: 'TAKEOFF REF#1', indicator: '1/2', total: 2, rows: P(
      [fieldValue('FLAPS', 'flaps', p.takeoffFlaps, '□□', pending.takeoffFlaps), speed('v1')],
      [takeoffN1, speed('vr')],
      [fieldValue('CG/TRIM', 'takeoffCg', (p.takeoffCgPercentMac ?? '---') + '/' +
        (m.trim.value ?? (m.trim.status === 'STALE' ? 'STALE' : '---')),
        '---/---', pending.takeoffCgPercentMac), speed('v2')],
      [pendingRequest ? { ...A('<REJECT', 'perf-acars', 'reject-takeoff'),
        label: staleUplink ? 'UPLINK STALE' : 'TAKEOFF DATA' } :
        db.customer.acars ? A('<REQUEST', 'perf-acars', 'request-takeoff') : T('TAKEOFF DATA', 'OFFLINE'),
        T('GW/TOW ' + unit, (mass(m.grossWeightKg, unit) || '---') + '/' + (m.tow === 'MIXED' ? 'MIXED' : mass(m.tow, unit) || '---'))],
      [null, review ? A('ACCEPT>', 'perf-acars', 'accept-takeoff') : null],
      [L('<' + destination, selected), A('QRH ' + (p.qrhMode ? 'ON' : 'OFF') + '>', 'perf-qrh')]
    ) };
  }

  root.McduTakeoffPage = { render };
})(globalThis);
