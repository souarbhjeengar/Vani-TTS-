import { useCallback, useEffect, useState } from 'react';
import { AudioLines, BookMarked, Code2, Square, Volume2 } from 'lucide-react';
import { FlutterCodeView } from './components/FlutterCodeView';
import { PhrasebookView } from './components/PhrasebookView';
import { TtsStudio } from './components/TtsStudio';
import { VoiceDspStudio } from './components/VoiceDspStudio';
import { DEFAULT_OFFLINE_PHRASES } from './data/hindiPhrases';
import { useAudioDsp } from './hooks/useAudioDsp';
import { useLocalTts } from './hooks/useLocalTts';
import { AppTab, OfflinePhrase, SpeechLanguage } from './types/speech';

const PHRASES_STORAGE_KEY = 'vaani_custom_phrases_v1';
const DRAFT_STORAGE_KEY = 'vaani_tts_draft_v1';

const DEFAULT_HINDI_TEXT =
  'नमस्ते, वाणी ऑफ़लाइन हिंदी टेक्स्ट-टू-स्पीच बिना इंटरनेट के तेज़ और साफ़ आवाज़ देता है।';

function loadPhrases(): OfflinePhrase[] {
  try {
    const raw = localStorage.getItem(PHRASES_STORAGE_KEY);
    if (!raw) return DEFAULT_OFFLINE_PHRASES;
    const custom: OfflinePhrase[] = JSON.parse(raw);
    if (!Array.isArray(custom)) return DEFAULT_OFFLINE_PHRASES;
    return [...custom, ...DEFAULT_OFFLINE_PHRASES];
  } catch {
    return DEFAULT_OFFLINE_PHRASES;
  }
}

