CREATE TABLE "conference_bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"slot_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"guardian_user_id" uuid,
	"status" text DEFAULT 'booked' NOT NULL,
	"note" text,
	"booked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conference_slots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"teacher_id" uuid,
	"date" date NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"location" text,
	"capacity" integer DEFAULT 1 NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conference_bookings" ADD CONSTRAINT "conference_bookings_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conference_bookings" ADD CONSTRAINT "conference_bookings_slot_id_conference_slots_id_fk" FOREIGN KEY ("slot_id") REFERENCES "public"."conference_slots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conference_bookings" ADD CONSTRAINT "conference_bookings_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conference_bookings" ADD CONSTRAINT "conference_bookings_guardian_user_id_users_id_fk" FOREIGN KEY ("guardian_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conference_slots" ADD CONSTRAINT "conference_slots_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conference_slots" ADD CONSTRAINT "conference_slots_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "conference_bookings_pair_idx" ON "conference_bookings" USING btree ("slot_id","student_id");--> statement-breakpoint
CREATE INDEX "conference_bookings_slot_idx" ON "conference_bookings" USING btree ("slot_id");--> statement-breakpoint
CREATE INDEX "conference_slots_school_date_idx" ON "conference_slots" USING btree ("school_id","date");--> statement-breakpoint
ALTER TABLE "conference_slots" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "conference_slots" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY tenant_isolation ON "conference_slots" FOR ALL USING (school_id = app.current_school_id() or app.current_role() = 'super_admin') WITH CHECK (school_id = app.current_school_id() or app.current_role() = 'super_admin');--> statement-breakpoint
ALTER TABLE "conference_bookings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "conference_bookings" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY tenant_isolation ON "conference_bookings" FOR ALL USING (school_id = app.current_school_id() or app.current_role() = 'super_admin') WITH CHECK (school_id = app.current_school_id() or app.current_role() = 'super_admin');--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "conference_slots", "conference_bookings" TO schoolos_app;