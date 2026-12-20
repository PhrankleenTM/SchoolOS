UPDATE "exams" SET "assessment_type_id" = NULL WHERE "assessment_type_id" IN (SELECT "id" FROM "assessment_types" WHERE "is_exam" = false);--> statement-breakpoint
DELETE FROM "assessment_types" WHERE "is_exam" = false;--> statement-breakpoint
DROP INDEX "assessment_types_school_name_idx";--> statement-breakpoint
ALTER TABLE "assessment_types" ADD COLUMN "class_id" uuid;--> statement-breakpoint
ALTER TABLE "assessment_types" ADD COLUMN "term_id" uuid;--> statement-breakpoint
ALTER TABLE "assessment_types" ADD CONSTRAINT "assessment_types_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_types" ADD CONSTRAINT "assessment_types_term_id_terms_id_fk" FOREIGN KEY ("term_id") REFERENCES "public"."terms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_types_scope_name_idx" ON "assessment_types" USING btree ("school_id","class_id","term_id","name");