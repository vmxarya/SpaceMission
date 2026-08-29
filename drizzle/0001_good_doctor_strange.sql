CREATE TABLE `gameStates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`state` json NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `gameStates_id` PRIMARY KEY(`id`),
	CONSTRAINT `gameStates_userId_unique` UNIQUE(`userId`)
);
