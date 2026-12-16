import { and, or, not, compare, timer, clamp, changeToward } from '../training-kit/model.mjs';
import { is, atLeast, atMost } from './hydraulics.mjs';

const signed = value => value === 'UP' ? 1 : value === 'DOWN' ? -1 : 0;

function trimInputs(f,m,held,flapsUp,flapsMoving,dt) {
  const powered = and(f.trimPower,not(f.trimMotorFault),not(f.trimLimit));
  const dual = and(compare(f.trimA,x=>x!=='NONE'),is(f.trimB,f.trimA));
  const oppose = f.elevator === null ? null : signed(f.trimA)*f.elevator<0;
  const electric = and(dual,powered,is(f.mainCutout,'NORMAL'),or(not(oppose),f.override));
  const ap = and(f.apEngaged,f.fcc,powered,is(f.apCutout,'NORMAL'),compare(f.apTrim,x=>x!=='NONE'));
  const speed = and(not(f.apEngaged),f.fcc,powered,is(f.mainCutout,'NORMAL'),not(f.speedTrimFail),compare(f.speedTrim,x=>x!=='NONE'));
  const manual = compare(f.handTrim,x=>x!=='NONE');
  const drive = manual === true ? 'MANUAL' : electric === true ? 'MAIN ELECTRIC' : ap === true ? 'AUTOPILOT' : speed === true ? 'SPEED TRIM' : 'STOP';
  const dir = signed({MANUAL:f.handTrim,'MAIN ELECTRIC':f.trimA,AUTOPILOT:f.apTrim,'SPEED TRIM':f.speedTrim}[drive]);
  const rate = drive==='AUTOPILOT' ? (flapsUp ? .09 : .27) : drive==='MANUAL' ? .18 : flapsUp ? .2 : .4;
  const downLimit = drive==='AUTOPILOT' || !flapsUp ? .05 : drive==='MANUAL' ? 0 : 3.95;
  if (dir > 0) m.stab = Math.min(drive==='AUTOPILOT' ? Math.max(m.stab,14.5) : 17,m.stab+rate*dt/1000);
  if (dir < 0) m.stab = Math.max(Math.min(m.stab,downLimit),m.stab-rate*dt/1000);

  const left = held.ailTrimLeftA && held.ailTrimLeftB;
  const right = held.ailTrimRightA && held.ailTrimRightB;
  if (f.trimPower === true) {
    m.ailTrim = clamp(m.ailTrim+(Number(Boolean(right))-Number(Boolean(left)))*dt/2000,-9.5,9.5);
    m.rudTrim = clamp(m.rudTrim+(Number(Boolean(held.rudTrimRight))-Number(Boolean(held.rudTrimLeft)))*dt/1800,-12,12);
  }
  const mechanicalShift = Math.abs(m.stab-4)*.2;
  const switchOperation = or(dual,is(f.trim,'ELEC'));
  const fccShift = and(not(flapsUp),f.fcc,or(atLeast(f.n1a,18),atLeast(f.n1b,18)),
    or(switchOperation,flapsMoving,f.flapMotion));
  return {drive,manual,electric,ap,speed,oppose,mechanicalShift,fccShift,elevatorNeutral:-4+mechanicalShift+(fccShift===true?1:0),
    stabWarning: m.stab<=2.4||m.stab>=8.75, rudderTrimDisplay:f.rudTrimDisplay===true?m.rudTrim:null};
}

