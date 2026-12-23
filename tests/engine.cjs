'use strict';
// Run with Node.js 18+ from any directory. No dependencies or generated files.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('../assets/engine.js');

const reference = ['../reference', '../assets', '../assets/reference', '../../publish/Ice-Plum/reference']
  .map(dir => path.join(__dirname, dir))
  .find(dir => fs.existsSync(path.join(dir, 'LD-W01-Ice-Plum.tif')) &&
               fs.existsSync(path.join(dir, 'LD-W01-Trial-1200x960.bmp')));
assert.ok(reference, 'Include the original LD-W01 TIFF and BMP in reference/.');
const load = name => fs.readFileSync(path.join(reference, name));
const source = load('LD-W01-Ice-Plum.tif');
const example = E.tiff(source);
const trial = load('LD-W01-Trial-1200x960.bmp');
const draft = E.compile(example);
assert.deepEqual([example.w, example.h, example.palette], [2800, 2800, ['#11253f', '#354f71', '#e7c977']]);
assert.deepEqual([draft.nx, draft.ny, draft.lifted], [1200, 960, 709975]);
assert.deepEqual(draft.counts, [345030, 681696, 125274]);
assert.deepEqual(draft.runs, [[4, 4], [4, 4]]);
assert.ok(trial.equals(draft.bytes), 'LD-W01 trial must match byte for byte.');
assert.deepEqual(E.readBmp(trial), {nx: 1200, ny: 960, up: draft.up});
assert.deepEqual(E.bmp(draft.up, 1200, 960), draft.bytes);
const sampled = {a: draft.zone, w: draft.nx, h: draft.ny};
const zoneTIFF = E.indexed(sampled);
assert.deepEqual(E.tiff(zoneTIFF), {...sampled, palette: example.palette});
const zoneFixture = path.join(reference, '..', 'cad', 'LD-W01-Zones-1200x960.tif');
if (fs.existsSync(zoneFixture)) assert.ok(fs.readFileSync(zoneFixture).equals(zoneTIFF));
console.log('PASS  LD-W01 trial, all 1,152,000 crossings and BMP bytes');

const browser = {window: {}};
vm.runInNewContext(fs.readFileSync(require.resolve('../assets/engine.js'), 'utf8'), browser);
assert.equal(typeof browser.window.Engine.compile, 'function');

function art(w, h, fn) {
  return {w, h, a: Uint8Array.from({length: w * h}, (_, i) => fn(i % w, Math.floor(i / w)))};
}

// Oracle independent of the single-pass implementation. Start at every
// cell, wrapping around the line until the bit changes or a full cycle ends.
function runAt(up, w, h, x, y, axis) {
  const bit = up[y * w + x], limit = axis === 0 ? w : h;
  for (let j = 1; j < limit; j++) {
    if (axis === 0) x = (x + 1) % w;
    else y = (y + 1) % h;
    if (up[y * w + x] !== bit) return j;
  }
  return Infinity;
}
function verifyFloats(up, w, h, result = E.floats(up, w, h)) {
  const expected = [[0, 0], [0, 0]];
  for (let d = 0; d < 2; d++)
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
      const v = up[y * w + x];
      expected[d][v] = Math.max(expected[d][v], runAt(up, w, h, x, y, d));
    }
  assert.deepEqual(result.runs, expected);
  const {x, y, len, axis} = result.worst;
  assert.ok(x >= 0 && x < w && y >= 0 && y < h && (axis === 0 || axis === 1));
  assert.equal(len, Math.max(...expected[0], ...expected[1]));
  assert.equal(runAt(up, w, h, x, y, axis), len);
}
for (let mask = 0; mask < 4096; mask++) {
  const bits = Uint8Array.from({length: 12}, (_, i) => (mask >> i) & 1);
  verifyFloats(bits, 4, 3);
}
const across = art(13, 4, (x, y) => Number(x === 6) ^ (y & 1));
const along = art(4, 13, (x, y) => Number(y === 6) ^ (x & 1));
for (const a of [across, along]) verifyFloats(a.a, a.w, a.h);
assert.deepEqual(E.floats(across.a, 13, 4).worst, {axis: 0, len: 12, x: 7, y: 0});
assert.deepEqual(E.floats(along.a, 4, 13).worst, {axis: 1, len: 12, x: 0, y: 7});
for (const bits of ['0', '1']) {
  const model = E.compile(art(1, 1, () => 0), {nx: 7, ny: 12, bindings: [{size: 1, bits}]});
  verifyFloats(model.up, 7, 12, model);
  assert.equal(model.worst.len, Infinity);
  assert.equal(model.runs[0][+bits], Infinity);
  assert.equal(model.runs[1][+bits], Infinity);
  assert.equal(model.runs[1][1 - bits], 0);
}
console.log('PASS  Exhaustive 4 × 3 cyclic checks, long seam floats and unbound lines');

