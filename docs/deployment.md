# Installation and rollback

**Installed on Portare staging: 0.1.1.** See [staging-install.md](staging-install.md) for actual installed verification, backup, cleanup, known Brizy baseline and rollback. The sections below describe the general workflow.

Build runtime ZIP with `python3 tools/package.py`. Upload the resulting ZIP through WordPress Plugins → Add New → Upload Plugin, or install the release through the site's approved deployment workflow. GitHub is the source/review record; 0.1.0 does not implement unattended updates or an auto-updater.

Requirements: WordPress 6.6+, PHP 8.0+, modern browser, supported Media Library video. No Node/Composer/database service is required at runtime. Do not deploy source tests/development dependencies to a public plugin directory.

Activate, then open **Video Studio**. Create a named design, choose a video, adjust in preview, and save as Published. Copy its shortcode into a WordPress Shortcode block or Brizy Shortcode element. Verify the actual published page at desktop/phone widths before replacing anything existing. Existing native video widgets are deliberately unaffected.

Business production is a separate approval gate. No production content, plugin list or database changes are part of local development. See `verification.md` for actual environments exercised; do not confuse a local WordPress pass with a Portare staging deployment.

Rollback: deactivate only Portare Video Studio; no schema/content restore is needed. Saved designs/media remain. Remove the explicit shortcode from a page if you no longer want its placement. Existing Brizy content is never rewritten by activation/deactivation.

Future slice: freeform mask point editing, timeline playback ranges, cover-frame capture, advanced entrance animation, richer preset library and captions UI. These are not promised working controls in 0.1.0.
