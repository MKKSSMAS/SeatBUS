# SeatBUS

Manajemen rombongan bus dan penginapan MKKS dengan Next.js, PostgreSQL (Supabase), pendaftaran peserta, dan persetujuan pindah.

## Fitur

- Dashboard khusus panitia setelah login. API pengelolaan membutuhkan cookie sesi HttpOnly, SameSite Strict, masa berlaku 8 jam; semua mutasi memeriksa Origin.
- Bus dengan kapasitas 1–80, konfigurasi 2–2/2–3, lorong, absensi, status pembayaran, daftar tunggu, cetak dan CSV.
- Hotel, vila, losmen; kapasitas kamar, catatan, tanggal menginap, pembagian penghuni.
- Drag-and-drop (mouse, sentuh, keyboard) antar kursi; melepas peserta di kartu bus memindahkan ke kursi kosong pertama. Kursi terisi ditukar oleh panitia. Peserta daftar tunggu dapat digeser ke kursi.
- Drag-and-drop penghuni antarkamar atau dari daftar belum mendapat kamar. Kamar penuh menolak perpindahan.
- `/daftar`: peserta mengisi nama, WhatsApp, kelompok yang ditetapkan panitia, dan memilih kursi/kamar tersedia. Peserta boleh belum memilih tempat.
- Portal pribadi berupa link rahasia setelah pendaftaran. Peserta hanya melihat datanya sendiri dan ketersediaan, tanpa daftar nama peserta lain.
- Peserta mengajukan pindah kursi/kamar melalui portal. Panitia menyetujui/menolak. Tujuan diperiksa kembali saat persetujuan; penempatan tidak berubah selama menunggu.
- Impor `.xlsx` maksimal 5 MB/1000 baris per batch, template Excel, pratinjau dan pemeriksaan seluruh baris. Kesalahan nama/WhatsApp/kelompok dan duplikat dalam file atau data yang sudah ada membatalkan impor sampai diperbaiki.
- Kelompok dikelola panitia (1–100 pilihan). Peserta baru dan hasil impor berstatus belum lunas.
- Data online dibaca ulang setiap 10 detik oleh dashboard dan 15 detik oleh portal. Penyimpanan memakai nomor revisi: perubahan bersamaan tidak menimpa diam-diam. Konflik memblokir editor; pengguna dapat mengunduh perubahan dan memuat ulang data online.
- Backup/restore JSON, migrasi data lokal lama secara eksplisit jika database belum berisi data. Data contoh versi lama tidak otomatis dimasukkan ke database.

## Menjalankan

```sh
npm install
npm run dev
npm test
npm run build
```

Buka http://localhost:3000. Tanpa konfigurasi database/password, aplikasi menampilkan halaman konfigurasi, bukan data contoh dan bukan keberhasilan simpan palsu.

## Aktivasi Supabase di Vercel

1. Project `seatbus` pada workspace MKKS → Storage → Create Database → Supabase. Pemilik akun harus menyetujui ketentuan penyedia. Pilih paket gratis jika tersedia; jangan aktifkan paket berbayar tanpa persetujuan.
2. Hubungkan database khusus SeatBUS ke project. Pastikan environment **Production** dan **Preview** memperoleh `POSTGRES_URL` (atau `DATABASE_URL`) berupa koneksi pooler PostgreSQL. Gunakan nama variabel tanpa prefix, atau salin koneksi ke `POSTGRES_URL` di environment project.
3. Tambahkan `SEATBUS_ADMIN_PASSWORD` sebagai environment variable sensitif, minimal 14 karakter, dibuat dan dimasukkan sendiri oleh pengelola. Jangan memasukkannya ke repository, frontend, chat publik, atau variable `NEXT_PUBLIC_*`. Semua panitia menggunakan password ini. Mengganti password membatalkan sesi lama.
4. Deploy branch fitur untuk uji preview. Database dan tiga tabel `seatbus_state`, `seatbus_portal`, `seatbus_limits` dibuat otomatis pada akses pertama oleh backend. RLS diaktifkan tanpa kebijakan publik; hanya koneksi backend yang boleh mengakses. Tidak ada service key/database URL di browser.
5. Uji login, pendaftaran, benturan dua peserta pada kursi sama, persetujuan pindah, impor Excel, drag-and-drop, dan akses dari dua browser sebelum promosi produksi.

`seatbus_state` menyimpan dokumen perjalanan dalam JSONB dengan revisi. Transaksi PostgreSQL `SELECT FOR UPDATE` membuat pendaftaran dan persetujuan perpindahan atomik. Perubahan dashboard menggunakan compare-and-swap revisi. Portal menyimpan hash token (bukan token aslinya) pada tabel terpisah. Ini disiapkan untuk satu perjalanan/workspace; pemisahan beberapa perjalanan dan akun panitia individual belum tersedia.

Database membatasi percobaan login, registrasi, dan portal per alamat IP dalam jendela 15 menit. Link portal dapat diterbitkan ulang panitia di Pendaftaran & impor; link sebelumnya langsung tidak berlaku. Link ini rahasia: siapapun yang memegangnya dapat mengakses portal peserta terkait.

## Data lama

Data browser lama tetap ada di `localStorage` dengan key `seatbus-v1`. Jangan hapus data browser sebelum backup. Panitia login di browser asal lalu pilih Pendaftaran & impor → Migrasikan data lokal. Migrasi hanya tersedia pada database kosong. Pilihan lain: backup JSON di versi lama, lalu restore melalui dashboard baru. Selalu periksa indikator **Tersimpan online** sebelum menutup halaman.

## Verifikasi

`npm test` menguji penukaran kursi, perpindahan antarbus, penolakan kursi terisi/lorong, kapasitas kamar, identitas peserta, backup lama, dan pemeriksaan duplikat. Build memeriksa TypeScript dan rute. Pengujian database cloud dan sinkronisasi antarperangkat harus dilakukan setelah integrasi dan password diaktifkan; keberhasilan build saja tidak membuktikan aktivasi provider.
