-- ============================================================================
-- ACJ Platform - Migration 008: Shared links always serve latest saved content
-- Garantiza que get_shared_document devuelva la versión actual guardada en
-- documents, document_items y document_photos (incluyendo ediciones posteriores
-- a la emisión), conservando la apariencia histórica si existe una versión.
-- ============================================================================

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

  SELECT COALESCE(jsonb_agg(to_jsonb(di) ORDER BY di.sort_order), '[]'::jsonb)
  INTO v_items
  FROM public.document_items di
  WHERE di.document_id = v_doc.id;

  SELECT COALESCE(jsonb_agg(to_jsonb(dp) ORDER BY dp.sort_order), '[]'::jsonb)
  INTO v_photos
  FROM public.document_photos dp
  WHERE dp.document_id = v_doc.id;

  RETURN jsonb_build_object(
    'document', jsonb_build_object(
      'id', v_doc.id,
      'doc_number', v_doc.doc_number,
      'doc_type', v_doc.doc_type,
      'title', v_doc.title,
      'doc_date', v_doc.doc_date,
      'status', v_doc.status,
      'valid_until', v_doc.valid_until,
      'discount_type', v_doc.discount_type,
      'discount_value', v_doc.discount_value,
      'subtotal', v_doc.subtotal,
      'total', v_doc.total,
      'currency', v_doc.currency,
      'conditions', v_doc.conditions,
      'observations', v_doc.observations,
      'payload', v_doc.payload,
      'current_version', v_doc.current_version,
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
