export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  changes: string[];
}

export const APP_VERSION = '1.3';

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: '1.3',
    date: '2026-12-14',
    title: 'Sincronización de ediciones en enlaces compartidos',
    changes: [
      'Los enlaces compartidos para clientes ahora muestran siempre la última versión editada y guardada del documento (contenido, ítems y fotografías), sin quedar congelados en una emisión previa.',
      'El editor guarda automáticamente los cambios pendientes al generar o copiar el enlace para cliente.',
    ],
  },
  {
    version: '1.2',
    date: '2026-12-14',
    title: 'Imágenes en enlaces compartidos de documentos para clientes',
    changes: [
      'Corrección en vista compartida y descarga PDF para incluir siempre las fotografías adjuntas en Trabajos Propuestos y demás documentos.',
      'Nueva Edge Function get-shared-document que genera URLs firmadas temporales para mostrar imágenes en enlaces de solo lectura sin exponer Storage públicamente.',
    ],
  },
  {
    version: '1.1',
    date: '2026-12-13',
    title: 'Confirmación de Agenda Semanal por correo (Resend)',
    changes: [
      'Botón "Confirmar agenda" en el módulo Agenda para enviar el resumen semanal por correo únicamente al confirmar la planificación.',
      'Edge Function notify-agenda-update integrada con Resend que incluye todos los trabajos de la semana con su estado y los trabajos finalizados pendientes de cobro de cualquier fecha.',
    ],
  },
  {
    version: '1.0',
    date: '2026-12-13',
    title: 'Lanzamiento integral de la plataforma ACJ',
    changes: [
      'Identidad institucional ACJ, panel de resumen en Dashboard y navegación responsive (escritorio, móvil y PWA).',
      'Módulo de Clientes con fichas completas, sucursales/ubicaciones múltiples e historial unificado.',
      'Módulo de Agenda semanal y mensual (zona horaria Argentina), estados (Programado, En curso, Reprogramado, Finalizado, Cancelado) y seguimiento de cobro con días de atraso.',
      'Módulo de Proyectos y Tareas con vistas Kanban, listado y resumen, comentarios, adjuntos y cálculo automático de avance.',
      'Módulo de Documentación (Trabajo propuesto, Presupuesto, Reporte de trabajo e Instructivos) con diseño editorial corporativo, paginación inteligente, exportación PDF y enlaces compartibles de solo lectura.',
      'Módulo Bóveda Segura con resguardo de accesos, credenciales y patrón de desbloqueo interactivo 3×3 con animación de reproducción.',
      'Centro de Notificaciones, gestión de Equipo y roles (Administrador, Coordinador, Técnico) y Configuración de empresa, apariencia y seguridad.',
    ],
  },
];