function loadDraft(): string {
  try {
    const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
    return saved && saved.trim().length > 0 ? saved : DEFAULT_HINDI_TEXT;
  } catch {
    return DEFAULT_HINDI_TEXT;
  }
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; mobileLabel: string }> = [
  { id: 'speak', label: 'Speak', mobileLabel: 'Speak' },
  { id: 'listen', label: 'Listen & Clean', mobileLabel: 'Noise DSP' },
  { id: 'phrasebook', label: 'Phrasebook', mobileLabel: 'Phrases' },
  { id: 'flutter', label: 'Flutter Code', mobileLabel: 'Flutter' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('speak');
  const [ttsText, setTtsText] = useState<string>(loadDraft);
  const [phrases, setPhrases] = useState<OfflinePhrase[]>(loadPhrases);
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const tts = useLocalTts();
  const dsp = useAudioDsp();

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, ttsText);
    } catch {
      // Ignore storage quota issues
    }
  }, [ttsText]);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const persistCustomPhrases = useCallback((nextAll: OfflinePhrase[]) => {
    const customOnly = nextAll.filter((p) => p.isCustom);
    try {
      localStorage.setItem(PHRASES_STORAGE_KEY, JSON.stringify(customOnly));
    } catch {
      // Ignore storage quota issues
    }
  }, []);

  const handleSaveToPhrasebook = useCallback(
    (textToSave: string) => {
      const cleaned = textToSave.trim();
      if (!cleaned) return;
      const newEntry: OfflinePhrase = {
        id: `custom-${Date.now()}`,
        category: 'Custom',
        hindi: cleaned,
        transliteration: 'Saved from Studio',
        english: 'Stored locally for offline playback',
        isCustom: true,
      };
      setPhrases((prev) => {
        const next = [newEntry, ...prev];
        persistCustomPhrases(next);
        return next;
      });
      showToast('Phrase saved to Offline Phrasebook.');
    },
    [persistCustomPhrases, showToast]
  );

  const handleAddPhrase = useCallback(
    (entry: Omit<OfflinePhrase, 'id' | 'isCustom'>) => {
      const newEntry: OfflinePhrase = {
        ...entry,
        id: `custom-${Date.now()}`,
        isCustom: true,
      };
      setPhrases((prev) => {
        const next = [newEntry, ...prev];
        persistCustomPhrases(next);
        return next;
      });
      showToast('Offline phrase added.');
    },
    [persistCustomPhrases, showToast]
  );

  const handleDeletePhrase = useCallback(
    (id: string) => {
      setPhrases((prev) => {
        const next = prev.filter((p) => p.id !== id);
        persistCustomPhrases(next);
        return next;
      });
    },
    [persistCustomPhrases]
  );

  const handleSendToTts = useCallback(
    (capturedText: string, lang: SpeechLanguage) => {
      setTtsText(capturedText);
      tts.setLanguage(lang);
      setActiveTab('speak');
    },
    [tts]
  );

  const handlePrimaryHeaderAction = () => {
    if (tts.isSpeaking) {
      tts.stop();
      return;
    }
    const target = ttsText.trim() || DEFAULT_HINDI_TEXT;
    tts.speak(target, tts.config.lang);
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#111827] flex flex-col">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('speak')}
            className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Vaani
          </button>

          {/* Zone 2: 4 clean single-line navigation links */}
          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
            aria-label="Primary navigation"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-slate-900 border-[#1D4ED8]'
                      : 'border-transparent hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handlePrimaryHeaderAction}
              className={`min-h-[40px] px-4 py-2 inline-flex items-center gap-2 text-xs sm:text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tts.isSpeaking
                  ? 'bg-slate-900 text-white hover:bg-slate-800'
                  : 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
              }`}
            >
              {tts.isSpeaking ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Stop Audio
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4" />
                  Speak Now
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:py-8">
        {isOffline && (
          <div
            role="status"
            className="mb-5 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-950"
          >
            Offline mode active — local device speech synthesis, Web Audio noise clearing, and your saved Hindi phrasebook remain available without internet access.
          </div>
        )}

        {toastMessage && (
          <div
            role="status"
            className="mb-5 px-4 py-3 rounded-xl bg-slate-900 text-white text-sm font-medium"
          >
            {toastMessage}
          </div>
        )}

        {activeTab === 'speak' && (
          <TtsStudio
            text={ttsText}
            onTextChange={setTtsText}
            isSupported={tts.isSupported}
            voices={tts.voices}
            hindiVoicesCount={tts.hindiVoices.length}
            offlineVoicesCount={tts.offlineVoicesCount}
            offlineHindiCount={tts.offlineHindiCount}
            activeVoice={tts.activeVoice}
            config={tts.config}
            isSpeaking={tts.isSpeaking}
            isPaused={tts.isPaused}
            activeCharRange={tts.activeCharRange}
            statusMessage={tts.statusMessage}
            history={tts.history}
            onRefreshVoices={tts.refreshVoices}
            onLanguageChange={tts.setLanguage}
            onUpdateConfig={tts.updateConfig}
            onSpeak={tts.speak}
            onPauseOrResume={tts.pauseOrResume}
            onStop={tts.stop}
            onClearHistory={tts.clearHistory}
            onSaveToPhrasebook={handleSaveToPhrasebook}
          />
        )}

        {activeTab === 'listen' && (
          <VoiceDspStudio
            settings={dsp.settings}
            metrics={dsp.metrics}
            isMicActive={dsp.isMicActive}
            isCalibrating={dsp.isCalibrating}
            isRecordingClip={dsp.isRecordingClip}
            isDictating={dsp.isDictating}
            dictationLang={dsp.dictationLang}
            transcript={dsp.transcript}
            interimTranscript={dsp.interimTranscript}
            errorMessage={dsp.errorMessage}
            recordedClips={dsp.recordedClips}
            speechRecSupported={dsp.speechRecSupported}
            onUpdateSettings={dsp.updateSettings}
            onStartMic={dsp.startMic}
            onStopMic={dsp.stopMic}
            onCalibrate={dsp.calibrateNoiseFloor}
            onToggleRecordSample={dsp.toggleRecordingSample}
            onToggleDictation={dsp.toggleDictation}
            onDictationLangChange={dsp.setDictationLang}
            onTranscriptChange={dsp.setTranscript}
            onClearTranscript={dsp.clearTranscript}
            onDeleteClip={dsp.deleteClip}
            onSendToTts={handleSendToTts}
            onSpeakDirectly={tts.speak}
          />
        )}

        {activeTab === 'phrasebook' && (
          <PhrasebookView
            phrases={phrases}
            onSpeakPhrase={tts.speak}
            onLoadIntoStudio={(phraseText) => {
              setTtsText(phraseText);
              tts.setLanguage('hi-IN');
              setActiveTab('speak');
            }}
            onAddPhrase={handleAddPhrase}
            onDeletePhrase={handleDeletePhrase}
          />
        )}

        {activeTab === 'flutter' && <FlutterCodeView />}
      </main>

      {/* Quiet Desktop Footer */}
      <footer className="hidden md:block border-t border-slate-200/80 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between text-xs text-slate-500">
          <span>Vaani · Local Hindi TTS &amp; Noise-Cleared Voice Utility</span>
          <span>Zero paid APIs · Runs locally on device</span>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Thumb Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-4 items-center h-16">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            const Icon =
              item.id === 'speak'
                ? Volume2
                : item.id === 'listen'
                  ? AudioLines
                  : item.id === 'phrasebook'
                    ? BookMarked
                    : Code2;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  isActive ? 'text-[#1D4ED8] font-semibold' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] leading-none whitespace-nowrap">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
