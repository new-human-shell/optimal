'use strict';
// Node 18+ and Python 3. Every archive is checked in memory, without extraction.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const E = require('../assets/engine.js');
const Pack = require('../assets/pack.js');
const Project = require('../assets/project.js');
const preview = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const repeat = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aZkAAAAASUVORK5CYII=', 'base64');
const verify = `
from io import BytesIO
from zipfile import ZipFile, ZIP_STORED
from html.parser import HTMLParser
from xml.etree import ElementTree
import json, sys
class Sheet(HTMLParser):
    def __init__(self):
        super().__init__()
        self.images = []
        self.tables = 0
        self.swatches = 0
    def handle_starttag(self, tag, attrs):
        assert tag not in ['script', 'iframe', 'object', 'embed', 'link', 'form', 'a']
        assert not any(name.lower().startswith('on') for name, value in attrs)
        if tag == 'img': self.images.append(dict(attrs)['src'])
        if tag == 'table': self.tables += 1
        if tag == 'svg': self.swatches += 1
with ZipFile(BytesIO(sys.stdin.buffer.read())) as z:
    assert z.testzip() is None
    assert all(f.compress_type == ZIP_STORED for f in z.infolist())
    names = z.namelist()
    assert len(set(names)) == len(names)
    if 'specs.json' in names:
        spec = json.loads(z.read('specs.json'))
        sheet = Sheet()
        sheet.feed(z.read('mill-sheet.html').decode('utf-8'))
        assert sheet.images == ['preview.png', 'repeat.png']
        assert sheet.swatches == len(spec['bindings'])
        assert sheet.tables == 2
        assert all(name in names for name in sheet.images)
        if spec['art']['vector']:
            ElementTree.fromstring(z.read(spec['art']['vector']))
        else: assert 'repeat.svg' not in names
    print(json.dumps(names))
`;
function unzip(raw) {
  assert.ok(raw instanceof Uint8Array && raw.length <= 84000000);
  const proc = spawnSync('python3', ['-c', verify], {input: raw, encoding: 'utf8'});
  if (proc.error) throw proc.error;
  assert.equal(proc.status, 0, proc.stderr);
  const paths = JSON.parse(proc.stdout), bytes = Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength);
  const files = new Map();
  let i = 0;
  for (const path of paths) {
    assert.equal(bytes.readUInt32LE(i), 0x04034b50);
    const size = bytes.readUInt32LE(i + 18), name = bytes.readUInt16LE(i + 26);
    assert.equal(bytes.toString('utf8', i + 30, i + 30 + name), path);
    const start = i + 30 + name + bytes.readUInt16LE(i + 28);
    files.set(path, bytes.subarray(start, start + size));
    i = start + size;
  }
  assert.equal(bytes.readUInt32LE(i), 0x02014b50);
  return files;
}
function checkFiles(p, m) {
  const files = unzip(Pack.make(p, m, preview, repeat));
  assert.ok(files.get('preview.png').equals(preview));
  assert.ok(files.get('repeat.png').equals(repeat));
  assert.ok(files.get('lift.bmp').equals(m.bytes));
  assert.deepEqual(E.tiff(files.get('repeat.tif')).a, p.art.a);
  const spec = JSON.parse(files.get('specs.json'));
  assert.equal(spec.name, p.name);
  assert.equal(spec.width, p.width);
  assert.equal(spec.length, p.length);
  assert.equal(spec.gsm, p.gsm);
  assert.equal(spec.endsPerCm, m.nx * 10 / p.mmW);
  assert.equal(spec.picksPerCm, m.ny * 10 / p.mmH);
  assert.equal(spec.lifted, m.lifted);
  assert.equal(spec.files.cad, 'draft.ada');
  const draft = JSON.parse(files.get(spec.files.cad)).draft_nodes[0].compressed_draft;
  assert.deepEqual(Uint8Array.from(draft.compressed_drawdown), m.up);
  assert.deepEqual(spec.counts, m.counts);
  assert.deepEqual(spec.overrides, p.overrides);
  assert.deepEqual(spec.art.palette, p.art.palette);
  assert.equal(spec.art.vector, files.has('repeat.svg') ? 'repeat.svg' : null);
  const sheet = files.get('mill-sheet.html').toString();
  assert.match(sheet, /Quotation only/);
  assert.match(sheet, /不得用于承载婴幼儿/);
  assert.match(sheet, /No machine controls/);
  assert.match(sheet, /@page/);
  assert.match(sheet, /End 1 at left/);
  assert.ok(sheet.includes(spec.endsPerCm.toFixed(2)));
  assert.ok(sheet.includes(spec.picksPerCm.toFixed(2)));
  assert.equal(sheet.includes('repeat.svg'), files.has('repeat.svg'));
  const zones = E.tiff(files.get('zones.tif'));
  assert.deepEqual(zones.a, m.zone);
  assert.equal(zones.w, p.nx); assert.equal(zones.h, p.ny);
  const bindings = spec.bindings.map((b, index) => {
    assert.equal(b.bits, p.bindings[index].bits);
    const bytes = files.get(b.file);
    assert.ok(bytes.subarray(38, 46).equals(m.bytes.subarray(38, 46)));
    const tile = E.readBmp(bytes);
    assert.equal(tile.nx, b.size); assert.equal(tile.ny, b.size);
    return tile;
  });
  const final = E.readBmp(files.get('lift.bmp'));
  for (let i = 0; i < zones.a.length; i++) {
    const x = i % p.nx, pick = p.ny - 1 - Math.floor(i / p.nx);
    const tile = bindings[zones.a[i]];
    const base = tile.up[(tile.ny - 1 - pick % tile.ny) * tile.nx + x % tile.nx];
    const expected = p.overrides[i] ?? base;
    if (expected !== final.up[i]) assert.fail('Handoff differs at crossing ' + i);
  }
  return {files, spec, sheet};
}
const ref = path.join(__dirname, '..', 'reference');
const p = Project.newProject(E.tiff(fs.readFileSync(path.join(ref, 'LD-W01-Ice-Plum.tif'))));
const fixture = checkFiles(p, Project.compile(p));
assert.ok(fs.readFileSync(path.join(ref, 'LD-W01-Trial-1200x960.bmp')).equals(fixture.files.get('lift.bmp')));
assert.deepEqual(fixture.spec.warnings, []);
assert.equal(fixture.files.size, 12);
assert.equal(fixture.spec.longestFloat, 4);
assert.equal(fixture.spec.art.vector, 'repeat.svg');
console.log('PASS  Python ZIP CRC and XML checks, all 1,152,000 LD-W01 lifts from bindings and zones');

