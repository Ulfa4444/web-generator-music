# xsaai5dx music

Generator video template pemutar musik. HTML, CSS, dan Vanilla JS (ES modules), tanpa build step.

## Menjalankan lokal

ES module tidak bisa dibuka lewat `file://`. Jalankan server statis:

    python3 -m http.server 8000

Buka http://localhost:8000

## Deploy

Folder ini sudah statis penuh. Upload ke GitHub Pages, Vercel (Framework: Other, tanpa build command), atau Netlify.

## Pengaturan

Semua pengaturan ada di `config.js`: nama brand, mode perawatan, link sosial, kredensial Supabase.
Link sosial yang masih berisi `xxxx` otomatis disembunyikan.

## Setup Supabase

1. Buat project di https://supabase.com
2. Buka SQL Editor, jalankan `supabase/schema.sql`. Isinya bucket privat `rendered-videos`, tabel `video_jobs`, kebijakan RLS, dan cron.
3. Ganti `<PROJECT_REF>` dan `<SERVICE_ROLE_KEY>` di bagian cron pada file SQL tersebut.
4. Deploy Edge Function pembersih:

        supabase functions deploy cleanup-expired --no-verify-jwt

5. Isi `url` dan `anonKey` di `config.js` (Project Settings, API).

### Pembersihan 2 menit

`expires_at` diisi `waktu upload + autoDeleteMinutes`. Penghapusan berlapis:

1. pg_cron memanggil Edge Function `cleanup-expired` setiap menit (mekanisme utama; cron minimum 1 menit, jadi file terhapus paling lambat sekitar 3 menit setelah upload).
2. Timer client-side menghapus file tepat saat `expires_at` bila tab masih terbuka.
3. `cleanupExpired()` berjalan setiap halaman dibuka dan membersihkan sisa job kedaluwarsa.

Batas upload `maxUploadMB` (default 50) mengikuti batas file Supabase free plan. Video lebih besar tidak diunggah, tetap bisa diunduh lokal.

Catatan keamanan: kebijakan RLS memberi anon key hak tulis ke bucket ini agar web bisa upload tanpa login. Risikonya dibatasi oleh ukuran, tipe file, dan hapus otomatis. Untuk kontrol penuh, pindahkan upload ke Edge Function.

## Struktur

    index.html
    config.js                 pengaturan pusat
    css/styles.css
    js/app.js                 penghubung UI
    js/player.js              audio, durasi, seek, volume, analyser
    js/exporter.js            canvas + audio ke video (MediaRecorder)
    js/renderer.js            latar belakang dan penskalaan kartu
    js/visualizer.js          analyser multi-band (bass/low-mid/mid/high), 32 bar log, bass pulse
    js/draw.js                primitif gambar (teks, slider, pil, kartu kaca)
    js/icons.js               ikon SVG bergaya SF Symbols, satu sumber untuk canvas dan DOM
    js/supabase.js            upload, job, cleanup client-side
    js/template/             11 template (set-a: 1-4, set-b: 5-8, set-c: 9-11)
    supabase/schema.sql
    supabase/functions/cleanup-expired/index.ts

## Menambah template

Tambah objek di `js/template/` dengan `box`, `orient`, `fields`, dan `draw(ctx, state, scale)`, lalu daftarkan di `templates/index.js`. Koordinat memakai piksel gambar referensi.

## Catatan export

- Render berjalan real-time: lagu 4 menit butuh sekitar 4 menit. Tab harus tetap terbuka di layar depan.
- Format otomatis: MP4 (H.264/AAC) bila browser mendukung, selain itu WebM (VP9/Opus). Chrome desktop dan Safari terbaru mendukung MP4.
- Opsi 2K dan 4K dinonaktifkan pada perangkat yang kemampuannya diperkirakan kurang.

## Visualizer dan blur

- `js/visualizer.js` membaca `AnalyserNode` (fftSize 2048, smoothing 0.78). Preview dan export memakai instance yang sama, jadi video bergerak mengikuti lagu.
- Slider Blur latar (0-40px) dinyatakan pada sisi pendek 1080 dan diskalakan otomatis, jadi preview dan hasil export identik.
- Slider Reaksi bass mengatur denyut kartu (maks 1.025x), kilau border, dan kepekaan indikator bar di semua template. 0% mematikannya.
- Judul panjang bergeser ping-pong (marquee) di preview dan hasil export.
- Export: audio direkam lewat MediaStreamDestination pada level penuh (volume slider tidak memengaruhi), dicek ulang setelah render, dan otomatis direkam ulang lewat jalur cadangan bila audio tidak terdeteksi. Biarkan tab di layar depan selama render.
- Folder template bernama `js/template/` (tunggal). Pastikan nama folder di repo sama.
