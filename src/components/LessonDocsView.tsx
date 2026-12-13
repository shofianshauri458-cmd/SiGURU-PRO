import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Download, Eye, FileText, Plus, Printer, Search, Trash2, Upload, X } from 'lucide-react';
import type { LessonDocCategory, LessonDocument, SchoolIdentity, SemesterType, Teacher, UserAccount } from '../types';
import { generateInternalId } from '../utils/calculations';
import { downloadLessonDocTemplate, exportOfficialPdf, exportWordDocument, parseDocxFile } from '../utils/documents';

const CATEGORIES: LessonDocCategory[] = [
  'Kalender Pendidikan',
  'Program Tahunan (Prota)',
  'Program Semester (Promes)',
  'Capaian Pembelajaran (CP)',
  'Tujuan Pembelajaran (TP)',
  'Alur Tujuan Pembelajaran (ATP)',
  'Modul Ajar',
  'RPP',
  'KKTP',
  'Jurnal Mengajar',
  'Daftar Hadir',
  'Kisi-kisi Soal',
  'Soal Evaluasi',
  'Analisis Hasil Penilaian',
  'Program Remedial',
  'Program Pengayaan',
  'Dokumen Pendukung Lainnya',
];

interface LessonDocsViewProps {
  documents: LessonDocument[];
  teachers: Teacher[];
  school: SchoolIdentity;
  currentUser: UserAccount;
  onAdd: (doc: LessonDocument) => void;
  onUpdate: (doc: LessonDocument) => void;
  onDelete: (id: string) => void;
}

