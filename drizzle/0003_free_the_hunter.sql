CREATE TABLE "polla_sorteos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"periodo_id" uuid NOT NULL,
	"mes" integer NOT NULL,
	"fecha_juego" date NOT NULL,
	"numero_loteria" text,
	"socio_ganador_id" uuid,
	"estaba_al_dia" boolean DEFAULT false NOT NULL,
	"recaudo" bigint DEFAULT 0 NOT NULL,
	"premio" bigint DEFAULT 0 NOT NULL,
	"ganancia" bigint DEFAULT 0 NOT NULL,
	"nota" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" text,
	CONSTRAINT "polla_sorteos_mes_rango" CHECK ("polla_sorteos"."mes" between 1 and 12),
	CONSTRAINT "polla_sorteos_numero_formato" CHECK ("polla_sorteos"."numero_loteria" is null or "polla_sorteos"."numero_loteria" ~ '^[0-9]{2}$'),
	CONSTRAINT "polla_sorteos_valores_no_negativos" CHECK ("polla_sorteos"."recaudo" >= 0 and "polla_sorteos"."premio" >= 0 and "polla_sorteos"."ganancia" >= 0)
);
--> statement-breakpoint
CREATE TABLE "rifa_boletas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rifa_id" uuid NOT NULL,
	"numero" text NOT NULL,
	"socio_id" uuid,
	"pagada" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" text,
	CONSTRAINT "rifa_boletas_numero_formato" CHECK ("rifa_boletas"."numero" ~ '^[0-9]{2}$')
);
--> statement-breakpoint
CREATE TABLE "rifas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"periodo_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"premio" bigint DEFAULT 0 NOT NULL,
	"valor_boleta" bigint DEFAULT 0 NOT NULL,
	"fecha" date NOT NULL,
	"numero_ganador" text,
	"recaudo" bigint DEFAULT 0 NOT NULL,
	"ganancia" bigint DEFAULT 0 NOT NULL,
	"estado" text DEFAULT 'abierta' NOT NULL,
	"nota" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" text,
	CONSTRAINT "rifas_numero_ganador_formato" CHECK ("rifas"."numero_ganador" is null or "rifas"."numero_ganador" ~ '^[0-9]{2}$'),
	CONSTRAINT "rifas_valores_no_negativos" CHECK ("rifas"."premio" >= 0 and "rifas"."valor_boleta" >= 0 and "rifas"."recaudo" >= 0 and "rifas"."ganancia" >= 0),
	CONSTRAINT "rifas_estado_valido" CHECK ("rifas"."estado" in ('abierta', 'cerrada'))
);
--> statement-breakpoint
ALTER TABLE "polla_sorteos" ADD CONSTRAINT "polla_sorteos_periodo_id_periodos_id_fk" FOREIGN KEY ("periodo_id") REFERENCES "public"."periodos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "polla_sorteos" ADD CONSTRAINT "polla_sorteos_socio_ganador_id_socios_id_fk" FOREIGN KEY ("socio_ganador_id") REFERENCES "public"."socios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rifa_boletas" ADD CONSTRAINT "rifa_boletas_rifa_id_rifas_id_fk" FOREIGN KEY ("rifa_id") REFERENCES "public"."rifas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rifa_boletas" ADD CONSTRAINT "rifa_boletas_socio_id_socios_id_fk" FOREIGN KEY ("socio_id") REFERENCES "public"."socios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rifas" ADD CONSTRAINT "rifas_periodo_id_periodos_id_fk" FOREIGN KEY ("periodo_id") REFERENCES "public"."periodos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "polla_sorteos_periodo_mes_uq" ON "polla_sorteos" USING btree ("periodo_id","mes") WHERE "polla_sorteos"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "polla_sorteos_periodo_idx" ON "polla_sorteos" USING btree ("periodo_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rifa_boletas_rifa_numero_uq" ON "rifa_boletas" USING btree ("rifa_id","numero") WHERE "rifa_boletas"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "rifa_boletas_rifa_idx" ON "rifa_boletas" USING btree ("rifa_id");--> statement-breakpoint
CREATE INDEX "rifa_boletas_socio_idx" ON "rifa_boletas" USING btree ("socio_id");--> statement-breakpoint
CREATE INDEX "rifas_periodo_idx" ON "rifas" USING btree ("periodo_id");