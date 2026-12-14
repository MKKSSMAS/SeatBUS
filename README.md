# SeatBUS

Aplikasi manajemen rombongan bus menggunakan Next.js App Router, React, TypeScript, dan Lucide. Dibuat berdasarkan alur aplikasi DenahBus dengan desain baru yang responsif.

## Menjalankan

```sh
npm install
npm run dev
```

Buka http://localhost:3000. Validasi produksi: `npm run build`.

## Fitur

- Armada dengan kapasitas 1–80 kursi, preset 34/35/50, konfigurasi 2–2 dan 2–3.
- Denah interaktif, edit lorong, peserta, pembayaran, catatan, pindah/tukar kursi antarbus.
- Absensi sekali klik, pencarian, filter, manifest, dan rekap kelompok.
- Daftar tunggu dan alokasi otomatis; menghapus bus memindahkan peserta ke daftar tunggu.
- Backup/restore JSON tervalidasi, ekspor CSV, cetak denah/manifest atau simpan PDF.
- Data contoh fiktif; data disimpan dalam localStorage pada browser/perangkat yang sama.

## Deploy Vercel

Import repository GitHub ke Vercel, pilih framework **Next.js**, gunakan root directory `./`, dan deploy. Tidak membutuhkan environment variable. Node.js 22 atau lebih baru direkomendasikan.

Data peserta tidak dikirim ke server dan tidak tersinkron antarperangkat. Hosting Vercel tidak mengubah sifat penyimpanan lokal. Gunakan Backup sebelum mengganti perangkat atau membersihkan data browser. Tambahkan database dan autentikasi sebelum menjadikan aplikasi layanan bersama.

## Pengaturan penginapan

Menu **Kamar penginapan** mendukung hotel, vila, dan losmen. Tambahkan nama, alamat, tanggal masuk/keluar, kemudian kamar beserta kapasitas dan catatannya. Pilih penghuni dari peserta bus maupun daftar tunggu. Kapasitas dibatasi dan satu peserta hanya dapat menempati satu kamar. Identitas peserta tetap sama saat pindah bus/kursi. Data lama otomatis mendapatkan identitas peserta; backup lama tetap dapat dipulihkan. Data penginapan ikut backup JSON; daftar kamar dapat diekspor CSV dan dicetak.
