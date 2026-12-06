# ACJ — Plataforma Integral de Gestión Técnica y Administrativa

Aplicación web corporativa para la gestión operativa de una empresa de servicios técnicos, desarrollada desde cero con **React, TypeScript, Vite, Supabase (PostgreSQL, Auth, Storage, Edge Functions)** y generación de **PDF institucionales**.

## Características principales

- **Identidad ACJ**: diseño minimalista corporativo en azul acero (`#294E79`), gris claro (`#E9EEF4`), blanco (`#FFFFFF`), gris grafito (`#354052`), verde salvia (`#657B72`) y arena (`#D5A66D`), personalizable desde Configuración.
- **Dashboard en tiempo real**: indicadores calculados directamente desde Supabase, próximas actividades, tareas pendientes/vencidas, avance de proyectos y actividad reciente.
- **Agenda**: vistas semanal y mensual, zona horaria `America/Argentina/Buenos_Aires`, colores por tipo de actividad, vinculación con clientes y proyectos, filtros y recordatorios internos.
- **Clientes**: buscador, filtros, ordenamiento, paginación, múltiples sucursales/ubicaciones y ficha con 5 pestañas (Información general, Proyectos, Agenda, Documentación e Historial unificado).
- **Proyectos y Tareas**: 3 visualizaciones (Vista general, Tablero Kanban, Listado de tareas), progreso automático por tareas completadas, comentarios, reporte de dificultades y fotografías desde celular o PC.
- **Documentación y PDF**: Trabajo propuesto, Presupuesto (con ítems dinámicos, descuentos sin impuestos automáticos y conversión directa de presupuesto aprobado a proyecto), Reporte de trabajo e Instructivos (pasos numerados automáticamente). Vista previa en vivo, historial versionado con snapshots congelados al emitir y exportación a PDF.
- **Notificaciones, Equipo y Configuración**: centro de notificaciones por destinatario, administración de roles (Administrador, Coordinador, Técnico) sin registro público, personalización de marca con vista previa en vivo, seguridad de sesiones y exportación de respaldo JSON.
- **PWA y Móvil**: navegación adaptada a celulares, carga de fotos con cámara (`capture="environment"`) y soporte instalable como Progressive Web App.

## Estructura del proyecto

```
c:\ACJ
├── public/                     # Iconos SVG corporativos ACJ y recursos estáticos
├── supabase/
│   ├── config.toml             # Configuración local de Supabase (registro público deshabilitado)
│   ├── migrations/             # Migraciones SQL versionadas (tablas, RLS, Storage, triggers)
│   └── functions/admin-users/  # Edge Function segura para alta/gestión de usuarios
├── src/
│   ├── components/             # UI reutilizable, layout, modales de tareas y documentos
│   ├── config/                 # Constantes, etiquetas, provincias y zona horaria
│   ├── contexts/               # AuthContext y CompanyContext
│   ├── integrations/supabase/  # Cliente Supabase (solo clave pública anon)
│   ├── pages/                  # Páginas de cada módulo
│   ├── services/               # Lógica de datos, Storage, actividad y PDF
│   ├── styles/                 # Tokens CSS y estilos globales
│   ├── types/                  # Tipos TypeScript de base de datos
│   └── utils/                  # Fechas Argentina y validadores
├── docs/                       # Guías de Supabase, Vercel y arquitectura técnica
├── .env.example                # Plantilla de variables de entorno
└── vercel.json                 # Configuración de rewrites y cabeceras de seguridad
```

## Requisitos y ejecución local

1. Copiar `.env.example` a `.env` y completar `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
2. Instalar dependencias:
   ```bash
   npm install
   ```
3. Iniciar entorno de desarrollo:
   ```bash
   npm run dev
   ```
4. Verificar tipos, compilación y linter:
   ```bash
   npm run typecheck
   npm run build
   npm run lint
   ```

## Guías detalladas

- [Configuración de Supabase](docs/SUPABASE_SETUP.md)
- [Despliegue en Vercel y dominio](docs/VERCEL_DEPLOY.md)
- [Documentación técnica y arquitectura](docs/ARQUITECTURA.md)
