import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  X,
  Printer,
  Download,
  Users,
  Award,
  SlidersHorizontal,
  Plus,
  Trash2,
  Upload,
  Loader2,
  CheckSquare,
  Square,
  Search,
  ZoomIn,
  ZoomOut,
  Save,
  Check
} from 'lucide-react';
import type { Student } from '@/context/SchoolContext';
import type { Topper, WebsiteSettings } from '@/context/WebsiteContext';
import {
  A4FeeCardFrontSheet,
  A4FeeCardBackSheet,
  FeeCardBackDensity,
  FeeCardConfig,
  FeeCardDuplexFlip,
  FeeCardMonthEntry,
  FeeCardPaidEntry,
  FeeCardSheetItem,
  MONTHS_APR_MAR,
  MONTHS_JAN_DEC,
  getStudentRealPhoto,
  isHslcTopper
} from './AnnualFeeCard';
import { cn, formatSerialRoll } from '@/lib/utils';

type PrintSideMode = 'both' | 'front' | 'back';

const UNIQUE_CLASSES = [
  'Nursery',
  'LKG',
  'UKG',
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12'
];

interface AnnualFeeCardStudioProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  transactions: any[];
  settings: WebsiteSettings;
  updateSettings: (newSettings: Partial<WebsiteSettings>) => Promise<void>;
}

/** Compresses uploaded topper portrait into a lightweight JPEG data URL for fast Firestore sync and crisp circular print */
async function compressImageToDataUrl(file: File, maxSize = 220): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(maxSize / img.width, maxSize / img.height, 1);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function formatShortDate(dateInput?: string): string {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
}

