CREATE TYPE "public"."alert_condition" AS ENUM('above', 'below');--> statement-breakpoint
CREATE TYPE "public"."analysis_kind" AS ENUM('indicators', 'llm');--> statement-breakpoint
CREATE TYPE "public"."currency" AS ENUM('USD');--> statement-breakpoint
CREATE TYPE "public"."market" AS ENUM('US');--> statement-breakpoint
CREATE TYPE "public"."market_session" AS ENUM('open', 'closed', 'pre', 'post');--> statement-breakpoint
CREATE TYPE "public"."source_tier" AS ENUM('A', 'B');--> statement-breakpoint
CREATE TABLE "alerts" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"symbol_id" integer NOT NULL,
	"condition" "alert_condition" NOT NULL,
	"threshold" numeric(18, 6) NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"triggered_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "analysis_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"symbol_id" integer NOT NULL,
	"kind" "analysis_kind" NOT NULL,
	"inputs" jsonb NOT NULL,
	"output" jsonb NOT NULL,
	"model" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "candles_daily" (
	"symbol_id" integer NOT NULL,
	"date" date NOT NULL,
	"open" numeric(18, 6) NOT NULL,
	"high" numeric(18, 6) NOT NULL,
	"low" numeric(18, 6) NOT NULL,
	"close" numeric(18, 6) NOT NULL,
	"volume" bigint NOT NULL,
	"adjusted" boolean DEFAULT false NOT NULL,
	"source" text NOT NULL,
	CONSTRAINT "candles_daily_symbol_id_date_pk" PRIMARY KEY("symbol_id","date")
);
--> statement-breakpoint
CREATE TABLE "news_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_name" text NOT NULL,
	"source_tier" "source_tier" NOT NULL,
	"title" text NOT NULL,
	"url_canonical" text NOT NULL,
	"url_original" text NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"snippet" text,
	"language" text DEFAULT 'en' NOT NULL,
	"raw_hash" text NOT NULL,
	CONSTRAINT "news_items_url_canonical_unique" UNIQUE("url_canonical")
);
--> statement-breakpoint
CREATE TABLE "news_symbols" (
	"news_id" integer NOT NULL,
	"symbol_id" integer NOT NULL,
	"match_basis" text NOT NULL,
	CONSTRAINT "news_symbols_news_id_symbol_id_pk" PRIMARY KEY("news_id","symbol_id")
);
--> statement-breakpoint
CREATE TABLE "quotes" (
	"symbol_id" integer PRIMARY KEY NOT NULL,
	"price" numeric(18, 6) NOT NULL,
	"change" numeric(18, 6) NOT NULL,
	"change_pct" numeric(10, 4) NOT NULL,
	"currency" "currency" DEFAULT 'USD' NOT NULL,
	"as_of" timestamp with time zone NOT NULL,
	"delay_minutes" integer,
	"session" "market_session" NOT NULL,
	"source" text NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "symbols" (
	"id" serial PRIMARY KEY NOT NULL,
	"market" "market" DEFAULT 'US' NOT NULL,
	"ticker" text NOT NULL,
	"name" text NOT NULL,
	"exchange" text NOT NULL,
	"currency" "currency" DEFAULT 'USD' NOT NULL,
	"provider_symbol" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"email" text,
	"email_verified" timestamp with time zone,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "watchlist_items" (
	"user_id" text NOT NULL,
	"symbol_id" integer NOT NULL,
	"note" text,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "watchlist_items_user_id_symbol_id_pk" PRIMARY KEY("user_id","symbol_id")
);
--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_symbol_id_symbols_id_fk" FOREIGN KEY ("symbol_id") REFERENCES "public"."symbols"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analysis_runs" ADD CONSTRAINT "analysis_runs_symbol_id_symbols_id_fk" FOREIGN KEY ("symbol_id") REFERENCES "public"."symbols"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candles_daily" ADD CONSTRAINT "candles_daily_symbol_id_symbols_id_fk" FOREIGN KEY ("symbol_id") REFERENCES "public"."symbols"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_symbols" ADD CONSTRAINT "news_symbols_news_id_news_items_id_fk" FOREIGN KEY ("news_id") REFERENCES "public"."news_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_symbols" ADD CONSTRAINT "news_symbols_symbol_id_symbols_id_fk" FOREIGN KEY ("symbol_id") REFERENCES "public"."symbols"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_symbol_id_symbols_id_fk" FOREIGN KEY ("symbol_id") REFERENCES "public"."symbols"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlist_items" ADD CONSTRAINT "watchlist_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlist_items" ADD CONSTRAINT "watchlist_items_symbol_id_symbols_id_fk" FOREIGN KEY ("symbol_id") REFERENCES "public"."symbols"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "candles_daily_symbol_date_desc_idx" ON "candles_daily" USING btree ("symbol_id","date" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "news_items_published_at_desc_idx" ON "news_items" USING btree ("published_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "news_symbols_symbol_id_idx" ON "news_symbols" USING btree ("symbol_id");--> statement-breakpoint
CREATE UNIQUE INDEX "symbols_market_ticker_idx" ON "symbols" USING btree ("market","ticker");--> statement-breakpoint
CREATE INDEX "watchlist_items_user_id_idx" ON "watchlist_items" USING btree ("user_id");