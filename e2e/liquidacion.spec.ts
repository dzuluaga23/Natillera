import { expect, type Page, test } from "@playwright/test";

async function iniciarSesion(page: Page, usuario: string, clave: string) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(usuario);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("el admin ve la liquidación del periodo por socio", async ({ page }) => {
  await iniciarSesion(page, "admin", "Admin123!");
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/liquidacion");

  await expect(page.getByRole("heading", { name: "Cierre del periodo", level: 2 })).toBeVisible();
  await expect(page.getByText("Total a entregar")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ganancias comunes" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Deudas pendientes" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Liquidación por socio" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pasar a liquidación" })).toBeVisible();
  await expect(page.getByText("Estado del periodo")).toBeVisible();

  const fila = page.locator("tr").filter({ hasText: "Ana María Restrepo" });
  await expect(fila).toBeVisible();
  await expect(fila).toContainText("50.000");
  await expect(fila).toContainText("80.000");
  await expect(fila).toContainText("800.000");
});

test("el socio ve su liquidación en solo lectura", async ({ page }) => {
  await iniciarSesion(page, "socio", "Socio123!");
  await expect(page).toHaveURL(/\/mi$/);

  await page.goto("/mi/liquidacion");

  await expect(page.getByRole("heading", { name: "Mi liquidación", level: 2 })).toBeVisible();
  await expect(page.getByText("Ahorros acumulados")).toBeVisible();
  await expect(page.getByText("Parte de ganancias")).toBeVisible();
  await expect(page.getByText("Detalle de tus deudas")).toBeVisible();
  await expect(page.getByText("Cómo se calcula")).toBeVisible();
  await expect(page.getByText(/solo lectura/i)).toBeVisible();
  await expect(page.getByRole("button", { name: "Pasar a liquidación" })).toHaveCount(0);
  await expect(page.getByText("50.000", { exact: false }).first()).toBeVisible();
});
