(function (root) {
  'use strict';
  function mount({ select, profile, read }) {
    const el = document.getElementById('msu-sides');
    const { sides, detents } = root.McduAdirs;
    for (const side of sides) {
      const box = document.createElement('div'); box.className = 'msu-side';
      box.innerHTML = `<h3>IRS ${side}</h3><div class="msu-lamps">${['ALIGN','ON DC','FAULT','DC FAIL'].map(label => `<span class="msu-lamp ${label === 'ALIGN' ? 'align' : ''}" data-lamp="${label}">${label}</span>`).join('')}</div><button class="msu-knob" id="msu-${side}" aria-label="IRS ${side} mode selector" data-no-swipe data-pulled="false"></button><div class="msu-detents">${detents.map(mode=>`<span data-detent="${mode}">${mode}</span>`).join('')}</div>`;
      el.append(box);
      const knob = box.querySelector('button'); let start = null, timer;
      const pull = () => { knob.dataset.pulled = 'true'; };
      const turn = step => { select(side, step, knob.dataset.pulled === 'true'); knob.dataset.pulled = 'false'; update(); };
      knob.onpointerdown = event => { start = event.clientX; knob.setPointerCapture(event.pointerId); timer = setTimeout(pull, 450); };
      knob.onpointerup = event => { clearTimeout(timer); if (start === null) return; const dx = event.clientX-start; start = null; if (Math.abs(dx) > 12) turn(dx > 0 ? 1 : -1); else if (knob.dataset.pulled !== 'true') { const rect = knob.getBoundingClientRect(); turn(event.clientX > rect.left+rect.width/2 ? 1 : -1); } };
      knob.onpointercancel = () => { clearTimeout(timer); start = null; knob.dataset.pulled = 'false'; };
      knob.onkeydown = event => { if (event.key === ' ') { event.preventDefault(); pull(); } else if (['ArrowLeft','ArrowRight'].includes(event.key)) { event.preventDefault(); turn(event.key === 'ArrowRight' ? 1 : -1); } };
    }
    document.getElementById('msu-profile').onchange = event => profile(event.target.value);
    function update() {
      const { units, gps, profile } = read();
      document.getElementById('msu-profile').value = profile;
      for (const [i, side] of sides.entries()) {
        const unit = units[side]; if (!unit) continue;
        const box = el.children[i], knob = box.querySelector('button');
        knob.style.setProperty('--pointer', (-105 + 70 * detents.indexOf(unit.selectedMode)) + 'deg');
        knob.setAttribute('aria-valuetext', unit.selectedMode);
        for (const mark of box.querySelectorAll('[data-detent]')) mark.classList.toggle('active', mark.dataset.detent === unit.selectedMode);
        const lamps = { ALIGN: unit.lamps.align, 'ON DC': unit.lamps.onDc, FAULT: unit.lamps.fault, 'DC FAIL': unit.lamps.dcFail };
        for (const lamp of box.querySelectorAll('[data-lamp]')) { lamp.classList.toggle('on', !!lamps[lamp.dataset.lamp]); lamp.classList.toggle('flash', lamp.dataset.lamp === 'ALIGN' && unit.lamps.flash); }
      }
      document.getElementById('msu-gps').classList.toggle('on', gps);
      document.getElementById('msu-status').textContent = sides.map(side=>`${side} ${units[side]?.actualIrMode} · IR ${units[side]?.irValid?'VALID':'NCD'} · ADR ${units[side]?.adrValid?'VALID':'NCD'} · ${units[side]?.alignmentRemainingSeconds ?? '—'} s · CODE ${units[side]?.maintenanceCodes.join(' ')||'—'}`).join('\n');
    }
    return { update };
  }
  root.McduAdirsPanel = { mount };
})(globalThis);
