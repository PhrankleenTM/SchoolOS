UPDATE "exams" SET "assessment_type_id" = NULL WHERE "assessment_type_id" IN (SELECT "id" FROM "assessment_types" WHERE "is_exam" = false);--> statement-breakpoint
DELETE FROM "results";--> statement-breakpoint
DELETE FROM "assessment_types" WHERE "is_exam" = false;--> statement-breakpoint
ALTER TABLE "assessment_types" ADD COLUMN "assignment_id" uuid;--> statement-breakpoint
ALTER TABLE "assessment_types" ADD CONSTRAINT "assessment_types_assignment_id_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."assignments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_types_assignment_idx" ON "assessment_types" USING btree ("assignment_id");