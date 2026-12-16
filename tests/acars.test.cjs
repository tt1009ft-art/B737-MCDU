const assert = require('node:assert/strict');
const test = require('node:test');
const link = require('../systems/acars/datalink');
const acars = require('../systems/acars');
const aoc = require('../systems/acars/aoc');
const subsystem = require('../core/subsystem-manager');
const { maps, variants } = require('../display/pages/acars');

test('communication media, failures and queue capacity are independent', () => {
  const state = link.initial();
  assert.deepEqual(link.link(state), { media: 'VHF', status: 'VHF COMM', inhibit: '' });
  state.training.vhfState = 'AOA COMM';
  assert.equal(link.vhfStatus(state), 'AOA COMM');
  state.training.vhfState = 'VDL SCAN';
  assert.equal(link.inhibit(state), 'NO COMM');
  state.config.satcom = true;
  assert.equal(link.link(state).status, 'SAT COMM');
  state.training.voice = true;
  state.training.sat = false;
  assert.equal(link.link(state).status, 'VOX MODE');
  assert.equal(link.inactive(state, 0, 'cdu'), 'VOICE MODE');
  state.training.voice = false;
  state.training.vhfState = 'VDL LINK';
  state.training.full = true;
  assert.equal(link.send(state, 'FREE TEXT', {}, 0), 'FULL');
  assert.equal(link.inhibit(state, false), 'FAIL');
  state.training.full = false;
  for (let i = 0; i < 20; i++) assert.equal(link.send(state, 'FREE TEXT', {}, i), '');
  assert.equal(link.send(state, 'FREE TEXT', {}, 21), 'FULL');
});

test('queued, transmitting, ground acknowledgment, reply and crew acknowledgment are independent', () => {
  const state = link.initial();
  state.training.delay = 1000;
  link.send(state, 'FREE TEXT', { lines: ['TEST'], replyAck: true }, 1000, { utc: 42000, ack: true });
  const tx = state.tx[0];
  assert.equal(tx.status, 'QUEUED');
  link.tick(state, 1300, 42100);
  assert.equal(tx.status, 'TRANSMITTING');
  assert.equal(tx.transmittedAtUtc, 42100);
  link.tick(state, 1650, 42200);
  assert.equal(tx.groundAcknowledged, true);
  assert.equal(state.rx.length, 0);
  link.tick(state, 2000, 42300);
  const reply = state.rx[0];
  assert.equal(tx.status, 'RESPONSE_RECEIVED');
  assert.equal(reply.status, 'CREW_ACTION_REQUIRED');
  assert.equal(reply.crewAcknowledged, false);
  assert.equal(link.top(state).code, 'ACK RQRD/FREE TEXT');
  assert.equal(link.acknowledge(state, reply.id, true, null, 2000, 42300), '');
  assert.equal(reply.crewAcknowledged, true);
  assert.equal(state.tx.length, 2);
  assert.equal(link.acknowledge(state, reply.id, true, null, 2001, 42300), 'SELECT LOG NO');
});

test('initialization and virtual print wait for successful responses', () => {
  const state = link.initial();
  state.training.delay = 500;
  const init = { flight: '0123', day: '10', from: 'RJTT', to: 'RJOO', registration: 'SIM738' };
  link.send(state, 'UTC UPDATE', {}, 0);
  link.send(state, 'INITIALIZE', init, 0);
  assert.equal(state.flight.initialized, undefined);
  assert.equal(state.printer.length, 0);
  link.tick(state, 500, 9999);
  assert.equal(state.flight.updatedUtc, 9999);
  assert.equal(state.flight.from, 'RJTT');
  assert.equal(state.flight.initialized, true);
  assert.equal(state.printer[0].status, 'PRINTING');
  assert.equal(link.inactive(state, 500, 'cdu'), 'UTC UPDATED');
  link.tick(state, 1500, 10999);
  assert.equal(state.printer[0].status, 'COMPLETED');
  assert.equal(state.rx[1].printed, true);
  state.training.invalid = true;
  link.send(state, 'INITIALIZE', init, 2000);
  link.tick(state, 2500, 12000);
  assert.equal(state.tx.at(-1).status, 'FAILED');
  assert.equal(state.rx.length, 2);
  state.training.printerFail = true;
  link.print(state, state.rx[1], 2501);
  assert.equal(state.printer.at(-1).status, 'FAILED');
  assert.equal(link.link(state).status, 'VHF COMM');
});

