UPDATE "users" SET "role" = 'bursar' WHERE "role" = 'accountant';--> statement-breakpoint
UPDATE "user_roles" SET "role" = 'bursar'
WHERE "role" = 'accountant'
  AND NOT EXISTS (
    SELECT 1 FROM "user_roles" ur2
    WHERE ur2."user_id" = "user_roles"."user_id" AND ur2."role" = 'bursar'
  );--> statement-breakpoint
DELETE FROM "user_roles" WHERE "role" = 'accountant';--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "role" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'student'::text;--> statement-breakpoint
DROP TYPE "public"."user_role";--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('super_admin', 'school_admin', 'principal', 'vice_principal', 'dean_of_studies', 'registrar', 'bursar', 'exam_officer', 'teacher', 'librarian', 'counselor', 'nurse', 'student', 'parent');--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'student'::"public"."user_role";--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "role" SET DATA TYPE "public"."user_role" USING "role"::"public"."user_role";