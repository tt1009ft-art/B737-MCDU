const ns = 'http://www.w3.org/2000/svg';
function svg(name, attrs = {}, text) {
  const el = document.createElementNS(ns, name);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  if (text !== undefined) el.textContent = text;
  return el;
}
const geometry = (angle, radius) => {
  const radians = angle * Math.PI / 180;
  return [82 + Math.sin(radians) * radius, 79 - Math.cos(radians) * radius];
};
const scalar = text => {
  const match = String(text).match(/^\s*(-?\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : null;
};

function gauge(host, name, unit, maximum, ticks, series) {
  const el = svg('svg', { viewBox:'0 0 164 159', role:'img', 'aria-label':name });
  const title = svg('title', {}, name);
  el.append(title, svg('circle', { cx:82,cy:79,r:75,class:'bezel' }), svg('circle', { cx:82,cy:79,r:69,class:'dial' }));
  for (let i=0; i<=ticks; i++) {
    const angle = -125 + 250 * i/ticks;
    const [x1,y1]=geometry(angle,56),[x2,y2]=geometry(angle,63),[x,y]=geometry(angle,44);
    el.append(svg('line',{x1,y1,x2,y2,class:'tick'}),svg('text',{x,y:y+3,class:'dial-tick','text-anchor':'middle'},Math.round(maximum*i/ticks)));
  }
  const needles=series.map(([label],i)=>{
    const path=svg('path',{d:i===0?'M79 89L81 25L83 17L85 90Z':'M80 89L81 40L83 32L86 89Z', class:i===0?'needle':'needle secondary'});
    el.append(path);
    return [label,path];
  });
  el.append(svg('circle',{cx:82,cy:79,r:6,class:'hub'}),svg('text',{x:82,y:106,class:'dial-label','text-anchor':'middle'},name));
  const digital=svg('text',{x:82,y:126,class:'dial-reading','text-anchor':'middle'},'—');
  el.append(digital);
  host.append(el);
  return (s,d)=>{
    const values=series.map(([,get])=>get(s,d));
    needles.forEach(([label,path],i)=>{
      const v=values[i];
      path.style.display=Number.isFinite(v)?'':'none';
      if(Number.isFinite(v)) path.setAttribute('transform','rotate('+(-125+250*Math.min(maximum,Math.max(0,v))/maximum)+' 82 79)');
    });
    const details=values.map((v,i)=>(series.length>1?needles[i][0]+' ':'')+(Number.isFinite(v)?Number(v.toFixed(1)):'—')).join(' / ');
    digital.textContent=details+' '+unit;
    title.textContent=name+' '+details+' '+unit;
  };
}

function annunciators(host, definitions) {
  const strip=document.createElement('div');
  strip.className='instrument-lights';
  const windows=definitions.map(([name,id,defaultColor='amber'])=>{
    const item=document.createElement('span');
    item.className='instrument-light';
    item.dataset.instrumentLight=id;
    const label=document.createElement('b');
    label.textContent=name;
    const value=document.createElement('small');
    item.append(label,value);
    strip.append(item);
    return [item,value,id,defaultColor];
  });
  host.append(strip);
  return (s,d)=>{
    for(const [item,value,id,defaultColor] of windows) {
      const v=d[id]??'—';
      value.textContent=v;
      item.dataset.active=String(/点灯|点滅|AMBER|GREEN|RELEASED/.test(v));
      item.dataset.color=v==='GREEN'?'green':defaultColor;
    }
  };
}

export function mountInstruments(id, host) {
  const readings=[];
  const bank=document.createElement('div');
  bank.className='gauge-bank';
  const meters=(name,unit,max,ticks,series)=>readings.push(gauge(bank,name,unit,max,ticks,series));
  if(id==='pneumatic-power') {
    meters('DUCT PRESS','PSI',80,4,[['L',(s,d)=>scalar(d.ductL)],['R',(s,d)=>scalar(d.ductR)]]);
    readings.push(annunciators(host,[['DUAL BLEED','dualBleed'],['L BLEED TRIP OFF','tripL'],['R BLEED TRIP OFF','tripR'],['WING BODY L','wingL'],['WING BODY R','wingR']]));
  }
  if(id==='air-conditioning') {
    meters('CABIN ALT','×1000 FT',30,6,[['ALT',(s,d)=>d.effectiveCab/1000]]);
    meters('DIFF PRESS','PSID',10,5,[['ΔP',(s,d)=>d.effectiveDiff]]);
    meters('OUTFLOW','%',100,5,[['VALVE',s=>s.memory.outflow]]);
    const lights=annunciators(host,[['L PACK','packL'],['R PACK','packR'],['L RAM DOOR FULL OPEN','ramL','blue'],
      ['R RAM DOOR FULL OPEN','ramR','blue'],['ZONE TEMP','zone'],['AUTO FAIL','cpcAutoFail'],['ALTN','cpcAlternate','green'],
      ['MANUAL','cpcManual','green'],['OFF SCHED DESCENT','sched'],['MASTER CAUTION','caution']]);
    readings.push((s,d)=>lights(s,{
      ...d,
      packL:d.packLamp.split(' / ')[0],packR:d.packLamp.split(' / ')[1],
      ramL:d.ram.split(' / ')[0],ramR:d.ram.split(' / ')[1],
      cpcAutoFail:d.lighting&&d.cpc.startsWith('AUTO FAIL')?'点灯':'消灯',
      cpcAlternate:d.lighting&&d.alternate?'点灯':'消灯',
      cpcManual:d.lighting&&d.cpc==='MANUAL'?'点灯':'消灯',
      caution:d.p7Air||d.p7Overhead?'点灯':'消灯'
    }));
  }
  if(id==='electric-power') {
    readings.push(annunciators(host,[['GRD POWER AVAILABLE','groundAvailable','blue'],['DRIVE 1','drive1'],['DRIVE 2','drive2'],
      ['STANDBY PWR OFF','stdWarning'],['SOURCE OFF 1','source1'],['SOURCE OFF 2','source2'],
      ['TRANSFER BUS OFF 1','transfer1'],['TRANSFER BUS OFF 2','transfer2'],['TR UNIT','tru'],['BAT DISCHARGE','discharge']]));
  }
  if(id==='engine') {
    const second=document.createElement('div');
    second.className='gauge-bank';
    for(const [name,unit,max,signal] of [['N1','%',120,'n1'],['EGT','°C',1200,'egt'],['N2','%',120,'n2'],['OIL PRESS','PSI',100,'oil']]) {
      for(const [i,side] of ['1','2'].entries()) {
        const primary=signal==='n1'||signal==='egt';
        readings.push(gauge(primary?bank:second,name+' '+side,unit,max,6,[[side,(s,d)=>{
          const engine=d.positions[i];
          const direct=(signal==='n1'||signal==='n2')&&s.fields['e'+side+'speed'];
          const oil=signal==='oil'&&s.fields['e'+side+'oilTx'];
          return s.fields.deu&&(engine.eec||direct||oil)?engine[signal]:null;
        }]]));
      }
    }
    host.prepend(second);
    readings.push(s=>{
      bank.hidden=['SECONDARY','BITE'].includes(s.fields.display);
      second.hidden=['PRIMARY','BITE'].includes(s.fields.display);
    });
    readings.push(annunciators(host,[['START VALVE OPEN','startAnn'],['ALTN','alts'],['REV','reverse'],
      ['REVERSER','reverser'],['ENGINE CONTROL','control'],['MASTER CAUTION','p7']]));
  }
  if(id==='structure-general') {
    readings.push(annunciators(host,[['OVERWING','ow'],['EQUIP','equip'],['DOORS','doors'],['PSEU','pseu'],
      ['LOCK FAIL','fail'],['AUTO UNLK','unlk'],['MASTER CAUTION','master']]));
  }
  if(bank.childNodes.length) host.prepend(bank);
  return (s,d)=>{ for(const draw of readings) draw(s,d); };
}
