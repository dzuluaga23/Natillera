import { z } from "zod";

const nombre = z
  .string()
  .trim()
  .min(3, "El nombre debe tener al menos 3 caracteres.")
  .max(80, "El nombre es demasiado largo.");

const usuario = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "El usuario debe tener al menos 3 caracteres.")
  .max(30, "El usuario es demasiado largo.")
  .regex(/^[a-z0-9][a-z0-9._-]*$/, "Usa solo minúsculas, números, punto, guion o guion bajo.");

const password = z
  .string()
  .min(8, "La contraseña temporal debe tener al menos 8 caracteres.")
  .max(72, "La contraseña es demasiado larga.");

const correo = z.union([z.literal(""), z.string().trim().email("Escribe un correo válido.")]);

export const nuevoAdminSchema = z.object({
  nombre,
  username: usuario,
  email: correo,
  password,
});

export type NuevoAdminInput = z.infer<typeof nuevoAdminSchema>;

export const nuevaPasswordSchema = z.object({
  password,
});

export type NuevaPasswordInput = z.infer<typeof nuevaPasswordSchema>;

export const nuevoAccesoSocioSchema = z.object({
  socioId: z.string().uuid("Selecciona un socio."),
  username: usuario,
  password,
});

export type NuevoAccesoSocioInput = z.infer<typeof nuevoAccesoSocioSchema>;
