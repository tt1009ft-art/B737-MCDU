import { openSession, tabIds } from './session.mjs';
import { mountInstruments } from './instruments.mjs';
import { mountPanelDeck } from './panel-decks.mjs';

const $ = id => document.getElementById(id);
const make = (tag, text, attributes = {}) => {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
};
const button = (label, callback) => {
  const element = make('button', label, { type: 'button' });
  element.onclick = callback;
  return element;
};
const timeLabel = time => {
  const m = Math.floor(time / 60000);
  const s = (time % 60000 / 1000).toFixed(2).padStart(5, '0');
  return String(m).padStart(2, '0') + ':' + s;
};

export async function mount(model) {
  const store = await openSession(model, () => localStorage);
  const channel = 'b737-training-module';
  const standalone = parent === window;
  const relay = type => { if (!standalone) parent.postMessage({ channel, type, id: model.id }, location.origin); };
  let active = standalone;
  let paused = true;
  let last = performance.now(), saveAt = last;
  let observationId = -1;
  const fieldNodes = [];
  const actionNodes = [];
  const measurements = new Map();
  const releaseHandlers = new Set();
  const tabs = [...document.querySelectorAll('[role=tab]')];
  const state = () => store.state;
  const redrawStructure = model.mountStructure?.({
    state,
    update: () => { store.save(); render(); }
  });

  function makeCard(title) {
    const article = make('article', null, { class: 'card' });
    const header = make('div', null, { class: 'card-head' });
    header.append(make('h2', title));
    article.append(header);
    return article;
  }
  function act(id, flag) {
    tick();
    if (model.act(state(), id, flag)) { store.save(); render(); }
  }
  function control(f) {
    if (f.pulse) {
      const el = button(f.label, f.held ? null : () => act(f.id));
      el.dataset.control = f.id;
      actionNodes.push([f, el]);
      if (f.held) {
        const press = () => act(f.id, true);
        const release = () => act(f.id, false);
        releaseHandlers.add(release);
        el.onpointerdown = event => {
          if (event.button !== 0) return;
          el.setPointerCapture(event.pointerId);
          press();
        };
        el.onpointerup = el.onpointercancel = el.onlostpointercapture = el.onblur = release;
        el.onpointermove = event => {
          const b = el.getBoundingClientRect();
          if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) release();
        };
        el.onkeydown = event => {
          if (![' ', 'Enter'].includes(event.key)) return;
          event.preventDefault();
          if (!event.repeat) press();
        };
        el.onkeyup = event => {
          if (![' ', 'Enter'].includes(event.key)) return;
          event.preventDefault();
          release();
        };
        el.onclick = event => { if (event.detail === 0 && !state().held[f.id]) { press(); release(); } };
      }
      return el;
    }
    const el = make(f.options ? 'select' : 'input', null, { name: f.id });
    const label = make('label', f.label);
    label.append(el);
    if (f.options) {
      el.add(new Option('不明', ''));
      for (const v of f.options) el.add(new Option(typeof v === 'boolean' ? v ? 'ON / 有効' : 'OFF / 無効' : v, String(v)));
    } else Object.assign(el, { type: 'number', min: f.min, max: f.max, step: 'any' });
    fieldNodes.push([f, el]);
    return label;
  }

  function fieldValue(field, element) {
    if (element.value === '') return null;
    if (!field.options) return Number(element.value);
    return field.options.find(item => String(item) === element.value);
  }

  for (const g of model.groups) {
    const card = makeCard(g.name);
    const form = make('form', null, { class: 'instrument' });
    const fields = make('div', null, { class: 'fields' });
    const first = fieldNodes.length;
    for (const f of g.controls) fields.append(control(f));
    form.append(fields);
    const here = fieldNodes.slice(first);
    if (here.length) {
      const apply = make('button','適用',{type:'submit'});
      form.append(apply);
      form.onsubmit = event => {
        event.preventDefault();
        tick();
        const changes = Object.fromEntries(here.map(([f, el]) => [f.id, fieldValue(f, el)]).filter(([k,v]) => v !== state().fields[k]));
        if (Object.keys(changes).length && model.apply(state(), changes)) {
          for (const [f, el] of here) el.value = state().fields[f.id] ?? '';
          store.save();
          render();
        }
      };
    }
    card.append(form);
    $('panel-controls').append(card);
  }

  const meters = $('measurement-values');
  const instrumentHost = make('div', null, { class: 'instrument-bank' });
  meters.before(instrumentHost);
  const drawInstruments = mountInstruments(model.id, instrumentHost);
  const faceHost=make('div', null, {class:'panel-decks'});
  $('panel-controls').prepend(faceHost);
  const drawPanelDeck=mountPanelDeck(model.id,faceHost,{
    act,
    state,
    release:callback=>releaseHandlers.add(callback),
    set(field,value) {
      const changes=typeof field==='string'?{[field]:value}:field;
      tick();
      if(!model.apply(state(),changes))return;
      for(const [f,el] of fieldNodes) if(Object.hasOwn(changes,f.id))el.value=state().fields[f.id]??'';
      store.save();
      render();
    }
  });
  for (const { id, name } of model.meters) {
    const row = make('div', null, { class: 'measurement' });
    const value = make('dd', '', { 'data-reading': id });
    row.append(make('dt', name), value);
    meters.append(row);
    measurements.set(id, value);
  }
  const sections = $('lesson-list');
  for (const node of model.nodes) {
    const card = make('article', null, { class: 'lesson' });
    card.append(make('h3', node.name), make('p', node.detail), make('p', node.classification + ' · ' + node.reference, { class: 'evidence' }));
    card.append(button('系統図で確認', () => { selectNode(model.nodes.indexOf(node)); setTab('schematic', true); }));
    sections.append(card);
  }
  $('lesson-intro').textContent = model.intro;
  $('source-notes').textContent = model.references;
  $('exercise-count').textContent = model.exercises.length + ' 演習';

  const { selectNode, updateDiagram } = diagram(model, store, render);
  const picker = $('scenario-select');
  for (const item of model.exercises) picker.add(new Option(item.id + ' · ' + item.name, item.id));
  $('scenario-start').onclick = () => loadExercise(picker.value);
  $('scenario-restart').onclick = () => loadExercise(store.data.scenario);
  $('scenario-exit').onclick = () => {
    suspend();
    store.data.scenario = null;
    store.data.exercise = null;
    $('exercise-result').textContent = '';
    populate();
  };
  $('scenario-check').onclick = () => {
    tick();
    const exercise = model.exercises.find(item => item.id === store.data.scenario);
    if (!exercise) return;
    const passed = exercise.check(state(), model.snapshot(state())) === true;
    if (passed && !store.data.completed.includes(exercise.id)) store.data.completed.push(exercise.id);
    const result = $('exercise-result');
    result.dataset.result = passed ? 'passed' : 'pending';
    result.textContent = passed ? '観察条件を確認しました。' : '判定保留。入力、実位置、教材時刻を確認してください。';
    store.save();
    render();
  };

  function loadExercise(id) {
    const exercise = model.exercises.find(item => item.id === id);
    if (!exercise) return;
    suspend();
    store.data.exercise = model.create(exercise.preset);
    store.data.scenario = id;
    exercise.setup?.(store.state);
    $('exercise-result').textContent = '';
    populate();
  }
  function populate() {
    observationId = -1;
    for (const [f, el] of fieldNodes) el.value = state().fields[f.id] ?? '';
    render();
    store.save();
  }
  function setTab(id, focus = false) {
    if (!tabIds.includes(id)) return;
    release();
    store.data.tab = id;
    for (const el of tabs) {
      const selected = el.getAttribute('aria-controls') === id;
      el.setAttribute('aria-selected', String(selected));
      el.tabIndex = selected ? 0 : -1;
      $(el.getAttribute('aria-controls')).hidden = !selected;
      if (selected && focus) el.focus();
    }
    render();
    store.save();
  }
  tabs.forEach((el, index) => {
    el.onclick = () => setTab(el.getAttribute('aria-controls'));
    el.onkeydown = event => {
      const target = { ArrowLeft: (index + tabs.length - 1) % tabs.length, ArrowRight: (index + 1) % tabs.length,
        Home: 0, End: tabs.length - 1 }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      setTab(tabs[target].getAttribute('aria-controls'), true);
    };
  });

  function render() {
    const s = state();
    const d = model.snapshot(s);
    $('clock').textContent = timeLabel(s.time);
    $('pause').textContent = paused ? '開始／再開' : '一時停止';
    $('checkpoint').textContent = [store.data.scenario || '自由学習', store.status].filter(Boolean).join(' · ');
    if (store.data.tab === 'panel') { drawInstruments(s, d); drawPanelDeck(s,d); }
    for (const [id, value] of measurements) {
      const content = d[id] ?? '—';
      if (value.textContent !== String(content)) value.textContent = content;
      value.dataset.lamp = content === '点灯' || content === '点滅' || content === 'AMBER' ? 'ON' : '';
    }
    for (const [f, el] of actionNodes) if (f.held) el.setAttribute('aria-pressed', String(Boolean(s.held[f.id])));
    if (store.data.tab === 'schematic') updateDiagram(s, d);
    if (store.data.tab === 'structure') redrawStructure?.(s,d);
    const exercise = model.exercises.find(item => item.id === store.data.scenario);
    $('exercise-name').textContent = exercise ? exercise.id + ' · ' + exercise.name : '自由学習';
    $('exercise-task').textContent = exercise ? exercise.task : '演習を選ぶと専用の初期条件を読み込みます。';
    $('exercise-detail').textContent = exercise?.detail ?? '';
    $('exercise-progress').textContent = '観察確認 ' + store.data.completed.length + ' / ' + model.exercises.length;
    for (const id of ['scenario-check', 'scenario-restart', 'scenario-exit']) $(id).hidden = !exercise;
    if (observationId !== s.revision && store.data.tab === 'panel') {
      observationId = s.revision;
      $('journal').replaceChildren(...s.journal.slice(0,8).map(row => make('li', timeLabel(row.time) + '　' + row.label)));
    }
  }
  function release() { for (const fn of releaseHandlers) fn(); }
  function suspend() {
    paused = true;
    release();
    store.save();
  }
  function tick() {
    const now = performance.now();
    const dt = Math.min(200, Math.max(0, Math.floor(now - last)));
    if (dt === 0) return;
    last = now;
    if (paused || !active || document.hidden) return;
    model.advance(state(), dt);
    if (now - saveAt >= 1000) { store.save(); saveAt = now; }
  }
  function step(ms) {
    if (!paused || !active || document.hidden) return;
    model.advance(state(), ms);
    store.save();
    render();
  }
  $('pause').onclick = () => { tick(); paused = !paused; last = performance.now(); store.save(); render(); };
  $('step100').onclick = () => step(100);
  $('step1000').onclick = () => step(1000);
  $('step-value').onsubmit = event => {
    event.preventDefault();
    const ms = Number($('step-ms').value);
    if (Number.isInteger(ms) && ms >= 1 && ms <= 1800000) step(ms);
  };
  $('reset-module').onclick = () => $('reset-confirm').showModal();
  if ($('reload-module')) $('reload-module').onclick = async () => {
    suspend();
    await store.save();
    location.reload();
  };
  $('reset-accept').onclick = () => {
    suspend();
    store.reset();
    setTab('overview');
    $('exercise-result').textContent = '';
    populate();
  };

  if (!standalone) {
    $('training-return').onclick = async event => {
      event.preventDefault();
      suspend();
      await store.save();
      relay('request-menu');
    };
    window.addEventListener('message', event => {
      if (event.source !== parent || event.origin !== location.origin || event.data?.channel !== channel || event.data.id !== model.id) return;
      if (event.data.type === 'deactivate') { active = false; suspend(); }
      if (event.data.type === 'activate') {
        active = true;
        last = performance.now();
        $('module-title').focus({ preventScroll: true });
        render();
      }
    });
  }
  window.addEventListener('blur', release);
  window.addEventListener('pagehide', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); last = performance.now(); render(); });
  setInterval(() => { if (active && !document.hidden) { tick(); render(); } }, 100);
  setTab(store.data.tab);
  populate();
  relay('ready');
}

