const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),manifest=require('../manifest.json');
test('No.11 LAUNCH-10 actual PNG dimensions and manifest icon purpose',()=>{
  const read=name=>fs.readFileSync(path.join(root,name));
  const check=(name,w)=>{const b=read(name);assert.equal(b.toString('hex',0,8),'89504e470d0a1a0a');assert.equal(b.toString('ascii',12,16),'IHDR');assert.equal(b.readUInt32BE(16),w);assert.equal(b.readUInt32BE(20),w);};
  for(const [f,n] of [['assets/app/icon-master-1024.png',1024],['assets/app/icon-180.png',180],['icon-192.png',192],['icon-512.png',512],['assets/app/icon-maskable-512.png',512]])check(f,n);
  assert.equal(manifest.name,'B737-800 Training Simulator');assert.equal(manifest.short_name,'737 Training');assert.equal(manifest.id,'./');
  assert.ok(manifest.icons.some(i=>i.purpose==='maskable'&&i.src==='assets/app/icon-maskable-512.png'));
  assert.ok(read('index.html').toString().includes('assets/app/icon-180.png'));
});
