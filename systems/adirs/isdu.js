(function(root){
  'use strict';
  const nav=typeof module==='object'?require('../../navigation'):root.McduNavigation;
  const modes=['TEST','TK/GS','PPOS','WIND','HDG/STS'];
  const initial=()=>({mode:'HDG/STS',side:'L',brightness:100,entry:'',latitude:null,longitude:null,error:false,codeIndex:0});
  const coordinate=(letter,digits)=>{const latitude=['N','S'].includes(letter),width=latitude?2:3;
    if(!new RegExp('^\\d{'+(width+3)+'}$').test(digits))return null;
    const degrees=Number(digits.slice(0,width)),minutes=Number(digits.slice(width,width+2))+Number(digits.at(-1))/10;
    if(minutes>59.9||degrees>(latitude?90:180)||degrees===(latitude?90:180)&&minutes!==0)return null;
    return (letter==='S'||letter==='W'?-1:1)*(degrees+minutes/60);
  };
  function key(state,key,handlers,view){
    if(!view.powered||state.mode==='TEST')return false;
    if(key==='CLR'){
      if(state.entry||state.error||state.latitude!==null||state.longitude!==null){state.entry='';state.error=false;state.latitude=null;state.longitude=null;return true;}
      if(view.codes.length>1)state.codeIndex=(state.codeIndex+1)%view.codes.length;
      return true;
    }
    if(key==='ENT'){
      if(state.error||!state.entry)return false;
      const letter=state.entry[0],digits=state.entry.slice(1);
      if(letter==='H'){
        if(/^\d{3}$/.test(digits)&&handlers.heading(Number(digits))){state.entry='';return true;}
      }else{
        const value=coordinate(letter,digits);
        if(value!==null){
          if('NS'.includes(letter))state.latitude=value;else state.longitude=value;
          state.entry='';
          if(state.latitude!==null&&state.longitude!==null){
            if(handlers.position({lat:state.latitude,lon:state.longitude})){state.latitude=null;state.longitude=null;return true;}
          }else return true;
        }
      }
      state.error=true;return false;
    }
    const prefix={'2':'N','4':'W','5':'H','6':'E','8':'S'}[key];
    if(!state.entry){if(prefix){state.entry=prefix;state.error=false;return true;}state.error=true;return false;}
    if(state.error)return false;
    if(/^\d$/.test(key)&&state.entry.length<8){state.entry+=key;return true;}
    return false;
  }
  const number=(value,width=3)=>Number.isFinite(value)?String(Math.round(value)).padStart(width,'0'):'-----';
  function read(state,units,outputs){
    const unit=units[state.side],codes=unit?.maintenanceCodes||[];
    let left='',right='';
    if(outputs.isduPowered){
      const ir=unit.irOutputs||{};
      if(state.mode==='TEST'){left='8888888';right='8888888';}
      if(state.mode==='TK/GS'){left=number(ir.trackAngle);right=number(ir.groundSpeed);}
      if(state.mode==='PPOS'){[left,right]=unit.positionValid?nav.coordinateParts(unit.position):['-----','-----'];}
      if(state.mode==='WIND'){left=number(ir.windDirection);right=number(ir.windSpeed);}
      if(state.mode==='HDG/STS'){
        left=number(ir.magneticHeading??ir.trueHeading);
        const remaining=unit.alignmentRemainingSeconds;
        const minutes=unit.alignmentRequiredSeconds===1020?Math.min(15,Math.ceil(remaining/60)):Math.ceil(remaining/60);
        right=codes.length?codes[state.codeIndex%codes.length]:Number.isFinite(remaining)?number(minutes,2):'-----';
      }
      if(state.entry){if('EW'.includes(state.entry[0]))right=state.entry;else left=state.entry;}
      else if(state.latitude!==null||state.longitude!==null){
        if(state.latitude!==null)left=nav.coordinateParts({lat:state.latitude,lon:0})[0];
        if(state.longitude!==null)right=nav.coordinateParts({lat:0,lon:state.longitude})[1];
      }
    }
    return {powered:outputs.isduPowered,left,right,codes,ent:outputs.isduPowered&&!!state.entry&&!state.error,clr:outputs.isduPowered&&(state.error||codes.length>1)};
  }
  const api={modes,initial,coordinate,key,read};
  if(typeof module==='object')module.exports=api;else root.McduIsdu=api;
})(globalThis);
