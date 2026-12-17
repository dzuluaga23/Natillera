import { z } from "zod";

const fechaIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa una fecha válida en formato AAAA-MM-DD.");

const monto = z
  .number({ error: "Escribe un monto entero en pesos." })
  .int("El monto debe ser un número entero.")
  .min(1, "El monto debe ser mayor que cero.")
  .max(100_000_000, "El monto es demasiado alto.");

export const TIPOS_BOLSILLO = ["efectivo", "banco", "billetera", "otro"] as const;
export type TipoBolsillo = (typeof TIPOS_BOLSILLO)[number];

export const TIPOS_MOVIMIENTO = ["ingreso", "egreso", "transferencia"] as const;
export type TipoMovimiento = (typeof TIPOS_MOVIMIENTO)[number];

export const CONCEPTOS_MOVIMIENTO = [
  "ahorro",
  "polla",
  "rifa",
  "mora",
  "prestamo",
  "premio",
  "gasto",
  "ajuste",
  "otro",
] as const;
export type ConceptoMovimiento = (typeof CONCEPTOS_MOVIMIENTO)[number];

export const bolsilloSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "Escribe el nombre del bolsillo.")
    .max(60, "El nombre es demasiado largo."),
  tipo: z.enum(TIPOS_BOLSILLO),
  activo: z.boolean(),
  nota: z.string().trim().max(300, "La nota es demasiado larga."),
});

export type BolsilloInput = z.infer<typeof bolsilloSchema>;

export const movimientoSchema = z
  .object({
    bolsilloId: z.string().uuid("Selecciona el bolsillo de origen."),
    tipo: z.enum(TIPOS_MOVIMIENTO),
    monto,
    bolsilloDestinoId: z.union([z.literal(""), z.string().uuid("Selecciona el bolsillo destino.")]),
    concepto: z.enum(CONCEPTOS_MOVIMIENTO),
    referencia: z.string().trim().max(80, "La referencia es demasiado larga."),
    motivo: z.string().trim().max(300, "El motivo es demasiado largo."),
    fecha: fechaIso,
  })
  .refine((datos) => datos.tipo !== "transferencia" || datos.bolsilloDestinoId.length > 0, {
    message: "Selecciona el bolsillo destino de la transferencia.",
    path: ["bolsilloDestinoId"],
  })
  .refine((datos) => datos.tipo === "transferencia" || datos.bolsilloDestinoId.length === 0, {
    message: "Solo las transferencias llevan bolsillo destino.",
    path: ["bolsilloDestinoId"],
  })
  .refine(
    (datos) => datos.tipo !== "transferencia" || datos.bolsilloDestinoId !== datos.bolsilloId,
    {
      message: "El bolsillo destino debe ser distinto al de origen.",
      path: ["bolsilloDestinoId"],
    },
  );

export type MovimientoInput = z.infer<typeof movimientoSchema>;

export const ajusteSaldoSchema = z.object({
  nuevoSaldo: z
    .number({ error: "Escribe el saldo real." })
    .int("El saldo debe ser un número entero.")
    .min(0, "El saldo no puede ser negativo.")
    .max(100_000_000, "El saldo es demasiado alto."),
  motivo: z
    .string()
    .trim()
    .min(1, "Explica el motivo del ajuste.")
    .max(300, "El motivo es demasiado largo."),
});

export type AjusteSaldoInput = z.infer<typeof ajusteSaldoSchema>;
