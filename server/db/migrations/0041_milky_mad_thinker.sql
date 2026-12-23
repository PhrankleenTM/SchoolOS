CREATE TABLE "school_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "group_id" uuid;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_group_id_school_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."school_groups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_groups" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "school_groups" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY platform_only ON "school_groups" FOR ALL USING (app.current_role() in ('super_admin', 'service')) WITH CHECK (app.current_role() in ('super_admin', 'service'));--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "school_groups" TO schoolos_app;