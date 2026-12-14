import { and, or, not, compare, timer, clamp, changeToward } from '../training-kit/model.mjs';
import { atLeast, atMost, is } from './hydraulics.mjs';

const leverAngles = { DOWN:0, ARMED:4, 'FLIGHT DETENT':35.5, UP:48 };
const groups = [[2,4,9,11],[3,5,8,10]];
const right = new Set([8,9,10,11]);
const flightDetent = new Set([2,3,10,11]);

function shouldDeploy(f,m) {
  const arm = is(f.speedbrake,'ARMED');
  const reverse = or(f.reverse1,f.reverse2);
  const healthy = and(not(f.speedModuleFault),not(f.speedActuatorJam),f.speedPower);
  const idle = and(f.idle1,f.idle2);
  const landing = and(healthy,idle,arm,atMost(f.ra,10),or(m.touchMs>=4000,atLeast(f.wheel,60)));
  const rto = and(healthy,idle,is(f.speedbrake,'DOWN'),f.ground,reverse,
    ...[f.wheel1,f.wheel2,f.wheel3,f.wheel4].map(v=>compare(v,x=>x>60)));
  return {arm,reverse,idle,landing,rto};
}

export function updateSpeedbrake(s,h,primary,dt) {
  const {fields:f,memory:m}=s;
  m.touchMs=timer(m.touchMs,f.ground,dt,4000);
  const d=shouldDeploy(f,m);
  if (m.speedHandleLast !== f.speedbrake) {
    m.speedHandleLast=f.speedbrake;
    m.speedHandle=f.speedbrake==='UP' && m.te===0 && f.flightValvePower===true ? 'FLIGHT DETENT' : f.speedbrake;
  }
  if (d.idle===false && f.speedActuatorJam===false && m.speedActuator) {
    m.speedHandle='DOWN';
    m.speedActuator=false;
  }
  if (or(d.landing,d.rto)===true && !m.speedActuator) {
    m.speedHandle='UP';
    m.speedActuator=true;
  }
  m.autoSpeedbrake=m.speedActuator && m.speedHandle==='UP';
  const lever=leverAngles[m.speedHandle] ?? null;
  const rightMlg=f.rightInterlock==='STUCK OPEN'?true:f.rightInterlock==='STUCK CLOSED'?false:
    f.rightInterlock==='NORMAL'?f.rightMlg:null;
  const flow=and(atLeast(h.main[0],1600),atLeast(lever,31),rightMlg);
  const landingAngles=and(f.ground,m.autoSpeedbrake,compare(f.wheel,v=>v>60));
  for (const [side,ids] of groups.entries()) {
    for (const id of ids) {
      const roll = primary.rollSpoiler===null ? null : (right.has(id)?1:-1)*primary.rollSpoiler;
      const inboard=flightDetent.has(id);
      const limit=landingAngles===true?(inboard?56:65):(inboard?33:38);
      const symmetric=lever===null ? null : m.speedHandle==='FLIGHT DETENT' ? (inboard?19.5:24.5) :
        m.speedHandle==='UP' ? limit : 0;
      const target = symmetric===null || roll===null ? null :
        clamp(symmetric + clamp(roll,0,70)/70*limit*(symmetric>0?.45:1),0,limit);
      const power=h.spoilers[side];
      if (power===false) m.flightSpoilers[id]=0;
      if (power===true&&target!==null) m.flightSpoilers[id]=changeToward(m.flightSpoilers[id],target,dt/15);
    }
    m.spoiler[side]=Math.max(...ids.map(id=>m.flightSpoilers[id]))/65*100;
  }
  if (flow!==null && f.groundSpoilerJam===false) m.groundAngle=changeToward(m.groundAngle,flow?60:0,dt/15);
  m.spoiler[2]=m.groundAngle/60*100;

  const pressureObserved=f.groundPressure ?? (flow===true ? h.main[0] : flow===false ? 0 : null);
  const loaded=and(not(f.pressureSwitchInvalid),atLeast(pressureObserved,750));
  const extended=and(f.lampPower,or(
    and(h.air,atLeast(lever,7.5),or(atLeast(m.te*.4,10),atMost(f.ra,800))),
    and(f.ground,is(m.speedHandle,'DOWN'),loaded)));
  m.disagreeMs=timer(m.disagreeMs,and(f.s01131,not(f.ground)),dt,3001);
  if (m.disagreeMs>3000) m.disagreeLatched=true;
  if (f.ground===true && compare(f.wheel,x=>x<60)===true && m.speedHandle==='UP') m.lowWheelLatched=true;
  if (m.speedHandle==='DOWN') m.lowWheelLatched=false;
  const checking=or(d.arm,d.reverse,m.autoSpeedbrake);
  const reasons={
    antiskid:not(f.antiskid), actuator:m.speedActuator&&!m.autoSpeedbrake,
    module:f.speedModuleFault, signals:not(f.airGroundAgree), timeout:m.disagreeLatched, lowWheel:m.lowWheelLatched
  };
  const inhibit=or(and(checking,or(reasons.antiskid,reasons.actuator,reasons.module,reasons.signals)),reasons.timeout,reasons.lowWheel);
  const armed=and(f.lampPower,checking,not(inhibit));
  return {...d,lever,handle:m.speedHandle,rightMlg,flow,landingAngles,pressureObserved,extended,armed,doNotArm:and(f.lampPower,inhibit),reasons,
    observedSpoilers: f.spoilerTxInvalid===false ? {...m.flightSpoilers} : null};
}
