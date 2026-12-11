import { z } from "zod";

const fechaIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa una fecha válida en formato AAAA-MM-DD.");

const dosCifras = z.string().regex(/^\d{2}$/, "Usa las dos últimas cifras, de 00 a 99.");

const monto = z
  .number({ error: "Escribe un monto entero en pesos." })
  .int("El monto debe ser un número entero.")
  .min(0, "El monto no puede ser negativo.")
  .max(100_000_000, "El monto es demasiado alto.");

export const ESTADOS_RIFA = ["abierta", "cerrada"] as const;
export type EstadoRifa = (typeof ESTADOS_RIFA)[number];

export const rifaSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "Escribe el nombre de la rifa.")
    .max(80, "El nombre es demasiado largo."),
  premio: monto,
  valorBoleta: monto,
  fecha: fechaIso,
  numeroGanador: z.union([z.literal(""), dosCifras]),
  nota: z.string().trim().max(300, "La nota es demasiado larga."),
});

export type RifaInput = z.infer<typeof rifaSchema>;

export const rifaEdicionSchema = rifaSchema.extend({
  recaudo: monto,
  ganancia: monto,
  estado: z.enum(ESTADOS_RIFA),
});

export type RifaEdicionInput = z.infer<typeof rifaEdicionSchema>;

export const boletaRifaSchema = z.object({
  numero: dosCifras,
  socioId: z.union([z.literal(""), z.string().uuid("Selecciona un socio válido.")]),
  pagada: z.boolean(),
});

export type BoletaRifaInput = z.infer<typeof boletaRifaSchema>;
