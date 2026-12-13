// Supabase Edge Function: notify-agenda-update
// Envía por correo mediante Resend el resumen semanal confirmado de la agenda
// junto con todos los trabajos finalizados aún pendientes de cobro (sin importar la fecha).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface ConfirmWeeklyPayload {
  action: 'confirm_weekly_agenda';
  weekStart: string;
  weekEnd: string;
}

interface EventRow {
  id: string;
  title: string;
  description: string | null;
  event_date: string;
  start_time: string;
  end_time: string;
  event_type: string;
  location: string | null;
  notes: string | null;
  status: string;
  finished_date: string | null;
  payment_status: string | null;
  rescheduled_from_date: string | null;
  client?: { business_name?: string | null } | Array<{ business_name?: string | null }> | null;
  project?: { name?: string | null } | Array<{ name?: string | null }> | null;
  responsible_user?: { full_name?: string | null } | Array<{ full_name?: string | null }> | null;
  members?: Array<{
    profile?: { full_name?: string | null } | Array<{ full_name?: string | null }> | null;
  }> | null;
}

const STATUS_LABELS: Record<string, string> = {
  scheduled: 'Programado',
  rescheduled: 'Reprogramado',
  in_progress: 'En curso',
  completed: 'Finalizado',
  cancelled: 'Cancelado',
};

const STATUS_BADGE_STYLES: Record<string, { bg: string; color: string; border: string }> = {
  scheduled: { bg: '#EAF0F7', color: '#294E79', border: '#C7D6E8' },
  rescheduled: { bg: '#FAF3EA', color: '#8F6229', border: '#E8CFAF' },
  in_progress: { bg: '#E6F0FA', color: '#1F5C99', border: '#BAD3ED' },
  completed: { bg: '#ECF5EF', color: '#2E6B47', border: '#BDDCC7' },
  cancelled: { bg: '#F2F4F7', color: '#5C687A', border: '#D5DEE8' },
};

const PAYMENT_LABELS: Record<string, string> = {
  pending: 'Pendiente de cobro',
  paid: 'Pagado',
};

