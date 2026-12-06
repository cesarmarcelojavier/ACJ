# Instructivo de Despliegue en Vercel y GitHub — ACJ

---

## 1. Preparar el repositorio en GitHub

1. Inicializar Git en `C:\ACJ` (si aún no se inicializó):
   ```bash
   git init
   git add .
   git commit -m "Inicialización de plataforma ACJ"
   ```
2. Crear un repositorio privado en GitHub (ej. `acj-plataforma`).
3. Vincular y subir el código:
   ```bash
   git remote add origin https://github.com/<tu-usuario>/acj-plataforma.git
   git branch -M main
   git push -u origin main
   ```

> Verificá que `.env` esté ignorado por `.gitignore` y nunca subas claves reales al repositorio.

---

## 2. Desplegar en Vercel

1. Ingresar a [Vercel](https://vercel.com) y seleccionar **Add New → Project**.
2. Importar el repositorio `acj-plataforma` desde GitHub.
3. Confirmar la configuración detectada:
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. En **Environment Variables**, agregar:
   - `VITE_SUPABASE_URL` = URL de tu proyecto Supabase
   - `VITE_SUPABASE_ANON_KEY` = Clave pública `anon` de Supabase
   - `VITE_APP_TIMEZONE` = `America/Argentina/Buenos_Aires`
   - `VITE_APP_URL` = URL final de tu dominio (ej. `https://gestion.tudominio.com`)
5. Hacer clic en **Deploy**.

El archivo `vercel.json` incluido ya configura las redirecciones SPA (`/(.*) -> /index.html`) y encabezados de seguridad HTTP (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).

---

## 3. Configurar dominio personalizado

1. En Vercel, ir al proyecto → **Settings → Domains**.
2. Agregar tu dominio o subdominio (ej. `gestion.tuempresa.com`).
3. Cargar el registro DNS indicado por Vercel (`CNAME` o `A`) en tu proveedor de dominio.
4. En **Supabase Dashboard → Authentication → URL Configuration**, agregar la URL final de producción en **Site URL** y **Redirect URLs** (ej. `https://gestion.tuempresa.com/**`).
