import React, { useMemo } from 'react';
import {
  BookmarkPlus,
  Languages,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { QUICK_DEVANAGARI_TOKENS, transliterateOfflineHinglish } from '../data/hindiPhrases';
import { LocalVoiceInfo, SpeechLanguage, SpokenHistoryItem, TtsConfig } from '../types/speech';

interface TtsStudioProps {
  text: string;
  onTextChange: (next: string) => void;
  isSupported: boolean;
  voices: LocalVoiceInfo[];
  hindiVoicesCount: number;
  offlineVoicesCount: number;
  offlineHindiCount: number;
  activeVoice: LocalVoiceInfo | null;
  config: TtsConfig;
  isSpeaking: boolean;
  isPaused: boolean;
  activeCharRange: { start: number; length: number } | null;
  statusMessage: string | null;
  history: SpokenHistoryItem[];
  onRefreshVoices: () => void;
  onLanguageChange: (lang: SpeechLanguage) => void;
  onUpdateConfig: (patch: Partial<TtsConfig>) => void;
  onSpeak: (text: string, overrideLang?: SpeechLanguage) => void;
  onPauseOrResume: () => void;
  onStop: () => void;
  onClearHistory: () => void;
  onSaveToPhrasebook: (text: string) => void;
}

export const TtsStudio: React.FC<TtsStudioProps> = ({
  text,
  onTextChange,
  isSupported,
  voices,
  hindiVoicesCount,
  offlineVoicesCount,
  offlineHindiCount,
  activeVoice,
  config,
  isSpeaking,
  isPaused,
  activeCharRange,
  statusMessage,
  history,
  onRefreshVoices,
  onLanguageChange,
  onUpdateConfig,
  onSpeak,
  onPauseOrResume,
  onStop,
  onClearHistory,
  onSaveToPhrasebook,
}) => {
  const charCount = text.trim().length;
  const wordCount = useMemo(() => {
    const trimmed = text.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [text]);

  const highlightedParts = useMemo(() => {
    if (!isSpeaking || !activeCharRange) return null;
    const start = Math.max(0, Math.min(text.length, activeCharRange.start));
    const end = Math.max(start, Math.min(text.length, start + activeCharRange.length));
    return {
      before: text.slice(0, start),
      active: text.slice(start, end),
      after: text.slice(end),
    };
  }, [isSpeaking, activeCharRange, text]);

  const handleConvertHinglish = () => {
    const converted = transliterateOfflineHinglish(text);
    onTextChange(converted);
  };

  const handleAppendToken = (token: string) => {
    const spacer = text.trim().length === 0 || text.endsWith(' ') ? '' : ' ';
    onTextChange(`${text}${spacer}${token}`);
  };

  const handleResetTuning = () => {
    onUpdateConfig({ rate: 0.95, pitch: 1.0, volume: 1.0 });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Primary Text-to-Speech Composer */}
      <section className="lg:col-span-7 xl:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Offline Hindi Speech Studio
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Local on-device voice synthesis with zero cloud calls or paid APIs
            </p>
          </div>

          {/* Interactive language segmented control */}
          <div
            className="inline-flex items-center p-1 bg-slate-100 rounded-xl shrink-0"
            role="group"
            aria-label="Speech synthesis language"
          >
            <button
              type="button"
              onClick={() => onLanguageChange('hi-IN')}
              className={`min-h-[40px] px-3.5 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.lang === 'hi-IN'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              हिंदी (hi-IN)
            </button>
            <button
              type="button"
              onClick={() => onLanguageChange('en-IN')}
              className={`min-h-[40px] px-3.5 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.lang === 'en-IN'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              English (en-IN)
            </button>
          </div>
        </div>

        {/* Utility row above editor */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 pb-3">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
            <span>{wordCount} words</span>
            <span aria-hidden="true">·</span>
            <span>{charCount} chars</span>
            {activeVoice && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[200px] sm:max-w-[280px] font-sans">
                  {activeVoice.localService ? 'Local offline voice' : 'System voice'}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleConvertHinglish}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Convert common Romanized Hindi words to Devanagari offline"
            >
              <Languages className="w-3.5 h-3.5 text-slate-600" />
              Hinglish to Hindi
            </button>
            <button
              type="button"
              onClick={() => onTextChange('')}
              disabled={!text}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>

        {/* Textarea or active live-reading highlight view */}
        {highlightedParts ? (
          <div
            className="w-full min-h-[196px] p-4 rounded-xl bg-slate-50 border border-blue-200 text-lg sm:text-xl leading-relaxed text-slate-800 whitespace-pre-wrap"
            aria-live="polite"
          >
            <span>{highlightedParts.before}</span>
            <mark className="bg-blue-100 text-blue-950 rounded px-0.5 font-medium">
              {highlightedParts.active}
            </mark>
            <span>{highlightedParts.after}</span>
          </div>
        ) : (
          <textarea
            value={text}
            onChange={(e) => onTextChange(e.target.value)}
            rows={6}
            placeholder="यहाँ हिंदी या अंग्रेज़ी टेक्स्ट लिखें... (उदाहरण: नमस्ते, यह ऑफ़लाइन हिंदी आवाज़ है)"
            aria-label="Text to convert to speech"
            className="w-full min-h-[196px] p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15 text-lg sm:text-xl leading-relaxed text-slate-900 placeholder:text-slate-400 resize-y transition-colors"
          />
        )}

        {/* Quick offline Devanagari word inserter */}
        <div className="mt-4">
          <p className="text-xs font-medium text-slate-500 mb-2">
            Quick Hindi inserts
          </p>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_DEVANAGARI_TOKENS.map((token) => (
              <button
                key={token}
                type="button"
                onClick={() => handleAppendToken(token)}
                className="min-h-[36px] px-3 py-1.5 text-sm text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200/90 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                {token}
              </button>
            ))}
          </div>
        </div>

        {statusMessage && (
          <div
            role="status"
            className="mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900"
          >
            {statusMessage}
          </div>
        )}

        {!isSupported && (
          <div
            role="alert"
            className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900"
          >
            Your current browser does not expose the local Web SpeechSynthesis API. Open this app in Chrome, Edge, or Android WebView, or export the Flutter Android code.
          </div>
        )}

        {/* Primary Playback Controls */}
        <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center gap-3">
          {!isSpeaking ? (
            <button
              type="button"
              onClick={() => onSpeak(text)}
              disabled={!isSupported || !text.trim()}
              className="min-h-[48px] px-6 py-3 inline-flex items-center justify-center gap-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-45 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer flex-1 sm:flex-none"
            >
              <Volume2 className="w-4 h-4" />
              Speak Offline
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onPauseOrResume}
                className="min-h-[48px] px-5 py-3 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                {isPaused ? 'Resume' : 'Pause'}
              </button>
              <button
                type="button"
                onClick={onStop}
                className="min-h-[48px] px-5 py-3 inline-flex items-center justify-center gap-2 text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Square className="w-4 h-4" />
                Stop
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => onSaveToPhrasebook(text)}
            disabled={!text.trim()}
            className="min-h-[48px] px-4 py-3 inline-flex items-center justify-center gap-2 text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 disabled:opacity-45 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookmarkPlus className="w-4 h-4 text-slate-600" />
            Save Phrase
          </button>
        </div>
      </section>

      {/* Secondary Column: Local Voice Engine & Acoustic Parameters */}
      <aside className="lg:col-span-5 xl:col-span-4 space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Local Voice Engine
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {offlineVoicesCount} on-device voices · {hindiVoicesCount} Hindi detected
              </p>
            </div>
            <button
              type="button"
              onClick={onRefreshVoices}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              title="Rescan device voices"
              aria-label="Rescan device voices"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-4">
            <label htmlFor="voice-select" className="block text-xs font-medium text-slate-600 mb-1.5">
              Installed system voice
            </label>
            <select
              id="voice-select"
              value={config.voiceURI}
              onChange={(e) => {
                const selected = voices.find((v) => v.voiceURI === e.target.value);
                onUpdateConfig({
                  voiceURI: e.target.value,
                  lang: selected?.isHindi ? 'hi-IN' : 'en-IN',
                });
              }}
              className="w-full min-h-[44px] px-3 py-2.5 text-sm text-slate-900 bg-[#F8FAFC] border border-slate-200 rounded-xl focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
            >
              {voices.length === 0 ? (
                <option value="">Default System Engine ({config.lang})</option>
              ) : (
                voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang}) {v.localService ? '— Offline' : '— System'}
                  </option>
                ))
              )}
            </select>

            <p className="mt-2.5 text-xs text-slate-500 leading-relaxed">
              {offlineHindiCount > 0
                ? `${offlineHindiCount} offline Hindi voice pack${offlineHindiCount > 1 ? 's' : ''} ready for airplane mode playback.`
                : 'Hindi playback uses the device TTS engine. On Android, install Hindi (India) voice data once under Settings → Text-to-speech for 100% offline synthesis.'}
            </p>
          </div>

          {/* Acoustic Tuning Sliders */}
          <div className="mt-6 pt-5 border-t border-slate-100 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Speech Tuning</h3>
              <button
                type="button"
                onClick={handleResetTuning}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="rate-slider" className="font-medium text-slate-700">
                  Speaking Rate
                </label>
                <span className="font-mono tabular-nums text-slate-900 font-medium">
                  {config.rate.toFixed(2)}x
                </span>
              </div>
              <input
                id="rate-slider"
                type="range"
                min={0.5}
                max={1.75}
                step={0.05}
                value={config.rate}
                onChange={(e) => onUpdateConfig({ rate: parseFloat(e.target.value) })}
                className="w-full vaani-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="pitch-slider" className="font-medium text-slate-700">
                  Voice Pitch
                </label>
                <span className="font-mono tabular-nums text-slate-900 font-medium">
                  {config.pitch.toFixed(2)}
                </span>
              </div>
              <input
                id="pitch-slider"
                type="range"
                min={0.6}
                max={1.6}
                step={0.05}
                value={config.pitch}
                onChange={(e) => onUpdateConfig({ pitch: parseFloat(e.target.value) })}
                className="w-full vaani-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="volume-slider" className="font-medium text-slate-700">
                  Output Volume
                </label>
                <span className="font-mono tabular-nums text-slate-900 font-medium">
                  {Math.round(config.volume * 100)}%
                </span>
              </div>
              <input
                id="volume-slider"
                type="range"
                min={0.1}
                max={1.0}
                step={0.05}
                value={config.volume}
                onChange={(e) => onUpdateConfig({ volume: parseFloat(e.target.value) })}
                className="w-full vaani-slider"
              />
            </div>
          </div>
        </div>

        {/* Recent Offline Spoken History */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">
              Recent Offline Playback
            </h2>
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-700 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              Spoken phrases are cached locally on your device for instant replay without connectivity.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-100">
              {history.slice(0, 5).map((item) => (
                <li key={item.id} className="py-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onTextChange(item.text);
                      onSpeak(item.text, item.lang);
                    }}
                    className="w-full text-left group flex items-start justify-between gap-3 py-1 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm text-slate-800 group-hover:text-[#1D4ED8] line-clamp-2 transition-colors">
                        {item.text}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                        {item.lang} · {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                    <Volume2 className="w-4 h-4 text-slate-400 group-hover:text-[#1D4ED8] shrink-0 mt-0.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
};
