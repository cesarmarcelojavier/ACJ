// Supabase Edge Function: get-shared-document
// Devuelve los datos de solo lectura de un documento compartido junto con URLs firmadas
// temporales (1 hora) para sus fotografías e identidad visual, sin hacer público Storage.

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

interface SharedDocumentPayload {
  document: {
    id: string;
    doc_date?: string;
    [key: string]: unknown;
  };
  photos?: SharedPhoto[];
  appearance?: {
    logo_storage_path?: string | null;
    logo_signed_url?: string | null;
    [key: string]: unknown;
  };
  [key: string]: unknown;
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

    const { data: sharedData, error: rpcError } = await adminClient.rpc('get_shared_document', {
      p_share_slug: shareSlug,
    });

    if (rpcError) {
      return jsonResponse({ error: rpcError.message }, 500);
    }

    if (!sharedData) {
      return jsonResponse({ data: null }, 200);
    }

    const payload = sharedData as SharedDocumentPayload;
    const docId = payload.document?.id;

    // Tomar siempre las fotos vigentes registradas en document_photos para incluir imágenes
    // agregadas al generar o editar el documento (incluso luego de emitir una versión).
    let effectivePhotos: SharedPhoto[] = Array.isArray(payload.photos) ? payload.photos : [];
    if (docId) {
      const { data: livePhotos, error: photosErr } = await adminClient
        .from('document_photos')
        .select('id, document_id, storage_path, file_name, caption, sort_order, created_at')
        .eq('document_id', docId)
        .order('sort_order', { ascending: true });

      if (!photosErr && Array.isArray(livePhotos)) {
        effectivePhotos = livePhotos as SharedPhoto[];
      }
    }

    const signedPhotos = await Promise.all(
      effectivePhotos.map(async (photo) => {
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

    let logoSignedUrl: string | null = null;
    const logoPath = payload.appearance?.logo_storage_path;
    if (logoPath) {
      const { data: signedLogo } = await adminClient.storage
        .from('company-assets')
        .createSignedUrl(logoPath, 3600);
      logoSignedUrl = signedLogo?.signedUrl ?? null;
    }

    const enriched: SharedDocumentPayload = {
      ...payload,
      photos: signedPhotos,
      appearance: payload.appearance
        ? {
            ...payload.appearance,
            logo_signed_url: logoSignedUrl,
          }
        : undefined,
    };

    return jsonResponse({ data: enriched }, 200);
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
