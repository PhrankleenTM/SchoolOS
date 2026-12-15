ALTER TABLE "results" ADD COLUMN "incomplete" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "scores" ADD COLUMN "source" text DEFAULT 'manual' NOT NULL;