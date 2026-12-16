const assert = require('node:assert/strict');
const test = require('node:test');
const guard = require('../core/training-storage');
const defaults = { clock:{wallTime:100,simulationTime:100,rate:1,paused:false}, history:[], ndLight:{brightness:100}, perf:{schema:1}, active:null };
function fixture(raw) {
  let value=raw;
  const storage={getItem:key=>{assert.equal(key,guard.key);return value;},setItem:(key,next)=>{assert.equal(key,guard.key);value=next;}};
  const session=guard.open(()=>storage,defaults);
  return {session,storage,get raw(){return value;}};
}
test('5.1.1 legacy record remains readable and updates the original key',()=>{
  const f=fixture('{"perf":{"gw":"67.0"},"active":{"legs":["DEMO"]}}');
  assert.equal(f.session.stored.perf.gw,'67.0');
  assert.equal(f.session.warning,'');
  assert.equal(f.session.save({...defaults,...f.session.stored}),true);
  assert.equal(JSON.parse(f.raw).perf.gw,'67.0');
});
test('5.1.1 malformed or incompatible record survives boot/timer saves until explicit reset',()=>{
  for (const raw of ['{','null','[]','{"history":null}','{"ndLight":null}','{"clock":{"rate":0}}']) {
    const f=fixture(raw);
    assert.equal(f.session.stored,null);
    assert.match(f.session.warning,/上書きせず/);
    assert.equal(f.session.save(defaults),false);
    assert.equal(f.raw,raw);
    f.session.reset();
    assert.equal(f.session.save(defaults),true);
    assert.deepEqual(JSON.parse(f.raw),defaults);
  }
});
test('5.1.1 failed write has a visible warning and later success clears it',()=>{
  const f=fixture(null);
  const set=f.storage.setItem;
  f.storage.setItem=()=>{throw Error('quota');};
  assert.equal(f.session.save(defaults),false);
  assert.match(f.session.warning,/保存に失敗/);
  f.storage.setItem=set;
  assert.equal(f.session.save(defaults),true);
  assert.equal(f.session.warning,'');
});
test('5.1.1 unavailable storage can run without silently asserting persistence',()=>{
  const s=guard.open(()=>{throw Error('not available');},defaults);
  assert.equal(s.stored,null);assert.equal(s.save(defaults),false);
  assert.ok(s.warning);
});
