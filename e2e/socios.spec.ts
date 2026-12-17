import { expect, type Page, test } from "@playwright/test";
import { idPeriodoE2E, limpiarSocioE2E } from "./db";

async function iniciarSesion(page: Page, usuario: string, clave: string) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(usuario);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("el admin ve la lista de socios y el selector de números", async ({ page }) => {
  await iniciarSesion(page, "admin", "Admin123!");
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/socios");

  await expect(page.getByRole("heading", { name: "Socios y números" })).toBeVisible();
  await expect(page.getByText("25 en la lista")).toBeVisible();
  await expect(page.getByText("Ana María Restrepo", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Nuevo socio" }).click();

  // Los números ocupados se deshabilitan; los libres se pueden elegir.
  await expect(page.getByRole("button", { name: /Número 03, ocupado por/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Elegir el número 04" })).toBeEnabled();
});

test("el admin quita un socio del periodo, lo restaura, lo elimina globalmente y lo restaura", async ({
  page,
}, testInfo) => {
  // Se usa el periodo anterior para no alterar el conteo de 25 socios del periodo activo.
  const periodoAnteriorId = await idPeriodoE2E("cerrado");
  const esMovil = testInfo.project.name === "movil";
  const nombre = `Socio Papelera E2E ${esMovil ? "Móvil" : "Escritorio"}`;
  const numero = esMovil ? "04" : "05";

  await limpiarSocioE2E(nombre);

  try {
    await iniciarSesion(page, "admin", "Admin123!");
    await expect(page).toHaveURL(/\/admin$/);

    await page.goto(`/admin/socios?periodo=${periodoAnteriorId}`);
    await expect(page.getByRole("heading", { name: "Socios y números" })).toBeVisible();

    await page.getByRole("button", { name: "Nuevo socio" }).click();
    const dialogoCrear = page.getByRole("dialog");
    await expect(dialogoCrear.getByRole("heading", { name: "Nuevo socio" })).toBeVisible();
    await dialogoCrear.getByLabel("Nombre completo").fill(nombre);
    await dialogoCrear.getByRole("button", { name: `Elegir el número ${numero}` }).press("Enter");
    await dialogoCrear.getByRole("button", { name: "Crear socio" }).press("Enter");
    await expect(page.getByText("Socio agregado al periodo")).toBeVisible();

    const fila = page.locator("tr").filter({ hasText: nombre });
    await expect(fila).toBeVisible();

    // Quitar del periodo: sale de la lista y aparece en la papelera del periodo.
    await fila.getByRole("button", { name: `Quitar a ${nombre} del periodo` }).click();
    const dialogoQuitar = page.getByRole("dialog");
    await dialogoQuitar.getByRole("button", { name: "Quitar del periodo" }).press("Enter");
    await expect(page.getByText(`${nombre} ya no está en el periodo`)).toBeVisible();
    await expect(page.locator("tr").filter({ hasText: nombre })).toHaveCount(0);

    const papelera = page.locator("#papelera-socios");
    const restaurarPeriodo = papelera.getByRole("button", {
      name: `Restaurar a ${nombre} en el periodo`,
    });
    await expect(restaurarPeriodo).toBeVisible();
    await restaurarPeriodo.click();
    await expect(page.getByText("Socio restaurado en el periodo")).toBeVisible();
    await expect(page.locator("tr").filter({ hasText: nombre })).toBeVisible();

    // Eliminar del registro: sale del periodo y queda en la papelera global.
    await page
      .locator("tr")
      .filter({ hasText: nombre })
      .getByRole("button", { name: `Eliminar a ${nombre} del registro` })
      .click();
    const dialogoEliminar = page.getByRole("dialog");
    await expect(
      dialogoEliminar.getByRole("heading", { name: `Eliminar a ${nombre} del registro` }),
    ).toBeVisible();
    await dialogoEliminar.getByRole("button", { name: "Eliminar socio" }).press("Enter");
    await expect(page.getByText("Socio eliminado a la papelera")).toBeVisible();
    await expect(page.locator("tr").filter({ hasText: nombre })).toHaveCount(0);

    const restaurarGlobal = papelera.getByRole("button", {
      name: `Restaurar a ${nombre}`,
      exact: true,
    });
    await expect(restaurarGlobal).toBeVisible();
    await restaurarGlobal.click();
    await expect(page.getByText("Socio restaurado", { exact: true })).toBeVisible();
    await expect(page.locator("tr").filter({ hasText: nombre })).toBeVisible();
  } finally {
    await limpiarSocioE2E(nombre);
  }
});