const WEEKDAY_NAMES_FULL = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function formatDateAr(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function formatDayWithWeekday(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return formatDateAr(isoDate);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = WEEKDAY_NAMES_FULL[dt.getUTCDay()] ?? '';
  return `${weekday} ${formatDateAr(isoDate)}`;
}

function formatTimeShort(timeStr?: string | null): string {
  if (!timeStr) return '—';
  return timeStr.slice(0, 5);
}

function getTodayArgentinaISO(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

function diffDaysISO(laterISO: string, earlierISO: string): number {
  const [y1, m1, d1] = laterISO.slice(0, 10).split('-').map(Number);
  const [y2, m2, d2] = earlierISO.slice(0, 10).split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 0;
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.max(0, Math.round((t1 - t2) / 86400000));
}

function formatNowAr(): string {
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date());
}

function pickName(
  rel: { business_name?: string | null; name?: string | null; full_name?: string | null } | Array<{ business_name?: string | null; name?: string | null; full_name?: string | null }> | null | undefined,
  key: 'business_name' | 'name' | 'full_name'
): string | null {
  if (!rel) return null;
  const obj = Array.isArray(rel) ? rel[0] : rel;
  return obj?.[key] ?? null;
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Método no permitido.' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const resendApiKey = Deno.env.get('RESEND_API_KEY')?.trim() ?? '';

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: 'Faltan credenciales internas de Supabase.' }, 500);
    }

    if (!resendApiKey) {
      return jsonResponse(
        { error: 'RESEND_API_KEY no está configurada en Supabase Secrets.' },
        500
      );
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'Falta encabezado de autorización.' }, 401);
    }

    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const {
      data: { user: callerUser },
      error: authError,
    } = await adminClient.auth.getUser(token);

    if (authError || !callerUser) {
      return jsonResponse({ error: 'Sesión inválida.' }, 401);
    }

    const { data: callerProfile, error: profileError } = await adminClient
      .from('profiles')
      .select('id, full_name, is_active')
      .eq('id', callerUser.id)
      .single();

    if (profileError || !callerProfile || !callerProfile.is_active) {
      return jsonResponse({ error: 'Usuario inactivo o no autorizado.' }, 403);
    }

    const body = (await req.json()) as ConfirmWeeklyPayload;
    if (
      !body ||
      body.action !== 'confirm_weekly_agenda' ||
      !isIsoDate(body.weekStart) ||
      !isIsoDate(body.weekEnd)
    ) {
      return jsonResponse(
        { error: 'Payload inválido: se requiere weekStart y weekEnd en formato YYYY-MM-DD.' },
        400
      );
    }

    const selectClause = `
      id, title, description, event_date, start_time, end_time, event_type,
      location, notes, status, finished_date, payment_status, rescheduled_from_date,
      client:clients!calendar_events_client_id_fkey(business_name),
      project:projects!calendar_events_project_id_fkey(name),
      responsible_user:profiles!calendar_events_responsible_user_id_fkey(full_name),
      members:calendar_event_members(profile:profiles!calendar_event_members_user_id_fkey(full_name))
    `;

    const [weeklyRes, unpaidRes] = await Promise.all([
      adminClient
        .from('calendar_events')
        .select(selectClause)
        .gte('event_date', body.weekStart)
        .lte('event_date', body.weekEnd)
        .order('event_date', { ascending: true })
        .order('start_time', { ascending: true }),
      adminClient
        .from('calendar_events')
        .select(selectClause)
        .eq('status', 'completed')
        .eq('payment_status', 'pending')
        .order('finished_date', { ascending: true, nullsFirst: false })
        .order('event_date', { ascending: true }),
    ]);

    if (weeklyRes.error) {
      return jsonResponse({ error: weeklyRes.error.message }, 500);
    }
    if (unpaidRes.error) {
      return jsonResponse({ error: unpaidRes.error.message }, 500);
    }

    const weeklyEvents = (weeklyRes.data ?? []) as EventRow[];
    const unpaidEvents = (unpaidRes.data ?? []) as EventRow[];

    const rawRecipients =
      Deno.env.get('AGENDA_NOTIFY_EMAILS')?.trim() || 'ml.safelink@gmail.com';
    const recipients = rawRecipients
      .split(/[,;]+/)
      .map((item) => item.trim())
      .filter(Boolean);

    if (recipients.length === 0) {
      return jsonResponse({ error: 'No hay destinatarios configurados para agenda.' }, 500);
    }

    const fromEmail =
      Deno.env.get('RESEND_FROM_EMAIL')?.trim() || 'ACJ Agenda <onboarding@resend.dev>';
    const appBaseUrl = (
      Deno.env.get('APP_BASE_URL')?.trim() || 'https://plataformaacj.vercel.app'
    ).replace(/\/+$/, '');
    const agendaUrl = `${appBaseUrl}/agenda`;

    const todayAr = getTodayArgentinaISO();
    const weekLabel = `Semana del ${formatDateAr(body.weekStart)} al ${formatDateAr(body.weekEnd)}`;
    const actorName = callerProfile.full_name || callerUser.email || 'Usuario ACJ';
    const timestampAr = formatNowAr();

    const subject = `[ACJ Agenda] Confirmación semanal (${formatDateAr(body.weekStart)} al ${formatDateAr(body.weekEnd)})`;

    const weeklyRowsHtml =
      weeklyEvents.length === 0
        ? `<tr>
            <td colspan="4" style="padding:16px;text-align:center;color:#5C687A;font-size:13px;">
              No hay trabajos programados para esta semana.
            </td>
          </tr>`
        : weeklyEvents
            .map((ev) => {
              const clientName = pickName(ev.client, 'business_name');
              const projectName = pickName(ev.project, 'name');
              const respName = pickName(ev.responsible_user, 'full_name');
              const statusStyle = STATUS_BADGE_STYLES[ev.status] ?? STATUS_BADGE_STYLES.scheduled;
              const statusLabel = STATUS_LABELS[ev.status] ?? ev.status;
              const paymentInfo =
                ev.status === 'completed'
                  ? PAYMENT_LABELS[ev.payment_status ?? 'pending'] ?? 'Pendiente de cobro'
                  : null;
              const rescheduledNote =
                ev.status === 'rescheduled' && ev.rescheduled_from_date
                  ? `Reprogramado desde ${formatDateAr(ev.rescheduled_from_date)}`
                  : null;

              return `
                <tr>
                  <td style="padding:10px 12px;border-bottom:1px solid #E9EEF4;font-size:12.5px;color:#354052;vertical-align:top;white-space:nowrap;">
                    <div style="font-weight:600;">${escapeHtml(formatDayWithWeekday(ev.event_date))}</div>
                    <div style="color:#5C687A;margin-top:2px;">${escapeHtml(formatTimeShort(ev.start_time))} - ${escapeHtml(formatTimeShort(ev.end_time))} hs</div>
                  </td>
                  <td style="padding:10px 12px;border-bottom:1px solid #E9EEF4;font-size:13px;color:#354052;vertical-align:top;">
                    <div style="font-weight:600;color:#263D59;">${escapeHtml(ev.title)}</div>
                    ${
                      clientName || projectName
                        ? `<div style="font-size:12px;color:#5C687A;margin-top:2px;">${escapeHtml(
                            [clientName, projectName].filter(Boolean).join(' · ')
                          )}</div>`
                        : ''
                    }
                    ${
                      ev.location
                        ? `<div style="font-size:12px;color:#5C687A;margin-top:2px;">Ubicación: ${escapeHtml(ev.location)}</div>`
                        : ''
                    }
                    ${
                      rescheduledNote
                        ? `<div style="font-size:11.5px;color:#8F6229;margin-top:2px;">${escapeHtml(rescheduledNote)}</div>`
                        : ''
                    }
                  </td>
                  <td style="padding:10px 12px;border-bottom:1px solid #E9EEF4;font-size:12.5px;color:#354052;vertical-align:top;">
                    ${escapeHtml(respName || '—')}
                  </td>
                  <td style="padding:10px 12px;border-bottom:1px solid #E9EEF4;font-size:12px;vertical-align:top;">
                    <span style="display:inline-block;padding:3px 8px;border-radius:999px;font-weight:600;background:${statusStyle.bg};color:${statusStyle.color};border:1px solid ${statusStyle.border};white-space:nowrap;">
                      ${escapeHtml(statusLabel)}
                    </span>
                    ${
                      paymentInfo
                        ? `<div style="margin-top:4px;font-size:11.5px;font-weight:600;color:${
                            ev.payment_status === 'paid' ? '#2E6B47' : '#9E3A3A'
                          };">${escapeHtml(paymentInfo)}</div>`
                        : ''
                    }
                  </td>
                </tr>`;
            })
            .join('');

    const unpaidRowsHtml =
      unpaidEvents.length === 0
        ? `<div style="padding:12px 14px;background:#ECF5EF;border:1px solid #BDDCC7;border-radius:6px;color:#2E6B47;font-size:13px;">
            No hay trabajos finalizados pendientes de cobro al día de la fecha.
          </div>`
        : `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #E7C8C8;border-radius:6px;border-collapse:collapse;background:#FFFFFF;">
            <thead>
              <tr style="background:#FBF4F4;">
                <th align="left" style="padding:8px 12px;border-bottom:1px solid #E7C8C8;font-size:11.5px;color:#7A2E2E;text-transform:uppercase;letter-spacing:0.04em;">Finalización</th>
                <th align="left" style="padding:8px 12px;border-bottom:1px solid #E7C8C8;font-size:11.5px;color:#7A2E2E;text-transform:uppercase;letter-spacing:0.04em;">Trabajo / Cliente</th>
                <th align="left" style="padding:8px 12px;border-bottom:1px solid #E7C8C8;font-size:11.5px;color:#7A2E2E;text-transform:uppercase;letter-spacing:0.04em;">Responsable</th>
                <th align="left" style="padding:8px 12px;border-bottom:1px solid #E7C8C8;font-size:11.5px;color:#7A2E2E;text-transform:uppercase;letter-spacing:0.04em;">Atraso</th>
              </tr>
            </thead>
            <tbody>
              ${unpaidEvents
                .map((ev) => {
                  const refDate = ev.finished_date || ev.event_date;
                  const overdueDays = diffDaysISO(todayAr, refDate);
                  const clientName = pickName(ev.client, 'business_name');
                  const respName = pickName(ev.responsible_user, 'full_name');
                  const overdueText =
                    overdueDays === 0
                      ? 'Pendiente (hoy)'
                      : `${overdueDays} ${overdueDays === 1 ? 'día' : 'días'} de atraso`;

                  return `
                    <tr>
                      <td style="padding:9px 12px;border-bottom:1px solid #F2E2E2;font-size:12.5px;color:#354052;white-space:nowrap;vertical-align:top;">
                        ${escapeHtml(formatDateAr(refDate))}
                      </td>
                      <td style="padding:9px 12px;border-bottom:1px solid #F2E2E2;font-size:13px;color:#354052;vertical-align:top;">
                        <div style="font-weight:600;color:#263D59;">${escapeHtml(ev.title)}</div>
                        ${
                          clientName
                            ? `<div style="font-size:12px;color:#5C687A;margin-top:2px;">${escapeHtml(clientName)}</div>`
                            : ''
                        }
                      </td>
                      <td style="padding:9px 12px;border-bottom:1px solid #F2E2E2;font-size:12.5px;color:#354052;vertical-align:top;">
                        ${escapeHtml(respName || '—')}
                      </td>
                      <td style="padding:9px 12px;border-bottom:1px solid #F2E2E2;font-size:12px;vertical-align:top;white-space:nowrap;">
                        <span style="display:inline-block;padding:3px 8px;border-radius:999px;font-weight:600;background:#FBF4F4;color:#9E3A3A;border:1px solid #E7C8C8;">
                          ${escapeHtml(overdueText)}
                        </span>
                      </td>
                    </tr>`;
                })
                .join('')}
            </tbody>
          </table>`;

    const html = `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:24px 12px;background-color:#E9EEF4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#354052;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:720px;margin:0 auto;background-color:#FFFFFF;border:1px solid #D5DEE8;border-radius:8px;overflow:hidden;">
      <tr>
        <td style="background-color:#294E79;padding:20px 24px;">
          <div style="font-size:11.5px;letter-spacing:0.08em;text-transform:uppercase;color:#DCE6F2;font-weight:600;">
            ACJ · Gestión Técnica y Administrativa
          </div>
          <div style="font-size:19px;font-weight:700;color:#FFFFFF;margin-top:4px;">
            Agenda Semanal Confirmada
          </div>
          <div style="font-size:13px;color:#E9EEF4;margin-top:4px;">
            ${escapeHtml(weekLabel)}
          </div>
        </td>
      </tr>

      <tr>
        <td style="padding:18px 24px 8px 24px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:separate;border-spacing:8px 0;">
            <tr>
              <td style="width:50%;padding:10px 14px;background:#F5F7FA;border:1px solid #E9EEF4;border-radius:6px;">
                <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#5C687A;font-weight:600;">Trabajos en la semana</div>
                <div style="font-size:20px;font-weight:700;color:#263D59;margin-top:2px;">${weeklyEvents.length}</div>
              </td>
              <td style="width:50%;padding:10px 14px;background:${unpaidEvents.length > 0 ? '#FBF4F4' : '#ECF5EF'};border:1px solid ${unpaidEvents.length > 0 ? '#E7C8C8' : '#BDDCC7'};border-radius:6px;">
                <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:${unpaidEvents.length > 0 ? '#7A2E2E' : '#2E6B47'};font-weight:600;">Pendientes de cobro (acumulados)</div>
                <div style="font-size:20px;font-weight:700;color:${unpaidEvents.length > 0 ? '#9E3A3A' : '#2E6B47'};margin-top:2px;">${unpaidEvents.length}</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>

      <tr>
        <td style="padding:16px 24px 8px 24px;">
          <h2 style="margin:0 0 10px 0;font-size:15px;font-weight:700;color:#263D59;border-bottom:2px solid #294E79;padding-bottom:6px;">
            1. Trabajos de la semana (${escapeHtml(formatDateAr(body.weekStart))} al ${escapeHtml(formatDateAr(body.weekEnd))})
          </h2>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #E9EEF4;border-radius:6px;border-collapse:collapse;">
            <thead>
              <tr style="background:#F5F7FA;">
                <th align="left" style="padding:8px 12px;border-bottom:1px solid #D5DEE8;font-size:11.5px;color:#5C687A;text-transform:uppercase;letter-spacing:0.04em;">Fecha / Hora</th>
                <th align="left" style="padding:8px 12px;border-bottom:1px solid #D5DEE8;font-size:11.5px;color:#5C687A;text-transform:uppercase;letter-spacing:0.04em;">Actividad / Cliente</th>
                <th align="left" style="padding:8px 12px;border-bottom:1px solid #D5DEE8;font-size:11.5px;color:#5C687A;text-transform:uppercase;letter-spacing:0.04em;">Responsable</th>
                <th align="left" style="padding:8px 12px;border-bottom:1px solid #D5DEE8;font-size:11.5px;color:#5C687A;text-transform:uppercase;letter-spacing:0.04em;">Estado</th>
              </tr>
            </thead>
            <tbody>
              ${weeklyRowsHtml}
            </tbody>
          </table>
        </td>
      </tr>

      <tr>
        <td style="padding:18px 24px 12px 24px;">
          <h2 style="margin:0 0 6px 0;font-size:15px;font-weight:700;color:#7A2E2E;border-bottom:2px solid #9E3A3A;padding-bottom:6px;">
            2. Trabajos aún no cobrados (todas las fechas)
          </h2>
          <p style="margin:0 0 10px 0;font-size:12px;color:#5C687A;">
            Listado histórico de trabajos finalizados cuyo estado continúa pendiente hasta registrarse como Pagado / Cobrado.
          </p>
          ${unpaidRowsHtml}
        </td>
      </tr>

      <tr>
        <td style="padding:12px 24px 20px 24px;">
          <a href="${escapeHtml(agendaUrl)}" style="display:inline-block;padding:10px 18px;background-color:#294E79;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:600;border-radius:6px;">
            Abrir Agenda en ACJ
          </a>
        </td>
      </tr>

      <tr>
        <td style="padding:14px 24px;background-color:#F5F7FA;border-top:1px solid #E9EEF4;font-size:11.5px;color:#5C687A;">
          Agenda confirmada por <strong>${escapeHtml(actorName)}</strong> el ${escapeHtml(timestampAr)} · ${escapeHtml(appBaseUrl)}
        </td>
      </tr>
    </table>
  </body>
