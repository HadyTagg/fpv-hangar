CREATE TABLE `hangar_restores` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`digest` text NOT NULL,
	`revision` integer NOT NULL,
	`recovery_id` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `hangars` ADD `object_key` text;--> statement-breakpoint
ALTER TABLE `hangars` ADD `preserve_data` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `hangar_revisions` ADD `object_key` text;--> statement-breakpoint
ALTER TABLE `hangar_revisions` ADD `kind` text;--> statement-breakpoint
ALTER TABLE `hangar_revisions` ADD `summary` text;