CREATE TABLE `bookmark_topics` (
	`bookmark_id` text NOT NULL,
	`topic_id` text NOT NULL,
	FOREIGN KEY (`bookmark_id`) REFERENCES `bookmarks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`topic_id`) REFERENCES `topics`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bookmark_topics_pair_idx` ON `bookmark_topics` (`bookmark_id`,`topic_id`);--> statement-breakpoint
CREATE INDEX `bookmark_topics_topic_idx` ON `bookmark_topics` (`topic_id`);--> statement-breakpoint
CREATE TABLE `bookmarks` (
	`id` text PRIMARY KEY NOT NULL,
	`url` text NOT NULL,
	`canonical_url` text NOT NULL,
	`title` text,
	`source` text DEFAULT 'manual' NOT NULL,
	`raw_text` text,
	`summary` text,
	`status` text DEFAULT 'inbox' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bookmarks_canonical_url_idx` ON `bookmarks` (`canonical_url`);--> statement-breakpoint
CREATE INDEX `bookmarks_status_idx` ON `bookmarks` (`status`);--> statement-breakpoint
CREATE TABLE `review_cards` (
	`id` text PRIMARY KEY NOT NULL,
	`bookmark_id` text NOT NULL,
	`prompt` text NOT NULL,
	`answer` text NOT NULL,
	`enabled` integer DEFAULT false NOT NULL,
	`due_at` integer,
	FOREIGN KEY (`bookmark_id`) REFERENCES `bookmarks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `review_cards_bookmark_idx` ON `review_cards` (`bookmark_id`);--> statement-breakpoint
CREATE INDEX `review_cards_due_idx` ON `review_cards` (`enabled`,`due_at`);--> statement-breakpoint
CREATE TABLE `topics` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `topics_name_unique` ON `topics` (`name`);