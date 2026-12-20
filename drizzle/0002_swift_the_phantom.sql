CREATE TABLE "provider_status" (
	"source_key" text PRIMARY KEY NOT NULL,
	"source_name" text NOT NULL,
	"last_checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_success_at" timestamp with time zone,
	"last_error" text
);
