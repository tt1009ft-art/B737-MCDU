(function (root) {
  'use strict';

  function mount({ read, configure, event, receiveTraining, rejectTraining, trainTakeoff, setTrainingN1 }) {
    const element = id => document.getElementById('perf-' + id);
    const fields = {
      unit: ['config', 'weightUnit', 'select'], bump: ['config', 'allowBump', 'check'],
      'cruise-cg': ['config', 'defaultCruiseCg', 'number'], fuel: ['aircraft', 'fuelKg', 'number'], 'fuel-flow': ['aircraft', 'fuelFlowKgPerHour', 'number'],
      'fuel-valid': ['aircraft', 'fuelValid', 'check'], oat: ['aircraft', 'actualOatC', 'number'],
      'tat-valid': ['aircraft', 'tatValid', 'check'], n1l: ['aircraft', 'actualEngine1N1', 'number'],
      n1r: ['aircraft', 'actualEngine2N1', 'number'], 'actual-flaps': ['aircraft', 'actualFlaps', 'number'],
      'actual-trim': ['aircraft', 'actualStabilizer', 'number'], 'engine-out': ['aircraft', 'engineOut', 'check'],
      surface: ['perf', 'runwaySurface', 'select']
    };
    const status = message => { element('training-status').textContent = message; };

    function refresh() {
      const { acars } = read();
      element('acars-state').textContent = 'PERF INIT ' + acars.init.status + ' · TAKEOFF ' + acars.takeoff.status +
        ' · REPORT ' + (acars.report?.status || 'NONE');
    }

    function sync() {
      const data = read();
      for (const [id, [kind, key, type]] of Object.entries(fields)) {
        const control = element(id);
        if (type === 'check') control.checked = !!data[kind][key];
        else control.value = data[kind][key] ?? '';
      }
      refresh();
    }

    for (const [id, [kind, key, type]] of Object.entries(fields)) {
      element(id).addEventListener('change', e => {
        const control = e.target;
        if (!control.validity.valid) { status('CHECK TRAINING INPUT'); sync(); return; }
        const value = type === 'check' ? control.checked : control.value === '' ? null :
          type === 'number' ? control.valueAsNumber : control.value;
        configure(kind, key, value);
      });
    }

    for (const action of ['engine-start', 'flight-complete']) {
      element(action).addEventListener('click', () => {
        event(action.toUpperCase().replace('-', '_'));
        status(action === 'engine-start' ? 'ENGINE START EVENT RECORDED' : 'FLIGHT COMPLETE EVENT RECORDED');
      });
    }

    function payload(action) {
      let data;
      try { data = JSON.parse(element('payload').value); }
      catch { status('CHECK JSON TRAINING DATA'); return; }
      const result = action(data);
      status(result || 'LOCAL TRAINING DATA READY');
      refresh();
    }
    element('receive').addEventListener('click', () => payload(data => receiveTraining(element('uplink-kind').value, data)));
    element('discard').addEventListener('click', () => {
      status(rejectTraining(element('uplink-kind').value) || 'LOCAL REQUEST DISCARDED');
      refresh();
    });
    element('stage').addEventListener('click', () => payload(trainTakeoff));

    const n1Mode = element('n1-mode');
    for (const mode of root.McduEngineModel.syntheticModes) {
      const option = document.createElement('option');
      option.value = option.textContent = mode;
      n1Mode.append(option);
    }
    element('save-n1').addEventListener('click', () => {
      const thrust = element('thrust');
      const result = setTrainingN1(n1Mode.value, element('n1-value').valueAsNumber,
        thrust.value === '' ? null : thrust.valueAsNumber);
      status(result || 'TRAINING N1 STORED');
    });
    sync();
    return { sync, refresh };
  }

  root.McduPerformanceControls = { mount };
})(globalThis);
