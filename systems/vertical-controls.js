(function (root) {
  'use strict';

  function mount({ read, request, setMcp, setAircraft, setConfig, intervene, openVnavPage }) {
    const get = id => document.getElementById(id);
    const fields = ['mcp-alt', 'mcp-heading', 'mcp-operative', 'mcp-gs', 'mcp-ga', 'cdu-style',
      'actual-ias', 'actual-mach', 'actual-wind'];
    const buttons = ['mcp-lnav', 'mcp-vnav'];
    const inputs = Object.fromEntries(fields.map(id => [id, get(id)]));
    const feedback = get('vnav-feedback');
    get('mcp-lnav').onclick = () => request('lnav');
    get('mcp-vnav').onclick = () => request('vnav');
    get('mcp-alt-intv').onclick = () => { feedback.textContent = intervene(); };
    get('cdu-vnav-page').onclick = openVnavPage;
    inputs['cdu-style'].onchange = event => setConfig(event.target.value);
    for (const [id, key] of [['mcp-operative','operative'], ['mcp-gs','glideslope'], ['mcp-ga','goAround']]) {
      inputs[id].onchange = event => setMcp(key, event.target.checked);
    }
    for (const [id, key] of [['mcp-alt','altitudeFt'], ['mcp-heading','selectedHeadingTrue'], ['actual-ias','ias'], ['actual-mach','mach']]) {
      inputs[id].onchange = ({ target }) => {
        if (!target.checkValidity()) {
          target.reportValidity();
          return;
        }
        const value = target.value === '' ? null : target.valueAsNumber;
        if (id.startsWith('mcp-')) setMcp(key, value);
        else setAircraft(key, value);
      };
    }
    inputs['actual-wind'].onchange = ({ target }) => {
      const text = target.value.trim();
      const wind = text ? root.McduPerfInputs.wind(text) : null;
      feedback.textContent = text && !wind ? 'Use DDD/SS for actual wind.' : '';
      if (!text || wind) setAircraft('wind', wind);
    };

    function refresh(system) {
      const state = read();
      const { mcp, aircraft } = state;
      const vnav = system.guidance.vertical;
      inputs['cdu-style'].value = state.style;
      get('cdu-vnav-page').hidden = state.style !== 'INTERNATIONAL';
      inputs['mcp-operative'].checked = mcp.operative;
      inputs['mcp-gs'].checked = mcp.glideslope;
      inputs['mcp-ga'].checked = mcp.goAround;
      const values = { 'mcp-alt': mcp.altitudeFt, 'mcp-heading': mcp.selectedHeadingTrue, 'actual-ias': aircraft.ias, 'actual-mach': aircraft.mach,
        'actual-wind': root.McduPerfInputs.displayWind(aircraft.wind) };
      for (const [id, value] of Object.entries(values)) {
        if (document.activeElement !== inputs[id]) inputs[id].value = value ?? '';
      }
      buttons.forEach(id => get(id).setAttribute('aria-pressed', String(state.requests[id.slice(4)])));
      get('vnav-status').textContent = [
        'PHASE ' + system.vertical.flightPhase, 'LNAV ' + system.guidance.lnav, 'VNAV ' + vnav.state,
        vnav.guidanceMode, ...vnav.events
      ].join(' · ');
    }

    return { refresh };
  }

  root.McduVerticalControls = { mount };
})(globalThis);
