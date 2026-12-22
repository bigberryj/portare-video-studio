# Verification record — 0.1.0 (2026-12-21)

**Later staging verification:** 0.1.1 is installed and actual Brizy editor/public playback has now been exercised. See [staging-install.md](staging-install.md). The record below is the earlier disposable-local test history, not the current deployment boundary.

## Where it was tested

An **isolated, disposable** WordPress install on this workstation — not Portare.

| Component | Version / detail |
|---|---|
| WordPress | 7.0.4, default theme `twentytwentyfive`, installed fresh |
| PHP | 8.3.33 (`wordpress:7.0-php8.3-apache` container `pvs-qa-web`) |
| Database | MariaDB 11.4.12, dedicated empty container `pvs-qa-db` |
| Server | Loopback only, `http://127.0.0.1:18872` |
| Browser | Headless Chromium 158 (`/usr/sbin/chromium`) driven by Playwright 1.58.2 |
| Local tooling | Node v26.13.1, PHP 8.5.13 CLI |

QA helper scripts refuse to run against any site whose `siteurl` is not the loopback QA address. The fixture uses a generated H.264/yuv420p MP4 (960×540, 12 s) and its poster frame — synthetic test pattern, not Portare media. No Portare staging or production database, files, plugins or pages were read or written.

## Automated results

| Suite | Command | Result |
|---|---|---|
| Config allowlist and bounds | `php tests/run-tests.php` | **PASS 43 assertions** |
| Real WordPress REST, storage, permissions | `wp eval-file tests/wp-integration.php` | **PASS 25 assertions** |
| Real WordPress admin screen wiring | `wp eval-file tests/wp-admin-screen.php` | **PASS 18 assertions** |
| Public player in Chromium | `node tests/browser-public.cjs` | **PASS 44 checks, 0 page exceptions** |
| Editor end-to-end in Chromium | `node tests/browser-admin.cjs` | **PASS 28 checks, 0 page exceptions** — run with pretty permalinks, then again with plain permalinks (`?rest_route=`) |
| Dependency audit | `npm audit --audit-level=high` | 0 vulnerabilities (single dev dependency, `playwright-core`; no runtime Node dependencies) |

### What the public player run actually did

Desktop (1440 px) and phone (390 px) viewports on a WordPress page holding two shortcode placements of the fixture design: both mount independently; nothing plays unsolicited; pressing Play advances real playback time on that instance only; pausing freezes it; the seek slider changes `currentTime`; all eight mask shapes apply to `.pvs-media` while `.pvs-overlay` keeps `clip-path: none`; effects, responsive framing and fit `cover` apply; a title containing markup renders as text and a `javascript:` CTA stays hidden; hiding the extended controls keeps Play; no horizontal overflow; scrolling the video off-screen pauses it. Then: reduced-motion context blocks autoplay but still allows an explicit Play; a missing media file shows the visible error; hover-to-play starts on frame enter and pauses on leave; `loop` sets `video.loop`; a payload with autoplay enabled starts muted playback when visible.

### What the editor run actually did

Against the real WordPress admin as a logged-in administrator, using the real WordPress Media Library modal:

1. Opened the editor; confirmed no `input[type=number]` anywhere and that the only text inputs are design name, heading, supporting text, CTA label, CTA link and the read-only shortcode field.
2. Created a new design, picked the MP4 and a poster through Media Library → "Use this media"; confirmed metadata loaded, preview stayed paused, and the filename showed.
3. Cancelled a poster selection; confirmed the notice and that nothing changed.
4. Enabled the mask; confirmed it clips `.pvs-media` and not `.pvs-overlay`; switched shapes; drove the mask-amount slider by keyboard.
5. Enabled effects, set grayscale with the keyboard, turned effects off (filter `none`), on again — value retained.
6. Aspect-ratio thumbnails; zoom slider via Home/End/arrow keys; dragged the resize handle and used arrow keys on it; dragged the focal point on the video and clicked to place it; moved the focal point with its sliders.
7. Mobile tab: confirmed it inherits desktop framing, enabled the mobile override, set 3:4, dragged the mobile focal point, returned to desktop and confirmed desktop framing was untouched.
8. Text overlay: typed heading/supporting text, set colour and size visually, dragged the overlay, nudged it with the arrow-key pad; CTA label/link; an unsafe `javascript:` link was visibly flagged and blocked the save; a root-relative link rendered on the preview.
9. Playback controls switch: hid the seek/mute row while Play stayed available; restored.
10. Saved as Published; read the design back over REST and compared every configured value; reloaded the page and confirmed the editor restored appearance, controls and shortcode from WordPress.
11. Duplicated the design; confirmed an independent draft with its own shortcode.
12. Validation: publishing with no video and saving with an empty name both produced visible errors and created nothing.
13. Public output: created a QA page containing the published shortcode and the duplicate's shortcode; loaded it anonymously — exactly one presentation rendered (the draft emitted nothing), with the saved mask, grayscale, heading, CTA link and zoom; pressed Play and confirmed playback time advanced; at 390 px the mobile override (3:4 and its own focal point) applied with no horizontal overflow.
14. Signed in as a subscriber: the editor is denied and no editor markup is served.
15. Narrow admin at 1024 px: no horizontal overflow.

