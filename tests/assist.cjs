// No real sign-in, API call, photo or network needed.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {parse}=require('../assets/assist.js');
const good={name:'梅花',note:'Check the lower petals.',crop:[0,.1,1,.9],mode:'ink',
  colors:4,faint:20,solid:122,layout:'motif',warp:'#0B182A',weft:'#FAD879'};
const reply=JSON.stringify(good);
const read=change=>parse(JSON.stringify({...good,...change}));
assert.deepEqual(parse(reply),good);
assert.deepEqual(parse('`'+'``json\n'+reply+'\n```'),good);
for(const mode of ['ink','tone','color'])for(const layout of ['motif','mirror','tile','stagger'])
  assert.deepEqual(read({mode,layout}),{...good,mode,layout});
assert.deepEqual(read({warp:good.weft.toLowerCase(),weft:good.warp,extra:'ignored'}),good);
assert.equal(read({name:'  a\n \u202eb <i>  '}).name,'a b i');
assert.equal(read({note:'花'.repeat(400)}).note.length,220);
for(const invalid of [null,42,reply+' code',' '.repeat(16001),'{}','null','{"__proto__":{}}','false'])
  assert.throws(()=>parse(invalid),/invalid/);
for(const patch of [
  {name:{}},{note:''},{note:undefined},{warp:'black'},{warp:good.weft},{weft:'#888'},
  {crop:[0,-1,1,1]},{crop:[1,0,0,1]},{crop:[0,0,.001,.7]},{crop:[0,0,1,2]},{crop:[0,0,1]},
  {mode:'constructor'},{layout:'__proto__'},{layout:'diagonal'},{colors:'4'},{colors:9},
  {colors:1},{faint:0},{solid:221},{solid:40,faint:50},{faint:100},{solid:'42'}
])assert.throws(()=>read(patch),/invalid/);
console.log('AI setting validation passed.');

