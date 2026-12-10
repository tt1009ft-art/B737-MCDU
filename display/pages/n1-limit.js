(function (root) {
  'use strict';

  const number = value => Number.isFinite(value) ? String(value) : '---';
  const limitText = result => result.value !== null ? result.value.toFixed(1) : result.status === 'STALE' ? 'STALE' : '---';

  function temperature(F, model, label = 'SEL/OAT C') {
    return root.McduPerfInitPage.field(F, label, 'selOat',
      number(model.assumedTemperatureC) + '/' + number(model.outsideAirTemperatureC));
  }

  function render({ performance: m, stored: db, onGround }, { F, T, L, A, P }) {
    const choose = (side, mode, state) => {
      const mark = state ? ' ' + state : '';
      return A((side === 'left' ? '<' : '') + mode + mark + (side === 'right' ? '>' : ''),
        'perf-thrust', { type: onGround ? side === 'left' ? 'takeoff' : 'climb' : 'air', mode });
    };
    if (onGround) {
      const takeoff = mode => choose('left', mode, m.takeoffThrustMode === mode ? 'ACT' : '');
      const climb = mode => choose('right', mode, db.perf.manualClimbMode === mode ? 'SEL' :
        m.climbThrustMode === mode ? 'AUTO' : '');
      return { variant: 'N1 LIMIT#GROUND', rows: P(
        [temperature(F, m), T('TAKEOFF N1 SIM', limitText(m.thrust.takeoffLimit))],
        [takeoff('TO'), climb('CLB')], [takeoff('TO-1'), climb('CLB-1')], [takeoff('TO-2'), climb('CLB-2')],
        [m.config.allowBump ? takeoff('TO-B') : null],
        [L('<PERF INIT', 'PERF INIT'), L('TAKEOFF>', 'TAKEOFF REF')]
      ) };
    }
    const air = (mode, side = 'left') => choose(side, mode,
      db.perf.airThrustMode === mode ? mode === 'AUTO' ? 'ACT' : 'SEL' : '');
    const pair = mode => [air(mode), T(mode + ' N1 SIM', limitText(m.thrust.result(mode)))];
    return { variant: 'N1 LIMIT#AIR', rows: P(
      [air('AUTO')], pair('GA'), pair('CON'), pair('CLB'), pair('CRZ'), [air('CLB-1'), air('CLB-2','right')]
    ) };
  }

  root.McduN1LimitPage = { render, temperature, limitText };
})(globalThis);
