import { and, eq, isNull } from "drizzle-orm";
import { KeyRound, ShieldCheck, UserRound, Users } from "lucide-react";
import type { Metadata } from "next";
import { AdminDialog } from "@/components/administradores/admin-dialog";
import { DeactivateAccessDialog } from "@/components/administradores/deactivate-access-dialog";
import { RemoveAdminDialog } from "@/components/administradores/remove-admin-dialog";
import { ResetPasswordDialog } from "@/components/administradores/reset-password-dialog";
import { SocioAccessDialog } from "@/components/administradores/socio-access-dialog";
import { StatCard } from "@/components/common/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { db } from "@/db";
import { socios, user } from "@/db/schema";
import { formatNumber } from "@/lib/money";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Administradores y accesos",
};

const MAX_ADMINS = 3;

export default async function AdministradoresPage() {
  const session = await requireAdmin();

  const [admins, accesos, todosLosSocios] = await Promise.all([
    db
      .select({
        id: user.id,
        nombre: user.name,
        username: user.username,
        email: user.email,
        mustChangePassword: user.mustChangePassword,
      })
      .from(user)
      .where(and(eq(user.role, "admin"), isNull(user.deletedAt)))
      .orderBy(user.name),
    db
      .select({
        id: user.id,
        nombre: user.name,
        username: user.username,
        socioId: user.socioId,
        mustChangePassword: user.mustChangePassword,
        socioNombre: socios.nombre,
      })
      .from(user)
      .leftJoin(socios, eq(user.socioId, socios.id))
      .where(and(eq(user.role, "socio"), isNull(user.deletedAt)))
      .orderBy(user.name),
    db
      .select({ id: socios.id, nombre: socios.nombre })
      .from(socios)
      .where(isNull(socios.deletedAt))
      .orderBy(socios.nombre),
  ]);

  const sociosConAcceso = new Set(
    accesos.map((acceso) => acceso.socioId).filter((id): id is string => Boolean(id)),
  );
  const sociosSinAcceso = todosLosSocios
    .filter((socio) => !sociosConAcceso.has(socio.id))
    .map((socio) => ({ socioId: socio.id, nombre: socio.nombre }));

  const puedeCrear = admins.length < MAX_ADMINS;

  return (
    <div>
      <PageHeader
        eyebrow="Administradores"
        icon={ShieldCheck}
        title="Administradores y accesos"
        description="Máximo 3 administradores con los mismos permisos y mínimo 1. También puedes crear o desactivar los accesos de solo lectura de los socios."
        actions={
          <>
            <SocioAccessDialog sociosDisponibles={sociosSinAcceso} />
            <AdminDialog puedeCrear={puedeCrear} adminsActuales={admins.length} />
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Administradores"
          value={`${formatNumber(admins.length)} de ${MAX_ADMINS}`}
          hint={puedeCrear ? "Puedes crear otro" : "Límite alcanzado"}
          icon={ShieldCheck}
          tone="olive"
        />
        <StatCard
          label="Accesos de socios"
          value={formatNumber(accesos.length)}
          hint="Solo lectura de sus datos"
          icon={Users}
          tone="brown"
        />
        <StatCard
          label="Socios sin acceso"
          value={formatNumber(sociosSinAcceso.length)}
          hint="Puedes darles acceso"
          icon={UserRound}
        />
        <StatCard
          label="Claves temporales"
          value={formatNumber(
            admins.filter((item) => item.mustChangePassword).length +
              accesos.filter((item) => item.mustChangePassword).length,
          )}
          hint="Deben cambiarla al entrar"
          icon={KeyRound}
        />
      </div>

      <section className="mt-6 rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-heading text-lg font-semibold">Administradores</h3>
            <p className="text-xs text-muted-foreground">
              Todos tienen los mismos permisos. No puedes quitarte a ti mismo ni dejar el sistema
              sin administrador.
            </p>
          </div>
          <Badge variant="outline">{formatNumber(admins.length)} activos</Badge>
        </div>

        <div className="mt-3">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Administrador</TableHead>
                <TableHead>Usuario</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {admins.map((admin) => (
                <TableRow key={admin.id}>
                  <TableCell>
                    <span className="block font-medium">{admin.nombre}</span>
                    <span className="block text-xs text-muted-foreground">{admin.email}</span>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{admin.username}</TableCell>
                  <TableCell>
                    <Badge variant={admin.mustChangePassword ? "outline" : "secondary"}>
                      {admin.mustChangePassword ? "Clave temporal" : "Activo"}
                    </Badge>
                    {admin.id === session.user.id && (
                      <Badge variant="outline" className="ml-1">
                        Tú
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <ResetPasswordDialog
                        usuarioId={admin.id}
                        nombre={admin.nombre}
                        username={admin.username ?? ""}
                      />
                      <RemoveAdminDialog
                        usuarioId={admin.id}
                        nombre={admin.nombre}
                        username={admin.username ?? ""}
                        esUnoMismo={admin.id === session.user.id}
                        ultimoAdmin={admins.length <= 1}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      <section className="mt-6 rounded-xl bg-card p-4 ring-1 ring-border sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-heading text-lg font-semibold">Accesos de socios</h3>
            <p className="text-xs text-muted-foreground">
              Los socios solo pueden consultar sus ahorros, su mora y la polla general.
            </p>
          </div>
          <Badge variant="outline">{formatNumber(accesos.length)} activos</Badge>
        </div>

        {accesos.length === 0 ? (
          <div className="mt-3 rounded-lg border border-dashed border-border bg-background/60 p-6 text-center">
            <UserRound className="mx-auto size-6 text-secondary" />
            <p className="mt-2 text-sm font-medium">Ningún socio tiene acceso todavía</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Usa «Dar acceso a socio» para crear su usuario de solo lectura.
            </p>
          </div>
        ) : (
          <div className="mt-3">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Socio</TableHead>
                  <TableHead>Usuario</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accesos.map((acceso) => (
                  <TableRow key={acceso.id}>
                    <TableCell className="font-medium">
                      {acceso.socioNombre ?? acceso.nombre}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{acceso.username}</TableCell>
                    <TableCell>
                      <Badge variant={acceso.mustChangePassword ? "outline" : "secondary"}>
                        {acceso.mustChangePassword ? "Clave temporal" : "Activo"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <ResetPasswordDialog
                          usuarioId={acceso.id}
                          nombre={acceso.socioNombre ?? acceso.nombre}
                          username={acceso.username ?? ""}
                        />
                        <DeactivateAccessDialog
                          usuarioId={acceso.id}
                          nombre={acceso.socioNombre ?? acceso.nombre}
                          username={acceso.username ?? ""}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {sociosSinAcceso.length > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">
            {formatNumber(sociosSinAcceso.length)} socio(s) todavía no tienen acceso. Puedes crearlo
            cuando lo necesiten.
          </p>
        )}
      </section>
    </div>
  );
}
