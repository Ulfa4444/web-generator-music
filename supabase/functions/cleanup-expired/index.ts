// Supabase Edge Function: hapus video kedaluwarsa dari Storage dan tandai di tabel video_jobs.
// Deploy:  supabase functions deploy cleanup-expired --no-verify-jwt
// (dipanggil pg_cron tiap menit; SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY tersedia otomatis)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const BUCKET = Deno.env.get('BUCKET_NAME') ?? 'rendered-videos';

Deno.serve(async (req) => {
  const auth = req.headers.get('Authorization') ?? '';
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  if (auth !== `Bearer ${key}`) {
    return new Response('Unauthorized', { status: 401 });
  }

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, key, {
    auth: { persistSession: false },
  });

  const { data: jobs, error } = await sb
    .from('video_jobs')
    .select('id,file_path')
    .lt('expires_at', new Date().toISOString())
    .neq('status', 'deleted')
    .limit(200);

  if (error) {
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }
  if (!jobs || jobs.length === 0) {
    return Response.json({ ok: true, deleted: 0 });
  }

  const { error: rmErr } = await sb.storage.from(BUCKET).remove(jobs.map((j) => j.file_path));
  if (rmErr) {
    return Response.json({ ok: false, error: rmErr.message }, { status: 500 });
  }

  await sb.from('video_jobs').update({ status: 'deleted' }).in('id', jobs.map((j) => j.id));

  /* jaring pengaman: file yatim di bucket yang lebih tua dari 15 menit tanpa catatan */
  const { data: files } = await sb.storage.from(BUCKET).list('', { limit: 200 });
  const cutoff = Date.now() - 15 * 60 * 1000;
  const orphans = (files ?? [])
    .filter((f) => f.created_at && new Date(f.created_at).getTime() < cutoff)
    .map((f) => f.name);
  if (orphans.length) await sb.storage.from(BUCKET).remove(orphans);

  return Response.json({ ok: true, deleted: jobs.length, orphans: orphans.length });
});
