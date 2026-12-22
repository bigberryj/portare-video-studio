# Database & storage choice

- Database: the existing WordPress database (MySQL/MariaDB).
- Data API: WordPress posts/post-meta APIs, not an additional ORM.
- Reason: designs are small reusable content objects referencing existing attachments; a second database or custom table would add operational cost without benefit.
- No new service, credential or external account is required. The local QA MariaDB is disposable and separate from Portare.