Screenshots were captured and inspected for the editor at 1440 px and 1024 px and for the public page at desktop and phone widths.

### Known, observed behaviour

- After closing the WordPress Media Library modal, WordPress leaves a hidden, zero-size `.media-modal` wrapper element in the DOM. This is WordPress core behaviour: it was reproduced identically with the plugin's own cleanup call removed. The visible modal is removed and the editor stays interactive; the test selects `.media-modal:visible`.

## Not verified — do not assume

- **Placement inside the Brizy editor or a real Brizy page.** Brizy was not installed in the QA site; the public check used a standard WordPress page. Brizy integration relies on its Shortcode element rendering `[portare_video id="N"]`.
- **Portare staging or production installation.** No staging upload, activation or content change was performed; that remains a separate step.
- WordPress older than 7.0.4 (the plugin declares 6.6+), PHP 8.0–8.2 (declared 8.0+, tested on 8.3.33), or themes other than `twentytwentyfive`.
- Video formats other than H.264/yuv420p MP4; WebM/Ogg and AVIF poster are accepted by the allowlist but not exercised.
- Physical touch devices, real screen readers, Safari/Firefox, and very large video files.
- Concurrent editing of one design by two administrators.
- **A separate reviewer's code review.** An independent review was dispatched to a subagent, but that provider was rate-limited and returned nothing; the spec and security review was therefore carried out by the implementing agent and the suites above.

## Re-running the QA suites (local, disposable)

The QA site was created for this verification and is **not** Portare:

```bash
sudo docker start pvs-qa-db pvs-qa-web          # containers kept between runs
# (first time) install WordPress + import an MP4/PNG into the Media Library, then activate the plugin

# private fixture: session cookies + media IDs, written to a 0600 file outside the repo
sudo docker exec -e PVS_QA=1 pvs-qa-web php /usr/local/bin/wp eval-file \
  /var/www/html/wp-content/plugins/portare-video-studio/tests/qa-fixture.php \
  --allow-root --path=/var/www/html > ~/.pvs-qa-fixture.json && chmod 600 ~/.pvs-qa-fixture.json

cd portare-video-studio
php tests/run-tests.php
sudo docker exec -e PVS_QA=1 pvs-qa-web php /usr/local/bin/wp eval-file /var/www/html/wp-content/plugins/portare-video-studio/tests/wp-integration.php --allow-root --path=/var/www/html
sudo docker exec -e PVS_QA=1 pvs-qa-web php /usr/local/bin/wp eval-file /var/www/html/wp-content/plugins/portare-video-studio/tests/wp-admin-screen.php --allow-root --path=/var/www/html
npm install
PVS_QA_FIXTURE=~/.pvs-qa-fixture.json node tests/browser-public.cjs
PVS_QA_FIXTURE=~/.pvs-qa-fixture.json node tests/browser-admin.cjs   # prints created design IDs; delete them with wp post delete ID --force
```

The containers were stopped after verification. QA session cookies expire after two hours; re-run the fixture to refresh them.

## QA fixtures

`tests/qa-fixture.php`, `tests/wp-integration.php` and `tests/wp-admin-screen.php` are guarded to the loopback QA site and its `pvs-qa-*` users. `tests/browser-admin.cjs` creates temporary designs and one temporary page, deletes the page itself, and writes the created design IDs to its evidence JSON for cleanup with `wp post delete … --force`.
