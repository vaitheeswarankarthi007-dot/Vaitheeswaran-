import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Download, FileText, FolderOpen, HardDriveDownload, Trash2, WifiOff, X } from 'lucide-react';
import {
  exportOfflinePdfFile,
  listOfflineDownloads,
  removeOfflineDownload,
  subscribeOfflineDownloads,
  type DownloadCategory,
  type OfflineDownloadItem,
} from '../lib/downloadManager';

export function DownloadManagerPanel({
  activeDownloadTitle,
  activeProgress,
  onBrowseMaterials,
}: {
  activeDownloadTitle?: string | null;
  activeProgress?: number | null;
  onBrowseMaterials?: () => void;
}) {
  const [items, setItems] = useState<OfflineDownloadItem[]>(() => listOfflineDownloads());
  const [filterCat, setFilterCat] = useState<'All' | DownloadCategory>('All');
  const [readingItem, setReadingItem] = useState<OfflineDownloadItem | null>(null);

  useEffect(() => {
    setItems(listOfflineDownloads());
    return subscribeOfflineDownloads(() => {
      setItems(listOfflineDownloads());
    });
  }, []);

  const filtered = useMemo(
    () => items.filter((item) => filterCat === 'All' || item.category === filterCat),
    [items, filterCat]
  );

  const groupedBySubject = useMemo(() => {
    const map = new Map<string, { subjectCode: string; subjectName: string; items: OfflineDownloadItem[] }>();
    for (const item of filtered) {
      const key = item.subjectCode;
      const bucket = map.get(key) ?? {
        subjectCode: item.subjectCode,
        subjectName: item.subjectName,
        items: [],
      };
      bucket.items.push(item);
      map.set(key, bucket);
    }
    return Array.from(map.values()).sort((a, b) => a.subjectCode.localeCompare(b.subjectCode));
  }, [filtered]);

  return (
    <div className="space-y-5">
      <div className="sb-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0284C7] to-[#4F46E5] text-white flex items-center justify-center shrink-0">
            <HardDriveDownload className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg font-extrabold text-[#172554] dark:text-white">
              Offline Download Manager
            </h2>
            <p className="text-xs text-[#5B6B88] dark:text-slate-400">
              Subject-wise study materials, unit notes &amp; question papers ready for offline reading
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{items.length} Saved Offline</span>
          </span>
          {onBrowseMaterials && (
            <button
              type="button"
              onClick={onBrowseMaterials}
              className="px-3.5 py-2 rounded-xl bg-role-student text-white text-xs font-bold cursor-pointer"
            >
              Browse Materials
            </button>
          )}
        </div>
      </div>

      {activeDownloadTitle && activeProgress != null && (
        <div className="sb-card p-4 space-y-2 border-sky-300 dark:border-sky-800">
          <div className="flex items-center justify-between text-xs font-semibold text-[#172554] dark:text-white">
            <span>Downloading: {activeDownloadTitle}</span>
            <span className="font-mono">{activeProgress}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#0284C7] to-[#14B8A6] transition-all duration-150"
              style={{ width: `${activeProgress}%` }}
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(['All', 'Material', 'Notes', 'Question Paper'] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilterCat(cat)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              filterCat === cat
                ? 'bg-role-student text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#172554] dark:text-slate-200'
            }`}
          >
            {cat === 'All' ? `All (${items.length})` : cat}
          </button>
        ))}
      </div>

      {groupedBySubject.length === 0 ? (
        <div className="sb-card p-8 text-center space-y-3">
          <FolderOpen className="w-10 h-10 text-slate-400 mx-auto" aria-hidden="true" />
          <div className="text-sm font-bold text-[#172554] dark:text-white">No offline materials downloaded yet</div>
          <p className="text-xs text-[#5B6B88] dark:text-slate-400 max-w-md mx-auto">
            Download PDFs, unit-wise notes, or question papers from Study Materials to organize them subject-wise and read offline anytime.
          </p>
          {onBrowseMaterials && (
            <button
              type="button"
              onClick={onBrowseMaterials}
              className="px-4 py-2 rounded-xl bg-role-student text-white text-xs font-bold cursor-pointer"
            >
              Open Study Materials
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {groupedBySubject.map((group) => (
            <section key={group.subjectCode} className="sb-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#0284C7] dark:text-sky-400" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-[#172554] dark:text-white">
                    <span className="font-mono">{group.subjectCode}</span> · {group.subjectName}
                  </h3>
                </div>
                <span className="text-xs font-semibold text-[#5B6B88] dark:text-slate-400">
                  {group.items.length} file{group.items.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="space-y-2.5">
                {group.items.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#172554] dark:text-white">{item.title}</span>
                        <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/70 text-[#0284C7] dark:text-sky-300 font-bold text-[10px]">
                          {item.category}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-700 text-[#172554] dark:text-slate-200 font-semibold text-[10px]">
                          {item.unitLabel}
                        </span>
                      </div>
                      <div className="text-[#5B6B88] dark:text-slate-400 mt-1 font-mono">
                        {item.fileName} · {item.sizeLabel} · Saved {item.downloadedAt.slice(0, 10)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setReadingItem(item)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0284C7] hover:bg-sky-700 text-white font-bold cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Open Offline</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => exportOfflinePdfFile(item)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#172554] dark:text-slate-200 font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>PDF</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${item.title}`}
                        onClick={() => setItems(removeOfflineDownload(item.id))}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {readingItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="sb-card max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#0284C7] dark:text-sky-400">
                  Offline Reader · {readingItem.subjectCode} ({readingItem.unitLabel})
                </div>
                <h4 className="font-display text-base font-extrabold text-[#172554] dark:text-white truncate">
                  {readingItem.title}
                </h4>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => exportOfflinePdfFile(readingItem)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-role-student text-white text-xs font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReadingItem(null)}
                  aria-label="Close offline reader"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <pre className="p-5 overflow-y-auto text-xs font-mono leading-relaxed text-[#172554] dark:text-slate-200 whitespace-pre-wrap bg-slate-50 dark:bg-slate-900/70">
              {readingItem.contentBody}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
