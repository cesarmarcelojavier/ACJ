# Documentación Técnica y Arquitectura — ACJ

## 1. Stack tecnológico

- **Frontend:** React 19, TypeScript (modo estricto), Vite 6, React Router 7, Lucide Icons.
- **Estilos:** CSS Modules por página/componente + variables globales en `src/styles/tokens.css`.
- **Backend y Datos:** Supabase (PostgreSQL, Auth, Storage privado, Edge Functions).
- **PDF:** `jspdf` + `jspdf-autotable` con generación vectorial en el navegador e incrustación de imágenes descargadas de Storage privado.
- **PWA:** `vite-plugin-pwa` con manifiesto corporativo ACJ e íconos SVG dedicados.

## 2. Arquitectura por capas

| Capa | Ubicación | Responsabilidad |
| --- | --- | --- |
| Configuración | `src/config/constants.ts` | Zona horaria `America/Argentina/Buenos_Aires`, etiquetas, provincias, tipografías |
| Integración | `src/integrations/supabase/client.ts` | Inicialización única de Supabase Auth/DB/Storage |
| Contextos | `src/contexts/` | Estado de sesión (`AuthContext`) y marca/apariencia dinámica (`CompanyContext`) |
| Servicios | `src/services/` | Acceso a datos, Storage firmado, actividad, notificaciones, PDF |
| Componentes | `src/components/` | UI corporativa, shell responsivo, modales de tareas y documentos |
| Páginas | `src/pages/` | Módulos funcionales independientes |
| Base de datos | `supabase/migrations/` | Esquema relacional, RLS, buckets privados, triggers y RPCs |

## 3. Modelo de seguridad (RLS)

Toda regla de autorización se valida en PostgreSQL mediante Row Level Security:

- **Administrador (`admin`)**: acceso completo, gestión de equipo, permisos, configuración de empresa y eliminación de registros.
- **Coordinador (`coordinator`)**: gestión operativa de clientes, proyectos, tareas, agenda y documentación; sin acceso a modificar roles de usuarios ni configuración institucional.
- **Técnico (`technician`)**: acceso acotado a proyectos donde participa, tareas asignadas, eventos de agenda donde es responsable o participante, clientes vinculados a esos trabajos, carga de fotos/comentarios y creación de reportes de trabajo según `permissions_override`.

## 4. Versionado e inmutabilidad documental

Al emitir un documento (`issueDocumentSnapshot`), el sistema crea una fila en `document_versions` con:

- `doc_snapshot`: datos del documento en ese momento.
- `items_snapshot`: ítems y precios vigentes (en presupuestos).
- `photos_snapshot`: referencias a fotografías del documento.
- `appearance_snapshot`: colores, tipografía, logotipo y textos de encabezado/pie vigentes al momento de emisión.
- `company_snapshot`: razón social, CUIT y datos de contacto de ese momento.

De este modo, los cambios posteriores en **Configuración → Apariencia** aplican a nuevos documentos y borradores sin alterar documentos históricos ya emitidos.

## 5. Estado de implementación

### Funcionalidades completadas
- Inicialización del proyecto, identidad visual ACJ y PWA.
- Esquema completo en PostgreSQL con migraciones SQL, RLS por rol, triggers de auditoría y Storage privado.
- Edge Function `admin-users` para alta/invitación y activación de usuarios sin registro público.
- Autenticación, menú responsivo (barra lateral escritorio + navegación móvil inferior + drawer) y Dashboard en tiempo real.
- Módulo Clientes (búsqueda, filtros, ordenamiento, paginación, sucursales y ficha con 5 pestañas incluyendo historial unificado).
- Módulo Agenda (vistas semanal y mensual, zona horaria Argentina, filtros y colores por tipo).
- Módulo Proyectos y Tareas (3 vistas: general, Kanban, listado; comentarios, dificultades, fotos desde cámara y archivos).
- Módulo Documentación (Trabajo propuesto, Presupuesto con conversión a proyecto, Reporte de trabajo e Instructivos paso a paso) con vista previa, historial inmutable y exportación a PDF.
- Módulo Notificaciones (alertas automáticas por trigger, sincronización de vencimientos/agenda, lectura individual y masiva).
- Módulo Equipo y Configuración completa (perfil, empresa, apariencia con vista previa en tiempo real, seguridad y exportación de respaldo JSON).

### Consideraciones operativas pendientes de entorno del usuario
- Proveer credenciales de un proyecto Supabase real en `.env` (`VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`).
- Ejecutar las migraciones de `supabase/migrations/` y desplegar `supabase/functions/admin-users`.
- Crear el primer usuario Administrador desde el panel de Supabase Auth (con registro público deshabilitado).
