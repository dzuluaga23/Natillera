import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CambiarClaveForm } from "@/components/auth/cambiar-clave-form";
import { Logo } from "@/components/brand/logo";
import { rutaInicio } from "@/lib/permissions";
import { getSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Cambiar contraseña",
};

export default async function CambiarClavePage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  if (!session.user.mustChangePassword) {
    redirect(rutaInicio(session.user.role));
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-5 py-10">
      <div className="mb-8">
        <Logo />
      </div>
      <CambiarClaveForm
        nombre={session.user.name.split(" ")[0] ?? session.user.name}
        destino={rutaInicio(session.user.role)}
      />
    </div>
  );
}
