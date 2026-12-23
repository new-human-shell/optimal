// Runs inside the existing offline Playwright harness, always with dummy
// external handlers. Nothing is uploaded and no draft email leaves Chrome.
const assert=require('node:assert/strict');
const path=require('node:path');
module.exports=async({page,build,shot,tap,wait})=>{
 const sel=name=>'button[data-guide="'+name+'"]';
 // The UI tap and CPU-intensive export are separate waits. Building a
 // 4.6 M-cell double cloth and passing all 13 MB to Java can take longer.
 const ready=async name=>{
   try{await page.locator('#busy').waitFor({state:'hidden',timeout:30000})}
   catch(e){throw new Error(name+' did not finish: '+e.message)}
 };
 const press=async name=>{await tap(sel(name));await ready(name)};
 const open=async()=>{await tap('#panel [data-act=hello]');await wait(sel('next'));await ready('open')};
 const get=async(name,file)=>{
   const [d]=await Promise.all([page.waitForEvent('download',{timeout:30000}),press(name)]);
   assert.equal(d.suggestedFilename(),file);
   await d.saveAs(path.join(build,file));
 };
 const previous=await page.locator('#doc').textContent();
 await open();await shot('hello');
 await press('next');await press('ink');await press('joins');await press('tile');await shot('repeat');
 await press('next');await press('pocket');await press('flip');await shot('pocket');
 await press('next');await tap('#example');await shot('draft');
 assert.match(await page.locator('#body').textContent(),/4,608,000/);
 await get('cad','Ice-Plum-Pocket.ada');await press('next');await shot('handoff');
 await get('zip','Ice-Plum-Pocket.zip');await press('quote');await shot('letter');
 await press('chinese');assert.match(await page.inputValue('#mail-body'),/双层换层/);
 await page.fill('#mail-to','example@example.com');await press('english');
 assert.match(await page.inputValue('#mail-body'),/two-layer pocket/);
 assert.equal(await page.inputValue('#mail-to'),'example@example.com');
 await page.evaluate(()=>{
   window.Native={begin:(n,t,a)=>{window.captured=[n,t,a];return true},
     append:b=>!!b,finishQuote:(to,subject,body)=>{window.captured.push(to,subject,body);return true}};
 });
 await press('next');
 const recorded=await page.evaluate(()=>{delete window.Native;return window.captured});
 assert.deepEqual(recorded.slice(0,4),['Ice-Plum-Pocket.zip','application/zip','share','example@example.com']);
 assert.match(recorded[5],/2400 ends and 1920 picks/);
 await press('back');await press('proof');await get('yard','Ice-Plum-Morris-1yd.png');
 await get('ee','Ice-Plum-EE-Artwork.zip');await press('back');await press('next');
 await wait('#mask','hidden');assert.equal(await page.locator('#doc').textContent(),previous);
 await page.setViewportSize({width:320,height:580});await open();await press('jump');
 assert.ok(await page.evaluate(()=>document.getElementById('body').scrollWidth<=document.getElementById('body').clientWidth+1));
 await get('zip','Ice-Plum-Single.zip');await press('quote');
 assert.match(await page.inputValue('#mail-body'),/1200 ends and 960 picks/);
 await page.evaluate(()=>window.loomBack());await press('next');
 await wait('#mask','hidden');assert.equal(await page.locator('#doc').textContent(),previous);
 console.log('PASS  Hello World, both drafts, quote preview, local share handoff and two proof formats');
};
