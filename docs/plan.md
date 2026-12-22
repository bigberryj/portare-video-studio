# Portare Video Studio — first vertical slice

Approved: dedicated WordPress visual editor; reusable Media Library video designs; Brizy placement using generated shortcode. Production is not in scope. No existing authored Brizy content changes.

## Acceptance
- Admin-only visual design list/new/edit/duplicate/save/reload with WordPress Media Library video/image pickers.
- Visual-only presentation controls: draggable/resizable preview frame, aspect presets, drag framing, clickable focal point, zoom sliders, phone/tablet/desktop overrides, mask thumbnail choices, effects sliders and independent enable flags retaining values.
- Editable heading, supporting text and optional CTA positioned by dragging; colour/opacity/size visual controls; accessible keyboard alternatives.
- Shared renderer between preview/public: cover cropping without distortion, contain optional, masks only media, independent text and accessible playback controls. Multiple independent instances, visible media errors, offscreen/tab pause, reduced motion/autoplay fallback.
- Save immutable references to Media Library IDs; published designs only in anonymous shortcode; nonces/capabilities; allowlist bounded config; no arbitrary CSS/HTML/SVG/remote media URLs.
- Unit/security tests plus real Chromium integration test; package and GitHub feature-branch PR before completion.

## Later slice (not silently counted as delivered)
Freeform mask point editor; timeline trim handles; cover-frame image capture; advanced entrance animations; preset library beyond shape/ratio choices. Uploaded poster image and design duplication are in first slice.

## Architecture and interface contract
Backend parent owns portare-video-studio.php, includes/*, assets/player.js, assets/player.css, tests/*, docs/* and packaging. Admin implementer owns ONLY assets/admin.js and assets/admin.css. Do not commit or deploy from a child.

Admin mount is #pvs-admin. window.PVS_ADMIN = {restUrl: '/wp-json/pvs/v1/', nonce: '...', version:'0.1.0', defaults: <config>}. REST GET designs returns [{id,title,status,config,media:{video:{id,url,type,title},poster:{id,url}|null},shortcode}]. GET designs/{id} same item. POST designs body {title,status:'draft'|'publish',config}; update via POST designs/{id}. Save response same item. Server validation returns visible errors. No delete in first slice. WordPress wp.media is enqueued; admin.js depends on player.js.

window.PVS.render(root,config,media,{editing:false,viewport:null}) updates a stable DOM subtree with .pvs-frame, .pvs-media (mask applies here), .pvs-video, .pvs-overlay (text position, no mask), .pvs-title, .pvs-description, .pvs-cta, .pvs-controls, .pvs-error. Frame ratio/width responsive. Root is renderer-owned, outside controls are admin-owned. render does not bind editing gestures; admin can bind after render. Existing stable elements are reused. Public update hook exported as window.PVS.apply(root,config,viewport). Frame fills root width; config desktop.width is percent of available preview width, desktop.height is aspect denominator with ratio stored as numeric width/height. Read-only values permitted; no input[type=number] or presentation-value text fields. Title/content/link destinations may be text inputs.

Config exact schema:
{
 videoId:0, posterId:0, enabled:true,
 desktop:{width:100,ratio:1.777778,x:50,y:50,zoom:100},
 tablet:{override:false,width:100,ratio:1.777778,x:50,y:50,zoom:100},
 mobile:{override:false,width:100,ratio:1.777778,x:50,y:50,zoom:100},
 fit:'cover', framing:true,
 mask:{enabled:false,shape:'rounded',amount:12},
 effects:{enabled:false,brightness:100,contrast:100,saturation:100,blur:0,grayscale:0},
 tint:{enabled:false,color:'#000000',opacity:35},
 border:{enabled:false,color:'#c5a46a',width:2,radius:12},
 shadow:{enabled:false,amount:25},
 text:{enabled:false,title:'',description:'',x:10,y:65,size:32,color:'#ffffff',align:'left',background:true,ctaEnabled:false,ctaLabel:'Learn more',ctaUrl:''},
 playback:{autoplay:false,loop:false,muted:true,controls:true,hover:false,pauseOffscreen:true}
}
Bounds: width 20..100; ratio .5..3; x/y 0..100; zoom 100..250; mask amount 0..50; shape rectangle|rounded|circle|arch|slant|diamond|hexagon|blob. brightness/contrast/saturation 0..200, blur 0..15, grayscale 0..100, opacity 0..100, border width 0..12/radius 0..100, shadow 0..60, text size 12..80. Text max title 200/description 1000/CTA label 80, URL only http(s) or root-relative, no protocol-relative. Mobile <=600 tablet <=1024; fallback desktop. Master enabled false hides public only; preview remains visible with editing true.

## Execution
1. Source/contract and isolated branch.
2. Visual editor child in parallel with parent storage/rendering.
3. PHP tests plus authenticated disposable local WordPress/browser save/load/media/shortcode checks when feasible; inspect screenshots.
4. Independent spec then quality review; fix and rerun tests.
5. Docs reflect only actual checks; package runtime files; commit/push/read back PR. Staging installation is a separate gate if authentication/environment discovery blocks.
