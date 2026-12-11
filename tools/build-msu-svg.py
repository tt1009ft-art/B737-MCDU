import xml.etree.ElementTree as E
import hashlib
import json
import sys
from pathlib import Path
ns='http://www.w3.org/2000/svg'
E.register_namespace('',ns)
asset=Path('assets/adirs/ADIRS_MSU_reference.svg')
manifest=json.loads(Path('assets/adirs/ASSET_MANIFEST.json').read_text())
assert hashlib.sha256(asset.read_bytes()).hexdigest()==manifest['sourceAsset']['sha256'], 'Source SVG hash mismatch'
r=E.parse(asset).getroot()
nodes=list(r)
for e in nodes:r.remove(e)
r.attrib.update({'id':'msu-svg','aria-hidden':'true','focusable':'false'})
def group(parent,id,items,cls=None):
 a={'id':id}
 if cls:a['class']=cls
 g=E.SubElement(parent,'{'+ns+'}g',a);g.extend(items);return g
r.extend(nodes[:10])
group(r,'msu-gps',nodes[10:12],'msu-svg-lamp')
s=group(r,'msu-sides',[])
for side,first in [('L',12),('R',23)]:
 for i,key in enumerate(['align','on-dc','fault','dc-fail']):
  group(s,'msu-lamp-'+side+'-'+key,nodes[first+i*2:first+i*2+2],'msu-svg-lamp'+(' msu-white' if i==0 else ''))
 nodes[first+8].set('id','msu-labels-'+side)
 nodes[first+10].set('id','msu-grip-'+side)
 s.extend(nodes[first+8:first+11])
r.append(nodes[34])
markup=E.tostring(r,encoding='unicode')
p=Path('index.html');t=p.read_text();start=t.index('  <section id="adirs-unit" class="msu-panel">');end=t.index('\n',start)
t=t[:start]+'''  <section id="adirs-unit" class="msu-panel"><h2 class="msu-title">MODE SELECT UNIT</h2><div class="msu-svg-frame">'''+markup+'''<button type="button" class="msu-svg-knob" id="msu-L" aria-label="IRS L mode selector" data-no-swipe data-pulled="false"></button><button type="button" class="msu-svg-knob" id="msu-R" aria-label="IRS R mode selector" data-no-swipe data-pulled="false"></button></div></section>'''+t[end:]
if '--check' in sys.argv:
 assert p.read_text()==t, 'Embedding is not generated from the original asset'
else:
 p.write_text(t)
