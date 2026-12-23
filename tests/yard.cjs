'use strict';
// Decode the exported file with an independent PNG reader using Python's
// standard-library zlib. Verify every pixel against the physical layout.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const Yard = require('../assets/yard.js');
const E = require('../assets/engine.js');
const Project = require('../assets/project.js');
function verify(p) {
  const preview = Yard.art(p), data = Yard.make(p);
  assert.ok(data instanceof Uint8Array);
  assert.equal(preview.w, 1600);
  assert.equal(preview.h, 1059);
  assert.deepEqual(preview.palette, p.art.palette);
  const reader = String.raw`
import sys, struct, zlib
png = sys.stdin.buffer.read()
assert png[:8] == b'\x89PNG\r\n\x1a\n'
k, chunks = 8, {}
for key in [b'IHDR',b'PLTE',b'pHYs',b'IDAT',b'IEND']:
    size, name = struct.unpack_from('>I4s', png, k)
    assert name == key
    assert struct.unpack_from('>I',png,k+8+size)[0] == zlib.crc32(png[k+4:k+8+size])
    chunks[key] = png[k+8:k+8+size]
    k += 12+size
assert k == len(png) and chunks[b'IEND'] == b''
assert struct.unpack('>IIBBBBB', chunks[b'IHDR']) == (1600,1059,8,3,0,0,0)
assert chunks[b'PLTE'] == bytes.fromhex(sys.argv[1])
assert struct.unpack('>IIB', chunks[b'pHYs']) == (1181,1181,1)
rows = zlib.decompress(chunks[b'IDAT'])
assert len(rows) == 1601*1059 and not any(rows[::1601])
sys.stdout.buffer.write(b''.join(rows[i+1:i+1601] for i in range(0,len(rows),1601)))
`;
  const parsed = spawnSync('python3', ['-c', reader, p.art.palette.join('').replace(/#/g, '')],
    {input:data,maxBuffer:2000000});
  if (parsed.error) throw parsed.error;
  assert.equal(parsed.status, 0, parsed.stderr.toString());
  assert.deepEqual(parsed.stdout, Buffer.from(preview.a));

  // Exact cell centers in tenths of millimetres, modulo the original tile.
  function grid(n, total, tile, size) {
    const period = 2 * n * tile;
    return Array.from({length:n}, (_, i) => {
      const offset = n * tile + (2 * i + 1 - n) * total;
      const mod = ((offset % period) + period) % period;
      return Math.floor((mod * size) / period);
    });
  }
  const xs = grid(1600, 13716, p.mmW * 10, p.art.w);
  const ys = grid(1059, 9144, p.mmH * 10, p.art.h);
  let i = 0;
  for (const y of ys) for (const x of xs) {
    assert.equal(parsed.stdout[i++], p.art.a[y * p.art.w + x]);
  }
}

const ice = Project.newProject(E.tiff(fs.readFileSync(path.resolve(__dirname, '../assets/ice.tif'))));
verify(ice);
const motif = {art:{w:3,h:2,a:Uint8Array.of(0,1,2,3,4,5),
  palette:['#cccccc','#ff0011','#ff0022','#ff0033','#ff0044','#ff0055']},mmW:356,mmH:457.2};
verify(motif);
assert.throws(() => Yard.make({...motif, mmW:0}), /dimensions/);
assert.throws(() => Yard.art({...motif, art:{...motif.art, palette:['#FFFFFF']}}), /color is missing/);
console.log('PASS  Morris PNG chunks, CRC, zlib, palette, nominal dpi and exact physical sampling for two yard proofs');
