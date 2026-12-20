CREATE TABLE IF NOT EXISTS "road_reports" (
  "id" serial PRIMARY KEY NOT NULL,
  "userId" integer NOT NULL,
  "locationId" integer NOT NULL,
  "kind" varchar(16) NOT NULL,
  "lat" real NOT NULL,
  "lng" real NOT NULL,
  "place" text,
  "reportedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "road_reports_locationId_unique" ON "road_reports" ("locationId");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "road_reports_reportedAt_idx" ON "road_reports" ("reportedAt");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "road_reports_userId_idx" ON "road_reports" ("userId");
