ALTER TYPE "public"."action_type" ADD VALUE 'restrict' BEFORE 'suspend';--> statement-breakpoint
ALTER TYPE "public"."billing_cycle" ADD VALUE 'one-time' BEFORE 'permanent';