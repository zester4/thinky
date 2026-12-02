CREATE TABLE "growth_spend" (
	"customer_id" text NOT NULL,
	"period" text NOT NULL,
	"spent_micro" bigint DEFAULT 0 NOT NULL,
	"reserved_micro" bigint DEFAULT 0 NOT NULL,
	"cap_micro" bigint,
	CONSTRAINT "growth_spend_customer_id_period_pk" PRIMARY KEY("customer_id","period")
);
