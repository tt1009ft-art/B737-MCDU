export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const and = (...v) => v.includes(false) ? false : v.includes(null) ? null : true;
export const or = (...v) => v.includes(true) ? true : v.includes(null) ? null : false;
export const not = v => v === null ? null : !v;
export const compare = (v, test) => v === null ? null : test(v);
export const sw = (id, label, initial = false) => ({ id, label, initial, options: [false, true] });
export const sel = (id, label, initial, options) => ({ id, label, initial, options });
export const num = (id, label, initial, min, max) => ({ id, label, initial, min, max });
export const push = (id, label, held = false) => ({ id, label, pulse: true, held });
export const group = (name, ...controls) => ({ name, controls });
export const exercise = (id, name, preset, task, check, detail = '') => ({ id, name, preset, task, check, detail });
export const observation = (name, detail, reference, read, classification = 'DOCUMENTED') => ({ name, detail, reference, read, classification });
export const route = (...segments) => segments;
export const status = value => value === null ? '不明' : value ? '成立' : '未成立';
export const reading = (value, unit) => Number.isFinite(value) ? Number(value.toFixed(2)) + ' ' + unit : '—';
export function changeToward(value, target, maxChange) {
  const remaining = target - value;
  return Math.abs(remaining) <= maxChange + 1e-9 ? target : value + Math.sign(remaining) * maxChange;
}
export function timer(previous, condition, dt, limit = Infinity) {
  return condition === true ? Math.min(limit, previous + dt) : 0;
}

export function defineModel(spec) {
  const fields = new Map(spec.groups.flatMap(g => g.controls).filter(f => !f.pulse).map(f => [f.id, f]));
  const actions = new Map(spec.groups.flatMap(g => g.controls).filter(f => f.pulse).map(f => [f.id, f]));
  function validInput(f, value) {
    if (value === null) return true;
    if (f.options) return f.options.includes(value);
    return Number.isFinite(value) && value >= f.min && value <= f.max;
  }
  function create(preset = {}) {
    const state = { time: 0, revision: 0, fields: Object.fromEntries([...fields.values()].map(f => [f.id, f.initial])),
      memory: spec.memory(), held: {}, journal: [] };
    if (Object.keys(preset).length) apply(state, preset);
    else spec.step(state, 0);
    return state;
  }
  function apply(state, values) {
    const entries = Object.entries(values);
    if (!entries.every(([id, value]) => fields.has(id) && validInput(fields.get(id), value))) return false;
    Object.assign(state.fields, values);
    spec.step(state, 0);
    state.revision += 1;
    record(state, entries.map(([id, value]) => fields.get(id).label + ' ' + (value ?? '不明')).join(' / '));
    return true;
  }
  function act(state, id, pressed = true) {
    const action = actions.get(id);
    if (!action) return false;
    if (action.held) {
      if (Boolean(state.held[id]) === pressed) return false;
      if (pressed) state.held[id] = true; else delete state.held[id];
    } else if (!pressed) return false;
    spec.act?.(state, id, pressed);
    spec.step(state, 0);
    state.revision += 1;
    if (!action.transient) record(state, action.label + (action.held && !pressed ? ' 解放' : ''));
    return true;
  }
  function advance(state, ms) {
    if (!(ms > 0) || !Number.isFinite(ms)) return;
    let remaining = ms;
    while (remaining > 0) {
      const dt = Math.min(remaining, spec.quantum ?? 10);
      state.time += dt;
      spec.step(state, dt);
      remaining -= dt;
    }
    state.revision += 1;
  }
  function record(state, label) {
    if (label) state.journal = [{ time: state.time, label }, ...state.journal].slice(0, 32);
  }
  function validState(candidate) {
    if (!(candidate && Number.isFinite(candidate.time) && candidate.time >= 0 &&
      Number.isInteger(candidate.revision) && candidate.revision >= 0 && Array.isArray(candidate.journal) &&
      candidate.fields && candidate.memory)) return false;
    return [...fields].every(([id, f]) => validInput(f, candidate.fields[id])) &&
      shape(candidate.memory, spec.memory()) &&
      (spec.validateState?.(candidate) ?? true) &&
      candidate.journal.every(e => e && Number.isFinite(e.time) && typeof e.label === 'string');
  }
  return { ...spec, create, apply, act, advance, validState, actions };
}

function shape(value, example) {
  if (value === null && ['boolean','number','string'].includes(typeof example)) return true;
  if (example === null) return value === null || ['string','number','boolean'].includes(typeof value);
  if (typeof example === 'number') return Number.isFinite(value);
  if (Array.isArray(example)) return Array.isArray(value) && (!example.length || value.length === example.length &&
    example.every((x,i) => shape(value[i], x)));
  if (typeof example === 'object') return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(example).every(k => shape(value[k], example[k]));
  return typeof value === typeof example;
}
