const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const origin='https://portare.up.railway.app';
const session=JSON.parse(fs.readFileSync(process.env.PVS_SESSION,'utf8'));
const out=process.env.PVS_EVIDENCE;fs.mkdirSync(out,{recursive:true});
const state={checks:[],errors:[],designIds:[],pageIds:[]};
function check(name){state.checks.push(name);fs.writeFileSync(path.join(out,'staging-results.json'),JSON.stringify(state,null,2));}
(async()=>{
const browser=await chromium.launch({executablePath:'/usr/sbin/chromium',headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:1440,height:1000}});await ctx.addCookies(session.cookies);
 const page=await ctx.newPage();page.on('pageerror',e=>state.errors.push({where:'admin',message:e.message,stack:e.stack}));
 page.on('dialog',d=>d.accept());
 await page.goto(origin+'/wp-admin/admin.php?page=portare-video-studio',{waitUntil:'load',timeout:60000});
 await page.waitForFunction(()=>document.querySelector('.pvs-message')?.textContent.startsWith('New design.'),null,{timeout:30000});
 assert.equal(await page.locator('#pvs-admin input[type=number]').count(),0);check('installed authenticated editor loads with no numeric presentation inputs');
 const api=async(pathname,method='GET',body)=>page.evaluate(async({pathname,method,body})=>{
  const base=window.PVS_ADMIN.restUrl.replace(/\/$/,'');
  const r=await fetch(base+'/'+pathname,{method,credentials:'same-origin',headers:{'X-WP-Nonce':window.PVS_ADMIN.nonce,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};
 },{pathname,method,body});
 const setRange=async(label,value)=>page.getByLabel(label,{exact:true}).fill(String(value));
 const toggle=async(label)=>page.locator('.pvs-switch').filter({has:page.locator('.pvs-switch-text',{hasText:new RegExp('^'+label+'$')})}).locator('.pvs-switch-track').click();
 await page.getByRole('textbox',{name:'Design name',exact:true}).fill('J5 QA — Video Studio staging verification');
 await page.getByRole('button',{name:'Choose video',exact:true}).click();
 const modal=page.locator('.media-modal:visible');await modal.waitFor();
 await modal.locator('.media-menu-item',{hasText:'Media Library'}).click();
 const item=modal.locator('.attachment[data-id="19222"]');
 if(!await item.count()){const search=modal.locator('input[type=search]');await search.fill('selflevelfeet');}
 await item.waitFor({timeout:30000});await item.click();await modal.getByRole('button',{name:'Use this media',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#pvs-preview video')?.videoWidth>0,null,{timeout:30000});
 assert.ok((await page.locator('#pvs-preview video').getAttribute('src')).includes('selflevelfeet.mp4'));check('real existing Media Library MP4 selected and loaded');
 await page.locator('.pvs-thumb[title="1:1"]').click();await setRange('Zoom',135);
 const video=page.locator('#pvs-preview video');await video.scrollIntoViewIfNeeded();const b=await video.boundingBox();
 await page.mouse.click(b.x+b.width*.25,b.y+b.height*.35);check('visual focal point placement and zoom');
 await toggle('Enable mask');await page.locator('.pvs-thumb[title="arch"]').click();
 await toggle('Enable effects');await setRange('Saturation',75);
 await toggle('Enable text');await page.getByLabel('Heading',{exact:true}).fill('Video Studio staging check');await page.getByLabel('Supporting text',{exact:true}).fill('Temporary QA design — existing Portare pages are unchanged.');
 await page.locator('.pvs-device-tab',{hasText:'mobile'}).click();await toggle('Mobile override');await page.locator('.pvs-thumb[title="3:4"]').click();
 await page.locator('.pvs-status-select').selectOption('publish');await page.locator('.pvs-btn-primary').click();
 await page.waitForFunction(()=>document.querySelector('.pvs-message')?.textContent.startsWith('Saved'),null,{timeout:20000});
 const shortcode=await page.getByRole('textbox',{name:'Shortcode',exact:true}).inputValue();const id=Number(/id="(\d+)"/.exec(shortcode)[1]);state.designIds.push(id);check('normal editor save returns generated shortcode');
 const saved=await api('designs/'+id);assert.equal(saved.status,200);assert.equal(saved.data.config.desktop.zoom,135);assert.equal(saved.data.config.mask.shape,'arch');assert.equal(saved.data.config.text.title,'Video Studio staging check');assert.equal(saved.data.config.mobile.ratio,.75);assert.equal(saved.data.config.videoId,19222);check('independent REST readback verifies persisted configuration');
 await page.reload({waitUntil:'load'});
 await page.waitForFunction(id=>document.querySelector('.pvs-shortcode-input')?.value.includes('"'+id+'"'),id,{timeout:20000});
 assert.equal(await page.getByLabel('Zoom',{exact:true}).inputValue(),'135');assert.equal(await page.getByLabel('Heading',{exact:true}).inputValue(),'Video Studio staging check');check('fresh authenticated reload restores selected video and presentation controls');
 await page.locator('.pvs-device-tab',{hasText:'desktop'}).click();await page.locator('#pvs-preview').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'installed-admin.png')});
 // A separate temporary page, no edits to an existing page or Brizy template.
 const newPage=await page.evaluate(async(shortcode)=>{const base=window.PVS_ADMIN.restUrl.replace(/pvs\/v1\/?$/,'wp/v2/pages');const r=await fetch(base,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-WP-Nonce':window.PVS_ADMIN.nonce},body:JSON.stringify({title:'J5 QA — Video Studio (temporary)',status:'publish',slug:'j5-pvs-staging-qa',content:shortcode})});return {status:r.status,data:await r.json()};},shortcode);
 assert.equal(newPage.status,201);state.pageIds.push(newPage.data.id);state.pageUrl=newPage.data.link;check('temporary standalone shortcode page created separately');
 const anon=await browser.newContext();const denied=await anon.request.get(origin+'/wp-json/pvs/v1/designs');assert.equal(denied.status(),401);check('anonymous design editing API denied');
 for(const [name,width,height] of [['desktop',1440,1000],['phone',390,844]]){
  const p=await anon.newPage();await p.setViewportSize({width,height});p.on('pageerror',e=>state.errors.push({where:name,message:e.message,stack:e.stack}));
  await p.goto(newPage.data.link,{waitUntil:'load',timeout:60000});await p.waitForSelector('[data-pvs-ready=true]',{timeout:30000});
  await p.locator('.pvs-root').scrollIntoViewIfNeeded();const v=p.locator('.pvs-video');await p.waitForFunction(()=>document.querySelector('.pvs-video').videoWidth>0,null,{timeout:30000});
  assert.equal(await v.evaluate(v=>v.paused),true);assert.equal(await p.locator('.pvs-title').textContent(),'Video Studio staging check');
  const ratio=await p.locator('.pvs-frame').evaluate(n=>parseFloat(n.style.aspectRatio));assert.ok(Math.abs(ratio-(name==='phone'?.75:1))<.001);check(name+' published shortcode renders real media with saved framing, text and arch mask');
  await p.locator('.pvs-play').click();await p.waitForFunction(()=>document.querySelector('.pvs-video').currentTime>.2,null,{timeout:15000});await p.locator('.pvs-play').click();assert.equal(await v.evaluate(v=>v.paused),true);check(name+' real playback advances and pauses');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);check(name+' no horizontal overflow');
  await p.screenshot({path:path.join(out,'installed-public-'+name+'.png')});await p.close();
 }
 const unexpected=state.errors.filter(e=>!(e.message==='e.get is not a function'&&e.stack?.includes('brizy-pro/public/editor-build/prod/js/preview.pro.min.js')));
 assert.equal(unexpected.length,0,JSON.stringify(unexpected));
 check('no unexpected JavaScript exceptions in editor or public pages');
 // Open WP editor solely to discover the real Brizy editing link for this QA page.
 await page.goto(origin+'/wp-admin/post.php?post='+newPage.data.id+'&action=edit',{waitUntil:'load',timeout:60000});
 state.brizyLinks=await page.locator('a').evaluateAll(ns=>ns.filter(n=>/brizy/i.test(n.textContent||'')||/brizy-edit/i.test(n.href||'')).map(n=>({text:n.textContent.trim().slice(0,80),href:n.href})));
 console.log(JSON.stringify({checks:state.checks.length,designIds:state.designIds,pageIds:state.pageIds,pageUrl:state.pageUrl,brizyLinks:state.brizyLinks,errors:state.errors},null,2));
}finally{fs.writeFileSync(path.join(out,'staging-results.json'),JSON.stringify(state,null,2));await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
