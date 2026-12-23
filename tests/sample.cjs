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
 assert.ok(b.includes('No infant use')&&b.includes('书面确认'));
 console.log('PASS  Sample and full width body, '+m.up.length+' crossings, pocket='+pocket);
}
