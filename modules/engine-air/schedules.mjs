import { clamp } from '../training-kit/model.mjs';

export const airDevices=['HPTACC','LPTACC','VSV','VBV','TBV'];
export function hptaccMode(value) {
  if (value === 0) return 'NO AIR · 両弁閉';
  if (value === 8) return 'LOW 9th';
  if (value === 37) return 'HIGH 9th';
  if (value >= 38 && value <= 99) return 'MIXED 4th / 9th';
  if (value === 100) return 'FULL 4th';
  return '未確認';
}
export function airCommands(f) {
  let vsv = null;
  let vbv = null;
  let tbv = null;
  if (f.n2 !== null) {
    const overspeed = f.overspeed || f.n2 >= f.n2Red * 1.01 || (f.n1 !== null && f.n1 >= f.n1Red * 1.01);
    vsv = !f.running || overspeed || f.icing ? 0 : f.n2 >= 95 ? 100 : f.phase==='IDLE' ? 0 : clamp((f.n2-58)/37*100,0,100);
  }
  if(f.n1!==null) vbv=f.rapid||f.reverse||f.icing ? 100 : !f.running?null:clamp((80-f.n1)/50*100,0,100);
  if(f.phase==='START') tbv=100;
  if(f.phase==='IDLE') tbv=0;
  if(f.phase==='ACCEL'&&f.cn2!==null) tbv=f.cn2>=80?0:f.cn2<76?100:null;
  if(f.phase==='STEADY'&&f.cn2!==null&&f.cn2>=80) tbv=0;
  const hpt=f.running===false?0:f.running&&f.hpt!==null&&hptaccMode(f.hpt)!=='未確認'?f.hpt:null;
  return [hpt, f.running?f.lpt:null, vsv, vbv, tbv];
}
