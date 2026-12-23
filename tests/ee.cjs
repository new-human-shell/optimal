'use strict';
// Node and Python stdlib suffice. Cross-check decoding with Pillow if installed.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const EE = require('../assets/ee.js');
const E = require('../assets/engine.js');
const Project = require('../assets/project.js');
const ice = fs.readFileSync(path.join(__dirname, '../assets/ice.tif'));
const p = Project.newProject(E.tiff(ice));
assert.throws(() => EE.make({...p, mmH: 0}), /1,500/);
assert.throws(() => EE.make({...p, mmW: 1501}), /1,500/);
assert.throws(() => EE.make({...p, art: {...p.art, palette:['#010203']}}), /indexed design/);
const zip = EE.make(p);
assert(zip instanceof Uint8Array && zip.length < 3000000);
const py = `
from io import BytesIO
from struct import unpack_from
from xml.etree import ElementTree
from zipfile import ZipFile
import sys
try:
    from PIL import Image
except ImportError:
    Image = None
with ZipFile(BytesIO(sys.stdin.buffer.read())) as z:
    assert z.testzip() is None and len(z.namelist()) == 4
    brief = z.read('REQUEST.txt').decode('utf-8')
    for phrase in ['#11253F', '#354F71', '#E7C977', 'artwork proof only', 'polyester']:
        assert phrase in brief
    svg = ElementTree.fromstring(z.read('Ice-Plum-35cm.svg'))
    assert svg.get('width') == svg.get('height') == '350mm'
    assert svg.get('viewBox') == '0 0 2100 2100'
    assert len(svg) == 3
    for cm in [35,150]:
        raw = z.read('Ice-Plum-%dcm.tif' % cm)
        ifd = unpack_from('<I', raw, 4)[0]
        entries = unpack_from('<H', raw, ifd)[0]
        tags = {}
        for i in range(entries):
            k,t,n,v = unpack_from('<HHII', raw, ifd+2+i*12)
            tags[k] = v
        assert (tags[256], tags[257]) == (cm*60,2100)
        assert tags[296] == 3 and tags[259] == 32773
        for k in [282,283]:
            n,d = unpack_from('<II',raw,tags[k])
            assert n / d == 60
        if Image:
            im = Image.open(BytesIO(raw))
            im.load()
            assert im.mode == 'P' and im.size == (cm*60,2100)
            assert im.getpalette()[:9] == list(bytes.fromhex('11253f354f71e7c977'))
            if cm == 35:
                tile = im
            else:
                for x in range(0,im.width,2100):
                    w = min(2100,im.width-x)
                    assert im.crop((x,0,x+w,2100)).tobytes() == tile.crop((0,0,w,2100)).tobytes()
        sys.stdout.buffer.write(raw)
`;
const check = spawnSync('python3', ['-c',py], {input:zip, maxBuffer:3000000});
assert.equal(check.status, 0, check.stderr.toString());
const data = check.stdout;
const offset = data.indexOf(Buffer.from([73,73,42,0,8,0,0,0]),8);
assert(offset > 0);
for (const [w,raw] of [[2100,data.subarray(0,offset)], [9000,data.subarray(offset)]]) {
  const tile = E.tiff(raw);
  assert.deepEqual([tile.w,tile.h,tile.palette],[w,2100,p.art.palette]);
  for (let y = 0; y < tile.h; y++) {
    const sourceY = Math.floor((4*y+2)/3);
    for (let x = 0; x < w; x++) {
      const sourceX = Math.floor((4*(x%2100)+2)/3);
      if (tile.a[w*y+x] !== p.art.a[sourceY*2800+sourceX])
        assert.fail('Mismatch at ' + x + ',' + y);
    }
  }
}
console.log('PASS  EE artwork proof, 35 and 150 cm TIFFs at 60 px/cm, all 23,310,000 pixels, SVG and terms');

// A new name, arbitrary clean colours and a non-square, fractional repeat.
const custom = Project.newProject({w:9,h:5,a:Uint8Array.from({length:45},(_,i)=>(i%8)),
  palette:['#090807','#212233','#764632','#11aa42','#aa5284','#773311','#addfee','#402211']},
  '水莲 / Sample\n2026');
custom.mmW=120.15;
custom.mmH=60.25;
const unpack = `
from io import BytesIO
from struct import unpack_from, pack
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import sys
with ZipFile(BytesIO(sys.stdin.buffer.read())) as z:
    assert z.testzip() is None
    names = z.namelist()
    assert not any('/' in name or '..' in name or 'Ice' in name for name in names)
    assert len(names) == 4
    brief = z.read('REQUEST.txt').decode()
    for word in ['水莲 / Sample 2026','Index 7    #402211','12.015 × 6.025 cm','150 × 6.025 cm']:
        assert word in brief
    for word in ['Ice Plum','ICE PLUM','35 cm','35 × 35','Pale gold','11253F','Deep navy']:
        assert word not in brief
    assert all(name in brief for name in names[1:])
    svg=ET.fromstring(z.read(names[3]))
    assert svg.get('width')=='120.15mm' and svg.get('height')=='60.25mm'
    assert len(svg)==8
    for name,microns in [(names[1],120150),(names[2],1500000)]:
        data=z.read(name)
        tags={}
        for k in range(unpack_from('<H',data,8)[0]):
            key,_,_,value=unpack_from('<HHII',data,10+k*12)
            tags[key]=value
        assert tags[296]==3
        for key,dim,physical in [(282,256,microns),(283,257,60250)]:
            n,d = unpack_from('<II',data,tags[key])
            assert n / d >= 60 and tags[dim]*d*10000 == n*physical
        sys.stdout.buffer.write(pack('<I',len(data))+data)
`;
const proof=spawnSync('python3',['-c',unpack],{input:EE.make(custom),maxBuffer:8000000});
assert.equal(proof.status,0,proof.stderr.toString());
let k=0;
for(const w of [721,9000]){
 const n=proof.stdout.readUInt32LE(k);k+=4;
 const tile=E.tiff(proof.stdout.subarray(k,k+n));k+=n;
 assert.deepEqual([tile.w,tile.h,tile.palette],[w,362,custom.art.palette]);
 for(let x=0;x<w;x++)for(let y=0;y<tile.h;y++){
   const srcY=Math.floor((y+.5)*5/362);
   const srcX=w===721?Math.floor((x+.5)*9/721):Math.floor((((2*x+1)*10)%14418)*9/14418);
   if(tile.a[y*w+x]!==custom.art.a[srcY*9+srcX])assert.fail('Incorrect rectangular repeat at '+x+','+y);
 }
}
const busy=Project.newProject({w:920,h:920,a:Uint8Array.from({length:920*920},(_,i)=>(i+Math.floor(i/920))&1),palette:['#ffffff','#131313']},'Tiny grid');
busy.mmW=busy.mmH=153.333;
const dense=Buffer.from(EE.make(busy));
assert.ok(!dense.includes('.svg'));
assert.ok(dense.includes('150cm.tif'));
const same=Buffer.from(EE.make({...custom,mmH:1500,mmW:1500}));
assert.ok(same.includes('panel-150cm.tif')&&!same.includes('.svg'));
console.log('PASS  EE arbitrary artwork, fractional scale, 8 colours, safe names, identical-width tile and optional SVG fallback');
