// Schema tests mirror the public AdaCAD 5.1.0 seed draft format.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../assets/engine.js');
const Project = require('../assets/project.js');
const AdaCad = require('../assets/adacad.js');
const ref = name => fs.readFileSync(path.join(__dirname, '../reference', name));
const ice = Project.newProject(E.tiff(ref('LD-W01-Ice-Plum.tif')));
const trial = E.readBmp(ref('LD-W01-Trial-1200x960.bmp'));

function check(p, m, expected) {
  const data = AdaCad.make(p, m);
  assert.ok(Buffer.byteLength(data) < 10000000);
  const file = JSON.parse(data), [node] = file.nodes, [tree] = file.tree, [seed] = file.draft_nodes;
  assert.equal(file.version, '5.1.0');
  assert.equal(file.type, 'mixer');
  assert.equal(file.workspace.selected_origin_option, 3);
  assert.equal(file.workspace.black_cell_up, true);
  assert.equal(node.type, 'draft');
  assert.deepEqual(tree, {node: node.node_id, parent: -1, inputs: [], outputs: []});
  assert.equal(seed.node_id, node.node_id);
  assert.equal(seed.draft_id, node.node_id);
  assert.equal(seed.loom, null);
  assert.equal(seed.loom_settings.type, 'jacquard');
  for (const s of [file.workspace, seed.loom_settings]) {
    assert.equal(s.units, 'in');
    assert.ok(Math.abs(m.nx / s.epi * 25.4 - p.mmW) < 1e-8);
    assert.ok(Math.abs(m.ny / s.ppi * 25.4 - p.mmH) < 1e-8);
  }
  const d = seed.compressed_draft;
  assert.equal(d.id, node.node_id);
  assert.equal(d.ud_name, p.name);
  assert.equal(d.warps, m.nx);
  assert.equal(d.wefts, m.ny);
  assert.deepEqual(file.materials.map(m => m.color), [p.warp, p.weft]);
  if (p.pocket) assert.deepEqual(file.materials.map(m => m.name),
    ['Odd ends and picks · '+(p.warpSpec||p.warp), 'Even ends and picks · '+(p.weftSpec||p.weft)]);
  assert.deepEqual(d.colShuttleMapping, Array.from({length: m.nx}, (_, x) => p.pocket ? x % 2 : 0));
  assert.deepEqual(d.rowShuttleMapping, Array.from({length: m.ny}, (_, y) => p.pocket ? 1 - y % 2 : 1));
  assert.deepEqual(d.colSystemMapping, d.colShuttleMapping);
  assert.deepEqual(d.rowSystemMapping, p.pocket ? d.rowShuttleMapping : Array(m.ny).fill(0));
  assert.equal(d.compressed_drawdown.length, expected.length);
  for (let i = 0; i < expected.length; i++)
    if (d.compressed_drawdown[i] !== expected[i]) assert.fail('Wrong lift at index ' + i);
  console.log('PASS  AdaCAD', m.nx, '×', m.ny, 'and', Buffer.byteLength(data), 'UTF-8 bytes');
}

check(ice, Project.compile(ice), trial.up);
const small = {...ice, name: '雪 "compressed_drawdown":[]', nx: 11, ny: 13};
small.overrides[0] = 1;
small.overrides[142] = 0;
const edited = Project.compile(small);
check(small, edited, E.readBmp(edited.bytes).up);
const pocket = require('../assets/sample.js').design(ref('LD-W01-Ice-Plum.tif'), true);
check(pocket.p, pocket.m, E.readBmp(pocket.m.bytes).up);
assert.throws(() => AdaCad.make({...small, pocket: true}, edited), /even/);
assert.throws(() => AdaCad.make(ice, edited), /Refresh/);
edited.up[0] = 2;
assert.throws(() => AdaCad.make(small, edited), /binary/);
assert.ok(AdaCad.supported({nx: 2500, ny: 2500}));
assert.ok(!AdaCad.supported({nx: 2500, ny: 2501}));
assert.throws(() => AdaCad.make(ice, {nx: 2500, ny: 2501}), /6,250,000/);
const custom={...ice,name:'Peach blossoms',nx:17,ny:29,warp:'#ffaa22',weft:'#551144',warpSpec:'Apricot',weftSpec:'Plum'};
const double=require('../assets/sample.js').from(custom,true,[2]);
check(double.p,double.m,E.readBmp(double.m.bytes).up);
