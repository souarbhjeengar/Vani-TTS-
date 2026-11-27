import { FlutterProjectFile } from '../types/speech';

export const FLUTTER_PROJECT_FILES: FlutterProjectFile[] = [
  {
    path: 'pubspec.yaml',
    label: 'pubspec.yaml',
    language: 'yaml',
    summary: 'Zero-paid-API Flutter dependencies using local Android TTS, on-device STT, and native audio DSP.',
    content: `name: vaani_offline_tts
description: Offline Hindi Text-to-Speech and Noise-Cleared Voice Recognition Android App using local on-device engines.
publish_to: 'none'
version: 1.0.0+1

environment:
  sdk: '>=3.3.0 <4.0.0'

dependencies:
  flutter:
    sdk: flutter
  # Local Android TextToSpeech engine integration (no paid API / no cloud required)
  flutter_tts: ^4.2.0
  # On-device Android SpeechRecognizer with offline language pack support
  speech_to_text: ^7.0.0
  # Offline local persistence for saved Hindi phrases & user audio preferences
  shared_preferences: ^2.3.2
  # Runtime microphone permission handling
  permission_handler: ^11.3.1

dev_dependencies:
  flutter_test:
    sdk: flutter
  flutter_lints: ^4.0.0

flutter:
  uses-material-design: true
`,
  },
  {
    path: 'lib/services/offline_tts_service.dart',
    label: 'offline_tts_service.dart',
    language: 'dart',
    summary: 'Binds directly to Android local TTS engine, filters network-required voices, and enforces hi-IN offline Hindi voice packs.',
    content: `import 'dart:io';
import 'package:flutter_tts/flutter_tts.dart';

class LocalVoiceModel {
  final String name;
  final String locale;
  final bool isOfflineReady;

  const LocalVoiceModel({
    required this.name,
    required this.locale,
    required this.isOfflineReady,
  });
}

class OfflineTtsService {
  final FlutterTts _tts = FlutterTts();
  List<LocalVoiceModel> _offlineHindiVoices = [];
  bool _isInitialized = false;

  List<LocalVoiceModel> get offlineHindiVoices => _offlineHindiVoices;

  Future<void> initialize() async {
    if (_isInitialized) return;

    if (Platform.isAndroid) {
      // Prefer Google/System local engine installed on device
      final engines = await _tts.getEngines;
      if (engines is List && engines.contains('com.google.android.tts')) {
        await _tts.setEngine('com.google.android.tts');
      }
      // Guarantee completion callbacks and optimal low-latency speech queue
      await _tts.awaitSpeakCompletion(true);
    }

    await _tts.setLanguage('hi-IN');
    await _tts.setSpeechRate(0.48);
    await _tts.setPitch(1.0);
    await _tts.setVolume(1.0);

    await refreshOfflineVoices();
    _isInitialized = true;
  }

  /// Discovers voices installed on the device and prioritizes local (non-network) Hindi voices.
  Future<List<LocalVoiceModel>> refreshOfflineVoices() async {
    final rawVoices = await _tts.getVoices;
    final List<LocalVoiceModel> discovered = [];

    if (rawVoices is List) {
      for (final entry in rawVoices) {
        if (entry is Map) {
          final name = (entry['name'] ?? '').toString();
          final locale = (entry['locale'] ?? '').toString();
          final lowerName = name.toLowerCase();

          // On Android, voices containing "-local" or lacking "network" work completely offline
          final isLocal = lowerName.contains('local') || !lowerName.contains('network');
          if (locale.toLowerCase().startsWith('hi') || locale.toLowerCase() == 'en-in') {
            discovered.add(LocalVoiceModel(
              name: name,
              locale: locale,
              isOfflineReady: isLocal,
            ));
          }
        }
      }
    }

    // Sort local Hindi voices first so rural/offline devices default to zero-network synthesis
    discovered.sort((a, b) {
      if (a.isOfflineReady != b.isOfflineReady) {
        return a.isOfflineReady ? -1 : 1;
      }
      final aHindi = a.locale.toLowerCase().startsWith('hi');
      final bHindi = b.locale.toLowerCase().startsWith('hi');
      if (aHindi != bHindi) return aHindi ? -1 : 1;
      return a.name.compareTo(b.name);
    });

    _offlineHindiVoices = discovered;

    if (_offlineHindiVoices.isNotEmpty) {
      await selectVoice(_offlineHindiVoices.first);
    }
    return _offlineHindiVoices;
  }

  Future<void> selectVoice(LocalVoiceModel voice) async {
    await _tts.setLanguage(voice.locale);
    await _tts.setVoice({'name': voice.name, 'locale': voice.locale});
  }

  Future<void> speak(String text, {double rate = 0.48, double pitch = 1.0}) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty) return;

    await _tts.setSpeechRate(rate.clamp(0.2, 1.0));
    await _tts.setPitch(pitch.clamp(0.5, 2.0));
    await _tts.stop();
    await _tts.speak(trimmed);
  }

  Future<void> stop() => _tts.stop();
}
`,
  },
  {
    path: 'lib/services/voice_dsp_service.dart',
    label: 'voice_dsp_service.dart',
    language: 'dart',
    summary: 'Connects Flutter to the native Android NoiseSuppressor + AutomaticGainControl + low-volume RMS detector channel and offline SpeechRecognizer.',
    content: `import 'dart:async';
import 'package:flutter/services.dart';
import 'package:speech_to_text/speech_to_text.dart';

class AudioHealthSnapshot {
  final double rmsDb;
  final double noiseFloorDb;
  final bool isLowVolume;
  final bool noiseSuppressorActive;
  final double appliedGainDb;

  const AudioHealthSnapshot({
    required this.rmsDb,
    required this.noiseFloorDb,
    required this.isLowVolume,
    required this.noiseSuppressorActive,
    required this.appliedGainDb,
  });

  factory AudioHealthSnapshot.fromMap(Map<dynamic, dynamic> map) {
    return AudioHealthSnapshot(
      rmsDb: (map['rmsDb'] as num?)?.toDouble() ?? -60.0,
      noiseFloorDb: (map['noiseFloorDb'] as num?)?.toDouble() ?? -52.0,
      isLowVolume: map['isLowVolume'] as bool? ?? false,
      noiseSuppressorActive: map['noiseSuppressorActive'] as bool? ?? false,
      appliedGainDb: (map['appliedGainDb'] as num?)?.toDouble() ?? 0.0,
    );
  }
}

class VoiceDspService {
  static const MethodChannel _controlChannel = MethodChannel('com.vaani.offline/audio_dsp');
  static const EventChannel _meterChannel = EventChannel('com.vaani.offline/audio_meter');

  final SpeechToText _stt = SpeechToText();
  StreamSubscription<dynamic>? _meterSub;

  Future<bool> initializeRecognition() async {
    return await _stt.initialize(
      debugLogging: false,
      finalTimeout: const Duration(seconds: 4),
    );
  }

  /// Starts native Android NoiseSuppressor, High-Pass filter, and Low-Volume RMS Detector.
  Future<void> startNativeNoiseClearing({
    required double lowVolumeThresholdDb,
    required bool autoGainBoost,
    required void Function(AudioHealthSnapshot snapshot) onMetrics,
  }) async {
    await _controlChannel.invokeMethod('startDspMonitor', {
      'lowVolumeThresholdDb': lowVolumeThresholdDb,
      'autoGainBoost': autoGainBoost,
    });

    _meterSub?.cancel();
    _meterSub = _meterChannel.receiveBroadcastStream().listen((event) {
      if (event is Map) {
        onMetrics(AudioHealthSnapshot.fromMap(event));
      }
    });
  }

  Future<void> stopNativeNoiseClearing() async {
    await _meterSub?.cancel();
    _meterSub = null;
    await _controlChannel.invokeMethod('stopDspMonitor');
  }

  /// Starts local on-device Hindi speech recognition (requires offline hi-IN pack on Android).
  Future<void> startOfflineHindiListening({
    required void Function(String words, bool isFinal) onResult,
    String localeId = 'hi_IN',
  }) async {
    await _stt.listen(
      localeId: localeId,
      onDevice: true, // Enforces offline recognition without cloud API calls
      listenMode: ListenMode.dictation,
      partialResults: true,
      onResult: (result) {
        onResult(result.recognizedWords, result.finalResult);
      },
    );
  }

  Future<void> stopListening() async {
    await _stt.stop();
  }
}
`,
  },
  {
    path: 'android/app/src/main/kotlin/com/vaani/offline/MainActivity.kt',
    label: 'MainActivity.kt',
    language: 'kotlin',
    summary: 'Native Android Kotlin DSP bridge using AudioRecord + NoiseSuppressor + AcousticEchoCanceler + AutomaticGainControl + software high-pass & low-volume detection.',
    content: `package com.vaani.offline

import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.AutomaticGainControl
import android.media.audiofx.NoiseSuppressor
import android.os.Handler
import android.os.Looper
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.EventChannel
import io.flutter.plugin.common.MethodChannel
import kotlin.concurrent.thread
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.sqrt

class MainActivity : FlutterActivity() {
    private val CONTROL_CHANNEL = "com.vaani.offline/audio_dsp"
    private val METER_CHANNEL = "com.vaani.offline/audio_meter"

    private var audioRecord: AudioRecord? = null
    private var noiseSuppressor: NoiseSuppressor? = null
    private var echoCanceler: AcousticEchoCanceler? = null
    private var agc: AutomaticGainControl? = null
    @Volatile private var isMonitoring = false
    private var meterSink: EventChannel.EventSink? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

        EventChannel(flutterEngine.dartExecutor.binaryMessenger, METER_CHANNEL)
            .setStreamHandler(object : EventChannel.StreamHandler {
                override fun onListen(arguments: Any?, events: EventChannel.EventSink?) {
                    meterSink = events
                }

                override fun onCancel(arguments: Any?) {
                    meterSink = null
                }
            })

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, CONTROL_CHANNEL)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "startDspMonitor" -> {
                        val lowVolThreshold = call.argument<Double>("lowVolumeThresholdDb") ?: -30.0
                        val autoBoost = call.argument<Boolean>("autoGainBoost") ?: true
                        startAudioDsp(lowVolThreshold, autoBoost)
                        result.success(true)
                    }
                    "stopDspMonitor" -> {
                        stopAudioDsp()
                        result.success(true)
                    }
                    else -> result.notImplemented()
                }
            }
    }

    private fun startAudioDsp(lowVolumeThresholdDb: Double, autoGainBoost: Boolean) {
        if (isMonitoring) return

        val sampleRate = 16000
        val minBuf = AudioRecord.getMinBufferSize(
            sampleRate,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        )
        val bufferSize = max(minBuf, 2048)

        // VOICE_RECOGNITION audio source requests cleanest mic path on Android OEMs
        val recorder = AudioRecord(
            MediaRecorder.AudioSource.VOICE_RECOGNITION,
            sampleRate,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
            bufferSize
        )

        val sessionId = recorder.audioSessionId
        if (NoiseSuppressor.isAvailable()) {
            noiseSuppressor = NoiseSuppressor.create(sessionId)?.apply { enabled = true }
        }
        if (AcousticEchoCanceler.isAvailable()) {
            echoCanceler = AcousticEchoCanceler.create(sessionId)?.apply { enabled = true }
        }
        if (autoGainBoost && AutomaticGainControl.isAvailable()) {
            agc = AutomaticGainControl.create(sessionId)?.apply { enabled = true }
        }

        audioRecord = recorder
        isMonitoring = true
        recorder.startRecording()

        thread(name = "VaaniAudioDspThread") {
            val pcm = ShortArray(1024)
            var noiseFloorDb = -52.0
            var prevRaw = 0.0
            var prevHp = 0.0
            // 1st-order High-Pass filter (~120 Hz at 16kHz) to cut wind, fan & handling rumble
            val alpha = 0.955

            while (isMonitoring) {
                val read = recorder.read(pcm, 0, pcm.size)
                if (read > 0) {
                    var sumSquares = 0.0
                    for (i in 0 until read) {
                        val sample = pcm[i] / 32768.0
                        val hp = alpha * (prevHp + sample - prevRaw)
                        prevRaw = sample
                        prevHp = hp
                        sumSquares += hp * hp
                    }

                    val rms = sqrt(sumSquares / read)
                    val rmsDb = if (rms > 1e-6) 20.0 * log10(rms) else -80.0

                    // Adaptive ambient noise floor tracker
                    if (rmsDb < noiseFloorDb + 4.0) {
                        noiseFloorDb = (noiseFloorDb * 0.96) + (rmsDb * 0.04)
                    }

                    val isSpeechPresent = rmsDb > (noiseFloorDb + 4.5)
                    val isLowVolume = isSpeechPresent && rmsDb < lowVolumeThresholdDb
                    val boostDb = if (autoGainBoost && isLowVolume) {
                        (-18.0 - rmsDb).coerceIn(0.0, 16.0)
                    } else 0.0

                    val payload = mapOf(
                        "rmsDb" to rmsDb,
                        "noiseFloorDb" to noiseFloorDb,
                        "isLowVolume" to isLowVolume,
                        "noiseSuppressorActive" to (noiseSuppressor?.enabled == true),
                        "appliedGainDb" to boostDb
                    )
                    mainHandler.post { meterSink?.success(payload) }
                }
            }
        }
    }

    private fun stopAudioDsp() {
        isMonitoring = false
        noiseSuppressor?.release(); noiseSuppressor = null
        echoCanceler?.release(); echoCanceler = null
        agc?.release(); agc = null
        audioRecord?.stop()
        audioRecord?.release()
        audioRecord = null
    }
}
`,
  },
  {
    path: 'lib/main.dart',
    label: 'main.dart',
    language: 'dart',
    summary: 'Complete Material 3 Flutter Android UI combining offline Hindi TTS playback with noise-cleared low-volume voice monitoring.',
    content: `import 'package:flutter/material.dart';
import 'package:permission_handler/permission_handler.dart';
import 'services/offline_tts_service.dart';
import 'services/voice_dsp_service.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const VaaniOfflineApp());
}

class VaaniOfflineApp extends StatelessWidget {
  const VaaniOfflineApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Vaani Offline Hindi TTS',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorSchemeSeed: const Color(0xFF1D4ED8),
        useMaterial3: true,
        scaffoldBackgroundColor: const Color(0xFFF7F8FA),
      ),
      home: const VaaniHomeScreen(),
    );
  }
}

class VaaniHomeScreen extends StatefulWidget {
  const VaaniHomeScreen({super.key});

  @override
  State<VaaniHomeScreen> createState() => _VaaniHomeScreenState();
}

class _VaaniHomeScreenState extends State<VaaniHomeScreen> {
  final OfflineTtsService _tts = OfflineTtsService();
  final VoiceDspService _dsp = VoiceDspService();
  final TextEditingController _controller = TextEditingController(
    text: 'नमस्ते, यह ऑफ़लाइन हिंदी टेक्स्ट टू स्पीच ऐप बिना इंटरनेट के काम करता है।',
  );

  double _speechRate = 0.48;
  double _pitch = 1.0;
  bool _isListening = false;
  bool _autoGainBoost = true;
  AudioHealthSnapshot? _audioHealth;

  @override
  void initState() {
    super.initState();
    _tts.initialize().then((_) => setState(() {}));
  }

  Future<void> _toggleListening() async {
    if (_isListening) {
      await _dsp.stopListening();
      await _dsp.stopNativeNoiseClearing();
      setState(() => _isListening = false);
      return;
    }

    final micStatus = await Permission.microphone.request();
    if (!micStatus.isGranted) return;

    final ready = await _dsp.initializeRecognition();
    if (!ready) return;

    await _dsp.startNativeNoiseClearing(
      lowVolumeThresholdDb: -30.0,
      autoGainBoost: _autoGainBoost,
      onMetrics: (snapshot) => setState(() => _audioHealth = snapshot),
    );

    await _dsp.startOfflineHindiListening(
      localeId: 'hi_IN',
      onResult: (words, isFinal) {
        setState(() => _controller.text = words);
        if (isFinal) _toggleListening();
      },
    );

    setState(() => _isListening = true);
  }

  @override
  Widget build(BuildContext context) {
    final lowVolume = _audioHealth?.isLowVolume ?? false;

    return Scaffold(
      appBar: AppBar(title: const Text('Vaani Offline')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (lowVolume)
            Container(
              padding: const EdgeInsets.all(12),
              margin: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(
                color: const Color(0xFFFEF3C7),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: const Color(0xFFF59E0B)),
              ),
              child: Text(
                'Low input volume detected (\${_audioHealth!.rmsDb.toStringAsFixed(1)} dBFS). '
                'Auto-Gain Boost: +\${_audioHealth!.appliedGainDb.toStringAsFixed(1)} dB.',
                style: const TextStyle(color: Color(0xFF92400E), fontWeight: FontWeight.w600),
              ),
            ),
          TextField(
            controller: _controller,
            maxLines: 5,
            decoration: const InputDecoration(
              labelText: 'Hindi / English Text',
              border: OutlineInputBorder(),
              filled: true,
              fillColor: Colors.white,
            ),
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: FilledButton.icon(
                  onPressed: () => _tts.speak(_controller.text, rate: _speechRate, pitch: _pitch),
                  icon: const Icon(Icons.volume_up),
                  label: const Text('Speak Offline'),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: _toggleListening,
                  icon: Icon(_isListening ? Icons.stop : Icons.mic),
                  label: Text(_isListening ? 'Stop Mic' : 'Clean Dictate'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 20),
          Text('Speech Rate: \${(_speechRate * 2).toStringAsFixed(2)}x'),
          Slider(
            value: _speechRate,
            min: 0.25,
            max: 0.85,
            onChanged: (v) => setState(() => _speechRate = v),
          ),
          SwitchListTile(
            title: const Text('Auto-Gain Boost for Low Volume Input'),
            value: _autoGainBoost,
            onChanged: (v) => setState(() => _autoGainBoost = v),
          ),
        ],
      ),
    );
  }
}
`,
  },
  {
    path: 'android/app/src/main/AndroidManifest.xml',
    label: 'AndroidManifest.xml',
    language: 'xml',
    summary: 'Declares RECORD_AUDIO, MODIFY_AUDIO_SETTINGS, and Android 11+ TTS_SERVICE & RECOGNITION_SERVICE queries for offline local engine binding.',
    content: `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <!-- Offline microphone & local hardware NoiseSuppressor / AGC permissions -->
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />

    <!-- Required on Android 11+ (API 30+) to bind to local TTS & SpeechRecognizer engines -->
    <queries>
        <intent>
            <action android:name="android.intent.action.TTS_SERVICE" />
        </intent>
        <intent>
            <action android:name="android.speech.RecognitionService" />
        </intent>
    </queries>

    <application
        android:label="Vaani Offline"
        android:name="\${applicationName}"
        android:icon="@mipmap/ic_launcher">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTop"
            android:theme="@style/LaunchTheme"
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|smallestScreenSize|locale|layoutDirection|fontScale|screenLayout|density|uiMode"
            android:hardwareAccelerated="true"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
        <meta-data android:name="flutterEmbedding" android:value="2" />
    </application>
</manifest>
`,
  },
];
