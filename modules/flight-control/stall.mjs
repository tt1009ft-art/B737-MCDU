import { and, or, not, compare, timer } from '../training-kit/model.mjs';
import { atLeast } from './hydraulics.mjs';

export function updateStall({fields:f,memory:m,held},h,le,dt) {
  const gearAir=or(f.sys1Air,f.sys2Air);
  const set=or(and(gearAir,f.nlgAir),and(or(gearAir,f.nlgAir),atLeast(f.vcas,110)));
  const reset=or(not(set),and(compare(f.pitch,x=>x<5),compare(f.vcas,x=>x<105)));
  if (reset===true) m.stallAir=false;
  else if (reset===false&&set===true) m.stallAir=true;
  m.taiMs=timer(m.taiMs,and(m.stallAir,f.wingAntiIce),dt,5000);
  if (m.taiMs>=5000) m.taiLatched=true;
  if (f.ground===true && gearAir===false && f.nlgAir===false) m.taiLatched=false;

  const bias = Math.max(f.stallBias ?? 0, f.leAsymmetry ? f.leAsymmetryBias ?? 0 : 0,
    f.highThrust ? f.highThrustBias ?? 0 : 0, le.leUcm ? f.leUcmBias ?? 0 : 0,
    m.taiLatched ? f.taiBias ?? 0 : 0);
  const normal=and(f.aoaValid,compare(f.stallAoa, x=>x+bias>=0));
  const speedFloor=and(f.airData,f.speedFloor);
  const stallDemand=and(m.stallAir,or(normal,speedFloor));
  const testActive=[Boolean(held.shaker1),Boolean(held.shaker2)];
  const smyd=[f.smyd1,f.smyd2];
  const supplies=[f.shakerPower1,f.shakerPower2];
  const tests=testActive.map((x,i)=>{
    m.shakerTestMs[i]=timer(m.shakerTestMs[i],x,dt,20000);
    return and(f.ground,not(h.air),x,m.shakerTestMs[i]<20000,f.aoaValid,f.airData);
  });
  const shaker=tests.map((test,i)=>and(smyd[i],supplies[i],or(stallDemand,test)));
  if (tests[0]===true && shaker[0]===true && shaker[1]===false) m.leftShakerTestObserved=true;
  const heightGate=and(h.air,or(atLeast(f.ra,100),atLeast(f.pitch,5)));
  if (heightGate===true) m.efsLatched=true;
  if (h.air===false) m.efsLatched=false;
  const active=and(m.efsLatched,not(f.apEngaged),not(f.efsValveFault),f.efsGround,f.aoaValid,atLeast(f.efsAoa,0),
    or(and(supplies[0],smyd[0]),and(supplies[1],smyd[1])),atLeast(h.main[0],850));
  if (m.efsActive && or(not(or(...shaker)),compare(f.stallAoa,x=>x+(m.taiLatched ? f.taiBias ?? 0 : 0)<=0))===true) m.efsActive=false;
  else if (active===true && (heightGate===true || m.efsActive)) m.efsActive=true;
  else if (active===false) m.efsActive=false;
  return {gearAir,set,reset,stallDemand,normal,speedFloor,shaker,tests,heightGate,efsCommand:active,
    efsPressure:m.efsActive?850:0,bias,taiLatched:m.taiLatched};
}
