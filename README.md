# NatilleraApp

Aplicación web mobile-first para administrar una natillera: ahorros y mora, polla, rifas, préstamos, bolsillos de banco, liquidación anual y auditoría.

- Idioma: español (Colombia)
- Moneda: pesos colombianos enteros (COP, sin centavos)
- Zona horaria: `America/Bogota`
- Periodos: diciembre a noviembre, 12 cuotas mensuales

> **Estado:** Sprints 0, 1, 2, 3 y 4 completados sobre **Supabase**. El Sprint 4 cerró la **liquidación del periodo** para admin y socios, los **estados de cuenta en PDF** (por socio y resumen general), las **exportaciones CSV** de ahorros y liquidación, y la pantalla de **auditoría y papelera** con filtros del historial y restauración de registros eliminados lógicamente. Todos los módulos del alcance están implementados.

## Stack

| Capa            | Tecnología                                               |
| --------------- | -------------------------------------------------------- |
| Framework       | Next.js 15 (App Router, RSC) + TypeScript                |
| Estilos         | Tailwind CSS v4 + shadcn/ui (`base-nova`, Base UI)       |
| Datos           | Supabase PostgreSQL + Drizzle ORM                        |
| Autenticación   | Better Auth (usuario + contraseña, sin registro público) |
| Formularios     | React Hook Form + Zod                                    |
| Tablas          | TanStack Table                                           |
| Estado servidor | TanStack Query                                           |
| Estado cliente  | Zustand (reservado para el editor de matrices)           |
| Pruebas         | Vitest + Playwright                                      |
| Calidad         | Biome (lint + formato)                                   |

## Requisitos

- Node.js 22+
- Proyecto **Supabase** (PostgreSQL 15+) o un PostgreSQL local equivalente
- npm

## Puesta en marcha

```bash
npm install
copy .env.example .env.local   # Windows
cp .env.example .env.local     # macOS / Linux
npm run db:migrate
npm run db:seed
npm run dev
```

La app queda en <http://localhost:3000> y redirige según el rol.

### Cuentas demo

| Rol           | Usuario | Contraseña  |
| ------------- | ------- | ----------- |
| Administrador | `admin` | `Admin123!` |
| Socio         | `socio` | `Socio123!` |

La semilla crea:

- Periodo `Natillera 2025-2026` (cerrado) y `Natillera 2026-2027` (activo).
- 25 socios ficticios con **25 números de polla dispersos** entre los 100 posibles (`03`, `07`, `11`, …).
- Cuota de ahorro demo de `$50.000`, mora base `$5.000` y polla `$10.000`.
- Préstamos demo con abonos (cartera activa y préstamos ya pagados) y dos bolsillos por periodo (`Efectivo` y `Cuenta Bancolombia`) con movimientos espejo para que la conciliación cuadre en cero.

## Variables de entorno

Ver `.env.example`. Las obligatorias son:

| Variable              | Uso                                                                   |
| --------------------- | --------------------------------------------------------------------- |
| `DATABASE_URL`        | Conexión de la app: **transaction pooler** de Supabase (puerto 6543)  |
| `DIRECT_URL`          | Conexión para migraciones: **session pooler** o directa (puerto 5432) |
| `BETTER_AUTH_SECRET`  | Secreto de sesiones (mínimo 32 caracteres)                            |
| `BETTER_AUTH_URL`     | URL pública del servidor de auth                                      |
| `NEXT_PUBLIC_APP_URL` | URL pública de la app                                                 |

`.env.local` nunca se versiona.

La variable opcional `E2E=1` desactiva el _rate limiting_ de Better Auth. Solo se usa al correr Playwright contra un build de producción; no debe definirse en un entorno real.

### Base de datos (Supabase)

La base definitiva es **Supabase PostgreSQL**. Las tablas se crean con Drizzle, no con el editor SQL.

1. En el dashboard del proyecto: **Connect** (o _Settings → Database → Connection string_).
2. Copiar el **transaction pooler** (6543) en `DATABASE_URL`.
3. Copiar el **session pooler** o la conexión directa (5432) en `DIRECT_URL`.
4. `npm run db:migrate` y `npm run db:seed`.

El cliente de base de datos usa `pg.Pool` (node-postgres). Se cambió desde postgres.js porque el transaction pooler de Supabase en el puerto 6543 se bloquea cuando postgres.js encola consultas concurrentes; `pg` las maneja sin problema. No hay RLS de Supabase: la autenticación es Better Auth y el aislamiento por socio se aplica en el servidor.

