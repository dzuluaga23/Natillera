import { expect, test } from "@playwright/test";
import { CLAVE_TEMPORAL_E2E, crearAdminTemporal, eliminarAdminTemporal } from "./db";

test("obliga a cambiar la contraseña temporal antes de entrar", async ({ page }) => {
  const username = `e2e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  await crearAdminTemporal(username);

  try {
    await page.goto("/login");
    await page.getByLabel("Usuario", { exact: true }).fill(username);
    await page.getByLabel("Contraseña", { exact: true }).fill(CLAVE_TEMPORAL_E2E);
    await page.getByRole("button", { name: "Entrar" }).click();

    await expect(page).toHaveURL(/\/cambiar-clave$/);
    await expect(page.getByRole("heading", { name: "Cambia tu contraseña" })).toBeVisible();

    await page.getByLabel("Contraseña temporal actual").fill(CLAVE_TEMPORAL_E2E);
    await page.getByLabel("Nueva contraseña", { exact: true }).fill("Nueva1234!");
    await page.getByLabel("Confirmar nueva contraseña").fill("Nueva1234!");
    await page.getByRole("button", { name: "Guardar y continuar" }).click();

    await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });
    await expect(page.getByRole("heading", { name: /Hola, Admin/i })).toBeVisible();
  } finally {
    await eliminarAdminTemporal(username);
  }
});
