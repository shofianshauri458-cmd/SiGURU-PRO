# Panduan Build Aplikasi Multi-Platform (Laptop .EXE, Android .APK, iPhone iOS)

Aplikasi **GURU ADMIN PRO** kini mendukung dua jalur pemasangan:

## 1. Instalasi Langsung (PWA Cross-Platform — Aktif Sekarang)
Tanpa kompilasi tambahan, aplikasi sudah dilengkapi Web App Manifest, Service Worker offline, dan ikon standar di `public/`:
- **Laptop (Windows / macOS)**: Buka di Chrome atau Edge -> klik tombol **Install App** di header aplikasi (atau ikon instal di address bar) untuk memasang sebagai aplikasi desktop mandiri.
- **Android**: Buka di Chrome -> klik **Install App** (atau menu Chrome -> *Tambahkan ke layar utama*).
- **iPhone / iPad (iOS)**: Buka di Safari -> klik tombol **Install iOS** (atau ikon *Share* -> *Tambah ke Layar Utama*).

---

## 2. Build Binary Native (.EXE, .APK, iOS .IPA)

### A. Laptop Windows (`.exe` via Electron)
Konfigurasi siap di `electron/main.cjs`, `electron/preload.cjs`, `electron-builder.json`, dan `build/icon.ico`:
```bash
npm install
npm run build
npm install --no-save electron electron-builder
npx electron-builder --config electron-builder.json --win
```
Hasil installer & portable `.exe` berada di folder `release/`.

### B. Android (`.apk` / `.aab` via Capacitor)
Konfigurasi siap di `capacitor.config.json`:
```bash
npm install
npm run build
npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
cd android && ./gradlew assembleDebug
```
File APK tersedia di `android/app/build/outputs/apk/debug/app-debug.apk`.

### C. iPhone / iPad (`iOS` via Capacitor + Xcode di macOS)
```bash
npm install
npm run build
npm install --no-save @capacitor/core @capacitor/cli @capacitor/ios
npx cap add ios
npx cap sync ios
npx cap open ios
```
Lalu lakukan *Archive / Distribute App* di Xcode (memerlukan macOS dan Apple Developer signing).

Anda juga dapat menjalankan workflow otomatis multi-OS melalui GitHub Actions pada `.github/workflows/build-native-apps.yml`.
