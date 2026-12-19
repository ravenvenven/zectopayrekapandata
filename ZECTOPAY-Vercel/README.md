# ZECTOPAY Pro untuk Vercel

## Instalasi produksi

1. Buat proyek Supabase khusus atau gunakan proyek ZECTOPAY Pro yang sudah ada. Buka SQL Editor → New query, salin isi supabase.sql dan klik Run. Tabel zecto_store menyimpan satu dokumen untuk toko kecil. Hak akses dibatasi ke server. Pastikan Data API aktif untuk public.
2. Buat repositori GitHub privat. Unggah isi folder hasil ekstraksi. Folder api dan public harus sejajar dengan package.json dan vercel.json di tingkat teratas. Jangan unggah ZIP, file .env, data.json atau cadangan pelanggan.
3. Di https://vercel.com/new pilih Import untuk repositori itu. Preset Other, Root Directory ./, biarkan pengaturan build bawaan. Output public sudah ditetapkan di vercel.json. Pilih paket yang mendukung penggunaan bisnis jika dipakai untuk toko.
4. Masukkan Environment Variables khusus Production. Simpan kunci dan sandi sebagai data sensitif.

| Nama | Isi |
|---|---|
| SUPABASE_URL | Project URL https://IDPROYEK.supabase.co tanpa garis miring akhir |
| SUPABASE_SECRET_KEY | Secret key sb_secret_… dari Settings → API Keys. Jangan gunakan anon atau publishable |
| ADMIN_PASSWORD | Sandi awal pilihan sendiri, 16–256 karakter, hanya dipakai jika database kosong |
| CRON_SECRET | Teks acak privat minimal 32 karakter tanpa spasi, berbeda dari sandi |
| WA_ENABLED | no |

5. Klik Deploy, buka domain Production lalu masuk sebagai admin. Login dikelola aplikasi, bukan Supabase Auth. Jika tabel sudah berisi akun, gunakan sandi admin lama. Setelah inisialisasi, ganti sandi dari menu Akun, hapus ADMIN_PASSWORD dan lakukan Redeploy. Mengubah variabel itu tidak mereset sandi yang sudah ada.
6. Uji tambah pelanggan percobaan, muat ulang dan cek datanya. Jika sudah memakai database Supabase lama, hentikan server lama sebelum beralih. Jangan menjalankan dua pengirim pengingat pada database sama. Untuk data lokal, unduh Cadangan JSON dari versi Pro lama, buat ulang username reseller yang sama, lalu pulihkan lewat Cadangan. Pemulihan mengganti semua pelanggan dan mereset persetujuan pengingat. Versi HTML awal bisa memakai Impor CSV. Periksa data sebelum membuang salinan asli.

## WhatsApp opsional

Di Environment Variables Production, tambahkan WA_PHONE_ID (Phone Number ID), WA_TOKEN (token Meta), WA_TEMPLATE (nama template disetujui), WA_VERSION (versi Graph API aktif termasuk awalan v), WA_LANG (kode bahasa template, default id) dan ubah WA_ENABLED ke yes. Redeploy setelah perubahan. Template body harus memiliki dua parameter teks berurutan, nama dan tanggal, tanpa parameter lain.

Contoh teks untuk diajukan ke Meta

Halo {{1}}, langganan Anda berakhir pada {{2}}. Silakan hubungi kami untuk perpanjangan atau berhenti menerima pengingat.

Jadwal 02.00 UTC sekitar 09.00 WIB di produksi. Hanya pelanggan yang memberi izin, pada H-3, H-1 dan hari terakhir. Uji dengan nomor sendiri sebelum mengaktifkan pengiriman pelanggan. Pesan dapat dikenai biaya. Lihat menu WhatsApp dan log Vercel. Diterima API belum menjamin pesan sampai. Tidak ada percobaan ulang otomatis jika gagal atau jadwal terlewat. Maksimal 30 pesan per hari dan bisa lebih sedikit jika fungsi kehabisan waktu. Tinjau manual bila volume tinggi.

## Jika ada masalah

- 404 halaman utama atau /api/app tidak ditemukan saat login — cek struktur GitHub dan Root Directory. Akses GET langsung ke /api/app tanpa token memang ditolak.
- Pesan konfigurasi Supabase — periksa URL, key, SQL dan cakupan Production lalu Redeploy. Jangan mengirim kunci lewat chat.
- Sesi berlaku delapan jam. Jika ada konflik penulisan, pilih Muat ulang lalu ulangi perubahan. Cadangkan berkala. Batasi ukuran data pelanggan hingga sekitar 3 MB. Gunakan desain tabel terpisah dan antrean pengiriman sebelum memperbesar skala.
- Setelah push ke cabang produksi, periksa status Ready dan commit terakhir pada Deployments. Buka domain Production, bukan URL preview lama.
