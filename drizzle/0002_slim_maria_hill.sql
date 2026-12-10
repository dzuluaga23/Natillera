CREATE TABLE "cuotas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"periodo_id" uuid NOT NULL,
	"socio_id" uuid NOT NULL,
	"mes" integer NOT NULL,
	"fecha_limite" date NOT NULL,
	"valor_ahorro" bigint DEFAULT 0 NOT NULL,
	"valor_polla" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" text,
	CONSTRAINT "cuotas_mes_rango" CHECK ("cuotas"."mes" between 1 and 12),
	CONSTRAINT "cuotas_valores_no_negativos" CHECK ("cuotas"."valor_ahorro" >= 0 and "cuotas"."valor_polla" >= 0)
);
--> statement-breakpoint
CREATE TABLE "moras" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cuota_id" uuid NOT NULL,
	"dias_atraso" integer DEFAULT 0 NOT NULL,
	"monto_sugerido" bigint DEFAULT 0 NOT NULL,
	"monto_final" bigint DEFAULT 0 NOT NULL,
	"pagada" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" text,
	CONSTRAINT "moras_valores_no_negativos" CHECK ("moras"."dias_atraso" >= 0 and "moras"."monto_sugerido" >= 0 and "moras"."monto_final" >= 0)
);
--> statement-breakpoint
CREATE TABLE "pagos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"periodo_id" uuid NOT NULL,
	"socio_id" uuid NOT NULL,
	"cuota_id" uuid,
	"concepto" text DEFAULT 'ahorro' NOT NULL,
	"monto" bigint NOT NULL,
	"fecha_pago" date NOT NULL,
	"nota" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" text,
	CONSTRAINT "pagos_monto_positivo" CHECK ("pagos"."monto" > 0),
	CONSTRAINT "pagos_concepto_valido" CHECK ("pagos"."concepto" in ('ahorro', 'polla', 'mora', 'rifa', 'prestamo'))
);
--> statement-breakpoint
ALTER TABLE "cuotas" ADD CONSTRAINT "cuotas_periodo_id_periodos_id_fk" FOREIGN KEY ("periodo_id") REFERENCES "public"."periodos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuotas" ADD CONSTRAINT "cuotas_socio_id_socios_id_fk" FOREIGN KEY ("socio_id") REFERENCES "public"."socios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moras" ADD CONSTRAINT "moras_cuota_id_cuotas_id_fk" FOREIGN KEY ("cuota_id") REFERENCES "public"."cuotas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_periodo_id_periodos_id_fk" FOREIGN KEY ("periodo_id") REFERENCES "public"."periodos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_socio_id_socios_id_fk" FOREIGN KEY ("socio_id") REFERENCES "public"."socios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_cuota_id_cuotas_id_fk" FOREIGN KEY ("cuota_id") REFERENCES "public"."cuotas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cuotas_periodo_socio_mes_uq" ON "cuotas" USING btree ("periodo_id","socio_id","mes") WHERE "cuotas"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "cuotas_periodo_idx" ON "cuotas" USING btree ("periodo_id");--> statement-breakpoint
CREATE INDEX "cuotas_socio_idx" ON "cuotas" USING btree ("socio_id");--> statement-breakpoint
CREATE UNIQUE INDEX "moras_cuota_uq" ON "moras" USING btree ("cuota_id") WHERE "moras"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "moras_cuota_idx" ON "moras" USING btree ("cuota_id");--> statement-breakpoint
CREATE INDEX "pagos_periodo_idx" ON "pagos" USING btree ("periodo_id");--> statement-breakpoint
CREATE INDEX "pagos_socio_idx" ON "pagos" USING btree ("socio_id");--> statement-breakpoint
CREATE INDEX "pagos_cuota_idx" ON "pagos" USING btree ("cuota_id");