for (const [index, binding] of E.presets.entries()) {
  const {size, bits} = binding;
  assert.equal(bits.length, size * size);
  assert.match(bits, /^[01]+$/);
  const model = E.compile(art(1, 1, () => 0), {nx: size, ny: size, bindings: [binding]});
  verifyFloats(model.up, size, size, model);
  assert.ok(Number.isFinite(model.worst.len), binding.name + ' contains an unbound thread');
  for (let p = 0; p < size; p++) for (let x = 0; x < size; x++) {
    const bit = model.up[(size - 1 - p) * size + x];
    assert.equal(bit, +bits[p * size + x]);
    if (index < 3) assert.equal(bit, Number((x + 2 * p) % 5 < [4, 3, 1][index]));
    if (index === 3) assert.equal(bit, Number((x + p) % 2 === 0));
  }
}
const mixed = [E.presets[0], E.presets[3], E.presets[7],
  {size: 16, bits: '1011001110001110'.repeat(16)}];
const regions = art(17, 13, (x, y) => (x + 3 * y) % 4);
const model = E.compile(regions, {nx: 37, ny: 23, mmW: 82.5, mmH: 17, bindings: mixed});
verifyFloats(model.up, 37, 23, model);
const expectedCounts = [0, 0, 0, 0];
let lifted = 0;
for (let y = 0; y < 23; y++) for (let x = 0; x < 37; x++) {
  const u = Math.floor((2 * x + 1) * 17 / 74), v = Math.floor((2 * y + 1) * 13 / 46);
  const z = regions.a[v * 17 + u], {size, bits} = mixed[z];
  const lift = +bits[((22 - y) % size) * size + x % size];
  assert.equal(model.zone[37 * y + x], z);
  assert.equal(model.up[37 * y + x], lift);
  lifted += lift;
  expectedCounts[z]++;
}
assert.equal(model.lifted, lifted);
assert.deepEqual(model.counts, expectedCounts);
assert.throws(() => E.compile(regions), /zone 3/i);
assert.throws(() => E.compile(regions, {nx: 5001, ny: 5001}), /25 million/);
assert.throws(() => E.compile(regions, {bindings: [...mixed, {size: 1, bits: '2'}]}), /binary/);
assert.throws(() => E.compile(regions, {bindings: [...mixed, {size: 17, bits: '0'.repeat(289)}]}), /binary/);
console.log('PASS  ' + E.presets.length + ' presets, heterogeneous bindings, sampling and lower-left phase');

// Exercise both palette orders, row orders, non-byte and non-DWORD widths.
for (const w of [1, 7, 8, 9, 31, 32, 33, 77]) {
  const h = 7, stride = 4 * Math.ceil(w / 32), up = art(w, h, (x, y) => (x * x + y * 3) % 5 < 2).a;
  const bytes = Buffer.from(E.bmp(up, w, h, 82.5, 17));
  assert.equal(bytes.length, 62 + stride * h);
  assert.equal(bytes.readInt32LE(22), h);
  assert.equal(bytes.readInt32LE(38), Math.round(w * 1000 / 82.5));
  assert.equal(bytes.readInt32LE(42), Math.round(h * 1000 / 17));
  assert.deepEqual(E.readBmp(bytes), {up, nx: w, ny: h});
  const reversed = Buffer.from(bytes);
  reversed.writeInt32LE(-h, 22);
  reversed.fill(255, 54, 57); reversed.fill(0, 58, 61);
  for (let p = 0; p < h; p++) for (let j = 0; j < stride; j++)
    reversed[62 + p * stride + j] = 255 ^ bytes[62 + (h - 1 - p) * stride + j];
  assert.deepEqual(E.readBmp(reversed), {up, nx: w, ny: h});
  assert.throws(() => E.readBmp(bytes.subarray(0, -1)));
  bytes.writeUInt16LE(8, 28);
  assert.throws(() => E.readBmp(bytes));
}
assert.throws(() => E.bmp([0, 2], 1, 2), /binary/);
assert.throws(() => E.bmp([1], 1, 1, 0, 1), /millimetres/);
console.log('PASS  BMP positive and negative heights, palette polarity, padding and resolution');

