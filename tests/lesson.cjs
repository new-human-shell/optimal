'use strict';
// This runs inside the local mobile harness with a fake Android share bridge.
// No photo, order, draft or email is ever sent out of the browser.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');

// Pack.zip stores each file verbatim. Inspect the actual exported sample so
// a cached example could not pass simply by having the expected filename.
function readPackage(file){
  const bytes=fs.readFileSync(file), entries=new Map();
  assert.equal(bytes.readUInt32LE(bytes.length-22),0x06054b50);
  for(let at=0;bytes.readUInt32LE(at)===0x04034b50;){
    assert.equal(bytes.readUInt16LE(at+8),0);
    const size=bytes.readUInt32LE(at+18),n=bytes.readUInt16LE(at+26),x=bytes.readUInt16LE(at+28);
    const key=bytes.toString('utf8',at+30,at+30+n);
    at+=30+n+x;
    entries.set(key,bytes.subarray(at,at+size));at+=size;
  }
  for(const name of ['START-HERE.txt','specs.json','repeat.tif','lift.bmp','front.png','reverse.png'])
    assert.ok(entries.get(name)?.length,name+' missing from '+file);
  return {entries,spec:JSON.parse(entries.get('specs.json').toString())};
}
module.exports=async({page,build,shot,tap,wait})=>{
  const sel=name=>'button[data-guide="'+name+'"]';
  const photo=name=>'button[data-photo="'+name+'"]';
  const ready=async name=>{
    try{await page.locator('#busy').waitFor({state:'hidden',timeout:30000})}
    catch(e){throw new Error(name+' did not finish: '+e.message)}
  };
  const press=async name=>{await tap(sel(name));await ready(name)};
  const open=async()=>{await tap('#panel [data-act=hello]');await wait(sel('next'));await ready('open')};
  const previous=await page.locator('#doc').textContent();
  const exit=async()=>{
    await tap('#x');await wait('#mask','hidden');
    assert.equal(await page.locator('#doc').textContent(),previous,'Preview changed the open project');
  };
  const fits=async stage=>{
    for(const id of ['body','actions','sheethead']){
      const [used,available]=await page.locator('#'+id).evaluate(el=>[el.scrollWidth,el.clientWidth]);
      assert.ok(used<=available+1,stage+' overflows #'+id+' at '+used+'/'+available);
    }
  };
  const get=async(name,file)=>{
    const [d]=await Promise.all([page.waitForEvent('download',{timeout:30000}),press(name)]);
    assert.equal(d.suggestedFilename(),file);
    const local=path.join(build,file);
    await d.saveAs(local);
    return local;
  };
  await open();await shot('hello');
  await press('factories');
  const mills=page.locator('#mill-results input'),m=k=>'[data-mill="'+k+'"]';
  assert.equal(await mills.count(),5);
  assert.ok(await page.isDisabled(m('copy')));
  await tap(m('all'));
  assert.equal((await page.inputValue('#mill-text')).split(', ').length,5);
  await tap(m('clear'));await tap('#mill-results input[value=matex]');
  await tap(m('more'));assert.equal(await mills.count(),10);
  const descriptions=await page.locator('.mill-detail').allTextContents();
  assert.equal(descriptions.length,10);assert.ok(descriptions.every(v=>v.length>25));
  await tap('#mill-results input[value=qifu]');await tap(m('more'));
  assert.equal(await mills.count(),6);
  await shot('factories');await fits('factory list');
  const list='info@matexexports.com, textile430@qifu2023.com';
  assert.equal(await page.inputValue('#mill-text'),list);
  await page.context().grantPermissions(['clipboard-read','clipboard-write']);
  await tap(m('copy'));await page.waitForFunction(()=>document.querySelector('#mill-status').textContent.startsWith('Copied 2'));
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),list);
  await page.context().clearPermissions();await tap(m('return'));
  await press('next');assert.equal(await page.inputValue('#gtitle'),'Angora Rabbit');await exit();
  await open();await press('ice');await press('ink');await press('joins');await press('tile');await shot('repeat');
  await press('next');await press('pocket');await press('flip');await shot('pocket');
  await press('next');await tap('#example');await shot('draft');
  assert.match(await page.locator('#body').textContent(),/4,608,000/);
  await get('cad','Ice-Plum-Pocket.ada');await press('next');await shot('handoff');
  await get('zip','Ice-Plum-Pocket.zip');await press('quote');await shot('letter');
  await press('factories');assert.equal(await mills.count(),6);await tap(m('clear'));assert.equal(await mills.count(),5);
  await tap(m('return'));await press('chinese');assert.match(await page.inputValue('#mail-body'),/双层换层/);
  await page.fill('#mail-to','example@example.com');await press('english');
  assert.match(await page.inputValue('#mail-body'),/two-layer pocket/);
  assert.equal(await page.inputValue('#mail-to'),'example@example.com');
  await page.evaluate(()=>{
    window.Native={begin:(n,t,a)=>{window.captured=[n,t,a];window.chunks=0;return true},
      append:b=>(window.chunks++>0||b.startsWith('UEsDB')),
      finishQuote:(to,subject,body)=>{window.captured.push(to,subject,body,window.chunks);return true}};
  });
  await press('next');
  const recorded=await page.evaluate(()=>{delete window.Native;return window.captured});
  assert.deepEqual(recorded.slice(0,4),['Ice-Plum-Pocket.zip','application/zip','share','example@example.com']);
  assert.match(recorded[5],/2400 ends and 1920 picks/);assert.ok(recorded[6]>1);
  await press('back');await press('proof');await get('yard','Ice-Plum-Morris-1yd.png');
  await get('ee','Ice-Plum-EE-Artwork.zip');await press('back');await exit();

  await page.setViewportSize({width:320,height:580});
  await tap('#more');await tap('#body [data-act=factories]');await wait(m('more'));await ready('factory picker');await fits('narrow picker');
  await tap(m('more'));await fits('all ten');await tap(m('return'));await wait('#mask','hidden');
  await open();await fits('start');await press('jump');await fits('files');
  await get('zip','Ice-Plum-Single.zip');await press('next');
  assert.match(await page.inputValue('#mail-body'),/1200 ends and 960 picks/);
  await page.evaluate(()=>window.loomBack());await wait(sel('zip'));await exit();
  await open();await press('current');
  assert.equal(await page.inputValue('#gtitle'),previous);
  await page.fill('#gtitle','Temporary only');await press('edit');await wait(sel('keep'));await exit();
  await open();await press('study');await wait('#prep');await exit();

  // Start with a file in the device picker. The synthetic drawing is bundled
  // with the app, but follows exactly the same input path as a user file.
  const drawing=path.join(__dirname,'../assets/line.svg');
  await open();await page.setInputFiles('#pick',drawing);await wait('#prep');await ready('photo');
  await tap(photo('pencil'));await tap(photo('rotate'));await fits('photo');
  await tap(photo('crop'));
  const dot=page.locator('#prep [data-corner="0"]');
  const start=await dot.evaluate(el=>el.style.left);
  await dot.press('ArrowRight');assert.notEqual(await dot.evaluate(el=>el.style.left),start);
  await tap(photo('crop'));await wait(photo('pencil')+'[aria-pressed="true"]');await shot('photo');
  await press('next');await wait('#glayout');
  await page.selectOption('#glayout','stagger');await ready('stagger');
  await page.fill('#gtitle','Mei 梅');await fits('custom repeat');await shot('custom-repeat');
  await tap('#body details:has(#gproduct) > summary');
  await page.fill('#gw','77.25');await page.fill('#gl','189');await page.fill('#ggsm','185');
  await page.fill('#gfiber','Wool');await page.fill('#gproduct','Scarf');
  await page.fill('#gwarp','#234567');await fits('custom sizes');
  await press('next');await press('pocket');
  const layers=()=>page.locator('button[data-guide^="region-"]').evaluateAll(buttons=>
    buttons.map(b=>({id:b.dataset.guide,a:b.classList.contains('on')})));
  const before=await layers();
  assert.ok(before.length>=2);
  if(before.length>2){
    const group=before.filter(b=>b.a).length>1;
    await press(before.find(b=>b.a===group).id);
  }else await press('invert');
  const after=await layers();
  assert.notDeepEqual(after,before);
  await press('flip');await fits('custom pocket');
  await press('next');await wait(sel('cad'));await fits('threads');
  await press('next');
  const {entries,spec}=readPackage(await get('zip','Mei-梅-Pocket.zip'));
  assert.equal(spec.name,'Mei 梅');
  assert.deepEqual(spec.regions.map((s,i)=>s==='A facing'?'region-'+i:null).filter(Boolean),
    after.filter(b=>b.a).map(b=>b.id));
  assert.equal(spec.product,'Scarf');assert.equal(spec.yarns[0].color,'#234567');
  assert.deepEqual(spec.finishedTarget,{widthCm:77.25,lengthCm:189,gsm:185,fiber:'Wool'});
  assert.ok(entries.get('exchange.tif')?.length&&entries.get('draft.ada')?.length);
  assert.equal(entries.has('zones.tif'),false);
  assert.ok(!entries.get('START-HERE.txt').includes('Ice Plum'));
  await press('next');await press('chinese');await fits('mail');
  assert.match(await page.inputValue('#mail-sub'),/Mei 梅/);
  const body=await page.inputValue('#mail-body');
  assert.match(body,/双层换层/);assert.ok(body.includes(spec.ends+' 经 × '+spec.picks+' 纬'));
  for(const value of ['77.25 × 189 cm','Wool','Scarf','#234567'])assert.ok(body.includes(value),value);
  assert.doesNotMatch(body,/Ice Plum|冰梅|婴儿背巾/);await shot('custom-letter');await exit();

  // Use actual raster bytes for the camera path and simulated Android share.
  const snap={name:'camera.png',mimeType:'image/png',buffer:entries.get('front.png')};
  await open();assert.equal(await page.getAttribute('#camera','capture'),'environment');
  await page.setInputFiles('#camera',snap);await wait('#prep');await ready('camera');
  await wait(photo('pencil')+'[aria-pressed="true"]');
  await tap(photo('pattern'));await wait(photo('pattern')+'[aria-pressed="true"]');await exit();
  await page.evaluate(async()=>{
    const image=await (await fetch('optimal.webp')).blob();
    const detail=new File([image],'from-agent.webp',{type:'image/webp'});
    window.dispatchEvent(new CustomEvent('loom-image',{detail}));
  });
  await wait('#prep');await ready('shared image');
  await wait(photo('color')+'[aria-pressed="true"]');await exit();
  console.log('PASS  Wrap guide, arbitrary drawing to pocket ZIP and Chinese quote, camera, shared image, proofs and local chooser bridge');
};
