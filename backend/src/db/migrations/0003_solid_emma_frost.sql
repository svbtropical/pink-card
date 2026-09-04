CREATE TABLE `account_deletions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`deleted_user_id` integer NOT NULL,
	`display_name` text NOT NULL,
	`email` text NOT NULL,
	`method` text NOT NULL,
	`reason` text NOT NULL,
	`deleted_by` integer NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`deleted_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
