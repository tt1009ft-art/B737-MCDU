import { and, or, not, compare, timer, changeToward } from '../training-kit/model.mjs';
import { atLeast, atMost, is } from './hydraulics.mjs';

export const flapDetents = [0,1,2,5,10,15,25,30,40];
const reliefTable = new Map([[40,[30,163,158]],[30,[25,176,171]],[25,[15,191,186]],[15,[10,201,196]],[10,[5,211,206]]]);
const skewLimits = { '1/8':28, '2/7':28, '3/6':26, '4/5':34 };
const TOLERANCE = 1e-7;

function updateRelief(f,m,lever) {
  const row = reliefTable.get(lever);
  if (f.alt !== false || !row) {
    m.reliefLever = null;
    return lever;
  }
  const [target,start,release] = row;
  if (m.reliefLever !== lever) m.reliefLever = null;
  if (atLeast(f.vcas,start) === true) m.reliefLever = lever;
  if (atMost(f.vcas,release) === true) m.reliefLever = null;
  return m.reliefLever === lever ? target : lever;
}

function updateTE(f,m,h,held,dt,lever,target) {
  const delta = f.teResolverDelta === null ? null : Math.abs(f.teResolverDelta);
  const txValid = and(f.teLeftValid,f.teRightValid);
  const skew = f.skewDelta === null ? null : Math.abs(f.skewDelta);
  const measuredSkew = and(txValid, f.skewPair === null ? null : compare(skew,v=>v>skewLimits[f.skewPair]));
  const boundary = or(f.fseuUcm,compare(f.teUcmBoundary,x=>x!=='INSIDE'));
  const normal = not(f.alt);
  if (normal === true) {
    if (and(txValid,atLeast(delta,9)) === true) m.asymmetry = true;
    if (and(txValid,compare(delta,v=>v<7.5),not(f.nlgAir),compare(f.vcas,v=>v<60)) === true) m.asymmetry = false;
    if (or(f.skew,measuredSkew) === true && !m.skewLatched) {
      m.skewSide = f.skewDelta < 0 ? 'R' : 'L';
      m.skewBias = target !== null && target < m.te * .4 ? 15 : -15;
      m.skewLatched = true;
      m.skewObserved = true;
    }
    if (not(f.skew) === true && txValid === true && atMost(skew,13) === true) m.skewLatched = false;
    if (and(txValid,boundary) === true) m.teUcm = true;
  }
  const bypassUcm = and(normal,m.teUcm,atLeast(f.vcas,60));
  const takeoffUcm = and(normal,m.teUcm,compare(f.vcas,v=>v<60));
  const stop = and(normal,or(m.asymmetry,m.skewLatched,bypassUcm));
  const bypassDemand = or(f.alt,stop);
  if (f.bypassValve === 'STUCK OPEN') m.bypass = true;
  else if (f.bypassValve === 'STUCK CLOSED') m.bypass = false;
  else if (f.bypassValve === 'NORMAL' && f.bypassPower === true) m.bypass = bypassDemand;
  else if (f.bypassValve === null || f.bypassPower === null) m.bypass = null;
  const hydraulic = and(normal,h.normalFlap,f.teHydMotor,not(m.bypass),not(f.teJam),not(stop),target===null?null:true);
  const electrical = and(f.alt,f.electric,f.teElectricMotor,m.bypass,not(f.teJam));
  if (hydraulic === true) {
    const rate = atMost(h.main[1],2400) === true ? 100/76000 : 100/38000;
    m.te = changeToward(m.te,target * 2.5,dt*rate);
  }
  if (electrical === true && Boolean(held.down) !== Boolean(held.up || f.upDetent)) {
    m.te = changeToward(m.te,held.down ? 100 : 0,dt*100/159000);
    if (held.down && m.te > 0) m.alternateExtended = true;
  }
  const left = f.teLeftValid === true && delta !== null ? m.te * .4 + f.teResolverDelta / 2 : null;
  const right = f.teRightValid === true && delta !== null ? m.te * .4 - f.teResolverDelta / 2 : null;
  return {lever,target,valve:m.bypass,hydraulic,electrical,stop,takeoffUcm,bypassUcm,left,right,
    indicatedLeft: left === null || !(m.skewLatched && normal === true && m.skewSide==='L') ? left : left+m.skewBias,
    indicatedRight: right === null || !(m.skewLatched && normal === true && m.skewSide==='R') ? right : right+m.skewBias};
}