test('scheduled METAR and ATIS updates stop explicitly; ATIS tracks individual pages', () => {
  const state = link.initial();
  state.training.delay = 600;
  link.send(state, 'WEATHER', { types: ['METAR'], stations: ['RJTT'], update: 'START' }, 0);
  link.tick(state, 600, 600);
  assert.equal(state.wx.status, 'IN_PROG');
  link.tick(state, 120600, 120600);
  assert.equal(state.tx.at(-1).automatic, true);
  link.send(state, 'WEATHER', { ...state.wx.payload, update: 'CANCEL' }, 121000);
  link.tick(state, 121600, 121600);
  assert.equal(state.wx.status, 'OFF');
  link.send(state, 'ATIS', { station: 'RJTT', service: 'ARRIVAL ATIS', mode: 'START AUTO-UPDATES' },
    122000, { category: 'ATS' });
  link.tick(state, 122600, 122600);
  const atis = state.rx.at(-1);
  assert.equal(atis.atis, true);
  assert.equal(atis.category, 'ATS');
  const pages = link.chunks(atis);
  assert.ok(pages.length > 1);
  assert.ok(pages.flat().every(line => line.length <= 24));
  assert.equal(link.readPage(atis, 0), true);
  assert.equal(link.readPage(atis, 0), false);
  assert.notEqual(atis.pagesSeen.length, pages.length);
  for (let page = 1; page < pages.length; page++) link.readPage(atis, page);
  assert.equal(atis.pagesSeen.length, pages.length);
  link.send(state, 'ATIS', { station: 'RJTT', service: 'ARRIVAL ATIS', mode: 'STOP AUTO-UPDATES' }, 123000);
  link.tick(state, 123600, 123600);
  assert.equal(state.atis, null);
});

test('OOOI respects four independent events and crosses UTC midnight without negative times', () => {
  const state = link.initial();
  const day = Date.UTC(2026, 11, 10, 23, 30);
  assert.equal(link.record(state, 'OFF', day), false);
  assert.equal(link.record(state, 'OUT', day), true);
  assert.deepEqual(link.times(state), { block: null, flight: null });
  assert.equal(link.record(state, 'OFF', day + 1200000), true);
  const landing = link.timeEntry('005', day + 1200000, true);
  assert.equal(new Date(landing).toISOString(), '2026-12-11T00:05:00.000Z');
  assert.equal(link.record(state, 'ON', landing), true);
  assert.deepEqual(link.times(state), { block: null, flight: 15 });
  assert.equal(link.record(state, 'IN', landing - 1), false);
  assert.equal(link.record(state, 'IN', landing + 300000), true);
  assert.deepEqual(link.times(state), { block: 40, flight: 15 });
  assert.equal(link.timeEntry('2359.5', day), null);
  assert.equal(link.timeEntry('2460', day), null);
});

test('advisory priority retains ordered messages, and subsystem hold preserves former inputs', () => {
  const state = link.initial();
  link.active(state, 'MESSAGE RECEIVED', 'RCVD MESSAGE', 'first');
  link.active(state, 'ATIS', 'ATS ATIS REVIEW', 'next');
  link.active(state, 'ATIS', 'ATS ATIS REVIEW', 'later');
  assert.equal(link.top(state).id, 'next');
  link.advisory(state, 'SELECT MSG ADDRESS', 1000, 'cdu2');
  link.advisory(state, 'UTC UPDATED', 0);
  assert.equal(link.inactive(state, 1500, 'cdu2'), 'UTC UPDATED');
  assert.equal(link.inactive(state, 10001, 'cdu'), '');
  assert.equal(link.inactive(state, 10001, 'cdu2'), 'SELECT MSG ADDRESS');
  const mode = subsystem.initial();
  subsystem.select(mode, 'FMC');
  subsystem.select(mode, 'ACARS', { page: 'LEGS', input: 'KJ' });
  assert.equal(subsystem.status(mode, 'FMC'), '<HLD>');
  assert.equal(subsystem.status(mode, 'ACARS', true), '<REQ>');
  assert.deepEqual(subsystem.select(mode, 'FMC'), { page: 'LEGS', input: 'KJ' });
  assert.ok(maps['ACARS TECHNICAL']);
  assert.equal(variants['AOC JAL#3'][5][1], 'ADVISORY');
});

