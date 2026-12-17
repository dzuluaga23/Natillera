CREATE TABLE "bolsillos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"periodo_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"tipo" text DEFAULT 'efectivo' NOT NULL,
	"saldo" bigint DEFAULT 0 NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"nota" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" text,
	CONSTRAINT "bolsillos_tipo_valido" CHECK ("bolsillos"."tipo" in ('efectivo', 'banco', 'billetera', 'otro')),
	CONSTRAINT "bolsillos_saldo_no_negativo" CHECK ("bolsillos"."saldo" >= 0)
);
--> statement-breakpoint
CREATE TABLE "movimientos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"periodo_id" uuid NOT NULL,
	"bolsillo_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"monto" bigint NOT NULL,
	"bolsillo_destino_id" uuid,
	"concepto" text DEFAULT 'otro' NOT NULL,
	"referencia" text,
	"motivo" text,
	"fecha" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" text,
	CONSTRAINT "movimientos_tipo_valido" CHECK ("movimientos"."tipo" in ('ingreso', 'egreso', 'transferencia')),
	CONSTRAINT "movimientos_monto_positivo" CHECK ("movimientos"."monto" > 0),
	CONSTRAINT "movimientos_concepto_valido" CHECK ("movimientos"."concepto" in ('ahorro', 'polla', 'rifa', 'mora', 'prestamo', 'premio', 'gasto', 'ajuste', 'otro')),
	CONSTRAINT "movimientos_transferencia_valida" CHECK (("movimientos"."tipo" = 'transferencia' and "movimientos"."bolsillo_destino_id" is not null and "movimientos"."bolsillo_destino_id" <> "movimientos"."bolsillo_id") or ("movimientos"."tipo" <> 'transferencia' and "movimientos"."bolsillo_destino_id" is null))
);
--> statement-breakpoint
CREATE TABLE "prestamo_pagos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"prestamo_id" uuid NOT NULL,
	"fecha" date NOT NULL,
	"interes" bigint DEFAULT 0 NOT NULL,
	"capital" bigint DEFAULT 0 NOT NULL,
	"nota" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" text,
	CONSTRAINT "prestamo_pagos_valores_no_negativos" CHECK ("prestamo_pagos"."interes" >= 0 and "prestamo_pagos"."capital" >= 0),
	CONSTRAINT "prestamo_pagos_monto_positivo" CHECK ("prestamo_pagos"."interes" + "prestamo_pagos"."capital" > 0)
);
--> statement-breakpoint
CREATE TABLE "prestamos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"periodo_id" uuid NOT NULL,
	"socio_id" uuid NOT NULL,
	"monto" bigint NOT NULL,
	"tasa_mensual" integer DEFAULT 5 NOT NULL,
	"fecha_desembolso" date NOT NULL,
	"saldo_capital" bigint NOT NULL,
	"nota" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" text,
	CONSTRAINT "prestamos_monto_positivo" CHECK ("prestamos"."monto" > 0),
	CONSTRAINT "prestamos_tasa_rango" CHECK ("prestamos"."tasa_mensual" between 0 and 100),
	CONSTRAINT "prestamos_saldo_no_negativo" CHECK ("prestamos"."saldo_capital" >= 0 and "prestamos"."saldo_capital" <= "prestamos"."monto")
);
--> statement-breakpoint
ALTER TABLE "bolsillos" ADD CONSTRAINT "bolsillos_periodo_id_periodos_id_fk" FOREIGN KEY ("periodo_id") REFERENCES "public"."periodos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_periodo_id_periodos_id_fk" FOREIGN KEY ("periodo_id") REFERENCES "public"."periodos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_bolsillo_id_bolsillos_id_fk" FOREIGN KEY ("bolsillo_id") REFERENCES "public"."bolsillos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_bolsillo_destino_id_bolsillos_id_fk" FOREIGN KEY ("bolsillo_destino_id") REFERENCES "public"."bolsillos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prestamo_pagos" ADD CONSTRAINT "prestamo_pagos_prestamo_id_prestamos_id_fk" FOREIGN KEY ("prestamo_id") REFERENCES "public"."prestamos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prestamos" ADD CONSTRAINT "prestamos_periodo_id_periodos_id_fk" FOREIGN KEY ("periodo_id") REFERENCES "public"."periodos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prestamos" ADD CONSTRAINT "prestamos_socio_id_socios_id_fk" FOREIGN KEY ("socio_id") REFERENCES "public"."socios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bolsillos_periodo_nombre_uq" ON "bolsillos" USING btree ("periodo_id","nombre") WHERE "bolsillos"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "bolsillos_periodo_idx" ON "bolsillos" USING btree ("periodo_id");--> statement-breakpoint
CREATE INDEX "movimientos_periodo_idx" ON "movimientos" USING btree ("periodo_id");--> statement-breakpoint
CREATE INDEX "movimientos_bolsillo_idx" ON "movimientos" USING btree ("bolsillo_id");--> statement-breakpoint
CREATE INDEX "movimientos_fecha_idx" ON "movimientos" USING btree ("fecha");--> statement-breakpoint
CREATE INDEX "prestamo_pagos_prestamo_idx" ON "prestamo_pagos" USING btree ("prestamo_id");--> statement-breakpoint
CREATE INDEX "prestamo_pagos_fecha_idx" ON "prestamo_pagos" USING btree ("fecha");--> statement-breakpoint
CREATE INDEX "prestamos_periodo_idx" ON "prestamos" USING btree ("periodo_id");--> statement-breakpoint
CREATE INDEX "prestamos_socio_idx" ON "prestamos" USING btree ("socio_id");