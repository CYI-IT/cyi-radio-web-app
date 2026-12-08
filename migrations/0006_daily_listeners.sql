CREATE TABLE "daily_listeners" (
	"day" date PRIMARY KEY NOT NULL,
	"peak" integer NOT NULL,
	"listener_sum" bigint NOT NULL,
	"readings" integer NOT NULL,
	"last_sample" timestamp with time zone NOT NULL
);
--> statement-breakpoint
INSERT INTO "permissions" ("key", "description") VALUES
  ('listeners.read', 'View daily listener statistics')
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
INSERT INTO "role_permissions" ("role_key", "permission_key") VALUES
  ('super-admin', 'listeners.read'),
  ('administrator', 'listeners.read')
ON CONFLICT ("role_key", "permission_key") DO NOTHING;