</html>`;

    const textLines = [
      `ACJ · Agenda Semanal Confirmada (${weekLabel})`,
      `Confirmada por: ${actorName} (${timestampAr})`,
      ``,
      `1. TRABAJOS DE LA SEMANA (${weeklyEvents.length}):`,
      ...(weeklyEvents.length === 0
        ? ['  - No hay trabajos programados para esta semana.']
        : weeklyEvents.map((ev) => {
            const clientName = pickName(ev.client, 'business_name');
            const statusLabel = STATUS_LABELS[ev.status] ?? ev.status;
            const payLabel =
              ev.status === 'completed'
                ? ` · ${PAYMENT_LABELS[ev.payment_status ?? 'pending'] ?? 'Pendiente de cobro'}`
                : '';
            return `  - ${formatDayWithWeekday(ev.event_date)} ${formatTimeShort(ev.start_time)}-${formatTimeShort(ev.end_time)} | ${ev.title}${clientName ? ` (${clientName})` : ''} | ${statusLabel}${payLabel}`;
          })),
      ``,
      `2. TRABAJOS AÚN NO COBRADOS — TODAS LAS FECHAS (${unpaidEvents.length}):`,
      ...(unpaidEvents.length === 0
        ? ['  - No hay trabajos pendientes de cobro.']
        : unpaidEvents.map((ev) => {
            const refDate = ev.finished_date || ev.event_date;
            const overdue = diffDaysISO(todayAr, refDate);
            const clientName = pickName(ev.client, 'business_name');
            return `  - Finalizado ${formatDateAr(refDate)} | ${ev.title}${clientName ? ` (${clientName})` : ''} | ${overdue} días de atraso`;
          })),
      ``,
      `Ver agenda: ${agendaUrl}`,
    ];

    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: recipients,
        subject,
        html,
        text: textLines.join('\n'),
      }),
    });

    const resendBody = await resendResponse.json().catch(() => ({}));
    if (!resendResponse.ok) {
      return jsonResponse(
        {
          error:
            (resendBody as { message?: string; error?: string }).message ||
            (resendBody as { error?: string }).error ||
            `Resend respondió con estado ${resendResponse.status}.`,
        },
        502
      );
    }

    return jsonResponse({
      ok: true,
      id: (resendBody as { id?: string }).id ?? null,
      recipients,
      weeklyCount: weeklyEvents.length,
      unpaidCount: unpaidEvents.length,
    });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
