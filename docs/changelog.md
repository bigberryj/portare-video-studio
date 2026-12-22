# Changelog

## 0.1.1 — 2026-12-21

- Installed and verified on isolated Portare staging; actual Media Library/save/reload and Brizy Shortcode drag/configure/Update/public-playback workflows, desktop/phone, with exact QA cleanup and preservation checks. See `docs/staging-install.md`.
- Fixed Brizy fresh-editor preview: shortcode HTML arrives after footer script printing, so preload the shared player only inside an authorized editable Brizy iframe. Nine scope regression assertions. No global frontend enqueue.
- Business production remains untouched; feature-branch PR remains open.

## 0.1.0 — 2026-12-21

First vertical slice. Standalone WordPress plugin, independent of Brizy internals.

### Added
- **Video Studio** admin screen (`manage_options`): named designs, New, Duplicate, Reload, Draft/Published status, generated shortcode with copy and manual-select fallback, visible status/error line, unsaved-changes indicator.
- Media Library pickers (WordPress `wp.media`) for video and poster, with cancel, wrong-type and error feedback.
- Visual editor built on a shared renderer used by both the preview and public pages:
  - device tabs (desktop / tablet / mobile) with per-device framing overrides
  - draggable frame resize handle (arrow keys too), aspect-ratio thumbnails, custom-ratio, width and zoom sliders
  - focal point by click or drag on the video, plus keyboard-adjustable focal sliders
  - mask shapes: rectangle, rounded, circle, arch, slant, diamond, hexagon, blob — applied to the media only, never to text or controls
  - effects (brightness, contrast, saturation, blur, grayscale), tint, border and shadow, each with its own enable switch that keeps its values when switched off
  - plain-text heading, supporting text and optional CTA link, positioned by dragging or the arrow-key pad; colour, size, alignment and background controls; unsafe CTA links are flagged and block saving
  - playback switches: autoplay, loop, muted, controls, hover-to-play, pause-when-offscreen
  - master "show on the site" switch that hides the public output while keeping the preview
- Private REST API `pvs/v1/designs` (list, read, create, update) restricted to `manage_options`; works with pretty and plain permalinks.
- `[portare_video id="N"]` shortcode: published, enabled designs only; each placement is an independent player instance; drafts and foreign post IDs render nothing.
- Allowlisted, bounded config sanitiser (`PVS_Config`) — no arbitrary CSS, HTML or SVG is stored; media must be Media Library attachments of allowed MIME types; CTA URLs restricted to http(s) or root-relative.
- Frontend player behaviour: cover-crop without stretching (optional contain), visible media-error message, reduced-motion and autoplay-permission handling, pause off-screen and on tab hide, accessible play/pause, keyboard-operable hover frame.
- Tooling and docs: `tools/package.py` runtime-only ZIP builder, `docs/plan.md`, `architecture.md`, `schema.md`, `database-choice.md`, `api.md`, `security.md`, `deployment.md`, `verification.md`.

### Not in this release
Freeform mask point editor, timeline playback-range handles, cover-frame capture, entrance animations, captions UI, design deletion UI, staging/production installation.
