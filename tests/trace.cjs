'use strict';
// Run with node loom/tests/trace.cjs. No canvas, files or network needed.
const assert = require('node:assert/strict');
const Trace = require('../assets/trace.js');

function image(width, height, pixel) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const p = pixel(x, y);
    data.set(typeof p === 'number' ? [p, p, p, 255] : p, 4 * (x + width * y));
  }
  return {width, height, data};
}
const palette = ['#000000', '#555555', '#AAAAAA', '#FFFFFF'];
const art = (w, cells) => ({w, h: cells.length / w, a: Uint8Array.from(cells), palette: palette.slice()});
const cells = t => Array.from(t.a);

const pencil = image(5, 1, x => [255, 223, 222, 131, 130][x]);
const scan = Trace.convert(pencil, {mode: 'ink', clean: 0});
assert.deepEqual(cells(scan), [1, 1, 0, 0, 2]);
assert.deepEqual(scan.palette, ['#11253F', '#354F71', '#E7C977']);
const negative = image(5, 1, x => 255 - pencil.data[x * 4]);
assert.deepEqual(Trace.convert(negative, {mode: 'ink', invert: true, clean: 0}), scan);
assert.deepEqual(cells(Trace.convert(image(3, 1, x => x * 127), {mode: 'tone', clean: 0})), [0, 1, 2]);

// A shadow across the page would otherwise produce a solid band of shading.
const gradient = image(720, 288, (x, y) => 246 - x / 10 - (y === 40 ? 56 : y === 110 ? 166 : 0));
const ink = Trace.convert(gradient, {mode: 'ink', clean: 1});
for (let i = 0; i < ink.a.length; i++) {
  const y = Math.floor(i / ink.w);
  assert.equal(ink.a[i], y === 40 ? 0 : y === 110 ? 2 : 1);
}

const flat = image(3, 1, x => [[255, 255, 255, 255], [2, 2, 2, 255], [3, 3, 3, 255]][x]);
const exact = Trace.convert(flat, {colors: 8, clean: 0});
assert.deepEqual(exact.palette, ['#020202', '#030303', '#FFFFFF']);
assert.deepEqual(cells(exact), [2, 0, 1]);
const transparent = image(2, 1, x => [0, 0, 0, x * 255]);
assert.deepEqual(cells(Trace.convert(transparent)), [1, 0]);
assert.equal(Trace.convert(image(1, 1, () => 255)).palette.length, 2);

const photo = image(90, 40, (x, y) => [x * 3, y * 6, (x + y) * 2, 255]);
const original = photo.data.slice();
function luma(hex) {
  const c = parseInt(hex.slice(1), 16);
  return 2126 * (c >> 16) + 7152 * ((c >> 8) & 255) + 722 * (c & 255);
}
for (let k = 2; k <= 8; k++) {
  const t = Trace.convert(photo, {colors: k, clean: 0});
  assert.deepEqual(t, Trace.convert(photo, {colors: k, clean: 0}));
  assert.equal(t.palette.length, k);
  assert.ok(t.palette.every(c => /^#[0-9A-F]{6}$/.test(c)));
  assert.ok(t.a.every(i => i < k));
  assert.ok(t.palette.every((c, i) => !i || luma(c) >= luma(t.palette[i - 1])));
}
assert.deepEqual(photo.data, original);

const dots = art(12, new Uint8Array(144));
for (let i = 0; i < 12; i++) dots.a[i * 13] = 1;
dots.a[10] = 2;
dots.a[132] = dots.a[133] = 3;
const light = Trace.cleanup(dots, 1), strong = Trace.cleanup(dots, 2);
assert.equal(light.a[10], 0);
assert.equal(light.a[132], 3);
assert.equal(strong.a[132], 0);
assert.equal(strong.a.reduce((a, b) => a + b), 12);
assert.equal(dots.a[10], 2);
assert.equal(Trace.replace(dots, 1, 2).a[0], 2);
assert.equal(dots.a[0], 1);
assert.notEqual(Trace.cleanup(dots, 0).a, dots.a);

const stamp = art(2, [0, 1, 2, 3]);
assert.deepEqual(Trace.layout(stamp), stamp);
assert.deepEqual(cells(Trace.layout(stamp, {w: 4, h: 2, columns: 2})), [0, 1, 0, 1, 2, 3, 2, 3]);
assert.deepEqual(cells(Trace.layout(stamp, {w: 4, h: 4, layout: 'mirror'})),
  [0, 1, 1, 0, 2, 3, 3, 2, 2, 3, 3, 2, 0, 1, 1, 0]);
assert.deepEqual(cells(Trace.layout(stamp, {offsetX: 50, offsetY: -50})), [3, 2, 1, 0]);
assert.deepEqual(Trace.layout(stamp, {offsetX: -100, offsetY: 200}), stamp);

// Square artwork occupies half the pixel width on a repeat twice as wide in mm.
const box = {w: 4, h: 4, layout: 'motif', mmW: 200, mmH: 100, bg: 0, scale: 100};
assert.deepEqual(cells(Trace.layout(art(1, [3]), box)),
  [0, 3, 3, 0, 0, 3, 3, 0, 0, 3, 3, 0, 0, 3, 3, 0]);
const opts = {...box, layout: 'stagger', rows: 1, mmW: 100, mmH: 200};
const stagger = Trace.layout(stamp, opts);
assert.deepEqual(stagger, Trace.layout(stamp, {...opts, rows: 2}));
assert.deepEqual(cells(stagger), [0, 0, 1, 1, 2, 2, 3, 3, 1, 1, 0, 0, 3, 3, 2, 2]);
assert.deepEqual(cells(Trace.layout(stamp, {...opts, offsetY: 25})),
  [3, 3, 2, 2, 0, 0, 1, 1, 2, 2, 3, 3, 1, 1, 0, 0]);
assert.throws(() => Trace.convert({width: 2, height: 2, data: new Uint8Array(8)}), /RGBA/);
assert.throws(() => Trace.layout(stamp, {w: 0}), /dimensions/);
console.log('Trace conversion, cleanup and repeat tests passed.');
