'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const Letter=require('../assets/letter.js'),S=require('../assets/sample.js'),P=require('../assets/project.js');
const assets=path.join(__dirname,'../assets');
const browser={window:{}};
vm.runInNewContext(fs.readFileSync(path.join(assets,'letter.js'),'utf8'),browser);
assert.equal(typeof browser.window.Letter.make,'function');
function both(d){
  const en=Letter.make(d),zh=browser.window.Letter.make(d,true);
  for(const {subject,message} of [en,zh]){
    assert.ok(subject.length<=240 && message.length<5400);
    assert.doesNotMatch(subject,/[\r\n\u2028\u202e\u0000]/);
    assert.doesNotMatch(message,/[\r\u2028\u202e\u0000]/);
    assert.ok(message.includes('draft.ada')===d.cad);
    for(const s of ['lift.bmp','START-HERE.txt','repeat.tif',d.p.warp,d.p.weft,
        d.p.width+' × '+d.p.length+' cm',d.p.mmW+' × '+d.p.mmH+' mm',d.p.gsm+' g/m²'])
      assert.ok(message.includes(s),s);
  }
  assert.match(en.message,/no bulk commitment/);
  assert.match(en.message,/Austin, Texas/);
  assert.match(en.message,/written approval/);
  assert.match(zh.message,/奥斯汀/);
  assert.match(zh.message,/书面确认/);
  return [en,zh];
}
for(const pocket of [true,false]){
  const d=S.design(fs.readFileSync(path.join(assets,'ice.tif')),pocket);
  const [en,zh]=both(d);
  assert.match(en.message,pocket?/two-layer pocket weave/:/single-layer Jacquard/);
  assert.match(en.message,pocket?/2400 ends and 1920 picks/:/1200 ends and 960 picks/);
  assert.match(zh.message,pocket?/双层换层/:/单层提花/);
  assert.match(zh.message,/藏蓝.*浅金/);
  assert.match(en.subject,/Ice Plum/);
}
const p=P.newProject({w:2,h:2,a:Uint8Array.of(0,1,1,0),palette:['#002200','#aabbcc']},'海星\r\nScarf\u202e');
Object.assign(p,{product:'Scarf',width:97,length:137,mmW:214.5,mmH:175,nx:201,ny:175,
  fiber:'Wool',gsm:175,warpSpec:'Cranberry',weftSpec:'Ivory',warp:'#800010',weft:'#fafcf8',notes:'Soft\u0000finish'});
const [en,zh]=both(S.from(p,true));
for(const {subject,message} of [en,zh]){
  assert.match(subject,/海星 Scarf/);
  assert.doesNotMatch(subject+message,/Ice Plum|navy|pale gold|baby|婴儿|背巾|纯棉/i);
  for(const text of ['Wool','Cranberry','Ivory','Soft finish','200 × 174','18.65','19.89'])assert.ok(message.includes(text),text);
}
assert.match(en.message,/400 ends and 348 picks/);
const unbound=S.from({...p,bindings:p.bindings.map(()=>({bits:'1',size:1,name:'Raised'}))});
const [single,cn]=both({...unbound,cad:false});
assert.match(single.message,/never binds/);
assert.match(cn.message,/未交织/);
const long='😸'.repeat(255)+'\u2028';
both(S.from({...p,name:long,product:long,warpSpec:long,weftSpec:long,fiber:long,notes:long.repeat(128)}));
console.log('PASS  English and Chinese quote drafts, custom projects, warnings and native limits');
