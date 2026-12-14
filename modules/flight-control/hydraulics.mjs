import { and, or, not, compare, timer } from '../training-kit/model.mjs';

export const atLeast = (value, limit) => compare(value, reading => reading >= limit);
export const atMost = (value, limit) => compare(value, reading => reading <= limit);
export const is = (value, setting) => compare(value, reading => reading === setting);

const pressure = (available, psi) => available === true ? psi : available === false ? 0 : null;

function actuator(previous, command, power, fault) {
  if (fault === 'STUCK OPEN') return true;
  if (fault === 'STUCK CLOSED') return false;
  if (power === false) return previous;
  if (fault === null || power === null) return null;
  return command;
}

function lowPressure(psi, last) {
  if (psi === null) return null;
  if (psi <= 1300) return true;
  if (psi >= 1600) return false;
  return last;
}

export function updateHydraulics({fields:f,memory:m}, dt) {
  const air = or(f.sys1Air, f.sys2Air, not(f.ground));
  const command = [is(f.fltA,'ON'), is(f.fltB,'ON')];
  m.flightValves = [f.fltValveA,f.fltValveB].map((fault,i) =>
    actuator(m.flightValves[i],command[i],f.flightValvePower,fault));
  m.spoilerValves = [f.spoilerValveA,f.spoilerValveB].map((fault,i) =>
    actuator(m.spoilerValves[i],[f.spoilerA,f.spoilerB][i],f.flightValvePower,fault));

  const main = [pressure(f.supplyA,f.hydA), pressure(f.supplyB,f.hydB)];
  const downstream = main.map((psi,i)=>pressure(m.flightValves[i],psi));
  downstream.forEach((psi,i)=>{
    const contact = lowPressure(psi,m.lowSwitch[i]);
    if (contact !== null) m.lowSwitch[i] = contact;
  });
  const low = downstream.map((psi,i)=>lowPressure(psi,m.lowSwitch[i]));
  const flight = downstream.map(psi=>atLeast(psi,1600));
  const spoilers = main.map((psi,i)=>and(atLeast(psi,1600),m.spoilerValves[i]));

  const notUp = compare(m.te, x=>x>0);
  const autoLow = and(or(...command),not(f.alt),notUp,or(air,atLeast(f.wheel,60)),or(...low));
  m.ffmMs = timer(m.ffmMs,and(or(...command),atLeast(f.ffmDelta,3600)),dt,5000);
  if (m.ffmMs >= 5000) m.ffmLatched = true;
  const autoRudder = or(autoLow,m.ffmLatched);
  const manual = [is(f.fltA,'STBY RUD'),is(f.fltB,'STBY RUD')];
  const rudderRequest = or(...manual,autoRudder);
  const pumpRequest = or(rudderRequest,f.alt);
  const pumpCommand = and(pumpRequest,f.standbyMotor);
  const rudderValveCommand = and(rudderRequest,f.standbyValvePower);
  const standby = atLeast(f.standby,1600);
  const standbyRudder = and(standby,f.standbyValve);
  const standbyContact = lowPressure(f.standby,m.standbyLowSwitch);
  if (standbyContact !== null) m.standbyLowSwitch = standbyContact;
  const warnings = {
    lowA:and(f.lampPower,manual[0] === null ? null : manual[0] ? not(f.standbyValve) : low[0]),
    lowB:and(f.lampPower,manual[1] === null ? null : manual[1] ? not(f.standbyValve) : low[1]),
    standbyQty:and(f.lampPower,atMost(f.standbyQty,50)),
    standbyLow:and(f.lampPower,pumpRequest,standbyContact),
    standbyRudder:and(f.lampPower,rudderRequest)
  };
  const cautionRequest = or(autoRudder,and(not(manual[0]),low[0]),and(not(manual[1]),low[1]),
    atMost(f.standbyQty,50),and(pumpRequest,standbyContact));
  return {air,main,downstream,low,flight,spoilers,standby,standbyRudder,autoLow,autoRudder,pumpRequest,pumpCommand,
    rudderRequest,rudderValveCommand,warnings,cautionRequest,normalFlap:atLeast(main[1],1600)};
}
