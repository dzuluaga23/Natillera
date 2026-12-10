import { z } from "zod";

export const configuracionSchema = z.object({
  diaPago: z
    .number({ error: "El día de pago debe ser un número." })
    .int("El día de pago debe ser un número entero.")
    .min(1, "El día de pago va del 1 al 31.")
    .max(31, "El día de pago va del 1 al 31."),
  moraBase: z
    .number({ error: "La mora base debe ser un número." })
    .int("La mora base debe ser un entero.")
    .min(0, "La mora base no puede ser negativa.")
    .max(10_000_000, "La mora base es demasiado alta."),
  moraDiasBase: z
    .number({ error: "Los días de gracia deben ser un número." })
    .int("Los días de gracia deben ser un entero.")
    .min(0, "Los días de gracia no pueden ser negativos.")
    .max(31, "Los días de gracia son demasiados."),
  moraPorDia: z
    .number({ error: "La mora por día debe ser un número." })
    .int("La mora por día debe ser un entero.")
    .min(0, "La mora por día no puede ser negativa.")
    .max(1_000_000, "La mora por día es demasiado alta."),
  valorPolla: z
    .number({ error: "El valor de la polla debe ser un número." })
    .int("El valor de la polla debe ser un entero.")
    .min(0, "El valor de la polla no puede ser negativo.")
    .max(10_000_000, "El valor de la polla es demasiado alto."),
  interesPrestamo: z
    .number({ error: "El interés debe ser un número." })
    .int("El interés debe ser un entero.")
    .min(0, "El interés no puede ser negativo.")
    .max(100, "El interés no puede superar el 100%."),
});

export type ConfiguracionInput = z.infer<typeof configuracionSchema>;

export const nuevoPeriodoSchema = z.object({
  anioInicio: z
    .number({ error: "Escribe el año de inicio." })
    .int("El año debe ser un número entero.")
    .min(2020, "El año debe ser 2020 o posterior.")
    .max(2100, "El año es demasiado lejano."),
  /** Si hay un periodo activo, pasarlo a en_liquidacion antes de crear el nuevo. */
  cerrarActivo: z.boolean().default(false),
});

export type NuevoPeriodoInput = z.infer<typeof nuevoPeriodoSchema>;

export const ESTADOS_PERIODO = ["activo", "en_liquidacion", "cerrado"] as const;
export type EstadoPeriodo = (typeof ESTADOS_PERIODO)[number];

export const estadoPeriodoSchema = z.object({
  estado: z.enum(ESTADOS_PERIODO),
  confirmar: z.boolean().default(false),
});
