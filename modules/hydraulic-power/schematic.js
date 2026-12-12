(function (root) {
  'use strict';
  const ns = 'http://www.w3.org/2000/svg';
  const psi = value => value == null ? '不明' : Math.round(value).toLocaleString('en-US') + ' psi';
  const truth = value => value == null ? '不明' : value ? '成立' : '未成立';
  const source = value => value === 'FIXTURE' ? '訓練入力' : 'モデル演算';
  const position = value => value == null ? '不明' : value ? 'OPEN' : 'CLOSED';
  const qty = value => value.toFixed(1) + '%';
  const nodes = [
    ['air', 480, 36, 'Bleed / Ext. air', 'A・B の Reservoir Head を均衡。外部空気は地上入力。', '29-09 D1-04', (s, d) => [['A/B Head', psi(d.a.headPsi)]]],
    ['reservoir-a', 190, 104, 'A Reservoir', 'EDP は Standpipe。EMDP は底部から吸込み。', '29-10 D2-05', (s, d) => [['QTY', qty(d.a.quantity)], ['Head', psi(d.a.headPsi)], ['液量', d.a.gallons.toFixed(2) + ' gal']]],
    ['reservoir-b', 770, 104, 'B Reservoir', '両主ポンプは Standpipe。PTU は底部から吸込み。Standby との Fill & Balance。', '29-10 D2-05', (s, d) => [['QTY', qty(d.b.quantity)], ['Head', psi(d.b.headPsi)], ['PTU吸込み', truth(d.ptu.fluid)]]],
    ['edp-a', 105, 188, 'ENG 1 · A EDP', '出口の低圧接点と逆止弁より上流の左 T/R 分岐。', '29-10 D2-06 / F2-10 / D2-16', (s, d) => [['吐出', psi(d.a.edp.psi)], ['測定値の出所', source(d.a.edp.pressureSource)], ['低圧監視点', psi(d.a.edp.monitorPsi)], ['Supply Shutoff 指令 / 実位置', position(d.a.edp.supplyCommand) + ' / ' + position(d.a.edp.shutoff)], ['回転・Case Drain', truth(d.a.edp.rotation) + ' / ' + truth(d.a.edp.caseDrain)]]],
    ['electric-a', 275, 188, 'ELEC 2 · A EMDP', 'DC 2 で制御し、AC XFR 2 で駆動。低圧と過熱は独立。', '29-10 F2-17・29-30 D4-13', (s, d) => [['吐出', psi(d.a.electric.psi)], ['測定値の出所', source(d.a.electric.pressureSource)], ['Motor', truth(d.a.electric.rotation)], ['Ground Fault Trip', truth(d.a.electric.trip)]]],
    ['electric-b', 685, 188, 'ELEC 1 · B EMDP', 'DC 1 で制御し、AC XFR 1 で駆動。低圧と過熱は独立。', '29-10 F2-17・29-30 D4-13', (s, d) => [['吐出', psi(d.b.electric.psi)], ['測定値の出所', source(d.b.electric.pressureSource)], ['Motor', truth(d.b.electric.rotation)], ['Ground Fault Trip', truth(d.b.electric.trip)]]],
    ['edp-b', 855, 188, 'ENG 2 · B EDP', 'S855 はこのポンプの出口圧を監視し、R353 の起動条件に使用。', '29-10 F2-10・29-25 F3-17', (s, d) => [['吐出', psi(d.b.edp.psi)], ['測定値の出所', source(d.b.edp.pressureSource)], ['低圧監視点', psi(d.b.edp.monitorPsi)], ['Supply Shutoff 指令 / 実位置', position(d.b.edp.supplyCommand) + ' / ' + position(d.b.edp.shutoff)], ['S855', truth(d.ptu.s855Low)]]],
    ['reservoir-standby', 480, 104, 'Standby Reservoir', 'B Reservoir と Fill & Balance。独立した容器から EMDP が吸込む。', '29-22 D3-04', (s, d) => [['QTY', qty(d.standby.quantity)], ['Head', psi(d.standby.headPsi)], ['B 補給接続の液量条件', truth(d.standby.balanceOpen)], ['液量', d.standby.gallons.toFixed(2) + ' gal']]],
    ['standby', 480, 188, 'Standby · EMDP', '手動、ARM、低圧自動、FFM 個別要求。AC XFR 2 駆動。', '29-22 F3-09 / F3-12', (s, d) => [['QTY / 出口', qty(d.standby.quantity) + ' / ' + psi(d.standby.psi)], ['測定値の出所', source(d.standby.pressureSource)], ['手動 / ARM', truth(d.standby.manual) + ' / ' + truth(s.switches.alt)], ['低圧自動 / FFM', truth(d.automatic) + ' / ' + truth(d.standby.ffm)], ['FFM 継続', (s.memory.ffmMs / 1000).toFixed(2) + ' s'], ['要求 / Relay / Motor', [d.standby.request, d.standby.relay, d.standby.rotation].map(truth).join(' / ')]]],
    ['standby-module', 480, 302, 'Standby Module', '出口の Filter、低圧接点、Relief、独立した Shutoff Valve と Volume Fuse。', '29-22 D3-06 / D3-08・29-30 D4-10', (s, d) => [['低圧監視', psi(d.standby.monitorPsi)], ['警報 Arm / 低圧', truth(d.standby.arm) + ' / ' + truth(d.signals.standbyLow)], ['T/R Fuse', position(d.standby.trOpen) + ' / ' + d.standby.trFuseIn3.toFixed(1) + ' in³']]],
    ['filter-a', 190, 259, 'A Filter / Checks', '各 Pump 出口の Filter と Check Valve。Cart は下流から加圧。', '29-10 F2-10', (s, d) => [['EDP / EMDP', psi(d.a.edp.psi) + ' / ' + psi(d.a.electric.psi)], ['Cart', psi(d.a.cart)]]],
    ['filter-b', 770, 259, 'B Filter / Checks', 'Check Valve は出口に逆流を許さない。B EDP の S855 は合流手前。', '29-10 F2-10', (s, d) => [['EDP / EMDP', psi(d.b.edp.psi) + ' / ' + psi(d.b.electric.psi)], ['Cart', psi(d.b.cart)]]],
    ['cart-a', 105, 350, 'Ground Cart A', '左サービス接続は A の逆止弁の下流。液の補給 Port は別。', '29-10 D2-20・29-00 D5-01', (s, d) => [['設定 / 有効', psi(s.inputs.cartA) + ' / ' + psi(d.a.cart)]]],
    ['cart-b', 855, 350, 'Ground Cart B', '右サービス接続は B 合流部。Standby 吐出には直結しない。', '29-10 D2-20・29-00 D5-01', (s, d) => [['設定 / 有効', psi(s.inputs.cartB) + ' / ' + psi(d.b.cart)]]],
    ['manifold-a', 245, 330, 'A Manifold', '合流後に圧力を測定し DEU 1 へ。Relief は 3,500 psi から。', '29-10 F2-10・29-30 F4-07', (s, d) => [['系統 / FLT CONTROL', psi(d.a.psi) + ' / ' + psi(d.a.branch)], ['DEU 1 PRESS', psi(d.sys.a.psi)], ['Relief', position(d.a.relief)], ['RF 教材 / AOM', truth(d.sys.a.rf) + ' / ' + truth(d.sys.a.aomRf)]]],
    ['manifold-b', 715, 330, 'B Manifold', '合流後に圧力を測定し DEU 2 へ。PTU は局所経路。', '29-10 F2-10・29-30 F4-07', (s, d) => [['系統 / FLT CONTROL', psi(d.b.psi) + ' / ' + psi(d.b.branch)], ['DEU 2 PRESS', psi(d.sys.b.psi)], ['Relief', position(d.b.relief)], ['RF 教材 / AOM', truth(d.sys.b.rf) + ' / ' + truth(d.sys.b.aomRf)]]],
    ['rudder', 395, 260, 'Standby Rudder', 'Rudder Valve 後の専用 PCU。指令と実位置は別。', '29-22 F3-10・27-21 D3-09', (s, d) => [['指令 / 実位置', position(d.standby.rudderCommand) + ' / ' + position(d.standby.rudderActual)], ['PCU入口', psi(d.users.rudderStandby.psi)]]],
    ['le-valve', 565, 260, 'Standby LE Valve', 'ARM と瞬時 DOWN で K3 保持。代替 LE は伸展のみ。', '29-22 F3-10・27-81 D7-19', (s, d) => [['指令 / 実位置', position(d.standby.leCommand) + ' / ' + position(d.standby.leActual)], ['K3', truth(s.memory.k3)], ['LE Fuse', position(d.standby.leOpen) + ' / ' + d.standby.leFuseIn3.toFixed(1) + ' in³'], ['LE Flap / Slat', qty(s.memory.flap * 100) + ' / ' + qty(s.memory.slat * 100)], ['TE電動要求', d.standby.teMotion ?? '不明']]],
    ['left-tr', 105, 413, 'Left T/R Shuttle', '一次入口は A EDP の逆止弁上流。Standby は別入口。', '29-10 F2-10・78-34 D4-13', (s, d) => trValues(d.users.leftTr)],
    ['right-tr', 855, 413, 'Right T/R Shuttle', '一次入口は B 合流部。差圧による選択は展開指令と独立。', '29-10 D2-19・78-34 D4-13', (s, d) => trValues(d.users.rightTr)],
    ['ptu-motor', 375, 413, 'PTU Motor / Valve', 'A 圧で Motor を回し、共通軸へ動力を送る。', '29-25 D3-15 / F3-17', (s, d) => [['A 駆動圧', psi(d.a.psi)], ['指令 / 実位置', position(d.ptu.command) + ' / ' + position(d.ptu.actual)], ['起動 / 保持給電', truth(d.ptu.startPower) + ' / ' + truth(d.ptu.holdPower)], ['R353 / 資格', truth(s.memory.ptuLatched) + ' / ' + (s.memory.ptuMs / 1000).toFixed(2) + ' s']]],
    ['ptu-pump', 585, 413, 'PTU Pump / Check', 'B 底部の液を加圧し LE / Autoslat に供給。PTU Case Drain は B 側。', '29-25 D3-14 / D3-16', (s, d) => [['出口', psi(d.ptu.psi)], ['B 底部吸込み', truth(d.ptu.fluid)]]],
    ['shaft', 480, 365, 'PTU Shaft', '機械結合でトルクを伝える。A Fluid と B Fluid の通路は独立。', '29-25 D3-16', (s, d) => [['駆動', truth(d.ptu.driven)], ['A→Bの流体移送', d.ptu.fluidTransferGal + ' gal']]],
    ['users-a', 190, 501, 'System A Users', '着陸装置、NWS、Alternate Brake、A 側 Flight Spoiler、Ground Spoiler、AP A 等。', '29-00 F0-02・32-31 D03-06', (s, d) => [['A 供給', psi(d.a.psi)], ['Gear Transfer', truth(d.altGear)], ['Gear Retract 要求', truth(d.gearRetractCommand)], ['Steering ALT / 低量保持', truth(d.altSteering) + ' / ' + truth(d.steeringLow)], ['Gear / NWS source', [d.users.gear.source, d.users.steering.source].map(source => source ?? '不明').join(' / ')]]],
    ['users-b', 770, 501, 'System B Users', 'Normal Brake、TE Flap、B 側 Flight Spoiler、Yaw Damper、AP B 等。', '29-00 F0-02・32-51 D08-08', (s, d) => [['B 供給', psi(d.b.psi)], ['TE Bypass', d.standby.teBypassClosed ? 'CLOSED' : d.standby.teBypassClosed === false ? 'OPEN' : '不明']]],
    ['le', 480, 501, 'LE / Autoslat', 'B 通常、PTU、Standby の経路を区別。Standby は LE 伸展に使用。', '29-22 D3-08・29-25 D3-16', (s, d) => [['LE', d.users.le.source + ' · ' + psi(d.users.le.psi)], ['Autoslat', d.users.autoslats.source + ' · ' + psi(d.users.autoslats.psi)]]],
    ['return-a', 190, 574, 'A Return / Cooler 1', 'EDP・EMDP の Case Drain を専用 Filter と Main Tank 1 内の熱交換器へ。', '29-10 D2-12 / D2-18', (s, d) => [['Case Drain EDP / EMDP', [d.a.edp.caseDrain, d.a.electric.caseDrain].map(truth).join(' / ')], ['Main Tank 1', s.inputs.fuel1Lb == null ? '不明' : s.inputs.fuel1Lb + ' lb']]],
    ['return-b', 770, 574, 'B Return / Cooler 2', 'PTU Case Drain は B EMDP と同じ側のフィルターへ。', '29-10 D2-12 / D2-19・29-25 D3-14', (s, d) => [['Case Drain EDP / EMDP', [d.b.edp.caseDrain, d.b.electric.caseDrain].map(truth).join(' / ')], ['Main Tank 2', s.inputs.fuel2Lb == null ? '不明' : s.inputs.fuel2Lb + ' lb']]],
    ['return-standby', 480, 574, 'Standby Return', 'Standby の Return／Case Drain。主系統の加圧経路とは分離。', '29-22 D3-06 / D3-08', (s, d) => [['Case Drain', truth(d.standby.caseDrain)]]]
  ];
  function trValues(user) {
    return [['一次 / Standby', psi(user.normalPsi) + ' / ' + psi(user.standbyPsi)], ['選択源', user.source], ['下流', psi(user.psi)]];
  }
  // Routing and geometry are an original teaching diagram. Each edge uses a shared model signal.
  const edges = [
    ['signal', 'M480 36V75H190V104 M480 75H770V104', (s,d) => d.a.headPsi > 0],
    ['signal', 'M770 104H480', (s,d) => d.standby.balanceOpen],
    ['pressure', 'M480 104V188', (s,d) => d.standby.gallons > 0],
    ['signal', 'M855 188H935V287H646L375 413', (s,d) => d.ptu.s855Low],
    ['pressure', 'M105 350H190L245 330', (s,d) => d.a.cart > 1600],
    ['pressure', 'M855 350H770L715 330', (s,d) => d.b.cart > 1600],
    ['pressure', 'M190 104V145H105V188', (s,d) => d.a.edp.fluid],
    ['pressure', 'M190 145H275V188', (s,d) => d.a.electric.fluid],
    ['pressure', 'M770 104V145H685V188', (s,d) => d.b.electric.fluid],
    ['pressure', 'M770 145H855V188', (s,d) => d.b.edp.fluid],
    ['pressure', 'M770 104H947V438H585V413', (s,d) => d.ptu.fluid],
    ['pressure', 'M105 188V224H190V259', (s,d) => d.a.edp.psi > 1600],
    ['pressure', 'M275 188V224H190', (s,d) => d.a.electric.psi > 1600],
    ['pressure', 'M685 188V224H770V259', (s,d) => d.b.electric.psi > 1600],
    ['pressure', 'M855 188V224H770', (s,d) => d.b.edp.psi > 1600],
    ['pressure', 'M190 259V291H245V330H190V501 M190 372H375V413', (s,d) => d.a.psi > 1600],
    ['pressure', 'M770 259V291H715V330H770V501 M770 372H855V413', (s,d) => d.b.psi > 1600],
    ['pressure', 'M105 188H25V413H105', (s,d) => d.a.edp.psi > 1600],
    ['pressure', 'M480 188V302 M480 222H395V260 M480 222H565V260', (s,d) => d.standby.psi > 1600],
    ['pressure', 'M480 302H58V413H105 M480 302H905V413H855', (s,d) => d.standby.trOpen && d.standby.psi > 1600],
    ['shaft', 'M375 413V365H585V413', (s,d) => d.ptu.driven],
    ['pressure', 'M585 413V470H480V501', (s,d) => d.ptu.psi > 1600],
    ['pressure', 'M565 260V351H649V475H480V501', (s,d) => d.standby.leActual && d.standby.leOpen && d.standby.psi > 1600],
    ['pressure', 'M715 330H695V460H480V501', (s,d) => d.b.psi > 1600],
    ['return', 'M105 188H55V574H190', (s,d) => d.a.edp.caseDrain],
    ['return', 'M275 188H230V553H190V574', (s,d) => d.a.electric.caseDrain],
    ['return', 'M855 188H925V574H770', (s,d) => d.b.edp.caseDrain],
    ['return', 'M685 188H717V553H770V574', (s,d) => d.b.electric.caseDrain],
    ['return', 'M585 413V553H770', (s,d) => d.ptu.driven && d.ptu.fluid],
    ['return', 'M190 501V574H8V104H190', (s,d) => d.a.psi > 1600],
    ['return', 'M770 501V574H952V104H770', (s,d) => d.b.psi > 1600],
    ['return', 'M395 260H312V574H480 M565 260H610V574H480', (s,d) => d.standby.caseDrain],
    ['return', 'M480 574H327V104H480', (s,d) => d.standby.caseDrain]
  ];
  const userNames = {
    gear: 'Landing Gear', steering: 'Nose Wheel Steering', ailerons: 'Aileron', elevators: 'Elevator',
    elevatorFeel: 'Elevator Feel', rudderMain: 'Main Rudder', rudderStandby: 'Standby Rudder / Yaw Damper',
    altBrake: 'Alternate Brake', normalBrake: 'Normal Brake', groundSpoiler: 'Ground Spoiler 1/6/7/12',
    flightSpoilerA: 'Flight Spoiler 2/4/9/11', flightSpoilerB: 'Flight Spoiler 3/5/8/10',
    autopilotA: 'Autopilot A', autopilotB: 'Autopilot B', te: 'TE Flap', le: 'LE Flap / Slat',
    autoslats: 'Autoslat', yawDamper: 'Normal Yaw Damper', tailSkid: 'Tail Skid', leftTr: 'Left T/R', rightTr: 'Right T/R'
  };

  function mount(doc, onSelection) {
    function svgElement(name, attributes) {
      const element = doc.createElementNS(ns, name);
      for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
      return element;
    }
    const svg = svgElement('svg', { viewBox: '0 0 960 612', role: 'group', 'aria-label': 'ATA 29 学習用油圧系統図' });
    const arrow = svgElement('marker', { id: 'return-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5,
      markerWidth: 5, markerHeight: 5, orient: 'auto' });
    arrow.append(svgElement('polygon', { points: '0,0 10,5 0,10', fill: '#91bce8' }));
    const defs = svgElement('defs', {});
    defs.append(arrow);
    svg.append(defs);
    const paths = edges.map(([kind, geometry]) => {
      const path = svgElement('path', { d: geometry, class: kind });
      if (kind === 'return') path.setAttribute('marker-end', 'url(#return-arrow)');
      svg.append(path);
      return path;
    });
    const options = doc.getElementById('observe');
    const nodeElements = nodes.map(([id,x,y,label]) => {
      const group = svgElement('g', { transform: 'translate(' + x + ' ' + y + ')', role: 'button',
        tabindex: '0', 'aria-label': label, 'aria-pressed': 'false' });
      group.append(svgElement('rect', { x: -70, y: -19, width: 140, height: 38, rx: 5 }));
      const caption = svgElement('text', { y: 4, 'text-anchor': 'middle' });
      caption.textContent = label;
      group.append(caption);
      group.addEventListener('click', () => onSelection(id));
      group.addEventListener('keydown', event => {
        if (event.key !== ' ' && event.key !== 'Enter') return;
        event.preventDefault();
        onSelection(id);
      });
      svg.append(group);
      const option = doc.createElement('option');
      option.value = id;
      option.textContent = label;
      options.append(option);
      return group;
    });
    doc.getElementById('diagram').append(svg);
    const details = doc.getElementById('observation');
    const rows = buildRows(doc.getElementById('supply-table'), Object.keys(userNames).length);
    function buildRows(host, length) {
      return Array.from({ length }, () => {
        const row = doc.createElement('div');
        const label = doc.createElement('span');
        const value = doc.createElement('span');
        row.append(label, value);
        host.append(row);
        return [label, value];
      });
    }
    let priorId;
    let priorDetails;
    function update(s, d, id, showReturn) {
      paths.forEach((path, index) => {
        path.classList.toggle('energized', edges[index][2](s, d) === true);
        path.style.display = showReturn || edges[index][0] !== 'return' ? '' : 'none';
      });
      nodeElements.forEach((element, index) => {
        const nodeId = nodes[index][0];
        element.setAttribute('aria-pressed', String(nodeId === id));
        const fault = { 'edp-a': s.faults.eng1Loss || s.faults.aSupply !== 'NORMAL', 'edp-b': s.faults.eng2Loss || s.faults.bSupply !== 'NORMAL',
          'electric-a': s.faults.elec2Trip, 'electric-b': s.faults.elec1Trip, 'reservoir-a': s.faults.aEdpLeak || s.faults.aCommonLeak,
          'reservoir-b': s.faults.bMainLeak, standby: s.faults.standbyLoss, 'reservoir-standby': s.faults.standbyLeak,
          'le-valve': s.faults.leValve !== 'NORMAL' || s.faults.leLineLeak, 'standby-module': s.faults.trLineLeak, rudder: s.faults.rudderValve !== 'NORMAL', 'ptu-motor': s.faults.ptuValve !== 'NORMAL' }[nodeId];
        element.classList.toggle('fault', Boolean(fault));
      });
      if (priorId !== id) { options.value = id; priorId = id; }
      const node = nodes.find(item => item[0] === id);
      const lines = [['経路', node[4]], ...node[6](s, d), ['根拠', node[5]]];
      const signature = JSON.stringify(lines);
      if (signature !== priorDetails) {
        priorDetails = signature;
        details.replaceChildren(...lines.flatMap(([label, value]) => {
          const term = doc.createElement('dt');
          term.textContent = label;
          const description = doc.createElement('dd');
          description.textContent = value;
          return [term, description];
        }));
      }
      Object.entries(userNames).forEach(([key, label], index) => {
        const user = d.users[key];
        const [left, right] = rows[index];
        left.textContent = label;
        right.textContent = [user.source || '経路未確定', psi(user.psi), user.available === true ? '供給可' :
          user.available === false ? '供給なし' : '判定保留'].join(' · ');
      });
    }
    return { update, psi, truth };
  }

  root.HydraulicSchematic = { mount };
})(globalThis);
