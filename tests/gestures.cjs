'use strict';
const assert = require('node:assert/strict');

// CDP sends real touch input through the browser's gesture recognizer. Firing
// JavaScript pointer events would skip hit testing and native scrolling.
module.exports = async function checkGestures(page) {
  const touch = await page.context().newCDPSession(page);
  const canvas = page.locator('#view'), main = page.locator('main');
  const selectedTab = () => page.locator('nav button.on').getAttribute('data-act');
  const tab = name => page.locator('nav button[data-act="' + name + '"]').tap();
  const scroll = () => main.evaluate(el => el.scrollTop);
  const send = (type, touchPoints) => touch.send('Input.dispatchTouchEvent', {type, touchPoints});

  async function drag(pointsAt) {
    await send('touchStart', pointsAt(0));
    for (let step = 1; step <= 8; step++) {
      await send('touchMove', pointsAt(step / 8));
      await page.waitForTimeout(18);
    }
    // Lift a stationary finger so momentum from this drag can't affect the next.
    await page.waitForTimeout(120);
    await send('touchEnd', []);
  }

  async function center(locator) {
    await locator.scrollIntoViewIfNeeded();
    const point = await locator.evaluate(el => {
      const r = el.getBoundingClientRect();
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      return {x, y, hit:el.contains(document.elementFromPoint(x, y))};
    });
    assert.ok(point.hit, 'touch must start on ' + locator);
    return point;
  }

  async function scrollFrom(locator, expectedTab = 'Design') {
    const {x, y} = await center(locator);
    const before = await scroll();
    const available = await main.evaluate(el => el.scrollHeight - el.clientHeight);
    // A short page can all fit. In that case there is nothing below to reach.
    if (available <= 2) return;
    const direction = available - before >= before ? 1 : -1;
    const travel = Math.min(120, direction > 0 ? y - 5 : page.viewportSize().height - y - 5);
    await drag(t => [{x, y:y - direction * travel * t}]);
    const distance = direction * (await scroll() - before);
    assert.ok(distance >= Math.min(35, available / 2 - 1), locator + ' did not scroll the page');
    assert.equal(await page.locator('#panel').evaluate(el => el.scrollTop), 0);
    assert.equal(await selectedTab(), expectedTab);
    assert.ok(await page.locator('#mask').isHidden(), 'swiping activated a button');
  }

  async function patternImage() {
    // Read the drawing itself so moving the physical page cannot simulate a pan.
    return canvas.evaluate(async el => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const sample = document.createElement('canvas');
      sample.width = sample.height = 48;
      sample.getContext('2d').drawImage(el, 0, 0, 48, 48);
      return sample.toDataURL();
    });
  }

  try {
    for (const viewport of [{width:390, height:825}, {width:320, height:568}]) {
      await page.setViewportSize(viewport);
      await tab('Design');
      await page.locator('#panel h1').waitFor();
      const preview = await patternImage();
      await scrollFrom(canvas);
      await scrollFrom(page.locator('#panel button[data-act="hello"]'));
      await canvas.tap();
      assert.equal(await selectedTab(), 'Design', 'tapping a browsing preview changed tools');
      assert.equal(await patternImage(), preview, 'browsing moved or edited the repeat');
      assert.equal(await page.locator('#fit').textContent(), '1×');
      assert.ok(await page.locator('#undo').isDisabled(), 'browsing changed the project');

      // Even when the compact landing page fits, expanded tools must share
      // its scroll surface. Exercise both the preview and the expanded menu.
      const options = page.locator('#design-options');
      assert.equal(await options.getAttribute('open'), null);
      await options.locator('summary').tap();
      assert.ok(await main.evaluate(el => el.scrollHeight > el.clientHeight));
      await scrollFrom(canvas);
      await scrollFrom(options.locator('[data-act="study"]'));
      assert.ok(await options.evaluate(el => el.open));
      await options.locator('summary').tap();
      await page.locator('#explore').tap();
      assert.equal(await selectedTab(), 'Inspect');
      assert.equal(await page.evaluate(() => window.loomBack()), true);
      assert.equal(await selectedTab(), 'Design');
    }

    await page.setViewportSize({width:844, height:390});
    for (const name of ['Weave', 'Export']) {
      await tab(name);
      assert.ok(await main.evaluate(el => el.scrollHeight > el.clientHeight), name + ' must have content below');
      await scrollFrom(canvas, name);
      const firstAction = page.locator('#panel button').first();
      await scrollFrom(firstAction, name);
    }

    await page.setViewportSize({width:390, height:825});
    await tab('Design');
    await page.locator('#explore').tap();
    const {x, y} = await center(canvas);
    const before = await patternImage();
    await drag(t => [{x:x + 67*t, y:y + 24*t}]);
    assert.notEqual(await patternImage(), before, 'inspect drag did not pan the repeat');
    const zoom = Number.parseFloat(await page.locator('#fit').textContent());
    await drag(t => [{x:x - 24 - 30*t, y, id:1}, {x:x + 24 + 30*t, y, id:2}]);
    assert.ok(Number.parseFloat(await page.locator('#fit').textContent()) > zoom * 1.5,
      'inspect pinch did not zoom');

    await tab('Draw');
    await page.locator('#fit').tap();
    const pen = await center(canvas);
    await drag(t => [{x:pen.x + 56*t, y:pen.y - 26*t}]);
    assert.ok(await page.locator('#undo').isEnabled(), 'draw stroke did not commit');
    await page.locator('#undo').tap();
    assert.ok(await page.locator('#undo').isDisabled());
    await tab('Design');
    console.log('PASS  Native touch scrolling from preview and controls, inspection, pinch zoom and drawing');
  } finally {
    await touch.detach();
  }
};
