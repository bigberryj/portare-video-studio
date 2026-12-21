# Architecture

A standalone WordPress plugin, independent of WooCommerce and Brizy's internal editor API.

1. A dedicated Video Studio admin screen uses the real WordPress Media Library picker.
2. A private WordPress REST API stores named designs as private-type posts + one config meta record.
3. Shared `assets/player.js`/`player.css` render both the live editor preview and public shortcode, reducing preview/public drift.
4. The admin editor owns only its controls and editing gestures; the shared renderer owns its stable media/text subtree.
5. Shortcodes mount independently on arbitrary WordPress pages. Brizy placement is through its Shortcode element, not a replacement for native Brizy video elements.

Masks apply to the media layer only; text and controls are separate. Presentation changes never rewrite the source video. Width is a percentage of the placement container; aspect ratio controls height. Phone/tablet use desktop framing unless an explicit override is enabled. Browser UI offers ranges, shape/ratio buttons and drag gestures, not numeric presentation fields.

Frontend observers are limited to video root discovery and visibility. Playback time/seek are native HTML video APIs. Autoplay is attempted only when visible and permitted; reduced motion suppresses automatic starts; users retain a play/pause action even when extended controls are hidden. Tab hiding and offscreen behavior pause media. No WordPress page-builder data is mutated.
