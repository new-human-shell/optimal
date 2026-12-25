'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const Project=require('../assets/project.js');

// Reuse the synthetic local account and server from workshop.cjs.
module.exports=async function exercise(page){
  const click=s=>page.locator(s).click();
  const open=async()=>{await click('#loom-agent');await page.waitForSelector('#ws-send')};
  const install=async()=>{await click('#ws-install');await page.waitForSelector('#ws-dialog',{state:'hidden'})};
  const example=t=>require('./preview-fixture.cjs')(page,t);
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
        type:'extend',selected:0,accounts:[{email:'test@example.invalid',signedIn:true,connected:true}],
        textModels:[{slug:'test-model',display:'Test model'}],result:JSON.stringify(window.mockProposal)
      }})),10);
    };
  });
  // Exercise edits on the large Ice Plum artwork as well as the launcher default.
  await click('#more');await click('#body [data-act="ice"]');
  await page.locator('#panel h1:text-is("Ice Plum")').waitFor();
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
  // The Ice Plum artwork is 7.84 million pixels. Proposals must work at that
  // size and leave the old source, palette and manual lifts intact for Undo.
  await open();await example('Ripple');
  assert.match(await page.textContent('#ws-preview'),/Manual lifts cleared/);
  await install();
  let ripple=await readProject();
  assert.deepEqual([ripple.art.w,ripple.art.h,ripple.overrides],[512,512,{}]);
  for(const y of [0,64,130,191,256,500])for(const x of [0,7,245,510]){
    const dx=Math.round(512/12*Math.sin(4*Math.PI*y/512));
    const prevX=Math.floor(((x+dx+512)%512+.5)*saved.art.w/512);
    const prevY=Math.floor((y+.5)*saved.art.h/512);
    assert.equal(ripple.art.a[y*512+x],saved.art.a[prevY*saved.art.w+prevX]);
  }
  await click('#undo');
  assert.deepEqual(await readProject(),saved);
  await open();await example('Diamond lattice');await install();
  const diamond=await readProject();
  assert.deepEqual([diamond.art.w,diamond.art.h,diamond.bindings[1].size],[96,96,8]);
  assert.deepEqual([0,10,20,48].map(x=>diamond.art.a[48*96+x]),[2,1,2,0]);
  assert.equal(diamond.bindings[1].bits,('11001001'+'10011100'+'00110110'+'01100011').repeat(2));
  await click('#undo');
  await open();await setProposal({title:'Woven checks',changes:[
    {op:'pattern',w:12,h:16,palette:['#CC5544','#112233'],
      expr:['+',1,['%',['-',['floor',['/','x',3]],['floor',['/','y',4]]],2]]},
    {op:'region',region:1,draft:{size:5,expr:['<',['%',['+','x',['*',2,'y']],5],3]}},
    {op:'region',region:2,weave:'Plain weave'},
    {op:'repeat',nx:120,ny:160}
  ]});
  assert.equal(await page.locator('#ws-preview canvas').count(),2);
  await install();const checks=await readProject(),chart=Project.compile(checks);
  assert.deepEqual([checks.art.w,checks.art.h,checks.bindings.length],[12,16,2]);
  assert.equal(checks.bindings[0].size,5);
  for(let y=0;y<160;y++)for(let x=0;x<120;x++){
    const pick=159-y;
    const region=(Math.floor(x/30)+Math.floor(y/40))%2;
    assert.equal(chart.zone[y*120+x],region);
    assert.equal(chart.up[y*120+x],region?1-(x+pick)%2:+((x+2*pick)%5<3));
  }
  // Non-square artwork, wrapped coordinates and reading the unmodified
  // source even when the new expression would otherwise self-overwrite.
  await open();await setProposal({title:'Shift',changes:[
    {op:'pattern',expr:['if',['=','y',0],'src',['sample',['-','x',3],['+', 'y',16]]]}
  ]});await install();
  const shifted=await readProject();
  assert.deepEqual(shifted.bindings,checks.bindings);
  for(let i=0;i<192;i++)assert.equal(shifted.art.a[i],i<12?checks.art.a[i]:1-checks.art.a[i]);
  await click('#undo');await click('#undo');
  assert.deepEqual(await readProject(),saved);
  await open();
  for(const change of [{op:'repeat',nx:12000,ny:12000},{op:'repeat',nx:10,endsPerCm:15},
    {op:'region',region:9,weave:'2/2 twill'},{op:'brief',width:5,unexpected:true},
    {op:'region',region:1,rows:['bad']},{op:'lift',pick:0,end:1,up:1},{op:'__proto__'}]){
    await setProposal({title:'Invalid',changes:[{op:'brief',name:'Unapproved'},change]});
    assert.equal(await page.isVisible('#ws-install'),false);
    assert.match(await page.textContent('#ws-message'),/No changes made/);
  }
  for(const change of [
    {op:'pattern',expr:['__proto__','x','y']},{op:'pattern',expr:['/',1,0]},
    {op:'pattern',w:1,h:1,expr:9},{op:'pattern',w:1,h:1,expr:1.5},
    {op:'pattern',w:1,h:1,expr:0},{op:'pattern',expr:'unknown'},
    {op:'pattern',w:3001,h:3000,expr:1},{op:'pattern',w:3000,h:3000,expr:['+',1,['*',0,'x']]},
    {op:'pattern',palette:['bad'],expr:1},{op:'pattern',expr:['if',1,1,['eval','x']]},
    {op:'region',region:1,draft:{size:4,expr:2}},{op:'region',region:1,draft:{size:4,expr:'src'}},
    {op:'region',region:1,draft:{size:17,expr:0}},{op:'region',region:1,draft:{size:3,expr:0},rows:['1']}
  ]){
    await setProposal({title:'Invalid formula',changes:[change]});
    assert.equal(await page.isVisible('#ws-install'),false);
    assert.match(await page.textContent('#ws-message'),/No changes made/);
  }
  assert.equal(await page.textContent('#doc'),'A private title');
  for(const ui of [[{target:'agent',action:'share'}],[{target:'body',title:'bad'}],[{target:'agent',background:'url(https://invalid.test/)'}]]){
    await setProposal({title:'Invalid',ui});assert.equal(await page.isVisible('#ws-install'),false);
  }
  const request=await page.evaluate(()=>window.lastRequest);
  assert(request.instructions.length<=32000);assert.match(request.instructions,/pocket/);
  assert.match(request.instructions,/\bpattern\b/);assert.match(request.instructions,/\bdraft\b/);
  assert(!JSON.stringify(request).includes('Private project note'));
  assert(!JSON.stringify(request).includes('A private title'));
  await example('My studio controls');await install();
  const label=()=>page.locator('#loom-agent').getAttribute('aria-label');
  assert.equal(await label(),'My studio, Talk to agent');
  assert.match(await page.textContent('#toast'),/saved and checked/);
  await click('nav [data-act=Weave]');assert.match(await page.textContent('[data-act=yarn]'),/Choose yarns/);
  await open();await click('#ws-undo');await click('#ws-done');assert.equal(await label(),'Talk to agent, ChatGPT connected');
  await open();await click('#ws-undo');await click('#ws-done');assert.equal(await label(),'My studio, Talk to agent');
  // A persistent program can construct a draft from live inputs. The
  // preview must be approved separately from installing the tool.
  await open();await example('Twill studio');
  assert(await page.locator('#ws-preview .program-view button').isDisabled());
  await install();
  const studio=page.locator('[data-workshop="weave"] .program-view');
  const over=studio.getByLabel('Warp over');
  await over.fill('16');assert(await studio.locator('button').isDisabled());
  await over.fill('5');await studio.getByLabel('Reverse diagonal').check();
  await studio.getByText('Preview · 5/2 twill').click();
  await page.waitForSelector('#ws-tool-review canvas');await click('#ws-done');
  assert.deepEqual(await readProject(),saved);
  await studio.getByText('Preview · 5/2 twill').click();await click('#ws-tool-review button');
  const twill=await readProject();
  assert.equal(twill.bindings[0].size,7);assert.deepEqual(twill.overrides,saved.overrides);
  for(let i=0;i<49;i++)assert.equal(+twill.bindings[0].bits[i],+((i%7+7-Math.floor(i/7))%7<5));
  await click('#undo');assert.deepEqual(await readProject(),saved);
  await page.setViewportSize({width:320,height:700});await page.reload();
  await page.waitForSelector('#loom-agent.loom-edited');assert.equal(await label(),'My studio, Talk to agent');
  await click('nav [data-act=Weave]');assert.equal(await over.inputValue(),'5');
  assert(await studio.getByLabel('Reverse diagonal').isChecked());
  assert(await page.evaluate(()=>document.querySelector('header').scrollWidth<=innerWidth));
  await open();await example('Pocket study');await install();
  await page.waitForSelector('[data-guide=pocket].on');assert.match(await page.textContent('#body'),/Two layers/);
  await click('#x');
  await page.evaluate(()=>dispatchEvent(new CustomEvent('plan-result',{detail:{type:'status',selected:-1,accounts:[]}})));
  assert.equal(await label(),'Connect agent');
  console.log('Optimal passed: parametric textiles, custom bindings, project batches, readback, undo, editable exports, rejection, privacy, connected controls and pocket sample.');
};
