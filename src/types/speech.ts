export type AppTab = 'speak' | 'listen' | 'phrasebook' | 'flutter';

export type SpeechLanguage = 'hi-IN' | 'en-IN';

export interface LocalVoiceInfo {
  voiceURI: string;
  name: string;
  lang: string;
  localService: boolean;
  defaultVoice: boolean;
  isHindi: boolean;
  isIndianEnglish: boolean;
}

export interface TtsConfig {
  lang: SpeechLanguage;
  voiceURI: string;
  rate: number;
  pitch: number;
  volume: number;
}

export interface SpokenHistoryItem {
  id: string;
  text: string;
  lang: SpeechLanguage;
  voiceName: string;
  timestamp: number;
}

export type PhraseCategory = 'Everyday' | 'Healthcare' | 'Transport' | 'Emergency' | 'Custom';

export interface OfflinePhrase {
  id: string;
  category: PhraseCategory;
  hindi: string;
  transliteration: string;
  english: string;
  isCustom?: boolean;
}

export type InputVolumeState = 'idle' | 'silent' | 'low' | 'optimal' | 'clipping';

export interface DspSettings {
  noiseClearingEnabled: boolean;
  highPassHz: number;
  lowPassHz: number;
  noiseGateDb: number;
  lowVolumeThresholdDb: number;
  autoGainBoost: boolean;
  maxBoostDb: number;
  hardwareNoiseSuppression: boolean;
}

export interface AudioMetrics {
  rawDb: number;
  cleanedDb: number;
  noiseFloorDb: number;
  snrDb: number;
  appliedBoostDb: number;
  gateAttenuating: boolean;
  volumeState: InputVolumeState;
  lowVolumeEvents: number;
  rawWaveform: Float32Array;
  cleanedWaveform: Float32Array;
}

export interface RecordedClip {
  id: string;
  createdAt: number;
  durationSec: number;
  cleanedUrl: string;
  rawUrl: string | null;
  peakDb: number;
  avgBoostDb: number;
  noiseClearingUsed: boolean;
}

export interface FlutterProjectFile {
  path: string;
  label: string;
  language: 'dart' | 'kotlin' | 'yaml' | 'xml' | 'markdown';
  summary: string;
  content: string;
}