async function browserTest(){
  const {chromium}=require('playwright-core');
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
  try{
    const page=await browser.newPage({viewport:{width:320,height:740},isMobile:true,hasTouch:true});
    page.setDefaultTimeout(3000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{errors.push('Unexpected network request');return route.abort()});
    await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><article class="guide"><div id="body"></div></article>');
    for(const file of ['style.css','guide.css','assist.css'])
      await page.addStyleTag({path:path.join(__dirname,'../assets',file)});
    await page.addScriptTag({path:path.join(__dirname,'../assets/assist.js')});
    await page.evaluate(()=>{
      const src=document.createElement('canvas');src.width=1800;src.height=1000;
      window.calls=[];window.applied=[];window.outputs=[];
      window.Native={};
      window.IO={png:async c=>[c.width,c.height],output(...args){outputs.push(args)}};
      window.Plan={command(op,payload){calls.push([op,JSON.parse(payload)])}};
      window.respond=(type,opts)=>window.dispatchEvent(new CustomEvent('plan-result',{detail:{
        type,accounts:[{email:'test@example.invalid',connected:true},{email:'other@example.invalid',connected:false}],
        selected:0,models:[{slug:'xyz',display:'One'},{slug:'abc',display:'Two'}],...opts
      }}));
      window.edit=()=>src.getContext('2d').fillRect(0,0,500,500);
      window.start=()=>{window.destroy=Assist.mount(document.querySelector('#body'),{read:()=>src,apply:x=>applied.push(x)})};
      start();
    });
    const send=(op,opts={})=>page.evaluate(([op,opts])=>respond(op,opts),[op,opts]);
    const last=()=>page.evaluate(()=>calls.at(-1));
    const el=k=>page.locator('[data-ai="'+k+'"]');
    const click=k=>el(k).click();
    const open=()=>page.locator('.aiPane > summary').click();
    const fits=async()=>assert.ok(await page.evaluate(()=>document.querySelector('#body').scrollWidth<=320));
    assert.deepEqual(await last(),['status',{}]);
    await send('status',{accounts:[],selected:-1,models:[]});await open();
    assert.equal(await el('login').innerText(),'Continue with ChatGPT');
    assert.equal(await page.evaluate(()=>calls.length),1);
    await click('login');assert.deepEqual(await last(),['login',{index:-1}]);
    await send('progress',{message:'Verifying your account…'});
    await page.evaluate(()=>window.dispatchEvent(new Event('plan-resume')));
    assert.match(await el('status').innerText(),/Verifying/);
    assert.equal(await page.evaluate(()=>calls.length),2,'resume must not duplicate login or enqueue status behind it');
    const partial={accounts:[{email:'',pending:true,signedIn:false,connected:false}],models:[]};
    await send('login',{...partial,message:'Try again.',stage:'Exchange',reason:'invalid_grant'});
    assert.equal(await el('code').inputValue(),'Exchange · invalid_grant');
    assert.equal(await el('login').innerText(),'Retry sign-in');
    await click('copyCode');await fits();
    await click('login');assert.deepEqual(await last(),['login',{index:0}]);
    const planOff={accounts:[{email:'test@example.invalid',signedIn:true,connected:false}],models:[]};
    await send('login',planOff);
    assert.equal(await el('login').innerText(),'Enable plan access');
    assert.ok(await el('signOut').isVisible());
    assert.equal(await page.evaluate(()=>calls.some(x=>x[0]==='models')),false);
    await click('login');assert.deepEqual(await last(),['login',{index:0,consent:true}]);
    await send('login',{models:[]});assert.deepEqual(await last(),['models',{}]);
    const count=await page.evaluate(()=>calls.length);
    await send('login',{models:[]});
    await page.evaluate(()=>window.dispatchEvent(new Event('plan-resume')));
    assert.equal(await page.evaluate(()=>calls.length),count,'late replay must not trigger a second discovery');
    await send('models',{models:[],message:'Model list is unavailable.',stage:'Models',reason:'HTTP 503'});
    assert.equal(await el('state').innerText(),'ChatGPT connected');
    assert.ok(await el('models').isVisible());assert.ok(await el('reconnect').isHidden());
    await click('models');assert.deepEqual(await last(),['models',{}]);
    await send('models',{models:[],message:'Access expired.',stage:'Models',reason:'HTTP 401'});
    assert.equal(await el('code').inputValue(),'Models · HTTP 401');
    assert.ok(await el('reconnect').isVisible());
    await click('reconnect');assert.deepEqual(await last(),['login',{index:0}]);
    await send('login',{models:[]});assert.deepEqual(await last(),['models',{}]);
    await send('models');
    assert.deepEqual(await el('model').locator('option').allTextContents(),['One','Two']);
    assert.ok(await el('intro').isVisible());await click('dismiss');await fits();
    await click('usage');assert.deepEqual(await last(),['usage',{}]);await send('usage');
    await click('check');assert.deepEqual(await last(),['status',{}]);
    await send('status');assert.deepEqual(await last(),['models',{}]);await send('models');
    assert.equal(await el('check').innerText(),'Refresh sign-in');
    assert.equal(await page.evaluate(()=>calls.some(x=>x[0]==='checkPlan')),false);
    await el('model').selectOption('abc');
    assert.equal(await el('test').innerText(),'Test connection');
    await click('test');assert.deepEqual(await last(),['checkPlan',{model:'abc'}]);
    assert.equal(await el('test').isDisabled(),true);
    const verified={model:'abc',matched:true,completedAt:1797200000000,total_tokens:19,requestId:'req_'+'a'.repeat(64)};
    await send('checkPlan',{result:JSON.stringify(verified)});
    assert.match(await el('receipt').innerText(),/Live reply verified.*abc[\s\S]*19 total[\s\S]*Billing source unknown/);
    await fits();await click('usage');await send('usage');
    assert.ok(await el('receipt').isVisible());
    await el('model').selectOption('xyz');assert.ok(await el('receipt').isHidden());
    await click('test');await send('checkPlan',{result:JSON.stringify(verified)});
    assert.match(await el('receipt').innerText(),/Could not verify/);
    await click('test');await click('cancel');await send('cancel');
    await send('checkPlan',{result:JSON.stringify({...verified,model:'xyz'})});
    assert.ok(await el('receipt').isHidden());
    await click('test');await send('checkPlan',{message:'Limit',reason:'subscription_sharing_usage_limit_exceeded'});
    assert.match(await el('status').innerText(),/app limit/);
    assert.equal(await page.evaluate(()=>calls.filter(x=>x[0]==='checkPlan').length),4);
    await el('model').selectOption('abc');
    assert.equal(await page.evaluate(()=>calls.some(x=>x[0]==='analyze')),false);
    await click('analyze');
    const [op,body]=await last();assert.equal(op,'analyze');assert.equal(body.model,'abc');
    assert.match(body.jpeg,/^\/9j\//);
    assert.deepEqual(await page.evaluate(async jpeg=>{
      const img=new Image();img.src='data:image/jpeg;base64,'+jpeg;await img.decode();
      return [img.width,img.height];
    },body.jpeg),[900,500]);
    await send('analyze',{result:reply});
    assert.ok(await el('preview').isVisible());await fits();
    assert.equal(await el('name').innerText(),good.name);
    assert.equal(await el('crop').evaluate(c=>c.height),400);
    assert.deepEqual(await page.evaluate(()=>applied),[]);
    await click('apply');assert.deepEqual(await page.evaluate(()=>applied),[good]);
    await click('analyze');await send('analyze',{result:'<img src=x>'});
    assert.ok(await el('preview').isHidden());assert.match(await el('status').innerText(),/invalid/);
    await click('analyze');await click('cancel');assert.deepEqual(await last(),['cancel',{}]);
    await send('analyze',{result:reply});assert.ok(await el('preview').isHidden());
    await click('analyze');await send('analyze',{result:reply});await page.evaluate(()=>edit());await click('apply');
    assert.deepEqual(await page.evaluate(()=>applied),[good]);assert.match(await el('status').innerText(),/changed/);
    await click('share');
    const out=await page.evaluate(()=>outputs[0]);
    assert.deepEqual(out.slice(0,4),['Photo.png','image/png',[1800,1000],true]);
    assert.match(out[4].assist,/seamless repeat/);
    await click('copy');assert.equal(await el('prompt').inputValue(),out[4].assist);
    await el('account').selectOption('1');assert.deepEqual(await last(),['select',{index:1}]);
    await send('select',{selected:1,models:[]});
    await click('login');assert.deepEqual(await last(),['login',{index:1}]);
    await send('login',{selected:1,message:'Unavailable'});assert.match(await el('status').innerText(),/Unavailable/);
    await click('add');assert.deepEqual(await last(),['login',{index:-1}]);
    await send('login');await send('models');
    assert.ok(await el('intro').isHidden());
    await click('signOut');assert.deepEqual(await last(),['signOut',{}]);
    await send('signOut',{selected:1,models:[]});assert.ok(await el('login').isVisible());
    await page.evaluate(()=>{destroy();start()});await send('status');
    assert.deepEqual(await last(),['status',{}]);
    await open();await page.waitForFunction(()=>calls.at(-1)[0]==='models');await send('models');
    await click('analyze');await page.evaluate(()=>destroy());assert.deepEqual(await last(),['cancel',{}]);
    await send('analyze',{result:reply});assert.deepEqual(await page.evaluate(()=>applied),[good]);
    await page.evaluate(()=>{delete window.Plan;start()});await open();
    assert.ok(await el('direct').isHidden());assert.ok(await el('share').isVisible());
    assert.deepEqual(errors,[]);
    console.log('AI panel passed at 320px with local bridge doubles.');
  }finally{await browser.close()}
}
if(process.env.CHROME_PATH)browserTest().catch(e=>{console.error(e);process.exitCode=1});
