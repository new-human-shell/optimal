/* The example lives entirely outside the active editor, including autosave
   and undo. It is always rebuilt from the bundled, indexed master. */
'use strict';
const Guide=(()=>{
 const links={wrap:'https://en.lennylamb.com/baby-sling-wholesale',ee:'https://www.ee-exclusives.com/faq/',
   wovns:'https://www.wovns.com/newdesign',specs:'https://www.wovns.com/specs',ada:'https://adacad.org/'};
 const $=id=>document.getElementById(id), format=n=>n.toLocaleString('en-US');
 const html=(s,...args)=>s.reduce((r,x,i)=>r+(i?args[i-1]:'')+x,'');
 const button=(id,label,cls='')=>'<button class="'+cls+'" data-guide="'+id+'">'+label+'</button>';
 const link=(id,label)=>button('ref-'+id,label+' ↗','link');
 const note=(a,w=false)=>'<div class="notice'+(w?' warning':'')+'">'+a+'</div>';
 function image(art,w=840){
   const {a, palette}=art,h=Math.round(w*art.h/art.w);
   const data=new Uint8Array(w*h);
   for(let y=0;y<h;y++){
     const start=Math.floor((y+.5)*art.h/h)*art.w;
     for(let x=0;x<w;x++)data[y*w+x]=a[start+Math.floor((x+.5)*art.w/w)];
   }
   return Fabric.map({w,h,a:data,palette});
 }
 function preview(d,back=false){
   if(!d.p.pocket)return Fabric.scale(Fabric.swatch(d.p,d.m,back),960,960);
   // A schematic of which layer is uppermost, reflected on the reverse.
   const a=d.m.face.slice();
   if(back) for(let i=0;i<a.length;i+=1200)a.subarray(i,i+1200).reverse();
   const {warp,weft}=d.p;
   return Fabric.scale(Fabric.map({w:1200,h:960,a,palette:back?[warp,weft]:[weft,warp]}),960,960);
 }
 function crop(canvas,src,across=1,zoom=1,cx=.5,cy=.5){
   const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height,side=w/across*zoom;
   g.save();
   g.fillStyle='#ece9df';g.fillRect(0,0,w,h);
   for(let j=-1;j<=2;j++)for(let i=-1;i<=2;i++){
    const x=Math.round(w/2+(i-cx)*side),y=Math.round(h/2+(j-cy)*side);
    if(x<w&&y<h&&x+side>0&&y+side>0)g.drawImage(src,x,y,side,side);
   }
   g.restore();
 }
 function wording(d,zh) {
   const {p}=d, type=p.pocket?'two-layer pocket weave':'single-layer Jacquard';
   if(zh)return {subject:'冰梅花型 · '+(p.pocket?'双层换层':'单层提花')+'婴儿背巾打样询价',message:
`您好！

贵厂能否按所附花型付费试织一条${p.pocket?'双层换层提花（袋组织）':'单层提花'}婴儿背巾设计样？目标为纯棉，藏蓝配浅金，成品约 70 × 460 厘米、250 克/平方米，暂不承诺大货。若只做面料，请另报含一个完整花回的最小试样价。

请先看 START-HERE.txt。每花 35 × 35 厘米，${p.nx} 经 × ${p.ny} 纬。贵厂能否导入 lift.bmp 或 draft.ada，或按 repeat.tif 重新制版？请说明需要调整的组织、纱线、密度、布边和上机格式。请尽量使用在机纱线，并在打样前回传意匠图。

烦请列明制版、打样、后整理及寄往美国得州奥斯汀的费用、交期、起订量和成品检测支持。仅询价，样品仅供设计评审，不用于承载婴幼儿。请在收到书面确认后再开工。

谢谢！`};
   return {subject:'Ice Plum · one woven wrap prototype · '+type,message:
`Hello,

Can you sample our own ${type} pattern as one paid baby wrap prototype, with no bulk commitment? We are aiming for navy and pale gold cotton, about 70 × 460 cm finished and 250 g/m². If you supply fabric only, please quote your smallest woven sample showing a complete repeat.

Please start with START-HERE.txt. Each 35 × 35 cm repeat has ${p.nx} ends and ${p.ny} picks. Can you import lift.bmp or draft.ada, or adapt repeat.tif to your loom? Please flag changes to yarn, density, binding, edges and loom format. Stock yarns are welcome. Please send a digital proof before sampling.

Could you itemize setup, sampling, finishing and shipping to Austin, Texas, USA, along with lead time, production minimums and available wrap testing? This is a quote request only. Please wait for written approval. The sample is for design review only and will never carry a child.

Thank you!`};
 }
 async function start(api){
   const res=await fetch('ice.tif');if(!res.ok)throw Error('Reopen the app to reload Ice Plum.');
   const raw=new Uint8Array(await res.arrayBuffer());
   let d=Sample.design(raw,false),page=0,face=false,mode='tile',spot=[.2886,.3514],zh=false,to='contact@lennylamb.com',letters={};
   const art=image(d.source.art),el=$('mask'),paper=el.querySelector('article'),body=$('body'),foot=$('actions');
   api.modal('Hello World','');
   paper.classList.add('guide');
   const savedTitle=$('sheettitle');
   const remember=()=>{
     if($('mail-to')){to=$('mail-to').value;letters[zh]={subject:$('mail-sub').value,message:$('mail-body').value}}
   };
   const back=()=>{remember();if(page===0)api.hide();else{page=page>4?4:page-1;render()}return true};
   const click=e=>{
     const b=e.target.closest('button[data-guide]');if(!b||!paper.contains(b))return;
     try{go(b.dataset.guide)}catch(err){api.fail(err)}
   };
   api.setBack(back);paper.addEventListener('click',click);
   api.onExit(()=>{paper.classList.remove('guide');paper.removeEventListener('click',click);api.setBack(null)});
   function tabset(options,value){
     return '<div class="choices">'+options.map(([k,name])=>button(k,name,k===value?'on':'')
       .replace('<button','<button aria-pressed="'+(k===value)+'"')).join('')+'</div>'
   }
   function draw(){
     const c=$('example');if(!c)return;
     if(page===0){
       crop(c,art,1,1.12);
       const g=c.getContext('2d');
       g.save();g.beginPath();g.moveTo(520,0);g.lineTo(900,0);g.lineTo(900,360);g.lineTo(345,360);
       g.closePath();g.clip();
       crop(c,preview(d,true),1,1.12,.6,.48);g.restore();
       g.beginPath();g.moveTo(520,0);g.lineTo(345,360);g.strokeStyle='#fff8de';g.lineWidth=6;g.stroke();
     }
     if(page===1){
       if(mode==='ink'){
         const {a,w,h}=d.source.art;
         const line=Uint8Array.from(a,v=>v===2?1:0);
         crop(c,image({a:line,w,h,palette:['#fff7e1','#213344']}),1,1,.49,.48);
       }else if(mode==='tile'){
         crop(c,art,1.8,1,.5,.5);
         const g=c.getContext('2d');g.setLineDash([13,8]);g.strokeStyle='white';g.lineWidth=3;
         g.strokeRect(200,20,500,500);
       }else crop(c,art,2,1,0,0);
     }
     if(page===2)crop(c,preview(d,face),1,1.25,.42,.45);
     if(page===3){
       const {m}=d, x=Math.floor(spot[0]*m.nx),y=Math.floor(spot[1]*m.ny);
       crop(c,art,1,1,.5,.5);
       const g=c.getContext('2d');g.lineWidth=6;g.strokeStyle='white';g.beginPath();g.arc(spot[0]*c.width,spot[1]*c.height,20,0,Math.PI*2);g.stroke();
       g.lineWidth=3;g.strokeStyle='black';g.stroke();
       const lens=$('crossings');
       Fabric.threads(lens,d.p,m,false,true,x-8,y-5,17,11);
       const ctx=lens.getContext('2d');ctx.strokeStyle='#e97d23';ctx.lineWidth=6;ctx.strokeRect(8*32+1,5*32+1,30,30);
       $('which').textContent='End '+(x+1)+' · Pick '+(m.ny-y)+' · '+(m.up[y*m.nx+x]?'warp above':'weft above');
       c.onclick=e=>{const r=c.getBoundingClientRect();spot=[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height].map(v=>Math.min(.999999,Math.max(0,v)));draw()};
     }
     if(page===4)crop(c,preview(d),2,1,0,.5);
     if(page===6)c.getContext('2d').drawImage(Fabric.map(Yard.art(d.source)),0,0,c.width,c.height);
   }
   const panel=(h,copy)=>'<section><h3>'+h+'</h3><p>'+copy+'</p></section>';
   const canvas=(h=360,w=900)=>'<canvas id="example" width="'+w+'" height="'+h+'" aria-label="Ice Plum example"></canvas>';
   const heading=(title,sub)=>'<h1>'+title+'</h1><p class="intro">'+sub+'</p>';
   const steps=['Start','Art','Weave','Check','Share'];
   function render(keep=false){
     const pos=body.scrollTop, {p,m}=d;
     savedTitle.textContent=page===5?'Review request':page===6?'Artwork proof':'Hello World';
     let content='';
     if(page<5)content='<div class="journey">'+steps.map((s,i)=>'<span class="'+(i===page?'here':i<page?'past':'')+'">'+(i+1)+' '+s+'</span>').join('')+'</div>';
     if(page===0)content+=html`
       ${heading('From sketch to baby wrap','Try Ice Plum, the navy and gold pattern from your photos. Your open project stays untouched.')}
       ${canvas()}
       ${panel('The usual route','An artist draws a motif. A textile designer makes the edges meet, separates the colors and chooses how threads cross. A mill then translates the draft for its loom, weaves a test piece and finishes the fabric.')}
       ${panel('Your route with Optimal','You choose the design and construction. Optimal builds the repeat and calculates every crossing. You send that work straight to a mill for review and sampling.')}
       ${note('<b>What’s a CAD file?</b> CAD means computer-aided design. You can edit the design in specialist software. This lesson makes a real AdaCAD project and the thread chart a Jacquard technician can import. The loom weaves the picture into the cloth.')}
       ${button('jump','Go straight to the sample files','link full')}`;
     if(page===1)content+=html`
       ${heading('Make the edges meet','A repeat is one small picture that can cover the whole cloth.')}
       ${canvas(540)}
       ${tabset([['ink','Linework'],['tile','One tile'],['joins','Four corners']],mode)}
       <p>${mode==='ink'?'The gold details isolated as a two-color drawing. This view comes from the digital pattern.':mode==='tile'?'The dashed square marks one 35 × 35 cm repeat. Look at the lines that leave the square and continue outside it.':'The four corners meet at the center. Check that the paths continue and that no blank stripe splits the design.'}</p>
       ${panel('Where the summer went','Someone has to decide which marks belong together. In this pattern we grouped 7.84 million pixels into three regions. Each region gets a rule for weaving it.')}
       <div class="regions">${d.source.art.palette.map((c,i)=>'<span><i class="chip" style="background:'+c+'"></i>'+['Dark fill','Midtone','Flowers & lines'][i]+'</span>').join('')}</div>
       ${note('For your own drawing, use <b>Design → Open image</b>. Choose <b>Ink on paper</b> for pencil or <b>Reduce colors</b> for an AI image. Use Layout to repeat it.')}`;
     if(page===2)content+=html`
       ${heading('Choose the construction','Swap the thread rules and compare both sides. Your choice carries through to the files.')}
       ${tabset([['single','One layer'],['pocket','Pocket weave']],p.pocket?'pocket':'single')}
       ${canvas(340)}
       <div class="row"><small>${p.pocket?'Layer placement diagram':'Simulated yarn appearance'} · ${face?'back':'front'}</small>${button('flip',face?'See front':'See back','link')}</div>
       ${p.pocket ? panel('Two layers that trade places','Both layers use a simple over-under weave. Navy comes to the front in the background, gold in the flowers and lines. Where the layers trade places they join. The two blue shades become one.') :
       panel('Two yarns, three shades','Navy threads run lengthwise. Gold crosses them. Show more navy on top and the cloth looks darker. The three regions lift the navy thread at 4, 3 or 1 of every 5 crossings.')}
       ${note(p.pocket?'Experimental double cloth. A mill must review layer joins, open pocket sizes, finer yarns, weight and edge construction.':'Start here for the simplest proof. One layer already gives you two different faces. The mill can suggest a stock warp to reduce setup cost.',p.pocket)}
       <div class="numbers"><span><b>70 × 460 cm</b>Finished target</span><span><b>250 g/m²</b>Cotton target</span></div>
       <p>Two repeats span the width. The design keeps repeating down the length. The mill allows for hems and shrinkage.</p>`;
     if(page===3)content+=html`
       ${heading('Look inside the cloth','Tap the pattern on the left. Each square on the right is one crossing at that spot.')}
       <div class="compare">${canvas(540,540)}<canvas id="crossings" width="544" height="352" aria-label="Binary thread chart"></canvas></div>
       <div id="which" class="stats"></div>
       <p>Black lifts a lengthwise thread (warp). White puts the crosswise thread (weft) on top. The mill calls one warp thread an <b>end</b> and one pass of weft a <b>pick</b>.</p>
       <div class="numbers"><span><b>${format(p.nx)}</b>Ends across</span><span><b>${format(p.ny)}</b>Picks along</span></div>
       ${note('<b>'+format(m.up.length)+' crossings verified</b><br>Optimal read the exported bitmap back and checked every square. The longest run of identical squares is '+m.worst.len+', including joins. Every row and column changes sides.')}
       ${panel('What the check tells you','Long exposed lengths of yarn are called floats. This check flags repeated lifts on the chart. '+(p.pocket?'The two layers also need separate physical review. ':'')+'Only a woven sample shows the feel, snagging and drape.')}
       ${button('cad','Save editable .ada','deep full')}`;
     if(page===4)content+=html`
       ${heading('Ask for one woven sample',p.pocket?'Ice Plum · Experimental pocket weave':'Ice Plum · Single-layer Jacquard')}
       ${canvas(160)}
       <p><b>One ZIP for the technician</b> · 70 × 460 cm · Cotton</p>
       ${button('quote','Review email with ZIP →','primary full')}
       ${button('zip','Save mill ZIP','full')}
       ${panel('Who can I ask?','LennyLamb weaves Jacquard wraps in Poland and invites inquiries. Ask whether they accept an outside design and one paid sample. You can also enter your own factory.')}
       ${link('wrap','LennyLamb inquiries')}
       <details><summary>What files should I send?</summary>
         <p>Send the whole ZIP. The English and Chinese instructions start in <b>START-HERE.txt</b>. It includes front and back previews, the indexed artwork, the weave data, and the following two routes.</p>
         ${panel('To edit the draft','Open draft.ada in AdaCAD. This is the crossing grid, including yarn colors. Save a separate copy below if you want to edit it.')}
         ${button('cad','Save .ada')} ${link('ada','AdaCAD')}
         ${panel('To import into mill CAD','The technician can load lift.bmp as one repeat or body.bmp as two across the body width. Each black pixel is a warp lift. If their loom grid differs they should redraft from repeat.tif.')}
         ${button('bmp','Save lift.bmp')}
       </details>
       <details><summary>What happens after they reply?</summary>
         <p>Confirm the delivered price and ask for a digital proof. Ask the mill to set the edge threads, yarns, shrinkage, hook assignments and machine controls. Approve a woven swatch showing a full repeat before paying for a longer piece.</p>
         <p>If the mill gives different grid counts for the single cloth, open Ice Plum in the editor, choose <b>Weave → Change</b> and enter ends and picks per repeat. Inspect the new draft and export again. Have their technician revise the two-layer study in CAD.</p>
       </details>
       ${note('Design sample only. Do not carry a baby in the prototype. A qualified maker must evaluate and test a finished carrier.',true)}
       ${button('proof','Only want a fabric proof?','full')}
       ${button('edit','Open the original in the editor','link full')}`;
     if(page===5){
       const q=letters[zh]||wording(d,zh);
       content+=html`
        ${heading('You choose when to send','Choose your email app on the next screen. Check the recipient, text and attachment there before sending.')}
        ${note('<b>'+d.tag+'.zip</b><br>One sample · Quote only · Austin, Texas')}
        <label>To · change this to your mill<input id="mail-to" type="email" inputmode="email" maxlength="254" autocomplete="off" value="${api.esc(to)}"></label>
        <p>${button('other','Clear recipient','link')} ${button('wrap','Use LennyLamb','link')}</p>
        ${tabset([['english','English'],['chinese','简体中文']],zh?'chinese':'english')}
        <label>Subject<input id="mail-sub" maxlength="240" value="${api.esc(q.subject)}"></label>
        <label>Message<textarea id="mail-body" rows="10" maxlength="5500">${api.esc(q.message)}</textarea></label>
        ${button('copy','Copy message','full')}
        <p>Some apps ignore email fields. If needed, paste the message and attach the saved mill ZIP. Edits here last until you change construction or close this lesson.</p>`;
     }
     if(page===6)content+=html`
       ${heading('See the artwork woven','Both services use their own fabric and yarns. These proofs test the picture only. They do not reproduce the wrap structure.')}
       ${canvas(1059,1600)}
       ${panel('WOVNS · one yard of Morris','Save this 1,600 × 1,059 PNG. Open the editor, select Morris and upload the PNG at full width for one yard. Check the remapped colors and price before ordering. The raw-ended cotton cloth is for visual review only.')}
       <div class="spread">${button('yard','Save PNG','primary')}${link('wovns','Upload page')}</div>
       ${link('specs','Morris specifications')}
       ${panel('EE Exclusives · custom Jacquard','For their standard 150 cm artwork width, send the ZIP to exclusives@eelabels.nl. It contains a 35 cm tile, a full-width TIFF, vector outlines and a request for a visual trial on their standard polyester warp. Ask for a quote first.')}
       <div class="spread">${button('ee','Save EE ZIP','deep')}${link('ee','Sample terms')}</div>
       ${note('Only upload artwork you have permission to reproduce. Do not use either proof as a baby carrier.',true)}`;
     body.innerHTML=content;
     const forward=['Explore the art','Choose weave','Check threads','Get mill files','Done','Choose email app','Back to wrap'];
     foot.innerHTML=button('back',page===0?'Close':'Back')+button('next',forward[page],'primary');
     if(page===6)foot.innerHTML=button('back','Back to wrap','primary');
     draw();body.scrollTop=keep?pos:0;
   }
   async function exportFile(kind,q=null){
     const out=(ext,mime,data)=>IO.output(d.tag+ext,mime,data,!!q,q);
     if(kind==='cad')return out('.ada','application/octet-stream',new TextEncoder().encode(AdaCad.make(d.p,d.m)));
     if(kind==='bmp')return out('-lift.bmp','image/bmp',d.m.bytes);
     if(kind==='ee')return IO.output('Ice-Plum-EE-Artwork.zip','application/zip',EE.make(d.source));
     if(kind==='yard')return IO.output('Ice-Plum-Morris-1yd.png','image/png',Yard.make(d.source));
     const front=await IO.png(preview(d,false)), reverse=await IO.png(preview(d,true));
     out('.zip','application/zip',Sample.make(d,front,reverse));
   }
   function go(key){
     if(key.startsWith('ref-')){
       const name=key.slice(4);if(!links[name])return;
       if(window.Native)Native.reference(name);else window.open(links[name],'_blank','noopener,noreferrer');
       return;
     }
     switch(key){
       case 'back':back();return;
       case 'next':
         if(page===4){api.hide();return}
         if(page===5){
           remember();const q=letters[zh],addr=to.trim();
           if(addr&&!$('mail-to').checkValidity())return api.message('Check the email address or clear it to choose in your email app.');
           if(!q.subject.trim()||!q.message.trim())return api.message('Enter a subject and message first.');
           api.busy('Attaching your mill ZIP…',()=>exportFile('zip',{to:addr,...q}));return
         }
         page++;break;
       case 'jump':page=4;break;
       case 'ink':case 'tile':case 'joins':mode=key;render(true);return;
       case 'single':case 'pocket':{
         if(d.p.pocket===(key==='pocket'))return;
         api.busy('Building the new cloth…',()=>{
           d=Sample.design(raw,key==='pocket');face=false;letters={};render(true)
         });return
       }
       case 'flip':face=!face;render(true);return;
       case 'zip':case 'bmp':case 'cad':case 'ee':case 'yard':
         api.busy('Preparing the file…',()=>exportFile(key));return;
       case 'quote':page=5;break;
       case 'proof':page=6;break;
       case 'other':$('mail-to').value='';$('mail-to').focus();return;
       case 'wrap':$('mail-to').value='contact@lennylamb.com';return;
       case 'english':case 'chinese':remember();zh=key==='chinese';render(true);return;
       case 'copy':{
         const el=$('mail-body');el.focus();el.select();
         api.message(document.execCommand('copy')?'Message copied.':'Select Copy to use this message.');return
       }
       case 'edit':
         body.innerHTML=heading('Open the single-layer original?','This replaces the active canvas with the single-layer Ice Plum design. You can undo it. Save your current project first if you want to keep both. The pocket draft is editable in AdaCAD.');
         foot.innerHTML=button('cancel-edit','Cancel')+button('accept-edit','Open Ice Plum','primary');return;
       case 'cancel-edit':break;
       case 'accept-edit':api.loadProject(d.source);return;
     }
     render();
   }
   render();
 }
 return {start};
})();
