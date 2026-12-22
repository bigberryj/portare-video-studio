const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fixture = JSON.parse(fs.readFileSync(process.env.PVS_QA_FIXTURE, 'utf8'));
const out = process.env.PVS_EVIDENCE || path.join(process.env.TMPDIR, 'pvs-evidence');
fs.mkdirSync(out, { recursive: true });
const results = [], errors = [];
const record = name => results.push({ name, pass: true });
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PVS_CHROMIUM || '/usr/sbin/chromium', headless: true, args: ['--no-sandbox'] });
  try {
    const anonymous = await browser.newContext();
    const denied = await anonymous.request.get('http://127.0.0.1:18872/?rest_route=/pvs/v1/designs');
    assert.equal(denied.status(), 401);record('anonymous HTTP editor API denied');
    for (const [device,width,height] of [['desktop',1440,1000],['mobile',390,844]]) {
      const page = await anonymous.newPage();
      await page.setViewportSize({width,height});
      page.on('pageerror', e => errors.push({device, message:e.message, stack:e.stack}));
      await page.goto(fixture.pageUrl,{waitUntil:'networkidle'});
      await page.waitForSelector('[data-pvs-ready="true"]');
      assert.equal(await page.locator('[data-pvs-ready="true"]').count(),2);record(device+' two shortcode instances mounted');
      const root=page.locator('.pvs-root').first(),video=root.locator('video');
      await root.scrollIntoViewIfNeeded();
      assert.equal(await video.evaluate(v=>v.paused),true);record(device+' no unsolicited autoplay');
      await root.locator('.pvs-play').click();
      await page.waitForFunction(()=>document.querySelector('.pvs-video').currentTime>.2);
      assert.equal(await page.locator('.pvs-video').nth(1).evaluate(v=>v.paused),true);record(device+' real media advances independently');
      await root.locator('.pvs-play').click();
      const paused=await video.evaluate(v=>v.currentTime);await page.waitForTimeout(150);
      assert.equal(await video.evaluate(v=>v.currentTime),paused);record(device+' explicit pause freezes media');
      await root.locator('.pvs-seek').fill('500');
      assert.ok(await video.evaluate(v=>v.currentTime>=5.9));record(device+' seek slider changes actual currentTime');
      await page.evaluate(()=>{
        const r=document.querySelector('.pvs-root'),d=JSON.parse(r.dataset.pvs);
        d.config.desktop.ratio=1;d.config.desktop.x=15;d.config.desktop.zoom=140;d.config.mobile.override=true;d.config.mobile.ratio=.75;
        d.config.mask.enabled=true;d.config.mask.shape='diamond';d.config.text.title='Outside the mask';d.config.effects.enabled=true;d.config.effects.brightness=120;
        window.PVS.render(r,d.config,d.media);
      });
      const style=await root.evaluate(r=>({ratio:r.querySelector('.pvs-frame').style.aspectRatio,clip:getComputedStyle(r.querySelector('.pvs-media')).clipPath,textClip:getComputedStyle(r.querySelector('.pvs-overlay')).clipPath,fit:getComputedStyle(r.querySelector('video')).objectFit,transform:getComputedStyle(r.querySelector('video')).transform,fx:r.querySelector('video').style.filter}));
      assert.ok(style.ratio.startsWith(device==='mobile'?'0.75':'1'));assert.equal(style.fit,'cover');assert.ok(style.clip.startsWith('polygon'));assert.equal(style.textClip,'none');assert.ok(style.fx.includes('120%'));record(device+' responsive crop/mask/effects and independent text');
      for(const shape of ['rectangle','rounded','circle','arch','slant','diamond','hexagon','blob']){
        await page.evaluate(shape=>{const r=document.querySelector('.pvs-root');r._pvs.config.mask.shape=shape;PVS.apply(r,r._pvs.config);},shape);
        const masked=await root.locator('.pvs-media').evaluate(n=>({clip:n.style.clipPath,radius:n.style.borderRadius}));
        assert.ok(masked.clip||masked.radius);record(device+' mask '+shape);
      }
      await page.evaluate(()=>{const r=document.querySelector('.pvs-root'),c=r._pvs.config;c.text.title='<img src=x onerror=alert(1)>';c.text.ctaEnabled=true;c.text.ctaUrl='javascript:alert(1)';PVS.apply(r,c);});
      assert.equal(await root.locator('.pvs-title img').count(),0);assert.equal(await root.locator('.pvs-cta').isVisible(),false);record(device+' text/URL defense in renderer');
      await page.evaluate(()=>{const r=document.querySelector('.pvs-root'),c=r._pvs.config;c.text.title='Visual video studio';c.mask.shape='arch';c.playback.controls=false;PVS.apply(r,c);});
      assert.equal(await root.locator('.pvs-seek').isVisible(),false);assert.equal(await root.locator('.pvs-play').isVisible(),true);record(device+' controls off retains accessible play/pause');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);record(device+' no page overflow');
      await root.scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'public-'+device+'.png')});
      await page.evaluate(()=>{const r=document.querySelector('.pvs-root'),c=r._pvs.config;c.playback.pauseOffscreen=true;PVS.apply(r,c);});
      await root.locator('.pvs-play').click();
      await page.waitForFunction(()=>!document.querySelector('.pvs-video').paused);
      await page.evaluate(()=>{document.body.style.minHeight='6000px';scrollTo(0,5500);});
      await page.waitForFunction(()=>document.querySelector('.pvs-video').paused);record(device+' offscreen pause');
      await page.close();
    }
    const reducedPage=await anonymous.newPage({reducedMotion:'reduce'});
    reducedPage.on('pageerror',e=>errors.push({message:e.message}));
    await reducedPage.goto(fixture.pageUrl,{waitUntil:'networkidle'});
    await reducedPage.evaluate(()=>{const r=document.querySelector('.pvs-root'),d=JSON.parse(r.dataset.pvs);d.config.playback.autoplay=true;PVS.render(r,d.config,d.media);});
    await reducedPage.waitForTimeout(250);assert.equal(await reducedPage.locator('.pvs-video').first().evaluate(v=>v.paused),true);record('reduced motion blocks autoplay');
    await reducedPage.locator('.pvs-play').first().click();await reducedPage.waitForFunction(()=>document.querySelector('.pvs-video').currentTime>.1);record('reduced motion allows intentional playback');
    await reducedPage.evaluate(()=>{const r=document.querySelector('.pvs-root'),d=JSON.parse(r.dataset.pvs);d.media.video.url=location.origin+'/missing-video.mp4';PVS.render(r,d.config,d.media);});
    await reducedPage.waitForFunction(()=>document.querySelector('.pvs-error').textContent.startsWith('Unable to load'));record('failed media is visibly explained');
    // Hover-to-play and loop behaviour on an ordinary (non-reduced-motion) page.
    const hoverPage=await anonymous.newPage();
    hoverPage.on('pageerror',e=>errors.push({message:e.message}));
    await hoverPage.goto(fixture.pageUrl,{waitUntil:'networkidle'});
    await hoverPage.waitForSelector('[data-pvs-ready="true"]');
    await hoverPage.evaluate(()=>{
      const r=document.querySelector('.pvs-root'),d=JSON.parse(r.dataset.pvs);
      d.config.playback.hover=true;d.config.playback.autoplay=false;d.config.playback.loop=true;
      window.PVS.render(r,d.config,d.media);
      document.querySelector('.pvs-root').scrollIntoView({block:'center'});
    });
    await hoverPage.mouse.move(5,5);
    await hoverPage.waitForTimeout(200);
    assert.equal(await hoverPage.locator('.pvs-video').first().evaluate(v=>v.paused),true);
    const hoverBox=await hoverPage.locator('.pvs-root .pvs-frame').first().boundingBox();
    await hoverPage.mouse.move(hoverBox.x+hoverBox.width/2,hoverBox.y+hoverBox.height/2);
    await hoverPage.waitForFunction(()=>{const v=document.querySelector('.pvs-video');return !v.paused&&v.currentTime>0.2;},{timeout:15000});
    record('hover plays the video');
    assert.equal(await hoverPage.locator('.pvs-video').first().evaluate(v=>v.loop),true);record('loop switch sets video.loop');
    await hoverPage.mouse.move(5,5);
    await hoverPage.waitForFunction(()=>document.querySelector('.pvs-video').paused,{timeout:5000});
    record('leaving the frame pauses hover playback');
    await hoverPage.close();
    // Autoplay on load: rewrite the fixture payload's autoplay flag as the HTML is served.
    const autoPage=await anonymous.newPage();
    autoPage.on('pageerror',e=>errors.push({message:e.message}));
    await autoPage.route(fixture.pageUrl,async route=>{
      const res=await route.fetch();let html=await res.text();
      const rewritten=html.split('&quot;autoplay&quot;:false').join('&quot;autoplay&quot;:true');
      assert.notEqual(rewritten,html,'fixture payload contains the autoplay flag');
      await route.fulfill({response:res,body:rewritten});
    });
    await autoPage.goto(fixture.pageUrl,{waitUntil:'networkidle'});
    await autoPage.waitForSelector('[data-pvs-ready="true"]');
    await autoPage.waitForFunction(()=>{const v=document.querySelector('.pvs-video');return v&&!v.paused&&v.currentTime>0.2;},{timeout:15000});
    assert.equal(await autoPage.locator('.pvs-video').first().evaluate(v=>v.muted),true);
    record('muted autoplay starts when the video is visible');
    await autoPage.close();
    assert.equal(errors.length,0,JSON.stringify(errors));
    console.log('PASS '+results.length+' public browser checks; zero page exceptions');
  } finally {
    fs.writeFileSync(path.join(out,'public-results.json'),JSON.stringify({results,errors},null,2));
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
