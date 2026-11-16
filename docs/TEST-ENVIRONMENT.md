# FPV Hangar test environment

This repository is the independent private test site appgprj_6afb797e219481919fb14ec72c9f314b. Its database and image storage are independent of the live hangar. No background synchronization is implemented.

To copy personal records: download a Complete backup from the live app, then open Settings in this TEST app and restore that file. Check the preview counts and spending before confirming. Restoring here replaces test records only. CSV exports cannot replace a complete backup. Test records created during development remain local and are not deployed.

Trial changes include item-first purchase entry, received bundle components with unknown individual prices, explicit New/Used stock returns, possible duplicate order checks, linked inventory/purchase detail views, and in-visit drafts. Drafts do not persist through closing/reloading the browser; unsaved changes trigger a browser warning where supported.

Promotion requires explicit user approval. Promote reviewed code changes into the live repository while retaining the live hosting identity, live storage, and current live records. Remove the test banner/title/empty-state instruction from that promotion. Never restore test data over live data as part of a code release. Back up live data before any necessary schema/data migration.

Validation: domain/backup tests, TypeScript, production build, desktop and 412px-wide browser checks. Physical Android keyboard behaviour has not been verified. User data transfer requires a complete backup because the agent could not access the authenticated live state.