function yawAndRudder(f,m,h,flapsUp,dt) {
  const main = and(is(f.fltB,'ON'),f.smyd1,h.flight[1]);
  const canUseStandby = and(compare(f.fltA,x=>x!=='ON'),compare(f.fltB,x=>x!=='ON'),
    or(is(f.fltA,'STBY RUD'),is(f.fltB,'STBY RUD')),h.standbyRudder);
  const standby = and(canUseStandby,f.smyd2);
  if (f.yaw!==m.yawLast) { m.yawLast=f.yaw; m.yawTrip=false; }
  const enabled = and(f.yaw,not(m.yawTrip));
  const wanted = and(enabled,or(main,standby));
  m.yawOnMs = timer(m.yawOnMs,wanted,dt,2000);
  const lostStandby = and(enabled,canUseStandby,not(f.smyd2));
  m.yawOffMs = timer(m.yawOffMs,lostStandby,dt,2000);
  if (m.yawOffMs >= 2000) m.yawTrip = true;
  const mode = wanted===true ? main===true ? 'MAIN' : 'STANDBY' : wanted===null ? null : 'OFF';
  const gain = and(f.airData,compare(f.mach,x=>x<.4));
  const wtrisGain = gain===true ? clamp((.4-f.mach)*10,0,1) : gain===false ? 0 : null;
  const limit = flapsUp ? 2 : 2.5;
  const wtris = mode==='STANDBY' && wtrisGain!==null && f.aileron!==null ? clamp(f.aileron/28*wtrisGain,-limit,limit) : mode===null ? null : 0;
  const damp = mode==='MAIN' ? f.yawDemand : mode==='STANDBY' && wtris!==null && f.yawDemand!==null ?
    clamp(f.yawDemand+wtris,-limit,limit) : 0;
  return {mode,main,standby,wtrisGain,wtris,limit,damp,yawLamp:and(f.lampPower,not(and(wanted,m.yawOnMs>=2000))),
    switchOn:and(enabled,not(m.yawTrip)),mainPressure:h.downstream.map(psi=>psi===null ? null :
      and(f.airData,atLeast(f.vcas,137))===true ? Math.min(psi,2200) : psi)};
}

export function updatePrimary(s,h,high,dt) {
  const {fields:f,memory:m,held}=s;
  const main = or(...h.flight);
  const manualReversion = and(not(atLeast(h.main[0],1600)),not(atLeast(h.main[1],1600)));
  const flapsUp = m.te===0;
  const flapsMoving = and(high.te.hydraulic,
    high.te.target === null ? null : Math.abs(m.te - high.te.target*2.5)>1e-7);
  const trim = trimInputs(f,m,held,flapsUp,flapsMoving,dt);
  const yaw = yawAndRudder(f,m,h,flapsUp,dt);
  const aileron = f.wheelJam==='CAPT' ? 0 : f.wheelJam===null || f.aileron===null ? null : clamp(f.aileron + m.ailTrim*6/.7,-100,100);
  const foAvailable = f.foWheel===null ? null : Math.abs(f.foWheel)>=12;
  const rollSpoiler = f.wheelJam==='F/O' ? 0 : f.wheelJam==='CAPT' ? foAvailable===true ? f.foWheel : foAvailable===false ? 0 : null :
    f.aileron===null || f.wheelJam===null ? null : f.aileron*.7;
  const elevator = f.columnJam === 'CAPT' ? f.foColumn : f.columnJam === 'F/O' || f.columnJam==='NONE' ? f.elevator : null;
  const rudder = f.rudder===null||yaw.damp===null ? null : clamp(f.rudder+m.rudTrim*2+yaw.damp*2,-100,100);
  const conditions = [and(or(main,manualReversion),not(f.rollJam),compare(f.wheelJam,x=>x!=='CAPT')),
    and(or(main,manualReversion),not(f.pitchJam)),and(or(main,h.standbyRudder),not(f.rudderJam))];
  const demands=[aileron,elevator,rudder];
  conditions.forEach((enabled,i)=>{
    if(enabled===true && demands[i]!==null) m.actual[i]=changeToward(m.actual[i],demands[i],dt/(main===true?8:20));
  });
  m.tabMs = timer(m.tabMs,not(flapsUp),dt,10000);
  m.feelMs = timer(m.feelMs,f.feelDiff,dt,30000);
  return {conditions,demands,manualReversion,rollSpoiler,foAvailable,trim,yaw,
    rudderBackdrive:m.rudTrim, wheelBackdrive:m.ailTrim*6,
    rudderBypass:h.flight.map(not),
    tab:[and(not(flapsUp),h.flight[0]),and(m.tabMs>=10000,h.flight[1])],
    feelLamp:and(f.lampPower,m.feelMs>=30000)};
}
