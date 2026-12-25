/* Run from the repo root with playwright-core and CHROME_PATH. */
'use strict';
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const assets=path.resolve(__dirname,'..','assets');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const p=await browser.newPage({viewport:{width:360,height:790},isMobile:true,hasTouch:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(5000);
    await p.route('**/*',route=>{
      const f=path.resolve(assets,'.'+new URL(route.request().url()).pathname);
      if(!f.startsWith(assets+'/')||!fs.existsSync(f))return route.abort();
      return route.fulfill({path:f});
    });
    await p.addInitScript(()=>{
      window.requests=[];
      window.Plan={command(type,json){
        const packet={type,selected:0,accounts:[{connected:true,signedIn:true}],textModels:[{slug:'fixture'}]};
        if(type==='extend'){
          requests.push(JSON.parse(json));
          if(requests.length===1){
            packet.reason='HTTP 429 · subscription_sharing_usage_limit_exceeded';
            packet.message='Usage limit';
          }else packet.result=JSON.stringify({title:'Sample',place:'home',blocks:[
            {type:'program',key:'game',init:{points:0,player:''},view:[
              {type:'input',label:'Player',key:'player'},
              {type:'text',text:['cat','User ', '$player']},
              {type:'text',text:['cat','Points ', '$points']},
              {type:'button',label:'Advance',disabled:['=','$player',''],repeat:20,until:['>=','$points',10],
               steps:[{points:['+','$points',1]},{points:['*','$points',2]}]}
            ]}
          ]});
        }
        setTimeout(()=>window.dispatchEvent(new CustomEvent('plan-result',{detail:packet})),15);
      }};
    });
    await p.goto('https://local.test/index.html');
    await p.click('#loom-agent');
    await p.fill('#ws-ask','Build a counter');
    await p.click('#ws-send');
    await p.click('#ws-account-name');
    await p.waitForSelector('#ws-credits[open] #ws-retry');
    assert.match(await p.innerText('#ws-credits'),/100%/);
    assert.equal(await p.inputValue('#ws-ask'),'Build a counter');
    await p.locator('#ws-credits button').first().click();
    await p.waitForFunction(()=>document.querySelector('#ws-status').textContent.includes('After checking'));
    assert.equal(await p.evaluate(()=>requests.length),1);
    await p.click('#ws-retry');
    await p.click('#ws-install');
    const requests=await p.evaluate(()=>window.requests);
    assert.equal(requests.length,2);
    assert.equal(requests[0].input,requests[1].input);
    assert.match(requests[1].instructions,/program block/);
    assert.match(requests[1].instructions,/\bscan\b/i);
    assert.match(requests[1].instructions,/\bcall\b/i);
    assert.match(requests[1].instructions,/changes array/i);
    assert(requests[1].instructions.length<=32000);
    const score=p.locator('[data-workshop] .program-view').first();
    const button=score.getByText('Advance');
    const field=score.locator('input[type=text]');
    assert(await button.isDisabled());
    await field.focus();
    await p.keyboard.type('Example');
    assert.equal(await field.inputValue(),'Example');
    assert(await field.evaluate(el=>el===document.activeElement));
    assert.match(await score.innerText(),/User Example/);
    assert(await button.isEnabled());
    await button.click();
    assert.match(await score.innerText(),/Points 14/);
    await p.reload();
    assert.match(await score.innerText(),/Points 14/);
    // Cut planner is a local definition, with the same validation as a model's reply.
    await p.click('#loom-agent');
    await require('./preview-fixture.cjs')(p,'Cut planner');
    assert.match(await p.innerText('#ws-preview'),/Cut 1 at 210 cm/);
    assert.match(await p.innerText('#ws-preview'),/Cut 2 at 700 cm/);
    assert(await p.locator('#ws-preview .program-view button').isDisabled());
    await p.click('#ws-install');
    const planner=p.locator('[data-workshop] .ws-card').filter({hasText:'Cut planner'});
    const cuts=planner.locator('input');
    const preview=planner.getByRole('button',{name:'Preview · Set project length'});
    await cuts.fill('35, aa');
    assert.match(await planner.innerText(),/positive lengths/);
    assert(!await preview.isVisible());
    await cuts.fill('35, 65, 77');
    assert.match(await planner.innerText(),/Cut 3 at 210 cm/);
    await p.reload();
    assert.equal(await cuts.inputValue(),'35, 65, 77');
    const projectLength=async n=>assert((await p.textContent('#panel')).includes('70 × '+n+' cm'));
    await preview.click();
    assert.match(await p.innerText('#ws-tool-review'),/Length \(cm\)/);
    assert(!await p.isVisible('#ws-send'));
    await projectLength(460);
    await p.click('#ws-done');
    await projectLength(460);
    await preview.click();
    await p.click('#ws-tool-review button');
    await projectLength(210);
    await p.click('#undo');
    await projectLength(460);
    assert.equal(await p.evaluate(()=>requests.length),0);
    await planner.getByRole('button',{name:'Edit',exact:true}).click();
    const json=await p.inputValue('#ws-json');
    assert(!json.includes('35, 65, 77'));
    assert(!json.includes('"length": 210'));
    await p.click('#ws-new');
    await p.click('#ws-source summary');
    const propose=async opts=>{
      const block={type:'program',key:'t',init:{base:7,result:0},view:[{type:'text',text:'$base'}],...opts};
      await p.fill('#ws-json',JSON.stringify({title:'Scoped functions',place:'home',blocks:[block]}));
      await p.click('#ws-check');
    };
    const fn=(body,...params)=>({params,body});
    const show=text=>[{type:'text',text}];
    const btn=options=>[{type:'button',label:'Run',...options}];
    const bad=[
      {functions:{f:fn(['call','g']),g:fn(['call','f'])}},
      {functions:{f:fn(1,'x','x')}},
      {functions:{f:fn('$x','x')},view:show(['call','f'])},
      {functions:{f:fn('$item')}},
      {functions:{f:fn('$missing')}},
      {view:show(['call','unknown'])},
      {view:show(['let','constructor',1,2])},
      {view:show(['reduce',['list',1],0,'$missing'])},
      {view:btn({changes:[{op:'unknown'}]})},
      {view:btn({changes:[{op:'brief',unknown:1}]})},
      {view:btn({changes:[{op:'brief',length:5}],set:{base:0}})},
      {view:btn({changes:[{op:'brief',length:5}],repeat:1})}
    ];
    for(const spec of bad){
      await propose(spec);
      assert(!await p.isVisible('#ws-install'),JSON.stringify(spec));
      assert((await p.innerText('#ws-message')).length>0);
    }
    await propose({
      functions:{
        add:fn(['+','$base','$x'],'x'),
        results:fn(['let','base',100,['map',['list',3,9],['call','add','$item']]])
      },
      view:[
        ...show(['cat','Mapped ',['join',['call','results'],',']]),
        ...show(['cat','Seed ',['reduce',['list'],42,['+','$acc','$item']]]),
        ...show(['cat','Fold ',['reduce',['list',1,2,3],0,['+',['*',10,'$acc'],'$item']]]),
        ...show(['cat','Base ','$base']),
        ...btn({steps:[{base:12},{result:['sum',['map',['range',400],['sum',['map',['range',400],'$item']]]]}]}),
        {type:'button',label:'Invalid length',changes:[{op:'brief',width:50,length:['-',0,'$base']}]}
      ]
    });
    await p.click('#ws-install');
    const card=p.locator('[data-workshop] .ws-card').filter({hasText:'Scoped functions'});
    assert.match(await card.innerText(),/Mapped 10,16/);
    assert.match(await card.innerText(),/Seed 42/);
    assert.match(await card.innerText(),/Fold 123/);
    await card.getByText('Run',{exact:true}).click();
    assert.match(await card.locator('[role=alert]').innerText(),/too many steps|less output/);
    assert.match(await card.innerText(),/Base 7/);
    await card.getByText(/Invalid length/).click();
    assert.match(await card.locator('[role=alert]').innerText(),/Invalid length/);
    assert.equal(await p.locator('#ws-tool-review').count(),0);
    await projectLength(460);
    await p.reload();
    assert.match(await card.innerText(),/Base 7/);
    assert.deepEqual(errors,[]);
    console.log('Usage recovery, persistence, scoped functions, bounded folds, cut planner, private preview, apply, undo and rejection passed.');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
