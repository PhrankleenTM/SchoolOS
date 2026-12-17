ALTER TYPE "public"."user_role" ADD VALUE 'principal' BEFORE 'bursar';--> statement-breakpoint
ALTER TYPE "public"."user_role" ADD VALUE 'vice_principal' BEFORE 'bursar';--> statement-breakpoint
ALTER TYPE "public"."user_role" ADD VALUE 'dean_of_studies' BEFORE 'bursar';--> statement-breakpoint
ALTER TYPE "public"."user_role" ADD VALUE 'registrar' BEFORE 'bursar';--> statement-breakpoint
ALTER TYPE "public"."user_role" ADD VALUE 'accountant' BEFORE 'exam_officer';--> statement-breakpoint
ALTER TYPE "public"."user_role" ADD VALUE 'librarian' BEFORE 'student';--> statement-breakpoint
ALTER TYPE "public"."user_role" ADD VALUE 'counselor' BEFORE 'student';--> statement-breakpoint
ALTER TYPE "public"."user_role" ADD VALUE 'nurse' BEFORE 'student';