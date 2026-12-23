'use strict';
// Run with node loom/tests/project.cjs. No generated files or dependencies.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const P = require('../assets/project.js');
const E = require('../assets/engine.js');
const art = {
  w: 3, h: 2, a: new Uint8Array([0, 1, 2, 2, 0, 1]),
  palette: ['#11253f', '#354f71', '#E7C977']
};
const original = P.newProject(art);
assert.equal(original.name, 'Ice Plum');
assert.deepEqual(original.bindings, E.presets.slice(0, 3));
assert.deepEqual(original.art, art);
assert.notEqual(original.art.a, art.a);
assert.notEqual(original.art.palette, art.palette);
assert.notEqual(original.bindings[0], E.presets[0]);
assert.deepEqual([original.product, original.width, original.length, original.gsm, original.fiber],
  ['Baby wrap', 70, 460, 250, '100% cotton']);
assert.deepEqual([original.mmW, original.mmH, original.nx, original.ny, original.maxFloat],
  [350, 350, 1200, 960, 4]);
assert.deepEqual([original.warp, original.weft, original.warpSpec, original.weftSpec, original.notes],
  ['#193354', '#E7C977', 'Navy', 'Pale gold', '']);

for (let n = 1; n <= 8; n++) {
  const p = P.newProject({a: Uint8Array.of(0), w: 1, h: 1, palette: Array(n).fill('#445566')});
  const ratios = p.bindings.map(b => Array.from(b.bits).filter(v => v === '1').length / b.bits.length);
  assert.equal(p.bindings.length, n);
  assert.ok(ratios.every((v, i) => !i || ratios[i - 1] > v));
  assert.deepEqual(P.decode(P.encode(p)), p);
}

const p = P.newProject(art, 'Étude • 梅花');
Object.assign(p, {nx: 15, ny: 10, width: 72.5, length: 448, warp: '#aABBcc', notes: '北\n🧵',
  fiber: 'Silk + cotton', mmW: 120.4, mmH: 98.7, maxFloat: 5});
p.bindings[1] = {name: 'My twill', size: 3, bits: '110101011'};
const before = E.compile(p.art, p);
assert.deepEqual(P.compile(p), before);
for (let x = 0; x < p.nx; x++) p.overrides[x] = 1;
p.overrides[149] = 1 - before.up[149];
const plan = P.compile(p);
const expected = before.up.slice();
expected.fill(1, 0, p.nx);
expected[149] ^= 1;
assert.deepEqual(plan.zone, before.zone);
assert.deepEqual(plan.counts, before.counts);
assert.deepEqual(plan.up, expected);
assert.equal(plan.lifted, expected.reduce((sum, bit) => sum + bit, 0));
assert.deepEqual(plan.bytes, E.bmp(expected, p.nx, p.ny, p.mmW, p.mmH));
assert.deepEqual(E.readBmp(plan.bytes).up, expected);
assert.deepEqual({runs: plan.runs, worst: plan.worst}, E.floats(expected, p.nx, p.ny));
assert.equal(plan.worst.len, Infinity);

const bytes = P.encode(p);
assert.deepEqual(bytes.slice(-art.a.length), art.a);
assert.deepEqual(P.decode(bytes), p);
assert.deepEqual(P.decode(bytes.buffer), p);
const wrapped = Buffer.concat([Buffer.alloc(11), bytes, Buffer.alloc(4)]);
const opened = P.decode(wrapped.subarray(11, wrapped.length - 4));
assert.deepEqual(opened, p);
wrapped.fill(0);
assert.deepEqual(opened, p);
assert.deepEqual(P.compile(opened), plan);
assert.deepEqual(P.encode(opened), bytes);
const withExtra = {...p, ignored: true, art: {...p.art, ui: {}},
  bindings: p.bindings.map(b => ({...b, preset: 4}))};
assert.deepEqual(P.encode(withExtra), bytes);

const browser = {window: {}, TextDecoder, TextEncoder, atob, btoa};
for (const file of ['engine', 'project']) {
  vm.runInNewContext(fs.readFileSync(require.resolve('../assets/' + file + '.js'), 'utf8'), browser);
}
const web = browser.window.Project;
assert.equal(typeof web.compile, 'function');
assert.equal(web.to64(web.encode(web.decode(bytes))), P.to64(bytes));
assert.equal(web.to64(web.encode(web.newProject(art))), P.to64(P.encode(original)));