export const LessonDocsView: React.FC<LessonDocsViewProps> = ({
  documents,
  teachers,
  school,
  currentUser,
  onAdd,
  onDelete,
}) => {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | LessonDocCategory>('ALL');
  const [groupBy, setGroupBy] = useState<'none' | 'subject' | 'teacher'>('none');
  const [previewDoc, setPreviewDoc] = useState<LessonDocument | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  // Add / Upload state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<LessonDocCategory>('Modul Ajar');
  const [subject, setSubject] = useState(school.subjects[0] ?? '');
  const [semester, setSemester] = useState<SemesterType>(school.activeSemester);
  const [contentText, setContentText] = useState('');
  const [htmlPreview, setHtmlPreview] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileType, setFileType] = useState<LessonDocument['fileType']>('DOCX');
  const [fileSizeKb, setFileSizeKb] = useState(120);
  const [templateCategory, setTemplateCategory] = useState<LessonDocCategory>('Modul Ajar');

  useEffect(() => {
    if (school.subjects.length === 0) {
      if (subject !== '') setSubject('');
    } else if (!school.subjects.includes(subject)) {
      setSubject(school.subjects[0]);
    }
  }, [school.subjects, subject]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((d) => {
      if (categoryFilter !== 'ALL' && d.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.subject.toLowerCase().includes(q) ||
        d.teacherName.toLowerCase().includes(q)
      );
    });
  }, [documents, query, categoryFilter]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFileName(file.name);
    setFileSizeKb(Math.max(1, Math.round(file.size / 1024)));
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    }

    const ext = file.name.split('.').pop()?.toUpperCase();
    if (ext === 'DOCX') {
      setFileType('DOCX');
      try {
        const parsed = await parseDocxFile(file);
        setHtmlPreview(parsed.html);
        setContentText(parsed.text);
      } catch {
        setContentText('File DOCX diunggah.');
      }
    } else if (ext === 'PDF') {
      setFileType('PDF');
      setContentText(`Dokumen PDF: ${file.name} (${Math.round(file.size / 1024)} KB)`);
      setHtmlPreview('');
    } else {
      setFileType('TXT');
      const txt = await file.text();
      setContentText(txt.slice(0, 8000));
    }
  };

  const handleCreateDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const teacher = teachers.find((t) => t.id === currentUser.teacherId);
    onAdd({
      id: generateInternalId('DOC'),
      title: title.trim(),
      category,
      academicYear: school.activeYear,
      semester,
      subject,
      teacherId: currentUser.teacherId ?? currentUser.id,
      teacherName: teacher?.fullName ?? currentUser.fullName,
      fileName: fileName || `${title.trim().replace(/\s+/g, '_')}.docx`,
      fileType,
      fileSizeKb,
      contentText: contentText || `Dokumen ${category} untuk mata pelajaran ${subject}.`,
      htmlPreview: htmlPreview || undefined,
      version: 1,
      updatedAt: new Date().toISOString(),
    });
    setTitle('');
    setContentText('');
    setHtmlPreview('');
    setFileName('');
    setShowAdd(false);
  };

  const handleExportDocx = async (doc: LessonDocument) => {
    await exportWordDocument({
      school,
      title: doc.title,
      subtitle: `${doc.category} · ${doc.subject} · ${doc.teacherName} (${doc.academicYear} ${doc.semester})`,
      paragraphs: doc.contentText.split('\n').filter(Boolean),
      fileName: `${doc.title.replace(/[^a-zA-Z0-9]+/g, '_')}.docx`,
    });
  };

  const handleExportPdf = async (doc: LessonDocument) => {
    await exportOfficialPdf({
      school,
      title: doc.title,
      subtitle: `${doc.category} · ${doc.subject} · Tahun ${doc.academicYear} ${doc.semester}`,
      headers: ['Komponen', 'Keterangan'],
      rows: [
        ['Judul Dokumen', doc.title],
        ['Kategori', doc.category],
        ['Mata Pelajaran', doc.subject],
        ['Guru Penyusun', doc.teacherName],
        ['Isi Ringkas', doc.contentText.slice(0, 500)],
      ],
      fileName: `${doc.title.replace(/[^a-zA-Z0-9]+/g, '_')}.pdf`,
      preparedBy: doc.teacherName,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Pusat Perangkat Pembelajaran (DOCX & PDF)
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Kelola 17 kategori perangkat ajar, upload/preview file Word DOCX, unduh template siap isi, dan ekspor ke DOCX/PDF.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((p) => !p)}
          className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center gap-2 self-start"
        >
          <Plus className="w-4 h-4" />
          <span>Upload / Buat Dokumen</span>
        </button>
      </div>

      {/* Template Downloader */}
      <div className="glass-surface rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1">
          <BookOpen className="w-5 h-5 text-blue-600 shrink-0" />
          <div className="flex-1">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              Download Template Word (.DOCX) Ber-Kop Sekolah
            </p>
            <p className="text-xs text-slate-500">Pilih jenis perangkat untuk mengunduh template siap isi.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Pilih template perangkat pembelajaran"
            value={templateCategory}
            onChange={(e) => setTemplateCategory(e.target.value as LessonDocCategory)}
            className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-xs"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() =>
              downloadLessonDocTemplate({
                category: templateCategory,
                school,
                subject,
                teacherName: currentUser.fullName,
              })
            }
            className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Template DOCX</span>
          </button>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={handleCreateDoc} className="glass-surface rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold">Upload / Tambah Perangkat Pembelajaran</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600/10 text-blue-700 dark:text-blue-300 text-xs font-semibold cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>{fileName ? `File dipilih: ${fileName}` : 'Pilih File DOCX / PDF dari Perangkat'}</span>
                <input type="file" accept=".docx,.pdf,.txt" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
            <div>
              <label htmlFor="doc-title" className="block text-xs font-semibold mb-1">Judul Dokumen *</label>
              <input id="doc-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Contoh: Modul Ajar Matematika Kelas X" className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm" />
            </div>
            <div>
              <label htmlFor="doc-cat" className="block text-xs font-semibold mb-1">Kategori Dokumen</label>
              <select id="doc-cat" value={category} onChange={(e) => setCategory(e.target.value as LessonDocCategory)} className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm">
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="doc-subj" className="block text-xs font-semibold mb-1">Mata Pelajaran</label>
              <select id="doc-subj" value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm">
                {school.subjects.length === 0 ? (
                  <option value="">-- Belum ada mata pelajaran --</option>
                ) : (
                  school.subjects.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label htmlFor="doc-sem" className="block text-xs font-semibold mb-1">Semester</label>
              <select id="doc-sem" value={semester} onChange={(e) => setSemester(e.target.value as SemesterType)} className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm">
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="doc-content" className="block text-xs font-semibold mb-1">Isi / Ringkasan Materi</label>
              <textarea id="doc-content" rows={4} value={contentText} onChange={(e) => setContentText(e.target.value)} placeholder="Isi ringkas tujuan pembelajaran, materi pokok, atau hasil ekstrak file DOCX..." className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-xl border text-sm">Batal</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold">Simpan Dokumen</button>
          </div>
        </form>
      )}

      {/* Search & Grouping */}
      <div className="glass-surface rounded-2xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Cari perangkat pembelajaran"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari judul, mapel, atau nama guru..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm"
          />
        </div>
        <select
          aria-label="Filter kategori perangkat"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | LessonDocCategory)}
          className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm"
        >
          <option value="ALL">Semua Kategori (17)</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label="Kelompokkan dokumen"
          value={groupBy}
          onChange={(e) => setGroupBy(e.target.value as 'none' | 'subject' | 'teacher')}
          className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm"
        >
          <option value="none">Tanpa Pengelompokan</option>
          <option value="subject">Kelompokkan per Mapel</option>
          <option value="teacher">Kelompokkan per Guru</option>
        </select>
      </div>

      {/* Document Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((doc) => (
          <div key={doc.id} className="glass-surface rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                  {doc.category} · {doc.subject}
                </p>
                <span className="font-mono text-xs text-slate-500">{doc.fileType} · {doc.fileSizeKb} KB</span>
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-1">
                {doc.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {doc.teacherName} · {doc.academicYear} ({doc.semester})
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-3 line-clamp-2">
                {doc.contentText}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200/70 dark:border-slate-700/60">
              <button
                type="button"
                onClick={() => setPreviewDoc(doc)}
                className="px-3 py-1.5 rounded-lg bg-blue-600/10 text-blue-700 dark:text-blue-300 text-xs font-semibold flex items-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview</span>
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleExportDocx(doc)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center gap-1"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>DOCX</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportPdf(doc)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                {(currentUser.role === 'admin' || doc.teacherId === currentUser.teacherId || doc.teacherId === currentUser.id) && (
                  <button
                    type="button"
                    onClick={() => onDelete(doc.id)}
                    aria-label={`Hapus dokumen ${doc.title}`}
                    className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Document Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-surface max-w-3xl w-full rounded-3xl p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                  {previewDoc.category} · {previewDoc.subject}
                </p>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  {previewDoc.title}
                </h3>
              </div>
              <button type="button" onClick={() => setPreviewDoc(null)} aria-label="Tutup preview" className="p-1.5 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-200 space-y-3">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-700">
                <img src={school.logoUrl} alt={school.name} className="w-10 h-10 rounded-lg object-cover" />
                <div>
                  <p className="font-bold text-xs">{school.name}</p>
                  <p className="text-xs text-slate-500">{previewDoc.teacherName} · TA {previewDoc.academicYear}</p>
                </div>
              </div>
              {previewDoc.htmlPreview ? (
                <div className="prose prose-sm dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: previewDoc.htmlPreview }} />
              ) : (
                <p className="whitespace-pre-line leading-relaxed">{previewDoc.contentText}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
