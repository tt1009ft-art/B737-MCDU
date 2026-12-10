'use strict';
// Integration contract. The operator supplies a separately authorized provider.
// This module never contacts an actual aircraft/ATC network. No deployment or credentials are bundled.
const model = require('../../systems/atis/provider');
function create(provider, { approved = false, allowedAirports = [], clock = Date.now } = {}) {
  if (!approved || typeof provider?.getLatest !== 'function') throw Error('Authorized provider required');
  const state = model.initial();
  const allowed = new Set(allowedAirports.filter(model.validAirport));
  async function update(airports) {
    const targets = [...new Set(airports)].filter(id => allowed.has(id));
    const records = [];
    for (const id of targets) for (const type of ['ARRIVAL','DEPARTURE']) {
      const record = await provider.getLatest(id,type);
      if(record) records.push(record);
    }
    model.merge(state,records,clock()); return records.length;
  }
  function read(airports) {
    return {records:state.records.filter(r=>allowed.has(r.airportIcao)&&airports.includes(r.airportIcao)),retrievedAtUtc:state.lastSuccess};
  }
  return {update,read};
}
module.exports={create};
