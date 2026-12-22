/**
 * Real-browser editor test against the disposable QA WordPress (127.0.0.1:18872).
 * Exercises the whole visual flow: Media Library pickers, drag/keyboard gestures,
 * save + reload persistence, publish, shortcode output and admin denial.
 * Requires PVS_QA_FIXTURE pointing at the private JSON written by wp eval-file.
 */
const { chromium } = require(process.env.PVS_PLAYWRIGHT || 'playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const fixture = JSON.parse(fs.readFileSync(process.env.PVS_QA_FIXTURE, 'utf8'));
const origin = 'http://127.0.0.1:18872';
const adminUrl = origin + '/wp-admin/admin.php?page=portare-video-studio';
const out = process.env.PVS_EVIDENCE || path.join(process.env.TMPDIR || '/tmp', 'pvs-admin-evidence');
fs.mkdirSync(out, { recursive: true });

const results = [];
const errors = [];
const created = { designs: [], pages: [] };
const record = name => { results.push({ name, pass: true }); console.log('  ok  ' + name); };
const NAME = 'J5 QA visual design';

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PVS_CHROMIUM || '/usr/sbin/chromium', headless: true, args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addCookies(fixture.cookies.admin);
    const page = await context.newPage();
    page.on('pageerror', e => errors.push({ message: e.message, stack: e.stack }));
    page.on('dialog', d => d.accept());

    const row = label => page.locator('#pvs-admin .pvs-row').filter({ has: page.locator('.pvs-row-label', { hasText: label }) }).first();
    const toggle = text => page.locator('#pvs-admin .pvs-row.is-toggle').filter({ has: page.locator('.pvs-switch-text', { hasText: text }) }).first();
    const thumb = title => page.locator('#pvs-admin .pvs-thumb[title="' + title + '"]');
    const preview = sel => page.locator('#pvs-preview ' + sel);
    const message = () => page.locator('.pvs-message').textContent();
    const frameStyle = () => preview('.pvs-frame').evaluate(n => n.style);
    const ratio = () => preview('.pvs-frame').evaluate(n => parseFloat(n.style.aspectRatio));
    const objectPosition = () => preview('.pvs-video').evaluate(n => n.style.objectPosition);
    const modal = () => page.locator('.media-modal:visible');
    const restDesign = id => page.evaluate(async id => {
      const r = await fetch(window.PVS_ADMIN.restUrl.replace(/\/$/, '') + '/designs/' + id, { headers: { 'X-WP-Nonce': window.PVS_ADMIN.nonce }, credentials: 'same-origin' });
      return { status: r.status, body: await r.json() };
    }, id);
    const drag = async (locator, dx, dy) => {
      await locator.scrollIntoViewIfNeeded();
      const box = await locator.boundingBox();
      assert.ok(box && box.width > 0, 'drag target has a box');
      const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx + dx, cy + dy, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(120);
    };
    const keyRange = async (label, keys) => {
      const range = row(label).locator('.pvs-range');
      await range.focus();
      for (const key of keys) { await page.keyboard.press(key); }
      await page.waitForTimeout(80);
    };
    const pickMedia = async (buttonName, tab, dataId) => {
      await page.getByRole('button', { name: buttonName }).click();
      await modal().waitFor({ timeout: 20000 });
      await modal().locator('.media-menu-item', { hasText: tab }).click();
      const item = modal().locator('.attachments .attachment[data-id="' + dataId + '"]');
      await item.waitFor({ timeout: 20000 });
      await item.click();
      await modal().locator('.media-button-select').click();
      await page.waitForTimeout(500);
    };

    /* ---------------------------------------------------------- load */

    await page.goto(adminUrl, { waitUntil: 'load', timeout: 60000 });
    await page.waitForSelector('#pvs-admin.pvs-admin .pvs-header', { timeout: 20000 });
    await page.waitForFunction(() => document.querySelectorAll('.pvs-design-button').length > 0, null, { timeout: 20000 });
    await page.waitForSelector('#pvs-preview .pvs-frame', { timeout: 20000 });
    assert.equal(await page.locator('#pvs-admin input[type=number]').count(), 0);
    assert.equal(await page.locator('#pvs-admin .pvs-device-tab').count(), 3);
    const textInputs = await page.locator('#pvs-admin input.pvs-text, #pvs-admin input.pvs-name-input, #pvs-admin input.pvs-shortcode-input').evaluateAll(ns => ns.map(n => {
      if (n.classList.contains('pvs-name-input')) { return 'Design name'; }
      if (n.classList.contains('pvs-shortcode-input')) { return 'Shortcode'; }
      const labelNode = n.closest('.pvs-row') && n.closest('.pvs-row').querySelector('.pvs-row-label');
      return labelNode ? labelNode.textContent : '(unlabelled)';
    }));
    assert.deepEqual(textInputs.sort(), ['CTA label', 'CTA link', 'Design name', 'Heading', 'Shortcode'].sort(), 'only content/label text inputs');
    assert.equal(await page.locator('#pvs-admin input.pvs-color').count() >= 3, true);
    assert.equal(await page.locator('#pvs-admin .pvs-textarea').count(), 1);
    record('editor loads with no numeric presentation fields and 3 device tabs');

    /* ---------------------------------------------------------- new design + media */

    await page.getByRole('button', { name: 'New design' }).click();
    await page.waitForFunction(() => document.querySelector('.pvs-name-input').value === 'Untitled design');
    await page.locator('.pvs-name-input').fill(NAME);
    assert.equal(await preview('.pvs-error').textContent(), 'Choose a video from the Media Library to preview this design.');
    record('blank design explains missing video');

    await pickMedia('Choose video', 'Media Library', fixture.videoId);
    await page.waitForFunction(() => { const v = document.querySelector('#pvs-preview .pvs-video'); return v && v.readyState >= 1 && v.videoWidth > 0; }, null, { timeout: 20000 });
    assert.ok((await preview('.pvs-video').evaluate(v => v.currentSrc || v.src)).endsWith('/fixture.mp4'));
    assert.equal(await preview('.pvs-video').evaluate(v => v.videoWidth), 960);
    assert.equal(await page.locator('.pvs-media-name').first().textContent(), 'fixture');
    assert.equal(await preview('.pvs-video').evaluate(v => v.paused), true);
    record('Media Library picker sets video; metadata loads; preview stays paused');

    await pickMedia('Choose poster', 'Media Library', fixture.posterId);
    assert.equal(await page.locator('.pvs-media-name').nth(1).textContent(), 'Poster #' + fixture.posterId);
    assert.ok((await preview('.pvs-video').evaluate(v => v.poster)).endsWith('/poster.png'));
    record('Media Library picker sets poster image');

    await page.getByRole('button', { name: 'Choose poster' }).click();
    await modal().waitFor({ timeout: 20000 });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('.pvs-message').textContent.includes('cancelled'), null, { timeout: 8000 });
    assert.equal(await page.locator('.pvs-media-name').nth(1).textContent(), 'Poster #' + fixture.posterId);
    record('cancelled media selection reports and changes nothing');

    /* ---------------------------------------------------------- mask */

    await toggle('Enable mask').locator('.pvs-switch-track').click();
    await page.waitForFunction(() => document.querySelector('#pvs-preview .pvs-media').style.borderRadius === '12%');
    assert.equal(await preview('.pvs-overlay').evaluate(n => getComputedStyle(n).clipPath), 'none', 'text overlay is never clipped by the media mask');
    record('mask enable applies to media only');

    await thumb('diamond').click();
    assert.match(await preview('.pvs-media').evaluate(n => n.style.clipPath), /^polygon\(50% 0/);
    await thumb('rounded').click();
    await keyRange('Mask amount', ['End']);
    assert.equal(await preview('.pvs-media').evaluate(n => n.style.borderRadius), '50%');
    assert.equal(await row('Mask amount').locator('.pvs-range-value').textContent(), '50%');
    record('mask thumbnails and amount slider update the preview');

    /* ---------------------------------------------------------- effects */

    await toggle('Enable effects').locator('.pvs-switch-track').click();
    await keyRange('Grayscale', ['End']);
    assert.match(await preview('.pvs-video').evaluate(n => n.style.filter), /^brightness\(100%\) contrast\(100%\) saturate\(100%\) blur\(0px\) grayscale\(100%\)$/);
    await toggle('Enable effects').locator('.pvs-switch-track').click();
    assert.equal(await preview('.pvs-video').evaluate(n => n.style.filter), 'none');
    await toggle('Enable effects').locator('.pvs-switch-track').click();
    assert.match(await preview('.pvs-video').evaluate(n => n.style.filter), /grayscale\(100%\)$/);
    assert.equal(await row('Grayscale').locator('.pvs-range').inputValue(), '100');
    record('effects toggle off/on hides the filter and keeps its value');

    /* ---------------------------------------------------------- frame: ratio, zoom, width, focal */

    await thumb('1:1').click();
    assert.equal(await ratio(), 1);
    await thumb('16:9').click();
    assert.ok(Math.abs(await ratio() - 16 / 9) < 0.001, 'ratio 16:9: ' + await ratio());
    record('aspect ratio thumbnails resize the frame');

    await keyRange('Zoom', ['Home']);
    assert.equal(await preview('.pvs-video').evaluate(n => n.style.transform), 'scale(1)');
    await keyRange('Zoom', ['End']);
    assert.equal(await preview('.pvs-video').evaluate(n => n.style.transform), 'scale(2.5)');
    await keyRange('Zoom', ['Home', ...Array(10).fill('ArrowRight')]);
    assert.equal(await preview('.pvs-video').evaluate(n => n.style.transform), 'scale(1.1)');
    assert.equal(await row('Zoom').locator('.pvs-range-value').textContent(), '110%');
    record('zoom slider scales the video with keyboard input');

    const beforeWidth = parseFloat((await frameStyle()).width);
    await drag(page.locator('#pvs-admin .pvs-resize-handle'), -150, 0);
    const draggedWidth = parseFloat((await frameStyle()).width);
    assert.ok(draggedWidth < beforeWidth - 5 && draggedWidth > 60, 'resize drag changed frame width: ' + draggedWidth);
    await page.locator('#pvs-admin .pvs-resize-handle').focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(100);
    const keyedWidth = parseFloat((await frameStyle()).width);
    assert.ok(keyedWidth < draggedWidth - 2, 'arrow keys resize the frame: ' + keyedWidth);
    record('frame resize handle: drag and arrow keys');

    const mediaBoxBefore = await preview('.pvs-media').boundingBox();
    await drag(preview('.pvs-media'), 90, -50);
    const draggedPosition = await objectPosition();
    assert.notEqual(draggedPosition, '50% 50%', 'dragging the media moved the focal point');
    await preview('.pvs-media').scrollIntoViewIfNeeded();
    const box = await preview('.pvs-media').boundingBox();
    await page.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.25);
    await page.waitForTimeout(120);
    const clickedPosition = await objectPosition();
    const [cx, cy] = clickedPosition.split(' ').map(v => parseFloat(v));
    assert.ok(Math.abs(cx - 20) < 2.5 && Math.abs(cy - 25) < 2.5, 'click-placement sets the focal point: ' + clickedPosition);
    record('focal point: drag and click placement');

    await keyRange('Focal point ↔', ['Home', ...Array(30).fill('ArrowRight')]);
    await keyRange('Focal point ↕', ['Home', ...Array(20).fill('ArrowRight')]);
    assert.equal(await objectPosition(), '30% 20%');
    record('focal point is keyboard-adjustable with sliders');

    /* ---------------------------------------------------------- device overrides */

    await page.locator('#pvs-admin .pvs-device-tab', { hasText: 'mobile' }).click();
    await page.waitForFunction(() => (document.querySelector('.pvs-preview-wrap').dataset.device || '') === 'mobile');
    const hintBefore = await page.locator('.pvs-preview-wrap').evaluate(n => n.nextElementSibling ? n.nextElementSibling.textContent : '');
    assert.ok(hintBefore.includes('falling back to the desktop settings'), 'mobile inherits desktop framing until overridden: ' + hintBefore);
    await toggle('Mobile override').locator('.pvs-switch-track').click();
    const hintAfter = await page.locator('.pvs-preview-wrap').evaluate(n => n.nextElementSibling ? n.nextElementSibling.textContent : '');
    assert.ok(hintAfter.includes('using the mobile override'), 'override switches the hint: ' + hintAfter);
    await thumb('3:4').click();
    assert.equal(await ratio(), 0.75);
    await drag(preview('.pvs-media'), -60, 30);
    const mobilePosition = await objectPosition();
    assert.notEqual(mobilePosition, '30% 20%');
    record('mobile override gets its own ratio and framing');

    await page.locator('#pvs-admin .pvs-device-tab', { hasText: 'desktop' }).click();
    await page.waitForFunction(() => (document.querySelector('.pvs-preview-wrap').dataset.device || '') === 'desktop');
    assert.equal(await objectPosition(), '30% 20%', 'desktop framing is untouched by mobile edits');
    record('desktop framing unaffected by mobile edits');

    /* ---------------------------------------------------------- text overlay */

    await toggle('Enable text').locator('.pvs-switch-track').click();
    await row('Heading').locator('input.pvs-text').fill('QA Heading');
    await row('Supporting text').locator('textarea').fill('QA support line');
    assert.equal(await preview('.pvs-title').textContent(), 'QA Heading');
    assert.equal(await preview('.pvs-description').textContent(), 'QA support line');
    await row('Text colour').locator('.pvs-color').fill('#ffcc00').catch(async () => {
      await row('Text colour').locator('.pvs-color').evaluate(n => { n.value = '#ffcc00'; n.dispatchEvent(new Event('input', { bubbles: true })); });
    });
    assert.equal(await preview('.pvs-overlay').evaluate(n => n.style.color), 'rgb(255, 204, 0)');
    await keyRange('Text size', ['End']);
    assert.equal(await preview('.pvs-overlay').evaluate(n => n.style.fontSize), '80px');
    await keyRange('Text size', ['Home', ...Array(30).fill('ArrowRight')]);
    assert.equal(await preview('.pvs-overlay').evaluate(n => n.style.fontSize), '42px');
    record('text overlay content, colour and size are visual');

    const overlayBefore = await preview('.pvs-overlay').evaluate(n => ({ left: n.style.left, top: n.style.top }));
    await drag(preview('.pvs-title'), 70, -50);
    const overlayDragged = await preview('.pvs-overlay').evaluate(n => ({ left: n.style.left, top: n.style.top }));
    assert.notEqual(overlayDragged.left, overlayBefore.left, 'dragging the overlay moved it');
    await page.locator('#pvs-admin .pvs-nudge-pad').focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(100);
    const overlayNudged = await preview('.pvs-overlay').evaluate(n => n.style.left);
    assert.ok(parseFloat(overlayNudged) > parseFloat(overlayDragged.left), 'arrow keys nudge the overlay');
    record('overlay position by drag and keyboard nudge pad');

    await toggle('Enable call to action').locator('.pvs-switch-track').click();
    await row('CTA label').locator('input.pvs-text').fill('Learn more QA');
    await row('CTA link').locator('input.pvs-text').fill('/features/');
    assert.equal(await preview('.pvs-cta').textContent(), 'Learn more QA');
    assert.equal(await preview('.pvs-cta').getAttribute('href'), '/features/');
    await row('CTA link').locator('input.pvs-text').fill('javascript:alert(1)');
    assert.equal(await preview('.pvs-cta').isVisible(), false);
    assert.ok(await row('CTA link').evaluate(n => n.classList.contains('is-invalid')));
    await page.locator('.pvs-btn-primary').click();
    await page.waitForFunction(() => document.querySelector('.pvs-message').textContent.includes('CTA link must be'), null, { timeout: 5000 });
    await row('CTA link').locator('input.pvs-text').fill('/features/');
    assert.equal(await preview('.pvs-cta').getAttribute('href'), '/features/');
    record('unsafe CTA link is rejected visibly and blocks save');

    /* ---------------------------------------------------------- playback + publishing */

    await toggle('Show controls').locator('.pvs-switch-track').click();
    assert.equal(await preview('.pvs-seek').isVisible(), false);
    assert.equal(await preview('.pvs-play').isVisible(), true);
    await toggle('Show controls').locator('.pvs-switch-track').click();
    assert.equal(await preview('.pvs-seek').isVisible(), true);
    record('playback controls switch keeps Play available');

    await page.locator('.pvs-status-select').selectOption('publish');
    await page.locator('.pvs-btn-primary').click();
    await page.waitForFunction(() => document.querySelector('.pvs-message').textContent.startsWith('Saved'), null, { timeout: 10000 });
    assert.equal(await page.locator('.pvs-dirty').isVisible(), false);
    const shortcode = await page.locator('.pvs-shortcode-input').inputValue();
    const idMatch = /^\[portare_video id="(\d+)"\]$/.exec(shortcode);
    assert.ok(idMatch, 'shortcode generated: ' + shortcode);
    const id = Number(idMatch[1]);
    created.designs.push(id);
    const stored = await restDesign(id);
    assert.equal(stored.status, 200);
    const cfg = stored.body.config;
    assert.equal(cfg.videoId, fixture.videoId);
    assert.equal(cfg.posterId, fixture.posterId);
    assert.equal(cfg.status, undefined);
    assert.equal(stored.body.status, 'publish');
    assert.ok(cfg.desktop.width < 100 && cfg.desktop.width > 60, 'desktop width ' + cfg.desktop.width);
    assert.equal(cfg.desktop.zoom, 110);
    assert.equal(cfg.desktop.x, 30);
    assert.equal(cfg.desktop.y, 20);
    assert.equal(cfg.desktop.ratio, 1.777778);
    assert.equal(cfg.mobile.override, true);
    assert.equal(cfg.mobile.ratio, 0.75);
    assert.notEqual(cfg.mobile.x, cfg.desktop.x);
    assert.equal(cfg.mask.enabled, true);
    assert.equal(cfg.mask.shape, 'rounded');
    assert.equal(cfg.mask.amount, 50);
    assert.equal(cfg.effects.enabled, true);
    assert.equal(cfg.effects.grayscale, 100);
    assert.equal(cfg.text.enabled, true);
    assert.equal(cfg.text.title, 'QA Heading');
    assert.equal(cfg.text.ctaUrl, '/features/');
    assert.equal(cfg.text.color, '#ffcc00');
    assert.equal(cfg.text.size, 42);
    assert.equal(cfg.playback.controls, true);
    record('save round-trips the exact configured values to WordPress');

    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#pvs-preview .pvs-frame', { timeout: 20000 });
    await page.waitForFunction(name => document.querySelector('.pvs-name-input').value === name, NAME, { timeout: 20000 });
    assert.equal(await page.locator('.pvs-shortcode-input').inputValue(), shortcode);
    assert.equal(await page.locator('.pvs-dirty').isVisible(), false);
    assert.ok(Math.abs(await ratio() - 16 / 9) < 0.001, 'reloaded ratio: ' + await ratio());
    assert.equal(await preview('.pvs-video').evaluate(n => n.style.transform), 'scale(1.1)');
    assert.equal(await preview('.pvs-media').evaluate(n => n.style.borderRadius), '50%');
    assert.equal(await preview('.pvs-title').textContent(), 'QA Heading');
    assert.equal(await preview('.pvs-cta').getAttribute('href'), '/features/');
    assert.equal(await row('Grayscale').locator('.pvs-range').inputValue(), '100');
    record('reload restores saved appearance and controls');

    await page.screenshot({ path: path.join(out, 'admin-desktop.png') });

    /* ---------------------------------------------------------- duplicate + draft isolation */

    const countBefore = await page.locator('.pvs-design-button').count();
    await page.getByRole('button', { name: 'Duplicate' }).click();
    await page.waitForFunction(n => document.querySelectorAll('.pvs-design-button').length === n + 1, countBefore, { timeout: 10000 });
    await page.waitForFunction(name => document.querySelector('.pvs-name-input').value === name, NAME + ' (copy)', { timeout: 10000 });
    const copyShortcode = await page.locator('.pvs-shortcode-input').inputValue();
    const copyId = Number(/id="(\d+)"/.exec(copyShortcode)[1]);
    assert.notEqual(copyId, id);
    created.designs.push(copyId);
    assert.equal(await page.locator('.pvs-status-select').inputValue(), 'draft');
    const copyStored = await restDesign(copyId);
    assert.equal(copyStored.body.status, 'draft');
    assert.equal(copyStored.body.config.text.title, 'QA Heading');
    record('duplicate creates an independent draft');

    await page.locator('.pvs-design-button').filter({ has: page.locator('.pvs-design-name', { hasText: new RegExp('^' + NAME + '$') }) }).click();
    await page.waitForFunction(name => document.querySelector('.pvs-name-input').value === name, NAME, { timeout: 10000 });
    assert.equal(await page.locator('.pvs-shortcode-input').inputValue(), shortcode);
    record('reopening another design from the list works');

    /* ---------------------------------------------------------- negative saves */

    await page.getByRole('button', { name: 'New design' }).click();
    await page.locator('.pvs-name-input').fill('No source QA');
    await page.locator('.pvs-status-select').selectOption('publish');
    await page.locator('.pvs-btn-primary').click();
    await page.waitForFunction(() => document.querySelector('.pvs-message').textContent.includes('Select a video before publishing'), null, { timeout: 8000 });
    await page.locator('.pvs-name-input').fill('');
    await page.locator('.pvs-btn-primary').click();
    await page.waitForFunction(() => document.querySelector('.pvs-message').textContent.includes('Give the design a name'), null, { timeout: 8000 });
    assert.equal(await page.locator('.pvs-design-button').count(), countBefore + 1);
    record('server-side validation errors are visible and create nothing');

    /* ---------------------------------------------------------- public output */

    const pageContent = '<p>QA video presentation</p>' + shortcode + '<p>Draft below</p>' + copyShortcode;
    const createdPage = await page.evaluate(async ({ content }) => {
      // Works with pretty permalinks (/wp-json/...) and plain ones (?rest_route=...).
      const base = new URL(window.PVS_ADMIN.restUrl, location.href);
      let url;
      if (base.searchParams.has('rest_route')) {
        base.searchParams.set('rest_route', '/wp/v2/pages');
        url = base.toString();
      } else {
        url = base.origin + base.pathname.replace(/pvs\/v1\/.*$/, 'wp/v2/pages');
      }
      const r = await fetch(url, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'X-WP-Nonce': window.PVS_ADMIN.nonce, 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'PVS QA browser page', status: 'publish', content })
      });
      return { status: r.status, body: await r.json() };
    }, { content: pageContent });
    assert.equal(createdPage.status, 201, JSON.stringify(createdPage.body).slice(0, 200));
    created.pages.push(createdPage.body.id);
    const pageUrl = createdPage.body.link;

    const anonymous = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const pub = await anonymous.newPage();
    pub.on('pageerror', e => errors.push({ message: e.message, stack: e.stack, where: 'public' }));
    await pub.goto(pageUrl, { waitUntil: 'load', timeout: 60000 });
    await pub.waitForSelector('.pvs-root[data-pvs-ready="true"] .pvs-video', { timeout: 20000 });
    await pub.waitForFunction(() => { const v = document.querySelector('.pvs-root .pvs-video'); return v && v.readyState >= 1; }, null, { timeout: 20000 });
    assert.equal(await pub.locator('.pvs-root[data-pvs-ready="true"]').count(), 1, 'published shortcode renders once; draft copy renders nothing');
    const pubRoot = pub.locator('.pvs-root').first();
    assert.equal(await pubRoot.locator('.pvs-title').textContent(), 'QA Heading');
    assert.equal(await pubRoot.locator('.pvs-cta').getAttribute('href'), '/features/');
    assert.equal(await pubRoot.locator('.pvs-media').evaluate(n => n.style.borderRadius), '50%');
    assert.equal(await pubRoot.locator('.pvs-video').evaluate(n => n.style.filter.includes('grayscale(100%)')), true);
    assert.equal(await pubRoot.locator('.pvs-video').evaluate(n => n.paused), true, 'no unsolicited autoplay');
    await pubRoot.locator('.pvs-play').click();
    await pub.waitForFunction(() => document.querySelector('.pvs-root .pvs-video').currentTime > 0.2, null, { timeout: 15000 });
    await pubRoot.locator('.pvs-play').click();
    record('published design renders publicly with saved appearance and plays');

    await pub.screenshot({ path: path.join(out, 'public-desktop.png') });
    await pub.setViewportSize({ width: 390, height: 844 });
    await pub.waitForTimeout(300);
    assert.ok(Math.abs(await pubRoot.locator('.pvs-frame').evaluate(n => parseFloat(n.style.aspectRatio)) - 0.75) < 0.001, 'mobile override applies at phone width');
    assert.notEqual(await pubRoot.locator('.pvs-video').evaluate(n => n.style.objectPosition), '30% 20%');
    assert.equal(await pub.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    await pub.screenshot({ path: path.join(out, 'public-mobile.png') });
    record('mobile override applies on the public page without overflow');
    await anonymous.close();

    /* ---------------------------------------------------------- readers + narrow admin */

    const readerContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await readerContext.addCookies(fixture.cookies.reader);
    const readerPage = await readerContext.newPage();
    const response = await readerPage.goto(adminUrl, { waitUntil: 'load', timeout: 60000 });
    assert.ok(response.status() === 403 || (await readerPage.content()).toLowerCase().includes('not allowed'), 'subscriber is denied the editor');
    assert.equal(await readerPage.locator('#pvs-admin .pvs-header').count(), 0);
    await readerContext.close();
    record('subscriber cannot open the editor');

    await page.setViewportSize({ width: 1024, height: 900 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(out, 'admin-1024.png') });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    assert.equal(overflow, false, 'admin editor does not overflow horizontally at 1024px');
    record('admin layout fits 1024px without horizontal overflow');

    await page.evaluate(async id => {
      const base = new URL(window.PVS_ADMIN.restUrl, location.href);
      let url;
      if (base.searchParams.has('rest_route')) {
        base.searchParams.set('rest_route', '/wp/v2/pages/' + id);
        base.searchParams.set('force', 'true');
        url = base.toString();
      } else {
        url = base.origin + base.pathname.replace(/pvs\/v1\/.*$/, 'wp/v2/pages/' + id) + '?force=true';
      }
      await fetch(url, { method: 'DELETE', credentials: 'same-origin', headers: { 'X-WP-Nonce': window.PVS_ADMIN.nonce } });
    }, createdPage.body.id);
    created.pages = [];
    assert.deepEqual(errors, [], 'page exceptions: ' + JSON.stringify(errors));
    console.log('PASS ' + results.length + ' admin browser checks; zero page exceptions');
  } finally {
    fs.writeFileSync(path.join(out, 'admin-results.json'), JSON.stringify({ results, errors, created }, null, 2));
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
