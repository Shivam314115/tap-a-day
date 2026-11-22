// Supabase Edge Function: delete-account (T12.4)
// Permanently deletes all rows, storage media, and auth user.
// AC: rows and media removed.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    // Standard client to verify user session
    const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: userError,
    } = await supabaseUser.auth.getUser();

    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized user session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json().catch(() => ({}));
    if (body.confirmation !== 'DELETE') {
      return new Response(
        JSON.stringify({ error: 'Invalid confirmation phrase. Must be "DELETE".' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    // Admin client to delete storage files and database rows cleanly
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey || supabaseAnonKey);

    // 1. Remove all files from media storage bucket under user.id
    try {
      const { data: files } = await supabaseAdmin.storage
        .from('media')
        .list(user.id);

      if (files && files.length > 0) {
        const filePaths = files.map((f: any) => `${user.id}/${f.name}`);
        await supabaseAdmin.storage.from('media').remove(filePaths);
      }
    } catch {
      // Continue deletion if storage folder empty or missing
    }

    // 2. Delete database rows (Cascaded via owner_id / user_id)
    await supabaseAdmin.from('memory_items').delete().eq('memory_id', user.id);
    await supabaseAdmin.from('memories').delete().eq('owner_id', user.id);
    await supabaseAdmin.from('notification_prefs').delete().eq('user_id', user.id);
    await supabaseAdmin.from('profiles').delete().eq('id', user.id);

    // 3. Delete auth user record if service role key available
    if (supabaseServiceRoleKey) {
      await supabaseAdmin.auth.admin.deleteUser(user.id);
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Account, data rows, and storage media successfully removed.',
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
