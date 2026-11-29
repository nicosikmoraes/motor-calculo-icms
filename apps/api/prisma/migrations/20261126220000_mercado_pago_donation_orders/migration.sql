BEGIN;

CREATE TYPE "DonationProvider" AS ENUM ('stripe', 'mercado_pago');

CREATE TABLE "donation_options" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" "DonationCurrency" NOT NULL DEFAULT 'BRL',
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "donation_options_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "donation_options_minimum_amount" CHECK ("amount" >= 0.50 AND "amount" <> 'NaN'::numeric)
);

-- O valor padrão identifica os pedidos existentes como pedidos Stripe.
ALTER TABLE "donation_orders"
    ADD COLUMN "provider" "DonationProvider" NOT NULL DEFAULT 'stripe',
    ADD COLUMN "option_id" UUID,
    ADD CONSTRAINT "donation_orders_option_id_fkey"
        FOREIGN KEY ("option_id") REFERENCES "donation_options"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "donation_orders_provider_terms" CHECK (
        ("provider" = 'stripe' AND "option_id" IS NULL)
        OR ("provider" = 'mercado_pago' AND "option_id" IS NOT NULL AND "user_id" IS NOT NULL)
    );

CREATE INDEX "donation_orders_option_id_idx" ON "donation_orders"("option_id");

CREATE OR REPLACE FUNCTION "reject_donation_order_terms_change"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Valor, moeda, gateway e opção do pedido de doação são imutáveis.'
        USING ERRCODE = 'check_violation';
END;
$$;

CREATE OR REPLACE TRIGGER "donation_order_terms_immutable"
BEFORE UPDATE ON "donation_orders"
FOR EACH ROW
WHEN (
    OLD."amount" IS DISTINCT FROM NEW."amount"
    OR OLD."currency" IS DISTINCT FROM NEW."currency"
    OR OLD."provider" IS DISTINCT FROM NEW."provider"
    OR OLD."option_id" IS DISTINCT FROM NEW."option_id"
)
EXECUTE FUNCTION "reject_donation_order_terms_change"();

INSERT INTO "donation_options" ("amount") VALUES (10.00), (25.00), (50.00);

COMMIT;
