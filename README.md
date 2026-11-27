# Vaani — Offline Hindi Text-to-Speech & Voice Clarity Studio

Vaani is an offline-first Hindi (`hi-IN`) and Indian English (`en-IN`) text-to-speech and noise-cleared voice recognition app built with **zero paid APIs**. It runs entirely on local device speech synthesis and real-time Web Audio API signal processing, and includes an exportable **Flutter + Android Kotlin** project for native Android builds.

---

## Key Capabilities

- **Local Offline Text-to-Speech**: Uses the device's built-in SpeechSynthesis engine with Hindi (`hi-IN`) and English (`en-IN`) voice prioritization, speaking rate/pitch/volume controls, live word highlighting, and an offline Hinglish-to-Devanagari helper.
- **Noise Clearing & Low-Volume Detection**: Real-time Web Audio DSP pipeline with high-pass rumble cut, low-pass hiss cut, adaptive noise gate, low-volume speech alerts, automatic gain boost, 2-second ambient noise floor calibration, and raw-vs-cleaned A/B audio recording.
- **Offline Phrasebook**: Curated and custom Hindi phrases saved in local device storage (`localStorage`) for instant playback without an internet connection.
- **Exportable Flutter Android App**: Ready-to-use Dart and Android Kotlin source files (`flutter_tts`, on-device `speech_to_text`, Android `NoiseSuppressor`, `AcousticEchoCanceler`, and `AutomaticGainControl`) accessible from the **Flutter Code** tab.

---

## 1. Run Locally (Web App)

### Prerequisites
- **Node.js** `v18+` (recommended `v20+`)
- **npm** `v9+`
- A modern browser (Chrome, Edge, or Android Chrome recommended for full local voice discovery and Web Audio/Speech API support)

### Setup & Start
```bash
# 1. Install dependencies
npm install

# 2. Start the local development server on port 3000
npm run dev
```

Open **`http://localhost:3000`** in your browser.

> **No API keys required:** Vaani does not make paid or cloud API calls. You do not need to configure any secret keys to run the app locally or live.

### Useful Scripts
```bash
# Type-check the codebase
npm run lint

# Build the production bundle into dist/
npm run build

# Preview the production build locally
npm run preview
```

---

## 2. Deploy & Use Live (Web App)

Because Vaani is a client-side static Vite app with zero backend dependencies, it can be deployed directly to any HTTPS static host.

> **Important (HTTPS Required for Microphone):** Browsers only allow microphone access (`getUserMedia` and `SpeechRecognition`) on **`https://`** origins or **`http://localhost`**. Always serve the live app over HTTPS.

### Build Output
- **Build command:** `npm run build`
- **Output directory:** `dist`

### Deployment Options

#### Option A: Vercel / Netlify / Cloudflare Pages
1. Connect your repository (or upload the project).
2. Set **Build Command** to `npm run build`.
3. Set **Publish / Output Directory** to `dist`.
4. Deploy — HTTPS is enabled automatically.

#### Option B: Firebase Hosting
```bash
npm install -g firebase-tools
firebase login
firebase init hosting   # Choose "dist" as public directory, single-page app: Yes
npm run build
firebase deploy
```

#### Option C: Self-Hosted Static Server (Nginx / Caddy)
Run `npm run build` and serve the contents of `dist/` behind an HTTPS reverse proxy (e.g., Caddy with automatic TLS or Nginx with Let's Encrypt), redirecting unknown routes to `index.html`.

---

## 3. Enable Full Offline Hindi Support on Devices

To ensure high performance with **no active internet connection**:

- **Android Devices**:
  1. Open **Settings → System → Languages & input → Text-to-speech output** (or **Accessibility → Text-to-speech output**).
  2. Tap the gear icon next to **Speech Recognition and Synthesis from Google**.
  3. Select **Install voice data → Hindi (India)** and download the offline voice pack once.
  4. For offline dictation, go to **Google App / System Settings → Voice → Offline speech recognition** and download **Hindi (India)**.
- **Desktop (Windows / macOS / Linux)**:
  - Install the system **Hindi (`hi-IN`)** speech language pack in OS Accessibility / Speech settings, then click the refresh icon in Vaani's **Local Voice Engine** panel.

---

## 4. Run & Release the Native Flutter Android App

Vaani includes the full native Flutter + Android Kotlin source code in the **Flutter Code** tab (`src/data/flutterProjectFiles.ts`).

### Prerequisites
- **Flutter SDK** `3.19+` (Dart `>=3.3.0`)
- **Android Studio / Android SDK** (API 24+ minimum, API 34 target recommended)
- An Android phone with USB debugging enabled (recommended over emulators for testing real microphone noise clearing and hardware `NoiseSuppressor`)

### Local Android Testing
```bash
# 1. Create a new Flutter project
flutter create --org com.vaani.offline vaani_offline_tts
cd vaani_offline_tts

# 2. Replace the generated files with the files from Vaani's "Flutter Code" tab:
#    - pubspec.yaml
#    - lib/main.dart
#    - lib/services/offline_tts_service.dart
#    - lib/services/voice_dsp_service.dart
#    - android/app/src/main/kotlin/com/vaani/offline/MainActivity.kt
#    - android/app/src/main/AndroidManifest.xml

# 3. Install Flutter packages
flutter pub get

# 4. Run on a connected Android device
flutter run
```

### Live Android Production Build
```bash
# Build a release APK for direct installation / offline field distribution
flutter build apk --release
# Output: build/app/outputs/flutter-apk/app-release.apk

# Or build an Android App Bundle (AAB) for Google Play Store
flutter build appbundle --release
# Output: build/app/outputs/bundle/release/app-release.aab
```

---

## 5. Quick Usage Guide (Noise Clearing & Low-Volume Detection)

1. Open the **Listen & Clean** tab and click **Start Mic Monitor**.
2. Stay quiet for 2 seconds and click **Calibrate Noise Floor (2s)** so Vaani measures your room's ambient fan, wind, or street noise and adjusts the Noise Gate automatically.
3. Keep **Noise Clearing Filter** and **Low-Volume Auto-Gain Boost** turned on.
4. Speak quietly to verify the **Low-volume audio input detected** alert and live **Auto-Gain Boost (+dB)** readout.
5. Click **Record Raw vs. Cleaned Sample** to hear a side-by-side offline comparison of your original microphone input versus the noise-cleared, gain-boosted speech.

---

## Troubleshooting

- **Microphone blocked on live site**: Confirm the URL uses `https://` (not `http://` over a LAN IP) and that browser microphone permission is allowed.
- **No Hindi voices listed**: Click the refresh icon in **Local Voice Engine**, or install the free Hindi (`hi-IN`) voice pack in your OS/Android settings.
- **Dictation shows a network notice while offline in a desktop browser**: Desktop browsers often route `SpeechRecognition` through browser vendor servers; use the exported **Flutter Android** app with `onDevice: true` and the downloaded Android Hindi offline pack for 100% offline speech recognition.
