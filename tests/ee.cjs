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
assert.throws(() => EE.make({...p, mmH: 355}), /original Ice Plum/);
assert.throws(() => EE.make({...p, art: {...p.art, palette:['#010203']}}), /original Ice Plum/);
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
    for phrase in ['#11253F', '#354F71', '#E7C977', 'No infant carrying', 'polyester']:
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
