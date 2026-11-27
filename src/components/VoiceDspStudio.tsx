import React, { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  AudioLines,
  CheckCircle2,
  Circle,
  Mic,
  MicOff,
  SlidersHorizontal,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { AudioMetrics, DspSettings, RecordedClip, SpeechLanguage } from '../types/speech';

interface VoiceDspStudioProps {
  settings: DspSettings;
  metrics: AudioMetrics;
  isMicActive: boolean;
  isCalibrating: boolean;
  isRecordingClip: boolean;
  isDictating: boolean;
  dictationLang: SpeechLanguage;
  transcript: string;
  interimTranscript: string;
  errorMessage: string | null;
  recordedClips: RecordedClip[];
  speechRecSupported: boolean;
  onUpdateSettings: (patch: Partial<DspSettings>) => void;
  onStartMic: () => void;
  onStopMic: () => void;
  onCalibrate: () => void;
  onToggleRecordSample: () => void;
  onToggleDictation: () => void;
  onDictationLangChange: (lang: SpeechLanguage) => void;
  onTranscriptChange: (val: string) => void;
  onClearTranscript: () => void;
  onDeleteClip: (id: string) => void;
  onSendToTts: (text: string, lang: SpeechLanguage) => void;
  onSpeakDirectly: (text: string, lang: SpeechLanguage) => void;
}

function dbToPercent(db: number): number {
  const clamped = Math.max(-75, Math.min(0, db));
  return ((clamped + 75) / 75) * 100;
}

export const VoiceDspStudio: React.FC<VoiceDspStudioProps> = ({
  settings,
  metrics,
  isMicActive,
  isCalibrating,
  isRecordingClip,
  isDictating,
  dictationLang,
  transcript,
  interimTranscript,
  errorMessage,
  recordedClips,
  speechRecSupported,
  onUpdateSettings,
  onStartMic,
  onStopMic,
  onCalibrate,
  onToggleRecordSample,
  onToggleDictation,
  onDictationLangChange,
  onTranscriptChange,
  onClearTranscript,
  onDeleteClip,
  onSendToTts,
  onSpeakDirectly,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Real-time dual oscilloscope rendering (raw background vs noise-cleared speech)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(280, Math.floor(rect.width));
    const height = Math.max(140, Math.floor(rect.height));

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Subtle acoustic grid
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    const midY = height / 2;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(width, midY);
    ctx.moveTo(0, height * 0.25);
    ctx.lineTo(width, height * 0.25);
    ctx.moveTo(0, height * 0.75);
    ctx.lineTo(width, height * 0.75);
    ctx.stroke();

    const drawTrace = (samples: Float32Array, stroke: string, lineWidth: number) => {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      const len = samples.length;
      const sliceW = width / Math.max(1, len - 1);
      for (let i = 0; i < len; i++) {
        const x = i * sliceW;
        const clamped = Math.max(-1, Math.min(1, samples[i] * 2.2));
        const y = midY - clamped * (height * 0.42);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    // Raw mic trace (muted slate-amber)
    drawTrace(metrics.rawWaveform, 'rgba(148, 163, 184, 0.45)', 1.25);
    // Noise-cleared + boosted speech trace
    const cleanedStroke =
      metrics.volumeState === 'low'
        ? '#F59E0B'
        : metrics.volumeState === 'clipping'
          ? '#EF4444'
          : '#38BDF8';
    drawTrace(metrics.cleanedWaveform, cleanedStroke, 2);
  }, [metrics]);

  const volumeBanner = (() => {
    if (!isMicActive) {
      return {
        tone: 'neutral' as const,
        title: 'Microphone monitor idle',
        detail: 'Start the acoustic monitor to inspect ambient noise clearing and low-volume speech detection.',
      };
    }
    if (isCalibrating) {
      return {
        tone: 'info' as const,
        title: 'Calibrating room noise floor',
        detail: 'Stay quiet for 2 seconds while ambient fan, wind, or street rumble is measured.',
      };
    }
    if (metrics.volumeState === 'low') {
      return {
        tone: 'warn' as const,
        title: 'Low-volume audio input detected',
        detail: settings.autoGainBoost
          ? `Quiet speech at ${metrics.rawDb.toFixed(1)} dBFS — applying +${metrics.appliedBoostDb.toFixed(1)} dB clean boost for voice recognition accuracy.`
          : `Quiet speech at ${metrics.rawDb.toFixed(1)} dBFS — move closer to the microphone or turn on Auto-Gain Boost.`,
      };
    }
    if (metrics.volumeState === 'clipping') {
      return {
        tone: 'warn' as const,
        title: 'Input level too loud (clipping risk)',
        detail: 'Step slightly back from the microphone to keep consonant articulation sharp.',
      };
    }
    if (metrics.volumeState === 'optimal') {
      return {
        tone: 'good' as const,
        title: 'Clear speech level locked',
        detail: `Signal is ${metrics.snrDb.toFixed(1)} dB above the ambient noise floor with noise clearing ${settings.noiseClearingEnabled ? 'active' : 'bypassed'}.`,
      };
    }
    return {
      tone: 'neutral' as const,
      title: metrics.gateAttenuating ? 'Background noise gated' : 'Listening for speech',
      detail: metrics.gateAttenuating
        ? `Ambient noise below ${settings.noiseGateDb} dBFS is attenuated so speech recognition stays clean.`
        : 'Speak naturally in Hindi or English to test low-volume detection and noise suppression.',
    };
  })();

  const gatePos = dbToPercent(settings.noiseGateDb);
  const lowVolPos = dbToPercent(settings.lowVolumeThresholdDb);
  const cleanedLevelPct = dbToPercent(metrics.cleanedDb);
  const rawLevelPct = dbToPercent(metrics.rawDb);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Acoustic Signal & Dictation Workspace */}
      <section className="lg:col-span-7 xl:col-span-8 space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                Noise Clearing &amp; Low-Volume Input Monitor
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Real-time local Web Audio DSP filtering and quiet-voice gain rescue
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!isMicActive ? (
                <button
                  type="button"
                  onClick={onStartMic}
                  className="min-h-[44px] px-4 py-2.5 inline-flex items-center gap-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                  Start Mic Monitor
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onStopMic}
                  className="min-h-[44px] px-4 py-2.5 inline-flex items-center gap-2 text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  <MicOff className="w-4 h-4" />
                  Stop Monitor
                </button>
              )}
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900 flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Accessible Low-Volume & Acoustic State Banner (text + icon, never hue-only) */}
          <div
            role="status"
            aria-live="polite"
            className={`mt-5 p-4 rounded-xl border flex items-start gap-3 transition-colors ${
              volumeBanner.tone === 'warn'
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : volumeBanner.tone === 'good'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : volumeBanner.tone === 'info'
                    ? 'bg-blue-50 border-blue-200 text-blue-950'
                    : 'bg-slate-50 border-slate-200 text-slate-800'
            }`}
          >
            {volumeBanner.tone === 'warn' ? (
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            ) : volumeBanner.tone === 'good' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <AudioLines className="w-5 h-5 text-slate-600 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold">{volumeBanner.title}</p>
              <p className="text-xs sm:text-sm opacity-85 mt-0.5">{volumeBanner.detail}</p>
            </div>
          </div>

          {/* Dual-Trace Oscilloscope Canvas */}
          <div className="mt-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs text-slate-500">
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-slate-400 inline-block" />
                  Raw Mic Input
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-sky-400 inline-block" />
                  Noise-Cleared Output
                </span>
              </div>
              <span className="font-mono tabular-nums">
                Low-volume detections: {metrics.lowVolumeEvents}
              </span>
            </div>
            <canvas
              ref={canvasRef}
              className="w-full h-40 sm:h-44 rounded-xl block"
              aria-label="Live raw versus noise-cleared audio waveform"
            />
          </div>

          {/* Precision dBFS Meter with Gate & Low-Volume Threshold Markers */}
          <div className="mt-5 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="font-medium">Cleaned Output Level vs. Thresholds</span>
              <span className="font-mono tabular-nums text-slate-900 font-semibold">
                {metrics.cleanedDb.toFixed(1)} dBFS
              </span>
            </div>

            <div className="relative h-6 bg-slate-100 rounded-lg overflow-hidden border border-slate-200">
              {/* Raw shadow level */}
              <div
                className="absolute inset-y-0 left-0 bg-slate-300/70 transition-[width] duration-75"
                style={{ width: `${rawLevelPct}%` }}
              />
              {/* Cleared + boosted level */}
              <div
                className={`absolute inset-y-0 left-0 transition-[width] duration-75 ${
                  metrics.volumeState === 'low'
                    ? 'bg-amber-500'
                    : metrics.volumeState === 'clipping'
                      ? 'bg-red-500'
                      : 'bg-[#1D4ED8]'
                }`}
                style={{ width: `${cleanedLevelPct}%` }}
              />
              {/* Noise Gate marker */}
              <div
                className="absolute inset-y-0 w-0.5 bg-slate-800 z-10"
                style={{ left: `${gatePos}%` }}
                title={`Noise Gate: ${settings.noiseGateDb} dBFS`}
              />
              {/* Low Volume Threshold marker */}
              <div
                className="absolute inset-y-0 w-0.5 bg-amber-700 z-10"
                style={{ left: `${lowVolPos}%` }}
                title={`Low Volume Alert Threshold: ${settings.lowVolumeThresholdDb} dBFS`}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 font-mono tabular-nums">
              <span>-75 dB</span>
              <span>Gate {settings.noiseGateDb} dB · Low-Vol {settings.lowVolumeThresholdDb} dB</span>
              <span>0 dB</span>
            </div>
          </div>

          {/* Compact Real Acoustic Readouts (4-col metric strip) */}
          <div className="mt-5 pt-5 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <p className="text-xs text-slate-500">Raw Input</p>
              <p className="mt-0.5 text-lg font-bold font-mono tabular-nums text-slate-900">
                {metrics.rawDb.toFixed(1)} dB
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Noise Floor</p>
              <p className="mt-0.5 text-lg font-bold font-mono tabular-nums text-slate-900">
                {metrics.noiseFloorDb.toFixed(1)} dB
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Signal-to-Noise</p>
              <p className="mt-0.5 text-lg font-bold font-mono tabular-nums text-slate-900">
                {metrics.snrDb.toFixed(1)} dB
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Auto-Gain Boost</p>
              <p className="mt-0.5 text-lg font-bold font-mono tabular-nums text-[#047857]">
                +{metrics.appliedBoostDb.toFixed(1)} dB
              </p>
            </div>
          </div>

          {/* Calibration & A/B Recording Actions */}
          <div className="mt-5 pt-5 border-t border-slate-100 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onCalibrate}
              disabled={isCalibrating}
              className="min-h-[44px] px-4 py-2.5 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200/80 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              {isCalibrating ? 'Measuring room noise...' : 'Calibrate Noise Floor (2s)'}
            </button>

            <button
              type="button"
              onClick={onToggleRecordSample}
              className={`min-h-[44px] px-4 py-2.5 inline-flex items-center gap-2 text-sm font-medium rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                isRecordingClip
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'bg-white text-slate-800 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {isRecordingClip ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Stop A/B Sample
                </>
              ) : (
                <>
                  <Circle className="w-3.5 h-3.5 text-red-600 fill-red-600" />
                  Record Raw vs. Cleaned Sample
                </>
              )}
            </button>
          </div>
        </div>

        {/* Voice Recognition Pad (Hindi / English) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Voice Recognition Transcript
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Dictate while monitoring noise clearing and low-volume speech alerts
              </p>
            </div>

            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => onDictationLangChange('hi-IN')}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  dictationLang === 'hi-IN'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                हिंदी (hi-IN)
              </button>
              <button
                type="button"
                onClick={() => onDictationLangChange('en-IN')}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  dictationLang === 'en-IN'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                English (en-IN)
              </button>
            </div>
          </div>

          <textarea
            value={transcript + (interimTranscript ? ` ${interimTranscript}` : '')}
            onChange={(e) => onTranscriptChange(e.target.value)}
            rows={4}
            placeholder={
              speechRecSupported
                ? 'Start dictation and speak in Hindi or English. Captured text appears here...'
                : 'Browser SpeechRecognition is not available in this environment; you can type or test A/B cleaned audio samples above.'
            }
            aria-label="Recognized voice transcript"
            className="mt-4 w-full p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200 focus:border-[#1D4ED8] focus:bg-white focus:outline-none text-base leading-relaxed text-slate-900 placeholder:text-slate-400"
          />

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleDictation}
              className={`min-h-[44px] px-4 py-2.5 inline-flex items-center gap-2 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                isDictating
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'bg-[#047857] text-white hover:bg-[#065F46]'
              }`}
            >
              {isDictating ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              {isDictating ? 'Stop Dictation' : 'Start Dictation'}
            </button>

            <button
              type="button"
              onClick={() => onSpeakDirectly(transcript, dictationLang)}
              disabled={!transcript.trim()}
              className="min-h-[44px] px-4 py-2.5 inline-flex items-center gap-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 disabled:opacity-45 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              Speak Aloud
            </button>

            <button
              type="button"
              onClick={() => onSendToTts(transcript, dictationLang)}
              disabled={!transcript.trim()}
              className="min-h-[44px] px-4 py-2.5 inline-flex items-center gap-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-45 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              Send to Studio
              <ArrowRight className="w-4 h-4" />
            </button>

            {transcript && (
              <button
                type="button"
                onClick={onClearTranscript}
                className="min-h-[44px] px-3 py-2 text-xs font-medium text-slate-500 hover:text-slate-900 ml-auto cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Secondary Column: DSP Noise Clearing Controls & Recorded A/B Samples */}
      <aside className="lg:col-span-5 xl:col-span-4 space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
          <div className="flex items-center gap-2 pb-4 border-b border-slate-100">
            <SlidersHorizontal className="w-4 h-4 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">
              DSP Noise &amp; Gain Controls
            </h2>
          </div>

          <div className="mt-4 space-y-5">
            {/* Toggle: Noise Clearing */}
            <label className="flex items-center justify-between gap-4 cursor-pointer min-h-[44px]">
              <div>
                <span className="block text-sm font-medium text-slate-900">
                  Noise Clearing Filter
                </span>
                <span className="block text-xs text-slate-500">
                  Band-pass voice filter + adaptive noise gate
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.noiseClearingEnabled}
                onChange={(e) => onUpdateSettings({ noiseClearingEnabled: e.target.checked })}
                className="h-5 w-5 accent-[#1D4ED8] rounded cursor-pointer shrink-0"
              />
            </label>

            {/* Toggle: Auto-Gain Boost */}
            <label className="flex items-center justify-between gap-4 cursor-pointer min-h-[44px]">
              <div>
                <span className="block text-sm font-medium text-slate-900">
                  Low-Volume Auto-Gain Boost
                </span>
                <span className="block text-xs text-slate-500">
                  Automatically amplifies quiet speech before recognition
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.autoGainBoost}
                onChange={(e) => onUpdateSettings({ autoGainBoost: e.target.checked })}
                className="h-5 w-5 accent-[#1D4ED8] rounded cursor-pointer shrink-0"
              />
            </label>

            <div className="pt-3 border-t border-slate-100 space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="hp-slider" className="font-medium text-slate-700">
                    High-Pass Rumble Cut
                  </label>
                  <span className="font-mono tabular-nums text-slate-900 font-medium">
                    {settings.highPassHz} Hz
                  </span>
                </div>
                <input
                  id="hp-slider"
                  type="range"
                  min={60}
                  max={240}
                  step={5}
                  value={settings.highPassHz}
                  onChange={(e) => onUpdateSettings({ highPassHz: Number(e.target.value) })}
                  className="w-full vaani-slider"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="lp-slider" className="font-medium text-slate-700">
                    Low-Pass Hiss Cut
                  </label>
                  <span className="font-mono tabular-nums text-slate-900 font-medium">
                    {(settings.lowPassHz / 1000).toFixed(1)} kHz
                  </span>
                </div>
                <input
                  id="lp-slider"
                  type="range"
                  min={2800}
                  max={8000}
                  step={100}
                  value={settings.lowPassHz}
                  onChange={(e) => onUpdateSettings({ lowPassHz: Number(e.target.value) })}
                  className="w-full vaani-slider"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="gate-slider" className="font-medium text-slate-700">
                    Noise Gate Floor
                  </label>
                  <span className="font-mono tabular-nums text-slate-900 font-medium">
                    {settings.noiseGateDb} dBFS
                  </span>
                </div>
                <input
                  id="gate-slider"
                  type="range"
                  min={-65}
                  max={-25}
                  step={1}
                  value={settings.noiseGateDb}
                  onChange={(e) => onUpdateSettings({ noiseGateDb: Number(e.target.value) })}
                  className="w-full vaani-slider"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="lowvol-slider" className="font-medium text-slate-700">
                    Low-Volume Alert Threshold
                  </label>
                  <span className="font-mono tabular-nums text-slate-900 font-medium">
                    {settings.lowVolumeThresholdDb} dBFS
                  </span>
                </div>
                <input
                  id="lowvol-slider"
                  type="range"
                  min={-42}
                  max={-16}
                  step={1}
                  value={settings.lowVolumeThresholdDb}
                  onChange={(e) =>
                    onUpdateSettings({ lowVolumeThresholdDb: Number(e.target.value) })
                  }
                  className="w-full vaani-slider"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="maxboost-slider" className="font-medium text-slate-700">
                    Maximum Auto-Gain Boost
                  </label>
                  <span className="font-mono tabular-nums text-slate-900 font-medium">
                    +{settings.maxBoostDb} dB
                  </span>
                </div>
                <input
                  id="maxboost-slider"
                  type="range"
                  min={4}
                  max={20}
                  step={1}
                  value={settings.maxBoostDb}
                  onChange={(e) => onUpdateSettings({ maxBoostDb: Number(e.target.value) })}
                  className="w-full vaani-slider"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Recorded Raw vs Noise-Cleared Comparison Clips */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
          <h2 className="text-sm font-semibold text-slate-900 pb-3 border-b border-slate-100">
            Raw vs. Noise-Cleared Recordings
          </h2>

          {recordedClips.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              Use "Record Raw vs. Cleaned Sample" to test quiet speech and hear how noise clearing and low-volume gain improve clarity offline.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {recordedClips.map((clip) => (
                <li key={clip.id} className="py-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 font-mono tabular-nums">
                    <span>
                      {clip.durationSec.toFixed(1)}s · Peak {clip.peakDb.toFixed(1)} dB · Avg Boost +{clip.avgBoostDb.toFixed(1)} dB
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteClip(clip.id)}
                      className="text-slate-400 hover:text-red-700 p-1 cursor-pointer"
                      aria-label="Delete recording"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div>
                      <span className="block text-xs font-medium text-[#047857] mb-1">
                        Noise-Cleared &amp; Boosted
                      </span>
                      <audio controls src={clip.cleanedUrl} className="w-full h-9" />
                    </div>
                    {clip.rawUrl && (
                      <div>
                        <span className="block text-xs font-medium text-slate-500 mb-1">
                          Original Raw Mic
                        </span>
                        <audio controls src={clip.rawUrl} className="w-full h-9" />
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
};
