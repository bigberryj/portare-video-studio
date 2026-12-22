# Editor API and shortcode

Namespace `pvs/v1`. Generate URLs with `rest_url()`; plain-permalink WordPress may use `?rest_route=` instead of `/wp-json/`.

Every endpoint requires a logged-in administrator with `manage_options`. Browser requests use WordPress cookie auth plus `X-WP-Nonce` (`wp_rest`). WordPress rejects unauthenticated/unauthorized or nonce-invalid requests. No public editing endpoint.

| Method | Path | Result |
|---|---|---|
| GET | `/designs` | Most recently modified 200 draft/published designs, array |
| GET | `/designs/{id}` | One plugin-owned design or 404 |
| POST | `/designs` | Create from `{title,status,config}` |
| POST | `/designs/{id}` | Replace settings/title/status on a plugin-owned design |

Response: `{id,title,status,config,media:{video,poster},shortcode}`. Resolved media are `{id,url,type,title}` or null. Status is `draft` or `publish`. A publish requires a supported video attachment; a draft can have no source. Unsupported IDs/media and invalid nonblank CTA URLs fail visibly. Config keys/ranges are allowlisted by `PVS_Config`. No delete endpoint in this release. The editor verifies a Save through a separate GET.

Public shortcode: `[portare_video id="123"]`. Invalid IDs, other post types, drafts and disabled designs emit nothing. No appearance parameters: use the visual editor. Each placed instance has its own playback state; changing the saved design changes every placement. Duplicate for an independent design.

Assets are registered on init and enqueued when the plugin renders, plus the admin editor's own assets. Since 0.1.1, the shared player is also pre-enqueued in an authenticated administrator's valid editable Brizy iframe: Brizy can insert shortcode HTML after that iframe's footer has already printed, too late to enqueue scripts through the shortcode alone. Late shortcode rendering prints the player stylesheet when `wp_head` has already run. A narrow child-list observer mounts newly inserted shortcode roots without touching Brizy-authored data.
