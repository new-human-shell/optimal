/* Ice Plum sample request. An independent, immutable starting point for the
   tutorial. All pick indices are bottom-up, all image arrays are top-down. */
;(function () {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('./engine.js') : window.Engine;
  const P = node ? require('./project.js') : window.Project;
  const zip = node ? require('./pack.js').zip : window.Pack.zip;
  const cad = node ? require('./adacad.js') : window.AdaCad;
  const pattern = 'Ice Plum';
  const W = 1200, H = 960;
  function design(raw, pocket) {
    const base = P.newProject(E.tiff(raw),pattern);
    if (base.art.w !== 2800 || base.art.h !== 2800 || base.art.palette.length !== 3)
      throw Error('The Ice Plum master is missing. Reopen the example.');
    const map = P.compile(base);
    const p = {...base, pocket: !!pocket};
    const {nx, ny} = map;
    let m = map;
    if (pocket) {
      // One A/B pair of ends and of picks for every design cell. Both layers
      // are plain weave. On a B pick raise A if A is the face, vice versa on A.
      p.nx = 2*nx; p.ny = 2*ny;
      p.name = pattern + ' · Pocket study';
      p.warpSpec = p.weftSpec = 'Odd navy / even pale gold';
      const up = new Uint8Array(p.nx*p.ny), face = new Uint8Array(nx*ny);
      let lifted = 0;
      for (let y=0; y<ny; y++) {
        const pick = ny-1-y;
        for (let x=0; x<nx; x++) {
          const i = y*nx+x, j = 2*y*p.nx+2*x;
          const aTop = face[i] = +(map.zone[i] !== 2);
          const plain = 1-((x+pick)&1);
          up[j] = aTop;             // A warp, B pick
          up[j+1] = plain;          // B warp, B pick
          up[j+p.nx] = plain;       // A warp, A pick
          up[j+p.nx+1] = 1-aTop;   // B warp, A pick
          lifted += 1+2*plain;
        }
      }
      m = {nx:p.nx, ny:p.ny, up, face, lifted,
        bytes:E.bmp(up,p.nx,p.ny,p.mmW,p.mmH), ...E.floats(up,p.nx,p.ny)};
    }
    // Deliberately check what a recipient decodes rather than only validating
    // the working arrays. No claims about yarns, mechanical setup or strength.
    const read = E.readBmp(m.bytes);
    if (read.nx !== p.nx || read.ny !== p.ny || read.up.some((v,i)=>v!==m.up[i]) ||
        !Number.isFinite(m.worst.len) || m.worst.len>p.maxFloat ||
        (pocket && (!m.face.includes(1) || !m.face.includes(0))))
      throw Error('Check failed. The example draft cannot be shared.');
    return {p,m,raw,source:base,tag:pocket?'Ice-Plum-Pocket':'Ice-Plum-Single'};
  }
  function width(d) {
    const {p,m}=d, twice=2*p.nx;
    const a=new Uint8Array(twice*p.ny);
    for(let y=0;y<p.ny;y++){
      const row=m.up.subarray(y*p.nx,(y+1)*p.nx);
      a.set(row,twice*y); a.set(row,twice*y+p.nx);
    }
    return E.bmp(a,twice,p.ny,700,350);
  }
  function info(d) {
    const {p,m}=d;
    return {
      name:p.name, purpose:'Sampling feasibility and quotation only. No production controls.',
      structure:p.pocket?'Double cloth with layer exchange, experimental':'Single cloth Jacquard',
      finishedTarget:{widthCm:70, lengthCm:460, gsm:250, fiber:'Cotton, mill to advise'},
      repeatMm:[350,350], ends:p.nx, picks:p.ny, bodyEnds:2*p.nx,
      finishedEndsPerCm:p.nx/35, finishedPicksPerCm:p.ny/35,
      location:'Front. First end at left. First pick at bottom. Black raises warp.',
      warp:p.warpSpec, weft:p.weftSpec, navy:p.warp, paleGold:p.weft,
      liftCount:m.lifted, cyclicMaxima:m.runs, longestRun:m.worst.len,
      runs:'[[horizontal white, horizontal black], [vertical white, vertical black]] in the composite lift chart',
      regions:p.pocket?['A facing','A facing','B facing']:p.bindings,
      bindingOrder:p.pocket?'Paired ends and picks AB. On own picks use plain, odd pair up on odd pick pair. On opposite picks lift the facing system.':
        'Lower left first. Read each 5 by 5 binding left to right, then upward.',
      edgeAllowance:'Body only. Add selvedges, tails, finishing shrinkage and hem allowance at the mill.'
    };
  }
  function brief(d) {
    const {p,m}=d, s=info(d);
    const method = p.pocket ?
      'Experimental pocket study. Alternate A navy and B pale gold in BOTH directions. Odd ends and odd picks are A. Each system is plain weave on its own picks. On opposite-system picks raise only the facing system. In exchange.tif black = A facing, gold = B facing. Each cell covers 2 ends × 2 picks. Source indices 0 and 1 merge to A, index 2 to B. Review the size and anchoring of all open areas. Propose ties and finer yarns or a different construction if needed.\n双层换层试样。经纬均按 A 藏蓝、B 浅金 1:1 交替排列，奇数经纬为 A。两层均用平纹。换层图黑色为 A 层在上，金色为 B 层在上，每格两经两纬。请核对袋区大小、接结、换层和纱支，必要时调整。' :
      'Single-layer Jacquard. Navy warp, pale gold weft. Three artwork indices select three 5 × 5 bindings in specs.json. zones.tif is indexed at the crossing grid. Use the lower left as the common origin.\n单层提花。藏蓝经纱，浅金纬纱。三个色区对应三种 5 × 5 组织，组织数据见 specs.json。以左下角为共同起点。';
    return [
      'OPTIMAL    /    ICE PLUM    /    ' + (p.pocket?'P02  DOUBLE CLOTH':'S01  SINGLE CLOTH'),
      'SAMPLE INQUIRY ONLY    ·    仅供打样询价',
      'Please quote one woven design prototype, with no bulk commitment. A strike-off showing one full repeat is an alternative. Please wait for written approval.\n请报一条机织背巾设计样的费用，暂不承诺大货。如不便，请另报一个完整花回的试织价。书面确认前请勿开机。',
      '01    FINISHED TARGETS    /    成品参考',
      'Cotton, approx. 250 g/m², 70 × 460 cm finished. Confirm feasibility, dimensional change and measurement method. Navy and pale gold are visual targets. Please propose stock yarns and send shade references.\n棉，目标克重约 250 g/m²，成品约 70 × 460 cm。请确认缩率及量法，并提供在机纱线、色卡及工艺建议。',
      '02    STRUCTURE    /    组织',
      method,
      '03    OPEN THE DRAFT    /    读图',
      'Start with front.png and reverse.png for a visual guide. Colors and handle require a physical sample. repeat.tif is the original indexed 35 × 35 cm artwork.\n正反面效果图仅供参考。原稿 repeat.tif 为 35 × 35 cm 的单花回分色图。',
      'lift.bmp   ' + p.nx + ' ends × ' + p.ny + ' picks. One repeat.\nbody.bmp   ' + (2*p.nx) + ' ends × ' + p.ny + ' picks. Two identical repeats across 70 cm without edges. Choose ONE of the two BMPs. Do not stack them.\n单花回见 lift.bmp。两花回并排见 body.bmp，不含布边。两者选一。',
      'In ArahWeave use the weave editor, File → Load weave. Preserve pixel dimensions. Black = warp up. One pixel per crossing. End 1 at left, pick 1 at bottom. Verify orientation and polarity before mapping. draft.ada is an editable AdaCAD copy of lift.bmp.\n纹版草图请勿缩放。每像素一个交织点。黑为经浮点。左起第一根经纱，下起第一纬。请核对正反、方向及起点。',
      'Finished density targets   ' + s.finishedEndsPerCm.toFixed(2) + ' ends/cm × ' + s.finishedPicksPerCm.toFixed(2) + ' picks/cm.\nWarp-up pixels per repeat   ' + m.lifted + ' of ' + m.up.length + '. Longest like-bit run across joins   ' + m.worst.len + '. This is a digital check only.\n成品参考密度见上。已进行数字检查，仍需实物测试。',
      '04    MILL REVIEW    /    织厂复核',
      'Continue the 35 cm repeat along the warp. 460 cm spans 13 full repeats and 5 cm before allowances. Please add allowances for edges, hems, ends and shrinkage. Propose any necessary redraft from repeat.tif. Supply yarn counts, loom width, number of ends per repeat, picks per repeat, hook mapping, control functions, weft selection and controller format. Please return your proof and quote before weaving.\n沿经向连续循环，净长 460 cm 对应 13 个花回另加 5 cm。请另计布边、卷边、尾端及缩率。需要调整时请从原稿重新制版。请确认纱支、门幅、每花经纬数、穿综通丝、辅助针、选纬及机型格式。请先回传意匠图及报价。',
      'No production card or safety approval. No infant use. Please advise on finished-product testing.\n非上机纹版，未经安全验证。不得用于承载婴幼儿。请说明成品检测方案。'
    ].join('\n\n')+'\n';
  }
  function make(d,front,reverse) {
    const {p,m}=d;
    const map=p.pocket ? ['exchange.tif',E.indexed({a:Uint8Array.from(m.face,x=>1-x),w:W,h:H},['#000000',p.weft],350,350)] :
      ['zones.tif',E.indexed({a:m.zone,w:W,h:H},p.art.palette,350,350)];
    return zip([['START-HERE.txt',brief(d)],['front.png',front],['reverse.png',reverse],
      ['repeat.tif',d.raw],['lift.bmp',m.bytes],['body.bmp',width(d)],map,
      ['specs.json',JSON.stringify(info(d),null,2)],['draft.ada',cad.make(p,m)]]);
  }
  const api={design,width,make,info,brief};
  if(node) module.exports=api; else window.Sample=api;
})();
