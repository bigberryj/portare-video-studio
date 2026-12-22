# Portare staging installation — Video Studio 0.1.1

Installed on 2026-12-21 local time (2026-12-22 UTC), by explicit operator request. Business production untouched.

## Verified target and package
- Railway project `portare-staging` (`66d5f189-f54a-4c5e-b07a-3c551d4fa44a`), service `liveedge-web` (`918942a8-af38-4efc-a970-5f0164de00a6`). Railway environment is named `production`; the WordPress site reports **staging** and `siteurl=https://portare.up.railway.app`.
- Fresh installation: `portare-video-studio` directory was absent. Initial runtime 0.1.0 installed, then version bumped to **0.1.1** for the observed Brizy iframe preview fix. The 0.1.0 file hashes were checked before overwriting either changed runtime file.
- Final package SHA-256: `7cc0b3ccd01c5871a1dd410a3dde2b22c7f9b00e3b07b9ec50a938577a0aefaa`. All nine installed runtime file hashes match local source; version/status independently read back as 0.1.1 / active.
- No service restart, image deployment, global cache flush, paid API call, dependency update or production access.

## Backup and preservation
Private local evidence/backups: `~/.local/share/portare-backups/20261222T050225Z-video-studio/` (0700; private data files 0600).
- Full compressed SQL backup: 32,538,331 bytes; local/remote SHA-256 `1bcf59d88351d5807c2867dc1acdee7329ce99080ab154369e6912611c704b8a` matched.
- Before/after hashed **8,380 pre-existing posts**, **114,876 non-heartbeat metadata rows**, and the 12 scoped existing plugin/theme/site settings. Immediate post-activation delta: zero authored posts/meta/settings.
- Actual Brizy Update on the QA page unexpectedly also saved shared global block **7965**, including changing its alignment bottom → top. This was not accepted as harmless recompilation: extracted the exact prior rows from the SQL backup, verified their original snapshot hashes and the unchanged live post-save hashes, then restored only those known QA-altered footer rows (post plus four metadata rows). Independently re-read them: all pre-existing post rows and that footer's metadata match the baseline exactly.
- Final state: **zero changed/missing pre-existing post rows**, **zero changed scoped settings**, **zero remaining QA-created posts**. One pre-existing runtime metadata value differs: `brizy_data_version` on Brizy project **8723**, incremented **560 → 561** during Brizy Save. It was retained as the builder's cache/version counter, not silently excluded from evidence.
- Temporary QA design **19286**, temporary page **19287**, its revisions **19288/19290**, and the QA-triggered shared-block revision **19291** were removed by exact ID/type/parent guards. No Media Library files were uploaded, deleted or modified. QA page now returns 404.
- A verified 30-minute session for an existing authorized administrator was created for the isolated browser; only that token was revoked and confirmed absent. No password/account was changed; private cookie file removed. Remote transfer/backup scratch was removed after private local copies were verified.

## Real staging browser verification
**15 checks** on the installed editor/standard shortcode page, then **11 checks** on the actual saved Brizy page / builder reload. Screenshots inspected at desktop and phone widths.
- Chose existing Media Library video **19222** (`selflevelfeet.mp4`) using the real picker, not a mocked selection.
- Set square desktop framing, zoom/focal position, arch mask, saturation, text overlay and 3:4 mobile override through the GUI. Normal Save → independent REST readback → fresh editor reload restored values. No numeric presentation inputs.
- Published a separate temporary page; anonymous API denied editing; actual public playback advanced and paused at desktop/phone widths; saved crop/mask/text and responsive ratio present; no horizontal overflow.
- Opened that QA page with **Edit with Brizy**, added a blank block through the block picker, dragged the real **Shortcode** element from Add Elements, entered `[portare_video id="19286"]` in its CodeMirror field and clicked **Update**. Anonymous fresh page loads rendered `.brz-wp-shortcode .pvs-root`; actual video playback and frozen pause verified at desktop/phone widths. Fresh Brizy editor reload verified the saved placement and live preview.
- Brizy-specific defect reproduced before fix: fresh editor iframe inserted shortcode HTML after its footer, so no Video Studio JS/CSS was loaded and the preview had height zero. 0.1.1 narrowly enqueues the shared assets only for an authenticated administrator's valid editable Brizy iframe request. Re-test: `window.PVS=true`, installed script `?ver=0.1.1`, `data-pvs-ready=true`, nonzero preview height. Added **9 offline scope regression assertions** (Brizy absent, ordinary page, unauthenticated, missing/malformed/noneditable IDs, valid request).
- Public Brizy pages emit the existing exact `e.get is not a function` exception in `brizy-pro/.../preview.pro.min.js?ver=244-wp:1:6044`. Independently reproduced on unchanged **Features** page; no additional public exceptions. A preliminary editor screenshot attempt also emitted `Transition was aborted because of invalid state. ViewTransition opt-in disabled` with no stack; not counted as a public plugin failure or hidden inside the baseline matcher.

## How to use
WordPress Admin → **Video Studio** → **New design**. Pick a Media Library video, frame/style it, save as **Published**, copy its shortcode into a **Brizy Shortcode** element. All QA designs were removed, so the editor starts clean.

Shortcode placement controls the surrounding page layout. Portare's fixed header/unit-converter button can overlay a media block placed under it; use appropriate Brizy section spacing and placement rather than changing global layout. Physical touch devices/Safari/screen readers and other codecs remain unverified.

## Rollback
Deactivate only `portare-video-studio`. Do not restore the full database (it is a recovery backup, not a rollback script). Existing authored pages/templates and shared media remain intact. No merge into main was required; the source remains on PR #1's feature branch.
