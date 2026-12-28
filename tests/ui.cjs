'use strict';
// Run with playwright-core and a local Chrome installation. All app assets
// are served from this checkout. The Android bridge is intentionally absent.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {once} = require('node:events');
const {chromium} = require('playwright-core');
const Project = require('../assets/project.js');
const assets = path.join(__dirname, '../assets'), build = path.join(__dirname, '../build');
const mime = {'.html':'text/html', '.js':'text/javascript', '.css':'text/css',
  '.tif':'image/tiff', '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png'};

// Only exact names of regular files in assets/ are routable.
const files = new Map();
for (const entry of fs.readdirSync(assets, {withFileTypes:true})) {
  const type = mime[path.extname(entry.name)];
  if (entry.isFile() && type)
    files.set('/' + entry.name, {type, bytes:fs.readFileSync(path.join(assets, entry.name))});
}
const server = http.createServer((req, res) => {
  if (req.url === '/favicon.ico') return res.writeHead(204).end();
  const file = files.get(req.url === '/' ? '/index.html' : req.url);
  if (req.method !== 'GET' || !file) return res.writeHead(404).end();
  res.writeHead(200, {'Content-Type': file.type}).end(file.bytes);
});

async function run() {
  fs.mkdirSync(build, {recursive:true});
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  let browser;
  const errors = new Set();
  try {
    browser = await chromium.launch({headless:true,
      executablePath:process.env.CHROME_PATH || '/usr/bin/google-chrome'});
    const page = await browser.newPage({isMobile:true, hasTouch:true, acceptDownloads:true,
      viewport:{width:390, height:825}, deviceScaleFactor:2});
    page.setDefaultTimeout(6000);
    page.on('pageerror', e => errors.add(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.add(m.text()); });
    const tap = s => page.locator(s).tap();
    const wait = (s, state='visible') => page.locator(s).waitFor({state});
    const action = key => 'button[data-act="' + key + '"]';
    const shot = async name => {
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())));
      await page.screenshot({path:path.join(build, 'ui-' + name + '.png')});
    };
    const tab = async name => {
      const selector = 'nav ' + action(name);
      await tap(selector);
      await wait(selector + '.on');
      const fits = await page.evaluate(() => [document.documentElement, document.body,
        document.querySelector('#panel')].every(el => el.scrollWidth <= el.clientWidth + 1) &&
        document.documentElement.scrollHeight <= innerHeight + 1);
      assert.ok(fits, name + ' overflows the mobile viewport');
    };
    const download = async (key, suffix) => {
      const [item] = await Promise.all([page.waitForEvent('download', {timeout:20000}),
        tap('#panel ' + action('download:' + key))]);
      assert.ok(item.suggestedFilename().endsWith(suffix), 'Unexpected ' + key + ' filename');
      const buffer = fs.readFileSync(await item.path());
      return {name:item.suggestedFilename(), mimeType:'application/octet-stream', buffer};
    };

    await page.goto('http://127.0.0.1:' + server.address().port + '/');
    await wait('#panel h1');
    assert.equal(await page.locator('#doc').textContent(), 'Angora Rabbit');
    assert.match(await page.locator('#counter').textContent(), /1,?440 × 1,?440/);
    await tap('#counter');
    assert.equal(await page.locator('#sheettitle').textContent(),'Pattern measurements');
    const measurements=await page.locator('#body').textContent();
    assert.match(measurements,/1,440 pixels wide and 1,440 pixels high/);
    assert.match(measurements,/1,200 lengthwise threads.*960 passes/);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#counter').evaluate(el=>el===document.activeElement),true);
    await tap('#panel '+action('help'));
    await tap('#body '+action('Weave'));
    await wait('nav '+action('Weave')+'.on');
    await wait('#panel select[data-region="0"]');
    await tab('Design');
    await require('./gestures.cjs')(page);
    await tab('Export');
    const rabbit=Project.decode((await download('optimal','.optimal')).buffer);
    assert.deepEqual([rabbit.product,rabbit.width,rabbit.length],['Baby wrap',70,460]);
    assert.deepEqual([rabbit.art.w,rabbit.art.h],[1440,1440]);
    assert.deepEqual([rabbit.nx,rabbit.ny],[1200,960]);
    assert.equal(rabbit.mmW*rabbit.art.h,rabbit.mmH*rabbit.art.w);
    assert.equal(rabbit.width*10/rabbit.mmW,2);
    assert.equal(new Set(rabbit.bindings.map(b=>b.bits)).size,5);
    assert.ok(Project.compile(rabbit).worst.len<=rabbit.maxFloat);
    const counts=rabbit.art.palette.map(()=>0);
    for(const index of rabbit.art.a)counts[index]++;
    assert.deepEqual(Object.fromEntries(rabbit.art.palette.map((color,i)=>[color,counts[i]])),{
      '#183442':816664,'#729A92':143752,'#B6C8D1':394223,'#E9A38D':61202,'#F6EFE2':657759
    });
    await tab('Design');await tap('#design-options > summary');
    await tap('#panel '+action('poms'));await wait('#panel h1:text-is("Midnight Poms")');
    await tab('Export');
    const poms=Project.decode((await download('optimal','.optimal')).buffer);
    assert.deepEqual([poms.name,poms.art.w,poms.art.h,poms.mmW,poms.mmH],['Midnight Poms',1600,1600,350,350]);
    assert.deepEqual([poms.warp,poms.weft],['#05383C','#F8E1B7']);
    assert.ok(Project.compile(poms).worst.len<=poms.maxFloat);
    await tab('Design');await tap('#design-options > summary');
    await tap('#panel '+action('ice'));await wait('#panel h1:text-is("Ice Plum")');
    assert.equal(await page.locator('#doc').textContent(),'Ice Plum');
    await shot('design');
    await tab('Draw'); await wait('#panel .swatches');
    await tab('Weave'); await wait('#panel select[data-region="0"]');
    await tab('Inspect'); await wait('#read');
    await tap(action('manual')); await tap('#view');
    const edits = '#panel ' + action('clearEdits');
    await wait(edits); await shot('lifts');
    await tap('#undo'); await wait(edits, 'hidden');
    await tap('#redo'); await wait(edits);
    await tab('Export');
    const saved = await download('optimal', '.optimal');
    const project = Project.decode(saved.buffer);
    assert.equal(Object.keys(project.overrides).length, 1);
    const zip = (await download('zip', '-mill.zip')).buffer;
    assert.equal(zip.readUInt32LE(0), 0x04034b50);
    assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
    for (const file of ['mill-sheet.html','lift.bmp','repeat.tif']) assert.ok(zip.includes(file), file);

    // Remove the edit first so its return verifies that the saved file loaded.
    await tap('#undo'); await wait('#redo:enabled');
    await tab('Design');
    const [picker] = await Promise.all([page.waitForEvent('filechooser'), tap(action('open'))]);
    await picker.setFiles(saved);
    await wait('#redo:disabled');
    await tab('Inspect'); await wait(edits);
    await tab('Design');
    await tap('#design-options > summary');
    await tap(action('study')); await wait('#sample');
    assert.equal(await page.locator('#conv').inputValue(), 'ink');
    assert.equal(await page.locator('#layoutType').inputValue(), 'stagger');
    const name = await page.locator('#importName').inputValue();
    await tap('#accept'); await wait('#mask', 'hidden');
    assert.equal(await page.locator('#doc').textContent(), name);
    assert.match(await page.locator('#counter').textContent(), /2400 × 2400/);
    await shot('study');
    await require('./lesson.cjs')({page,build,shot,tap,wait});
    assert.equal(errors.size, 0, 'Application errors during the mobile test');
    console.log('PASS  Mobile editor, manual lifts, history, project reload, mill ZIP and line study');
  } finally {
    for (const error of errors) console.error(error);
    if (browser) await browser.close();
    server.close();
  }
}
run().catch(error => {console.error(error.message); process.exitCode = 1;});
