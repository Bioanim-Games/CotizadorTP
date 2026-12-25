# Cotizador e Inventario — Toño Persianas

Aplicación web progresiva (**PWA**, *mobile-first*) 100% en español para **Toño Persianas** (Dueño y Operador), que integra **Gestión de Inventario** (existencias, custodia de herramientas, historial de compras y carga masiva segura desde Excel/CSV) y **Cotizador de Persianas** (*Modo Rápido*, cotizador formal no lineal de 4 pasos, motor de rotación/lienzos/multi-persiana, BOM dinámico y generación de PDF).

---

## Estructura del Repositorio

```text
cotizador-tono-persianas/
├── GEMINI.md                         # Reglas de ingeniería del repositorio
├── specs/                            # Especificaciones técnicas (API y UI)
├── cotizador-tono-persianas-api/     # Backend FastAPI (Python 3.14 + uv + SQLAlchemy + Alembic + WeasyPrint)
└── cotizador-tono-persianas-ui/      # Frontend PWA (React 19 + TypeScript + Vite 8 + Tailwind v4 + Dexie + jsPDF)
```

> **Privacidad de cotizaciones**: Los PDFs generados en el servidor se archivan en `cotizador-tono-persianas-api/storage/pdfs/` (configurable con `PDF_STORAGE_DIR`), carpeta ignorada explícitamente en `.gitignore` para que nunca se suban a GitHub.

---

## Ejecución Local (Modo Desarrollo — Sin Supabase Requerido)

Por defecto, la API usa SQLite local (`dev_local.db`, ignorado por Git) con `AUTH_DEV_MODE=true` para probar todo de inmediato antes de conectar Supabase.

### 1. Iniciar el Backend (FastAPI)
```bash
cd cotizador-tono-persianas-api
uv sync
uv run uvicorn api.main:app --reload --host 0.0.0.0 --port 8000
```
- Salud de la API: `http://localhost:8000/api/v1/health`
- Documentación interactiva: `http://localhost:8000/docs`

### 2. Iniciar el Frontend (React + Vite PWA)
```bash
cd cotizador-tono-persianas-ui
yarn install
yarn dev --host 0.0.0.0 --port 5173
```
- Abre `http://localhost:5173` y usa **Entrar como Dueño** o **Entrar como Operador**.
- En desarrollo, Vite reenvía automáticamente `/api/*` hacia `http://127.0.0.1:8000`.

---

## Compartir Fuera de tu Red Local (Cloudflare Quick Tunnel)

Para abrir la app desde cualquier celular fuera de tu LAN con una URL HTTPS temporal (`https://<url-dinamica>.trycloudflare.com`):

```bash
# Opción 1: sin instalar nada (usando npx)
npx --yes cloudflared tunnel --url http://localhost:5173

# Opción 2: si ya instalaste el binario en ~/.local/bin/cloudflared
cloudflared tunnel --url http://localhost:5173
```

> Gracias al proxy `/api` en `vite.config.ts` y `server.allowedHosts: true`, **un solo túnel en el puerto `5173`** atiende tanto el Frontend PWA como la API de FastAPI.

---

## Conectar a Supabase (PostgreSQL + Auth Privado)

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. En **Authentication → Providers / Sign In**, desactiva **Allow new users to sign up** para que solo cuentas creadas por el Dueño puedan ingresar.
3. Crea los usuarios (Dueño y Operador) en **Authentication → Users** y anota sus UUIDs.
4. Copia `.env.example` a `.env` en ambas carpetas:
   - `cotizador-tono-persianas-api/.env`: configura `DATABASE_URL` (`postgresql+psycopg://...`), `SUPABASE_URL`, `SUPABASE_JWT_SECRET` y `AUTH_DEV_MODE=false`.
   - `cotizador-tono-persianas-ui/.env`: configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (y `VITE_API_BASE_URL` en producción).
5. Aplica las migraciones de PostgreSQL (tablas, vista de precios máximos de 6 meses y triggers de inmutabilidad `VENDIDA`):
   ```bash
   cd cotizador-tono-persianas-api
   uv run alembic upgrade head
   ```
6. Registra los UUIDs de Supabase Auth en la tabla `user_profiles` con rol `'owner'` o `'operator'`.

---

## Comandos de Verificación

- **Backend (`cotizador-tono-persianas-api/`)**:
  ```bash
  uv run pytest -v
  ```
- **Frontend (`cotizador-tono-persianas-ui/`)**:
  ```bash
  yarn lint
  yarn build
  yarn dev
  ```
