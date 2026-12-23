// Optional photo suggestions. The native bridge owns sign-in and network access.
// Treat model text as untrusted data. Only the settings below may reach the guide.
;(function(){
  'use strict';
  const modes={ink:'Pencil lines',tone:'Shaded drawing',color:'Color artwork'};
  const layouts={motif:'Single motif',stagger:'Staggered rows',tile:'Straight repeat',mirror:'Mirrored edges'};
  const prompt='Redraw the attached artwork as a flat, front-facing textile design. Preserve the original motifs, spacing and proportions. Remove camera perspective, shadows, folds, paper grain and fabric texture. Use crisp, closed shapes with two to six solid colors. If the design repeats, return one rectangular seamless repeat with matching opposite edges. For a single sketch, keep the whole motif with a clear margin. Return the image alone with no labels, mockup or watermark.';
  const noticeKey='optimal.chatgpt.plan.seen';
  let dismissed=false;
  function parse(text){
    const invalid=()=>{throw Error('The suggested settings were incomplete or invalid. Try another crop or model, or continue by hand.')};
    if(typeof text!=='string'||text.length>16000)invalid();
    const fence=text.trim().match(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i);
    let a;
    try{a=JSON.parse(fence?fence[1]:text)}catch{invalid()}
    if(!a||typeof a!=='object'||Array.isArray(a))invalid();
    const clean=(s,max)=>{
      if(typeof s!=='string')invalid();
      s=s.replace(/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069<>]/g,' ').replace(/\s+/g,' ').trim();
      if(!s)invalid();
      return Array.from(s).slice(0,max).join('');
    };
    const {crop,mode,colors,faint,solid,layout}=a;
    if(!Array.isArray(crop)||crop.length!==4||!crop.every(n=>Number.isFinite(n)&&n>=0&&n<=1)||
       crop[2]-crop[0]<.02||crop[3]-crop[1]<.02||
       !Object.keys(modes).includes(mode)||!Object.keys(layouts).includes(layout)||
       !Number.isInteger(colors)||colors<2||colors>8||
       !Number.isFinite(faint)||faint<5||faint>90||!Number.isFinite(solid)||solid<40||solid>220||
       Math.round(faint)>=Math.round(solid))invalid();
    if(![a.warp,a.weft].every(s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s)))invalid();
    const light=s=>[.21,.72,.07].reduce((sum,m,i)=>sum+m*parseInt(s.slice(1+i*2,3+i*2),16),0);
    let warp=a.warp.toUpperCase(),weft=a.weft.toUpperCase();
    if(light(warp)>light(weft))[warp,weft]=[weft,warp];
    if(light(weft)-light(warp)<12)invalid();
    return {name:clean(a.name,64),note:clean(a.note,220),crop,mode,colors,
      faint:Math.round(faint),solid:Math.round(solid),layout,warp,weft};
  }

  // Re-encode a fresh canvas. Camera metadata and the original are never sent.
  function prepare(source){
    const {width:w,height:h}=source;
    if(!w||!h)throw Error('Choose a photo first.');
    const s=Math.min(1,900/Math.max(w,h)),c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(w*s));c.height=Math.max(1,Math.round(h*s));
    const g=c.getContext('2d');
    g.fillStyle='white';g.fillRect(0,0,c.width,c.height);
    g.imageSmoothingQuality='high';g.drawImage(source,0,0,c.width,c.height);
    const jpeg=c.toDataURL('image/jpeg',.85).split(',')[1];
    if(!jpeg?.startsWith('/9j/')||jpeg.length>2200000)throw Error('Try a smaller crop.');
    return {jpeg,c};
  }

  function mount(container,{read,apply}){
    const pane=document.createElement('details');
    pane.className='aiPane';
    pane.innerHTML='<summary>Ask AI for help <small>Optional</small></summary>'+
      '<div data-ai="direct">'+
        '<p>Get ideas for your crop, repeat and yarn colors. Review them before anything changes.</p>'+
        '<div data-ai="accounts" hidden><label>ChatGPT account<select data-ai="account"></select></label>'+
          '<div class="aiRow"><button class="link" data-ai="add">Add account</button><button class="link" data-ai="signOut">Sign out</button></div></div>'+
        '<div data-ai="connect"><p>Sign in with an eligible ChatGPT plan. Return to Optimal after you approve access in the browser. Suggestions count toward your plan limits and may use credits.</p>'+
          '<button class="full deep" data-ai="login">Continue with ChatGPT</button></div>'+
        '<div data-ai="connected" hidden>'+
          '<div class="aiIntro" data-ai="intro" hidden><span><strong>You’re using your ChatGPT plan</strong><br>Review limits and credits under Manage usage.</span><button data-ai="dismiss" class="link">Got it</button></div>'+
          '<label data-ai="modelLabel">Model<select data-ai="model"></select></label>'+
          '<button data-ai="models" class="full">Reload models</button>'+
          '<p>Send a smaller copy of this crop to OpenAI. This uses your ChatGPT plan limits and may use credits.</p>'+
          '<button class="full primary" data-ai="analyze">Send crop for suggestions</button>'+
        '</div>'+
        '<button class="link" data-ai="usage">Manage usage</button>'+
        '<button class="link" data-ai="cancel" hidden>Cancel</button>'+
        '<p role="status" data-ai="status"></p>'+
        '<div class="aiPreview" data-ai="preview" hidden>'+
          '<h3 data-ai="name"></h3><p data-ai="settings"></p>'+
          '<canvas aria-label="Suggested crop" data-ai="crop"></canvas>'+
          '<div class="aiYarns"><span class="chip" data-ai="warp"></span><span data-ai="wLabel"></span>'+
          '<span class="chip" data-ai="weft"></span><span data-ai="fLabel"></span></div>'+
          '<p data-ai="note"></p><button class="full primary" data-ai="apply">Use these settings</button>'+
          '<button class="full link" data-ai="skip">Keep my settings</button>'+
        '</div>'+
      '</div>'+
      '<div class="aiOther"><h3>Redraw in another app</h3>'+
        '<p>Share your crop with an image app. If the instructions don’t appear there, copy and paste the prompt. Share the new image back to Optimal or save and import it.</p>'+
        '<button class="full" data-ai="share">Share crop and prompt</button>'+
        '<button class="link" data-ai="copy">Copy prompt</button>'+
        '<textarea aria-label="Redraw prompt" data-ai="prompt" readonly rows="5" hidden></textarea>'+
        '<p role="status" data-ai="feedback"></p>'+
      '</div>';
    for(const b of pane.querySelectorAll('button'))b.type='button';
    const el=k=>pane.querySelector('[data-ai="'+k+'"]');
    const status=s=>{el('status').textContent=s};
    const bridge=window.Plan;
    let active=true,pending='',selected=-1,connected=false,shot=null,suggestion=null;
    el('direct').hidden=!bridge;
    el('prompt').value=prompt;
    if(!window.Native){
      el('share').textContent='Save crop as PNG';
      pane.querySelector('.aiOther p').textContent='Save your crop, then paste the prompt into an image app with the PNG. Import the new image into Optimal.';
    }
    try{dismissed=dismissed||localStorage.getItem(noticeKey)==='1'}catch{}
    function clear(){
      shot=suggestion=null;el('preview').hidden=true;
      el('crop').width=1;el('crop').height=1;
    }
    function controls(){
      for(const b of el('direct').querySelectorAll('button,select')){
        b.disabled=!!pending&&!['cancel','dismiss'].includes(b.dataset.ai);
      }
      el('usage').classList.toggle('primary',false);
      el('cancel').hidden=!['analyze','login','models'].includes(pending);
      el('signOut').hidden=!connected;
      el('connect').hidden=connected;
      el('connected').hidden=!connected;
      el('intro').hidden=dismissed||!connected;
      el('modelLabel').hidden=!el('model').length;
      el('models').hidden=!!el('model').length||pending==='models';
      el('analyze').disabled=!!pending||!el('model').value;
    }
    function request(op,payload={}){
      if(!active||!bridge||pending&&op!=='cancel')return;
      if(op==='cancel'||op==='signOut'||op==='select'||op==='login')clear();
      status(({models:'Loading models…',login:'Finish sign-in in your browser.',analyze:'Checking your crop…',cancel:'Canceled.'})[op]||'');
      // The browser settings intent and local cancellation need no reply.
      pending=['usage','cancel'].includes(op)?'':op;
      controls();
      try{bridge.command(op,JSON.stringify(payload))}
      catch{pending='';clear();controls();status('ChatGPT is unavailable. Continue by hand or use another app.')}
    }
    function preview(s){
      el('name').textContent=s.name;
      el('settings').textContent=modes[s.mode]+' · '+layouts[s.layout]+' · '+
        (s.mode==='color'?s.colors+' colors':'Cutoffs '+s.faint+' / '+s.solid);
      el('note').textContent=s.note;
      el('warp').style.backgroundColor=s.warp;el('wLabel').textContent='Warp '+s.warp;
      el('weft').style.backgroundColor=s.weft;el('fLabel').textContent='Weft '+s.weft;
      const canvas=el('crop'),{c}=shot,[l,t,r,b]=s.crop;
      const w=(r-l)*c.width,h=(b-t)*c.height;
      canvas.width=Math.max(1,Math.round(w));canvas.height=Math.max(1,Math.round(h));
      canvas.getContext('2d').drawImage(c,l*c.width,t*c.height,w,h,0,0,canvas.width,canvas.height);
      el('preview').hidden=false;
      if(pane.open)el('preview').scrollIntoView({block:'nearest'});
    }
    function receive({detail:d}){
      if(!active||!d||typeof d.type!=='string')return;
      // Late results after Cancel or leaving the page cannot change the draft.
      if(d.type!==pending&&!['usage','cancel'].includes(d.type))return;
      if(pending&&d.type!==pending)return;
      pending='';
      const accounts=Array.isArray(d.accounts)?d.accounts:[];
      selected=Number.isInteger(d.selected)?d.selected:-1;
      connected=accounts[selected]?.connected===true;
      el('accounts').hidden=!accounts.length;
      el('account').replaceChildren(...accounts.map((a,i)=>new Option((i+1)+' · '+(a.email||'Account')+(a.connected?'':' · disconnected'),String(i))));
      el('account').value=String(selected);
      if(selected<0&&accounts.length)el('account').insertBefore(new Option('Choose a saved account','-1',true,true),el('account').firstChild).disabled=true;
      const current=el('model').value;
      const options=(Array.isArray(d.models)?d.models:[]).filter(m=>m&&typeof m.slug==='string'&&m.slug&&m.slug.length<=150);
      el('model').replaceChildren(...options.map(m=>new Option(m.display||m.slug,m.slug)));
      if(options.some(m=>m.slug===current))el('model').value=current;
      controls();status(d.message||(d.type==='cancel'?'Canceled.':''));
      if(d.message||!connected){el('usage').classList.toggle('primary',/limits/.test(d.message||''));clear();return}
      if(d.type==='analyze'&&shot){
        try{suggestion=parse(d.result);preview(suggestion)}
        catch(err){clear();status(err.message)}
      }else if(d.type==='models'&&!options.length){
        status('No models available. Reload or use another account.');
      }else if(['login','select','signOut'].includes(d.type)||d.type==='status'&&pane.open){
        request('models');
      }
    }
    pane.addEventListener('toggle',()=>{
      if(pane.open&&connected&&!pending)request('models');
    });
    el('account').onchange=()=>el('account').value!=='-1'&&request('select',{index:Number(el('account').value)});
    el('model').onchange=clear;
    pane.addEventListener('click',async e=>{
      const b=e.target.closest('button[data-ai]');
      if(!active||!b||b.disabled)return;
      const op=b.dataset.ai;
      try{
        switch(op){
          case 'login':case 'add':return request('login',{index:op==='add'?-1:selected});
          case 'models':case 'signOut':case 'usage':case 'cancel':return request(op);
          case 'dismiss':
            dismissed=true;el('intro').hidden=true;
            try{localStorage.setItem(noticeKey,'1')}catch{}return;
          case 'analyze':
            if(!connected||!el('model').value)return;
            clear();shot=prepare(read());
            return request('analyze',{model:el('model').value,jpeg:shot.jpeg});
          case 'skip':clear();status('Your settings are unchanged.');return;
          case 'apply':{
            if(!suggestion||!shot)return;
            if(prepare(read()).jpeg!==shot.jpeg){
              clear();status('Your crop changed. Ask again to use the new crop.');return;
            }
            const settings=suggestion;
            clear();await apply(settings);
            if(active)status('Settings applied. Check the repeat before continuing.');return;
          }
          case 'share':{
            b.disabled=true;el('feedback').textContent='';
            const bytes=await IO.png(read());
            if(active)await IO.output('Photo.png','image/png',bytes,true,{assist:prompt});
            return;
          }
          case 'copy':{
            const field=el('prompt');
            field.hidden=false;field.focus();field.select();
            let copied=false;
            try{copied=document.execCommand('copy')}catch{}
            if(!copied)try{await navigator.clipboard.writeText(prompt);copied=true}catch{}
            field.hidden=copied;
            el('feedback').textContent=copied?'Prompt copied.':'Select the text and tap Copy.';return;
          }
        }
      }catch(err){
        const msg=err.message||'Try again or continue by hand.';
        if(op==='share'||op==='copy')el('feedback').textContent=msg;
        else{clear();status(msg)}
      }finally{if(op==='share')b.disabled=false}
    });
    container.appendChild(pane);
    window.addEventListener('plan-result',receive);
    if(bridge)request('status');
    return ()=>{
      if(!active)return;
      active=false;
      window.removeEventListener('plan-result',receive);
      if(['models','analyze','login'].includes(pending))try{bridge.command('cancel','{}')}catch{}
      clear();pane.remove();
    };
  }
  const api={mount,parse};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else window.Assist=api;
})();
