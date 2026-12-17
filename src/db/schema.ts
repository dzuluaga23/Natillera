import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Tablas de negocio.
 * Convención: snake_case en base de datos, camelCase en TypeScript.
 * Todo dinero se guarda como entero de pesos colombianos (bigint).
 */

export const socios = pgTable(
  "socios",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nombre: text("nombre").notNull(),
    telefono: text("telefono"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: text("deleted_by"),
  },
  (table) => [index("socios_nombre_idx").on(table.nombre)],
);

export const periodos = pgTable("periodos", {
  id: uuid("id").primaryKey().defaultRandom(),
  nombre: text("nombre").notNull(),
  fechaInicio: date("fecha_inicio", { mode: "string" }).notNull(),
  fechaFin: date("fecha_fin", { mode: "string" }).notNull(),
  /** activo | en_liquidacion | cerrado */
  estado: text("estado").notNull().default("activo"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  deletedBy: text("deleted_by"),
});

export const periodoSocios = pgTable(
  "periodo_socios",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    periodoId: uuid("periodo_id")
      .notNull()
      .references(() => periodos.id, { onDelete: "cascade" }),
    socioId: uuid("socio_id")
      .notNull()
      .references(() => socios.id, { onDelete: "restrict" }),
    /** Número elegido por el socio: siempre dos cifras, de "00" a "99". */
    numeroPolla: text("numero_polla").notNull(),
    cuotaAhorro: bigint("cuota_ahorro", { mode: "number" }).notNull().default(0),
    /** activo | retirado */
    estado: text("estado").notNull().default("activo"),
    fechaRetiro: date("fecha_retiro", { mode: "string" }),
    motivoRetiro: text("motivo_retiro"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: text("deleted_by"),
  },
  (table) => [
    uniqueIndex("periodo_socios_numero_polla_uq")
      .on(table.periodoId, table.numeroPolla)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex("periodo_socios_socio_uq")
      .on(table.periodoId, table.socioId)
      .where(sql`${table.deletedAt} is null`),
    index("periodo_socios_periodo_idx").on(table.periodoId),
    check("periodo_socios_numero_polla_formato", sql`${table.numeroPolla} ~ '^[0-9]{2}$'`),
  ],
);

export const configuracionPeriodo = pgTable("configuracion_periodo", {
  id: uuid("id").primaryKey().defaultRandom(),
  periodoId: uuid("periodo_id")
    .notNull()
    .references(() => periodos.id, { onDelete: "cascade" })
    .unique(),
  diaPago: integer("dia_pago").notNull().default(20),
  moraBase: bigint("mora_base", { mode: "number" }).notNull().default(5000),
  moraDiasBase: integer("mora_dias_base").notNull().default(3),
  moraPorDia: bigint("mora_por_dia", { mode: "number" }).notNull().default(1000),
  valorPolla: bigint("valor_polla", { mode: "number" }).notNull().default(10000),
  interesPrestamo: integer("interes_prestamo").notNull().default(5),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  deletedBy: text("deleted_by"),
});

/**
 * Cuota esperada de un socio para un mes del periodo (1 = diciembre, 12 = noviembre).
 * El administrador puede ajustar el valor y la fecha límite de cada mes.
 */
export const cuotas = pgTable(
  "cuotas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    periodoId: uuid("periodo_id")
      .notNull()
      .references(() => periodos.id, { onDelete: "cascade" }),
    socioId: uuid("socio_id")
      .notNull()
      .references(() => socios.id, { onDelete: "restrict" }),
    mes: integer("mes").notNull(),
    fechaLimite: date("fecha_limite", { mode: "string" }).notNull(),
    valorAhorro: bigint("valor_ahorro", { mode: "number" }).notNull().default(0),
    valorPolla: bigint("valor_polla", { mode: "number" }).notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: text("deleted_by"),
  },
  (table) => [
    uniqueIndex("cuotas_periodo_socio_mes_uq")
      .on(table.periodoId, table.socioId, table.mes)
      .where(sql`${table.deletedAt} is null`),
    index("cuotas_periodo_idx").on(table.periodoId),
    index("cuotas_socio_idx").on(table.socioId),
    check("cuotas_mes_rango", sql`${table.mes} between 1 and 12`),
    check(
      "cuotas_valores_no_negativos",
      sql`${table.valorAhorro} >= 0 and ${table.valorPolla} >= 0`,
    ),
  ],
);

