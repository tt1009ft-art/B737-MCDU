(function (root) {
  'use strict';
  const nav = typeof module === 'object' ? require('../../navigation') : root.McduNavigation;
  const sides = ['L','R'], detents = ['OFF','ALIGN','NAV','ATT'];
  const attitudeModes=['ATT_DELAY','ATT_ALIGN','ATT'];
  const attitudeMode=u=>!!u.attLatched||attitudeModes.includes(u.actualIrMode);
  const aligning = ['POWER_CHECK','ALIGNING','ALIGN_COMPLETE','WAITING_FOR_POSITION','POSITION_RECHECK','MOTION_INTERRUPTED'];
  const validPoint = p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat)<=90 && Math.abs(p.lon)<=180;
  const initialSide = side => ({ side, selectedMode:'NAV', actualIrMode:'OFF', explicit:true, attLatched:false, enteredPosition:null, enteredFields:{latitude:null,longitude:null}, alignmentEpoch:0,
    lastPosition:null, positionSource:null, anchor:null, started:null, alignmentStartedAt:null,
    alignmentRemainingSeconds:null, manualHeadingDeg:null, maintenanceCodes:[], faultMemory:[], dcVoltage:28, dcSince:null, dcCutoff:false });
  const initial = () => ({ schemaVersion:2, commandSequence:0, commandHistory:[], profile:'REAL', batteryVoltage:28, latitudeToleranceDeg:1, trainingAttitude:{pitchDeg:0,rollDeg:0,verticalAccelerationG:null}, backlight:true,
    horn:{dcSince:null,coolingSince:null,active:false}, L:initialSide('L'), R:initialSide('R') });
  function restore(saved, legacy={}) {
    const result=initial();
    if(saved?.schemaVersion===2){
      const restored={...result,...saved,L:{...result.L,...saved.L},R:{...result.R,...saved.R},annunciatorPush:false};
      for(const side of sides){const u=restored[side];u.attLatched=u.selectedMode!=='OFF'&&(!!u.attLatched||u.selectedMode==='ATT'||attitudeModes.includes(u.actualIrMode));
        if(!saved[side]?.enteredFields&&validPoint(u.enteredPosition))u.enteredFields=positionFields(u,u.enteredPosition,u.enteredAt??null,u.positionSource??'MIGRATED',null);
      }
      return restored;
    }
    for(const side of sides){
      const previous=saved?.[side], u=result[side];
      u.selectedMode=detents.includes(previous?.selectedMode)?previous.selectedMode:'NAV';
      u.lastPosition=previous?.lastPosition??null;
      u.faultMemory=previous?.faultMemory??[];
      const fix=previous?.actualIrMode==='NAV'&&previous?.anchor?previous.anchor:legacy.fix;
      if(u.selectedMode==='NAV'&&validPoint(fix)){
        Object.assign(u,{actualIrMode:'NAV',anchor:{...fix,at:fix.at??legacy.now},enteredPosition:{lat:fix.lat,lon:fix.lon},navigationSince:legacy.now,positionSource:'MIGRATED'});
      } else if(validPoint(previous?.enteredPosition??legacy.entry)) {
        u.enteredPosition=previous?.enteredPosition??legacy.entry;
        u.positionSource='MIGRATED';
      }
      if(validPoint(u.enteredPosition))u.enteredFields=positionFields(u,u.enteredPosition,null,u.positionSource,null);
    }
    return result;
  }
  function duration(latitude) {
    if(!Number.isFinite(latitude))return null;
    const abs=Math.abs(latitude);
    return abs>=78.25?null:abs<=60?300+5*abs:abs<=70.2?600:1020;
  }
  const evaluatePower = u => u.acAvailable?'AC':!u.dcAvailable||!Number.isFinite(u.dcVoltage)||u.dcVoltage<18||
    (u.side==='R'&&u.dcOperationSeconds>=300)?'NONE':'DC';
  function clearPosition(u){u.alignmentEpoch=(u.alignmentEpoch||0)+1;u.enteredFields={latitude:null,longitude:null};u.enteredPosition=null;u.positionSource=null;}
  function positionFields(u,point,now,source,sequence){return Object.fromEntries([['latitude',point.lat],['longitude',point.lon]].map(([field,value])=>[field,{value,unit:'deg',sourceSide:u.side,sourceKind:source,validity:'VALID',timestamp:now,epoch:u.alignmentEpoch,sequence}]));}
  function begin(u,now,fast=false) {
    clearPosition(u);
    Object.assign(u,{actualIrMode:fast?'ALIGNING':'POWER_CHECK',started:now,alignmentStartedAt:fast?now:null,
      fastRealignment:fast,alignmentRemainingSeconds:null,alignmentElapsedSeconds:0,alignmentRequiredSeconds:null,
      anchor:null,motionUntil:null,positionWarning:false,latitudeWarning:false,latitudeFault:false,manualHeadingDeg:null});
  }
  function anchorPosition(u,p,now){return u.anchor&&nav.advance(u.anchor,p.track,p.speed*Math.max(0,now-u.anchor.at)/3600000);}
  function remember(u,p,now){const fix=anchorPosition(u,p,now);if(validPoint(fix))u.lastPosition={lat:fix.lat,lon:fix.lon};}
  function rotate(u,step,pulled,now,position=null) {
    let i=detents.indexOf(u.selectedMode);
    if(!Number.isFinite(step)||!step||i<0)return false;
    let changed=false;
    for(let n=0;n<Math.min(3,Math.abs(Math.trunc(step)));n++){
      const old=detents[i], next=detents[i+Math.sign(step)];
      if(!next||!pulled&&(old==='NAV'&&next==='ATT'||old==='ALIGN'&&next==='OFF'))break;
      const wasNav=u.actualIrMode==='NAV';
      if(position&&wasNav)remember(u,position,now);
      u.explicit=true;u.selectedMode=next;i+=Math.sign(step);changed=true;
      if(next==='OFF'){clearPosition(u);Object.assign(u,{alignmentRemainingSeconds:null,actualIrMode:'SHUTDOWN',attLatched:false,started:now,anchor:null,enteredPosition:null,positionSource:null,manualHeadingDeg:null,motionUntil:null,positionWarning:false,latitudeWarning:false,latitudeFault:false});}
      else if(attitudeMode(u))continue;
      else if(next==='ATT'){clearPosition(u);Object.assign(u,{alignmentRemainingSeconds:null,actualIrMode:'ATT_DELAY',attLatched:true,started:now,enteredPosition:null,positionSource:null,anchor:null,manualHeadingDeg:null,motionUntil:null,positionWarning:false,latitudeWarning:false,latitudeFault:false});}
      else if(old==='OFF'||old==='ATT'||wasNav&&next==='ALIGN'){
        u.enteredPosition=null;u.positionSource=null;
        begin(u,now,wasNav&&next==='ALIGN'&&position?.speed<=1);
      }
    }
    return changed;
  }
  const same=(a,b)=>validPoint(a)&&validPoint(b)&&Math.abs(a.lat-b.lat)<1e-7&&Math.abs(nav.normalizeLongitude(a.lon-b.lon))<1e-7;
  function positionEligible(u){return ['ALIGN','NAV'].includes(u.selectedMode)&&aligning.includes(u.actualIrMode)&&!attitudeMode(u)&&u.powerSource!=='NONE'&&!u.irFailure;}
  function applyPosition(state,u,point,now,source,field='position'){
    const previous=u.enteredPosition,duplicate=same(previous,point);
    u.positionWarning=!!(validPoint(u.lastPosition)&&(Math.abs(point.lat-u.lastPosition.lat)>1||
      Math.abs(nav.normalizeLongitude(point.lon-u.lastPosition.lon))>1)&&!duplicate);
    if(field!=='longitude'&&u.latitudeWarning&&validPoint(previous)&&Math.abs(previous.lat-point.lat)<1e-7){u.latitudeFault=true;u.latitudeWarning=false;}
    else if(Number.isFinite(u.computedLatitude)&&Math.abs(point.lat-u.computedLatitude)<=state.latitudeToleranceDeg){
      u.latitudeWarning=false;if(u.selectedMode==='ALIGN')u.latitudeFault=false;
    }
    u.enteredPosition={lat:point.lat,lon:point.lon};u.positionSource=source;u.enteredAt=now;
  }
  function command(state,type,value,now,source,receive){
    const event={sequence:++state.commandSequence,type,value,timestamp:now??null,sourceKind:source,sentTo:[...sides],results:{}};
    for(const side of sides)event.results[side]=receive(state[side],event.sequence);
    state.commandHistory=[...(state.commandHistory||[]),event].slice(-120);
    return event;
  }
  function enter(state,point,now,source='CDU_KEYBOARD'){
    if(point!==null&&!validPoint(point))return false;
    const event=command(state,'POSITION',point,now,source,(u,sequence)=>{
      if(!positionEligible(u))return {accepted:false,reason:'NOT_ALIGNMENT_ELIGIBLE'};
      if(!point){clearPosition(u);return {accepted:true,complete:false};}
      u.enteredFields=positionFields(u,point,now,source,sequence);
      applyPosition(state,u,point,now,source);
      return {accepted:true,complete:true,position:{...u.enteredPosition}};
    });
    return sides.some(side=>event.results[side].accepted);
  }
  function commandPositionField(state,field,value,now,source='ISDU_KEYBOARD'){
    if(!['latitude','longitude'].includes(field)||!Number.isFinite(value)||Math.abs(value)>(field==='latitude'?90:180))return null;
    return command(state,field.toUpperCase(),value,now,source,(u,sequence)=>{
      if(!positionEligible(u))return {accepted:false,reason:'NOT_ALIGNMENT_ELIGIBLE'};
      u.enteredFields??={latitude:null,longitude:null};
      u.enteredFields[field]={value,unit:'deg',sourceSide:u.side,sourceKind:source,validity:'VALID',timestamp:now,epoch:u.alignmentEpoch,sequence};
      const {latitude,longitude}=u.enteredFields;
      const complete=latitude?.epoch===u.alignmentEpoch&&longitude?.epoch===u.alignmentEpoch&&Number.isFinite(latitude.value)&&Number.isFinite(longitude.value);
      if(complete){
        applyPosition(state,u,{lat:latitude.value,lon:longitude.value},now,source,field);
        return {accepted:true,complete:true,position:{...u.enteredPosition}};
      }
      u.enteredPosition=null;u.positionSource=null;
      return {accepted:true,complete:false};
    });
  }
  function heading(state,value,source='CDU_KEYBOARD',now=null){
    if(!Number.isInteger(value)||value<0||value>359)return false;
    const event=command(state,'HEADING',value,now,source,u=>{
      if(!['ATT_ALIGN','ATT'].includes(u.actualIrMode)||u.powerSource==='NONE'||u.irFailure)return {accepted:false,reason:'NOT_ATT_ELIGIBLE'};
      u.manualHeadingDeg=value;u.headingSource=source;return {accepted:true};
    });
    return sides.some(side=>event.results[side].accepted);
  }
  function testDiscrete(state,enabled,now){
    state.isduTestDiscrete=!!enabled;
    return command(state,'TEST_DISCRETE',!!enabled,now,'ISDU_SELECTOR',u=>{
      if(u.powerSource==='NONE'||u.irFailure){u.isduTestRequested=false;return {accepted:false,reason:'NOT_AVAILABLE'};}
      u.isduTestRequested=!!enabled;return {accepted:true};
    });
  }
  function read(state,{position,now,hardware,faults={},power,onGround=true}){
    const result={};
    for(const side of sides){
      const u=state[side],component=hardware.components['adiru'+side],moving=position.speed>1||!!faults['irsMotion'+side];
      const ac=!!(power&&component.power&&!faults['adiruAc'+side]);
      const dc=!!(power&&!faults.swHotBatteryBus&&!faults['adiruDc'+side]);
      const volts=dc?(faults['adiruLowDc'+side]?16:state.batteryVoltage):0;
      if(ac){u.dcSince=null;u.dcCutoff=false;}
      else if(dc&&volts>=18&&!u.dcCutoff){
        if(u.dcSince==null)u.dcSince=now;
        if(side==='R'&&now-u.dcSince>=300000)u.dcCutoff=true;
      }else if(!u.dcCutoff)u.dcSince=null;
      const dcSeconds=u.dcCutoff?300:u.dcSince==null?0:Math.max(0,(now-u.dcSince)/1000);
      const source=evaluatePower({side,acAvailable:ac,dcAvailable:dc,dcVoltage:volts,dcOperationSeconds:dcSeconds});
      const energized=source!=='NONE',irFault=component.failure||!!faults['adiruIr'+side];
      const previousSource=u.powerSource;u.powerSource=source;u.irFailure=irFault;
      if(!energized){
        if(previousSource&&previousSource!=='NONE')clearPosition(u);
        u.isduTestRequested=false;
        if(!power)u.dcSince=null;
        if(u.actualIrMode==='NAV')remember(u,position,now);
        Object.assign(u,{actualIrMode:'OFF',started:null,alignmentStartedAt:null,anchor:null,alignmentRemainingSeconds:null});
      }else if(u.selectedMode==='OFF'){
        if(u.actualIrMode==='SHUTDOWN'&&now-u.started>=30000)u.actualIrMode='OFF';
      }else if(irFault){
        if(u.actualIrMode==='NAV')remember(u,position,now);
        if(u.actualIrMode!=='FAILED')clearPosition(u);u.isduTestRequested=false;u.actualIrMode='FAILED';u.anchor=null;
      }else if(attitudeMode(u)||u.selectedMode==='ATT'){
        u.attLatched=true;
        if(!['ATT_DELAY','ATT_ALIGN','ATT'].includes(u.actualIrMode)){u.started=now;u.actualIrMode='ATT_DELAY';}
        const elapsed=now-u.started;
        u.actualIrMode=elapsed<2000?'ATT_DELAY':elapsed<32000?'ATT_ALIGN':'ATT';
      }else{
        if(['OFF','FAILED','SHUTDOWN'].includes(u.actualIrMode))begin(u,now);
        if(u.actualIrMode==='POWER_CHECK'&&now-u.started>=5000){
          u.actualIrMode='ALIGNING';u.alignmentStartedAt=u.started+5000;
        }
        if(['ALIGNING','ALIGN_COMPLETE','WAITING_FOR_POSITION','POSITION_RECHECK'].includes(u.actualIrMode)&&moving){
          u.actualIrMode='MOTION_INTERRUPTED';u.motionUntil=now+30000;u.alignmentStartedAt=null;u.fastRealignment=false;
        }
        if(u.actualIrMode==='MOTION_INTERRUPTED'&&now>=u.motionUntil){
          if(moving)u.motionUntil=now+30000;
          else{u.actualIrMode='ALIGNING';u.alignmentStartedAt=now;u.motionUntil=null;}
        }
        if(u.actualIrMode==='ALIGNING'){
          const required=u.fastRealignment?30:duration(position.lat);
          u.alignmentRequiredSeconds=required;
          u.alignmentElapsedSeconds=Math.max(0,(now-u.alignmentStartedAt)/1000);
          u.alignmentRemainingSeconds=required==null?null:Math.max(0,Math.ceil(required-u.alignmentElapsedSeconds));
          if(u.alignmentRemainingSeconds===0){
            u.computedLatitude=position.lat+(u.trainingLatitudeBiasDeg||0);
            u.actualIrMode='WAITING_FOR_POSITION';
          }
        }
        if(['WAITING_FOR_POSITION','POSITION_RECHECK','ALIGN_COMPLETE'].includes(u.actualIrMode)){
          if(!u.enteredPosition)u.actualIrMode='WAITING_FOR_POSITION';
          else if(u.positionWarning)u.actualIrMode='POSITION_RECHECK';
          else if(u.latitudeFault)u.actualIrMode='POSITION_RECHECK';
          else if(Math.abs(u.enteredPosition.lat-u.computedLatitude)>state.latitudeToleranceDeg){
            u.latitudeWarning=true;u.actualIrMode='POSITION_RECHECK';
          }else{
            u.latitudeWarning=false;
            u.actualIrMode='ALIGN_COMPLETE';
            if(u.selectedMode==='NAV'){
              u.actualIrMode='NAV';u.anchor={...u.enteredPosition,at:now};u.navigationSince=now;u.alignmentRemainingSeconds=null;
            }
          }
        }
      }
      const fix=u.actualIrMode==='NAV'?anchorPosition(u,position,now):null;
      const navValid=energized&&!irFault&&validPoint(fix);
      const attValid=energized&&!irFault&&(navValid||u.actualIrMode==='ATT');
      const headingValid=attValid&&(navValid||Number.isFinite(u.manualHeadingDeg));
      const adrValid=energized&&!component.failure&&!faults['adiruAdr'+side];
      const codes=[];
      if(u.actualIrMode==='MOTION_INTERRUPTED')codes.push('03');
      if(aligning.includes(u.actualIrMode)&&u.positionWarning)codes.push('04');
      if(u.actualIrMode==='WAITING_FOR_POSITION'&&!u.enteredPosition)codes.push('08');
      if((u.latitudeFault||irFault)&&energized)codes.push('02');
      if(energized&&!adrValid)codes.push('20');
      if(u.actualIrMode==='ATT'&&!headingValid)codes.push('09');
      for(const code of codes)if(!u.faultMemory.some(r=>r.code===code&&r.active))u.faultMemory.push({code,at:now,active:true});
      for(const r of u.faultMemory)if(!codes.includes(r.code))r.active=false;
      u.faultMemory=u.faultMemory.slice(-100);u.maintenanceCodes=codes;
      const align=energized&&!irFault&&['ALIGNING','ALIGN_COMPLETE','WAITING_FOR_POSITION','POSITION_RECHECK','MOTION_INTERRUPTED','ATT_ALIGN','SHUTDOWN'].includes(u.actualIrMode);
      const flash=align&&!u.latitudeFault&&(u.positionWarning||u.latitudeWarning||codes.includes('08'));
      if(navValid)u.lastKnownPosition={lat:fix.lat,lon:fix.lon};
      result[side]={...u,acAvailable:ac,dcAvailable:dc,acPowerAvailable:ac,dcPowerAvailable:dc,dcVoltage:volts,dcOperationSeconds:dcSeconds,
        irAvailable:energized&&!irFault,adrAvailable:adrValid,irValid:!!navValid,adrValid,positionValid:!!navValid,position:navValid?fix:null,
        attitudeValid:!!attValid,headingValid:!!headingValid,trackValid:!!navValid,enteredLatitude:u.enteredFields?.latitude?.value??u.enteredPosition?.lat??null,enteredLongitude:u.enteredFields?.longitude?.value??u.enteredPosition?.lon??null,
        calculatedLatitude:fix?.lat??null,calculatedLongitude:fix?.lon??null,lastLatitude:u.lastPosition?.lat??null,lastLongitude:u.lastPosition?.lon??null,
        manualMagneticHeading:u.manualHeadingDeg,faultActive:irFault||!!u.latitudeFault,
        annunciators:{align:flash?'FLASH':align?'STEADY':'OFF',onDc:energized&&(source==='DC'||u.actualIrMode==='POWER_CHECK'),fault:energized&&(irFault||u.latitudeFault),dcFail:!!(power&&energized&&volts<18)},
        lamps:{align,flash,onDc:energized&&(source==='DC'||u.actualIrMode==='POWER_CHECK'),fault:!!(energized&&(irFault||u.latitudeFault)),dcFail:!!(power&&energized&&volts<18)}};
    }
    const dcInput=sides.some(s=>result[s].powerSource==='DC');
    const coolingInput=!!faults.equipmentCooling;
    for(const [key,input] of [['dcSince',dcInput],['coolingSince',coolingInput]])state.horn[key]=power&&onGround&&input?(state.horn[key]??now):null;
    const currentCautions=sides.flatMap(s=>['onDc','fault','dcFail'].filter(key=>result[s].lamps[key]).map(key=>s+':'+key));
    if(currentCautions.some(key=>!(state.lastCautions||[]).includes(key)))state.cautionAcknowledged=false;state.lastCautions=currentCautions;
    state.horn.active=[state.horn.dcSince,state.horn.coolingSince].some(t=>t!=null&&now-t>=20000);
    state.horn.dcInput=dcInput;state.horn.coolingInput=coolingInput;
    return result;
  }
  function outputs(state,units,gps=false){
    const gpsFailure=typeof gps==='boolean'?gps:!!(gps.L&&gps.R||state.annunciatorPush&&(gps.L||gps.R));
    const powered=s=>units[s].powerSource!=='NONE';
    if(gpsFailure&&!state.gpsCautionPrevious)state.cautionAcknowledged=false;state.gpsCautionPrevious=gpsFailure;
    const caution=gpsFailure||sides.some(s=>['onDc','fault','dcFail'].some(k=>units[s].lamps[k]));
    return {isduPowered:sides.some(powered),isduFeeds:Object.fromEntries(sides.map(s=>[s,powered(s)?28:null])),
      adm:Object.fromEntries(sides.flatMap(s=>['Pitot','Static'].map(type=>[s+type,powered(s)?13.5:null]))),
      aoaReference:Object.fromEntries(sides.map(s=>[s,{available:powered(s),voltage:null}])),
      gpsFailure,irsAnnunciator:caution,masterCaution:!!(caution&&!state.cautionAcknowledged),horn:{...state.horn}};
  }
  function reanchor(state,previous,now,reposition){
    for(const side of sides){const u=state[side];if(!u.anchor){if(reposition&&aligning.includes(u.actualIrMode))begin(u,now);continue;}
      if(reposition){remember(u,previous,now);begin(u,now);u.enteredPosition=null;}
      else u.anchor={...anchorPosition(u,previous,now),at:now};
    }
  }
  function powerCycle(state){state.annunciatorPush=false;for(const side of sides){const u=state[side];if(u.lastKnownPosition)u.lastPosition=u.lastKnownPosition;clearPosition(u);u.isduTestRequested=false;Object.assign(u,{actualIrMode:'OFF',anchor:null,enteredPosition:null,started:null,manualHeadingDeg:null,dcSince:null,dcCutoff:false});}}
  const lampPhase=now=>Math.floor(now/500)%2===0;
  const api={sides,detents,attitudeMode,lampPhase,initial,restore,duration,evaluatePower,validPoint,rotate,enter,commandPositionField,heading,testDiscrete,read,outputs,reanchor,powerCycle};
  if(typeof module==='object')module.exports=api;else root.McduAdirs=api;
})(globalThis);
