CREATE TABLE "refresh_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"lock_key" text NOT NULL,
	"lease_until" timestamp with time zone NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"summary" jsonb,
	CONSTRAINT "refresh_runs_lock_key_unique" UNIQUE("lock_key")
);
