// Optional EE Exclusives standard-width artwork proof, separate from the wrap RFQ.
// https://www.ee-exclusives.com/wp-content/uploads/2026/02/ee_exclusives_manual_2026_.pdf pp. 4–7, 11–12
;(function () {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('./engine.js') : window.Engine;
  const Pack = node ? require('./pack.js') : window.Pack;
  const side = 2100;
  const request = `ICE PLUM   /   Request for a woven artwork sample

Hello EE Exclusives,

Could you quote your smallest paid sample on the standard 150 cm Jacquard
setup with a stock black polyester warp? Please propose available weft colours
to match this design. We are evaluating motif detail and colour on a single
layer of cloth. This sample is for visual review only. No infant carrying.
Please quote development, weaving and shipping to Austin, Texas, USA separately.
Please send a digital proof and await written approval before any production.

Both TIFFs show the same design at actual size, at 60 pixels/cm (152.4 dpi).
Ice-Plum-35cm.tif     One square repeat, 35 × 35 cm.
Ice-Plum-150cm.tif    The same repeat across 150 × 35 cm, with the last
                      motif cropped at the right edge. Tile from the 35 cm
                      file. Repeat the panel vertically to length as needed.
Ice-Plum-35cm.svg     Supplemental vector drawing of the same single tile.

Legend for the three indexed RGB regions
#11253F    Deep navy ground. Dense, dark face.
#354F71    Slate blue facets. Show a little more light yarn than the ground.
#E7C977    Pale gold tracery and blossoms. Keep the lines crisp and distinct.

Please confirm the repeat scale, narrowest lines, stock yarns, colour matches
and proposed bindings. Colours are visual targets. Please develop the final
weave on your equipment. The TIFF pixels describe artwork, not warp lifts.
`;

  // Classic TIFF PackBits, one strip per row. Permit literals of at most
  // 128 bytes and end packets at every scanline, even through solid fields.
  function encode(row, out) {
    let pos = 0, i = 0;
    while (i < row.length) {
      const from = i;
      while (i < row.length && i - from < 128 &&
        !(row[i] === row[i + 1] && row[i] === row[i + 2])) i++;
      if (i > from) {
        out[pos++] = i - from - 1;
        out.set(row.subarray(from, i), pos);
        pos += i - from;
      } else {
        const value = row[i++];
        while (i - from < 128 && row[i] === value) i++;
        out[pos++] = 257 - (i - from);
        out[pos++] = value;
      }
    }
    return out.slice(0, pos);
  }

  function tiff(tile, width) {
    // Take the engine's palette/IFD, replacing its lone sample with strips.
    const head = E.indexed({w: 1, h: 1, a: new Uint8Array(1)}, tile.palette, 1, 1).slice(0, -1);
    const view = new DataView(head.buffer), set = (at, v) => view.setUint32(at, v, true);
    const offsets = head.length, counts = offsets + 4 * side, first = counts + 4 * side;
    const fields = {256:width,257:side,259:32773,273:offsets,278:1,279:counts};
    for (let j = 0; j < view.getUint16(8,true); j++) {
      const at = 10 + 12 * j, tag = view.getUint16(at,true);
      if (tag === 273 || tag === 279) set(at + 4, side);
      if (tag in fields) set(at + 8, fields[tag]);
      if (tag === 282 || tag === 283) {
        const r = view.getUint32(at + 8,true);
        set(r,60); set(r + 4,1);
      }
    }
    const row = new Uint8Array(width), scratch = new Uint8Array(2 * width);
    const rows = [];
    let bytes = first;
    for (let y = 0; y < side; y++) {
      const source = tile.a.subarray(y * side, (y + 1) * side);
      for (let x = 0; x < width; x += side) row.set(source.subarray(0, width - x), x);
      const strip = encode(row, scratch);
      rows.push(strip);
      bytes += strip.length + (strip.length % 2);
    }
    const out = new Uint8Array(bytes), data = new DataView(out.buffer);
    out.set(head);
    let pos = first;
    rows.forEach((strip, y) => {
      data.setUint32(offsets + y*4, pos, true);
      data.setUint32(counts + y*4, strip.length, true);
      out.set(strip,pos);
      pos += strip.length + (strip.length % 2);
    });
    return out;
  }

  function make(p) {
    const a = p.art;
    if (p.mmW !== 350 || p.mmH !== 350 || a.w !== 2800 || a.h !== 2800 ||
        a.a.length !== a.w * a.h || a.palette.join().toLowerCase() !== E.palette.join())
      throw new Error('Open the original Ice Plum tile to create this artwork proof.');
    const tile = {w: side, h: side, palette: a.palette, a: new Uint8Array(side * side)};
    const coord = Uint16Array.from({length:side}, (_, i) => Math.floor((i + .5) * a.w / side));
    for (let y = 0; y < side; y++) {
      const row = coord[y] * a.w;
      for (let x = 0; x < side; x++) tile.a[y * side + x] = a.a[row + coord[x]];
    }
    return Pack.zip([
      ['REQUEST.txt', request],
      ['Ice-Plum-35cm.tif', tiff(tile,side)],
      ['Ice-Plum-150cm.tif', tiff(tile,9000)],
      ['Ice-Plum-35cm.svg', E.svg(tile,tile.palette,350,350)]
    ]);
  }
  const EE = {make};
  if (typeof window !== 'undefined') window.EE = EE;
  if (node) module.exports = EE;
})();
