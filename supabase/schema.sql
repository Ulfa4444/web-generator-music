-- ============================================================
--  xsaai5dx music : skema Supabase
--  Jalankan seluruh file ini di Supabase Dashboard > SQL Editor
-- ============================================================

-- 1. Bucket privat untuk video sementara (batas 50 MB per file)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rendered-videos', 'rendered-videos', false, 52428800,
        array['video/mp4', 'video/webm'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 2. Tabel pencatat job
create table if not exists public.video_jobs (
  id          uuid primary key default gen_random_uuid(),
  file_path   text        not null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default (now() + interval '2 minutes'),
  status      text        not null default 'uploading'
              check (status in ('uploading', 'ready', 'failed', 'deleted'))
);

create index if not exists video_jobs_expires_idx
  on public.video_jobs (expires_at) where status <> 'deleted';

alter table public.video_jobs enable row level security;

-- 3. Kebijakan akses untuk anon key (web tanpa login).
--    Catatan: ini membuat siapa pun yang memegang anon key dapat menulis ke bucket ini.
--    Karena file otomatis terhapus dalam 2 menit dan bucket dibatasi ukuran/tipe,
--    risikonya kecil. Untuk keamanan penuh, pindahkan upload ke Edge Function.
drop policy if exists "jobs insert"  on public.video_jobs;
drop policy if exists "jobs select"  on public.video_jobs;
drop policy if exists "jobs update"  on public.video_jobs;

create policy "jobs insert" on public.video_jobs for insert to anon with check (true);
create policy "jobs select" on public.video_jobs for select to anon using (true);
create policy "jobs update" on public.video_jobs for update to anon using (true) with check (true);

drop policy if exists "rv upload" on storage.objects;
drop policy if exists "rv read"   on storage.objects;
drop policy if exists "rv delete" on storage.objects;

create policy "rv upload" on storage.objects for insert to anon
  with check (bucket_id = 'rendered-videos');
create policy "rv read" on storage.objects for select to anon
  using (bucket_id = 'rendered-videos');
create policy "rv delete" on storage.objects for delete to anon
  using (bucket_id = 'rendered-videos');

-- 4. Pembersihan terjadwal (utama) lewat Edge Function + pg_cron.
--    Menghapus baris di storage.objects lewat SQL TIDAK menghapus file fisiknya,
--    jadi penghapusan file harus lewat Storage API di Edge Function (supabase/functions/cleanup-expired).
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Ganti <PROJECT_REF> dan <SERVICE_ROLE_KEY> sebelum dijalankan.
-- Disarankan menyimpan key di Vault: select vault.create_secret('<SERVICE_ROLE_KEY>', 'service_role_key');
select cron.unschedule('cleanup-expired-videos')
where exists (select 1 from cron.job where jobname = 'cleanup-expired-videos');

select cron.schedule(
  'cleanup-expired-videos',
  '* * * * *',  -- setiap menit
  $$
  select net.http_post(
    url     := 'https://<PROJECT_REF>.supabase.co/functions/v1/cleanup-expired',
    headers := jsonb_build_object(
      'Content-Type',  'application/json',
      'Authorization', 'Bearer <SERVICE_ROLE_KEY>'
    ),
    body    := '{}'::jsonb
  );
  $$
);

-- 5. Pembersihan baris metadata lama (catatan yang sudah 'deleted' lebih dari 1 hari)
select cron.unschedule('purge-old-video-jobs')
where exists (select 1 from cron.job where jobname = 'purge-old-video-jobs');

select cron.schedule(
  'purge-old-video-jobs',
  '0 * * * *',
  $$ delete from public.video_jobs where status in ('deleted', 'failed') and created_at < now() - interval '1 day'; $$
);

-- 6. Query pemeriksaan
-- select * from public.video_jobs order by created_at desc limit 20;
-- select * from cron.job_run_details order by start_time desc limit 10;
