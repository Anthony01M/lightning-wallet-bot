ALTER TABLE "user_boost" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "user_balance" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "user_deposit" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "user_withdraw" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "user_wallet_currency" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "user_store_purchase" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "user_store_subscription" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "user_store_invoice" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "tip" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "drop" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "minedrop" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "rain" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "redpacket" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "code_generation" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "guild_balance" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "guild_deposit" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "guild_withdraw" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "guild_store_purchase" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "guild_store_subscription" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "guild_store_invoice" ALTER COLUMN "currency" SET DATA TYPE text;--> statement-breakpoint
UPDATE "user_boost" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "user_deposit" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "user_withdraw" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "user_store_purchase" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "user_store_subscription" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "user_store_invoice" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "tip" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "drop" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "minedrop" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "rain" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "redpacket" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "code_generation" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "guild_deposit" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "guild_withdraw" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "guild_store_purchase" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "guild_store_subscription" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "guild_store_invoice" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "user_balance" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "user_balance" AS t SET "amount" = s."total" FROM (SELECT MIN("id") AS "id", SUM("amount") AS "total" FROM "user_balance" WHERE "currency" = 'usd' GROUP BY "user_id") AS s WHERE t."id" = s."id";--> statement-breakpoint
DELETE FROM "user_balance" AS t USING (SELECT MIN("id") AS "id", "user_id" FROM "user_balance" WHERE "currency" = 'usd' GROUP BY "user_id") AS s WHERE t."currency" = 'usd' AND t."user_id" = s."user_id" AND t."id" <> s."id";--> statement-breakpoint
UPDATE "guild_balance" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
UPDATE "guild_balance" AS t SET "amount" = s."total" FROM (SELECT MIN("id") AS "id", SUM("amount") AS "total" FROM "guild_balance" WHERE "currency" = 'usd' GROUP BY "guild_id") AS s WHERE t."id" = s."id";--> statement-breakpoint
DELETE FROM "guild_balance" AS t USING (SELECT MIN("id") AS "id", "guild_id" FROM "guild_balance" WHERE "currency" = 'usd' GROUP BY "guild_id") AS s WHERE t."currency" = 'usd' AND t."guild_id" = s."guild_id" AND t."id" <> s."id";--> statement-breakpoint
UPDATE "user_wallet_currency" SET "currency" = 'usd' WHERE "currency" IN ('usdt', 'usdc');--> statement-breakpoint
DELETE FROM "user_wallet_currency" AS t USING (SELECT MIN("id") AS "id", "wallet_id" FROM "user_wallet_currency" WHERE "currency" = 'usd' GROUP BY "wallet_id") AS s WHERE t."currency" = 'usd' AND t."wallet_id" = s."wallet_id" AND t."id" <> s."id";--> statement-breakpoint
UPDATE "user_store_purchase" SET "product_id" = 'withdrawal_limit_usd' WHERE "product_id" IN ('withdrawal_limit_usdt', 'withdrawal_limit_usdc');--> statement-breakpoint
UPDATE "user_store_subscription" SET "product_id" = 'withdrawal_limit_usd' WHERE "product_id" IN ('withdrawal_limit_usdt', 'withdrawal_limit_usdc');--> statement-breakpoint
UPDATE "user_store_invoice" SET "product_id" = 'withdrawal_limit_usd' WHERE "product_id" IN ('withdrawal_limit_usdt', 'withdrawal_limit_usdc');--> statement-breakpoint
DROP TYPE "public"."currency";--> statement-breakpoint
CREATE TYPE "public"."currency" AS ENUM('satoshi', 'usd');--> statement-breakpoint
ALTER TABLE "user_boost" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "user_balance" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "user_deposit" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "user_withdraw" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "user_wallet_currency" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "user_store_purchase" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "user_store_subscription" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "user_store_invoice" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "tip" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "drop" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "minedrop" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "rain" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "redpacket" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "code_generation" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "guild_balance" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "guild_deposit" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "guild_withdraw" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "guild_store_purchase" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "guild_store_subscription" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "guild_store_invoice" ALTER COLUMN "currency" SET DATA TYPE "public"."currency" USING "currency"::"public"."currency";--> statement-breakpoint
ALTER TABLE "user_wallet" ALTER COLUMN "provider" SET DATA TYPE text;--> statement-breakpoint
UPDATE "user_wallet" SET "provider" = 'blink_wallet' WHERE "provider" = 'speed_wallet';--> statement-breakpoint
DROP TYPE "public"."provider";--> statement-breakpoint
CREATE TYPE "public"."provider" AS ENUM('blink_wallet');--> statement-breakpoint
ALTER TABLE "user_wallet" ALTER COLUMN "provider" SET DATA TYPE "public"."provider" USING "provider"::"public"."provider";--> statement-breakpoint
ALTER TABLE "drop" ADD COLUMN "message_id" text;