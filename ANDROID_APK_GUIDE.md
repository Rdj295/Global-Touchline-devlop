# Panduan Build APK — Global Touchline

Proyek ini sudah dikonfigurasi dengan **Capacitor Android** (`capacitor.config.ts`) dan workflow otomatis **GitHub Actions** (`.github/workflows/build-apk.yml`).

> Catatan: Lingkungan build web ini tidak memiliki Java, Gradle, atau Android SDK, sehingga file biner `.apk` tidak bisa dikompilasi langsung di sini. Gunakan salah satu cara di bawah ini untuk menghasilkan file `.apk` siap pasang di HP Android.

## Opsi 1 — Otomatis via GitHub Actions (Paling Mudah, Tanpa Install Android Studio)

1. Push proyek ini ke repository GitHub Anda (`main` atau `master`).
2. Buka tab **Actions** di repository GitHub Anda.
3. Pilih workflow **Build Android APK** (berjalan otomatis saat push, atau klik **Run workflow**).
4. Setelah selesai, unduh file artifact **`global-touchline-debug-apk`** yang berisi `app-debug.apk`.
5. Pasang `app-debug.apk` di perangkat Android Anda (aktifkan *Install from unknown sources* bila diminta).

## Opsi 2 — Build Lokal dengan Android Studio

Prasyarat: **Node.js >= 24**, Java 21, dan Android Studio.

```bash
npm install
npm run build
npx cap add android   # hanya pertama kali jika folder android/ belum ada
npm run apk:sync      # menjalankan build, cap sync, dan mengunci native portrait
npx cap open android
```

Script `scripts/configure-android-portrait.mjs` otomatis menerapkan `android:screenOrientation="portrait"`, `android:configChanges`, dan `SCREEN_ORIENTATION_PORTRAIT` di `MainActivity` baik untuk build lokal maupun GitHub Actions. Jalankan `npm run apk:portrait` untuk menerapkan pengaturan portrait secara terpisah.

Di Android Studio:
1. Tunggu Gradle sync selesai.
2. Pilih menu **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
3. File APK akan tersedia di `android/app/build/outputs/apk/debug/app-debug.apk`.

## Pengaturan Identitas APK

Anda dapat mengubah `appId`, `appName`, atau `backgroundColor` di `capacitor.config.ts` sebelum menjalankan `npx cap sync android`.
