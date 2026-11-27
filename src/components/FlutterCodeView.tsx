import React, { useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import { FLUTTER_PROJECT_FILES } from '../data/flutterProjectFiles';

export const FlutterCodeView: React.FC = () => {
  const [selectedPath, setSelectedPath] = useState<string>(FLUTTER_PROJECT_FILES[0].path);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const activeFile =
    FLUTTER_PROJECT_FILES.find((f) => f.path === selectedPath) ?? FLUTTER_PROJECT_FILES[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedPath(activeFile.path);
      window.setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownloadSingle = () => {
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.label;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadBundle = () => {
    const combined = FLUTTER_PROJECT_FILES.map(
      (f) =>
        `================================================================================\nFILE: ${f.path}\n================================================================================\n${f.content}\n`
    ).join('\n');
    const blob = new Blob([combined], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vaani_flutter_android_offline_tts_bundle.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Flutter Android Local TTS &amp; DSP Source
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Complete zero-paid-API Flutter project with Android local TTS, on-device Hindi speech recognition, hardware NoiseSuppressor, and low-volume RMS detector
            </p>
          </div>

          <button
            type="button"
            onClick={handleDownloadBundle}
            className="min-h-[44px] px-4 py-2.5 inline-flex items-center gap-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Download All Files
          </button>
        </div>

        {/* 2-Column File Tree + Code Viewer */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* File list */}
          <div className="lg:col-span-4 space-y-1.5">
            <p className="text-xs font-medium text-slate-500 px-2 mb-2">
              Project Files ({FLUTTER_PROJECT_FILES.length})
            </p>
            {FLUTTER_PROJECT_FILES.map((file) => {
              const isSelected = file.path === activeFile.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full min-h-[52px] text-left px-3.5 py-3 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#F8FAFC] border-[#1D4ED8] text-slate-900'
                      : 'bg-white border-transparent hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <FileCode2
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? 'text-[#1D4ED8]' : 'text-slate-400'
                      }`}
                    />
                    <span className="text-sm font-semibold font-mono truncate">
                      {file.label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 font-mono truncate">
                    {file.path}
                  </p>
                </button>
              );
            })}

            <div className="mt-5 pt-4 border-t border-slate-100 px-2 space-y-2 text-xs text-slate-600 leading-relaxed">
              <p className="font-semibold text-slate-900">Android Offline Setup Checklist</p>
              <p>1. Create a Flutter project with <code className="font-mono text-slate-800">flutter create vaani_offline_tts</code>.</p>
              <p>2. Replace the matching Dart, Kotlin, and Manifest files from this bundle.</p>
              <p>3. On Android devices, download the free Hindi (India) offline speech pack under System Settings → Languages → Text-to-speech output.</p>
            </div>
          </div>

          {/* Code Display */}
          <div className="lg:col-span-8 min-w-0">
            <div className="rounded-xl border border-slate-200 overflow-hidden bg-[#0F172A]">
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#1E293B] border-b border-slate-700/80">
                <div className="min-w-0">
                  <p className="text-xs font-mono font-medium text-slate-100 truncate">
                    {activeFile.path}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">
                    {activeFile.summary}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="min-h-[36px] px-3 py-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {copiedPath === activeFile.path ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSingle}
                    className="min-h-[36px] px-3 py-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Save File
                  </button>
                </div>
              </div>

              <pre className="p-4 sm:p-5 overflow-x-auto text-xs sm:text-[13px] leading-relaxed font-mono text-slate-200 max-h-[600px]">
                <code>{activeFile.content}</code>
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
