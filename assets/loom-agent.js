// Only numbers and named, bounded operations cross the extension boundary.
// Neither the project, artwork, manual edits, nor file and sharing APIs do.
'use strict';
const LoomAgent=(()=>{
  const panels={Design:'home',Draw:'draw',Weave:'weave',Inspect:'inspect',Export:'export'};
  const places={home:'Design',draw:'Draw',weave:'Weave',inspect:'Inspect',export:'Export'};
  const metrics={
    width:'Finished width in cm',length:'Finished length in cm',gsm:'Fabric weight in g/m²',
    mmW:'Repeat width in mm',mmH:'Repeat length in mm',nx:'Warp ends per repeat',ny:'Weft picks per repeat',
    regions:'Artwork color regions',pixelsWide:'Artwork width in px',pixelsHigh:'Artwork height in px',
    longest:'Longest float, or 0 if unbound',unbound:'1 if an unbound thread exists, 0 otherwise',
    maxFloat:'Float warning limit',lifted:'Warp lifts per repeat',manualEdits:'Hand-edited crossings'
  };
  const examples=[
    {ask:'Add a sample budget to Design. Let me change the quantity and price per square meter.',
      tool:{title:'Sample budget',place:'home',blocks:[
        {type:'number',key:'copies',label:'Copies',start:1},
        {type:'number',key:'price',label:'Price per m²',start:20},
        {type:'value',label:'Finished area',unit:'m²',expr:['/', ['*',['*','width','length'],'copies'],10000]},
        {type:'value',label:'Estimated cloth cost',unit:'USD',expr:['/', ['round',['/', ['*',['*','price','copies'],['*','width','length']],100]],100]},
        {type:'text',text:'Excludes waste, finishing and delivery.'},
        {type:'button',label:'Edit dimensions',action:'details',args:{}}
      ]}},
    {ask:'Add two one-tap yarn palettes, a swap button and a count of my favorite trials to Design.',
      tool:{title:'Color trials',place:'home',blocks:[
        {type:'button',label:'Pine & peach',action:'yarns',args:{warp:'#164C42',weft:'#FFC598'}},
        {type:'button',label:'Ink & lilac',action:'yarns',args:{warp:'#222346',weft:'#D7C5F0'}},
        {type:'button',label:'Swap yarns',action:'swapYarns',args:{}},
        {type:'stepper',key:'favorites',label:'Favorites',start:0},
        {type:'text',text:'Use the undo arrow to restore the previous colors.'}
      ]}}
  ];

  function install({current,edit,act,changeTab,message,review}){
    function read(){
      const {p,plan}=current();
      if(!p)return {};
      const {width,length,gsm,mmW,mmH,nx,ny,maxFloat,art}=p;
      const unbound=Number(!Number.isFinite(plan.worst.len));
      return {width,length,gsm,mmW,mmH,nx,ny,maxFloat,regions:art.palette.length,pixelsWide:art.w,pixelsHigh:art.h,
        lifted:plan.lifted,manualEdits:Object.keys(p.overrides).length,unbound,longest:unbound?0:plan.worst.len};
    }
    const go=(label,key)=>({label,run:()=>act(key)});
    const actions={
      tab:{label:'Open editor tab',args:{tab:Object.keys(panels)},run:({tab})=>{
        if(Object.keys(panels).includes(tab))changeTab(tab);
      }},
      view:{label:'Inspect repeat or cloth',args:{mode:['repeat','front','back','lift']},run:({mode})=>{
        if(mode==='repeat')changeTab('Design','art');
        else if(mode==='lift')changeTab('Inspect','lift',false);
        else if(mode==='front'||mode==='back')changeTab('Inspect','cloth',mode==='back');
      }},
      details:go('Edit dimensions and weight','details'),density:go('Edit repeat and density','spec'),
      layout:go('Open layout editor','layout'),palette:go('Choose yarns','yarn'),
      longestFloat:{label:'Jump to longest float',run:()=>{changeTab('Inspect');act('jump')}},
      factories:go('Browse mill contacts','factories'),
      tutorial:go('Start Hello World','hello'),
      yarns:{label:'Apply warp and weft display colors',args:{warp:'color',weft:'color'},run:({warp,weft})=>{
        if(![warp,weft].every(c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)))return;
        edit({warp,weft,warpSpec:warp,weftSpec:weft},'cloth');
      }},
      swapYarns:{label:'Swap warp and weft colors and descriptions',run:()=>{
        const {warp,weft,warpSpec,weftSpec}=current().p;
        edit({warp:weft,weft:warp,warpSpec:weftSpec,weftSpec:warpSpec},'cloth');
      }},
      dimensions:{label:'Set width and length in cm and weight in g/m²',
        args:{width:{min:1,max:1000},length:{min:1,max:100000},gsm:{min:1,max:5000}},
        run:({width,length,gsm})=>edit({width,length,gsm})},
      binding:{label:'Assign a weave to one numbered region',args:{
        region:{min:1,max:8},weave:Engine.presets.map(p=>p.name)
      },run:({region,weave})=>{
        const bindings=current().p.bindings.slice(),preset=Engine.presets.find(p=>p.name===weave);
        if(!preset||!Number.isInteger(region)||region<1||region>bindings.length)return message('Choose an existing region from 1 to '+bindings.length+'.');
        bindings[region-1]={...preset};edit({bindings},'cloth');
      }}
    };
    const distance=['+',['abs',['-','x',47.5]],['abs',['-','y',47.5]]];
    examples.push(
      {ask:'Add a twill designer to Weave. Let me choose a region, adjust over and under counts and reverse the diagonal.',
        tool:{title:'Twill studio',place:'weave',blocks:[{
          type:'program',key:'twill',init:{zone:1,over:3,under:2,reverse:false},
          functions:{
            size:{params:[],body:['+','$over','$under']},
            valid:{params:[],body:['and',['<=',['call','size'],16],
              ['=',3,['len',['filter',['list','$zone','$over','$under'],['and',['>', '$item',0],['=',['round','$item'],'$item']]]]]]}
          },
          view:[
            {type:'number',label:'Artwork region',key:'zone'},
            {type:'number',label:'Warp over',key:'over'},
            {type:'number',label:'Warp under',key:'under'},
            {type:'check',label:'Reverse diagonal',key:'reverse'},
            {type:'text',show:['not',['call','valid']],text:'Use positive whole numbers. Over plus under can be at most 16.'},
            {type:'text',show:['>','$zone','$regions'],text:['cat','This drawing has ', '$regions',' regions.']},
            {type:'button',label:['cat','$over','/','$under',' twill'],disabled:['or',['not',['call','valid']],['>','$zone','$regions']],
              changes:[{op:'region',region:'$zone',draft:{size:['call','size'],
                expr:['list','<',['list','%',['list',['if','$reverse','-','+'],'x','y'],['call','size']],'$over']}}]}
          ]
        }]}},
      {ask:'Replace my tile with nested diamonds. Give the border an eight-end zigzag weave.',
        tool:{title:'Diamond lattice',changes:[
          {op:'pattern',w:96,h:96,palette:['#193354','#987E54','#E7C977'],
            expr:['if',['<',distance,28],1,['if',['<',distance,32],3,['if',['<',distance,48],2,3]]]},
          {op:'region',region:2,draft:{size:8,
            expr:['<',['%',['+',['min','x',['-',8,'x']],'y'],4],2]}}
        ]}},
      {ask:'Make a 512 × 512 pixel study of the current drawing bent into two gentle waves. Wrap pixels across the seam.',
        tool:{title:'Ripple',changes:[
          {op:'pattern',w:512,h:512,expr:['sample',['+','x',['round',['*',['/','w',12],['sin',['*',12.566370614359172,['/','y','h']]]]]],'y']}
        ]}},
      {ask:'Make a 35 × 180 cm scarf with a 175 mm repeat, pine and peach yarns, a mirrored motif and twill in region 1.',
        tool:{title:'Pine scarf',changes:[
          {op:'brief',product:'Scarf',width:35,length:180,gsm:160},
          {op:'repeat',mmW:175,mmH:175,endsPerCm:32,picksPerCm:24,maxFloat:5},
          {op:'layout',layout:'mirror'},
          {op:'yarns',warp:'#164C42',weft:'#FFC598',warpSpec:'Pine',weftSpec:'Peach'},
          {op:'region',region:1,color:'#164C42',weave:'3/1 twill'}]}},
      {ask:'Build a pocket weave from this artwork and let me inspect the layers.',
        tool:{title:'Pocket study',changes:[{op:'structure',kind:'pocket'}]}},
      {ask:'Give the yarn button a second line, rename Draw, and give the connected agent a green two-line label.',
        tool:{title:'My studio controls',place:'home',ui:[
          {target:'agent',when:'connected',title:'My studio',subtitle:'Talk to agent',color:'#FFFFFF',size:16,subtitleSize:11,background:'#185F50'},
          {target:'Draw',title:'Sketch',subtitle:'Edit',font:'serif'},
          {target:'yarn',title:'Colors',subtitle:'Choose yarns',background:'#D9EBDF',color:'#185F50',radius:12,padding:8}
        ],blocks:[]}}
    );
    function commit({source,p,sample,changed,review:show}){
      if(current().p!==source)throw Error('Your project changed. Preview the proposal again.');
      if(changed){
        edit(p,'cloth');
        const actual=current();
        const matches=Object.keys(p).every(k=>p[k]===actual.p[k])&&actual.plan.nx===p.nx&&actual.plan.ny===p.ny&&
          (sample.p.pocket||actual.plan.up.every((bit,i)=>bit===sample.m.up[i]));
        if(!matches)throw Error('Editor and preview differ. Use the top Undo arrow before continuing.');
        message('Project changes verified. Undo restores the previous version.');
      }
      if(show)review(sample);
    }
    let ready=false;
    return {mount(panel,tab){
      if(!ready){
        Workshop.setup({name:'Optimal',places,metrics,read,actions,examples,
          propose:t=>LoomChanges.plan(current().p,t),commit,notify:message});
        LoomControls.setup();
        const launcher=document.getElementById('loom-agent');
        launcher.onclick=()=>Workshop.open();launcher.disabled=false;ready=true;
      }
      const slot=document.createElement('div');
      slot.dataset.workshop=panels[tab];
      if(tab==='Design')panel.querySelector('.hello').after(slot);
      else panel.prepend(slot);
      Workshop.refresh();
    }};
  }
  return {install};
})();