## Scripts

| Comando               | Descripción                               |
| --------------------- | ----------------------------------------- |
| `npm run dev`         | Servidor de desarrollo (Turbopack)        |
| `npm run build`       | Build de producción                       |
| `npm start`           | Servidor de producción                    |
| `npm run lint`        | Biome: lint + formato (sin escribir)      |
| `npm run lint:fix`    | Biome: corrige formato y lint seguro      |
| `npm run typecheck`   | TypeScript sin emitir                     |
| `npm run test`        | Pruebas unitarias (Vitest)                |
| `npm run test:e2e`    | Pruebas end-to-end (Playwright)           |
| `npm run db:generate` | Genera migración desde `src/db/schema.ts` |
| `npm run db:migrate`  | Aplica migraciones                        |
| `npm run db:seed`     | Siembra datos demo (idempotente)          |
| `npm run db:studio`   | Drizzle Studio                            |

## Estructura

```
src/
  app/
    (auth)/login          Login público
    (app)/                Área autenticada con shell
      admin/              Panel y módulos del administrador
      mi/                 Vistas de solo lectura del socio
      design/             Sistema de diseño
    api/auth/[...all]/    Handler de Better Auth
    api/pdf/              Estado de cuenta por socio y resumen de liquidación (PDF)
    api/exportar/         Exportaciones CSV de ahorros y liquidación
  components/
    auth/                 Formulario de login
    brand/                Logo
    common/               Tarjetas, placeholders, helpers
    layout/               AppShell, navegación, selector de periodo
    polla/                Padrón 00–99 y diálogo de sorteos
    rifas/                Lista de rifas, boletas y reparto
    prestamos/            Préstamos, abonos y diálogos
    banco/                Bolsillos, movimientos, ajustes y conciliación
    socios/               Formulario, selector de número y papelera de socios
    auditoria/            Papelera general del periodo
    ui/                   Componentes shadcn/ui (Base UI)
  db/
    schema.ts             Esquema Drizzle
    seed.ts               Semilla demo
  lib/                    Auth, sesión, permisos, dinero, periodos, CSV
  modules/
    ahorros/domain/       Reglas de mora y tests
    auditoria/            Consultas del historial y de la papelera general
    banco/                Conciliación esperada y tests
    liquidacion/          Cálculo, estado de cuenta, PDF y tests
    polla/                Números 00–99, sorteos y premios
    prestamos/            Interés, saldo de capital y tests
    rifas/                Reparto de boletas y ganancia
    socios/               Papelera y consultas de socios
drizzle/                  Migraciones SQL generadas
e2e/                      Pruebas Playwright
```

## Reglas de negocio implementadas

