# Instructivo de Configuración de Supabase — ACJ

Este documento detalla cómo preparar la base de datos PostgreSQL, autenticación, Storage privado y Edge Functions en Supabase para el funcionamiento completo de **ACJ**.

---

## 1. Crear el proyecto en Supabase

1. Ingresar a [Supabase Dashboard](https://supabase.com/dashboard) y crear un nuevo proyecto (ej. `acj-produccion`).
2. Elegir región cercana (ej. `South America (São Paulo)` `sa-east-1`).
3. Guardar la contraseña de base de datos en un gestor seguro.

---

## 2. Ejecutar las migraciones SQL versionadas

Las migraciones están en `supabase/migrations/`:

1. `202612040001_initial_schema.sql` — Tablas, enums, secuencias de numeración, índices y configuración inicial.
2. `202612040002_rls_policies.sql` — Funciones auxiliares `SECURITY DEFINER` y políticas RLS estrictas por rol.
3. `202612040003_storage_and_triggers.sql` — Buckets privados de Storage, políticas de archivos, triggers de auditoría, notificaciones automáticas y RPC `generate_document_number` / `sync_user_reminders`.

### Opción A — Con Supabase CLI (recomendado)

```bash
supabase login
supabase link --project-ref <TU_PROJECT_REF>
supabase db push
```

### Opción B — Desde SQL Editor en Supabase Dashboard

Ejecutar el contenido de los tres archivos en orden exacto (`0001`, luego `0002`, luego `0003`) dentro de **SQL Editor**.

---

## 3. Deshabilitar registro público y crear el primer Administrador

1. En Supabase Dashboard ir a **Authentication → Providers → Email** (y **Authentication → Settings**).
2. Desactivar **"Allow new users to sign up"** (o *Enable signups = OFF*), ya que las cuentas en ACJ las crea exclusivamente el Administrador.
3. Para crear el **primer usuario Administrador**:
   - Ir a **Authentication → Users → Add user → Create new user**.
   - Ingresar el correo y contraseña del administrador inicial y marcar **Auto Confirm User**.
   - El trigger `on_auth_user_created` detectará que la tabla `profiles` está vacía y le asignará automáticamente el rol `admin`.

---

## 4. Desplegar la Edge Function `admin-users`

La creación e invitación de usuarios adicionales desde el módulo **Equipo** se realiza en el servidor mediante la Edge Function `supabase/functions/admin-users/index.ts`, manteniendo `SUPABASE_SERVICE_ROLE_KEY` fuera del navegador.

```bash
supabase functions deploy admin-users
```

> Supabase inyecta automáticamente `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` en el entorno de Edge Functions. Nunca copies `service_role` al `.env` del frontend.

---

## 5. Verificación de Storage Privado

La migración `0003` crea automáticamente 4 buckets **privados** (`public = false`):

- `company-assets` (logotipo de ACJ)
- `project-files` (adjuntos de proyectos)
- `task-files` (fotografías y archivos de tareas)
- `document-files` (fotografías y adjuntos de documentos)

Ningún archivo se expone mediante URLs públicas permanentes; el frontend solicita URLs firmadas temporales (`createSignedUrl`) validadas por las políticas RLS de `storage.objects`.

---

## 6. Variables de entorno del frontend (`.env`)

En **Project Settings → API** copiar:

- `Project URL` → `VITE_SUPABASE_URL`
- `anon` / `publishable` key → `VITE_SUPABASE_ANON_KEY`

---

## 7. Copias de seguridad y recuperación

1. **Desde ACJ (Configuración → Copias de seguridad)**: los administradores pueden descargar en cualquier momento un respaldo completo en JSON de los datos operativos.
2. **Desde Supabase**: habilitar Point-in-Time Recovery (PITR) o copias diarias en **Database → Backups**.
3. **Respaldo manual por CLI**:
   ```bash
   supabase db dump --linked -f acj_backup.sql
   ```
