(function (root) {
  'use strict';

  const copy = value => JSON.parse(JSON.stringify(value));
  const route = db => db.draft || db.active || db.initial;
  const pending = db => !!db.draft || Object.keys(db.pending).length > 0;
  const transactionTypes = Object.freeze({
    ROUTE_ACTIVATION: 'route', ROUTE_MODIFICATION: 'route', DIRECT_TO: null,
    PROCEDURE_CHANGE: 'route', HOLD_MODIFICATION: null, OFFSET_MODIFICATION: 'offset',
    POSITION_SHIFT: 'posShift', PERFORMANCE_MODIFICATION: null, ALTERNATE_DESTINATION: 'alternate'
  });

  function transactionList(db) {
    const types = [];
    if (db.draft) {
      const original = db.active || db.initial;
      types.push(db.active ? 'ROUTE_MODIFICATION' : 'ROUTE_ACTIVATION');
      if (['rwy', 'arrRwy', 'sid', 'star', 'app'].some(key => db.draft[key] !== original[key])) {
        types.push('PROCEDURE_CHANGE');
      }
    }
    for (const [type, key] of Object.entries(transactionTypes)) {
      if (key && key !== 'route' && Object.hasOwn(db.pending, key)) types.push(type);
    }
    return types;
  }

  function edit(db, field, value, deleting) {
    const current = route(db);
    const { obj, key } = field;
    if (obj === 'leg' && (key > current.legs.length || deleting && key === current.legs.length)) return false;
    if ((obj === 'constraint' || obj === 'via') &&
        (!current.legs[key] || current.legs[key].kind === 'discontinuity')) return false;
    if (db.active && !db.draft) db.draft = copy(db.active);
    const target = route(db);
    if (obj === 'route') target[key] = deleting ? '' : value;
    else if (obj === 'constraint') target.legs[key].constraint = deleting ? '' : value;
    else if (obj === 'via') target.legs[key].via = deleting ? 'DIRECT' : value;
    else if (deleting) target.legs.splice(key, 1);
    else if (value === 'DISCO') target.legs[key] = { name: 'DISCO', kind: 'discontinuity' };
    else {
      const existing = target.legs[key]?.kind === 'discontinuity' ? null : target.legs[key];
      target.legs[key] = { via: 'DIRECT', constraint: '', ...existing, name: value };
    }
    return true;
  }

  function validateRoute(value) {
    return value.origin && value.dest ? '' : 'ENTER ORIGIN/DEST';
  }

  function activate(db) {
    const value = route(db);
    const error = validateRoute(value);
    if (!error) db.draft = copy(value);
    return error;
  }

  function stage(db, key, value) {
    db.pending[key] = value;
  }

  function erase(db) {
    db.draft = null;
    db.pending = {};
  }

  function commit(db, { position, validate, apply }) {
    const modified = db.draft;
    const error = (modified ? validateRoute(modified) : '') || validate(db.pending);
    if (error) return error;

    if (modified) {
      const names = r => [r.origin, ...r.legs.map(leg => leg.name), r.dest].join('/');
      if (!db.active || names(modified) !== names(db.active)) {
        db.sim.sequence = 0;
        modified.navReference = position;
      }
      db.active = copy(modified);
    }
    apply(db.pending);
    erase(db);
    return '';
  }

  function sequence(db, resolved, automatic = false) {
    const next = resolved?.waypoints[db.sim.sequence];
    if (!next) return 'NO ACTIVE LEG';
    if (!next.point) return next.kind === 'discontinuity' ? 'ROUTE DISCONTINUITY' : 'WAYPOINT NOT IN DB';
    if (automatic && resolved.waypoints[db.sim.sequence + 1]?.kind === 'discontinuity') {
      db.sim.sequence++;
      return 'ROUTE DISCONTINUITY';
    }
    db.sim.sequence++;
    return '';
  }

  const api = { route, pending, edit, activate, stage, erase, commit, sequence, transactionTypes, transactionList };
  if (typeof module === 'object') module.exports = api;
  else root.McduFlightPlan = api;
})(globalThis);