/** Pagos reales registrados por el administrador. */
export const pagos = pgTable(
  "pagos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    periodoId: uuid("periodo_id")
      .notNull()
      .references(() => periodos.id, { onDelete: "cascade" }),
    socioId: uuid("socio_id")
      .notNull()
      .references(() => socios.id, { onDelete: "restrict" }),
    cuotaId: uuid("cuota_id").references(() => cuotas.id, { onDelete: "set null" }),
    /** ahorro | polla | mora | rifa | prestamo */
    concepto: text("concepto").notNull().default("ahorro"),
    monto: bigint("monto", { mode: "number" }).notNull(),
    fechaPago: date("fecha_pago", { mode: "string" }).notNull(),
    nota: text("nota"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: text("deleted_by"),
  },
  (table) => [
    index("pagos_periodo_idx").on(table.periodoId),
    index("pagos_socio_idx").on(table.socioId),
    index("pagos_cuota_idx").on(table.cuotaId),
    check("pagos_monto_positivo", sql`${table.monto} > 0`),
    check(
      "pagos_concepto_valido",
      sql`${table.concepto} in ('ahorro', 'polla', 'mora', 'rifa', 'prestamo')`,
    ),
  ],
);

/**
 * Mora calculada para una cuota. `montoSugerido` conserva lo que dijo la regla
 * y `montoFinal` lo que el administrador decidió cobrar.
 */
export const moras = pgTable(
  "moras",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cuotaId: uuid("cuota_id")
      .notNull()
      .references(() => cuotas.id, { onDelete: "cascade" }),
    diasAtraso: integer("dias_atraso").notNull().default(0),
    montoSugerido: bigint("monto_sugerido", { mode: "number" }).notNull().default(0),
    montoFinal: bigint("monto_final", { mode: "number" }).notNull().default(0),
    pagada: boolean("pagada").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: text("deleted_by"),
  },
  (table) => [
    uniqueIndex("moras_cuota_uq").on(table.cuotaId).where(sql`${table.deletedAt} is null`),
    index("moras_cuota_idx").on(table.cuotaId),
    check(
      "moras_valores_no_negativos",
      sql`${table.diasAtraso} >= 0 and ${table.montoSugerido} >= 0 and ${table.montoFinal} >= 0`,
    ),
  ],
);

/**
 * Resultado de la polla de un mes. El ganador se detecta por el número del
 * socio; `estabaAlDia` indica si había pagado la polla de ese mes. Premio y
 * ganancia son sugeridos por el sistema pero el admin puede sobrescribirlos.
 */
export const pollaSorteos = pgTable(
  "polla_sorteos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    periodoId: uuid("periodo_id")
      .notNull()
      .references(() => periodos.id, { onDelete: "cascade" }),
    mes: integer("mes").notNull(),
    fechaJuego: date("fecha_juego", { mode: "string" }).notNull(),
    /** Últimas dos cifras de la Lotería de Medellín, "00" a "99". */
    numeroLoteria: text("numero_loteria"),
    socioGanadorId: uuid("socio_ganador_id").references(() => socios.id, { onDelete: "set null" }),
    estabaAlDia: boolean("estaba_al_dia").notNull().default(false),
    recaudo: bigint("recaudo", { mode: "number" }).notNull().default(0),
    premio: bigint("premio", { mode: "number" }).notNull().default(0),
    ganancia: bigint("ganancia", { mode: "number" }).notNull().default(0),
    nota: text("nota"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: text("deleted_by"),
  },
  (table) => [
    uniqueIndex("polla_sorteos_periodo_mes_uq")
      .on(table.periodoId, table.mes)
      .where(sql`${table.deletedAt} is null`),
    index("polla_sorteos_periodo_idx").on(table.periodoId),
    check("polla_sorteos_mes_rango", sql`${table.mes} between 1 and 12`),
    check(
      "polla_sorteos_numero_formato",
      sql`${table.numeroLoteria} is null or ${table.numeroLoteria} ~ '^[0-9]{2}$'`,
    ),
    check(
      "polla_sorteos_valores_no_negativos",
      sql`${table.recaudo} >= 0 and ${table.premio} >= 0 and ${table.ganancia} >= 0`,
    ),
  ],
);

