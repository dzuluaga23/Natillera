import { expect, type Page, test } from "@playwright/test";

async function iniciarSesion(page: Page, usuario: string, clave: string) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(usuario);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("el admin edita los parámetros del periodo y ve los ejemplos de mora", async ({ page }) => {
  await iniciarSesion(page, "admin", "Admin123!");
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/configuracion");

  await expect(page.getByRole("heading", { name: "Reglas del periodo" })).toBeVisible();
  await expect(page.getByLabel("Día de pago de cada mes")).toBeVisible();
  await expect(page.getByLabel("Mora base (COP)")).toBeVisible();
  await expect(page.getByLabel("Días de gracia para la mora base")).toBeVisible();
  await expect(page.getByLabel("Valor mensual de la polla (COP)")).toBeVisible();
  await expect(page.getByText("Ejemplo de mora con estos valores")).toBeVisible();
  await expect(page.getByText("Paga el día límite")).toBeVisible();
  await expect(page.getByRole("button", { name: "Guardar configuración" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Crear periodo" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Meses del periodo" })).toBeVisible();
});

test("el admin puede abrir el diálogo de nuevo periodo", async ({ page }) => {
  await iniciarSesion(page, "admin", "Admin123!");
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/configuracion");
  await page.getByRole("button", { name: "Crear periodo" }).click();

  const dialogo = page.getByRole("dialog");
  await expect(dialogo).toBeVisible();
  await expect(dialogo.getByRole("heading", { name: "Nuevo periodo" })).toBeVisible();
  await expect(dialogo.getByLabel(/Año en que empieza/)).toBeVisible();

  await dialogo.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
