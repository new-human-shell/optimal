'use strict';
// Dependency-free tests for the same imaging math as the Android WebView.
const P=require('../assets/photo.js');
const assert=require('node:assert/strict');
const eq=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,[a,b].join(' differs from '));
const image=(w,h,fn)=>{
 const d=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)d.set([...fn(x,y),255],(y*w+x)*4);
 return d;
};
const q=[[.07,.07],[.84,.15],[.95,.92],[.12,.83]];
assert.equal(P.valid(q),true);
assert.equal(P.valid([q[0],q[3],q[2],q[1]]),false);
assert.equal(P.valid([q[0],q[3],q[1],q[2]]),false);
assert.throws(()=>P.plan(200,100,[[0,0],[1,0],[0,0],[0,1]]));
assert.throws(()=>P.plan(0,800));
const grid=image(180,90,(x,y)=>[x,y,x^y]);
assert.deepEqual(P.resample(grid,P.plan(180,90)),grid);
const area=[[.25,.2],[.75,.2],[.75,.8],[.25,.8]];
const cropped=P.resample(grid,P.plan(180,90,area));
assert.deepEqual(cropped,image(90,54,(x,y)=>[x+45,y+18,(x+45)^(y+18)]));
const clockwise=P.resample(grid,P.plan(180,90,P.rotate(area),1));
assert.deepEqual(clockwise,image(54,90,(x,y)=>[y+45,71-x,(y+45)^(71-x)]));
function uv(p,x,y){
 const z=p.zx*x+p.zy*y+1;
 return [(p.xx*x+p.xy*y+p.xc)/z,(p.yx*x+p.yy*y+p.yc)/z];
}
// All four correspondences and every bilinear sample after each turn.
let rotated=q;
for(let turn=0;turn<4;turn++){
 const p=P.plan(180,90,rotated,turn,75);
 assert.equal(Math.max(p.w,p.h),75);
 const data=P.resample(grid,p);
 P.frame().forEach(([u,v],i)=>{
   const [x,y]=uv(p,u*p.w,v*p.h);
   const [xx,yy]=q[(i+4-turn)%4];
   eq(x,xx*180);eq(y,yy*90);
 });
 for(let y=0,i=0;y<p.h;y++)for(let x=0;x<p.w;x++,i+=4){
   const [a,b]=uv(p,x+.5,y+.5);
   assert.ok(Math.abs(data[i]+.5-a)<=.50000001);
   assert.ok(Math.abs(data[i+1]+.5-b)<=.50000001);
   assert.equal(data[i+3],255);
 }
 rotated=P.rotate(rotated);
}
// Shadows fade while fine gray pencil lines and large dark fills survive.
const w=640,h=200;
const paper=image(w,h,(x,y)=>{
 const light=120+115*x/w;
 const line=y===61 || x===44 || x>235&&x<395&&y>85&&y<170;
 const value=line?.60*light:light;
 return [value,value,value];
});
const art=paper.slice();P.clean(art,w,h,'color');assert.deepEqual(art,paper);
P.clean(paper,w,h,'pencil');
for(let x=0;x<w;x++){
 if(x===44)continue;
 assert.ok(paper[4*(w*10+x)]>239);
 assert.ok(paper[4*(w*61+x)]<140);
}
assert.ok(paper[4*(w*120+310)]<170);
const cloth=image(w,h,(x,y)=>[85+50*x/w,51+30*x/w,17+10*x/w]);
const before=cloth.slice();P.clean(cloth,w,h,'pattern');
assert.ok(cloth[0]>before[0]);
for(let i=0;i<cloth.length;i+=4){
 assert.ok(Math.abs(cloth[i]-5*cloth[i+2])<=6);
 assert.equal(cloth[i+3],255);
}
assert.doesNotThrow(()=>P.clean(new Uint8ClampedArray([0,0,0,255]),1,1,'pencil'));
console.log('PASS  Four-corner correction, rotation, unchanged artwork and local lighting compensation');
