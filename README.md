# RMC Arena

## Menjalankan aplikasi

1. Jalankan `npm install`.
2. Salin `.env.example` menjadi `.env`, lalu isi `ADMIN_INITIAL_PASSWORD` dengan kata sandi admin yang kuat.
3. Jalankan `npm start`.

Akun admin awal dibuat saat database baru pertama kali dijalankan. Untuk Railway, set `NODE_ENV=production` dan opsional `ADMIN_INITIAL_PASSWORD`. Jika password admin tidak diset, akun fallback adalah `admin` dengan password `admin12345`.

Untuk mencegah data hilang saat redeploy:

1. Di Railway, buka service aplikasi lalu tab `Volumes` dan buat Volume.
2. Mount Volume ke `/data`.
3. Di tab `Variables`, set `DATA_DIRECTORY=/data` atau `DATABASE_PATH=/data/database.db`.
4. Redeploy aplikasi setelah Volume dan variabel sudah disimpan.

Setup ini melindungi database untuk redeploy berikutnya. Database yang sudah hilang dari filesystem lama tidak dapat dipulihkan oleh Volume baru; data lama perlu dipulihkan dari backup atau snapshot sebelum redeploy, jika tersedia.

Untuk membuat akun pembeli demo, set `BUYER_INITIAL_PASSWORD` dan `BUYER_INITIAL_PIN` sebelum database pertama dijalankan.

Untuk tautan invoice pada notifikasi WhatsApp, set `PUBLIC_APP_URL` ke alamat publik aplikasi (contoh `https://tiket.example.com`). Jika berjalan di Railway, aplikasi juga mencoba menggunakan `RAILWAY_PUBLIC_DOMAIN` secara otomatis.

## Kasera Pay

Admin dapat mengaktifkan Kasera Pay di `Pengaturan` -> `Metode Pembayaran`, lalu mengisi API Key (`kp_test_...` atau `kp_live_...`) dan Webhook Secret. Rahasia disimpan di server dan tidak dikirim ke checkout. URL webhook yang perlu didaftarkan di dashboard Kasera adalah `https://<domain-aplikasi>/api/kasera/webhook`.

Pembayaran dibuat melalui `POST https://pay.kasera.id/v1/transactions`. Status pesanan berubah otomatis menjadi `LUNAS` setelah webhook `payment.paid` lolos verifikasi signature dan nominalnya cocok; event `payment.expired` dan `payment.failed` tidak mengubah pesanan yang sudah lunas.