for (const count of [0, 1, 2, 3, 24575, 24576, 24577, 49153, 110004]) {
  const raw = Uint8Array.from({length: count}, (_, i) => i % 256);
  assert.equal(P.to64(raw), Buffer.from(raw).toString('base64'));
  assert.deepEqual(P.from64(P.to64(raw)), raw);
}
for (const bad of ['%', '++++=A==', 'AA==AAAA', 'AAAA\n', 'A===']) assert.throws(() => P.from64(bad));
for (const pos of [0, 7, 8, 12, 22, bytes.length - 1]) {
  const bad = bytes.slice();
  bad[pos] ^= 1;
  assert.throws(() => P.decode(bad));
}
assert.throws(() => P.decode(bytes.slice(0, -1)));
assert.throws(() => P.decode(new Uint8Array(5)));
for (const patch of [
  {nx: 9}, {ny: 12001}, {ny: 123.4}, {nx: 3500, ny: 3500}, {mmW: Infinity}, {mmH: -1},
  {maxFloat: 0}, {width: 0}, {length: -10}, {gsm: NaN}, {warp: '#XYZ000'}, {weft: '#abc'},
  {name: false}, {notes: 'a'.repeat(65537)}, {product: null}, {bindings: []},
  {bindings: p.bindings.map(b => ({...b, size: 0}))},
  {bindings: p.bindings.map(b => ({...b, size: 17, bits: '0'.repeat(289)}))},
  {bindings: p.bindings.map(b => ({...b, name: {}, bits: '0'.repeat(b.size * b.size)}))},
  {bindings: p.bindings.map(b => ({...b, bits: 'x'.repeat(b.size * b.size)}))},
  {overrides: []}, {overrides: {150: 1}}, {overrides: {'01': 1}}, {overrides: {'-1': 0}},
  {overrides: {'1e2': 1}}, {overrides: {1: 2}}, {overrides: {0: '1'}},
  {overrides: JSON.parse('{"__proto__":0}')}, {overrides: null},
  {art: {...art, w: 4097}}, {art: {...art, w: 3001, h: 3001}}, {art: {...art, h: 3}},
  {art: {...art, a: Uint8Array.of(0, 1, 2, 3, 4, 5)}}, {art: {...art, palette: ['#XYZABC']}}
]) assert.throws(() => P.validate({...p, ...patch}));

// Construct a valid checksum independently, so malformed metadata reaches
// the file parser even if the bytes have been modified.
function untrusted(meta, pixels = art.a) {
  const payload = Buffer.concat([Buffer.from(JSON.stringify(meta)), pixels]);
  const b = Buffer.alloc(16 + payload.length);
  b.write('OPTIMAL'); b[7] = 1;
  b.writeUInt32LE(payload.length - pixels.length, 8);
  let crc = 0xffffffff;
  for (const byte of payload) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  b.writeUInt32LE((~crc) >>> 0, 12);
  payload.copy(b, 16);
  return b;
}
const metadata = JSON.parse(Buffer.from(bytes.slice(16, -art.a.length)).toString('utf8'));
assert.ok(!('a' in metadata.art));
assert.deepEqual(P.decode(untrusted({...metadata, unknown: true})), p);
assert.throws(() => P.decode(untrusted({...metadata, nx: '15'})), /crossings/);
assert.throws(() => P.decode(untrusted({...metadata, overrides: {151: 0}})), /edit/);
assert.throws(() => P.decode(untrusted(metadata, Uint8Array.of(0, 1, 2, 3, 1, 0))), /palette/);
assert.throws(() => P.decode(untrusted(metadata, Uint8Array.of(0))), /dimensions/);

const many = P.newProject(art);
for (let i = 0; i < 150000; i++) many.overrides[i] = i % 2;
assert.equal(Object.keys(P.decode(P.encode(many)).overrides).length, 150000);
many.overrides[150000] = 1;
assert.throws(() => P.validate(many), /150,000/);
console.log('Project defaults, round trips, validation, base64 and lift overrides passed.');
