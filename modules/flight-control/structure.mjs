const panels = [
  {name:'LEFT WING', spoiler:[2,3,4,5], ground:[1,6], controls:'Aileron L · LE devices · TE Flap'},
  {name:'CENTERLINE / TAIL', spoiler:[], ground:[], controls:'Elevator L/R · Stabilizer · Rudder'},
  {name:'RIGHT WING', spoiler:[8,9,10,11], ground:[7,12], controls:'Aileron R · LE devices · TE Flap'}
];
const aSpoilers = new Set([2,4,9,11]);

export function mountStructure({state,update}) {
  const diagram=document.getElementById('surface-map');
  const output=document.getElementById('surface-detail');
  const quiz=document.getElementById('surface-quiz');
  const reset=document.getElementById('surface-reset');
  const controls=new Map();
  let selected;
  for (const panel of panels) {
    const section=document.createElement('section');
    const title=document.createElement('h3');
    title.textContent=panel.name;
    const note=document.createElement('p');
    note.textContent=panel.controls;
    section.append(title,note);
    for (const id of [...panel.spoiler,...panel.ground].sort((a,b)=>a-b)) {
      const button=document.createElement('button');
      button.type='button';
      button.dataset.spoiler=String(id);
      button.onclick=()=>{
        selected=id;
        if(state().memory.structureQuiz) {
          const chosen=state().memory.surfaceQuiz;
          const value=String(id);
          state().memory.surfaceQuiz=chosen.includes(value) ? chosen.filter(v=>v!==value) : [...chosen,value];
        }
        update();
      };
      section.append(button);
      controls.set(id,{button,ground:panel.ground.includes(id),name:panel.name});
    }
    diagram.append(section);
  }
  quiz.onchange=()=>{state().memory.structureQuiz=quiz.checked;update();};
  reset.onclick=()=>{state().memory.surfaceQuiz=[];selected=undefined;update();};
  return (s,d)=>{
    const hideSources=s.memory.structureQuiz;
    quiz.checked=hideSources;
    for (const [id,{button,ground,name}] of controls) {
      const feed=ground || aSpoilers.has(id) ? 'A' : 'B';
      const kind=ground?'Ground':'Flight';
      button.textContent=hideSources?'#'+id:'#'+id+' '+kind+' · '+feed;
      button.setAttribute('aria-label',hideSources?'Spoiler '+id+' · '+name:'Spoiler '+id+' '+kind+' '+feed);
      button.setAttribute('aria-pressed',String(hideSources?s.memory.surfaceQuiz.includes(String(id)):id===selected));
    }
    const item=controls.get(selected);
    const zone=controls.get(selected)?.name;
    for (const feature of document.querySelectorAll('[data-structure-zone]')) {
      feature.dataset.active=String(feature.dataset.structureZone===zone);
    }
    if (hideSources) {
      output.textContent='選択 '+s.memory.surfaceQuiz.length+'枚。結果は演習 E01 で確認できます。';
    } else if (item) {
      const feed=item.ground || aSpoilers.has(selected) ? 'A' : 'B';
      const actual=item.ground?s.memory.groundAngle:s.memory.flightSpoilers[selected];
      output.textContent='#'+selected+' · '+(item.ground?'Ground Spoiler':'Flight Spoiler')+' · '+item.name+
        ' · System '+feed+' · 実角 '+Number(actual.toFixed(1))+'°'+
        (item.ground?' · Control Valve → 右MLG Interlock':' · Spoiler Shutoff Valve → Mixer／Actuator');
    } else {
      output.textContent='番号を選ぶと油圧経路と実角を表示します。';
    }
  };
}
