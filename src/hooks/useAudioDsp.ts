import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioMetrics, DspSettings, InputVolumeState, RecordedClip, SpeechLanguage } from '../types/speech';

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: {
        transcript: string;
        confidence: number;
      };
    };
  };
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((e: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

const DEFAULT_DSP: DspSettings = {
  noiseClearingEnabled: true,
  highPassHz: 115,
  lowPassHz: 4200,
  noiseGateDb: -46,
  lowVolumeThresholdDb: -28,
  autoGainBoost: true,
  maxBoostDb: 14,
  hardwareNoiseSuppression: true,
};

function computeRmsDb(samples: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sum / Math.max(1, samples.length));
  if (rms < 1e-5) return -75;
  return Math.max(-75, Math.min(0, 20 * Math.log10(rms)));
}

function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

export function useAudioDsp() {
  const [settings, setSettings] = useState<DspSettings>(DEFAULT_DSP);
  const [isMicActive, setIsMicActive] = useState(false);
  const [isCalibrating, setIsCalibrating] = useState(false);
  const [isRecordingClip, setIsRecordingClip] = useState(false);
  const [isDictating, setIsDictating] = useState(false);
  const [dictationLang, setDictationLang] = useState<SpeechLanguage>('hi-IN');
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [recordedClips, setRecordedClips] = useState<RecordedClip[]>([]);

  const [metrics, setMetrics] = useState<AudioMetrics>(() => ({
    rawDb: -75,
    cleanedDb: -75,
    noiseFloorDb: -54,
    snrDb: 0,
    appliedBoostDb: 0,
    gateAttenuating: false,
    volumeState: 'idle',
    lowVolumeEvents: 0,
    rawWaveform: new Float32Array(256),
    cleanedWaveform: new Float32Array(256),
  }));

  const settingsRef = useRef<DspSettings>(settings);
  settingsRef.current = settings;

  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const highPassRef = useRef<BiquadFilterNode | null>(null);
  const lowPassRef = useRef<BiquadFilterNode | null>(null);
  const gateGainRef = useRef<GainNode | null>(null);
  const boostGainRef = useRef<GainNode | null>(null);
  const rawAnalyserRef = useRef<AnalyserNode | null>(null);
  const cleanedAnalyserRef = useRef<AnalyserNode | null>(null);
  const processedDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);

  const rafRef = useRef<number | null>(null);
  const noiseFloorRef = useRef<number>(-54);
  const smoothedBoostRef = useRef<number>(0);
  const lowVolumeCountRef = useRef<number>(0);
  const lastLowEventAtRef = useRef<number>(0);
  const calibrationSamplesRef = useRef<number[]>([]);
  const isCalibratingRef = useRef<boolean>(false);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const cleanedRecorderRef = useRef<MediaRecorder | null>(null);
  const rawRecorderRef = useRef<MediaRecorder | null>(null);
  const recordStartRef = useRef<number>(0);
  const recordPeakRef = useRef<number>(-75);
  const recordBoostSumRef = useRef<number>(0);
  const recordBoostSamplesRef = useRef<number>(0);

  const speechRecSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: SpeechRecognitionCtor }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: SpeechRecognitionCtor }).webkitSpeechRecognition
    );

  // Sync live biquad filter nodes when user moves sliders while mic is running
  useEffect(() => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (highPassRef.current) {
      highPassRef.current.frequency.setTargetAtTime(
        settings.noiseClearingEnabled ? settings.highPassHz : 20,
        now,
        0.04
      );
    }
    if (lowPassRef.current) {
      lowPassRef.current.frequency.setTargetAtTime(
        settings.noiseClearingEnabled ? settings.lowPassHz : 20000,
        now,
        0.04
      );
    }
  }, [settings.noiseClearingEnabled, settings.highPassHz, settings.lowPassHz]);

  const stopMic = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
      setIsDictating(false);
    }

    if (cleanedRecorderRef.current && cleanedRecorderRef.current.state !== 'inactive') {
      cleanedRecorderRef.current.stop();
    }
    if (rawRecorderRef.current && rawRecorderRef.current.state !== 'inactive') {
      rawRecorderRef.current.stop();
    }
    setIsRecordingClip(false);

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }

    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }

    highPassRef.current = null;
    lowPassRef.current = null;
    gateGainRef.current = null;
    boostGainRef.current = null;
    rawAnalyserRef.current = null;
    cleanedAnalyserRef.current = null;
    processedDestRef.current = null;

    setIsMicActive(false);
    setIsCalibrating(false);
    isCalibratingRef.current = false;

    setMetrics((prev) => ({
      ...prev,
      rawDb: -75,
      cleanedDb: -75,
      snrDb: 0,
      appliedBoostDb: 0,
      gateAttenuating: false,
      volumeState: 'idle',
      rawWaveform: new Float32Array(256),
      cleanedWaveform: new Float32Array(256),
    }));
  }, []);

  const startMic = useCallback(async () => {
    setErrorMessage(null);
    if (isMicActive) return true;

    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMessage('Microphone capture is not supported in this browser environment.');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: settingsRef.current.hardwareNoiseSuppression,
          autoGainControl: false, // Controlled explicitly by our visible low-volume DSP stage
          channelCount: 1,
        },
      });

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const source = ctx.createMediaStreamSource(stream);

      const rawAnalyser = ctx.createAnalyser();
      rawAnalyser.fftSize = 512;
      rawAnalyser.smoothingTimeConstant = 0.65;

      const highPass = ctx.createBiquadFilter();
      highPass.type = 'highpass';
      highPass.frequency.value = settingsRef.current.noiseClearingEnabled
        ? settingsRef.current.highPassHz
        : 20;
      highPass.Q.value = 0.85;

      const lowPass = ctx.createBiquadFilter();
      lowPass.type = 'lowpass';
      lowPass.frequency.value = settingsRef.current.noiseClearingEnabled
        ? settingsRef.current.lowPassHz
        : 20000;
      lowPass.Q.value = 0.7;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -24;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.008;
      compressor.release.value = 0.16;

      const gateGain = ctx.createGain();
      gateGain.gain.value = 1;

      const boostGain = ctx.createGain();
      boostGain.gain.value = 1;

      const cleanedAnalyser = ctx.createAnalyser();
      cleanedAnalyser.fftSize = 512;
      cleanedAnalyser.smoothingTimeConstant = 0.65;

      const dest = ctx.createMediaStreamDestination();

      // Wire raw tap
      source.connect(rawAnalyser);
      // Wire full DSP noise-clearing & low-volume boost chain
      source.connect(highPass);
      highPass.connect(lowPass);
      lowPass.connect(gateGain);
      gateGain.connect(boostGain);
      boostGain.connect(compressor);
      compressor.connect(cleanedAnalyser);
      cleanedAnalyser.connect(dest);

      mediaStreamRef.current = stream;
      audioCtxRef.current = ctx;
      highPassRef.current = highPass;
      lowPassRef.current = lowPass;
      gateGainRef.current = gateGain;
      boostGainRef.current = boostGain;
      rawAnalyserRef.current = rawAnalyser;
      cleanedAnalyserRef.current = cleanedAnalyser;
      processedDestRef.current = dest;

      setIsMicActive(true);

      const rawBuf = new Float32Array(rawAnalyser.fftSize);
      const cleanedBuf = new Float32Array(cleanedAnalyser.fftSize);
      let lastUiUpdate = 0;

      const processFrame = (timestamp: number) => {
        if (!rawAnalyserRef.current || !cleanedAnalyserRef.current || !audioCtxRef.current) return;

        rawAnalyserRef.current.getFloatTimeDomainData(rawBuf);
        cleanedAnalyserRef.current.getFloatTimeDomainData(cleanedBuf);

        const rawDb = computeRmsDb(rawBuf);
        const cfg = settingsRef.current;

        if (isCalibratingRef.current) {
          calibrationSamplesRef.current.push(rawDb);
        } else if (rawDb < noiseFloorRef.current + 3.5 && rawDb > -72) {
          // Slow adaptive background noise floor tracking
          noiseFloorRef.current = noiseFloorRef.current * 0.985 + rawDb * 0.015;
        }

        const effectiveGateThreshold = Math.max(cfg.noiseGateDb, noiseFloorRef.current + 2.5);
        const isBelowGate = cfg.noiseClearingEnabled && rawDb < effectiveGateThreshold;

        // Soft noise gate attenuation (-26 dB reduction when only background noise is present)
        const targetGateGain = isBelowGate ? 0.05 : 1.0;
        if (gateGainRef.current) {
          gateGainRef.current.gain.setTargetAtTime(
            targetGateGain,
            audioCtxRef.current.currentTime,
            isBelowGate ? 0.075 : 0.015
          );
        }

        // Voice presence and low-volume detection
        const speechDetected = rawDb > effectiveGateThreshold + 1.5;
        let volumeState: InputVolumeState = 'silent';
        if (rawDb > -4) {
          volumeState = 'clipping';
        } else if (speechDetected && rawDb < cfg.lowVolumeThresholdDb) {
          volumeState = 'low';
        } else if (speechDetected) {
          volumeState = 'optimal';
        }

        // Low-volume event counter (debounced every 2.5s)
        if (volumeState === 'low' && timestamp - lastLowEventAtRef.current > 2500) {
          lowVolumeCountRef.current += 1;
          lastLowEventAtRef.current = timestamp;
        }

        // Automatic Gain Boost when low volume speech is detected
        let targetBoostDb = 0;
        if (cfg.autoGainBoost && speechDetected && rawDb < cfg.lowVolumeThresholdDb + 4) {
          const desiredTargetDb = -16;
          targetBoostDb = Math.max(0, Math.min(cfg.maxBoostDb, desiredTargetDb - rawDb));
        }

        smoothedBoostRef.current = smoothedBoostRef.current * 0.85 + targetBoostDb * 0.15;
        if (boostGainRef.current) {
          boostGainRef.current.gain.setTargetAtTime(
            dbToLinear(smoothedBoostRef.current),
            audioCtxRef.current.currentTime,
            0.05
          );
        }

        const cleanedDb = computeRmsDb(cleanedBuf);
        const snrDb = Math.max(0, rawDb - noiseFloorRef.current);

        // Track recording stats if recording
        if (cleanedRecorderRef.current?.state === 'recording') {
          recordPeakRef.current = Math.max(recordPeakRef.current, cleanedDb);
          recordBoostSumRef.current += smoothedBoostRef.current;
          recordBoostSamplesRef.current += 1;
        }

        // Throttle React state updates to ~24fps for smooth responsive UI without jitter
        if (timestamp - lastUiUpdate > 42) {
          lastUiUpdate = timestamp;
          const downRaw = new Float32Array(256);
          const downCleaned = new Float32Array(256);
          const step = Math.floor(rawBuf.length / 256);
          for (let i = 0; i < 256; i++) {
            downRaw[i] = rawBuf[i * step] ?? 0;
            downCleaned[i] = cleanedBuf[i * step] ?? 0;
          }

          setMetrics({
            rawDb,
            cleanedDb,
            noiseFloorDb: noiseFloorRef.current,
            snrDb,
            appliedBoostDb: smoothedBoostRef.current,
            gateAttenuating: isBelowGate,
            volumeState,
            lowVolumeEvents: lowVolumeCountRef.current,
            rawWaveform: downRaw,
            cleanedWaveform: downCleaned,
          });
        }

        rafRef.current = requestAnimationFrame(processFrame);
      };

      rafRef.current = requestAnimationFrame(processFrame);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to access microphone.';
      setErrorMessage(`Microphone permission error: ${msg}`);
      return false;
    }
  }, [isMicActive]);

  const calibrateNoiseFloor = useCallback(async () => {
    if (!isMicActive) {
      const ok = await startMic();
      if (!ok) return;
    }
    calibrationSamplesRef.current = [];
    isCalibratingRef.current = true;
    setIsCalibrating(true);

    window.setTimeout(() => {
      isCalibratingRef.current = false;
      setIsCalibrating(false);
      const samples = calibrationSamplesRef.current.filter((v) => v > -74);
      if (samples.length > 0) {
        const avg = samples.reduce((acc, v) => acc + v, 0) / samples.length;
        noiseFloorRef.current = avg;
        const recommendedGate = Math.round(Math.max(-62, Math.min(-28, avg + 5)));
        setSettings((prev) => ({
          ...prev,
          noiseGateDb: recommendedGate,
        }));
      }
    }, 2000);
  }, [isMicActive, startMic]);

  const toggleRecordingSample = useCallback(async () => {
    if (isRecordingClip) {
      if (cleanedRecorderRef.current && cleanedRecorderRef.current.state !== 'inactive') {
        cleanedRecorderRef.current.stop();
      }
      if (rawRecorderRef.current && rawRecorderRef.current.state !== 'inactive') {
        rawRecorderRef.current.stop();
      }
      setIsRecordingClip(false);
      return;
    }

    if (!isMicActive) {
      const ok = await startMic();
      if (!ok) return;
    }

    if (!processedDestRef.current || !mediaStreamRef.current) return;
    if (typeof MediaRecorder === 'undefined') {
      setErrorMessage('Audio recording is not supported in this browser.');
      return;
    }

    try {
      const cleanedChunks: Blob[] = [];
      const rawChunks: Blob[] = [];

      const cleanedRec = new MediaRecorder(processedDestRef.current.stream);
      const rawRec = new MediaRecorder(mediaStreamRef.current);

      recordStartRef.current = Date.now();
      recordPeakRef.current = -75;
      recordBoostSumRef.current = 0;
      recordBoostSamplesRef.current = 0;

      let cleanedBlobUrl: string | null = null;
      let rawBlobUrl: string | null = null;

      const finalizeIfReady = () => {
        if (!cleanedBlobUrl || !rawBlobUrl) return;
        const durationSec = Math.max(0.5, (Date.now() - recordStartRef.current) / 1000);
        const avgBoostDb =
          recordBoostSamplesRef.current > 0
            ? recordBoostSumRef.current / recordBoostSamplesRef.current
            : 0;

        const clip: RecordedClip = {
          id: `${Date.now()}`,
          createdAt: Date.now(),
          durationSec,
          cleanedUrl: cleanedBlobUrl,
          rawUrl: rawBlobUrl,
          peakDb: recordPeakRef.current,
          avgBoostDb,
          noiseClearingUsed: settingsRef.current.noiseClearingEnabled,
        };
        setRecordedClips((prev) => [clip, ...prev].slice(0, 6));
      };

      cleanedRec.ondataavailable = (e) => {
        if (e.data.size > 0) cleanedChunks.push(e.data);
      };
      rawRec.ondataavailable = (e) => {
        if (e.data.size > 0) rawChunks.push(e.data);
      };

      cleanedRec.onstop = () => {
        const blob = new Blob(cleanedChunks, { type: cleanedRec.mimeType || 'audio/webm' });
        cleanedBlobUrl = URL.createObjectURL(blob);
        finalizeIfReady();
      };
      rawRec.onstop = () => {
        const blob = new Blob(rawChunks, { type: rawRec.mimeType || 'audio/webm' });
        rawBlobUrl = URL.createObjectURL(blob);
        finalizeIfReady();
      };

      cleanedRecorderRef.current = cleanedRec;
      rawRecorderRef.current = rawRec;
      cleanedRec.start();
      rawRec.start();
      setIsRecordingClip(true);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to start raw/cleaned comparison recorder.'
      );
    }
  }, [isMicActive, isRecordingClip, startMic]);

  const toggleDictation = useCallback(async () => {
    setErrorMessage(null);
    if (isDictating) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setIsDictating(false);
      setInterimTranscript('');
      return;
    }

    if (!speechRecSupported) {
      setErrorMessage(
        'Browser SpeechRecognition is unavailable here. You can still test live Noise Clearing, Low-Volume Detection, and Cleaned Audio Recording.'
      );
      return;
    }

    if (!isMicActive) {
      const ok = await startMic();
      if (!ok) return;
    }

    const Ctor =
      (window as unknown as { SpeechRecognition?: SpeechRecognitionCtor }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: SpeechRecognitionCtor }).webkitSpeechRecognition;
    if (!Ctor) return;

    const rec = new Ctor();
    rec.lang = dictationLang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      let finalChunk = '';
      let interimChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalChunk += `${text.trim()} `;
        } else {
          interimChunk += text;
        }
      }
      if (finalChunk) {
        setTranscript((prev) => `${prev}${prev ? ' ' : ''}${finalChunk.trim()}`);
      }
      setInterimTranscript(interimChunk);
    };

    rec.onerror = (e) => {
      if (e.error === 'not-allowed') {
        setErrorMessage('Microphone access was denied for speech recognition.');
      } else if (e.error === 'network') {
        setErrorMessage(
          'Browser SpeechRecognition requires an offline language pack installed on Android/OS when disconnected from the internet. Use the Flutter Android offline implementation for on-device recognition.'
        );
      } else if (e.error !== 'no-speech' && e.error !== 'aborted') {
        setErrorMessage(`Voice recognition notice: ${e.error}`);
      }
      setIsDictating(false);
    };

    rec.onend = () => {
      setIsDictating(false);
      setInterimTranscript('');
    };

    recognitionRef.current = rec;
    try {
      rec.start();
      setIsDictating(true);
    } catch {
      setErrorMessage('Could not start voice dictation.');
    }
  }, [dictationLang, isDictating, isMicActive, speechRecSupported, startMic]);

  const updateSettings = useCallback((patch: Partial<DspSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const clearTranscript = useCallback(() => {
    setTranscript('');
    setInterimTranscript('');
  }, []);

  const deleteClip = useCallback((id: string) => {
    setRecordedClips((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target) {
        URL.revokeObjectURL(target.cleanedUrl);
        if (target.rawUrl) URL.revokeObjectURL(target.rawUrl);
      }
      return prev.filter((c) => c.id !== id);
    });
  }, []);

  useEffect(() => {
    return () => {
      stopMic();
    };
  }, [stopMic]);

  return {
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
    setDictationLang,
    setTranscript,
    updateSettings,
    startMic,
    stopMic,
    calibrateNoiseFloor,
    toggleRecordingSample,
    toggleDictation,
    clearTranscript,
    deleteClip,
  };
}
