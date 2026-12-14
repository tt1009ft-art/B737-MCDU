(function () {
  'use strict';

  const origin = location.origin;
  const standalone = parent === window;
  const protocol = 'b737-ata29';
  function send(type) {
    if (!standalone) parent.postMessage({ channel: protocol, type }, origin);
  }

  try { start(); }
  catch (error) {
    const message = document.getElementById('notice');
    message.hidden = false;
    message.textContent = '油圧モジュールを初期化できませんでした。Training Menuから再試行できます。';
    send('failed');
    console.error(error);
  }

  function start() {
    const model = window.HydraulicModel;
    const store = window.HydraulicSession;
    const $ = id => document.getElementById(id);
    const tabs = [...document.querySelectorAll('[role=tab]')];
    let active = standalone;
    let tab = 'deck';
    let observed = 'manifold-a';
    let session = store.initial();
    let storageStatus = '';
    let protectedStorage = false;
    let lastTick = performance.now();
    let lastSave = lastTick;
    let lastPersisted = null;
    let events = [];
    let noticeTimeout;
    let displayedExercise;
    const current = () => session.active ? session.exercise : session.free;
    const panelText = value => value == null ? '不明' : value ? '点灯' : '消灯';
    const millis = time => {
      const seconds = Math.floor(time / 1000);
      return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0') +
        '.' + String(Math.floor(time % 1000 / 10)).padStart(2, '0');
    };

    try {
      lastPersisted = localStorage.getItem(store.key);
      try { session = store.decode(lastPersisted); }
      catch (_) {
        protectedStorage = true;
        storageStatus = '保存データを保護中 · 一時利用';
      }
    } catch (_) { storageStatus = '保存不可 · 一時利用'; }

    const light = (label, id, line = '') => {
      const attrs = id ? ' data-light="' + id + '" data-caption="' + label + '"' : '';
      const body = label + (line ? '<br>' + line : '');
      return '<span class="lamp"' + attrs + '>' + body + '</span>';
    };

    // ATA29 8-02 registration in normalized figure units.
    const pumpGeometry = [['eng1', 'ENG 1', 106, 102], ['elec2', 'ELEC 2', 196, 201],
      ['elec1', 'ELEC 1', 354, 350], ['eng2', 'ENG 2', 442, 449]];
    const at = (x, y) => `left:${x / 550 * 100}%;top:${y / 323 * 100}%`;
    const pumpLamp = (id, label, x, y) => `<button type="button" class="lamp pump-lamp" style="${at(x, y)}" ` +
      `data-light="${id}" data-caption="${label}" aria-label="${id} ${label}">${label}</button>`;
    $('pumps').innerHTML = '<div class="pump-face">' + pumpGeometry.map(([id, name, pivot, lampX]) =>
      (id.startsWith('elec') ? pumpLamp(id + 'Hot', 'OVERHEAT', lampX, 98) : '') +
      pumpLamp(id + 'Low', 'LOW PRESSURE', lampX, 146) + `<strong class="pump-name" style="${at(lampX, 188)}">${name}</strong>` +
      `<button class="lever pump-lever" type="button" style="${at(pivot, 249)}" data-switch="${id}" data-name="${name}"><i></i></button>`).join('') +
      [148, 394].map(x => `<span class="pump-detent" style="${at(x, 221)}">OFF</span>` +
        `<span class="pump-detent" style="${at(x, 290)}">ON</span>`).join('') +
      '<div class="pump-label"><b>A</b><span>HYD PUMPS</span><b>B</b></div></div>';

    function guard(id, label, buttons) {
      return '<div class="guard-unit"><button type="button" class="guard" data-switch="' + id + '" data-name="' + label + '"><span aria-hidden="true"></span></button><div class="guard-positions">' + buttons + '</div></div>';
    }
    function flightControl(side) {
      return '<div><h3>' + side + '</h3>' + guard('guard' + side, 'FLT CONTROL ' + side, ['STBY RUD', 'OFF', 'ON'].map(value =>
        '<button type="button" data-switch="flt' + side + '" data-value="' + value + '" aria-label="FLT CONTROL ' + side + ' ' + value + '">' + value + '</button>').join('')) + light('LOW PRESSURE', 'flt' + side + 'Low') + '</div>';
    }
    $('flight-panel').innerHTML = '<div class="flight-top"><div><h4>FLT CONTROL</h4><div class="flight-pair">' +
      flightControl('A') + flightControl('B') + '</div></div><div class="standby-lights"><h4>STANDBY HYD</h4>' +
      light('LOW QUANTITY', 'standbyQty') + light('LOW PRESSURE', 'standbyLow') + light('STBY RUD ON', 'standbyRudOn') +
      '</div></div><div class="alternate"><h4>ALTERNATE FLAPS</h4><div class="alt-controls">' +
      guard('guardAlt', 'ALTERNATE FLAPS', '<button type="button" data-switch="alt" data-value="false" aria-label="ALTERNATE FLAPS OFF">OFF</button><button type="button" data-switch="alt" data-value="true" aria-label="ALTERNATE FLAPS ARM">ARM</button>') +
      '<div class="position"><button type="button" data-switch="position" data-value="UP" aria-label="ALTERNATE FLAPS UP">UP</button>' +
      '<button type="button" data-switch="position" data-value="OFF" aria-label="ALTERNATE FLAPS position OFF">OFF</button>' +
      '<button type="button" id="down" aria-label="ALTERNATE FLAPS DOWN">DOWN</button></div></div></div>' +
      '<div class="references-panel"><div><h4>SPOILER</h4><div class="inert-switches"><span>A</span><i></i><i></i><span>B</span></div><h4>YAW DAMPER</h4>' + light('YAW DAMPER') +
      '</div><div>' + ['FEEL DIFF PRESS', 'SPEED TRIM FAIL', 'MACH TRIM FAIL', 'AUTO SLAT FAIL'].map(x => light(x)).join('') + '</div></div>';

    function cautionSide(side, labels) {
      return '<div class="caution-side ' + side + '"><button type="button" class="caution-reset" data-light="master" data-caption="MASTER CAUTION" data-ack aria-label="MASTER CAUTION ' +
        side + ' reset">MASTER<br>CAUTION<small>PUSH TO RESET</small></button><button type="button" class="caution-grid" data-recall aria-label="' +
        side + ' System Annunciator Recall">' + labels.map(label => light(label,
          label === 'HYD' ? 'hyd' : label === 'FLT CONT' ? 'flt' : 'test')).join('') + '</button></div>';
    }
    $('caution').innerHTML = cautionSide('left', ['FLT CONT', 'ELEC', 'IRS', 'APU', 'FUEL', 'OVHT/DET']) +
      cautionSide('right', ['ANTI-ICE', 'ENG', 'HYD', 'OVERHEAD', 'DOORS', 'AIR COND']);

    const lights = [...document.querySelectorAll('[data-light]')];
    const switches = [...document.querySelectorAll('[data-switch]')];
    const down = $('down');
    let held = false;
    let recalling = false;
    function setLight(el, value) {
      el.classList.toggle('lit', value === true);
      el.classList.toggle('unknown', value == null);
      if (el.tagName === 'BUTTON') el.setAttribute('aria-description', panelText(value));
      else el.setAttribute('aria-label', el.dataset.caption + ' ' + panelText(value));
      el.title = el.dataset.caption + ' · ' + panelText(value);
    }

    function displayDeck(s, d) {
      const du = d.sys;
      for (const el of switches) {
        const id = el.dataset.switch;
        const value = s.switches[id];
        const raw = el.dataset.value;
        const selected = raw === undefined ? value : raw === String(value);
        el.setAttribute('aria-pressed', String(selected));
        if (el.dataset.name) el.setAttribute('aria-label', el.dataset.name +
          (id.startsWith('guard') ? ' Guard ' + (selected ? '開' : '閉') : ' ' + (selected ? 'ON' : 'OFF')));
        if (id === 'position') el.disabled = !s.switches.alt;
        const guardId = { fltA: 'guardA', fltB: 'guardB', alt: 'guardAlt' }[id];
        if (guardId) el.disabled = !s.switches[guardId];
      }
      down.disabled = !s.switches.alt;
      down.setAttribute('aria-pressed', String(s.switches.position === 'DOWN'));
      for (const el of lights) {
        const id = el.dataset.light;
        setLight(el, Object.hasOwn(d.p7, id) ? d.p7[id] : d.lamps[id]);
      }
      $('caution-detail').textContent = ['HYD ' + panelText(d.p7.hyd), 'FLT CONT ' + panelText(d.p7.flt),
        'MASTER CAUTION ' + panelText(d.p7.master)].join(' · ');
      $('du-title').textContent = du.destination === 'INBOARD' ? 'Inboard DU' : 'Lower DU';
      $('sys-data').hidden = du.destination == null;
      $('du-idle').hidden = du.destination != null;
      $('du-idle').textContent = du.powered === false ? 'DU 給電なし' : du.selected ? '表示先または給電不明' : 'P2 の SYS を選択';
      const missing = [];
      for (const side of ['a', 'b']) {
        const input = du[side];
        const caps = side.toUpperCase();
        $('psi-' + side).textContent = input.psi == null ? '' : Math.round(input.psi);
        $('qty-' + side).textContent = input.quantity == null ? '' : Math.round(input.quantity);
        $('rf-' + side).textContent = input.rf === true ? 'RF' : '';
        if (input.psi == null) missing.push(caps + ' PRESS');
        if (input.quantity == null) missing.push(caps + ' QTY');
      }
      $('sys-notes').textContent = du.destination && missing.length ? '計測無効 · ' + missing.join(' / ') : '';
    }

    const diagram = window.HydraulicSchematic.mount(document, id => {
      observed = id;
      render();
    });
    const updatePlates = window.HydraulicPlates.mount(document);
    $('hyd-plate').onchange = render;
    $('observe').onchange = event => { observed = event.target.value; render(); };
    $('show-return').onchange = render;
    $('zoom').onclick = event => {
      const zoomed = $('diagram').classList.toggle('zoomed');
      $('hyd-detail').classList.toggle('zoomed', zoomed);
      event.target.setAttribute('aria-pressed', String(zoomed));
      event.target.textContent = zoomed ? '全体' : '拡大';
    };

    const groups = [
      ['機体・接点', {
        boundary: '低圧・PTUの採用境界', rfSource: 'RFの採用資料',
        air: 'PSEU Air', noseGround: 'Nose Gear Ground', wheel: 'AACU Main Wheel (kt)', groundSpeed: 'Ground Speed (kt)',
        leftN2: '左エンジン N2 (%)', gear: 'Gear Lever', leftGearUp: '左 MLG Up', rightGearUp: '右 MLG Up',
        teUp: 'FCU S1051 · TE FLAPS UP', teLever: 'TE Lever', tePosition: 'TE 実位置入力 (%)', postLandingTaxi: 'Landing 後 Taxi',
        steering: 'Nose Wheel Steering', normalRetract: 'B 通常経路 LE Retract 要求'
      }],
      ['回転・Fire・外部供給', {
        engine1: 'ENG 1 回転', engine2: 'ENG 2 回転', fire1: 'ENG 1 Fire Switch PULL', fire2: 'ENG 2 Fire Switch PULL',
        bleed1: 'ENG 1 Bleed', bleed2: 'ENG 2 Bleed', apuBleed: 'APU Bleed', groundAir: 'External Ground Air (psi)',
        cartA: 'Ground Cart A (psi)', cartB: 'Ground Cart B (psi)', fuel1Lb: 'Main Tank 1 (lb)', fuel2Lb: 'Main Tank 2 (lb)'
      }],
      ['電源・表示・Circuit Breaker', {
        ac1: 'AC XFR BUS 1', ac2: 'AC XFR BUS 2', dc1: 'DC BUS 1', dc2: 'DC BUS 2', battery: 'BAT BUS',
        lamps: 'Lamp 電源', duPower: 'DU 電源', deu1: 'DEU 1', deu2: 'DEU 2', dimTest: 'Master Dim and Test',
        inboard: 'MAIN PANEL DUs · INBD MFD', standbyPumpCb: 'Standby Pump CB', rudderCb: 'Standby Rudder CB',
        flapsCb: 'Alternate Flaps CB', ptuStartCb: 'PTU 起動 CB', ptuHoldCb: 'PTU 保持 CB'
      }],
      ['測定点・高負荷・温度', {
        eng1Psi: 'A EDP 出口 (psi)', elec2Psi: 'A EMDP 出口 (psi)', elec1Psi: 'B EMDP 出口 (psi)', eng2Psi: 'B EDP 出口 (psi)',
        standbyPsi: 'Standby 出口 (psi)', branchAPsi: 'FLT CONTROL A (psi)', branchBPsi: 'FLT CONTROL B (psi)',
        ffmValid: 'FFM Monitor 有効', ffmPsi: 'FFM Delta-Delta (psi)', aDemand: 'A 高負荷', bDemand: 'B 高負荷',
        elec2FluidF: 'ELEC 2 Case Drain (°F)', elec2MotorF: 'ELEC 2 Motor (°F)', elec1FluidF: 'ELEC 1 Case Drain (°F)',
        elec1MotorF: 'ELEC 1 Motor (°F)', aPressureValid: 'A PRESS Transmitter 有効', bPressureValid: 'B PRESS Transmitter 有効',
        aQuantityValid: 'A QTY Transmitter 有効', bQuantityValid: 'B QTY Transmitter 有効'
      }]
    ];
    const faultLabels = {
      eng1Loss: 'ENG 1 吐出喪失', eng2Loss: 'ENG 2 吐出喪失', elec2Trip: 'ELEC 2 GFD Trip', elec1Trip: 'ELEC 1 GFD Trip',
      standbyLoss: 'Standby Motor 故障', eng1Switch: 'ENG 1 低圧接点', elec2Switch: 'ELEC 2 低圧接点', elec1Switch: 'ELEC 1 低圧接点',
      eng2Switch: 'ENG 2 低圧接点', standbySwitch: 'Standby 低圧接点', aSupply: 'A EDP Supply Shutoff', bSupply: 'B EDP Supply Shutoff',
      rudderValve: 'Standby Rudder Valve', leValve: 'Standby LE Valve', ptuValve: 'PTU Control Valve',
      aEdpLeak: 'A EDP 漏れ · 0.35 gal/s', aCommonLeak: 'A 共通部漏れ · 0.48 gal/s', bMainLeak: 'B 主系統漏れ · 0.58 gal/s',
      standbyLeak: 'Standby Reservoir 漏れ · 0.10 gal/s', leLineLeak: 'Standby LE Line 漏れ',
      trLineLeak: 'Standby T/R Line 漏れ', airLeak: 'Reservoir Air 漏れ · 3 psi/s', aeration: '低い Head Pressure での Aeration'
    };
    const editors = [];
    const labelOf = Object.assign({}, ...groups.map(([, fields]) => fields), faultLabels);
    const booleanOptions = [['true', '有効'], ['false', '無効']];
    function editor(kind, fields) {
      const form = document.createElement('form');
      form.dataset.group = kind;
      const grid = document.createElement('div');
      grid.className = 'fields';
      for (const [id, name] of Object.entries(fields)) {
        const label = document.createElement('label');
        label.textContent = name;
        const range = model.ranges[id];
        const field = document.createElement(range ? 'input' : 'select');
        field.name = id;
        if (range) {
          field.type = 'number';
          field.min = range[0];
          field.max = range[1];
          field.step = 'any';
          field.placeholder = model.defaults[id] == null ? '計算値' : '不明';
        } else {
          const values = model.enums[id]?.map(value => [value, value]) ?? booleanOptions;
          if (kind === 'inputs') field.add(new Option('不明', ''));
          for (const [value, caption] of values) field.add(new Option(caption, value));
        }
        label.append(field);
        grid.append(label);
      }
      const apply = document.createElement('button');
      apply.type = 'submit';
      apply.textContent = '適用';
      form.append(grid, apply);
      form.onsubmit = event => {
        event.preventDefault();
        const before = current().state[kind];
        const values = {};
        for (const [key, raw] of new FormData(form)) {
          const value = raw === '' ? null : model.ranges[key] ? Number(raw) : model.enums[key] ? raw : raw === 'true';
          if (before[key] !== value) values[key] = value;
        }
        const description = Object.keys(values).map(key => labelOf[key]).join(' / ');
        if (description) command({ type: kind, values }, description);
      };
      editors.push(form);
      return form;
    }
    groups.forEach(([name, fields], index) => {
      const wrapper = document.createElement('details');
      wrapper.open = index === 0;
      const title = document.createElement('summary');
      title.textContent = name;
      wrapper.append(title, editor('inputs', fields));
      $('input-groups').append(wrapper);
    });
    $('fault-editor').append(editor('faults', faultLabels));
    const service = document.createElement('div');
    service.className = 'actions';
    for (const [label, action] of [['漏れ・故障を解除', { type: 'clear-faults' }], ['ELEC 2 GFD Reset', { type: 'reset-gfd', id: 'elec2' }],
      ['ELEC 1 GFD Reset', { type: 'reset-gfd', id: 'elec1' }], ['FFM 訓練 Reset', { type: 'reset-ffm' }], ['Volume Fuse 訓練 Reset', { type: 'reset-fuses' }]]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.onclick = () => { command(action, label); populate(); };
      service.append(button);
    }
    $('fault-editor').append(service);

    function populate() {
      const state = current().state;
      for (const form of editors) {
        for (const field of form.querySelectorAll('[name]')) field.value = state[form.dataset.group][field.name] ?? '';
      }
      $('fill-port').value = state.switches.fill;
      for (const field of $('quantity-form').querySelectorAll('[name]')) field.value = '';
    }

    function assessmentKey() { return session.active ? session.active + ':' + current().step : 'FREE'; }
    function exerciseView() {
      const scenario = store.exercises[session.active];
      const step = current().step;
      $('exercise-name').textContent = scenario ? session.active + ' · ' + scenario.name : '自由操作';
      $('exercise-source').textContent = scenario?.sources ?? '';
      $('exercise-task').textContent = scenario ?
        scenario.steps[step] ? '手順 ' + (step + 1) + '/' + scenario.steps.length + '　' + scenario.steps[step][0] : '演習完了' :
        '演習を選ぶと、自由操作の状態が保存されます。';
      $('assess').hidden = !scenario?.steps[step];
      $('restart-exercise').hidden = !scenario;
      $('end-exercise').hidden = !scenario;
      if (displayedExercise !== assessmentKey()) {
        displayedExercise = assessmentKey();
        for (const button of $('exercise-list').querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.exercise === session.active));
        $('assessment').textContent = '';
      }
    }

    function render() {
      const point = current();
      const s = point.state;
      $('clock').textContent = millis(s.simTimeMs);
      $('checkpoint').textContent = [session.active ? session.active + ' · ' + store.exercises[session.active].name : '自由操作',
        storageStatus].filter(Boolean).join(' / ');
      $('pause').textContent = point.paused ? '再開' : '一時停止';
      $('pause').setAttribute('aria-pressed', String(point.paused));
      $('flow-step-apply').disabled = !point.paused;
      $('speed').value = point.speed;
      if (tab === 'deck') displayDeck(s, model.snapshot(s, { recall: recalling }));
      if (tab === 'flow') {
        const overview = $('hyd-plate').value === 'overview';
        const d = model.snapshot(s);
        $('diagram').hidden = !overview;
        $('overview-inspection').hidden = !overview;
        $('hyd-detail').classList.toggle('hide-return', !$('show-return').checked);
        diagram.update(s, d, observed, $('show-return').checked);
        updatePlates(s, d);
      }
      if (tab === 'exercise') exerciseView();
    }

    function persist() {
      if (protectedStorage) return;
      try {
        if (localStorage.getItem(store.key) !== lastPersisted) {
          protectedStorage = true;
          storageStatus = '別画面の保存を保護中 · 一時利用';
          return;
        }
        const next = store.encode(session);
        if (next !== lastPersisted) localStorage.setItem(store.key, next);
        lastPersisted = next;
        storageStatus = '';
      } catch (_) { storageStatus = '保存不可 · 一時利用'; }
    }

    function tick(now) {
      const delta = Math.min(250, Math.max(0, now - lastTick));
      lastTick = now;
      const point = current();
      if (!active || document.hidden || point.paused || delta < 1) return;
      advanceClock(delta * point.speed);
      if (now - lastSave >= 1000) {
        persist();
        lastSave = now;
      }
    }

    function advanceClock(ms) {
      const point = current();
      const previous = point.state;
      point.state = model.advance(previous, ms);
      for (const [key, name] of [['k3', 'K3'], ['ffmTrip', 'FFM Trip'], ['ptuLatched', 'R353 Hold']]) {
        if (previous.memory[key] !== point.state.memory[key]) record(name + ' · ' + (point.state.memory[key] ? 'ON' : 'OFF'));
      }
    }

    function announce(message) {
      clearTimeout(noticeTimeout);
      $('notice').textContent = message;
      $('notice').hidden = false;
      noticeTimeout = setTimeout(() => { $('notice').hidden = true; }, 3500);
    }
    function record(description) {
      events = [millis(current().state.simTimeMs) + '　' + description, ...events].slice(0, 18);
      $('events').replaceChildren(...events.map(message => {
        const li = document.createElement('li');
        li.textContent = message;
        return li;
      }));
    }
    function command(action, description) {
      tick(performance.now());
      const point = current();
      const result = model.dispatch(point.state, action);
      if (result === point.state) {
        announce('操作条件を確認してください。');
        return;
      }
      const priorState = point.state;
      point.state = result;
      if (description) record(description);
      const before = model.snapshot(priorState);
      const after = model.snapshot(result);
      const changes = Object.entries(after.lamps).filter(([key, value]) => value !== before.lamps[key]);
      if (changes.length) record(changes.map(([key, value]) => key + ' ' + panelText(value)).join(' / '));
      persist();
      render();
    }

    for (const el of switches) {
      el.onkeydown = event => {
        if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
      };
      el.onclick = () => {
      const id = el.dataset.switch;
      const raw = el.dataset.value;
      const prior = current().state.switches[id];
      const value = raw === undefined ? !prior : raw === 'true' ? true : raw === 'false' ? false : raw;
      command({ type: 'switch', id, value }, (el.dataset.name || el.getAttribute('aria-label') || el.textContent).trim() + ' · ' + value);
      };
    }
    for (const el of document.querySelectorAll('.pump-lamp')) el.onclick = () => {
      const id = el.dataset.light;
      const pump = id.slice(0, -3);
      const s = current().state;
      const d = model.snapshot(s);
      const outlet = [d.a.edp, d.a.electric, d.b.electric, d.b.edp].find(item => item.id === pump);
      const name = pumpGeometry.find(([key]) => key === pump)[1];
      $('pump-inspection').textContent = `${name} · ${el.dataset.caption} ${panelText(d.lamps[id])} · ` +
        `Switch ${s.switches[pump] ? 'ON' : 'OFF'} · 出口 ${outlet.psi ?? '不明'} psi · SG D4-08／D4-09／D4-13`;
    };
    for (const el of document.querySelectorAll('[data-ack]')) el.onclick = () => command({ type: 'ack' }, 'MASTER CAUTION 確認');
    function endRecall(restore) {
      if (!recalling) return;
      recalling = false;
      if (restore) command({ type: 'recall' }, 'System Annunciator RECALL');
      else render();
    }
    for (const el of document.querySelectorAll('[data-recall]')) {
      const begin = () => { recalling = true; render(); };
      el.onpointerdown = event => {
        if (event.button !== 0) return;
        el.setPointerCapture(event.pointerId);
        begin();
      };
      el.onpointerup = () => endRecall(true);
      el.onpointercancel = el.onlostpointercapture = el.onblur = () => endRecall(false);
      el.onkeydown = event => {
        if (!['Enter', ' '].includes(event.key)) return;
        event.preventDefault();
        if (!event.repeat) begin();
      };
      el.onkeyup = event => { if (['Enter', ' '].includes(event.key)) endRecall(true); };
      el.onclick = event => { if (event.detail === 0 && !recalling) command({ type: 'recall' }, 'System Annunciator RECALL'); };
    }

    function holdDown() {
      if (held || down.disabled) return;
      held = true;
      command({ type: 'switch', id: 'position', value: 'DOWN' }, 'ALTERNATE FLAPS DOWN');
    }
    function releaseDown() {
      if (!held) return;
      held = false;
      if (current().state.switches.position === 'DOWN') command({ type: 'switch', id: 'position', value: 'OFF' }, 'DOWN 解放');
    }
    down.onpointerdown = event => {
      if (event.button !== 0) return;
      down.setPointerCapture(event.pointerId);
      holdDown();
    };
    down.onpointermove = event => {
      if (!held) return;
      const bounds = down.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) releaseDown();
    };
    down.onpointerup = down.onpointercancel = down.onlostpointercapture = releaseDown;
    down.onkeydown = event => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      if (!event.repeat) holdDown();
    };
    down.onkeyup = event => {
      if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); releaseDown(); }
    };
    down.onclick = event => {
      if (event.detail === 0 && !held && !down.disabled) {
        holdDown();
        releaseDown();
      }
    };
    down.onblur = releaseDown;

    function selectTab(name) {
      releaseDown();
      endRecall(false);
      tab = name;
      for (const el of tabs) {
        const shown = el.getAttribute('aria-controls') === name;
        el.setAttribute('aria-selected', String(shown));
        el.tabIndex = shown ? 0 : -1;
        $(el.getAttribute('aria-controls')).hidden = !shown;
      }
      render();
    }
    tabs.forEach((el, index) => {
      el.onclick = () => selectTab(el.getAttribute('aria-controls'));
      el.onkeydown = event => {
        const target = { ArrowLeft: tabs[(index + tabs.length - 1) % tabs.length], ArrowRight: tabs[(index + 1) % tabs.length],
          Home: tabs[0], End: tabs[tabs.length - 1] }[event.key];
        if (!target) return;
        event.preventDefault();
        target.focus();
        selectTab(target.getAttribute('aria-controls'));
      };
    });

    $('pause').onclick = () => {
      tick(performance.now());
      current().paused = !current().paused;
      persist();
      render();
    };
    $('speed').onchange = event => {
      tick(performance.now());
      current().speed = Number(event.target.value);
      persist();
      render();
    };
    $('flow-step').onsubmit = event => {
      event.preventDefault();
      const ms = $('flow-step-ms').valueAsNumber;
      if (!active || !current().paused || !Number.isInteger(ms) || ms < 1 || ms > 10000) return;
      advanceClock(ms);
      persist();
      render();
    };
    $('fill-port').onchange = event => command({ type: 'switch', id: 'fill', value: event.target.value }, '補給 Port · ' + event.target.value);
    $('fill').onclick = () => command({ type: 'fill', gallons: 0.25 }, 'Reservoir 補給 · 0.25 US gal');
    $('quantity-form').onsubmit = event => {
      event.preventDefault();
      const entries = [...new FormData(event.target)].filter(([, value]) => value !== '');
      if (!entries.length) return;
      const quantities = Object.fromEntries(entries.map(([side, value]) => [side, Number(value)]));
      command({ type: 'quantities', values: quantities }, entries.map(([side, value]) => side.toUpperCase() + ' QTY ' + value + '%').join(' / '));
      event.target.reset();
    };

    function checkpointChanged() {
      lastTick = performance.now();
      events = [];
      $('events').replaceChildren();
      populate();
      persist();
      render();
    }
    $('reset').onclick = () => {
      if (protectedStorage && !window.confirm('保護中のATA 29保存データを初期化しますか？')) return;
      releaseDown();
      if (protectedStorage) {
        try { lastPersisted = localStorage.getItem(store.key); }
        catch (_) { storageStatus = '保存不可 · 一時利用'; }
        protectedStorage = false;
      }
      if (session.active) session.exercise = store.checkpoint(store.exercises[session.active].start());
      else session.free = store.checkpoint();
      checkpointChanged();
    };
    function startExercise(id) {
      releaseDown();
      session.active = id;
      session.exercise = store.checkpoint(store.exercises[id].start());
      checkpointChanged();
    }
    for (const [id, exercise] of Object.entries(store.exercises)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = id + ' · ' + exercise.name;
      button.dataset.exercise = id;
      button.onclick = () => { if (session.active !== id) startExercise(id); };
      $('exercise-list').append(button);
    }
    $('restart-exercise').onclick = () => startExercise(session.active);
    $('end-exercise').onclick = () => {
      releaseDown();
      session.active = null;
      session.exercise = null;
      checkpointChanged();
    };
    $('assess').onclick = () => {
      tick(performance.now());
      const point = current();
      const d = model.snapshot(point.state);
      const test = store.exercises[session.active].steps[point.step]?.[1];
      if (!test) return;
      if (test(point.state, d)) {
        point.step += 1;
        persist();
        render();
        $('assessment').textContent = 'この手順の観察条件を確認しました。';
      } else $('assessment').textContent = '判定保留。入力、実位置、教材時刻を確認してください。';
    };

    if (!standalone) {
      $('training-return').onclick = event => { event.preventDefault(); send('request-menu'); };
      window.addEventListener('message', event => {
        if (event.source !== parent || event.origin !== origin || event.data?.channel !== protocol) return;
        if (event.data.type === 'deactivate') {
          active = false;
          releaseDown();
          endRecall(false);
          persist();
        }
        if (event.data.type === 'activate') {
          active = true;
          lastTick = performance.now();
          $('title').focus({ preventScroll: true });
          render();
        }
      });
    }
    document.addEventListener('visibilitychange', () => {
      lastTick = performance.now();
      if (document.hidden) {
        releaseDown();
        endRecall(false);
        persist();
      }
    });
    window.addEventListener('pagehide', () => { active = false; releaseDown(); persist(); });
    window.addEventListener('pageshow', () => { if (standalone) active = true; lastTick = performance.now(); });
    window.addEventListener('blur', releaseDown);
    window.setInterval(() => {
      if (!active || document.hidden) return;
      tick(performance.now());
      if (!current().paused) render();
    }, 100);
    populate();
    render();
    send('ready');
  }
})();