function updateLE(f,m,h,held,dt,lever) {
  const teNotUp = m.te>TOLERANCE;
  if (f.alt === false) m.altLE = false;
  if (f.alt === true && held.down) m.altLE = true;
  const holdClear = or(not(h.air),not(teNotUp),m.altLE);
  if (holdClear === true) m.ptu = false;
  m.ptuMs = timer(m.ptuMs,and(h.air,teNotUp,not(m.altLE),atMost(f.bEdp,2350)),dt,500);
  if (m.ptuMs >= 500) m.ptu = true;
  const ptuSupply = and(m.ptu,atLeast(h.main[0],1600));
  const observedSlats = f.slatsRetracted ?? (m.slat === 0 ? 8 : 0);
  m.cruiseMs = timer(m.cruiseMs,and(h.air,not(f.alt),is(lever,0),m.leFlap===0,atLeast(observedSlats,7)),dt,5000);
  const cruiseClosed = m.cruiseMs >= 5000;

  const autoslat = and(h.air,compare(f.vcas,v=>v<230),teNotUp,f.airData,f.aoaValid,atLeast(f.autoslatAoa,0),or(f.smyd1,f.smyd2));
  if (autoslat !== null && autoslat !== m.lastAutoslat) {
    m.autoslatHoldMs = 12000;
    m.lastAutoslat = autoslat;
  } else m.autoslatHoldMs = Math.max(0,m.autoslatHoldMs-dt);

  const flapTarget = teNotUp || m.altLE ? 100 : 0;
  const slatTarget = m.altLE || (teNotUp && (autoslat === true || m.te >= 75-TOLERANCE)) ? 100 : teNotUp ? 50 : 0;
  const reached = m.leFlap===flapTarget && m.slat===slatTarget;
  if (m.leTarget !== flapTarget || m.slatTarget !== slatTarget) m.leReached = false;
  m.leTarget = flapTarget;
  m.slatTarget = slatTarget;
  const violation = and(not(f.alt),f.detent,compare(f.vcas,x=>x>60),m.leReached,
    or(atLeast(f.flapsMismatch,2),atLeast(f.slatsMismatch,3)));
  if (violation === true) m.leUcm = true;
  const normal = and(not(f.alt),or(h.normalFlap,ptuSupply),not(cruiseClosed),not(m.leUcm));
  const alternate = and(f.alt,m.altLE,f.leValve,h.standby,f.standbyValvePower);
  if (normal === true || alternate === true) {
    m.leFlap = changeToward(m.leFlap,flapTarget,dt*(alternate === true ? 100/32000 : 100/12000));
    m.slat = changeToward(m.slat,slatTarget,dt*(alternate === true ? 100/58000 : 100/18000));
  }
  m.le = m.leFlap;
  if (reached || (m.leFlap===flapTarget && m.slat===slatTarget)) m.leReached = true;
  const test = Boolean(held.leTest || held.lampTest);
  const actualTransit = m.leFlap!==flapTarget || m.slat!==slatTarget;
  const sensed = f.leSensor==='NORMAL';
  const sensorAvailable = f.leSensor!==null && f.leSensor!=='INVALID';
  const badSensors = or(compare(f.flapsMismatch,n=>n>0),compare(f.slatsMismatch,n=>n>0));
  const transit = and(f.lampPower,or(test,m.leUcm,and(sensorAvailable,
    or(and(sensed,actualTransit,not(and(h.air,m.autoslatHoldMs>0))),badSensors))));
  const extended = and(f.lampPower,or(test,and(sensorAvailable,not(transit),
    or(is(f.leSensor,'STUCK EXT'),and(sensed,m.leFlap===100,m.slat>=50)))));
  return {ptu:m.ptu,ptuSupply,cruiseClosed,autoslat,autoslatHoldMs:m.autoslatHoldMs,flapTarget,slatTarget,
    normal,alternate,leUcm:m.leUcm,transit,extended,sensorAvailable,test};
}

export function updateHighLift(s,h,dt) {
  const {fields:f,memory:m,held}=s;
  const lever = f.te === null ? null : f.te * .4;
  const target = updateRelief(f,m,lever);
  const te = updateTE(f,m,h,held,dt,lever,target);
  const le = updateLE(f,m,h,held,dt,lever);
  return {te,le};
}

export function recycleFseu(f,m,h) {
  if (h.air !== false) return;
  if (f.fseuUcm === false && f.teUcmBoundary === 'INSIDE' && f.teLeftValid===true && f.teRightValid===true) m.teUcm = false;
  if (f.flapsMismatch===0 && f.slatsMismatch===0 && f.leSensor==='NORMAL') m.leUcm = false;
}
