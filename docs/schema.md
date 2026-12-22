# Storage schema — 0.1.0

No custom SQL tables. WordPress is the storage engine; no separate database or ORM is required.

```mermaid
erDiagram
    POSTS_DESIGN ||--|| POSTMETA_CONFIG : stores
    POSTS_DESIGN }o--|| POSTS_ATTACHMENT_VIDEO : references
    POSTS_DESIGN }o--o| POSTS_ATTACHMENT_POSTER : references
```

## WordPress `posts` (actual site prefix applies)
Plugin-owned rows have `post_type=pvs_design`, `post_status=draft|publish`, a plain-text `post_title`, and standard WordPress ID, author and timestamps. No public archive, permalink, public REST post type or automatic placement. Normal pages/products/templates are not modified.

## WordPress `postmeta`
`_pvs_config` is a single serialized, allowlisted array on each design. See `includes/config.php` for canonical defaults and bounds.

| Group | Stored fields |
|---|---|
| Identity | `videoId`, `posterId` (attachment IDs), `enabled` |
| Framing | `fit`, `framing`; desktop/tablet/mobile `width`, `ratio`, `x`, `y`, `zoom`; tablet/mobile `override` |
| Mask | `enabled`, allowlisted `shape`, `amount` |
| Effects | `enabled`, `brightness`, `contrast`, `saturation`, `blur`, `grayscale` |
| Tint | `enabled`, six-digit hex `color`, `opacity` |
| Border | `enabled`, hex `color`, `width`, `radius` |
| Shadow | `enabled`, `amount` |
| Text | `enabled`, plain `title`, multiline `description`, `x`, `y`, `size`, hex `color`, `align`, `background`, `ctaEnabled`, `ctaLabel`, safe `ctaUrl` |
| Playback | `autoplay`, `loop`, `muted`, `controls`, `hover`, `pauseOffscreen` |

WordPress owns all column types/indexes (primary `posts.ID`, `postmeta.meta_id`, existing post/type/status and post/meta indexes); the plugin adds no indexes or foreign keys. Attachment references are logical, not SQL FKs. Changing/removing a design never deletes shared Media Library attachments. A missing source receives a frontend explanation, not a fabricated replacement.

Forward migration: register the private `pvs_design` type; normalize missing config keys with defaults on reads/saves. Existing WordPress tables are unchanged. Reverse: deactivate the plugin; shortcodes stop resolving but rows/meta/media are preserved. No automatic destructive uninstall routine. Permanently removing plugin-owned designs is a separate deliberate maintenance action.
