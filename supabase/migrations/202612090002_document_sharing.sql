-- ============================================================================
-- ACJ Platform - Migration 005: Read-Only Client Document Sharing Links
-- Ejecutar en Supabase SQL Editor para habilitar enlaces compartidos públicos
-- de solo lectura sin acceso a la plataforma interna.
-- ============================================================================

-- 1. Agregar columnas de enlace compartido en documents
ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS share_code TEXT,
  ADD COLUMN IF NOT EXISTS share_slug TEXT,
  ADD COLUMN IF NOT EXISTS is_shared BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS shared_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS shared_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- 2. Funciones auxiliares para slug y código alfanumérico de 5 caracteres
CREATE OR REPLACE FUNCTION public.generate_share_code_5()
RETURNS TEXT
LANGUAGE plpgsql
VOLATILE
SET search_path = public
AS $$
DECLARE
  chars TEXT := 'abcdefghijklmnopqrstuvwxyz0123456789';
  result TEXT := '';
  i INTEGER;
BEGIN
  FOR i IN 1..5 LOOP
    result := result || substr(chars, floor(random() * length(chars) + 1)::int, 1);
  END LOOP;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.slugify_doc_title(p_title TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT COALESCE(
    NULLIF(
      trim(both '-' FROM regexp_replace(
        lower(
          translate(
            COALESCE(p_title, ''),
            'áàäâãéèëêíìïîóòöôõúùüûñçÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ',
            'aaaaaeeeeiiiiooooouuuuncaaaaaeeeeiiiiooooouuuunc'
          )
        ),
        '[^a-z0-9]+',
        '-',
        'g'
      )),
      ''
    ),
    'documento'
  );
$$;

-- 3. Backfill para documentos ya existentes que no tengan share_code / share_slug
DO $$
DECLARE
  rec RECORD;
  v_code TEXT;
  v_slug TEXT;
BEGIN
  FOR rec IN SELECT id, title FROM public.documents WHERE share_code IS NULL OR share_slug IS NULL LOOP
    v_code := public.generate_share_code_5();
    v_slug := left(public.slugify_doc_title(rec.title), 70) || '-' || v_code;
    UPDATE public.documents
    SET share_code = v_code,
        share_slug = v_slug
    WHERE id = rec.id;
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_documents_share_slug ON public.documents(share_slug);

-- 4. RPC segura para lectura pública de solo lectura (sin exponer tablas internas)
CREATE OR REPLACE FUNCTION public.get_shared_document(p_share_slug TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_doc public.documents%ROWTYPE;
  v_client RECORD;
  v_project RECORD;
  v_version public.document_versions%ROWTYPE;
  v_has_version BOOLEAN := FALSE;
  v_settings public.company_settings%ROWTYPE;
  v_items JSONB;
  v_photos JSONB;
BEGIN
  SELECT * INTO v_doc
  FROM public.documents
  WHERE share_slug = p_share_slug
    AND is_shared = TRUE
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_doc.client_id IS NOT NULL THEN
    SELECT id, business_name, address, city, province
    INTO v_client
    FROM public.clients
    WHERE id = v_doc.client_id;
  END IF;

  IF v_doc.project_id IS NOT NULL THEN
    SELECT id, name
    INTO v_project
    FROM public.projects
    WHERE id = v_doc.project_id;
  END IF;

  -- Si existe versión emitida/aprobada y el documento no está en borrador, usar el snapshot congelado
  IF v_doc.status <> 'draft' THEN
    SELECT * INTO v_version
    FROM public.document_versions
    WHERE document_id = v_doc.id
    ORDER BY version_number DESC
    LIMIT 1;
    IF FOUND THEN
      v_has_version := TRUE;
    END IF;
  END IF;

  SELECT * INTO v_settings FROM public.company_settings LIMIT 1;

  IF v_has_version THEN
    v_items := COALESCE(v_version.items_snapshot, '[]'::jsonb);
    v_photos := COALESCE(v_version.photos_snapshot, '[]'::jsonb);
  ELSE
    SELECT COALESCE(jsonb_agg(to_jsonb(di) ORDER BY di.sort_order), '[]'::jsonb)
    INTO v_items
    FROM public.document_items di
    WHERE di.document_id = v_doc.id;

    SELECT COALESCE(jsonb_agg(to_jsonb(dp) ORDER BY dp.sort_order), '[]'::jsonb)
    INTO v_photos
    FROM public.document_photos dp
    WHERE dp.document_id = v_doc.id;
  END IF;

  RETURN jsonb_build_object(
    'document', jsonb_build_object(
      'id', v_doc.id,
      'doc_number', v_doc.doc_number,
      'doc_type', v_doc.doc_type,
      'title', v_doc.title,
      'doc_date', v_doc.doc_date,
      'status', CASE WHEN v_has_version THEN v_version.status_at_snapshot ELSE v_doc.status END,
      'valid_until', v_doc.valid_until,
      'discount_type', v_doc.discount_type,
      'discount_value', v_doc.discount_value,
      'subtotal', v_doc.subtotal,
      'total', v_doc.total,
      'currency', v_doc.currency,
      'conditions', v_doc.conditions,
      'observations', v_doc.observations,
      'payload', CASE WHEN v_has_version THEN COALESCE(v_version.doc_snapshot->'payload', v_doc.payload) ELSE v_doc.payload END,
      'current_version', CASE WHEN v_has_version THEN v_version.version_number ELSE v_doc.current_version END,
      'share_slug', v_doc.share_slug
    ),
    'client', CASE
      WHEN v_doc.client_id IS NOT NULL THEN jsonb_build_object(
        'business_name', v_client.business_name,
        'address', v_client.address,
        'city', v_client.city,
        'province', v_client.province
      )
      ELSE NULL
    END,
    'project', CASE
      WHEN v_doc.project_id IS NOT NULL THEN jsonb_build_object('name', v_project.name)
      ELSE NULL
    END,
    'items', v_items,
    'photos', v_photos,
    'appearance', CASE
      WHEN v_has_version THEN v_version.appearance_snapshot
      ELSE jsonb_build_object(
        'primary_color', v_settings.primary_color,
        'secondary_color', v_settings.secondary_color,
        'accent_color', v_settings.accent_color,
        'font_family', v_settings.font_family,
        'pdf_header_text', v_settings.pdf_header_text,
        'pdf_footer_text', v_settings.pdf_footer_text,
        'logo_storage_path', NULL
      )
    END,
    'company', CASE
      WHEN v_has_version THEN v_version.company_snapshot
      ELSE jsonb_build_object(
        'company_name', v_settings.company_name,
        'legal_name', v_settings.legal_name,
        'cuit', v_settings.cuit,
        'email', v_settings.email,
        'phone', v_settings.phone,
        'address', v_settings.address,
        'city', v_settings.city,
        'province', v_settings.province,
        'website', v_settings.website
      )
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_shared_document(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_document(TEXT) TO anon, authenticated;
