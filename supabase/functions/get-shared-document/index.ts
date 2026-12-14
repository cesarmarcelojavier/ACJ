// Supabase Edge Function: get-shared-document
// Devuelve los datos vigentes de solo lectura de un documento compartido junto con URLs
// firmadas temporales (1 hora) para sus fotografías e identidad visual.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface SharedPhoto {
  id: string;
  document_id: string;
  storage_path: string;
  file_name: string;
  caption: string | null;
  sort_order: number;
  created_at: string;
  signed_url?: string | null;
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

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: 'Faltan credenciales internas de Supabase.' }, 500);
    }

    const body = (await req.json().catch(() => ({}))) as { shareSlug?: string };
    const shareSlug = typeof body.shareSlug === 'string' ? body.shareSlug.trim() : '';

    if (!shareSlug || !/-[a-z0-9]{5}$/i.test(shareSlug)) {
      return jsonResponse({ data: null }, 200);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: docRow, error: docError } = await adminClient
      .from('documents')
      .select(
        'id, doc_number, doc_type, title, client_id, project_id, doc_date, status, valid_until, discount_type, discount_value, subtotal, total, currency, conditions, observations, payload, current_version, share_slug'
      )
      .eq('share_slug', shareSlug)
      .eq('is_shared', true)
      .maybeSingle();

    if (docError) {
      return jsonResponse({ error: docError.message }, 500);
    }

    if (!docRow) {
      return jsonResponse({ data: null }, 200);
    }

    const [clientRes, projectRes, itemsRes, photosRes, settingsRes, versionRes] =
      await Promise.all([
        docRow.client_id
          ? adminClient
              .from('clients')
              .select('business_name, address, city, province')
              .eq('id', docRow.client_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        docRow.project_id
          ? adminClient
              .from('projects')
              .select('name')
              .eq('id', docRow.project_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        adminClient
          .from('document_items')
          .select('*')
          .eq('document_id', docRow.id)
          .order('sort_order', { ascending: true }),
        adminClient
          .from('document_photos')
          .select('id, document_id, storage_path, file_name, caption, sort_order, created_at')
          .eq('document_id', docRow.id)
          .order('sort_order', { ascending: true }),
        adminClient.from('company_settings').select('*').limit(1).maybeSingle(),
        docRow.status !== 'draft'
          ? adminClient
              .from('document_versions')
              .select('appearance_snapshot, company_snapshot')
              .eq('document_id', docRow.id)
              .order('version_number', { ascending: false })
              .limit(1)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);

    const livePhotos = (photosRes.data ?? []) as SharedPhoto[];
    const signedPhotos = await Promise.all(
      livePhotos.map(async (photo) => {
        if (!photo.storage_path) return { ...photo, signed_url: null };
        const { data: signed } = await adminClient.storage
          .from('document-files')
          .createSignedUrl(photo.storage_path, 3600);
        return {
          ...photo,
          signed_url: signed?.signedUrl ?? null,
        };
      })
    );

    const settings = (settingsRes.data ?? {}) as Record<string, unknown>;
    const version = versionRes.data as {
      appearance_snapshot?: Record<string, unknown> | null;
      company_snapshot?: Record<string, unknown> | null;
    } | null;

    const appearanceBase = version?.appearance_snapshot
      ? { ...version.appearance_snapshot }
      : {
          primary_color: settings.primary_color ?? '#294E79',
          secondary_color: settings.secondary_color ?? '#657B72',
          accent_color: settings.accent_color ?? '#D5A66D',
          font_family: settings.font_family ?? 'Inter',
          pdf_header_text: settings.pdf_header_text ?? null,
          pdf_footer_text: settings.pdf_footer_text ?? null,
          logo_storage_path: settings.logo_storage_path ?? null,
        };

    let logoSignedUrl: string | null = null;
    const logoPath =
      typeof appearanceBase.logo_storage_path === 'string'
        ? appearanceBase.logo_storage_path
        : null;
    if (logoPath) {
      const { data: signedLogo } = await adminClient.storage
        .from('company-assets')
        .createSignedUrl(logoPath, 3600);
      logoSignedUrl = signedLogo?.signedUrl ?? null;
    }

    const company = version?.company_snapshot ?? {
      company_name: settings.company_name ?? 'ACJ',
      legal_name: settings.legal_name ?? null,
      cuit: settings.cuit ?? null,
      email: settings.email ?? null,
      phone: settings.phone ?? null,
      address: settings.address ?? null,
      city: settings.city ?? null,
      province: settings.province ?? null,
      website: settings.website ?? null,
    };

    return jsonResponse(
      {
        data: {
          document: {
            id: docRow.id,
            doc_number: docRow.doc_number,
            doc_type: docRow.doc_type,
            title: docRow.title,
            doc_date: docRow.doc_date,
            status: docRow.status,
            valid_until: docRow.valid_until,
            discount_type: docRow.discount_type,
            discount_value: docRow.discount_value,
            subtotal: docRow.subtotal,
            total: docRow.total,
            currency: docRow.currency,
            conditions: docRow.conditions,
            observations: docRow.observations,
            payload: docRow.payload,
            current_version: docRow.current_version,
            share_slug: docRow.share_slug,
          },
          client: clientRes.data ?? null,
          project: projectRes.data ?? null,
          items: itemsRes.data ?? [],
          photos: signedPhotos,
          appearance: {
            ...appearanceBase,
            logo_signed_url: logoSignedUrl,
          },
          company,
        },
      },
      200
    );
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
