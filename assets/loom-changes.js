// A project proposal is evaluated once against a detached candidate. No document
// values are substituted into model input. Project.compile owns final validation.
'use strict';
const LoomChanges=(()=>{
  const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const hex=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
  const clean=(v,n=120)=>typeof v==='string'&&v.trim()&&v.length<=n&&!/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(v);
  const bounds=(v,min,max,int=false)=>Number.isFinite(v)&&(!int||Number.isInteger(v))&&v>=min&&v<=max;
  function fields(x,allowed){
    assert(x&&typeof x==='object'&&!Array.isArray(x),'Expected an object.');
    for(const k of Object.keys(x))assert(allowed.split(' ').includes(k),'Unsupported field “'+k.slice(0,40)+'”.');
  }
  const operations={
    brief:'name product fiber width length gsm appendNote',
    repeat:'mmW mmH nx ny endsPerCm picksPerCm maxFloat',
    yarns:'warp weft warpSpec weftSpec swap',
    region:'region color weave rows',
    layout:'layout columns rows scale offsetX offsetY background',
    transform:'kind',structure:'kind front',lift:'end pick up'
  };
  const ranges={
    width:[1,1000],length:[1,100000],gsm:[1,5000],mmW:[.001,1000000],mmH:[.001,1000000],
    nx:[10,12000,true],ny:[10,12000,true],endsPerCm:[.01,2000],picksPerCm:[.01,2000],maxFloat:[1,12000,true],
    columns:[1,32,true],rows:[1,32,true],scale:[1,100],offsetX:[-100,100],offsetY:[-100,100]
  };
  const labels={width:'Width (cm)',length:'Length (cm)',gsm:'Weight (g/m²)',mmW:'Repeat width (mm)',mmH:'Repeat length (mm)',
    nx:'Warp ends',ny:'Weft picks',maxFloat:'Float limit',warpSpec:'Warp description',weftSpec:'Weft description'};
  function plan(source,tool){
    fields(tool,'title changes');
    assert(clean(tool.title,60)&&Array.isArray(tool.changes)&&tool.changes.length&&tool.changes.length<=32&&JSON.stringify(tool).length<=15500,'Give the project edit a short title and 1–32 changes.');
    const p={...source,art:{...source.art,palette:source.art.palette.slice()},bindings:source.bindings.slice(),overrides:{...source.overrides}};
    const summary=[],seen=new Set(),lifts=[];
    const region=n=>{assert(bounds(n,1,p.bindings.length,true),'Choose a region from 1 to '+p.bindings.length+'.');return n-1};
    const note=(name,before,after)=>{
      if(before!==after)summary.push([name,before,after]);
    };
    function set(k,v){
      assert(!seen.has(k),'Specify '+k+' only once.');seen.add(k);
      note(labels[k]||k[0].toUpperCase()+k.slice(1),p[k],v);p[k]=v;
    }
    let layout,transform,structure,density;
    for(const x of tool.changes){
      assert(x&&typeof x.op==='string'&&own(operations,x.op),'Choose a supported project operation.');
      fields(x,'op '+operations[x.op]);
      const keys=Object.keys(x).filter(k=>k!=='op');
      assert(keys.length,'Specify the values for '+x.op+'.');
      for(const k of keys)if(own(ranges,k)&&!(k==='rows'&&x.op==='region'))
        assert(bounds(x[k],...ranges[k]),'Invalid '+k+'. Use '+ranges[k][0]+' to '+ranges[k][1]+(ranges[k][2]?' in whole numbers.':'.'));
      switch(x.op){
        case 'brief':
          for(const k of keys){
            if(!own(ranges,k))assert(clean(x[k],k==='appendNote'?500:150),'Enter short text for '+k+'.');
            if(k==='appendNote'){
              summary.push(['Add note','',x[k]]);p.notes+=(p.notes?'\n':'')+x[k];
            }else set(k,x[k]);
          }break;
        case 'repeat':
          assert(!density,'Combine repeat settings in one change.');density=x;
          for(const k of keys)if(!k.endsWith('PerCm'))set(k,x[k]);
          for(const [axis,unit,key] of [['nx','mmW','endsPerCm'],['ny','mmH','picksPerCm']])
            if(own(x,key))set(axis,Math.round(p[unit]*x[key]/10));
          break;
        case 'yarns':
          if(own(x,'swap')){
            assert(x.swap===true&&keys.length===1,'Use swap:true on its own.');
            for(const [a,b] of [['warp','weft'],['warpSpec','weftSpec']]){const temp=p[a];set(a,p[b]);set(b,temp)}
          }else for(const k of ['warp','weft']){
            const spec=k+'Spec';
            if(own(x,k)){assert(hex(x[k]),'Choose #RRGGBB yarn colors.');set(k,x[k])}
            if(own(x,spec)){assert(clean(x[spec]),'Use a short yarn description.');set(spec,x[spec])}
            else if(own(x,k)&&source[k].toLowerCase()!==p[k].toLowerCase())set(spec,x[k]);
          }break;
        case 'region':{
          const indices=x.region==='all'?p.bindings.map((_,i)=>i):[region(x.region)];
          assert(keys.length>1&&!(own(x,'rows')&&own(x,'weave')),'Give this region a color, weave or custom lift rows.');
          let b;
          if(own(x,'weave')){
            b=Engine.presets.find(v=>v.name===x.weave);
            assert(b,'Choose an existing weave preset.');
          }
          if(own(x,'rows')){
            const r=x.rows;
            assert(Array.isArray(r)&&bounds(r.length,1,16,true)&&r.every(s=>typeof s==='string'&&s.length===r.length&&/^[01]+$/.test(s)),'Use 1–16 square binary rows, bottom pick first.');
            b={name:'Custom '+r.length+' × '+r.length,size:r.length,bits:r.join('')};
          }
          for(const i of indices){
            const label='Region '+(i+1);
            if(own(x,'color')){
              assert(hex(x.color)&&!seen.has(label+' color'),'Use one #RRGGBB color per region.');seen.add(label+' color');
              note(label+' color',p.art.palette[i],x.color);p.art.palette[i]=x.color;
            }
            if(b){
              assert(!seen.has(label),'Specify one binding per region.');seen.add(label);
              if(b.bits!==p.bindings[i].bits){
                summary.push([label+' weave',p.bindings[i].name,x.rows?x.rows.join(' / '):b.name]);
                p.bindings[i]={...b};
              }
            }
          }break;
        }
        case 'layout':
          assert(!layout&&['tile','mirror','motif','stagger'].includes(x.layout),'Choose one tile, mirror, motif or stagger layout.');
          assert(['stagger','motif'].includes(x.layout)||(!own(x,'scale')&&!own(x,'background')),'Scale and background are only for motifs and staggered rows.');
          layout={...x};delete layout.op;
          if(own(layout,'background')){layout.bg=region(layout.background);delete layout.background}
          if(layout.layout==='stagger'&&(layout.rows??1)%2)layout.rows=(layout.rows??1)+1;
          break;
        case 'transform':
          assert(!transform&&['flipX','flipY','cw','half'].includes(x.kind),'Choose one mirror or rotation.');
          transform=x.kind;break;
        case 'structure':
          assert(!structure&&['single','pocket'].includes(x.kind),'Choose a single or pocket study.');
          if(own(x,'front'))assert(x.kind==='pocket'&&Array.isArray(x.front)&&bounds(x.front.length,1,7,true)&&new Set(x.front).size===x.front.length,'List distinct front regions for pocket weave.');
          structure=x;break;
        case 'lift':lifts.push(x);break;
      }
    }
    Project.validate({...p,overrides:{}});
    if(transform){
      const {w,h,a}=p.art,out=new Uint8Array(a.length),cw=transform==='cw';
      for(let y=0;y<h;y++)for(let x=0;x<w;x++)out[cw?x*h+h-1-y:transform==='flipX'?y*w+w-1-x:transform==='flipY'?(h-y-1)*w+x:a.length-1-y*w-x]=a[y*w+x];
      p.art={...p.art,a:out,w:cw?h:w,h:cw?w:h};
      summary.push(['Transform artwork','',({cw:'90° clockwise',half:'180°',flipX:'Mirror left / right',flipY:'Mirror top / bottom'})[transform]]);
    }
    if(layout){
      p.art=Trace.layout(p.art,{...layout,mmW:p.mmW,mmH:p.mmH});
      const {columns=1,rows=1,scale=88,offsetX=0,offsetY=0,bg=Math.min(1,p.bindings.length-1)}=layout;
      summary.push(['Layout','',layout.layout+' · '+columns+' × '+rows+(['motif','stagger'].includes(layout.layout)?' · '+scale+'% on region '+(bg+1):'')+' · offset '+offsetX+'%, '+offsetY+'%']);
    }
    if((transform||layout||p.nx!==source.nx||p.ny!==source.ny)&&Object.keys(p.overrides).length){
      summary.push(['Manual lifts cleared by new grid or artwork',Object.keys(p.overrides).length,0]);p.overrides={};
    }
    for(const {end,pick,up} of lifts){
      assert(bounds(end,1,p.nx,true)&&bounds(pick,1,p.ny,true)&&[0,1].includes(up),'Choose an existing end and pick with up 0 or 1.');
      const k=(p.ny-pick)*p.nx+end-1;
      assert(!seen.has(k),'Choose each crossing once.');seen.add(k);
      note('End '+end+' · pick '+pick,p.overrides[k]??'Binding',up);p.overrides[k]=up;
    }
    const pocket=structure?.kind==='pocket';
    assert(summary.length||structure,'Those settings already match the current design.');
    const sample=Sample.from(p,pocket,structure?.front?.map(region));
    if(structure)summary.push(['Open sample review','',pocket?'Pocket · A facing on regions '+sample.pocketRegions.map(i=>i+1).join(', '):'Single layer']);
    return {source,p,summary,sample,review:!!structure,changed:summary.length>Number(!!structure)};
  }

  // Sample at screen scale. The full-resolution lift bitmap is checked by Sample.from.
  function swatch(p,m,artwork){
    const canvas=document.createElement('canvas'),r=p.mmW/p.mmH;
    const w=canvas.width=Math.max(1,Math.round(320*Math.min(1,r)));
    const h=canvas.height=Math.max(1,Math.round(320*Math.min(1,1/r)));
    const ctx=canvas.getContext('2d'),img=ctx.createImageData(w,h);
    const rgb=c=>c.slice(1).match(/../g).map(s=>parseInt(s,16));
    const colors=p.art.palette.map(rgb),warp=rgb(p.warp),weft=rgb(p.weft);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const u=(x+.5)/w,v=(y+.5)/h;
      const at=(a,b)=>Math.floor(v*b)*a+Math.floor(u*a);
      let c;
      if(artwork)c=colors[p.art.a[at(p.art.w,p.art.h)]];
      else if(m.face)c=m.face[at(m.faceW,m.faceH)]?warp:weft;
      else{
        let n=0;const i=Math.floor(u*m.nx),j=Math.floor(v*m.ny);
        for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)n+=m.up[((j+dy+m.ny)%m.ny)*m.nx+(i+dx+m.nx)%m.nx];
        const q=n*n/(n*n+(25-n)**2);c=warp.map((a,k)=>q*a+(1-q)*weft[k]);
      }
      img.data.set(c,(y*w+x)*4);img.data[(y*w+x)*4+3]=255;
    }
    ctx.putImageData(img,0,0);return canvas;
  }
  function preview(root,proposal){
    const {p,summary,sample:{m,p:cloth,warnings,changes}}=proposal;
    const add=(el,name,text,cls='')=>{
      const child=document.createElement(name);child.className=cls;child.textContent=text;el.append(child);return child;
    };
    const pair=add(root,'div','','loom-pair');
    for(const [name,art] of [['Artwork',true],[cloth.pocket?'Pocket face':'Woven estimate',false]]){
      const box=add(pair,'div','');box.append(swatch(p,m,art));add(box,'small',name);
    }
    add(root,'strong',m.nx+' × '+m.ny+' crossings · longest float '+(Number.isFinite(m.worst.len)?m.worst.len:'unbound'));
    add(root,'small',(m.nx*10/p.mmW).toFixed(2)+' ends/cm · '+(m.ny*10/p.mmH).toFixed(2)+' picks/cm');
    for(const [label,old,v] of summary){
      const row=add(root,'div','','loom-change');add(row,'small',label);
      for(const val of old===''?[v]:[old,' → ',v]){
        if(hex(val))add(row,'i','').style.backgroundColor=val;
        add(row,'span',String(val));
      }
    }
    for(const msg of [...warnings,...changes])add(root,'p',msg,'ws-message');
    add(root,'p',(proposal.changed?'The top Undo arrow restores the entire edit. ':'')+(cloth.pocket?'Pocket weave opens in Hello World for review and export. The editor keeps the single-layer source.':'No files will be shared.'));
  }
  return {plan,preview};
})();
