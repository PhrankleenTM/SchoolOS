CREATE TABLE "ledger_budgets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"period" text NOT NULL,
	"amount_kobo" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ledger_budgets" ADD CONSTRAINT "ledger_budgets_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_budgets" ADD CONSTRAINT "ledger_budgets_account_id_ledger_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."ledger_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_budgets_scope_idx" ON "ledger_budgets" USING btree ("account_id","period");--> statement-breakpoint
ALTER TABLE "ledger_budgets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ledger_budgets" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY tenant_isolation ON "ledger_budgets" FOR ALL USING (school_id = app.current_school_id() or app.current_role() = 'super_admin') WITH CHECK (school_id = app.current_school_id() or app.current_role() = 'super_admin');--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "ledger_budgets" TO schoolos_app;