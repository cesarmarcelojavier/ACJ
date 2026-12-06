import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured } from '@/integrations/supabase/client';
import type { CompanySettings } from '@/types/database';
import { fetchCompanySettings, getCompanyLogoSignedUrl } from '@/services/settingsService';
import { useAuth } from './AuthContext';

interface CompanyContextValue {
  settings: CompanySettings | null;
  logoUrl: string | null;
  loading: boolean;
  refreshSettings: () => Promise<void>;
}

const DEFAULT_SETTINGS: CompanySettings = {
  id: 'default',
  company_name: 'ACJ',
  legal_name: null,
  cuit: null,
  email: null,
  phone: null,
  address: null,
  city: null,
  province: null,
  website: null,
  logo_storage_path: null,
  primary_color: '#294E79',
  secondary_color: '#657B72',
  accent_color: '#D5A66D',
  font_family: 'Inter',
  pdf_header_text: 'Servicios Técnicos y Gestión Integral',
  pdf_footer_text: 'ACJ — Documento emitido por sistema de gestión interna',
  timezone: 'America/Argentina/Buenos_Aires',
  quote_prefix: 'PRE',
  proposed_work_prefix: 'TP',
  report_prefix: 'REP',
  instruction_prefix: 'INS',
  default_quote_validity_days: 15,
  default_quote_conditions:
    'Presupuesto expresado en pesos argentinos. No incluye impuestos salvo indicación expresa.',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

const CompanyContext = createContext<CompanyContextValue | undefined>(undefined);

function applyBrandVariables(s: CompanySettings) {
  const root = document.documentElement;
  if (s.primary_color) {
    root.style.setProperty('--acj-primary', s.primary_color);
  }
  if (s.secondary_color) {
    root.style.setProperty('--acj-sage', s.secondary_color);
  }
  if (s.accent_color) {
    root.style.setProperty('--acj-sand', s.accent_color);
  }
  if (s.font_family) {
    root.style.setProperty(
      '--acj-font-sans',
      `'${s.font_family}', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`
    );
  }
}

export const CompanyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile } = useAuth();
  const [settings, setSettings] = useState<CompanySettings>(DEFAULT_SETTINGS);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const refreshSettings = useCallback(async () => {
    if (!isSupabaseConfigured || !profile) {
      applyBrandVariables(DEFAULT_SETTINGS);
      return;
    }

    setLoading(true);
    try {
      const data = await fetchCompanySettings();
      if (data) {
        setSettings(data);
        applyBrandVariables(data);
        const signed = await getCompanyLogoSignedUrl(data.logo_storage_path);
        setLogoUrl(signed);
      }
    } catch (err) {
      console.warn('No se pudo cargar configuración de empresa:', err);
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  return (
    <CompanyContext.Provider value={{ settings, logoUrl, loading, refreshSettings }}>
      {children}
    </CompanyContext.Provider>
  );
};

export function useCompany(): CompanyContextValue {
  const ctx = useContext(CompanyContext);
  if (!ctx) {
    throw new Error('useCompany debe utilizarse dentro de CompanyProvider.');
  }
  return ctx;
}
