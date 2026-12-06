// Supabase Edge Function: admin-users
// Controla la creación e invitación de usuarios exclusivamente por Administradores.
// Nunca exponer SUPABASE_SERVICE_ROLE_KEY en el frontend.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface InvitePayload {
  action: 'create_user' | 'invite_user' | 'set_active';
  email?: string;
  password?: string;
  full_name?: string;
  phone?: string;
  job_title?: string;
  role?: 'admin' | 'coordinator' | 'technician';
  user_id?: string;
  is_active?: boolean;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Falta encabezado de autorización.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user: callerUser },
      error: authError,
    } = await callerClient.auth.getUser();

    if (authError || !callerUser) {
      return new Response(JSON.stringify({ error: 'Sesión inválida.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: callerProfile, error: profileError } = await adminClient
      .from('profiles')
      .select('id, role, is_active')
      .eq('id', callerUser.id)
      .single();

    if (profileError || !callerProfile || callerProfile.role !== 'admin' || !callerProfile.is_active) {
      return new Response(
        JSON.stringify({ error: 'Acceso denegado: solo un Administrador activo puede gestionar cuentas.' }),
        {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const body = (await req.json()) as InvitePayload;

    if (body.action === 'create_user') {
      if (!body.email || !body.password || !body.full_name || !body.role) {
        return new Response(JSON.stringify({ error: 'Faltan campos obligatorios.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: created, error: createError } = await adminClient.auth.admin.createUser({
        email: body.email.trim().toLowerCase(),
        password: body.password,
        email_confirm: true,
        user_metadata: {
          full_name: body.full_name.trim(),
          role: body.role,
        },
      });

      if (createError || !created.user) {
        return new Response(JSON.stringify({ error: createError?.message ?? 'Error al crear usuario.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      await adminClient
        .from('profiles')
        .update({
          full_name: body.full_name.trim(),
          phone: body.phone?.trim() || null,
          job_title: body.job_title?.trim() || null,
          role: body.role,
          created_by: callerUser.id,
          updated_by: callerUser.id,
        })
        .eq('id', created.user.id);

      await adminClient.from('activity_logs').insert({
        actor_id: callerUser.id,
        action: 'user_created',
        entity_type: 'profile',
        entity_id: created.user.id,
        summary: `Creó la cuenta de ${body.full_name.trim()} (${body.role})`,
      });

      return new Response(JSON.stringify({ user: created.user }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.action === 'invite_user') {
      if (!body.email || !body.full_name || !body.role) {
        return new Response(JSON.stringify({ error: 'Faltan email, nombre o rol.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: invited, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(
        body.email.trim().toLowerCase(),
        {
          data: {
            full_name: body.full_name.trim(),
            role: body.role,
          },
        }
      );

      if (inviteError || !invited.user) {
        return new Response(JSON.stringify({ error: inviteError?.message ?? 'Error al invitar.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      await adminClient
        .from('profiles')
        .update({
          full_name: body.full_name.trim(),
          phone: body.phone?.trim() || null,
          job_title: body.job_title?.trim() || null,
          role: body.role,
          created_by: callerUser.id,
          updated_by: callerUser.id,
        })
        .eq('id', invited.user.id);

      return new Response(JSON.stringify({ user: invited.user }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.action === 'set_active') {
      if (!body.user_id || typeof body.is_active !== 'boolean') {
        return new Response(JSON.stringify({ error: 'Faltan user_id o is_active.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (body.user_id === callerUser.id && !body.is_active) {
        return new Response(JSON.stringify({ error: 'No podés desactivar tu propia cuenta.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      await adminClient.auth.admin.updateUserById(body.user_id, {
        ban_duration: body.is_active ? 'none' : '876000h',
      });

      const { error: updError } = await adminClient
        .from('profiles')
        .update({ is_active: body.is_active, updated_by: callerUser.id })
        .eq('id', body.user_id);

      if (updError) {
        return new Response(JSON.stringify({ error: updError.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Acción no soportada.' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