/** Rifa espontánea del periodo. Los valores de recaudo y ganancia son editables. */
export const rifas = pgTable(
  "rifas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    periodoId: uuid("periodo_id")
      .notNull()
      .references(() => periodos.id, { onDelete: "cascade" }),
    nombre: text("nombre").notNull(),
    premio: bigint("premio", { mode: "number" }).notNull().default(0),
    valorBoleta: bigint("valor_boleta", { mode: "number" }).notNull().default(0),
    fecha: date("fecha", { mode: "string" }).notNull(),
    /** Número ganador, "00" a "99". */
    numeroGanador: text("numero_ganador"),
    recaudo: bigint("recaudo", { mode: "number" }).notNull().default(0),
    ganancia: bigint("ganancia", { mode: "number" }).notNull().default(0),
    /** abierta | cerrada */
    estado: text("estado").notNull().default("abierta"),
    nota: text("nota"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: text("deleted_by"),
  },
  (table) => [
    index("rifas_periodo_idx").on(table.periodoId),
    check(
      "rifas_numero_ganador_formato",
      sql`${table.numeroGanador} is null or ${table.numeroGanador} ~ '^[0-9]{2}$'`,
    ),
    check(
      "rifas_valores_no_negativos",
      sql`${table.premio} >= 0 and ${table.valorBoleta} >= 0 and ${table.recaudo} >= 0 and ${table.ganancia} >= 0`,
    ),
    check("rifas_estado_valido", sql`${table.estado} in ('abierta', 'cerrada')`),
  ],
);

/** Boletas de una rifa: número 00–99, dueño y estado de pago. */
export const rifaBoletas = pgTable(
  "rifa_boletas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    rifaId: uuid("rifa_id")
      .notNull()
      .references(() => rifas.id, { onDelete: "cascade" }),
    numero: text("numero").notNull(),
    socioId: uuid("socio_id").references(() => socios.id, { onDelete: "restrict" }),
    pagada: boolean("pagada").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: text("deleted_by"),
  },
  (table) => [
    uniqueIndex("rifa_boletas_rifa_numero_uq")
      .on(table.rifaId, table.numero)
      .where(sql`${table.deletedAt} is null`),
    index("rifa_boletas_rifa_idx").on(table.rifaId),
    index("rifa_boletas_socio_idx").on(table.socioId),
    check("rifa_boletas_numero_formato", sql`${table.numero} ~ '^[0-9]{2}$'`),
  ],
);

/**
 * Bolsillos: lugares donde está el dinero real (efectivo, banco, billetera).
 * El saldo se mantiene al día con cada movimiento y se puede ajustar a mano.
 */
export const bolsillos = pgTable(
  "bolsillos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    periodoId: uuid("periodo_id")
      .notNull()
      .references(() => periodos.id, { onDelete: "cascade" }),
    nombre: text("nombre").notNull(),
    /** efectivo | banco | billetera | otro */
    tipo: text("tipo").notNull().default("efectivo"),
    saldo: bigint("saldo", { mode: "number" }).notNull().default(0),
    activo: boolean("activo").notNull().default(true),
    nota: text("nota"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: text("deleted_by"),
  },
  (table) => [
    uniqueIndex("bolsillos_periodo_nombre_uq")
      .on(table.periodoId, table.nombre)
      .where(sql`${table.deletedAt} is null`),
    index("bolsillos_periodo_idx").on(table.periodoId),
    check(
      "bolsillos_tipo_valido",
      sql`${table.tipo} in ('efectivo', 'banco', 'billetera', 'otro')`,
    ),
    check("bolsillos_saldo_no_negativo", sql`${table.saldo} >= 0`),
  ],
);