- **Socios:** alta, edición, retiro, baja del periodo y eliminación global del registro, todo con auditoría y baja lógica. El número de polla se elige con un selector 00–99 que marca los ocupados; el retiro conserva el número y la baja del periodo lo libera sin borrar el historial. La papelera de `/admin/socios` lista los socios eliminados globalmente y las asignaciones quitadas del periodo; al restaurar se validan de nuevo el nombre y la disponibilidad del número, y no se reviven bajas anteriores hechas por separado.
- **Números de polla:** cada socio elige un número del **00 al 99**. No son consecutivos ni dependen de la cantidad de socios: con 25 socios hay 25 ocupados y 75 libres. Un número es único por periodo y siempre se guarda con dos cifras (`7` → `07`).
- Cálculo de mora sugerida: hasta el día 20 `$0`; días 21–23 `$5.000`; desde el 24, `$5.000 + $1.000` por día adicional.
- Cálculo de los 12 meses del periodo (diciembre–noviembre) con día de pago configurable.
- Último viernes de cada mes para los sorteos de polla.
- Toda cifra monetaria se guarda y opera como entero COP.
- **Sorteos de polla:** un resultado por mes. El admin registra las dos últimas cifras de la Lotería de Medellín y el sistema busca al socio con ese número. El recaudo sugerido es socios activos × valor de la polla. Si el ganador existe y estaba al día (pagó su polla del mes), el premio sugerido es la mitad del recaudo y la otra mitad pasa a ganancia; si no cayó o el ganador no estaba al día, todo el recaudo es ganancia. Premio y ganancia se pueden sobrescribir; el resultado se puede editar o borrar (baja lógica).
- **Rifas:** 100 números (00–99) sin repetir y repartidos entre los socios activos: cada uno recibe su número de polla más números libres al azar hasta `floor(100 / socios)`. Con 25 socios son 4 boletas por cabeza y los sobrantes se asignan a los primeros. El admin puede cambiar el dueño de una boleta, marcarla pagada, reassignar al azar, editar la rifa y darla de baja. La ganancia de la rifa se reparte por igual.
- **Polla y rifas del socio:** el socio consulta el padrón completo, los sorteos y premios, sus boletas, lo que debe y su parte de la ganancia en modo solo lectura.
- **Préstamos:** capital y tasa mensual por préstamo (5% por defecto, editable). El interés sugerido se calcula sobre el saldo de capital y es ganancia común. Los abonos registran interés y/o capital; el saldo de capital se mantiene al día y un préstamo queda pagado cuando llega a cero. El capital original solo se cambia si aún no hay abonos. Todo se puede editar o dar de baja con auditoría, y el socio ve sus préstamos y abonos en solo lectura.
- **Banco y conciliación:** bolsillos por periodo (`efectivo`, `banco`, `billetera`, `otro`) con saldo mantenido por movimientos de ingreso, egreso y transferencia. Un ajuste de saldo deja un movimiento auditado; eliminar un movimiento revierte los saldos y un bolsillo solo se elimina si está en cero. La conciliación compara el dinero en bolsillos contra lo registrado (ahorros, polla, rifas pagadas, mora pagada, intereses, capital recuperado, menos premios de polla/rifas y capital prestado, más movimientos manuales de gasto/ajuste/otro). La cartera prestada es la suma de los saldos de capital.
- **Liquidación:** `ahorros acumulados + parte igual de las ganancias comunes − deudas pendientes`. Las ganancias comunes son mora recaudada, ganancia de polla, ganancia de rifas e intereses cobrados de préstamos; se reparten solo entre socios activos (los retirados conservan sus ahorros pero no reciben ganancias). Las deudas son ahorro y polla sin pagar, mora pendiente guardada, saldo de préstamos y boletas de rifa sin pagar. Durante el periodo activo es una proyección con las cuotas vencidas; al pasar a liquidación o cierre se incluyen todas las cuotas pendientes del año. Los premios de polla no se suman (ya se pagaron). El admin ve el cierre de todos los socios y controla el cambio de estado; el socio ve su proyección en solo lectura.
- **Estados de cuenta y exportaciones:** el admin descarga estados de cuenta PDF por socio y un resumen general de la liquidación desde `/admin/liquidacion`, y exporta la matriz de ahorros y la liquidación a CSV desde sus vistas. El socio descarga su propio estado de cuenta desde `/mi/liquidacion` y no puede acceder a datos de otros socios (los endpoints validan sesión y propiedad). Los CSV usan UTF-8 con BOM y separador `;` para abrirlos directamente en Excel.
- **Auditoría y papelera:** `/admin/auditoria` muestra el historial de cambios con usuario, fecha, acción, tabla y detalle antes/después en JSON, con filtros por tabla, acción y rango de fechas en hora de Bogotá. La pestaña de papelera reúne socios, asignaciones del periodo, pagos, movimientos de banco, sorteos, préstamos con sus abonos y rifas con sus boletas. Restaurar valida que el periodo esté activo y que no haya conflictos (pago duplicado, mes de sorteo ocupado, saldo insuficiente, etc.), reaplica los efectos en saldos o capital y deja registro en auditoría.

## Sprints

| Sprint | Alcance                                                | Estado |
| ------ | ------------------------------------------------------ | ------ |
| 0      | Fundaciones: DB, auth, diseño, shell, docs             | ✅     |
| 1      | Socios, configuración, ahorros y mora, administradores | ✅     |
| 2      | Polla (sorteos) y rifas                                | ✅     |
| 3      | Préstamos y banco/conciliación                         | ✅     |
| 4      | Liquidación, PDF, auditoría, exportaciones             | ✅     |

## Git

Repositorio remoto: <https://github.com/dzuluaga23/Natillera>. Cada sprint se cierra con commits atómicos y un tag (`sprint-0`, `sprint-1`, …) y push a `main`.

## Documentación para agentes

Ver [`AGENTS.md`](./AGENTS.md) para contexto técnico, convenciones y estado del proyecto.