const custom = Project.newProject({w: 3, h: 2, a: Uint8Array.of(0, 1, 2, 2, 1, 0), palette: E.palette});
Object.assign(custom, {name: '<script>alert(3)</script> 织厂', width: 77.5, length: 451.5,
  product: '</div><img src="external">', notes: '"&<script> \n测试', fiber: 'Silk & cotton',
  mmW: 112.2, mmH: 130, nx: 17, ny: 23, maxFloat: 1});
custom.bindings[1] = {...E.presets[3], name: '<svg onload="bad">'};
const baseline = Project.compile(custom);
custom.overrides[0] = 1 - baseline.up[0];
custom.overrides[121] = 1 - baseline.up[121];
const edited = checkFiles(custom, Project.compile(custom));
assert.match(edited.sheet, /&lt;script&gt;alert/);
assert.match(edited.sheet, /&lt;svg onload/);
assert.match(edited.sheet, /Silk &amp; cotton/);
assert.match(edited.sheet, /Binding phase resets/);
assert.match(edited.sheet, /Manual lift edits/);
assert.match(edited.sheet, /exceeds the requested limit/);
assert.ok(!edited.files.get('lift.bmp').equals(baseline.bytes));
assert.equal(edited.spec.overrideCount, 2);
assert.equal(edited.spec.bindings[0].aligned, false);
console.log('PASS  Independent reconstruction after manual edits, bilingual sheet, HTML escaping and phase warnings');

const noisy = Project.newProject({w: 900, h: 900, palette: E.palette.slice(0, 2),
  a: Uint8Array.from({length: 810000}, (_, i) => (i + Math.floor(i / 900)) & 1)});
noisy.nx = 13; noisy.ny = 19;
noisy.bindings = Array.from({length: 2}, () => ({size: 1, bits: '0', name: 'Unbound'}));
const overflow = checkFiles(noisy, Project.compile(noisy));
assert.ok(!overflow.files.has('repeat.svg'));
assert.equal(overflow.spec.longestFloat, 'unbound');
assert.equal(overflow.spec.worst.len, 'unbound');
assert.deepEqual(overflow.spec.runs, [['unbound', 0], ['unbound', 0]]);
assert.match(overflow.sheet, /Unbound/);
assert.match(overflow.sheet, /never changes sides/);
assert.throws(() => Pack.make({...noisy, nx: 15}, Project.compile(noisy), preview, repeat));
assert.throws(() => Pack.zip({'../test': 'bad'}));
assert.throws(() => Pack.zip([['a', 'text'], ['a', 'text']]));
assert.equal(unzip(Pack.zip({'分区/格子.txt': '织造'})).get('分区/格子.txt').toString(), '织造');
console.log('PASS  Optional SVG fallback, unbound-thread warnings and UTF-8 ZIP compatibility');
