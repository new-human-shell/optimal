'use strict';
const S=require('../assets/sample.js'),E=require('../assets/engine.js');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const bytes=fs.readFileSync(path.join(__dirname,'../assets/ice.tif'));
for(const pocket of [false,true]){
 const d=S.design(bytes,pocket),{m,p}=d;
 assert.equal(p.nx,pocket?2400:1200);assert.equal(p.ny,pocket?1920:960);
 const w=E.readBmp(S.width(d));
 assert.equal(w.nx,p.nx*2);assert.equal(w.ny,p.ny);
 for(let y=0;y<w.ny;y++)for(let x=0;x<w.nx;x++){
   const v=m.up[y*m.nx+x%m.nx];
   if(w.up[y*w.nx+x]!==v)assert.fail('Width repeat mismatch');
 }
 assert.equal(m.worst.len,pocket?3:4);
 if(!pocket)assert.deepEqual(m.bytes,new Uint8Array(fs.readFileSync(path.join(__dirname,'../reference/LD-W01-Trial-1200x960.bmp'))));
 else{
   // Reconstruct each pick from its physical index, independent of the compiler.
   const {a,w,h}=p.art;
   for(let pick=0;pick<m.ny;pick++)for(let end=0;end<m.nx;end++){
     const pairX=end>>1,pairY=pick>>1;
     const source=a[Math.floor((959.5-pairY)*h/960)*w+Math.floor((pairX+.5)*w/1200)];
     const top=+(source===2);
     const expected=(end&1)===(pick&1)?+((pairX&1)===(pairY&1)):+((end&1)===top);
     if(m.up[(m.ny-1-pick)*m.nx+end]!==expected)assert.fail('Layer assignment mismatch');
   }
 }
 const b=S.brief(d);
 assert.ok(b.includes('SAMPLE INQUIRY'));
 assert.ok(b.includes('safe before carrying a baby')&&b.includes('书面确认'));
 console.log('PASS  Sample and full width body, '+m.up.length+' crossings, pocket='+pocket);
}
const P=require('../assets/project.js'),{spawnSync}=require('node:child_process');
const preview=Buffer.from(
 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
const parsed=String.raw`
import io,json,sys,zipfile
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as z:
    assert z.testzip() is None
    info=json.loads(z.read('specs.json'))
    assert ('body.bmp' in z.namelist())==(info['bodyEnds'] is not None)
    assert ('draft.ada' in z.namelist())==(info['files']['cad'] is not None)
    assert info['files']['map'] in z.namelist()
    assert info['product'] in z.read('START-HERE.txt').decode('utf8')
    try:
        from PIL import Image
    except ImportError:
        Image=None
    if Image:
        for name,dims in [('repeat.tif',(info['artwork']['width'],info['artwork']['height'])),
                          (info['files']['map'],(info['map']['w'],info['map']['h']))]:
            img=Image.open(io.BytesIO(z.read(name)))
            assert img.size==dims
            img.load()
    print(json.dumps(z.namelist()))
`;
function archive(d){
 const bytes=Buffer.from(S.make(d,preview,preview));
 const res=spawnSync('python3',['-c',parsed],{input:bytes,encoding:'utf8'});
 assert.equal(res.status,0,res.stderr);
 const files={};
 let i=0;
 for(const name of JSON.parse(res.stdout)){
   const size=bytes.readUInt32LE(i+18);
   const offset=i+30+bytes.readUInt16LE(i+26)+bytes.readUInt16LE(i+28);
   files[name]=bytes.subarray(offset,offset+size);i=offset+size;
 }
 const spec=JSON.parse(files['specs.json']), {p,m}=d;
 const text=files['START-HERE.txt'].toString();
 assert.doesNotMatch(text,/Ice Plum|Pale gold|Navy|baby|背巾|250 g|35 cm/i);
 assert.ok(text.includes('绸缎')&&text.includes('Wool')&&text.includes('Cranberry'));
 const repeat=E.tiff(files['repeat.tif']);
 assert.deepEqual(repeat.a,p.art.a);
 assert.deepEqual(E.readBmp(files['lift.bmp']).up,m.up);
 assert.deepEqual(Uint8Array.from(JSON.parse(files['draft.ada']).draft_nodes[0].compressed_draft.compressed_drawdown),m.up);
 if(p.pocket){
   const mask=E.tiff(files['exchange.tif']);
   assert.equal(mask.w,m.faceW);assert.equal(mask.h,m.faceH);
   assert.deepEqual(mask.a,Uint8Array.from(m.face,x=>1-x));
 }else assert.deepEqual(E.tiff(files['zones.tif']).a,m.zone);
 return {files,spec,text};
}
const art={w:301,h:107,palette:['#fefcf8','#800000','#001222','#FFFFFF','#112a9e','#ff6020','#eedabc','#22ff66'],
  a:Uint8Array.from({length:301*107},(_,i)=> (i%301>>>5) % 8)};
const p=P.newProject(art,'绸缎 marbled scarf');
Object.assign(p,{width:90,length:160,mmW:300,mmH:145.5,product:'Scarf',fiber:'Wool',gsm:175,
  warpSpec:'Cranberry',weftSpec:'Ivory',warp:'#800000',weft:'#fefcf8',notes:'Soft finish',nx:201,ny:163});
const old=P.compile(p);
p.overrides[44]=1-old.up[44];
const base=P.encode(p);
const single=S.from(p);
assert.equal(single.tag,'绸缎-marbled-scarf-Single');
assert.equal(single.bodyRepeats,3);
assert.equal(single.m.up[44],p.overrides[44]);
const sc=archive(single);
assert.equal(sc.spec.map.overrides[44],p.overrides[44]);
assert.equal(sc.spec.bodyEnds,p.nx*3);
assert.equal(sc.spec.finishedPicksPerCm,1630/145.5);
assert.ok(sc.files['repeat.tif'].length<art.a.length);
const all=E.readBmp(sc.files['body.bmp']);
for(let i=0;i<all.up.length;i++)assert.equal(all.up[i],single.m.up[Math.floor(i/all.nx)*p.nx+i%p.nx]);
assert.equal(sc.spec.notes,p.notes);
const indices=S.regions(p);
assert.ok(indices.includes(1)&&!indices.includes(0));
const choices=[2,4,6,7],double=S.from({...p,width:72},true,choices);
assert.equal(double.cad,true);
assert.equal(double.bodyRepeats,0);
assert.equal(S.width(double),null);
assert.deepEqual(double.pocketRegions,choices);
const {m}=double;
assert.equal(m.faceW,200);assert.equal(m.faceH,162);
assert.equal(m.nx,400);assert.equal(m.ny,324);
assert.ok(double.changes.length>=3);
assert.deepEqual(double.p.overrides,{});
assert.deepEqual(P.encode(p),base);
for(let y=0;y<m.faceH;y++)for(let x=0;x<m.faceW;x++){
 const pick=m.faceH-1-y, row=Math.floor((y+.5)*art.h/m.faceH);
 const v=art.a[row*art.w+Math.floor((x+.5)*art.w/m.faceW)];
 const t=2*y*m.nx+2*x;
 assert.equal(m.up[t],+choices.includes(v));
 assert.equal(m.up[t+m.nx+1],+!choices.includes(v));
 assert.equal(m.up[t+1],1-((pick+x)&1));
 assert.equal(m.up[t+m.nx],m.up[t+1]);
}
const pc=archive(double);
assert.ok(!pc.files['body.bmp']);
assert.equal(pc.spec.map.w,m.faceW);
assert.equal(pc.spec.yarns[0].description,'Cranberry');
const blank=P.newProject({w:3,h:5,a:new Uint8Array(15),palette:['#777777']});
assert.throws(()=>S.from(blank,true),/two visible/);
for(const invalid of [[],[0,1,2,3,4,5,6,7],[11],[.5],[-1],['0']])assert.throws(()=>S.from(p,true,invalid));
const unbound=S.from({...p,overrides:{},bindings:p.bindings.map(()=>({bits:'1',size:1,name:'Raised'}))});
assert.equal(unbound.m.worst.len,Infinity);
assert.equal(S.info(unbound).longestRun,'unbound');assert.ok(unbound.warnings.length);
const detailed={...p,nx:3000,ny:2200,width:1200,overrides:{}};
const capped=S.from(detailed,true,[1]);
assert.ok(capped.m.up.length<=6250000);
assert.ok(capped.m.faceW%2===0&&capped.m.faceH%2===0&&capped.cad&&capped.changes.length);
assert.equal(capped.bodyRepeats,0);
const large=S.from(detailed);
assert.equal(large.cad,false);
assert.equal(large.bodyRepeats,0);
assert.equal(S.info(large).files.cad,null);
assert.doesNotMatch(S.brief(large),/draft\.ada|body\.bmp/);
assert.deepEqual(S.regions(S.design(bytes).source),[0,1]);
console.log('PASS  Variable single and pocket CAD handoffs, separation, manual lifts, real chart sizes, unbound lines and oversized drafts');
