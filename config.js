/*
  Pengaturan pusat xsaai5dx music.
  Edit file ini saja; kode utama tidak perlu disentuh.
*/
const SITE_CONFIG = {
  brandName: "xsaai5dx music",
  maintenanceMode: false, // Ubah ke true untuk mengunci web & tampilkan halaman perawatan
  maintenanceTitle: "Sistem Sedang Dalam Perawatan",
  maintenanceMessage: "Kami sedang melakukan peningkatan sistem. Silakan kembali beberapa saat lagi.",
  socials: {
    // Link yang masih berisi "xxxx" otomatis disembunyikan
    whatsapp: "https://wa.me/628xxxxxxxxxx",
    whatsappChannel: "https://whatsapp.com/channel/xxxxxxxx",
    tiktok: "https://tiktok.com/@xsaai5dx",
    instagram: "https://instagram.com/xsaai5dx"
  },
  supabase: {
    url: "https://gzrnoramamzgnofjnpfl.supabase.co",
    anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd6cm5vcmFtYW16Z25vZmpucGZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc2MjY1OTAsImV4cCI6MjExMzIwMjU5MH0.nhPQbr0sdRLuu-R24xSt2fqutIhXx1rmVsQdaVj8jaE",
    bucketName: "rendered-videos",
    autoDeleteMinutes: 2,
    maxUploadMB: 50 // batas file Supabase free plan; file lebih besar tidak diupload (tetap bisa diunduh lokal)
  }
};

window.SITE_CONFIG = SITE_CONFIG;
