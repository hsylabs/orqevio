ALTER TABLE `api_tokens` ADD `project_ids` text;--> statement-breakpoint
ALTER TABLE `api_tokens` ADD `create_projects` integer;--> statement-breakpoint
ALTER TABLE `oauth_codes` ADD `project_ids` text;--> statement-breakpoint
ALTER TABLE `oauth_codes` ADD `create_projects` integer;