// TIFF fixture with two PackBits strips, including the 128 no-op, an inline
// pair of SHORT offsets, big-endian fields and an asymmetric 3 × 2 image.
function bigEndian(orientation) {
  const n = 10, colors = 8 + 2 + 12 * n + 4, pixels = colors + 1536;
  const b = Buffer.alloc(pixels + 7);
  b.write('MM'); b.writeUInt16BE(42, 2); b.writeUInt32BE(8, 4); b.writeUInt16BE(n, 8);
  let i = 10;
  function tag(key, values) {
    b.writeUInt16BE(key, i); b.writeUInt16BE(3, i + 2);
    b.writeUInt32BE(values.length, i + 4);
    if (key === 320) b.writeUInt32BE(colors, i + 8);
    else values.forEach((v, j) => b.writeUInt16BE(v, i + 8 + j * 2));
    i += 12;
  }
  tag(256, [3]); tag(257, [2]); tag(258, [8]); tag(259, [32773]); tag(262, [3]);
  tag(273, [pixels, pixels + 5]); tag(274, [orientation]); tag(278, [1]); tag(279, [5, 2]);
  tag(320, {length: 768});
  for (let z = 0; z < 4; z++) b.writeUInt16BE(z * 257, colors + 2 * z);
  b.set([128, 2, 0, 1, 2, 254, 3], pixels);
  return b;
}
const orders = ['012333', '210333', '333210', '333012', '031323', '303132', '323130', '231303'];
for (let orientation = 1; orientation <= 8; orientation++) {
  const out = E.tiff(bigEndian(orientation));
  assert.equal(out.a.join(''), orders[orientation - 1]);
  assert.equal(out.w, orientation < 5 ? 3 : 2);
  assert.deepEqual(out.palette, ['#000000', '#010000', '#020000', '#030000']);
}
const invalid = bigEndian(1);
invalid[invalid.length - 2] = 253;
assert.throws(() => E.tiff(invalid), /PackBits/);
assert.throws(() => E.tiff(source.subarray(0, -1)));
assert.throws(() => E.tiff(Uint8Array.of(1, 2, 3)));
const colors = Array.from({length: 256}, (_, i) => '#' + (0x010101 * i).toString(16).padStart(6, '0'));
const all = art(16, 16, (x, y) => x + 16 * y);
const t = E.indexed(all, colors, 127.25, 7.125);
assert.deepEqual(E.tiff(t.buffer), {...all, palette: colors});
const d = new DataView(t.buffer);
for (const [j, mm] of [[10, 127.25], [11, 7.125]]) {
  const pos = d.getUint32(18 + 12 * j, true);
  const density = d.getUint32(pos, true) / d.getUint32(pos + 4, true);
  assert.ok(Math.abs(160 / density - mm) < 1e-9);
}
assert.throws(() => E.indexed(all, ['#000000']));
console.log('PASS  TIFF byte orders, 8 orientations, 256 indices, PackBits, physical dimensions');

// Rasterize the actual vector commands with an independent even-odd scanline
// rule, comparing each path to its own colour mask. Catch filled holes, lost
// diagonal neighbours, edge leaks and overlaps hidden by later paths.
function verifySVG(a, colors) {
  const {w, h} = a, svg = E.svg(a, colors, 170.5, 310);
  assert.match(svg, /width="170.5mm" height="310mm"/);
  assert.match(svg, /preserveAspectRatio="none"/);
  assert.match(svg, /fill-rule="evenodd"/);
  assert.doesNotMatch(svg, /<image/);
  const seen = new Set();
  for (const path of svg.matchAll(/<path id="zone-(\d+)" fill="(#[a-f0-9]{6})" d="([^"]+)"\/>/gi)) {
    const z = +path[1];
    assert.equal(colors[z], path[2]);
    assert.ok(!seen.has(z));
    seen.add(z);
    const toggles = new Uint8Array((w + 1) * h);
    let x, y, x0, y0, open = false;
    function line(u, v) {
      assert.ok(open && (x === u || y === v) && u >= 0 && v >= 0 && u <= w && v <= h);
      for (let j = Math.min(y, v); j < Math.max(y, v); j++) toggles[j * (w + 1) + x] ^= 1;
      x = u; y = v;
    }
    let consumed = 0;
    for (const cmd of path[3].matchAll(/M(\d+) (\d+)|([hv])(-?\d+)|Z/g)) {
      assert.equal(consumed, cmd.index);
      consumed += cmd[0].length;
      if (cmd[1] !== undefined) {
        assert.ok(!open);
        open = true; x = x0 = +cmd[1]; y = y0 = +cmd[2];
      } else if (cmd[3] === 'h') line(x + Number(cmd[4]), y);
      else if (cmd[3] === 'v') line(x, y + Number(cmd[4]));
      else { line(x0, y0); open = false; }
    }
    assert.equal(consumed, path[3].length);
    assert.ok(!open);
    for (let j = 0; j < h; j++) {
      let inside = 0;
      for (let i = 0; i < w; i++) {
        inside ^= toggles[j * (w + 1) + i];
        if (inside !== Number(a.a[j * w + i] === z))
          assert.fail('SVG zone ' + z + ' differs at ' + i + ',' + j);
      }
      assert.equal(inside, toggles[j * (w + 1) + w]);
    }
  }
  for (let i = 0; i < a.a.length; i++) if (!seen.has(a.a[i])) assert.fail('Missing SVG path');
  return svg.length;
}
const length = verifySVG(example, example.palette);
verifySVG(all, colors);
verifySVG(art(13, 21, (x, y) => Math.min(x, y, 12 - x, 20 - y) % 3), example.palette);
verifySVG(art(40, 40, (x, y) => (x + y) & 1), example.palette);
verifySVG(art(100, 91, (x, y) => (x * y + x + y * y) % 5), colors);
verifySVG(art(5000, 1, () => 0), colors);
assert.throws(() => E.svg(all, ['" onclick="invalid']), /palette/);
assert.throws(() => E.svg(art(900, 900, (x, y) => (x + y) & 1)), /indexed TIFF/);
console.log('PASS  SVG vector masks for all 7,840,000 reference cells (' + length + ' characters), holes, diagonals and complexity limits');
