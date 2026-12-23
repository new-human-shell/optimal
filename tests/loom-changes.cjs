'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const Project=require('../assets/project.js');

// Reuse the synthetic local account and server from workshop.cjs.
module.exports=async function exercise(page){
  const click=s=>page.locator(s).click();
  const open=async()=>{await click('#loom-agent');await page.waitForSelector('#ws-send')};
  const install=async()=>{await click('#ws-install');await page.waitForSelector('#ws-dialog',{state:'hidden'})};
  const example=t=>page.locator('#ws-examples button').filter({hasText:t}).click();
  const rendered=()=>page.locator('#panel').textContent();
  const readProject=async()=>{
    const [file]=await Promise.all([page.waitForEvent('download'),click('#save')]);
    return Project.decode(fs.readFileSync(await file.path()));
  };
  const setProposal=async(t)=>{
    await page.evaluate(t=>{window.mockProposal=t},t);
    await page.fill('#ws-ask','Local test');
    await click('#ws-send');
    await page.waitForFunction(()=>!document.querySelector('#ws-send').disabled);
  };
  await page.evaluate(()=>{
    const standard=window.Plan.command;
    window.Plan.command=(op,data)=>{
      if(op!=='extend')return standard(op,data);
      window.lastRequest=JSON.parse(data);
      setTimeout(()=>dispatchEvent(new CustomEvent('plan-result',{detail:{
        type:'extend',selected:0,accounts:[{signedIn:true,connected:true}],
        textModels:[{slug:'test-model',display:'Test model'}],result:JSON.stringify(window.mockProposal)
      }})),10);
    };
  });
  await open();await example('Pine scarf');
  await page.waitForSelector('#ws-preview canvas');
  assert.equal(await page.locator('#ws-preview canvas').count(),2);
  assert.match(await rendered(),/Baby wrap/);
  await install();assert.match(await rendered(),/Scarf/);
  assert.match(await page.textContent('#toast'),/verified/);
  let saved=await readProject();
  assert.deepEqual([saved.width,saved.length,saved.gsm,saved.nx,saved.ny],[35,180,160,560,420]);
  assert.equal(saved.warp,'#164C42');assert.equal(saved.art.palette[0],saved.warp);
  assert.equal(saved.bindings[0].name,'3/1 twill');
  await click('#undo');assert.match(await rendered(),/Baby wrap/);
  await click('#redo');assert.match(await rendered(),/Scarf/);
  await open();await setProposal({title:'Batch',changes:[
    {op:'brief',name:'A private title',appendNote:'Private project note'},
    {op:'repeat',mmW:100,mmH:200,nx:100,ny:200,maxFloat:8},
    {op:'region',region:2,rows:['10','01'],color:'#254362'},
    {op:'lift',end:2,pick:1,up:0},{op:'transform',kind:'cw'}
  ]});
  await install();saved=await readProject();
  assert.equal(saved.name,'A private title');assert.equal(saved.notes,'Private project note');
  assert.equal(saved.bindings[1].bits,'1001');assert.equal(saved.art.palette[1],'#254362');
  assert.deepEqual(saved.overrides,{19901:0});assert.equal(saved.maxFloat,8);
  await open();
  for(const change of [{op:'repeat',nx:12000,ny:12000},{op:'repeat',nx:10,endsPerCm:15},
    {op:'region',region:9,weave:'2/2 twill'},{op:'brief',width:5,unexpected:true},
    {op:'region',region:1,rows:['bad']},{op:'lift',pick:0,end:1,up:1},{op:'__proto__'}]){
    await setProposal({title:'Invalid',changes:[{op:'brief',name:'Unapproved'},change]});
    assert.equal(await page.isVisible('#ws-install'),false);
    assert.match(await page.textContent('#ws-message'),/No changes made/);
  }
  assert.equal(await page.textContent('#doc'),'A private title');
  for(const ui of [[{target:'agent',action:'share'}],[{target:'body',title:'bad'}],[{target:'agent',background:'url(https://invalid.test/)'}]]){
    await setProposal({title:'Invalid',ui});assert.equal(await page.isVisible('#ws-install'),false);
  }
  const request=await page.evaluate(()=>window.lastRequest);
  assert(request.instructions.length<=32000);assert.match(request.instructions,/pocket/);
  assert(!JSON.stringify(request).includes('Private project note'));
  assert(!JSON.stringify(request).includes('A private title'));
  await example('My studio controls');await install();
  const label=()=>page.locator('#loom-agent').getAttribute('aria-label');
  assert.equal(await label(),'My studio, Talk to agent');
  assert.match(await page.textContent('#toast'),/saved and checked/);
  await click('nav [data-act=Weave]');assert.match(await page.textContent('[data-act=yarn]'),/Choose yarns/);
  await open();await click('#ws-undo');await click('#ws-done');assert.equal(await label(),'Talk to agent, ChatGPT connected');
  await open();await click('#ws-undo');await click('#ws-done');assert.equal(await label(),'My studio, Talk to agent');
  await page.setViewportSize({width:320,height:700});await page.reload();
  await page.waitForSelector('#loom-agent.loom-edited');assert.equal(await label(),'My studio, Talk to agent');
  assert(await page.evaluate(()=>document.querySelector('header').scrollWidth<=innerWidth));
  await open();await example('Pocket study');await install();
  await page.waitForSelector('[data-guide=pocket].on');assert.match(await page.textContent('#body'),/Two layers/);
  await click('#x');
  await page.evaluate(()=>dispatchEvent(new CustomEvent('plan-result',{detail:{type:'status',selected:-1,accounts:[]}})));
  assert.equal(await label(),'Connect agent');
  console.log('Optimal passed: project batches, readback, undo, editable exports, rejection, privacy, connected controls and pocket sample.');
};
