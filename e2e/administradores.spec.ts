import { expect, type Page, test } from "@playwright/test";

async function iniciarSesion(page: Page, usuario: string, clave: string) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(usuario);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("el admin ve administradores y accesos de socios", async ({ page }) => {
  await iniciarSesion(page, "admin", "Admin123!");
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/administradores");

  await expect(page.getByRole("heading", { name: "Administradores y accesos" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Administradores", level: 3 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Accesos de socios", level: 3 })).toBeVisible();
  await expect(page.getByText("Ana María Restrepo").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Nuevo administrador" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Dar acceso a socio" })).toBeEnabled();
});

test("el admin abre el restablecimiento de contraseña sin guardar", async ({ page }) => {
  await iniciarSesion(page, "admin", "Admin123!");
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/administradores");

  await page.getByRole("button", { name: /Cambiar contraseña de Administrador/ }).click();

  const dialogo = page.getByRole("dialog");
  await expect(dialogo).toBeVisible();
  await expect(dialogo.getByRole("heading", { name: "Restablecer contraseña" })).toBeVisible();
  await expect(dialogo.getByText(/Se cerrarán las sesiones abiertas/)).toBeVisible();

  await dialogo.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
