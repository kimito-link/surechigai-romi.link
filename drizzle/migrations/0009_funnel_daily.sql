CREATE TABLE IF NOT EXISTS "funnel_daily" (
  "id" serial PRIMARY KEY NOT NULL,
  "day" date NOT NULL,
  "step" varchar(32) NOT NULL,
  "entry" varchar(32) DEFAULT 'none' NOT NULL,
  "count" integer DEFAULT 0 NOT NULL,
  CONSTRAINT "funnel_daily_day_step_entry_unique" UNIQUE("day","step","entry")
);
