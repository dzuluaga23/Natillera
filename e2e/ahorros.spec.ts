import { expect, type Page, test } from "@playwright/test";

async function iniciarSesion(page: Page, usuario: string, clave: string) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(usuario);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("el admin ve la matriz de ahorros y abre una cuota", async ({ page }) => {
  await iniciarSesion(page, "admin", "Admin123!");
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/ahorros");

  await expect(page.getByRole("heading", { name: "Ahorros y mora", level: 2 })).toBeVisible();
  await expect(page.getByText("Ahorro recaudado")).toBeVisible();
  await expect(page.getByText("Mora recaudada")).toBeVisible();
  await expect(page.getByText("Pagó a tiempo")).toBeVisible();

  await page
    .getByRole("button", { name: /Ana María Restrepo.*Abrir cuota/ })
    .first()
    .click();

  const dialogo = page.getByRole("dialog");
  await expect(dialogo).toBeVisible();
  await expect(dialogo.getByText("Ya pagó este mes")).toBeVisible();
  await expect(dialogo.getByText("Mora sugerida")).toBeVisible();

  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("el socio consulta sus ahorros en modo lectura", async ({ page }) => {
  await iniciarSesion(page, "socio", "Socio123!");
  await expect(page).toHaveURL(/\/mi$/);

  await page.goto("/mi/ahorros");

  await expect(page.getByRole("heading", { name: "Mis ahorros", level: 2 })).toBeVisible();
  await expect(page.getByText("Avance del periodo")).toBeVisible();
  await expect(page.getByText("Cuotas pagadas")).toBeVisible();
  await expect(page.getByRole("button", { name: "Guardar cuota" })).toHaveCount(0);
  await expect(page.getByText(/solo lectura/i)).toBeVisible();
});
