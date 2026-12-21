CREATE TABLE "remark_bank" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"scope" text DEFAULT 'teacher' NOT NULL,
	"min_average" integer DEFAULT 0 NOT NULL,
	"max_average" integer DEFAULT 100 NOT NULL,
	"remark" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "remark_bank" ADD CONSTRAINT "remark_bank_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "remark_bank_school_idx" ON "remark_bank" USING btree ("school_id");--> statement-breakpoint
ALTER TABLE "remark_bank" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "remark_bank" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY tenant_isolation ON "remark_bank" FOR ALL USING (school_id = app.current_school_id() or app.current_role() = 'super_admin') WITH CHECK (school_id = app.current_school_id() or app.current_role() = 'super_admin');--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "remark_bank" TO schoolos_app;