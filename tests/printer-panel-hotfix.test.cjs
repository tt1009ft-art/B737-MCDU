const assert=require('node:assert/strict');
const fs=require('node:fs');
const test=require('node:test');
const vm=require('node:vm');
const printer=require('../systems/printer/spooler');
const src=fs.readFileSync(require.resolve('../ui/virtual-printer.js'),'utf8');
function harness(){
  const nodes=new Map(), events={}, changes=[], jobs=[], controls=printer.initial();
  let prints=0, downloads=0;
  function element(){return {dataset:{},textContent:'',value:'',disabled:false,parentElement:{classList:{toggle(){}}},append(){},replaceChildren(){},click(){if(this.onclick)this.onclick();else downloads++;}};}
  const doc={getElementById(id){if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);},createElement:element};
  const context=vm.createContext({document:doc,McduPrinter:printer,Option:class{},URL:{createObjectURL(){return 'blob:fixture';},revokeObjectURL(){}},Blob,
    window:{print(){prints++;}},addEventListener(type,fn){events[type]=fn;},setTimeout(){}});
  vm.runInContext(src,context);
  const panel=context.McduPrinterPanel.mount({read:()=>({jobs,controls}),change:(action,id)=>changes.push([action,id]),remote(){}});
  const job=(id,status,metadata=null)=>({id,status,title:id,lines:['TRAINING REPORT'],createdAtUtc:10,completedAt:20,metadata});
  return {nodes,events,changes,jobs,controls,panel,job,click:id=>doc.getElementById(id).onclick(),get prints(){return prints;},get downloads(){return downloads;}};
}
test('5.1.1 cut or queued/printing paper cannot export a different report',()=>{
  const h=harness();h.jobs.push(h.job('A','COMPLETED'));h.panel.update();
  h.click('printer-pdf');h.click('printer-download');h.click('printer-reprint');
  assert.equal(h.prints,1);assert.equal(h.downloads,1);assert.deepEqual(h.changes,[['reprint','A']]);
  h.controls.cutAt=25;h.panel.update();h.click('printer-pdf');h.click('printer-download');
  assert.equal(h.prints,1);assert.equal(h.downloads,1);assert.equal(h.nodes.get('printer-pdf').disabled,true);
  h.controls.cutAt=null;h.jobs.push(h.job('B','PRINTING'));h.panel.update();
  assert.match(h.nodes.get('printer-paper').textContent,/^B/);
  h.click('printer-pdf');h.click('printer-download');assert.equal(h.downloads,1);assert.equal(h.prints,1);
});
test('5.1.1 same private-summary policy gates TXT, PDF, reprint and browser print rendering',()=>{
  const h=harness();h.jobs.push(h.job('A','COMPLETED',{dataType:'RECORDED_FACTUAL_SUMMARY',printExportAllowed:true,licenseExpiresAtUtc:'2000-01-01T00:00:00Z'}));
  h.panel.update();h.click('printer-pdf');h.click('printer-download');h.click('printer-reprint');
  assert.equal(h.prints,0);assert.equal(h.downloads,0);assert.deepEqual(h.changes,[]);
  h.events.beforeprint();
  assert.equal(h.nodes.get('printer-paper').dataset.exportAllowed,'false');
  assert.equal(h.nodes.get('printer-pdf').disabled,true);
});
