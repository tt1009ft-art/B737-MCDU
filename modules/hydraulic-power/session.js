(function (root, create) {
  'use strict';
  if (typeof module === 'object') module.exports = create(require('./model.js'));
  else root.HydraulicSession = create(root.HydraulicModel);
})(globalThis, function (model) {
  'use strict';
  const key = 'b737.training.ata29.v1';
  const setup = (inputs, switches = {}) => {
    let state = model.dispatch(model.init(), { type: 'inputs', values: inputs });
    for (const [id, value] of Object.entries(switches)) state = model.dispatch(state, { type: 'switch', id, value });
    return state;
  };
  const exercises = {
    E1: {
      name: '片側ポンプの吐出喪失', sources: '29-10 D2-01 / F2-10',
      start: () => setup({}, { sys: true }),
      steps: [['故障で ENG 1 吐出喪失を入れ、A出口・A合流部・左 T/R を比較します。',
        (s, d) => d.a.edp.psi === 0 && d.a.psi === 3000 && d.users.leftTr.normalPsi === 0]]
    },
    E2: {
      name: 'スタンバイの手動系統', sources: '29-22 F3-09 / F3-10・AOM 9.10.1',
      start: () => setup({}),
      steps: [
        ['ALTERNATE FLAPS の Guard を開き ARM。ポンプと LE Valve を比較します。', (s, d) => d.standby.relay === true && d.standby.leActual === false && d.standby.rudderActual === false],
        ['DOWN を押して離します。K3 と電動 TE の状態を確認します。', (s, d) => s.switches.position === 'OFF' && s.memory.k3 && d.standby.leActual === true],
        ['Master を OFF に戻し、LE Valve と保持を確認します。', (s, d) => !s.switches.alt && !s.memory.k3 && d.standby.leActual === false],
        ['FLT CONTROL A の Guard を開き、STBY RUD を単独で選択します。', (s, d) => s.switches.fltA === 'STBY RUD' && d.standby.rudderActual === true && d.standby.leActual === false]
      ]
    },
    E3: {
      name: '低圧自動と Force Fight Monitor', sources: '29-22 F3-09 / F3-12・27-21 D3-09',
      start: () => setup({ teUp: false, wheel: 59, branchAPsi: 1200 }),
      steps: [
        ['Main Wheel を 61 kt に変更し、自動要求を確認します。', (s, d) => s.inputs.wheel === 61 && d.automatic === true],
        ['59 kt に戻し、自動要求が解除されることを確認します。', (s, d) => s.inputs.wheel === 59 && d.automatic === false],
        ['PSEU を Air に切り替えます。Wheel 59 kt のまま自動要求を確認します。', (s, d) => s.inputs.air === true && s.inputs.wheel === 59 && d.automatic === true],
        ['地上・TE UP に戻し、FFM 3,700 psi を教材時計で 5 秒継続させます。', (s, d) => s.inputs.air === false && s.inputs.teUp === true && d.automatic === false && d.standby.ffm === true]
      ]
    },
    E4: {
      name: 'PTUの起動と保持', sources: '29-25 D3-15 / F3-17',
      start: () => setup({ air: true, noseGround: false, teUp: false, eng2Psi: 2400 }, { sys: true }),
      steps: [
        ['B EDP 出口に 2,300 psi を適用し、0.50 秒後に PTU の指令と軸を確認します。', (s, d) => s.inputs.eng2Psi === 2300 && d.ptu.driven === true],
        ['B EDP を 2,500 psi に戻し、PTU が保持されることを確認します。', (s, d) => s.inputs.eng2Psi === 2500 && d.ptu.actual === true],
        ['TE FLAPS UP 接点を有効にし、PTU が停止することを確認します。', (s, d) => s.inputs.teUp === true && d.ptu.actual === false]
      ]
    },
    E5: {
      name: '漏れ箇所の識別', sources: '29-10 D2-05・29-22 D3-04・AOM 13.20',
      start: () => setup({}, { sys: true }),
      steps: [
        ['A EDP 側だけに漏れを入れ、EDP と EMDP の吸込みを比較します。', (s, d) => s.faults.aEdpLeak && d.a.edp.fluid === false && d.a.electric.fluid === true],
        ['A 側を解除し、B 主系統だけに漏れを入れ、PTU 用の底部を比較します。', (s, d) => !s.faults.aEdpLeak && s.faults.bMainLeak && d.b.edp.fluid === false && d.ptu.fluid === true],
        ['B 側を解除し、Standby 漏れで LOW QUANTITY を確認します。', (s, d) => !s.faults.bMainLeak && s.faults.standbyLeak && d.lamps.standbyQty === true]
      ]
    },
    E6: {
      name: '給電と過熱接点', sources: '29-10 F2-17・29-30 D4-12 / D4-13',
      start: () => setup({}, { guardA: true, fltA: 'STBY RUD' }),
      steps: [
        ['AC XFR BUS 2 を断ち、Rudder 指令と Standby 出口圧を比較します。', (s, d) => s.inputs.ac2 === false && d.standby.rudderCommand === true && d.lamps.standbyLow === true],
        ['復電し、ELEC 2 の油温を 225°F、Motor を 235°F にします。', s => s.inputs.ac2 === true && s.memory.hot.elec2FluidF && s.memory.hot.elec2MotorF],
        ['油温だけ 185°F にし、OVERHEAT の保持を確認します。', (s, d) => s.memory.hot.elec2FluidF === false && s.memory.hot.elec2MotorF && d.lamps.elec2Hot === true],
        ['Motor も 185°F にし、旧警報の消去を確認します。', (s, d) => d.lamps.elec2Hot === false]
      ]
    },
    E7: {
      name: '地上加圧と補給', sources: '29-10 D2-20・29-00 D5-01',
      start: () => model.dispatch(setup({ engine1: false, engine2: false }, { eng1: false, eng2: false, elec1: false, elec2: false, sys: true }), { type: 'quantity', side: 'a', percent: 70 }),
      steps: [
        ['Cart A に 3,000 psi を設定し、A 合流部と停止中のポンプ出口を比較します。', (s, d) => d.a.psi === 3000 && d.b.psi < 100 && d.a.edp.psi === 0 && d.standby.psi === 0],
        ['Port A を選び 0.25 gal 補給し、QTY の変化を確認します。', (s, d) => s.switches.fill === 'A' && d.a.quantity > 71]
      ]
    }
  };
  const checkpoint = (state = model.init()) => ({ state, paused: false, speed: 1, step: 0 });
  const initial = () => ({ schemaVersion: 1, active: null, free: checkpoint(), exercise: null });

  function validShape(value, sample, path = []) {
    if (path.length === 2 && ['inputs', 'faults', 'switches'].includes(path[0])) {
      const group = { inputs: model.defaults, faults: model.faults, switches: model.switchDefaults }[path[0]];
      return model.acceptable(group, path[1], value);
    }
    if (typeof sample === 'number') return Number.isFinite(value) && value >= 0;
    if (Array.isArray(sample)) return Array.isArray(value) && value.every(item => typeof item === 'string');
    if (sample && typeof sample === 'object') {
      return value && typeof value === 'object' && Object.keys(sample).every(key => validShape(value[key], sample[key], [...path, key]));
    }
    return typeof value === typeof sample;
  }
  function decode(text) {
    if (text == null) return initial();
    const value = JSON.parse(text);
    if (value?.schemaVersion === 1) for (const entry of [value.free, value.exercise]) {
      const inputs = entry?.state?.inputs;
      if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs)) continue;
      for (const key of ['boundary', 'rfSource']) if (!Object.hasOwn(inputs, key)) inputs[key] = model.defaults[key];
    }
    function validCheckpoint(entry, steps) {
      if (!entry || !validShape(entry.state, model.init()) || ![1, 2, 5].includes(entry.speed) ||
          typeof entry.paused !== 'boolean' || !Number.isInteger(entry.step) || entry.step < 0 || entry.step > steps) return false;
      const m = entry.state.memory;
      return m.ffmMs <= 5000 && m.ptuMs <= 500 && (m.ffmMs < 5000 || m.ffmTrip) &&
        (m.ptuMs < 500 || m.ptuLatched) && m.flap <= 1 && m.slat <= 1 && m.teTravel <= 1 &&
        m.gallons.a <= 6.8 && m.gallons.b <= 10.7 && m.gallons.standby <= model.GEOMETRY.standby.capacity &&
        Object.values(m.shuttle).every(source => ['NORMAL', 'STANDBY'].includes(source));
    }
    if (value?.schemaVersion !== 1 || !validCheckpoint(value.free, 0) ||
        (value.active !== null && (!Object.hasOwn(exercises, value.active) || !validCheckpoint(value.exercise, exercises[value.active].steps.length)))) {
      throw new Error('Invalid or unsupported ATA29 checkpoint');
    }
    for (const point of [value.free, value.exercise]) if (point) point.state.switches.position =
      point.state.switches.position === 'DOWN' ? 'OFF' : point.state.switches.position;
    return value;
  }

  function encode(session) {
    const data = structuredClone(session);
    for (const point of [data.free, data.exercise]) if (point?.state.switches.position === 'DOWN') point.state.switches.position = 'OFF';
    return JSON.stringify(data);
  }

  return { key, exercises, checkpoint, initial, decode, encode };
});
