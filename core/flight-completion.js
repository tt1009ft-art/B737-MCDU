(function (root) {
  'use strict';

  const approach = typeof module === 'object' ? require('../performance/approach') : root.McduApproach;

  function complete(db, utc) {
    db.lastFlight = { flightNumber: db.active?.flt ?? db.initial.flt ?? null, completedAtUtc: utc,
      waypointHistory: db.waypointHistory.slice(), origin: db.active?.origin ?? db.initial.origin ?? null,
      destination: db.active?.dest ?? db.initial.dest ?? null };
    for (const route of [db.initial, db.active, db.draft].filter(Boolean)) delete route.flt;
    db.approach.completedRunway = approach.runwayKey(db.active);
    db.navLayers.temporary = [];
    db.waypointHistory = [];
  }

  const api = { complete };
  if (typeof module === 'object') module.exports = api;
  else root.McduFlightCompletion = api;
})(globalThis);
