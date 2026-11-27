import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LocalVoiceInfo, SpeechLanguage, SpokenHistoryItem, TtsConfig } from '../types/speech';

const HISTORY_STORAGE_KEY = 'vaani_tts_history_v1';
const CONFIG_STORAGE_KEY = 'vaani_tts_config_v1';

const DEFAULT_CONFIG: TtsConfig = {
  lang: 'hi-IN',
  voiceURI: '',
  rate: 0.95,
  pitch: 1.0,
  volume: 1.0,
};

function loadSavedConfig(): TtsConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function loadSavedHistory(): SpokenHistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function useLocalTts() {
  const isSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [voices, setVoices] = useState<LocalVoiceInfo[]>([]);
  const [config, setConfig] = useState<TtsConfig>(loadSavedConfig);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [activeCharRange, setActiveCharRange] = useState<{ start: number; length: number } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [history, setHistory] = useState<SpokenHistoryItem[]>(loadSavedHistory);

  const rawVoicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const refreshVoices = useCallback(() => {
    if (!isSupported) return;
    const nativeVoices = window.speechSynthesis.getVoices();
    rawVoicesRef.current = nativeVoices;

    const mapped: LocalVoiceInfo[] = nativeVoices.map((v) => {
      const langLower = v.lang.toLowerCase();
      return {
        voiceURI: v.voiceURI,
        name: v.name,
        lang: v.lang,
        localService: v.localService,
        defaultVoice: v.default,
        isHindi: langLower.startsWith('hi'),
        isIndianEnglish: langLower === 'en-in',
      };
    });

    // Prioritize Hindi offline voices first, then Hindi online, then en-IN offline, then other local voices
    mapped.sort((a, b) => {
      const score = (v: LocalVoiceInfo) => {
        let s = 0;
        if (v.isHindi) s += 100;
        else if (v.isIndianEnglish) s += 60;
        else if (v.lang.toLowerCase().startsWith('en')) s += 30;
        if (v.localService) s += 20;
        return s;
      };
      const diff = score(b) - score(a);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name);
    });

    setVoices(mapped);

    setConfig((prev) => {
      if (prev.voiceURI && mapped.some((v) => v.voiceURI === prev.voiceURI)) {
        return prev;
      }
      const preferred =
        mapped.find((v) => v.lang.toLowerCase().startsWith(prev.lang.slice(0, 2).toLowerCase()) && v.localService) ||
        mapped.find((v) => v.lang.toLowerCase().startsWith(prev.lang.slice(0, 2).toLowerCase())) ||
        mapped.find((v) => v.localService) ||
        mapped[0];

      return preferred ? { ...prev, voiceURI: preferred.voiceURI } : prev;
    });
  }, [isSupported]);

  useEffect(() => {
    if (!isSupported) return;
    refreshVoices();
    const synth = window.speechSynthesis;
    synth.addEventListener?.('voiceschanged', refreshVoices);
    // Fallback timer for browsers where voiceschanged fires before mount
    const timer = window.setTimeout(refreshVoices, 350);
    return () => {
      synth.removeEventListener?.('voiceschanged', refreshVoices);
      window.clearTimeout(timer);
      synth.cancel();
    };
  }, [isSupported, refreshVoices]);

  useEffect(() => {
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota errors in private browsing
    }
  }, [config]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 15)));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  const hindiVoices = useMemo(() => voices.filter((v) => v.isHindi), [voices]);
  const offlineVoicesCount = useMemo(() => voices.filter((v) => v.localService).length, [voices]);
  const offlineHindiCount = useMemo(() => voices.filter((v) => v.isHindi && v.localService).length, [voices]);

  const activeVoice = useMemo(
    () => voices.find((v) => v.voiceURI === config.voiceURI) || null,
    [voices, config.voiceURI]
  );

  const setLanguage = useCallback(
    (lang: SpeechLanguage) => {
      setConfig((prev) => {
        const prefix = lang.slice(0, 2).toLowerCase();
        const match =
          voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase() && v.localService) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(prefix) && v.localService) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ||
          voices[0];
        return {
          ...prev,
          lang,
          voiceURI: match ? match.voiceURI : prev.voiceURI,
        };
      });
    },
    [voices]
  );

  const updateConfig = useCallback((patch: Partial<TtsConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const stop = useCallback(() => {
    if (!isSupported) return;
    window.speechSynthesis.cancel();
    utteranceRef.current = null;
    setIsSpeaking(false);
    setIsPaused(false);
    setActiveCharRange(null);
  }, [isSupported]);

  const pauseOrResume = useCallback(() => {
    if (!isSupported || !isSpeaking) return;
    if (isPaused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
    } else {
      window.speechSynthesis.pause();
      setIsPaused(true);
    }
  }, [isSupported, isSpeaking, isPaused]);

  const speak = useCallback(
    (text: string, overrideLang?: SpeechLanguage) => {
      const cleaned = text.trim();
      if (!cleaned) {
        setStatusMessage('Enter Hindi or English text first to synthesize speech.');
        return;
      }
      if (!isSupported) {
        setStatusMessage('Local SpeechSynthesis is not supported in this browser.');
        return;
      }

      setStatusMessage(null);
      window.speechSynthesis.cancel();

      const targetLang = overrideLang ?? config.lang;
      const nativeVoices = rawVoicesRef.current.length
        ? rawVoicesRef.current
        : window.speechSynthesis.getVoices();

      let selectedNative = nativeVoices.find((v) => v.voiceURI === config.voiceURI) || null;
      if (overrideLang) {
        const prefix = overrideLang.slice(0, 2).toLowerCase();
        selectedNative =
          nativeVoices.find((v) => v.lang.toLowerCase() === overrideLang.toLowerCase() && v.localService) ||
          nativeVoices.find((v) => v.lang.toLowerCase().startsWith(prefix) && v.localService) ||
          nativeVoices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ||
          selectedNative;
      }

      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.lang = selectedNative?.lang || targetLang;
      if (selectedNative) {
        utterance.voice = selectedNative;
      }
      utterance.rate = config.rate;
      utterance.pitch = config.pitch;
      utterance.volume = config.volume;

      utterance.onstart = () => {
        setIsSpeaking(true);
        setIsPaused(false);
        setActiveCharRange({ start: 0, length: Math.min(cleaned.length, 12) });
      };

      utterance.onboundary = (event) => {
        if (typeof event.charIndex === 'number') {
          const remaining = cleaned.slice(event.charIndex);
          const nextSpace = remaining.search(/\s/);
          const wordLen = event.charLength && event.charLength > 0
            ? event.charLength
            : nextSpace === -1
              ? remaining.length
              : nextSpace;
          setActiveCharRange({ start: event.charIndex, length: Math.max(1, wordLen) });
        }
      };

      utterance.onend = () => {
        setIsSpeaking(false);
        setIsPaused(false);
        setActiveCharRange(null);
        utteranceRef.current = null;
      };

      utterance.onerror = (e) => {
        setIsSpeaking(false);
        setIsPaused(false);
        setActiveCharRange(null);
        utteranceRef.current = null;
        if (e.error !== 'interrupted' && e.error !== 'canceled') {
          setStatusMessage(
            `Local speech engine reported "${e.error}". Install the system Hindi (hi-IN) offline voice pack in device settings for full offline playback.`
          );
        }
      };

      utteranceRef.current = utterance;
      window.speechSynthesis.speak(utterance);

      setHistory((prev) => {
        const next: SpokenHistoryItem = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          text: cleaned,
          lang: targetLang,
          voiceName: selectedNative?.name || `${targetLang} System Engine`,
          timestamp: Date.now(),
        };
        const deduped = prev.filter((item) => item.text !== cleaned);
        return [next, ...deduped].slice(0, 12);
      });
    },
    [config, isSupported]
  );

  const clearHistory = useCallback(() => {
    setHistory([]);
  }, []);

  return {
    isSupported,
    voices,
    hindiVoices,
    offlineVoicesCount,
    offlineHindiCount,
    activeVoice,
    config,
    isSpeaking,
    isPaused,
    activeCharRange,
    statusMessage,
    history,
    refreshVoices,
    setLanguage,
    updateConfig,
    speak,
    stop,
    pauseOrResume,
    clearHistory,
  };
}
