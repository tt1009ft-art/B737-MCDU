(function (root) {
  'use strict';

  const psi = value => Number.isFinite(value) ? `${Math.round(value)} psi` : '無効';
  const on = value => value === true ? '成立' : value === false ? '未成立' : '不明';
  const pressure = value => value == null ? null : value > 1600;
  const path = (type, points, read) => ({ type, points, read });
  const item = (x, y, text, ref, read) => ({ x, y, text, ref, read });
  const main = side => {
    const sys = d => d[side];
    const upper = side.toUpperCase();
    const consumer = side === 'a' ? 'Left T/R' : 'S855 · AUTO SLAT';
    return {
      label: `System ${upper} · Pressure Module`,
      nodes: [item(375, 46, `${upper} Reservoir`, '29-10 D2-05', d => `${sys(d).quantity.toFixed(1)}% · ${psi(sys(d).headPsi)} AIR`),
        item(205, 127, 'EDP', '29-10 D2-16', d => `${psi(sys(d).edp.psi)} · 回転 ${on(sys(d).edp.rotation)}`),
        item(545, 127, 'EMDP', '29-10 D2-17', d => `${psi(sys(d).electric.psi)} · 回転 ${on(sys(d).electric.rotation)}`),
        item(205, 207, 'Pressure filter + LP', '29-10 F2-10', d => `${psi(sys(d).edp.monitorPsi)} · LOW ${on(d.lamps[sys(d).edp.id + 'Low'])}`),
        item(545, 207, 'Pressure filter + LP', '29-10 F2-10', d => `${psi(sys(d).electric.monitorPsi)} · LOW ${on(d.lamps[sys(d).electric.id + 'Low'])}`),
        item(205, 293, '▼ EDP Check Valve', '29-10 F2-10', d => `${psi(sys(d).edp.psi)} → ${psi(sys(d).psi)}`),
        item(545, 293, '▼ EMDP Check Valve', '29-10 F2-10', d => `${psi(sys(d).electric.psi)} → ${psi(sys(d).psi)}`),
        item(100, 366, 'Ground Service', '29-10 D2-20', d => psi(sys(d).cart)),
        item(375, 366, `${upper} System Press XMTR`, '29-30 D4-04', d => psi(d.sys[side].psi)),
        item(660, 366, 'Relief → Return', '29-10 F2-10', d => on(sys(d).relief)),
        item(100, 250, consumer, side === 'a' ? '29-10 F2-10 · 78-34 D4-13' : '29-25 D3-17 · F3-17', d =>
          side === 'a' ? psi(d.users.leftTr.normalPsi) : `${psi(sys(d).edp.psi)} · ${on(d.ptu.s855Low)}`),
        item(675, 54, 'Case Drain / HX', '29-10 D2-08 · F2-10', d => `EDP ${on(sys(d).edp.caseDrain)} · EMDP ${on(sys(d).electric.caseDrain)}`)],
      paths: [path('supply', 'M375 46V86', d => sys(d).edp.fluid||sys(d).electric.fluid),
        path('supply', 'M375 86H205V127', d => sys(d).edp.fluid), path('supply', 'M375 86H545V127', d => sys(d).electric.fluid),
        path('pressure', 'M205 127V293H375V366', d => pressure(sys(d).edp.psi)),
        path('pressure', 'M545 127V293H375', d => pressure(sys(d).electric.psi)),
        path(side === 'a' ? 'pressure' : 'signal', 'M205 242H100V250', d => side === 'a' ? pressure(sys(d).edp.psi) : d.ptu.s855Low),
        path('pressure', 'M100 366H375', d => pressure(sys(d).cart)),
        path('return', 'M375 366H660V54H375', d => sys(d).relief),
        path('return', 'M205 127H65V54H375', d => sys(d).edp.caseDrain),
        path('return', 'M545 127H675V54H375', d => sys(d).electric.caseDrain)]
    };
  };
  const plates = {
    a: main('a'), b: main('b'),
    air: { label: 'Reservoir Pressurization', nodes: [
      item(150, 52, 'ENG 1 / APU Bleed', '29-00 F1-04', (d,s) => `ENG ${on(s.inputs.bleed1)} · APU ${on(s.inputs.apuBleed)}`),
      item(600, 52, 'ENG 2 / Ground Air', '29-00 F1-04', (d,s) => `ENG ${on(s.inputs.bleed2)} · External ${psi(s.inputs.groundAir)}`),
      item(150, 140, 'Filter / Check · A', '29-00 F1-04', d => psi(d.a.headPsi)),
      item(600, 140, 'Filter / Check · B', '29-00 F1-04', d => psi(d.b.headPsi)),
      item(375, 219, 'Balance / Air Gauge', '29-00 D1-04 · F1-04', d => psi(d.a.headPsi)),
      item(150, 298, 'Reservoir A', '29-10 D2-05', d => `${d.a.quantity.toFixed(1)}%`),
      item(600, 298, 'Reservoir B', '29-10 D2-05', d => `${d.b.quantity.toFixed(1)}%`),
      item(375, 369, 'Standby Reservoir', '29-22 F3-08', d => `B液系 ${on(d.standby.balanceOpen)} · ${d.standby.quantity.toFixed(1)}%`)],
    paths: [path('air', 'M150 52V298', d => d.a.headPsi > 0), path('air', 'M600 52V298', d => d.b.headPsi > 0),
      path('air', 'M150 184V219H600V184', d => d.a.headPsi > 0), path('supply', 'M600 298V369H375', d => d.standby.balanceOpen)] },
    ptu: { label: 'PTU · Motor / Pump / R353', nodes: [
      item(130, 65, 'A Pressure Module', '29-25 F3-16', d => psi(d.a.psi)),
      item(130, 144, 'Flow Limiter / Valve', '29-25 F3-16', d => `指令 ${on(d.ptu.command)} · 実位置 ${on(d.ptu.actual)}`),
      item(130, 245, 'Motor · A Oil', '29-25 F3-16', d => on(d.ptu.driven)),
      item(375, 245, 'Pump · B Oil', '29-25 F3-16', d => `${psi(d.ptu.psi)} · A→B 流体 ${d.ptu.fluidTransferGal} gal`),
      item(375, 65, 'B Reservoir Bottom', '29-25 F3-16', d => `供給 ${on(d.ptu.fluid)}`),
      item(620, 65, 'S855 · B EDP', '29-25 F3-17', (d,s) => `${psi(d.b.edp.psi)} · ${s.inputs.boundary}`),
      item(620, 144, 'R353 / R625', '29-25 D3-17 · F3-17', (d,s) => `${Math.round(s.memory.ptuMs)} ms · Hold ${on(s.memory.ptuLatched)} · Inhibit ${on(s.memory.k3)}`),
      item(620, 303, 'Check / Filter → LE', '29-25 F3-16', d => `${psi(d.ptu.psi)} · Main B ${psi(d.b.psi)}`),
      item(130, 365, 'A Return', '29-25 F3-16', d => on(d.ptu.driven)),
      item(375, 365, 'B Return', '29-25 F3-16', d => on(d.ptu.driven && d.ptu.fluid))],
    paths:[path('pressure','M130 65V144',d=>pressure(d.a.psi)),path('pressure','M130 144V245',d=>d.ptu.driven),
      path('shaft','M130 245H375',d=>d.ptu.driven),path('supply','M375 65V245',d=>d.ptu.fluid),
      path('pressure','M375 245V303H620',d=>pressure(d.ptu.psi)),path('return','M130 245V365',d=>d.ptu.driven),
      path('return','M375 245V365',d=>d.ptu.driven&&d.ptu.fluid),path('signal','M620 65V144H130',d=>d.ptu.command)] },
    standby: { label:'Standby · Pump / Valve / K3', nodes:[
      item(150, 57, 'Manual / Auto / FFM', '29-22 F3-09 · F3-12', d => [d.standby.manual,d.automatic,d.standby.ffm].map(on).join(' / ')),
      item(375, 57, 'R643 / Bus 2', '29-22 F3-09', d => `Relay ${on(d.standby.relay)} · Motor ${on(d.standby.rotation)}`),
      item(600, 57, 'Reservoir', '29-22 F3-08', d=>`${d.standby.quantity.toFixed(1)}%`),
      item(375, 148, 'Standby EMDP', '29-22 F3-08', d=>psi(d.standby.psi)),
      item(125, 253, 'Rudder Shutoff', '29-22 F3-10', d=>`指令 ${on(d.standby.rudderCommand)} · 実位置 ${on(d.standby.rudderActual)}`),
      item(375, 253, 'K3 / LE Shutoff / Fuse','29-22 F3-10', (d,s)=>`K3 ${on(s.memory.k3)} · Fuse ${on(d.standby.leOpen)}`),
      item(625, 253, 'Thrust Reverser Shuttle','29-22 F3-08 · 78-34 D4-13',d=>`${d.users.leftTr.source} / ${d.users.rightTr.source}`),
      item(125, 362, 'Standby Rudder', '29-22 F3-08', d=>psi(d.users.rudderStandby.psi)),
      item(375, 362, 'LE / TE Alternate', '27-81 D7-19 · 29-22 F3-10', (d,s)=>`LE ${Math.round(s.memory.slat*100)}% · TE ${d.standby.teMotion}`)],
    paths:[path('signal','M150 57H375V148',d=>d.standby.relay),path('supply','M600 57V148H375',d=>d.standby.gallons>0),
      path('pressure','M375 148V201H125V253 M375 201H625V253 M375 201V253',d=>pressure(d.standby.psi)),
      path('pressure','M125 253V362',d=>d.users.rudderStandby.available),
      path('pressure','M375 253V362',d=>d.standby.leActual&&d.standby.leOpen&&pressure(d.standby.psi)),
      path('return','M375 148V182H722V57H600',d=>d.standby.caseDrain)] }
  };

  function mount(doc) {
    const host = doc.getElementById('hyd-detail');
    const select = doc.getElementById('hyd-plate');
    const result = doc.getElementById('hyd-detail-reading');
    const create = (tag, attributes) => {
      const el = doc.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [attr, val] of Object.entries(attributes)) el.setAttribute(attr, val);
      return el;
    };
    for (const [id, plate] of Object.entries(plates)) select.add(new Option(plate.label, id));
    let active, focus, snapshot, state, strokes, nodes;
    function selectNode(i) {
      focus = i;
      updateDetails();
    }
    function updateDetails() {
      if (!active || !snapshot) return;
      const node = active.nodes[focus];
      nodes.forEach((el,i)=>el.setAttribute('aria-pressed', String(i===focus)));
      result.textContent = `${node.text} ｜ ${node.read(snapshot, state)} ｜ ${node.ref}`;
    }
    function update(s, d) {
      state = s;
      snapshot = d;
      const plate = plates[select.value];
      host.hidden = !plate;
      if (!plate) return;
      if (plate !== active) {
        active=plate;
        focus=0;
        const svg = create('svg', { viewBox:'0 0 750 410', role:'group', 'aria-label':plate.label });
        strokes=plate.paths.map(({type, points})=>create('path',{d:points, class:type}));
        svg.append(...strokes);
        nodes=plate.nodes.map(({x,y,text},i)=>{
          const g=create('g',{transform:`translate(${x} ${y})`,role:'button',tabindex:0,'aria-label':text});
          const label=create('text',{y:4,'text-anchor':'middle'});label.textContent=text;
          const width=Math.max(112,text.length*8+12);
          g.append(create('rect',{x:-width/2,y:-16,width,height:32,rx:3}),label);
          g.onclick=()=>selectNode(i);
          g.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectNode(i);}};
          return g;
        });
        svg.append(...nodes);
        host.querySelector('svg')?.remove();
        host.prepend(svg);
      }
      strokes.forEach((el,i)=>{
        const value=plate.paths[i].read(d,s);
        el.classList.toggle('energized',value===true);
        el.classList.toggle('unknown',value==null);
      });
      updateDetails();
    }
    return update;
  }
  root.HydraulicPlates = { mount };
})(globalThis);
