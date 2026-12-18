/*
  Integrasi Supabase: upload video sementara + pencatatan di tabel video_jobs.
  Pembersihan berlapis:
    1. Edge Function + pg_cron (utama, lihat /supabase)
    2. Timer client-side tepat setelah upload
    3. Sapuan client-side setiap halaman dibuka (cleanupExpired)
*/
const SB_ESM = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';

let client = null;
let loading = null;

const cfg = () => window.SITE_CONFIG.supabase;

export function isConfigured() {
  const s = cfg();
  return !!s && /^https:\/\/[a-z0-9-]+\.supabase\.co/i.test(s.url) && !s.url.includes('YOUR_PROJECT') &&
    !!s.anonKey && !s.anonKey.includes('YOUR_SUPABASE');
}

async function getClient() {
  if (client) return client;
  if (!isConfigured()) throw new Error('Supabase belum dikonfigurasi di config.js');
  if (!loading) {
    loading = import(SB_ESM).then(({ createClient }) => {
      client = createClient(cfg().url, cfg().anonKey, { auth: { persistSession: false } });
      return client;
    });
  }
  return loading;
}

export function maxUploadBytes() {
  return (cfg().maxUploadMB || 50) * 1024 * 1024;
}

async function removeJob(sb, job) {
  const { error } = await sb.storage.from(cfg().bucketName).remove([job.file_path]);
  /* file sudah tidak ada dianggap sukses */
  if (error && !/not.?found/i.test(error.message)) throw error;
  await sb.from('video_jobs').update({ status: 'deleted' }).eq('id', job.id);
}

/* Fallback: hapus semua job yang sudah kedaluwarsa */
export async function cleanupExpired() {
  if (!isConfigured()) return 0;
  try {
    const sb = await getClient();
    const { data, error } = await sb
      .from('video_jobs')
      .select('id,file_path')
      .lt('expires_at', new Date().toISOString())
      .neq('status', 'deleted')
      .limit(50);
    if (error || !data) return 0;
    let n = 0;
    for (const job of data) {
      try { await removeJob(sb, job); n++; } catch { /* dicoba lagi pada sapuan berikutnya */ }
    }
    return n;
  } catch {
    return 0;
  }
}

/*
  Upload blob video. onStatus(msg) opsional.
  Mengembalikan { id, path, expiresAt, signedUrl }.
*/
export async function uploadVideo(blob, ext, onStatus = () => {}) {
  const sb = await getClient();
  const ttlMin = cfg().autoDeleteMinutes || 2;
  const id = crypto.randomUUID();
  const path = `${id}.${ext}`;
  const now = Date.now();
  const expiresAt = new Date(now + ttlMin * 60 * 1000);

  onStatus('Mencatat job');
  const { error: insErr } = await sb.from('video_jobs').insert({
    id, file_path: path, status: 'uploading', expires_at: expiresAt.toISOString()
  });
  if (insErr) throw new Error(`Gagal mencatat job: ${insErr.message}`);

  onStatus('Mengunggah video');
  const { error: upErr } = await sb.storage.from(cfg().bucketName).upload(path, blob, {
    contentType: blob.type || 'video/mp4', upsert: false, cacheControl: '0'
  });
  if (upErr) {
    await sb.from('video_jobs').update({ status: 'failed' }).eq('id', id);
    throw new Error(`Gagal upload: ${upErr.message}`);
  }
  await sb.from('video_jobs').update({ status: 'ready' }).eq('id', id);

  const { data: signed } = await sb.storage.from(cfg().bucketName).createSignedUrl(path, ttlMin * 60);

  /* timer client-side: hapus tepat saat kedaluwarsa */
  setTimeout(() => { removeJob(sb, { id, file_path: path }).catch(() => {}); }, ttlMin * 60 * 1000 + 1500);

  return { id, path, expiresAt, signedUrl: signed ? signed.signedUrl : null };
}