/** Movimientos de dinero entre bolsillos o hacia/desde el exterior. */
export const movimientos = pgTable(
  "movimientos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    periodoId: uuid("periodo_id")
      .notNull()
      .references(() => periodos.id, { onDelete: "cascade" }),
    bolsilloId: uuid("bolsillo_id")
      .notNull()
      .references(() => bolsillos.id, { onDelete: "restrict" }),
    /** ingreso | egreso | transferencia */
    tipo: text("tipo").notNull(),
    monto: bigint("monto", { mode: "number" }).notNull(),
    bolsilloDestinoId: uuid("bolsillo_destino_id").references(() => bolsillos.id, {
      onDelete: "restrict",
    }),
    /** ahorro | polla | rifa | mora | prestamo | premio | gasto | ajuste | otro */
    concepto: text("concepto").notNull().default("otro"),
    referencia: text("referencia"),
    motivo: text("motivo"),
    fecha: date("fecha", { mode: "string" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: text("deleted_by"),
  },
  (table) => [
    index("movimientos_periodo_idx").on(table.periodoId),
    index("movimientos_bolsillo_idx").on(table.bolsilloId),
    index("movimientos_fecha_idx").on(table.fecha),
    check("movimientos_tipo_valido", sql`${table.tipo} in ('ingreso', 'egreso', 'transferencia')`),
    check("movimientos_monto_positivo", sql`${table.monto} > 0`),
    check(
      "movimientos_concepto_valido",
      sql`${table.concepto} in ('ahorro', 'polla', 'rifa', 'mora', 'prestamo', 'premio', 'gasto', 'ajuste', 'otro')`,
    ),
    check(
      "movimientos_transferencia_valida",
      sql`(${table.tipo} = 'transferencia' and ${table.bolsilloDestinoId} is not null and ${table.bolsilloDestinoId} <> ${table.bolsilloId}) or (${table.tipo} <> 'transferencia' and ${table.bolsilloDestinoId} is null)`,
    ),
  ],
);

/** Préstamo de la natillera a un socio. `saldoCapital` se actualiza con cada abono. */
export const prestamos = pgTable(
  "prestamos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    periodoId: uuid("periodo_id")
      .notNull()
      .references(() => periodos.id, { onDelete: "cascade" }),
    socioId: uuid("socio_id")
      .notNull()
      .references(() => socios.id, { onDelete: "restrict" }),
    monto: bigint("monto", { mode: "number" }).notNull(),
    /** Porcentaje mensual, por defecto 5. */
    tasaMensual: integer("tasa_mensual").notNull().default(5),
    fechaDesembolso: date("fecha_desembolso", { mode: "string" }).notNull(),
    saldoCapital: bigint("saldo_capital", { mode: "number" }).notNull(),
    nota: text("nota"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: text("deleted_by"),
  },
  (table) => [
    index("prestamos_periodo_idx").on(table.periodoId),
    index("prestamos_socio_idx").on(table.socioId),
    check("prestamos_monto_positivo", sql`${table.monto} > 0`),
    check("prestamos_tasa_rango", sql`${table.tasaMensual} between 0 and 100`),
    check(
      "prestamos_saldo_no_negativo",
      sql`${table.saldoCapital} >= 0 and ${table.saldoCapital} <= ${table.monto}`,
    ),
  ],
);

/** Abonos de un préstamo: interés cobrado (ganancia) y capital devuelto. */
export const prestamoPagos = pgTable(
  "prestamo_pagos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    prestamoId: uuid("prestamo_id")
      .notNull()
      .references(() => prestamos.id, { onDelete: "cascade" }),
    fecha: date("fecha", { mode: "string" }).notNull(),
    interes: bigint("interes", { mode: "number" }).notNull().default(0),
    capital: bigint("capital", { mode: "number" }).notNull().default(0),
    nota: text("nota"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: text("deleted_by"),
  },
  (table) => [
    index("prestamo_pagos_prestamo_idx").on(table.prestamoId),
    index("prestamo_pagos_fecha_idx").on(table.fecha),
    check(
      "prestamo_pagos_valores_no_negativos",
      sql`${table.interes} >= 0 and ${table.capital} >= 0`,
    ),
    check("prestamo_pagos_monto_positivo", sql`${table.interes} + ${table.capital} > 0`),
  ],
);

export const auditoria = pgTable(
  "auditoria",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    usuarioId: text("usuario_id"),
    accion: text("accion").notNull(),
    tabla: text("tabla").notNull(),
    registroId: text("registro_id"),
    antes: jsonb("antes"),
    despues: jsonb("despues"),
    fecha: timestamp("fecha", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("auditoria_tabla_idx").on(table.tabla),
    index("auditoria_fecha_idx").on(table.fecha),
  ],
);

/**
 * Tablas de Better Auth.
 * Los nombres de propiedades deben coincidir con los modelos de Better Auth;
 * las columnas físicas se mantienen en snake_case.
 */

export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    username: text("username").unique(),
    displayUsername: text("display_username"),
    /** admin | socio */
    role: text("role").notNull().default("socio"),
    socioId: uuid("socio_id").references(() => socios.id, { onDelete: "set null" }),
    mustChangePassword: boolean("must_change_password").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: text("deleted_by"),
  },
  (table) => [index("user_role_idx").on(table.role)],
);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("account_user_id_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export type Socio = typeof socios.$inferSelect;
export type Periodo = typeof periodos.$inferSelect;
export type PeriodoSocio = typeof periodoSocios.$inferSelect;
export type ConfiguracionPeriodo = typeof configuracionPeriodo.$inferSelect;
export type Cuota = typeof cuotas.$inferSelect;
export type Pago = typeof pagos.$inferSelect;
export type Mora = typeof moras.$inferSelect;
export type PollaSorteo = typeof pollaSorteos.$inferSelect;
export type Rifa = typeof rifas.$inferSelect;
export type RifaBoleta = typeof rifaBoletas.$inferSelect;
export type Bolsillo = typeof bolsillos.$inferSelect;
export type Movimiento = typeof movimientos.$inferSelect;
export type Prestamo = typeof prestamos.$inferSelect;
export type PrestamoPago = typeof prestamoPagos.$inferSelect;
export type Usuario = typeof user.$inferSelect;
