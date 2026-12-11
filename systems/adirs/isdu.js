(function(root){
  'use strict';
  const modes=['TEST','TK/GS','PPOS','WIND','HDG/STS'];
  // Catalog labels in supplied No.10-2 §9; no triggers inferred from names.
  const codeCatalog={'01':'ISDU FAIL','02':'IR FAILURE','03':'EXCESSIVE MOTION','04':'ALIGN FAULT','07':'ADR DATA INVLD','08':'ENTER PPOS','09':'ENTER HEADING','10':'ISDU POWER LOSS','18':'NO ADR DATA','19':'IR PROG PIN INVLD','20':'ADR FAIL','21':'ADR PROG PIN INVLD','22':'TAT PROBE SIGNAL FAIL','23':'AOA SIGNAL FAIL','24':'NO AOA REF SIGNAL','26':'NO BARO 3 REF SIGNAL — NOT USED','27':'NO PITOT ADM DATA','28':'NO STATIC ADM DATA','29':'NO BARO 1 DATA','30':'NO BARO 2 DATA','31':'NO IR DATA','32':'PITOT ADM DATA INVLD','33':'STATIC ADM DATA INVLD','34':'BARO 1 DATA INVLD','35':'BARO 2 DATA INVLD','36':'BARO 3 SIGNAL FAIL — NOT USED','37':'IR DATA INVLD','38':'AIR/GND LOGIC INVLD'};
  const initial=()=>({schemaVersion:2,mode:'HDG/STS',side:'L',brightness:100,entry:'',error:false,codeIndex:0,poweredLast:null,testSent:false});
  function restore(saved){const s={...initial(),...saved};delete s.latitude;delete s.longitude;s.schemaVersion=2;s.poweredLast=null;s.testSent=false;return s;}
  const coordinate=(letter,digits)=>{if(!'NSEW'.includes(letter)||!letter)return null;const latitude=['N','S'].includes(letter),width=latitude?2:3;
    if(!new RegExp('^\\d{'+(width+3)+'}$').test(digits))return null;
    const degrees=Number(digits.slice(0,width)),minutes=Number(digits.slice(width,width+2))+Number(digits.at(-1))/10;
    if(minutes>59.9||degrees>(latitude?90:180)||degrees===(latitude?90:180)&&minutes!==0)return null;
    return (letter==='S'||letter==='W'?-1:1)*(degrees+minutes/60);
  };
  const compact=(v,lat)=>{if(!Number.isFinite(v))return '-----';const t=Math.round(Math.abs(v)*600),d=Math.floor(t/600),m=t%600;return (lat?v<0?'S':'N':v<0?'W':'E')+String(d).padStart(lat?2:3,'0')+String(m).padStart(3,'0');};
  const clear=s=>{s.entry='';s.error=false;};
  const editState=s=>s.error?'INVALID_ENTRY':!s.entry?'IDLE':'NS'.includes(s.entry[0])?'EDIT_LATITUDE':'EW'.includes(s.entry[0])?'EDIT_LONGITUDE':'EDIT_HEADING';
  function synchronize(s,powered,handlers={}){
    if(!powered){clear(s);if(s.testSent)handlers.test?.(false);s.testSent=false;}
    else if(s.mode==='TEST'&&!s.testSent){clear(s);handlers.test?.(true);s.testSent=true;}
    else if(s.mode!=='TEST'&&s.testSent){handlers.test?.(false);s.testSent=false;}
    s.poweredLast=!!powered;
  }
  function change(s,key,value,handlers={},powered=true){
    if(key==='mode'&&modes.includes(value)){if(value==='TEST')clear(s);s.mode=value;}
    else if(key==='side'&&['L','R'].includes(value)){if(s.side!==value)s.codeIndex=0;s.side=value;}
    else if(key==='brightness'&&Number.isFinite(value))s.brightness=Math.max(10,Math.min(100,value));
    else return false;
    synchronize(s,powered,handlers);return true;
  }
  function key(s,key,handlers,view){
    if(!view.powered||s.mode==='TEST')return false;
    if(key==='CLR'){
      if(s.entry||s.error)clear(s);
      else if(view.codes.length>1)s.codeIndex=(s.codeIndex+1)%view.codes.length;
      return true;
    }
    if(key==='ENT'){
      if(s.error||!s.entry)return false;
      const letter=s.entry[0],digits=s.entry.slice(1);
      if(letter==='H'){
        if(/^\d{3}$/.test(digits)&&Number(digits)<360){handlers.heading?.(Number(digits));clear(s);return true;}
      }else{
        const value=coordinate(letter,digits);
        if(value!==null){handlers.field?.('NS'.includes(letter)?'latitude':'longitude',value);clear(s);return true;}
      }
      s.error=true;return false;
    }
    const prefix={'2':'N','4':'W','5':'H','6':'E','8':'S'}[key];
    if(!s.entry){if(prefix&&!s.error){s.entry=prefix;return true;}s.error=true;return false;}
    if(s.error)return false;
    const max='EW'.includes(s.entry[0])?7:s.entry[0]==='H'?4:6;
    if(/^\d$/.test(key)&&s.entry.length<max){s.entry+=key;return true;}
    s.error=true;return false;
  }
  const number=(value,width=3)=>Number.isFinite(value)?String(Math.round(value)).padStart(width,'0'):'-----';
  function read(s,units,outputs){
    const unit=units[s.side],available=unit&&unit.powerSource!=='NONE',codes=available?(unit.maintenanceCodes||[]):[];
    let left='',right='';
    if(outputs.isduPowered){
      const ir=available?(unit.irOutputs||{}):{};
      if(s.mode==='TEST'){left='888888';right='8888888';}
      else{
        if(s.mode==='TK/GS'){left=number(unit?.trackValid===false?null:ir.trackAngle);right=number(unit?.irValid===false?null:ir.groundSpeed);}
        if(s.mode==='PPOS'){
          const p=available&&unit.positionValid?unit.position:null;
          left=compact(p?.lat??(available?unit.enteredLatitude:null),true);
          right=compact(p?.lon??(available?unit.enteredLongitude:null),false);
        }
        if(s.mode==='WIND'){left=number(unit?.irValid===false||unit?.adrValid===false?null:ir.windDirection);right=number(unit?.irValid===false||unit?.adrValid===false?null:ir.windSpeed);}
        if(s.mode==='HDG/STS'){
          left=number(unit?.headingValid===false?null:ir.magneticHeading??ir.trueHeading);
          const remaining=available?unit.alignmentRemainingSeconds:null;
          right=codes.length?codes[s.codeIndex%codes.length]:Number.isFinite(remaining)?number(Math.min(15,Math.ceil(remaining/60)),2):'-----';
        }
        if(s.entry){if('EW'.includes(s.entry[0]))right=s.entry;else left=s.entry;}
      }
    }
    return {powered:!!outputs.isduPowered,left,right,codes,editState:editState(s),testPreview:outputs.isduPowered&&s.mode==='TEST',ent:outputs.isduPowered&&s.mode!=='TEST'&&!!s.entry&&!s.error,clr:outputs.isduPowered&&s.mode!=='TEST'&&(s.error||codes.length>1)};
  }
  const api={modes,codeCatalog,initial,restore,coordinate,compact,key,change,synchronize,read,editState};
  if(typeof module==='object')module.exports=api;else root.McduIsdu=api;
})(globalThis);
