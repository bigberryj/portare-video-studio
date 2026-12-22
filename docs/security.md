# Security and privacy

- Editing routes and admin screen require `manage_options`; cookie-authenticated REST writes rely on WordPress nonce validation. No nopriv/AJAX write path.
- Design IDs must resolve to `pvs_design`, never arbitrary pages, products, attachments or templates.
- Video/poster references resolve through WordPress attachments. Supported video MIME types: MP4, WebM, Ogg. Supported poster types: JPEG, PNG, WebP, AVIF, GIF. The plugin does not relax WordPress upload validation.
- Stored settings are reconstructed from an allowlist; numeric values are finite/bounded, booleans strict, colours six-digit hex, mask shapes fixed. No arbitrary CSS, HTML, scripts or SVG uploads.
- Heading/body/link-label text is plain text. Server output uses escaped JSON attributes; renderer uses textContent, not authored innerHTML. CTA URLs allow http(s) and root-relative paths, reject protocol-relative, credentials, backslashes and control/whitespace characters.
- Config never contains credentials. No telemetry, third-party APIs, paid generation, media uploads to external providers, or additional public services.
- Draft designs are not publicly rendered. Media Library files are normally public assets; a draft design is not private video hosting or an access-control mechanism.
- Disabling features retains values. Deactivation preserves designs and shared attachments. No automatic data destruction.
- The source checkout/test harness is not the install package. Runtime ZIP excludes tests, synthetic QA media, node_modules, private session material, .git and local evidence.

Limitations: editing is administrator-only; last save wins if two administrators edit the same design simultaneously. Lists are capped at 200 designs. Server-side transcoding/file-size reduction and authenticated video delivery are not provided.
