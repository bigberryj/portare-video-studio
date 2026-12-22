# Portare Video Studio

A visual video designer for WordPress. Pick a video from the Media Library, shape how it looks in a live preview, save it as a named design, and place it on any page with a shortcode — including inside Brizy.

No numeric presentation fields: size, crop, focal point, masks, effects, text position and playback are adjusted visually in the preview.

## Requirements

- WordPress 6.6 or newer
- PHP 8.0 or newer
- A modern browser
- A video in the Media Library (MP4, WebM or Ogg)

No Node, Composer or extra database service is needed at runtime.

## Install

1. Build the runtime package: `python3 tools/package.py`
2. In WordPress, open **Plugins → Add New → Upload Plugin**, choose the ZIP, then activate it.
3. Open **Video Studio** in the admin menu.

Source and releases live in this repository. This release does not install automatic updates.

## Use

1. Open **Video Studio** and choose **New design**.
2. Give it a name, then pick a video (and optionally a poster image) with the Media Library picker.
3. Adjust it in the live preview:
   - **Size** — drag the frame, or choose an aspect preset. Width is a percentage of the space the video is placed in.
   - **Crop and focal point** — drag the video inside its frame, click the subject to set the focal point, and zoom with the slider. The video is cropped to fill without stretching. Switch to *Show whole video* when nothing may be cropped away.
   - **Phone and tablet** — preview each device. They inherit the desktop framing until you turn on an override.
   - **Mask** — choose a shape thumbnail. The mask clips the video only; text and playback controls stay outside it.
   - **Effects, tint, border, shadow** — turn each on independently and adjust with sliders and colour pickers. Turning a feature off keeps its settings.
   - **Text** — add a heading, supporting text and an optional link button. Drag to position, use the size slider, and choose alignment with buttons.
   - **Playback** — autoplay, loop, mute, controls, hover-to-play and pause-when-offscreen are switches.
4. **Save** as Draft while you work, or Published when it is ready. Only published designs appear on the site.
5. Copy the generated shortcode and paste it into a WordPress Shortcode block or a Brizy Shortcode element.

Every placement of one design shows the same saved look. Use **Duplicate** to make an independent variation. Editing a design changes every page that places it.

## Brizy note

The plugin does not replace Brizy's own video elements and never rewrites Brizy content. Placement is through Brizy's Shortcode element. Because the video sizes itself to the container it is placed in, check the real published page at desktop and phone widths after placing it.

## Behaviour worth knowing

- Autoplay is attempted only when the video is visible and the browser allows it. Browsers block sound-on autoplay, so automatic playback is muted by default and a Play button is always available.
- Visitors with reduced-motion settings get no automatic playback; they can still press Play.
- Videos pause when scrolled out of view or when the tab is hidden.
- A video that fails to load shows a visible message instead of a blank box.
- Media Library files are ordinary public assets. A draft design is not private video hosting.

## Rollback

Deactivate the plugin. Saved designs and Media Library files are kept; nothing else on the site is changed. Remove the shortcode from a page if you no longer want that placement.

## Development

- `npm test` — configuration/security assertions and JavaScript syntax checks (needs only PHP and Node).
- `docs/architecture.md`, `docs/schema.md`, `docs/api.md`, `docs/security.md` — design, storage, endpoints and threat notes.
- `docs/verification.md` — what was actually exercised, and in which environment, plus what was **not** verified.
- `docs/plan.md` — agreed first-slice contract and the scope explicitly deferred to a later slice.
- `tests/` — offline config tests, disposable-WordPress integration tests and two Chromium flows (public player and full editor). Browser tests need `playwright-core` and a Chromium binary; the QA PHP helpers refuse to run against anything except the loopback QA site.

## License

MIT — see `LICENSE`.
