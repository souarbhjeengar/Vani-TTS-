import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Plus, Search, Trash2, Volume2 } from 'lucide-react';
import { OfflinePhrase, PhraseCategory, SpeechLanguage } from '../types/speech';

interface PhrasebookViewProps {
  phrases: OfflinePhrase[];
  onSpeakPhrase: (text: string, lang: SpeechLanguage) => void;
  onLoadIntoStudio: (text: string) => void;
  onAddPhrase: (phrase: Omit<OfflinePhrase, 'id' | 'isCustom'>) => void;
  onDeletePhrase: (id: string) => void;
}

const CATEGORIES: Array<'All' | PhraseCategory> = [
  'All',
  'Everyday',
  'Healthcare',
  'Transport',
  'Emergency',
  'Custom',
];

export const PhrasebookView: React.FC<PhrasebookViewProps> = ({
  phrases,
  onSpeakPhrase,
  onLoadIntoStudio,
  onAddPhrase,
  onDeletePhrase,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'All' | PhraseCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  const [newHindi, setNewHindi] = useState('');
  const [newTranslit, setNewTranslit] = useState('');
  const [newEnglish, setNewEnglish] = useState('');
  const [newCategory, setNewCategory] = useState<PhraseCategory>('Custom');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return phrases.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.hindi.toLowerCase().includes(q) ||
        p.transliteration.toLowerCase().includes(q) ||
        p.english.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [phrases, selectedCategory, searchQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHindi.trim()) return;
    onAddPhrase({
      category: newCategory,
      hindi: newHindi.trim(),
      transliteration: newTranslit.trim() || 'Custom offline Hindi phrase',
      english: newEnglish.trim() || 'Saved for offline local speech playback',
    });
    setNewHindi('');
    setNewTranslit('');
    setNewEnglish('');
    setShowAddForm(false);
    setSelectedCategory('All');
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Offline Hindi Phrasebook
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Stored locally on your device for instant speech playback in zero-signal areas
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="min-h-[44px] px-4 py-2.5 inline-flex items-center gap-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {showAddForm ? 'Close Form' : 'Add Offline Phrase'}
          </button>
        </div>

        {/* Add Custom Phrase Form */}
        {showAddForm && (
          <form
            onSubmit={handleSubmit}
            className="mt-5 p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label htmlFor="new-hindi" className="block text-xs font-medium text-slate-700 mb-1">
                  Hindi Text (Devanagari or Hinglish)
                </label>
                <input
                  id="new-hindi"
                  type="text"
                  required
                  value={newHindi}
                  onChange={(e) => setNewHindi(e.target.value)}
                  placeholder="उदाहरण: कृपया यहाँ प्रतीक्षा करें।"
                  className="w-full min-h-[44px] px-3.5 py-2 text-base bg-white border border-slate-200 rounded-xl focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-english" className="block text-xs font-medium text-slate-700 mb-1">
                  English Meaning (optional)
                </label>
                <input
                  id="new-english"
                  type="text"
                  value={newEnglish}
                  onChange={(e) => setNewEnglish(e.target.value)}
                  placeholder="Please wait here."
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-cat" className="block text-xs font-medium text-slate-700 mb-1">
                  Category
                </label>
                <select
                  id="new-cat"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as PhraseCategory)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:border-[#1D4ED8] focus:outline-none"
                >
                  <option value="Custom">Custom</option>
                  <option value="Everyday">Everyday</option>
                  <option value="Healthcare">Healthcare</option>
                  <option value="Transport">Transport</option>
                  <option value="Emergency">Emergency</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl cursor-pointer"
              >
                Save Offline
              </button>
            </div>
          </form>
        )}

        {/* Search & Interactive Category Filters */}
        <div className="mt-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Hindi or English..."
              aria-label="Search offline phrases"
              className="w-full min-h-[42px] pl-10 pr-3.5 py-2 text-sm bg-[#F8FAFC] border border-slate-200 rounded-xl focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Phrase List */}
        {filtered.length === 0 ? (
          <div className="mt-8 py-10 text-center">
            <p className="text-sm text-slate-500">
              No saved offline phrases match your filter.
            </p>
          </div>
        ) : (
          <div className="mt-5 divide-y divide-slate-100">
            {filtered.map((phrase) => (
              <div
                key={phrase.id}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 mb-1">
                    <span>{phrase.category}</span>
                    <span aria-hidden="true"> · </span>
                    <span>hi-IN offline</span>
                  </div>
                  <p className="text-base sm:text-lg font-medium text-slate-900 leading-snug">
                    {phrase.hindi}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">{phrase.english}</p>
                  <p className="mt-0.5 text-xs text-slate-400">{phrase.transliteration}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSpeakPhrase(phrase.hindi, 'hi-IN')}
                    className="min-h-[44px] px-4 py-2 inline-flex items-center gap-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                    Speak
                  </button>
                  <button
                    type="button"
                    onClick={() => onLoadIntoStudio(phrase.hindi)}
                    className="min-h-[44px] px-3.5 py-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Edit
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                  {phrase.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeletePhrase(phrase.id)}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
                      aria-label="Delete custom phrase"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
