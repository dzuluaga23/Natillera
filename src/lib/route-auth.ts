import { getSession } from "@/lib/session";

export type SesionValida = NonNullable<Awaited<ReturnType<typeof getSession>>>;

/**
 * Sesión válida para endpoints (descargas). Rechaza sesiones sin autenticar y
 * cuentas que todavía deben cambiar la contraseña temporal.
 */
export async function sesionActiva(): Promise<SesionValida | null> {
  const session = await getSession();

  if (!session || session.user.mustChangePassword) return null;

  return session;
}
