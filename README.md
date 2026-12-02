# RMC Arena

## Menjalankan aplikasi

1. Jalankan `npm install`.
2. Salin `.env.example` menjadi `.env`, lalu isi `ADMIN_INITIAL_PASSWORD` dengan kata sandi admin yang kuat.
3. Jalankan `npm start`.

Akun admin awal dibuat saat database baru pertama kali dijalankan. Untuk Railway, set `NODE_ENV=production` dan opsional `ADMIN_INITIAL_PASSWORD`. Jika password admin tidak diset, akun fallback adalah `admin` dengan password `admin12345`. Untuk penyimpanan SQLite permanen, tambahkan Railway Volume dan set `DATA_DIRECTORY=/data` atau `DATABASE_PATH=/data/database.db`.

Untuk membuat akun pembeli demo, set `BUYER_INITIAL_PASSWORD` dan `BUYER_INITIAL_PIN` sebelum database pertama dijalankan.