function diagram(model, store, render) {
  const ns = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs) => {
    const el = document.createElementNS(ns, tag);
    for (const [k,v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  };
  const pane = $('diagram');
  const maxRows = Math.ceil(model.nodes.length / 3);
  const svg = svgEl('svg', { role:'group', 'aria-label':'系統・構成図' });
  const top = model.airframe ? 200 : 14;
  svg.setAttribute('viewBox', '0 0 810 ' + (top + 80 * maxRows));
  let outline, winglets, airframeTitle;
  const sideView='M65 102Q97 78 166 77H627L681 32H707L692 82L744 91L755 98L711 105L685 112H479L414 165H372L394 113H175Q103 116 65 102Z';
  const topView='M62 101Q120 86 189 91H635L691 63H725L709 98L756 104L709 110L725 144H691L635 117H189Q120 124 62 101Z M337 92L478 32H507L447 95M337 115L478 175H507L447 112';
  if (model.airframe) {
    outline = svgEl('path', { class:'section-fill', d:sideView });
    winglets = svgEl('path', {class:'section-fill', 'data-winglet':'', d:'M372 165L365 144L374 147L392 165Z'});
    airframeTitle = svgEl('text', { x:405, y:26, 'text-anchor':'middle' });
    svg.append(outline,winglets,airframeTitle);
    for (const [label, index, x, y] of [['座標',1,92,105],['胴体',8,228,98],['翼',12,401,148],['Engine / Pylon',9,492,118],['Door',3,570,98],['尾翼',10,683,63]]) {
      const region = svgEl('g', { transform:'translate('+x+' '+y+')', role:'button', tabindex:'0', 'aria-label':label });
      region.append(svgEl('circle', { cx:0,cy:0,r:9,class:'hotspot' }));
      const text=svgEl('text', { x:0,y:-15,'text-anchor':'middle' });
      text.textContent=label;
      region.append(text);
      region.onclick=()=>selectNode(index);
      region.onkeydown=event=>{ if (event.key==='Enter'||event.key===' ') { event.preventDefault(); selectNode(index); } };
      svg.append(region);
    }
  }
  const positions = model.nodes.map((_,i) => [145 + i % 3 * 260, top + 30 + Math.floor(i / 3) * 80]);
  const wires = (model.routes ?? []).map(([i,j,kind,enabled]) => {
    const [x,y] = positions[i], [tx,ty] = positions[j];
    const d = y === ty ? 'M' + x + ' ' + y + 'H' + tx : 'M' + x + ' ' + y + 'V' + (y+ty)/2 + 'H' + tx + 'V' + ty;
    const el = svgEl('path', { d, class: 'wire ' + (kind ?? '') });
    svg.append(el);
    return [el, enabled];
  });
  const picker = $('observe');
  const items = model.nodes.map((node,i) => {
    const [x,y] = positions[i];
    const g = svgEl('g', { transform:'translate('+x+' '+y+')', role:'button', tabindex:'0', 'aria-label':node.name, 'aria-pressed':'false' });
    g.append(svgEl('rect', { x:-104,y:-22,width:208,height:44,rx:4 }));
    const text = svgEl('text', {x:0,y:4,'text-anchor':'middle'});
    text.textContent = node.name;
    g.append(text);
    svg.append(g);
    g.onclick = () => selectNode(i);
    g.onkeydown = event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectNode(i); }
    };
    picker.add(new Option(node.name, String(i)));
    return g;
  });
  pane.append(svg);
  picker.onchange = () => selectNode(Number(picker.value));
  $('zoom').onclick = event => {
    const enlarged = pane.classList.toggle('zoomed');
    event.target.setAttribute('aria-pressed', String(enlarged));
    event.target.textContent = enlarged ? '全体' : '拡大';
  };
  function selectNode(i) { store.data.node = i; store.save(); render(); }
  function updateDiagram(s,d) {
    const i = store.data.node;
    const node = model.nodes[i];
    picker.value = i;
    for (const [j,element] of items.entries()) element.setAttribute('aria-pressed', String(i === j));
    for (const [element,predicate] of wires) element.classList.toggle('live', predicate?.(s,d) === true);
    if (outline) {
      const plan=['TOP','BOTTOM'].includes(s.fields.view);
      const section=s.fields.view==='SECTION';
      const right=s.fields.view==='RIGHT';
      outline.setAttribute('d',section?'M455 98A50 50 0 1 0 355 98A50 50 0 1 0 455 98Z M357 101H453 M373 120H437':plan?topView:sideView);
      const transform=right?'translate(810) scale(-1 1)':'';
      outline.setAttribute('transform',transform);
      winglets.setAttribute('transform',transform);
      winglets.setAttribute('visibility',s.fields.shape==='737-800W'&&!section?'visible':'hidden');
      winglets.setAttribute('d',plan?'M478 32L483 24H507V32Z M478 175L483 183H507V175Z':'M372 165L365 144L374 147L392 165Z');
      airframeTitle.textContent=`${s.fields.shape} · ${s.fields.view} · ${d.wingspan} · 模式図`;
      for(const point of svg.querySelectorAll('g:has(.hotspot)')) point.setAttribute('visibility',plan||section||right?'hidden':'visible');
    }
    $('observation-name').textContent = node.name;
    $('observation-description').textContent = node.detail;
    $('observation-value').textContent = node.read?.(s,d) ?? '';
    $('observation-ref').textContent = node.classification + ' · ' + node.reference;
  }
  return { selectNode, updateDiagram };
}
