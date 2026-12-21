/* Shared preview/public renderer. No page-builder content mutation. */
(function () {
  'use strict';
  const roots = new Set();
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const bound = (value, min, max, fallback) => Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;
  const color = value => /^#[\da-f]{6}$/i.test(value || '') ? value : '#000000';
  function frameConfig(c, device) {
    const size = device || (innerWidth <= 600 ? 'mobile' : innerWidth <= 1024 ? 'tablet' : 'desktop');
    return size !== 'desktop' && c[size] && c[size].override ? c[size] : c.desktop;
  }
  function safeUrl(value) {
    if (typeof value !== 'string' || /[\x00-\x20\\]/.test(value)) return '';
    if (/^\/(?!\/)/.test(value)) return value;
    try { const u = new URL(value); return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password ? u.href : ''; } catch { return ''; }
  }
  function toggle(root) {
    const s = root._pvs;
    if (s.video.paused) attempt(root, true); else s.video.pause();
  }
  function message(root, text) {
    root._pvs.error.textContent = text;
    root._pvs.error.hidden = !text;
  }
  function attempt(root, explicit) {
    const s = root._pvs;
    if (!s || !s.video.getAttribute('src') || document.hidden || (!explicit && reduced.matches)) return;
    const promise = s.video.play();
    if (promise && promise.catch) promise.catch(error => {
      if (error.name === 'AbortError') return;
      message(root, error.name === 'NotAllowedError' ? 'Automatic playback is unavailable. Press Play to watch.' : 'This video could not play. Try another browser or check the media file.');
    });
  }
  function mask(c) {
    if (!c.enabled) return ['none', '0'];
    const n = bound(c.amount, 0, 50, 12);
    switch (c.shape) {
      case 'rounded': return ['none', n + '%'];
      case 'circle': return ['ellipse(50% 50% at 50% 50%)', '0'];
      case 'arch': return ['none', '50% 50% 0 0'];
      case 'slant': return [`polygon(${n}% 0,100% 0,${100-n}% 100%,0 100%)`, '0'];
      case 'diamond': return ['polygon(50% 0,100% 50%,50% 100%,0 50%)', '0'];
      case 'hexagon': return ['polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)', '0'];
      case 'blob': return ['none', `${35+n/4}% ${55-n/4}% 45% 60% / 55% 40% 60% 45%`];
      default: return ['none', '0'];
    }
  }
  function create(root) {
    root.classList.add('pvs-root'); root.replaceChildren();
    const frame = el('div','pvs-frame'), media = el('div','pvs-media'), video = el('video','pvs-video');
    video.playsInline = true; video.preload = 'metadata';
    const tint = el('div','pvs-tint'); tint.setAttribute('aria-hidden','true');
    media.append(video,tint);
    const overlay = el('div','pvs-overlay'), title = el('h2','pvs-title'), description = el('p','pvs-description'), cta = el('a','pvs-cta');
    overlay.append(title,description,cta); frame.append(media,overlay);
    const controls = el('div','pvs-controls'), play = el('button','pvs-play','Play'), mute = el('button','pvs-mute','Unmute');
    play.type = mute.type = 'button'; play.addEventListener('click',()=>toggle(root));
    mute.addEventListener('click',()=>{video.muted=!video.muted; sync();});
    const seek=el('input','pvs-seek'); seek.type='range';seek.min='0';seek.max='1000';seek.value='0';seek.step='1';seek.setAttribute('aria-label','Video position');
    seek.addEventListener('input',()=>{if(Number.isFinite(video.duration)&&video.duration>0)video.currentTime=video.duration*Number(seek.value)/1000;});
    const time=el('span','pvs-time','0:00');
    const error=el('p','pvs-error'); error.setAttribute('role','status');error.setAttribute('aria-live','polite');error.hidden=true;
    controls.append(play,mute,seek,time); root.append(frame,controls,error);
    const s = root._pvs={frame,media,video,tint,overlay,title,description,cta,controls,play,mute,seek,time,error,config:null,options:{},visible:false,autoStarted:false};
    const sync=()=>{
      play.textContent=video.paused?'Play':'Pause';play.setAttribute('aria-label',video.paused?'Play video':'Pause video');
      mute.textContent=video.muted?'Unmute':'Mute';mute.setAttribute('aria-label',video.muted?'Unmute video':'Mute video');
    };
    video.addEventListener('play',()=>{sync();message(root,'');}); video.addEventListener('pause',sync);video.addEventListener('ended',sync);video.addEventListener('volumechange',sync);
    video.addEventListener('timeupdate',()=>{
      if(!seek.matches(':active')&&Number.isFinite(video.duration)&&video.duration>0)seek.value=String(Math.round(video.currentTime/video.duration*1000));
      const t=Math.floor(video.currentTime||0);time.textContent=Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
    });
    video.addEventListener('error',()=>message(root,'Unable to load this video. Check the Media Library file and its browser-compatible format.'));
    video.addEventListener('loadedmetadata',()=>{message(root,'');maybeAuto(root);});
    frame.addEventListener('pointerenter',e=>{if(!s.options.editing&&s.config&&e.pointerType==='mouse'&&s.config.playback.hover)attempt(root,true);});
    frame.addEventListener('pointerleave',e=>{if(!s.options.editing&&s.config&&e.pointerType==='mouse'&&s.config.playback.hover)video.pause();});
    frame.addEventListener('click',e=>{if(!s.options.editing&&s.config&&s.config.playback.hover&&!e.target.closest('a,button,input'))toggle(root);});
    frame.addEventListener('keydown',e=>{if(!s.options.editing&&e.target===frame&&['Enter',' '].includes(e.key)){e.preventDefault();toggle(root);}});
    cta.addEventListener('click',e=>{if(s.options.editing)e.preventDefault();});
    roots.add(root); observer.observe(root);return s;
  }
  function maybeAuto(root) {
    const s=root._pvs;
    if(s&&!s.options.editing&&s.config&&s.config.enabled&&s.config.playback.autoplay&&!s.config.playback.hover&&s.visible&&!s.autoStarted&&!document.hidden&&!reduced.matches){s.autoStarted=true;attempt(root,false);}
  }
  const observer = new IntersectionObserver(entries=>entries.forEach(entry=>{
    const s=entry.target._pvs;if(!s)return;s.visible=entry.isIntersecting;
    if(!entry.isIntersecting&&s.config&&s.config.playback.pauseOffscreen)s.video.pause();
    else if(entry.isIntersecting&&s.config)maybeAuto(entry.target);
  }),{threshold:0.05});
  function apply(root, config, viewport) {
    const s=root._pvs;if(!s)return;
    if(!config||typeof config!=='object')return;
    s.config=config;if(viewport)s.options.viewport=viewport;
    const c=config,f=frameConfig(c,s.options.viewport), x=c.framing?bound(f.x,0,100,50):50,y=c.framing?bound(f.y,0,100,50):50,z=c.framing?bound(f.zoom,100,250,100):100;
    root.hidden=!s.options.editing&&!c.enabled;
    if(root.hidden)s.video.pause();
    s.frame.style.width=bound(f.width,20,100,100)+'%';s.frame.style.aspectRatio=String(bound(f.ratio,.5,3,16/9));
    s.video.style.objectFit=c.fit==='contain'?'contain':'cover';
    s.video.style.objectPosition=x+'% '+y+'%';s.video.style.transformOrigin=x+'% '+y+'%';s.video.style.transform='scale('+(z/100)+')';
    const fx=c.effects;
    s.video.style.filter=fx.enabled?`brightness(${bound(fx.brightness,0,200,100)}%) contrast(${bound(fx.contrast,0,200,100)}%) saturate(${bound(fx.saturation,0,200,100)}%) blur(${bound(fx.blur,0,15,0)}px) grayscale(${bound(fx.grayscale,0,100,0)}%)`:'none';
    const [clip,radius]=mask(c.mask);s.media.style.clipPath=clip;s.media.style.borderRadius=radius;
    s.media.style.border=c.border.enabled?`${bound(c.border.width,0,12,2)}px solid ${color(c.border.color)}`:'none';
    if(!c.mask.enabled&&c.border.enabled)s.media.style.borderRadius=bound(c.border.radius,0,100,12)+'px';
    s.frame.style.filter=c.shadow.enabled?`drop-shadow(0 8px ${bound(c.shadow.amount,0,60,25)}px rgba(0,0,0,.3))`:'none';
    s.tint.hidden=!c.tint.enabled;s.tint.style.backgroundColor=color(c.tint.color);s.tint.style.opacity=String(bound(c.tint.opacity,0,100,35)/100);
    const t=c.text;s.overlay.hidden=!t.enabled;s.overlay.style.left=bound(t.x,0,100,10)+'%';s.overlay.style.top=bound(t.y,0,100,65)+'%';
    s.overlay.style.transform=`translate(-${bound(t.x,0,100,10)}%,-${bound(t.y,0,100,65)}%)`;
    s.overlay.style.fontSize=bound(t.size,12,80,32)+'px';s.overlay.style.color=color(t.color);s.overlay.style.textAlign=['left','center','right'].includes(t.align)?t.align:'left';
    s.overlay.classList.toggle('pvs-text-background',!!t.background);
    s.title.textContent=t.title;s.title.hidden=!t.title;s.description.textContent=t.description;s.description.hidden=!t.description;
    const link=safeUrl(t.ctaUrl);s.cta.textContent=t.ctaLabel;s.cta.hidden=!t.ctaEnabled||!link||!t.ctaLabel;
    if(link)s.cta.setAttribute('href',link);else s.cta.removeAttribute('href');
    s.video.loop=!!c.playback.loop;
    if(s.configuredMuted!==!!c.playback.muted){s.video.muted=!!c.playback.muted;s.configuredMuted=!!c.playback.muted;}
    // Autoplay is attempted explicitly only when visible; never depend on native autoplay.
    s.video.autoplay=false;
    s.mute.hidden=s.seek.hidden=s.time.hidden=!c.playback.controls;
    s.frame.tabIndex=!s.options.editing&&c.playback.hover?0:-1;
    if(!s.options.editing&&c.playback.hover)s.frame.setAttribute('aria-label','Video: hover to play, or press Enter or Space to toggle playback');else s.frame.removeAttribute('aria-label');
  }
  function render(root, config, media, options) {
    const s=root._pvs||create(root);s.options=Object.assign({editing:false,viewport:null},options||{});
    apply(root,config,s.options.viewport);
    const source=media&&media.video&&safeUrl(media.video.url)||'';
    const poster=media&&media.poster&&safeUrl(media.poster.url)||'';
    if(s.video.getAttribute('src')!==source){s.video.pause();s.autoStarted=false;if(source)s.video.src=source;else s.video.removeAttribute('src');s.video.load();}
    if(poster)s.video.poster=poster;else s.video.removeAttribute('poster');
    if(!source)message(root,'Choose a video from the Media Library to preview this design.');
    else if(s.error.textContent.startsWith('Choose a video'))message(root,'');
    return root;
  }
  function discover(node) {
    if(node.nodeType!==1&&node.nodeType!==9)return;
    const candidates=[];if(node.matches&&node.matches('[data-pvs]'))candidates.push(node);
    node.querySelectorAll('[data-pvs]').forEach(n=>candidates.push(n));
    candidates.forEach(root=>{if(root._pvs)return;try{const data=JSON.parse(root.dataset.pvs);render(root,data.config,data.media);root.dataset.pvsReady='true';}catch{root.textContent='This video design could not be loaded.';}});
  }
  new MutationObserver(records=>{
    records.forEach(record=>record.addedNodes.forEach(discover));
    roots.forEach(root=>{if(!root.isConnected){root._pvs.video.pause();observer.unobserve(root);roots.delete(root);}});
  }).observe(document.documentElement,{childList:true,subtree:true});
  let resize;addEventListener('resize',()=>{cancelAnimationFrame(resize);resize=requestAnimationFrame(()=>roots.forEach(root=>{if(!root._pvs.options.editing)apply(root,root._pvs.config);}));});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)roots.forEach(root=>root._pvs.video.pause());});
  reduced.addEventListener('change',()=>{if(reduced.matches)roots.forEach(root=>root._pvs.video.pause());});
  window.PVS={render,apply,frameConfig};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>discover(document));else discover(document);
})();