test('FMC uplinks reject duplicates, discontinuities and unverified procedure records', () => {
  const resolved = { origin: { airportRef: 1 }, destination: { airportRef: 2, icao: 'RJOO' }, waypoints: [{ point: {} }] };
  const db = { resolveRoute: () => resolved, indexAirway: () => [], catalog: { sid: { 1: [['VALID']] } } };
  const route = { origin: 'RJTT', dest: 'RJOO', legs: ['RJBB'] };
  assert.equal(acars.routeUplink({ ...route, sid: 'VALID' }, db, {}, {}).sid, 'VALID');
  assert.equal(acars.routeUplink({ ...route, sid: 'INVALID' }, db, {}, {}), null);
  assert.equal(acars.routeUplink({ ...route, legs: ['RJBB', 'RJBB'] }, db, {}, {}), null);
  assert.equal(acars.routeUplink({ ...route, legs: ['DISCO'] }, db, {}, {}), null);
});

test('company free text preserves the 21-line draft and requires an address and text', () => {
  const unit = link.initial();
  const ui = aoc.initial();
  const ctx = { linkState: unit, session: ui, utc: 0, now: 0, powered: true, flight: {} };
  assert.equal(aoc.packet(ctx, 'FREE TEXT'), 'SELECT MSG ADDRESS');
  ui.address = 'OPS';
  assert.equal(aoc.packet(ctx, 'FREE TEXT'), 'ENTER FREE TEXT');
  for (let i = 0; i < 21; i++) assert.equal(aoc.write(ctx, 'text-' + i, 'A'.repeat(24), false), true);
  assert.equal(aoc.write(ctx, 'text-20', 'B'.repeat(25), false), 'INVALID ENTRY');
  assert.equal(aoc.write(ctx, 'text-21', 'EXTRA', false), 'INVALID ENTRY');
  const payload = aoc.packet(ctx, 'FREE TEXT');
  assert.equal(payload.lines.length, 21);
  assert.equal(payload.lines.join('').length, 504);
  assert.ok(payload.lines[20].startsWith('A'));
  link.send(unit, 'FREE TEXT', payload, 0);
  ui.lines[20] = 'UPDATED DRAFT';
  assert.equal(unit.tx[0].payload.lines[20], 'A'.repeat(24));
  assert.equal(aoc.validate('initUtc', '2300.1'), false);
});

test('NOTAM identifiers are mutually exclusive and initialization normalizes IATA without changing the FMC context', () => {
  const ui = aoc.initial();
  const flight = { flight: '1223', from: 'KSFO', to: 'KJFK', route: { legs: [] } };
  const ctx = { linkState: link.initial(), session: ui, utc: 0, flight,
    airport: input => ({ HND: { icao: 'RJTT' }, RJOO: { icao: 'RJOO' } })[input] };
  assert.equal(aoc.packet(ctx, 'NOTAM'), 'ENTER STA/FIR');
  assert.equal(aoc.write(ctx, 'notamSta', 'RJOO', false), true);
  assert.equal(aoc.write(ctx, 'fir', 'RJJJ', false), true);
  assert.equal(aoc.packet(ctx, 'NOTAM').station, '');
  assert.equal(aoc.write(ctx, 'initFrom', 'HND', false), true);
  const data = aoc.packet(ctx, 'INITIALIZE');
  assert.equal(data.from, 'RJTT');
  assert.equal(ctx.flight.from, 'KSFO');
  assert.equal(aoc.validate('fir', '12345678'), false);
});

test('a non-MOD review resumes only after 30 uninterrupted seconds without changing the payload', () => {
  const state = acars.initial();
  acars.request(state, 'supplemental', true);
  acars.receive(state, 'supplemental', { records: ['training fixture'] });
  acars.review(state, 'supplemental');
  assert.equal(acars.interruptReview(state, 'supplemental', 1000), true);
  assert.equal(state.supplemental.status, 'UPLINK_RECEIVED');
  assert.equal(acars.resumeReview(state, 'supplemental', 30999), false);
  acars.deferReview(state, 'supplemental', 30000);
  assert.equal(acars.resumeReview(state, 'supplemental', 31000), false);
  assert.equal(acars.resumeReview(state, 'supplemental', 60000), true);
  assert.equal(state.supplemental.status, 'REVIEW_PENDING');
  assert.deepEqual(state.supplemental.payload, { records: ['training fixture'] });
});

test('lower-priority ACARS transient advisory remains visible after higher priority expires',()=>{const state=link.initial();link.advisory(state,'UTC UPDATED',0);link.advisory(state,'SELECT LOG NO',500,'cdu');assert.equal(link.inactive(state,9999,'cdu'),'UTC UPDATED');assert.equal(link.inactive(state,11000,'cdu'),'SELECT LOG NO');assert.equal(link.inactive(state,12000,'cdu'),'');});
