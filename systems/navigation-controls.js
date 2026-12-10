(function (root) {
  'use strict';

  function mount({ read, setAir, setRegion, tune, storeWeather, storeRta, sequence }) {
    const get = id => document.getElementById(id);
    for (const [id, key] of [['nav-tas','tasKt'], ['nav-cas','casKt'], ['nav-sat','satC']]) {
      get(id).onchange = ({ target }) => {
        if (target.checkValidity()) setAir(key, target.value === '' ? null : target.valueAsNumber);
        else target.reportValidity();
      };
    }
    get('nav-region').onchange = event => setRegion(event.target.value);
    for (const side of ['L','R']) get('nav-tune-' + side).onchange = ({ target }) => {
      target.value = target.value.trim().toUpperCase();
      get('nav-feedback').textContent = tune(side, target.value);
    };
    get('nav-sequence').onclick = sequence;
    get('nav-weather-save').onclick = () => {
      get('nav-feedback').textContent = storeWeather(get('nav-weather-id').value.trim().toUpperCase(),
        get('nav-weather-text').value.trim());
    };
    get('nav-rta-save').onclick = () => {
      get('nav-feedback').textContent = storeRta(get('nav-rta-uplink').value.trim().toUpperCase());
    };

    function refresh(system) {
      const { review, region, acars } = read();
      const { performance: math, air } = system.monitoring;
      const set = (id, value) => {
        if (document.activeElement !== get(id)) get(id).value = value ?? '';
      };
      set('nav-region', region || 'AUTO');
      set('nav-tas', review.air.tasKt);
      set('nav-cas', review.air.casKt);
      set('nav-sat', review.air.satC);
      for (const side of ['L','R']) set('nav-tune-' + side, review.manualRadio[side]);
      const fmc = system.hardware;
      get('nav-summary').textContent = [
        math.updateMode, 'MASTER ' + fmc.navigationPrimary.toUpperCase(),
        'ANP ' + (math.lateralAnpNm?.toFixed(2) ?? '---') + ' NM',
        'RNP ' + (math.lateralRnpNm ?? '---') + ' NM', math.exceeded ? 'ANP EXCEEDS RNP (SIM)' : '',
        air.windReference, 'OFFSET ' + system.offsetStatus.status
      ].filter(Boolean).join(' · ');
      const weather = acars.weather;
      get('nav-weather-response').textContent = weather ? ['TRAINING WEATHER ' + weather.status,
        ...(weather.responses || []).map(report => report.airport + ' ' + (report.text ?? 'NO TRAINING DATA'))].join('\n') : '';
      get('nav-rta-state').textContent = acars.rtaUplink ? 'LOCAL RTA UPLINK AVAILABLE' : '';
    }
    return { refresh };
  }

  root.McduNavigationControls = { mount };
})(globalThis);
