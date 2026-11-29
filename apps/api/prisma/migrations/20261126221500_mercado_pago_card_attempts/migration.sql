BEGIN;

ALTER TYPE "DonationOrderStatus" ADD VALUE 'em_analise';
ALTER TYPE "DonationOrderStatus" ADD VALUE 'estornado';
ALTER TYPE "PaymentStatus" ADD VALUE 'em_analise';
ALTER TYPE "PaymentStatus" ADD VALUE 'estornada';

ALTER TABLE "payments"
    ALTER COLUMN "stripe_idempotency_key" DROP NOT NULL,
    ADD COLUMN "mercado_pago_id" TEXT,
    ADD CONSTRAINT "payments_mercado_pago_without_stripe" CHECK (
        "mercado_pago_id" IS NULL OR (
            "stripe_idempotency_key" IS NULL AND "checkout_session_id" IS NULL AND "payment_intent_id" IS NULL
        )
    );

CREATE UNIQUE INDEX "payments_mercado_pago_id_key" ON "payments"("mercado_pago_id");

COMMIT;
