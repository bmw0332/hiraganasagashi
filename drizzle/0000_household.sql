CREATE TABLE `households` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	`notebook` text NOT NULL,
	`medal_count` integer GENERATED ALWAYS AS (json_array_length(notebook, '$.awards')) VIRTUAL,
	CONSTRAINT "one_family" CHECK("households"."id" = 'family'),
	CONSTRAINT "valid_revision" CHECK("households"."revision" >= 0),
	CONSTRAINT "valid_notebook" CHECK(json_valid("households"."notebook"))
);
--> statement-breakpoint
CREATE TABLE `login_limits` (
	`bucket` text PRIMARY KEY NOT NULL,
	`misses` integer NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `limits_expiry` ON `login_limits` (`expires_at`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `sessions_expiry` ON `sessions` (`expires_at`);