export default function AnnualFeeCardStudio({
  isOpen,
  onClose,
  students,
  transactions,
  settings,
  updateSettings
}: AnnualFeeCardStudioProps) {
  const [sidebarTab, setSidebarTab] = useState<'students' | 'design' | 'toppers'>('students');
  const [selectedClass, setSelectedClass] = useState<string>('ALL');
  const [selectedSection, setSelectedSection] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [blankCardCount, setBlankCardCount] = useState<number>(2);
  const [zoom, setZoom] = useState<number>(0.76);
  const [printSide, setPrintSide] = useState<PrintSideMode>('both');
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const [config, setConfig] = useState<FeeCardConfig>({
    session: '2026-27',
    monthCycle: 'apr-mar',
    defaultTuition: '',
    defaultOtherFee: '',
    sessionFee: '',
    previousBalance: '',
    pageNoPrefix: '',
    pageNoStart: 1,
    theme: 'color',
    autoFillPayments: true,
    showAdmissionCta: true,
    admissionTitle: 'Admission Open',
    admissionSubtitle: 'Session 2026-27 · Nursery to Class XII',
    guardianNote: 'Please pay monthly fees by the 10th of each month and bring this card during every payment.',
    officeTiming: 'Office: 9:00 AM – 2:00 PM',
    duplexFlip: 'long-edge',
    backDensity: 'auto',
    showCutGuides: true,
    showStudentPhoto: true
  });

  // Topper manager state (reads directly from Firestore settings.toppersList)
  const [topperDrafts, setTopperDrafts] = useState<Topper[]>(() => settings.toppersList || []);
  const [selectedCoverTopperIds, setSelectedCoverTopperIds] = useState<string[]>(() => {
    try {
      const saved = window.localStorage.getItem('fee_card_cover_topper_ids');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.filter((id): id is string => typeof id === 'string');
      }
    } catch {
      // Ignore storage access errors
    }
    return (settings.toppersList || []).slice(0, 6).map((t) => t.id);
  });
  const [isSavingToppers, setIsSavingToppers] = useState(false);
  const [toppersSaved, setToppersSaved] = useState(false);
  const [newTopper, setNewTopper] = useState<{
    name: string;
    category: 'HSLC' | 'HS';
    stream: string;
    rank: string;
    percentage: string;
    year: string;
    imageUrl: string;
  }>({
    name: '',
    category: 'HSLC',
    stream: 'HSLC',
    rank: '',
    percentage: '',
    year: '2025',
    imageUrl: ''
  });
  const printAreaRef = useRef<HTMLDivElement | null>(null);

  const persistCoverIds = (ids: string[]) => {
    try {
      window.localStorage.setItem('fee_card_cover_topper_ids', JSON.stringify(ids));
    } catch {
      // Ignore storage access errors
    }
  };

  useEffect(() => {
    if (isOpen) {
      const list = settings.toppersList || [];
      setTopperDrafts(list);
      try {
        const saved = window.localStorage.getItem('fee_card_cover_topper_ids');
        if (!saved && list.length > 0) {
          setSelectedCoverTopperIds(list.slice(0, 6).map((t) => t.id));
        }
      } catch {
        // Ignore storage access errors
      }
    }
  }, [isOpen, settings.toppersList]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const classCounts = useMemo(() => {
    const counts: Record<string, { total: number; photos: number }> = {};
    students.forEach((s) => {
      const cls = s.class || '';
      if (!cls) return;
      if (!counts[cls]) counts[cls] = { total: 0, photos: 0 };
      counts[cls].total += 1;
      if (getStudentRealPhoto(s)) counts[cls].photos += 1;
    });
    return counts;
  }, [students]);

  const availableSections = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (selectedClass !== 'ALL' && s.class !== selectedClass) return;
      if (s.section?.trim()) set.add(s.section.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [students, selectedClass]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...students]
      .filter((s) => {
        if (selectedClass !== 'ALL' && s.class !== selectedClass) return false;
        if (selectedSection !== 'ALL' && (s.section || '').trim() !== selectedSection) return false;
        if (q) {
          const hit =
            (s.name || '').toLowerCase().includes(q) ||
            (s.id || '').toLowerCase().includes(q) ||
            (s.roll || '').toLowerCase().includes(q) ||
            (s.parentName || '').toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.class !== b.class) return (a.class || '').localeCompare(b.class || '', undefined, { numeric: true });
        if (a.section !== b.section) return (a.section || '').localeCompare(b.section || '');
        const ra = parseInt(formatSerialRoll(a.roll), 10) || 9999;
        const rb = parseInt(formatSerialRoll(b.roll), 10) || 9999;
        if (ra !== rb) return ra - rb;
        return (a.name || '').localeCompare(b.name || '');
      });
  }, [students, selectedClass, selectedSection, searchQuery]);

  const selectedSet = useMemo(() => new Set(selectedStudentIds), [selectedStudentIds]);
  const allVisibleSelected =
    filteredStudents.length > 0 && filteredStudents.every((s) => selectedSet.has(s.id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleIds = new Set(filteredStudents.map((s) => s.id));
      setSelectedStudentIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const next = new Set(selectedStudentIds);
      filteredStudents.forEach((s) => next.add(s.id));
      setSelectedStudentIds(Array.from(next));
    }
  };

  const toggleStudent = (id: string) => {
    setSelectedStudentIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const visibleWithPhotoCount = useMemo(
    () => filteredStudents.filter((s) => Boolean(getStudentRealPhoto(s))).length,
    [filteredStudents]
  );

  // One-click Class-Wise generation: selects all visible students of chosen class/section in roll order
  const handleGenerateClassWise = () => {
    if (filteredStudents.length === 0) return;
    setSelectedStudentIds(filteredStudents.map((s) => s.id));
    setBlankCardCount(0);
  };

  const hslcToppers = useMemo(
    () => topperDrafts.filter((t) => isHslcTopper(t)),
    [topperDrafts]
  );
  const hsToppers = useMemo(
    () => topperDrafts.filter((t) => !isHslcTopper(t)),
    [topperDrafts]
  );
  const coverTopperSet = useMemo(() => new Set(selectedCoverTopperIds), [selectedCoverTopperIds]);
  const coverToppers = useMemo(
    () => topperDrafts.filter((t) => coverTopperSet.has(t.id)),
    [topperDrafts, coverTopperSet]
  );

  const toggleCoverTopper = (id: string) => {
    setSelectedCoverTopperIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      persistCoverIds(next);
      return next;
    });
  };

  // Build card items (selected students + blank admission cards) with unique Page No. & Fees Paid entries
  const cardItems: FeeCardSheetItem[] = useMemo(() => {
    const months = config.monthCycle === 'apr-mar' ? MONTHS_APR_MAR : MONTHS_JAN_DEC;
    const parseAmt = (v?: string) => {
      const cleaned = (v || '').replace(/[^0-9.]/g, '');
      if (!cleaned) return null;
      const n = parseFloat(cleaned);
      return Number.isFinite(n) ? n : null;
    };
    const sNum = parseAmt(config.sessionFee);
    const tNum = parseAmt(config.defaultTuition);
    const pNum = parseAmt(config.previousBalance);
    const hasDueTotal = sNum !== null || tNum !== null || pNum !== null;
    const totalDueAmount = hasDueTotal ? (sNum || 0) + (tNum || 0) + (pNum || 0) : 0;

    const startNum = Math.max(1, Math.floor(Number(config.pageNoStart) || 1));
    const prefix = (config.pageNoPrefix || '').trim();
    const formatPageNo = (offset: number) => `${prefix}${String(startNum + offset).padStart(3, '0')}`;

    const studentItems: FeeCardSheetItem[] = students
      .filter((s) => selectedSet.has(s.id))
      .sort((a, b) => {
        if (a.class !== b.class) return (a.class || '').localeCompare(b.class || '', undefined, { numeric: true });
        if (a.section !== b.section) return (a.section || '').localeCompare(b.section || '');
        const ra = parseInt(formatSerialRoll(a.roll), 10) || 9999;
        const rb = parseInt(formatSerialRoll(b.roll), 10) || 9999;
        if (ra !== rb) return ra - rb;
        return (a.name || '').localeCompare(b.name || '');
      })
      .map((student, idx) => {
        const studentPaidTx = config.autoFillPayments
          ? transactions
              .filter(
                (tx) =>
                  tx.status === 'Paid' &&
                  ((tx.studentId && tx.studentId === student.id) ||
                    (!tx.studentId &&
                      String(tx.student || '').trim().toLowerCase() === String(student.name || '').trim().toLowerCase()))
              )
              .sort((a, b) => {
                const ta = new Date(a.date).getTime() || 0;
                const tb = new Date(b.date).getTime() || 0;
                return ta - tb;
              })
          : [];

        let runningBalance = totalDueAmount;
        const paidEntries: FeeCardPaidEntry[] = studentPaidTx.slice(0, 14).map((tx) => {
          const amt = Number(tx.amount) || 0;
          if (hasDueTotal) runningBalance -= amt;
          const modeLabel = String(tx.mode || '').trim();
          const rcptSuffix = String(tx.id || '').slice(-4);
          return {
            date: formatShortDate(tx.date),
            amount: amt > 0 ? Math.round(amt).toLocaleString('en-IN') : '',
            balance: hasDueTotal ? Math.round(Math.max(0, runningBalance)).toLocaleString('en-IN') : '',
            collector: modeLabel ? `${modeLabel}${rcptSuffix ? ` · ${rcptSuffix}` : ''}` : rcptSuffix ? `Rcpt ${rcptSuffix}` : 'Paid'
          };
        });

        const monthEntries: FeeCardMonthEntry[] = months.map((m) => {
          const matched = studentPaidTx.find((tx) => {
            const d = new Date(tx.date);
            return !Number.isNaN(d.getTime()) && d.getMonth() === m.idx;
          });
          if (matched) {
            const amt = Number(matched.amount) || 0;
            return {
              monthLabel: m.full,
              shortLabel: m.short,
              tuition: amt > 0 ? String(amt) : '',
              other: '',
              total: amt > 0 ? String(amt) : '',
              paidDate: formatShortDate(matched.date),
              receiptNo: String(matched.id || '').slice(-6),
              mode: String(matched.mode || '').slice(0, 4),
              isPaid: true
            };
          }
          return {
            monthLabel: m.full,
            shortLabel: m.short,
            tuition: '',
            other: '',
            total: '',
            paidDate: '',
            receiptNo: '',
            mode: '',
            isPaid: false
          };
        });

        return {
          id: `st-${student.id}`,
          isBlank: false,
          pageNo: formatPageNo(idx),
          student,
          monthEntries,
          paidEntries
        };
      });

    const blanks: FeeCardSheetItem[] = Array.from({ length: Math.max(0, Math.min(40, blankCardCount)) }).map((_, i) => ({
      id: `blank-${i}`,
      isBlank: true,
      pageNo: formatPageNo(studentItems.length + i),
      monthEntries: months.map((m) => ({
        monthLabel: m.full,
        shortLabel: m.short
      })),
      paidEntries: []
    }));

    return [...studentItems, ...blanks];
  }, [
    students,
    selectedSet,
    transactions,
    config.monthCycle,
    config.autoFillPayments,
    config.sessionFee,
    config.defaultTuition,
    config.previousBalance,
    config.pageNoPrefix,
    config.pageNoStart,
    blankCardCount
  ]);

  // Paginate strictly 2 cards per A4 Portrait sheet
  const a4Sheets: FeeCardSheetItem[][] = useMemo(() => {
    if (cardItems.length === 0) return [];
    const pages: FeeCardSheetItem[][] = [];
    for (let i = 0; i < cardItems.length; i += 2) {
      pages.push(cardItems.slice(i, i + 2));
    }
    return pages;
  }, [cardItems]);

  // Build printable page sequence respecting Front / Back / Duplex interleaved order
  const printablePages = useMemo(() => {
    const pages: Array<{ key: string; side: 'front' | 'back'; sheetIndex: number; cards: FeeCardSheetItem[] }> = [];
    if (printSide === 'back' && a4Sheets.length === 0) {
      // Allow printing a full economical 2-up Toppers Back Sheet even without selecting students
      pages.push({
        key: 'back-standalone-0',
        side: 'back',
        sheetIndex: 0,
        cards: [
          { id: 'back-dummy-0', isBlank: true, pageNo: '001', monthEntries: [], paidEntries: [] },
          { id: 'back-dummy-1', isBlank: true, pageNo: '002', monthEntries: [], paidEntries: [] }
        ]
      });
      return pages;
    }

    a4Sheets.forEach((cardsOnPage, sheetIndex) => {
      if (printSide === 'both' || printSide === 'front') {
        pages.push({ key: `front-${sheetIndex}`, side: 'front', sheetIndex, cards: cardsOnPage });
      }
      if (printSide === 'both' || printSide === 'back') {
        pages.push({ key: `back-${sheetIndex}`, side: 'back', sheetIndex, cards: cardsOnPage });
      }
    });
    return pages;
  }, [a4Sheets, printSide]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (!printAreaRef.current || printablePages.length === 0) return;
    try {
      setIsExportingPdf(true);
      const sheetNodes = Array.from(
        printAreaRef.current.querySelectorAll('.fee-card-a4-sheet')
      ) as HTMLElement[];
      if (sheetNodes.length === 0) return;

      const [{ toPng }, { jsPDF }] = await Promise.all([
        import('html-to-image'),
        import('jspdf')
      ]);

      const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();

      for (let i = 0; i < sheetNodes.length; i++) {
        const node = sheetNodes[i];
        const prevTransform = node.style.transform;
        node.style.transform = 'none';
        const dataUrl = await toPng(node, {
          quality: 0.98,
          pixelRatio: 2,
          backgroundColor: '#ffffff'
        });
        node.style.transform = prevTransform;

        if (i > 0) pdf.addPage();
        pdf.addImage(dataUrl, 'PNG', 0, 0, pageW, pageH);
      }

      const safeSession = (config.session || '2026-27').replace(/[^a-zA-Z0-9_-]+/g, '_');
      const scope = selectedClass === 'ALL' ? 'Fee_Cards' : `Fee_Cards_${selectedClass.replace(/\s+/g, '_')}`;
      const sideLabel = printSide === 'both' ? 'Duplex' : printSide === 'front' ? 'Front' : 'Back_Toppers';
      pdf.save(`${scope}_${sideLabel}_${safeSession}.pdf`);
    } catch (err) {
      console.error('Failed to export Fee Cards PDF:', err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleTopperImageUpload = async (file: File | undefined, targetId?: string) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      if (targetId) {
        setTopperDrafts((prev) => prev.map((t) => (t.id === targetId ? { ...t, imageUrl: dataUrl } : t)));
      } else {
        setNewTopper((prev) => ({ ...prev, imageUrl: dataUrl }));
      }
    } catch (err) {
      console.error('Failed to process topper image:', err);
    }
  };

  const handleAddTopper = () => {
    if (!newTopper.name.trim() || !newTopper.percentage.trim()) return;
    const item: Topper = {
      id: `t-${Date.now()}`,
      name: newTopper.name.trim(),
      rank: newTopper.rank.trim() || (newTopper.category === 'HSLC' ? 'HSLC Topper' : 'HS Topper'),
      percentage: newTopper.percentage.trim().endsWith('%') ? newTopper.percentage.trim() : `${newTopper.percentage.trim()}%`,
      stream:
        newTopper.category === 'HSLC'
          ? 'HSLC'
          : newTopper.stream.trim() || 'HS Science',
      year: newTopper.year.trim() || '2025',
      imageUrl: newTopper.imageUrl || undefined
    };
    setTopperDrafts((prev) => [item, ...prev]);
    setNewTopper({
      name: '',
      category: newTopper.category,
      stream: newTopper.category === 'HSLC' ? 'HSLC' : 'HS Science',
      rank: '',
      percentage: '',
      year: newTopper.year,
      imageUrl: ''
    });
  };

  const handleDeleteTopper = (id: string) => {
    setTopperDrafts((prev) => prev.filter((t) => t.id !== id));
    setSelectedCoverTopperIds((prev) => {
      const next = prev.filter((x) => x !== id);
      persistCoverIds(next);
      return next;
    });
  };

  const handleSaveToppers = async () => {
    try {
      setIsSavingToppers(true);
      await updateSettings({ toppersList: topperDrafts });
      setToppersSaved(true);
      setTimeout(() => setToppersSaved(false), 2500);
    } catch (err) {
      console.error('Failed to save toppers list:', err);
    } finally {
      setIsSavingToppers(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fee-card-portal-root fixed inset-0 z-[130] bg-slate-900/60 backdrop-blur-[2px] flex flex-col print:bg-white print:backdrop-blur-none"
        >
          {/* Dedicated Print CSS: exact A4 Portrait 2-up, hiding studio UI */}
          <style>{`
            @media print {
              @page { size: A4 portrait; margin: 0; }
              html, body {
                margin: 0 !important;
                padding: 0 !important;
                background: #ffffff !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
                overflow: visible !important;
              }
              body > *:not(.fee-card-portal-root) {
                display: none !important;
              }
              .fee-card-portal-root {
                position: static !important;
                inset: auto !important;
                display: block !important;
                background: #ffffff !important;
              }
              .fee-card-print-hide {
                display: none !important;
              }
              .fee-card-print-canvas {
                display: block !important;
                padding: 0 !important;
                margin: 0 !important;
                overflow: visible !important;
                background: #ffffff !important;
              }
              .fee-card-scale-wrap {
                transform: none !important;
                width: 794px !important;
                height: 1122px !important;
                margin: 0 !important;
                page-break-after: always;
                break-after: page;
              }
              .fee-card-scale-wrap:last-child {
                page-break-after: auto;
                break-after: auto;
              }
            }
          `}</style>

          <div className="flex flex-col h-full w-full bg-slate-100 print:bg-white">
            {/* Top Studio Bar */}
            <div className="fee-card-print-hide h-14 px-4 bg-gradient-to-r from-indigo-950 via-indigo-900 to-blue-900 text-white flex items-center justify-between gap-3 shrink-0 shadow-sm">
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-semibold leading-tight truncate">
                  Annual Fee Card Studio (Front &amp; Back · 2 Cards per A4)
                </h2>
                <p className="text-[11px] text-indigo-200 flex items-center gap-1.5 mt-0.5 tabular-nums">
                  <span>{cardItems.length} cards</span>
                  <span aria-hidden="true">·</span>
                  <span>{printablePages.length} A4 {printablePages.length === 1 ? 'page' : 'pages'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{hslcToppers.length} HSLC / {hsToppers.length} HS Toppers</span>
                  <span aria-hidden="true">·</span>
                  <span>{coverToppers.length} Cover</span>
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Duplex Print Side Selector */}
                <div className="hidden sm:flex items-center bg-white/10 border border-white/15 rounded-lg p-0.5 h-8 gap-0.5">
                  {([
                    { id: 'both', label: 'Front + Back' },
                    { id: 'front', label: 'Front Only' },
                    { id: 'back', label: 'Back Only' }
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPrintSide(opt.id)}
                      className={cn(
                        'h-7 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap',
                        printSide === opt.id
                          ? 'bg-amber-400 text-indigo-950 shadow-xs'
                          : 'text-indigo-100 hover:bg-white/10'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Zoom Controls */}
                <div className="hidden md:flex items-center gap-1 bg-white/10 border border-white/15 rounded-lg px-1.5 h-8">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))))}
                    className="w-6 h-6 flex items-center justify-center rounded hover:bg-white/15 cursor-pointer"
                    title="Zoom out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-mono w-10 text-center tabular-nums">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(1.1, Number((z + 0.1).toFixed(2))))}
                    className="w-6 h-6 flex items-center justify-center rounded hover:bg-white/15 cursor-pointer"
                    title="Zoom in"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={isExportingPdf || printablePages.length === 0}
                  className="h-8 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {isExportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{isExportingPdf ? 'Building PDF...' : 'Download PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrint}
                  disabled={printablePages.length === 0}
                  className="h-8 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print A4</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                  aria-label="Close Fee Card Studio"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body Split: Left Controls Sidebar + Right Live A4 Preview */}
            <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden print:block print:overflow-visible">
              {/* Left Sidebar */}
              <aside className="fee-card-print-hide w-full lg:w-[340px] bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col shrink-0 max-h-[42vh] lg:max-h-none">
                {/* 3 Sidebar Mode Tabs */}
                <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 p-1 gap-1 shrink-0">
                  {[
                    { id: 'students' as const, label: 'Students', icon: Users },
                    { id: 'design' as const, label: 'Card Setup', icon: SlidersHorizontal },
                    { id: 'toppers' as const, label: 'Toppers', icon: Award }
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = sidebarTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSidebarTab(tab.id)}
                        className={cn(
                          'h-8 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                          active
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'text-slate-600 hover:bg-white hover:text-indigo-700'
                        )}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Tab 1: Student Selection & Blank Cards */}
                {sidebarTab === 'students' && (
                  <div className="flex-1 flex flex-col min-h-0">
                    <div className="p-3 border-b border-slate-100 space-y-2 shrink-0">
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={selectedClass}
                          onChange={(e) => {
                            setSelectedClass(e.target.value);
                            setSelectedSection('ALL');
                          }}
                          className="h-8 px-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-800 bg-white focus:outline-none focus:border-indigo-500 cursor-pointer"
                        >
                          <option value="ALL">All Classes ({students.length})</option>
                          {UNIQUE_CLASSES.map((c) => {
                            const cnt = classCounts[c]?.total || 0;
                            return (
                              <option key={c} value={c}>
                                {c}{cnt > 0 ? ` (${cnt})` : ''}
                              </option>
                            );
                          })}
                        </select>
                        <select
                          value={selectedSection}
                          onChange={(e) => setSelectedSection(e.target.value)}
                          className="h-8 px-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-800 bg-white focus:outline-none focus:border-indigo-500 cursor-pointer"
                        >
                          <option value="ALL">All Sections</option>
                          {availableSections.map((sec) => (
                            <option key={sec} value={sec}>
                              Sec {sec}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* One-Click Class-Wise Fee Card Generation */}
                      <button
                        type="button"
                        onClick={handleGenerateClassWise}
                        disabled={filteredStudents.length === 0}
                        className="w-full h-8 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>
                          {selectedClass === 'ALL'
                            ? `Generate All (${filteredStudents.length})`
                            : `Generate ${selectedClass}${selectedSection !== 'ALL' ? `-${selectedSection}` : ''} (${filteredStudents.length})`}
                        </span>
                      </button>

                      <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5 tabular-nums">
                        <span>{visibleWithPhotoCount} of {filteredStudents.length} with photo</span>
                        <span>Sorted by roll no.</span>
                      </div>

                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search name, roll, or adm no..."
                          className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-indigo-500"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={toggleSelectAllVisible}
                          className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {allVisibleSelected ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                          <span>{allVisibleSelected ? 'Deselect visible' : `Select visible (${filteredStudents.length})`}</span>
                        </button>
                        {selectedStudentIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedStudentIds([])}
                            className="text-[11px] font-medium text-rose-600 hover:underline cursor-pointer"
                          >
                            Clear ({selectedStudentIds.length})
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                      {filteredStudents.map((st) => {
                        const checked = selectedSet.has(st.id);
                        const realPhoto = getStudentRealPhoto(st);
                        return (
                          <label
                            key={st.id}
                            className={cn(
                              'px-3 py-1.5 flex items-center gap-2 cursor-pointer transition-colors',
                              checked ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleStudent(st.id)}
                              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
                            />
                            <div className="w-7 h-8 rounded-[4px] overflow-hidden border border-slate-300 bg-slate-100 flex items-center justify-center shrink-0">
                              {realPhoto ? (
                                <img src={realPhoto} alt={st.name} className="w-full h-full object-cover object-top" />
                              ) : (
                                <span className="text-[8px] font-bold text-slate-400">
                                  {(st.name || 'S').slice(0, 2).toUpperCase()}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-slate-900 truncate">{st.name}</div>
                              <div className="text-[11px] text-slate-500 flex items-center gap-1 tabular-nums">
                                <span>{st.class}{st.section ? `-${st.section}` : ''}</span>
                                {formatSerialRoll(st.roll) && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>Roll {formatSerialRoll(st.roll)}</span>
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <span className="font-mono truncate">{st.id}</span>
                              </div>
                            </div>
                          </label>
                        );
                      })}
                      {filteredStudents.length === 0 && (
                        <div className="p-6 text-center text-xs text-slate-400">
                          No students match this filter. You can still print blank fee cards below.
                        </div>
                      )}
                    </div>

                    {/* Blank Cards Counter for New Admissions */}
                    <div className="p-3 bg-amber-50/70 border-t border-amber-200 flex items-center justify-between gap-2 shrink-0">
                      <div>
                        <div className="text-xs font-semibold text-amber-950">Blank Fee Cards</div>
                        <div className="text-[10px] text-amber-800/80">For new admissions / walk-ins</div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setBlankCardCount((n) => Math.max(0, n - 1))}
                          className="w-7 h-7 rounded-md bg-white border border-amber-300 text-amber-900 font-bold text-sm cursor-pointer hover:bg-amber-100"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={40}
                          value={blankCardCount}
                          onChange={(e) => setBlankCardCount(Math.max(0, Math.min(40, Number(e.target.value) || 0)))}
                          className="w-11 h-7 text-center font-mono text-xs font-bold rounded-md border border-amber-300 bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setBlankCardCount((n) => Math.min(40, n + 1))}
                          className="w-7 h-7 rounded-md bg-white border border-amber-300 text-amber-900 font-bold text-sm cursor-pointer hover:bg-amber-100"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab 2: Card Setup */}
                {sidebarTab === 'design' && (
                  <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
                    <div>
                      <span className="block text-xs font-semibold text-slate-700 mb-1.5">Print Style</span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfig((c) => ({ ...c, theme: 'color' }))}
                          className={cn(
                            'h-8 rounded-lg border text-xs font-semibold cursor-pointer transition-colors',
                            config.theme === 'color'
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-indigo-50'
                          )}
                        >
                          Full Color
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfig((c) => ({ ...c, theme: 'inksaver' }))}
                          className={cn(
                            'h-8 rounded-lg border text-xs font-semibold cursor-pointer transition-colors',
                            config.theme === 'inksaver'
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          )}
                        >
                          Ink-Saver B&amp;W
                        </button>
                      </div>
                    </div>

                    {/* Duplex Print Alignment & Back Photo Grid Controls */}
                    <div className="p-2.5 rounded-lg bg-indigo-50/70 border border-indigo-200 space-y-2.5">
                      <div>
                        <span className="block text-xs font-semibold text-indigo-950 mb-1">Print Side (Duplex)</span>
                        <div className="grid grid-cols-3 gap-1">
                          {([
                            { id: 'both', label: 'Both' },
                            { id: 'front', label: 'Front' },
                            { id: 'back', label: 'Back' }
                          ] as const).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setPrintSide(opt.id)}
                              className={cn(
                                'h-7 rounded-md border text-[11px] font-semibold cursor-pointer transition-colors',
                                printSide === opt.id
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : 'bg-white border-indigo-200 text-indigo-900 hover:bg-indigo-100'
                              )}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <label className="block">
                        <span className="text-[11px] font-semibold text-indigo-950">Duplex Flip Alignment</span>
                        <select
                          value={config.duplexFlip}
                          onChange={(e) => setConfig((c) => ({ ...c, duplexFlip: e.target.value as FeeCardDuplexFlip }))}
                          className="mt-1 w-full h-8 px-2 rounded-lg border border-indigo-200 text-xs bg-white cursor-pointer"
                        >
                          <option value="long-edge">Long-Edge Flip (Book · Default)</option>
                          <option value="short-edge">Short-Edge Flip (Calendar)</option>
                        </select>
                        <span className="block text-[10px] text-indigo-800/80 mt-0.5 leading-snug">
                          Front &amp; Back share exact equal margins and a 50% center cut line for accurate duplex alignment.
                        </span>
                      </label>

                      <label className="block">
                        <span className="text-[11px] font-semibold text-indigo-950">Back Topper Photo Density</span>
                        <select
                          value={config.backDensity}
                          onChange={(e) => setConfig((c) => ({ ...c, backDensity: e.target.value as FeeCardBackDensity }))}
                          className="mt-1 w-full h-8 px-2 rounded-lg border border-indigo-200 text-xs bg-white cursor-pointer"
                        >
                          <option value="auto">Auto (5 photos / row · Best Fit)</option>
                          <option value="dense">Ultra-Dense (6 photos / row)</option>
                          <option value="balanced">Balanced (5 photos / row)</option>
                          <option value="showcase">Showcase (3 large / row)</option>
                        </select>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={config.showCutGuides}
                          onChange={(e) => setConfig((c) => ({ ...c, showCutGuides: e.target.checked }))}
                          className="rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="text-[11px] font-medium text-indigo-950">
                          Show cut line &amp; alignment ticks
                        </span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={config.showStudentPhoto}
                          onChange={(e) => setConfig((c) => ({ ...c, showStudentPhoto: e.target.checked }))}
                          className="rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="text-[11px] font-medium text-indigo-950">
                          Show student photo on front card
                        </span>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-xs font-medium text-slate-700">Session</span>
                        <input
                          type="text"
                          value={config.session}
                          onChange={(e) => setConfig((c) => ({ ...c, session: e.target.value }))}
                          className="mt-1 w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs font-mono"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-medium text-slate-700">Month Cycle</span>
                        <select
                          value={config.monthCycle}
                          onChange={(e) => setConfig((c) => ({ ...c, monthCycle: e.target.value as 'apr-mar' | 'jan-dec' }))}
                          className="mt-1 w-full h-8 px-2 rounded-lg border border-slate-200 text-xs bg-white cursor-pointer"
                        >
                          <option value="apr-mar">Apr – Mar</option>
                          <option value="jan-dec">Jan – Dec</option>
                        </select>
                      </label>
                    </div>

                    {/* Fee Due Table Defaults (Left Column) */}
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                      <span className="block text-xs font-semibold text-slate-800">
                        Fee Due for {config.session || '2026-27'} (optional)
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        <label className="block">
                          <span className="text-[10px] font-medium text-slate-600">Session Fee</span>
                          <input
                            type="text"
                            placeholder="Blank"
                            value={config.sessionFee}
                            onChange={(e) => setConfig((c) => ({ ...c, sessionFee: e.target.value }))}
                            className="mt-0.5 w-full h-7 px-2 rounded-md border border-slate-200 bg-white text-xs font-mono"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[10px] font-medium text-slate-600">Tuition Fee</span>
                          <input
                            type="text"
                            placeholder="Blank"
                            value={config.defaultTuition}
                            onChange={(e) => setConfig((c) => ({ ...c, defaultTuition: e.target.value }))}
                            className="mt-0.5 w-full h-7 px-2 rounded-md border border-slate-200 bg-white text-xs font-mono"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[10px] font-medium text-slate-600">Prev Balance</span>
                          <input
                            type="text"
                            placeholder="Blank"
                            value={config.previousBalance}
                            onChange={(e) => setConfig((c) => ({ ...c, previousBalance: e.target.value }))}
                            className="mt-0.5 w-full h-7 px-2 rounded-md border border-slate-200 bg-white text-xs font-mono"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-200">
                        <label className="block">
                          <span className="text-[10px] font-medium text-slate-600">Page No. Prefix</span>
                          <input
                            type="text"
                            placeholder="e.g. FC-"
                            value={config.pageNoPrefix}
                            onChange={(e) => setConfig((c) => ({ ...c, pageNoPrefix: e.target.value }))}
                            className="mt-0.5 w-full h-7 px-2 rounded-md border border-slate-200 bg-white text-xs font-mono"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[10px] font-medium text-slate-600">Start Page No.</span>
                          <input
                            type="number"
                            min={1}
                            value={config.pageNoStart}
                            onChange={(e) => setConfig((c) => ({ ...c, pageNoStart: Math.max(1, Number(e.target.value) || 1) }))}
                            className="mt-0.5 w-full h-7 px-2 rounded-md border border-slate-200 bg-white text-xs font-mono"
                          />
                        </label>
                      </div>
                    </div>

                    <label className="flex items-start gap-2 cursor-pointer select-none pt-1">
                      <input
                        type="checkbox"
                        checked={config.autoFillPayments}
                        onChange={(e) => setConfig((c) => ({ ...c, autoFillPayments: e.target.checked }))}
                        className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="text-xs text-slate-700">
                        <strong className="block font-semibold text-slate-900">Auto-fill Paid Fees</strong>
                        <span className="text-[11px] text-slate-500">Fill months that already have paid receipts</span>
                      </span>
                    </label>

                    <label className="flex items-start gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={config.showAdmissionCta}
                        onChange={(e) => setConfig((c) => ({ ...c, showAdmissionCta: e.target.checked }))}
                        className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="text-xs text-slate-700">
                        <strong className="block font-semibold text-slate-900">Show Admission Open Banner</strong>
                        <span className="text-[11px] text-slate-500">Promote new admissions below toppers</span>
                      </span>
                    </label>

                    {config.showAdmissionCta && (
                      <div className="space-y-2 border-t border-slate-100 pt-3">
                        <label className="block">
                          <span className="text-xs font-medium text-slate-700">Admission Headline</span>
                          <input
                            type="text"
                            value={config.admissionTitle}
                            onChange={(e) => setConfig((c) => ({ ...c, admissionTitle: e.target.value }))}
                            className="mt-1 w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs"
                          />
                        </label>
                        <label className="block">
                          <span className="text-xs font-medium text-slate-700">Admission Subtitle</span>
                          <input
                            type="text"
                            value={config.admissionSubtitle}
                            onChange={(e) => setConfig((c) => ({ ...c, admissionSubtitle: e.target.value }))}
                            className="mt-1 w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs"
                          />
                        </label>
                      </div>
                    )}

                    <div className="space-y-2 border-t border-slate-100 pt-3">
                      <label className="block">
                        <span className="text-xs font-medium text-slate-700">Guardian Note</span>
                        <textarea
                          rows={2}
                          value={config.guardianNote}
                          onChange={(e) => setConfig((c) => ({ ...c, guardianNote: e.target.value }))}
                          className="mt-1 w-full p-2 rounded-lg border border-slate-200 text-xs resize-none"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-medium text-slate-700">Office Timing</span>
                        <input
                          type="text"
                          value={config.officeTiming}
                          onChange={(e) => setConfig((c) => ({ ...c, officeTiming: e.target.value }))}
                          className="mt-1 w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {/* Tab 3: Manage HSLC & HS Toppers */}
                {sidebarTab === 'toppers' && (
                  <div className="flex-1 flex flex-col min-h-0">
                    <div className="p-3 border-b border-slate-200 bg-slate-50/70 space-y-2 shrink-0">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-900">Add HSLC / HS Topper</span>
                        {toppersSaved && (
                          <span className="text-[11px] font-medium text-emerald-700 inline-flex items-center gap-1">
                            <Check className="w-3 h-3" /> Saved
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={newTopper.category}
                          onChange={(e) => {
                            const cat = e.target.value as 'HSLC' | 'HS';
                            setNewTopper((prev) => ({
                              ...prev,
                              category: cat,
                              stream: cat === 'HSLC' ? 'HSLC' : 'HS Science'
                            }));
                          }}
                          className="h-8 px-2 rounded-lg border border-slate-200 text-xs bg-white font-medium"
                        >
                          <option value="HSLC">HSLC (Class X)</option>
                          <option value="HS">HS (Class XII)</option>
                        </select>
                        <input
                          type="text"
                          placeholder="Year (e.g. 2025)"
                          value={newTopper.year}
                          onChange={(e) => setNewTopper((p) => ({ ...p, year: e.target.value }))}
                          className="h-8 px-2 rounded-lg border border-slate-200 text-xs font-mono bg-white"
                        />
                      </div>

                      <input
                        type="text"
                        placeholder="Topper Full Name"
                        value={newTopper.name}
                        onChange={(e) => setNewTopper((p) => ({ ...p, name: e.target.value }))}
                        className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs bg-white"
                      />

                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          placeholder="Percentage (e.g. 97.5%)"
                          value={newTopper.percentage}
                          onChange={(e) => setNewTopper((p) => ({ ...p, percentage: e.target.value }))}
                          className="h-8 px-2 rounded-lg border border-slate-200 text-xs font-mono bg-white"
                        />
                        <input
                          type="text"
                          placeholder="Rank / Distinction"
                          value={newTopper.rank}
                          onChange={(e) => setNewTopper((p) => ({ ...p, rank: e.target.value }))}
                          className="h-8 px-2 rounded-lg border border-slate-200 text-xs bg-white"
                        />
                      </div>

                      {newTopper.category === 'HS' && (
                        <select
                          value={newTopper.stream}
                          onChange={(e) => setNewTopper((p) => ({ ...p, stream: e.target.value }))}
                          className="w-full h-8 px-2 rounded-lg border border-slate-200 text-xs bg-white"
                        >
                          <option value="Science (HS)">HS Science</option>
                          <option value="Arts (HS)">HS Arts</option>
                          <option value="Commerce (HS)">HS Commerce</option>
                        </select>
                      )}

                      <div className="flex items-center gap-2">
                        <label className="flex-1 h-8 px-2.5 rounded-lg border border-dashed border-indigo-300 bg-white hover:bg-indigo-50 text-indigo-700 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>{newTopper.imageUrl ? 'Photo Added' : 'Upload Photo'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => handleTopperImageUpload(e.target.files?.[0])}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={handleAddTopper}
                          disabled={!newTopper.name.trim() || !newTopper.percentage.trim()}
                          className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
                      <div className="p-2 rounded-lg bg-amber-50/80 border border-amber-200 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-amber-950">
                            Cover Toppers: {coverToppers.length} selected
                          </span>
                          <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                            <button
                              type="button"
                              onClick={() => {
                                const next = topperDrafts.slice(0, 6).map((t) => t.id);
                                setSelectedCoverTopperIds(next);
                                persistCoverIds(next);
                              }}
                              className="text-indigo-700 hover:underline cursor-pointer"
                            >
                              Top 6
                            </button>
                            <span className="text-slate-300">|</span>
                            <button
                              type="button"
                              onClick={() => {
                                const next = topperDrafts.map((t) => t.id);
                                setSelectedCoverTopperIds(next);
                                persistCoverIds(next);
                              }}
                              className="text-indigo-700 hover:underline cursor-pointer"
                            >
                              All
                            </button>
                            <span className="text-slate-300">|</span>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCoverTopperIds([]);
                                persistCoverIds([]);
                              }}
                              className="text-rose-600 hover:underline cursor-pointer"
                            >
                              Clear
                            </button>
                          </div>
                        </div>
                        <p className="text-[10px] text-amber-900/80 leading-snug">
                          Checked toppers appear on the back <strong>right cover column</strong> (Fees Card). All {topperDrafts.length} toppers show on the <strong>left column</strong> (HSLC: {hslcToppers.length} · HS: {hsToppers.length}).
                        </p>
                      </div>
                      {topperDrafts.map((t) => {
                        const isX = isHslcTopper(t);
                        const isCoverSelected = coverTopperSet.has(t.id);
                        return (
                          <div
                            key={t.id}
                            className={cn(
                              'p-2 rounded-lg border flex items-center gap-2 transition-colors',
                              isCoverSelected
                                ? 'border-amber-400 bg-amber-50/40'
                                : 'border-slate-200 bg-white'
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={isCoverSelected}
                              onChange={() => toggleCoverTopper(t.id)}
                              title="Show on Back Right Cover Column"
                              aria-label={`Select ${t.name} for fee card cover`}
                              className="rounded border-slate-300 text-amber-600 focus:ring-amber-500 shrink-0 cursor-pointer"
                            />
                            <label className="w-9 h-9 rounded-full overflow-hidden border border-slate-300 bg-slate-100 flex items-center justify-center shrink-0 cursor-pointer relative group" title="Click to upload photo">
                              {t.imageUrl ? (
                                <img src={t.imageUrl} alt={t.name} className="w-full h-full object-cover object-top" />
                              ) : (
                                <Upload className="w-3.5 h-3.5 text-slate-400" />
                              )}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => handleTopperImageUpload(e.target.files?.[0], t.id)}
                              />
                            </label>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-slate-900 truncate flex items-center gap-1">
                                <span className="truncate">{t.name}</span>
                              </div>
                              <div className="text-[11px] text-slate-500 flex items-center gap-1 tabular-nums">
                                <span className={cn('font-semibold', isX ? 'text-indigo-700' : 'text-amber-700')}>
                                  {isX ? 'HSLC' : 'HS'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono font-bold text-slate-800">{t.percentage}</span>
                                <span aria-hidden="true">·</span>
                                <span>{t.year}</span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteTopper(t.id)}
                              className="w-7 h-7 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                              aria-label={`Remove ${t.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    <div className="p-3 border-t border-slate-200 bg-white shrink-0">
                      <button
                        type="button"
                        onClick={handleSaveToppers}
                        disabled={isSavingToppers}
                        className="w-full h-9 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {isSavingToppers ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        <span>{isSavingToppers ? 'Saving...' : 'Save Toppers to School Profile'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </aside>

              {/* Right Live A4 Preview Area */}
              <main
                ref={printAreaRef}
                className="fee-card-print-canvas flex-1 overflow-auto p-6 flex flex-col items-center gap-6 bg-slate-200/70"
              >
                {printablePages.length === 0 ? (
                  <div className="my-auto bg-white rounded-xl border border-slate-300 p-8 text-center max-w-sm">
                    <p className="text-sm font-semibold text-slate-800">No Fee Cards selected</p>
                    <p className="text-xs text-slate-500 mt-1">
                      Select students or add blank cards from the left panel — or switch to <strong>Back Only</strong> to preview the Toppers sheet.
                    </p>
                  </div>
                ) : (
                  printablePages.map((page) => (
                    <div
                      key={page.key}
                      className="fee-card-scale-wrap shrink-0"
                      style={{
                        width: `${794 * zoom}px`,
                        height: `${1122 * zoom}px`
                      }}
                    >
                      <div
                        style={{
                          transform: `scale(${zoom})`,
                          transformOrigin: 'top left',
                          width: '794px',
                          height: '1122px'
                        }}
                      >
                        {page.side === 'front' ? (
                          <A4FeeCardFrontSheet
                            sheetIndex={page.sheetIndex}
                            cards={page.cards}
                            schoolName={settings.schoolName || 'Bhogamur Jatiya Vidya Niketon'}
                            schoolAddress={settings.address || 'Goreswar, Assam'}
                            schoolPhone={settings.phone || ''}
                            logoUrl={settings.logoUrl}
                            principalSignatureUrl={settings.principalSignatureUrl}
                            config={config}
                          />
                        ) : (
                          <A4FeeCardBackSheet
                            sheetIndex={page.sheetIndex}
                            cards={page.cards}
                            schoolName={settings.schoolName || 'Bhogamur Jatiya Vidya Niketon'}
                            schoolAddress={settings.address || 'Goreswar, Assam'}
                            schoolPhone={settings.phone || ''}
                            logoUrl={settings.logoUrl}
                            hslcToppers={hslcToppers}
                            hsToppers={hsToppers}
                            coverToppers={coverToppers}
                            config={config}
                          />
                        )}
                      </div>
                    </div>
                  ))
                )}
              </main>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
