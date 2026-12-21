import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Scissors, ShieldCheck, CheckCircle2, AlertCircle, GraduationCap } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { MarksheetSchoolInfo } from './MarksheetTemplates';

export type AdmitCardTemplateId =
  | 'royal-pass'
  | 'oxford-emerald'
  | 'imperial-board'
  | 'modern-indigo'
  | 'horizon-teal'
  | 'ink-saver';

export type AdmitCardDuplexFlip = 'short-edge' | 'long-edge' | 'none';
export type AdmitCardPrintSide = 'both' | 'front' | 'back';

export interface AdmitCardTemplateMeta {
  id: AdmitCardTemplateId;
  name: string;
  tag: string;
  swatch: string;
  accent: string;
  border: string;
  bestFor: string;
}

export const ADMIT_CARD_TEMPLATES: AdmitCardTemplateMeta[] = [
  {
    id: 'royal-pass',
    name: 'Royal Crest',
    tag: 'Navy & Gold Pass',
    swatch: 'from-[#0f2347] via-[#1e3a6d] to-[#b8860b]',
    accent: 'text-amber-800',
    border: 'border-amber-400',
    bestFor: 'Annual & Final Exams'
  },
  {
    id: 'oxford-emerald',
    name: 'Oxford Emerald',
    tag: 'Green & Copper',
    swatch: 'from-emerald-950 via-emerald-700 to-amber-600',
    accent: 'text-emerald-800',
    border: 'border-emerald-400',
    bestFor: 'School Term Exams'
  },
  {
    id: 'imperial-board',
    name: 'Imperial Board',
    tag: 'Crimson Official',
    swatch: 'from-[#7f1d1d] via-[#991b1b] to-[#ca8a04]',
    accent: 'text-red-800',
    border: 'border-red-400',
    bestFor: 'Board & Half-Yearly'
  },
  {
    id: 'modern-indigo',
    name: 'Swiss Indigo',
    tag: 'Clean Rail Layout',
    swatch: 'from-slate-900 via-indigo-700 to-violet-500',
    accent: 'text-indigo-700',
    border: 'border-indigo-400',
    bestFor: 'Modern Academies'
  },
  {
    id: 'horizon-teal',
    name: 'STEM Horizon',
    tag: 'Teal & Sapphire',
    swatch: 'from-teal-700 via-cyan-600 to-blue-800',
    accent: 'text-teal-700',
    border: 'border-cyan-400',
    bestFor: 'Unit Tests & Finals'
  },
  {
    id: 'ink-saver',
    name: 'Ink-Saver Pro',
    tag: 'B&W Laser Print',
    swatch: 'from-slate-900 via-slate-600 to-slate-300',
    accent: 'text-slate-800',
    border: 'border-slate-500',
    bestFor: 'Bulk Photocopy'
  }
];

export interface AdmitScheduleRow {
  id: string;
  date: string;
  day: string;
  subject: string;
  time: string;
  room: string;
}

export const ASSAMESE_DAY_OPTIONS = [
  'সোমবাৰ',
  'মঙলবাৰ',
  'বুধবাৰ',
  'বৃহস্পতিবাৰ',
  'শুক্ৰবাৰ',
  'শনিবাৰ',
  'দেওবাৰ'
];

export const ASSAMESE_SUBJECT_PRESETS = [
  'অসমীয়া',
  'ইংৰাজী',
  'গণিত',
  'সাধাৰণ বিজ্ঞান',
  'সমাজ বিজ্ঞান',
  'হিন্দী',
  'সংস্কৃত',
  'কম্পিউটাৰ বিজ্ঞান',
  'সাধাৰণ জ্ঞান',
  'চিত্ৰাংকন',
  'পদাৰ্থ বিজ্ঞান',
  'ৰসায়ন বিজ্ঞান',
  'জীৱ বিজ্ঞান'
];

export const DEFAULT_ASSAMESE_SCHEDULE: AdmitScheduleRow[] = [
  { id: 'sch-1', date: '10/03/2026', day: 'মঙলবাৰ', subject: 'অসমীয়া', time: '09:00 - 12:00', room: '101' },
  { id: 'sch-2', date: '12/03/2026', day: 'বৃহস্পতিবাৰ', subject: 'ইংৰাজী', time: '09:00 - 12:00', room: '101' },
  { id: 'sch-3', date: '14/03/2026', day: 'শনিবাৰ', subject: 'গণিত', time: '09:00 - 12:00', room: '102' },
  { id: 'sch-4', date: '16/03/2026', day: 'সোমবাৰ', subject: 'সাধাৰণ বিজ্ঞান', time: '09:00 - 12:00', room: '102' },
  { id: 'sch-5', date: '18/03/2026', day: 'বুধবাৰ', subject: 'সমাজ বিজ্ঞান', time: '09:00 - 12:00', room: '103' },
  { id: 'sch-6', date: '20/03/2026', day: 'শুক্ৰবাৰ', subject: 'হিন্দী / ঐচ্ছিক', time: '09:00 - 11:30', room: '103' }
];

export interface AdmitCardFeeSummary {
  status: 'Clear' | 'Due' | 'Overdue' | 'No Record';
  paidAmount: number;
  dueAmount: number;
  txCount: number;
  lastType?: string;
}

export interface AdmitCardStudentData {
  id: string;
  studentId: string;
  name: string;
  fatherName?: string;
  motherName?: string;
  className: string;
  section?: string;
  roll?: string;
  dob?: string;
  photoUrl?: string;
  examName: string;
  fee: AdmitCardFeeSummary;
}

export interface AdmitCardOptions {
  showFeeColumn: boolean;
  showPhoto: boolean;
  showQrCode: boolean;
  showRoomColumn: boolean;
  showInstructions: boolean;
  showSignatures: boolean;
  showWatermark: boolean;
  showCutLine: boolean;
  examFeeNote: string;
  examCenter?: string;
  duplexFlip: AdmitCardDuplexFlip;
  printSide: AdmitCardPrintSide;
}

export const DEFAULT_ADMIT_CARD_OPTIONS: AdmitCardOptions = {
  showFeeColumn: true,
  showPhoto: true,
  showQrCode: true,
  showRoomColumn: true,
  showInstructions: true,
  showSignatures: true,
  showWatermark: true,
  showCutLine: true,
  examFeeNote: 'পৰীক্ষাৰ মাচুল / Exam Fee',
  examCenter: '',
  duplexFlip: 'short-edge',
  printSide: 'both'
};

interface TemplateTheme {
  outerBorder: string;
  innerBorder: string;
  headerBg: string;
  headerText: string;
  headerSub: string;
  titleColor: string;
  accentText: string;
  tableHeadBg: string;
  tableHeadText: string;
  tableBorder: string;
  stripeBg: string;
  feeCardBg: string;
  feeHeaderBg: string;
  feeHeaderText: string;
  watermarkColor: string;
  sigLine: string;
  railBg?: string;
  isMono?: boolean;
  isOrnate?: boolean;
  paperBg?: string;
  qrFg: string;
}

const THEMES: Record<AdmitCardTemplateId, TemplateTheme> = {
  'royal-pass': {
    outerBorder: 'border-[2px] border-[#0f2347]',
    innerBorder: 'border border-[#b8860b]',
    headerBg: 'bg-gradient-to-r from-[#0f2347] via-[#1a3766] to-[#0f2347]',
    headerText: 'text-amber-50',
    headerSub: 'text-amber-200/95',
    titleColor: 'text-[#fde68a]',
    accentText: 'text-[#0f2347]',
    tableHeadBg: 'bg-[#0f2347]',
    tableHeadText: 'text-amber-100',
    tableBorder: 'border-[#cbd5e1]',
    stripeBg: 'bg-[#fdfaf2]',
    feeCardBg: 'bg-[#fffdf6] border-[#c89d28]',
    feeHeaderBg: 'bg-[#9a6f07]',
    feeHeaderText: 'text-white',
    watermarkColor: 'text-[#0f2347]/[0.05]',
    sigLine: 'border-[#0f2347]',
    isOrnate: true,
    qrFg: '#0f2347'
  },
  'oxford-emerald': {
    outerBorder: 'border-[2px] border-emerald-900',
    innerBorder: 'border border-amber-500/80',
    headerBg: 'bg-gradient-to-r from-emerald-950 via-emerald-800 to-emerald-900',
    headerText: 'text-emerald-50',
    headerSub: 'text-emerald-200',
    titleColor: 'text-amber-300',
    accentText: 'text-emerald-900',
    tableHeadBg: 'bg-emerald-900',
    tableHeadText: 'text-emerald-50',
    tableBorder: 'border-emerald-200',
    stripeBg: 'bg-emerald-50/60',
    feeCardBg: 'bg-emerald-50/45 border-emerald-600/70',
    feeHeaderBg: 'bg-amber-700',
    feeHeaderText: 'text-white',
    watermarkColor: 'text-emerald-900/[0.05]',
    sigLine: 'border-emerald-900',
    paperBg: 'bg-[#fcfffd]',
    qrFg: '#064e3b'
  },
  'imperial-board': {
    outerBorder: 'border-[2px] border-[#7f1d1d]',
    innerBorder: 'border border-[#b45309]/80',
    headerBg: 'bg-gradient-to-r from-[#7f1d1d] via-[#991b1b] to-[#7f1d1d]',
    headerText: 'text-[#fff7ed]',
    headerSub: 'text-amber-200',
    titleColor: 'text-[#fde68a]',
    accentText: 'text-[#7f1d1d]',
    tableHeadBg: 'bg-[#7f1d1d]',
    tableHeadText: 'text-[#fef3c7]',
    tableBorder: 'border-[#d6c2a8]',
    stripeBg: 'bg-[#fdf8ef]',
    feeCardBg: 'bg-[#fffaf0] border-[#991b1b]/65',
    feeHeaderBg: 'bg-[#991b1b]',
    feeHeaderText: 'text-[#fef3c7]',
    watermarkColor: 'text-[#7f1d1d]/[0.05]',
    sigLine: 'border-[#7f1d1d]',
    isOrnate: true,
    paperBg: 'bg-[#fffdf8]',
    qrFg: '#7f1d1d'
  },
  'modern-indigo': {
    outerBorder: 'border-[1.5px] border-indigo-400',
    innerBorder: 'border-0',
    headerBg: 'bg-slate-900',
    headerText: 'text-white',
    headerSub: 'text-indigo-200',
    titleColor: 'text-cyan-300',
    accentText: 'text-indigo-950',
    tableHeadBg: 'bg-indigo-800',
    tableHeadText: 'text-white',
    tableBorder: 'border-slate-300',
    stripeBg: 'bg-indigo-50/50',
    feeCardBg: 'bg-indigo-50/40 border-indigo-300',
    feeHeaderBg: 'bg-slate-900',
    feeHeaderText: 'text-cyan-200',
    watermarkColor: 'text-indigo-900/[0.045]',
    sigLine: 'border-slate-900',
    railBg: 'bg-gradient-to-b from-indigo-700 via-violet-600 to-slate-900',
    qrFg: '#1e1b4b'
  },
  'horizon-teal': {
    outerBorder: 'border-[1.5px] border-teal-500',
    innerBorder: 'border-0',
    headerBg: 'bg-gradient-to-r from-teal-700 via-cyan-700 to-blue-800',
    headerText: 'text-white',
    headerSub: 'text-cyan-100',
    titleColor: 'text-yellow-200',
    accentText: 'text-teal-950',
    tableHeadBg: 'bg-teal-800',
    tableHeadText: 'text-white',
    tableBorder: 'border-cyan-200',
    stripeBg: 'bg-cyan-50/50',
    feeCardBg: 'bg-teal-50/45 border-teal-400',
    feeHeaderBg: 'bg-blue-900',
    feeHeaderText: 'text-cyan-100',
    watermarkColor: 'text-teal-900/[0.045]',
    sigLine: 'border-teal-900',
    qrFg: '#134e4a'
  },
  'ink-saver': {
    outerBorder: 'border-[2px] border-black',
    innerBorder: 'border border-black/75',
    headerBg: 'bg-white border-b-2 border-black',
    headerText: 'text-black',
    headerSub: 'text-neutral-800',
    titleColor: 'text-black',
    accentText: 'text-black',
    tableHeadBg: 'bg-neutral-100 border-b border-black',
    tableHeadText: 'text-black',
    tableBorder: 'border-black',
    stripeBg: 'bg-neutral-50',
    feeCardBg: 'bg-white border-black',
    feeHeaderBg: 'bg-neutral-200 border-b border-black',
    feeHeaderText: 'text-black',
    watermarkColor: 'text-black/[0.035]',
    sigLine: 'border-black',
    isMono: true,
    qrFg: '#000000'
  }
};

const TIRO_FONT = "'Tiro Bangla', 'Noto Sans Bengali', Georgia, serif";
const CARD_WIDTH_PX = 538;
const CARD_HEIGHT_PX = 374;

const getInitials = (name: string) =>
  (name || 'S')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();

const formatINR = (amount: number) => `₹${Math.round(amount || 0).toLocaleString('en-IN')}`;

const buildAdmitQrPayload = (student: AdmitCardStudentData, school: MarksheetSchoolInfo) =>
  JSON.stringify({
    s: school.schoolName || 'School',
    id: student.studentId || student.id || '',
    n: student.name || '',
    c: student.section ? `${student.className}-${student.section}` : student.className || '',
    r: student.roll || '',
    e: student.examName || '',
    f: student.fee.status
  });

const getFeeTone = (status: AdmitCardFeeSummary['status'], isMono?: boolean) => {
  if (isMono) {
    return {
      text: 'text-black',
      bg: 'bg-neutral-100 border-black',
      labelAs: status === 'Clear' ? 'পৰিশোধিত' : status === 'No Record' ? 'তথ্য নাই' : 'বাকী'
    };
  }
  if (status === 'Clear') {
    return { text: 'text-emerald-800', bg: 'bg-emerald-50 border-emerald-400', labelAs: 'পৰিশোধিত' };
  }
  if (status === 'Due' || status === 'Overdue') {
    return { text: 'text-rose-800', bg: 'bg-rose-50 border-rose-400', labelAs: 'বাকী' };
  }
  return { text: 'text-slate-700', bg: 'bg-slate-50 border-slate-300', labelAs: 'তথ্য নাই' };
};

interface SingleAdmitCardProps {
  template: AdmitCardTemplateId;
  student: AdmitCardStudentData;
  school: MarksheetSchoolInfo;
  schedule: AdmitScheduleRow[];
  options: AdmitCardOptions;
}

/** FRONT FACE — Exact A6 Quadrant (538×374 px, 4 per A4 Landscape sheet) with Photo, Details, QR Code, Fee Strip & Signatures */
export function SingleAdmitCardFront({
  template,
  student,
  school,
  options
}: Omit<SingleAdmitCardProps, 'schedule'>) {
  const t = THEMES[template] || THEMES['royal-pass'];
  const feeTone = getFeeTone(student.fee.status, t.isMono);
  const qrValue = buildAdmitQrPayload(student, school);

  return (
    <div
      style={{
        fontFamily: TIRO_FONT,
        width: `${CARD_WIDTH_PX}px`,
        height: `${CARD_HEIGHT_PX}px`,
        WebkitFontSmoothing: 'antialiased',
        MozOsxFontSmoothing: 'grayscale',
        textRendering: 'geometricPrecision'
      }}
      className={cn(
        'relative overflow-hidden rounded-[3px] flex flex-col box-border',
        t.paperBg || 'bg-white',
        t.outerBorder
      )}
    >
      {t.railBg && <div className={cn('absolute left-0 top-0 bottom-0 w-1.5 z-10', t.railBg)} />}

      {options.showWatermark && (
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none select-none absolute inset-0 flex items-center justify-center z-0',
            t.watermarkColor
          )}
        >
          {school.logoUrl ? (
            <img
              src={school.logoUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="w-32 h-32 object-contain opacity-[0.06] grayscale"
            />
          ) : (
            <GraduationCap className="w-36 h-36" />
          )}
        </div>
      )}

      <div
        className={cn(
          'relative z-10 flex flex-col h-full m-[3px] overflow-hidden',
          t.innerBorder,
          t.railBg && 'ml-[9px]'
        )}
      >
        {t.isOrnate && (
          <>
            <span className="pointer-events-none absolute top-0.5 left-0.5 w-2 h-2 border-t-2 border-l-2 border-[#c89d28] z-20" />
            <span className="pointer-events-none absolute top-0.5 right-0.5 w-2 h-2 border-t-2 border-r-2 border-[#c89d28] z-20" />
            <span className="pointer-events-none absolute bottom-0.5 left-0.5 w-2 h-2 border-b-2 border-l-2 border-[#c89d28] z-20" />
            <span className="pointer-events-none absolute bottom-0.5 right-0.5 w-2 h-2 border-b-2 border-r-2 border-[#c89d28] z-20" />
          </>
        )}

        {/* Header Band */}
        <div className={cn('px-2.5 py-1.5 flex items-center justify-between gap-2 shrink-0', t.headerBg)}>
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={cn(
                'w-9 h-9 rounded-full shrink-0 overflow-hidden flex items-center justify-center border',
                t.isMono ? 'border-black bg-white' : 'border-white/55 bg-white'
              )}
            >
              {school.logoUrl ? (
                <img
                  src={school.logoUrl}
                  alt={school.schoolName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain p-0.5"
                />
              ) : (
                <GraduationCap className={cn('w-4 h-4', t.accentText)} />
              )}
            </div>
            <div className="min-w-0">
              <div className={cn('text-[12.5px] font-extrabold leading-tight uppercase tracking-wide truncate', t.headerText)}>
                {school.schoolName || 'School Name'}
              </div>
              <div className={cn('text-[8px] leading-tight truncate', t.headerSub)}>
                {[school.address, school.phone].filter(Boolean).join(' · ') || 'Official Examination Authority'}
              </div>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className={cn('text-[10.5px] font-extrabold leading-tight tracking-wide', t.titleColor)}>
              প্ৰৱেশ পত্ৰ · ADMIT CARD
            </div>
            <div className={cn('text-[8px] font-semibold leading-tight mt-0.5 max-w-[165px] truncate', t.headerSub)}>
              {student.examName || 'Examination'}
              {school.sessionLabel ? ` · ${school.sessionLabel}` : ''}
            </div>
          </div>
        </div>

        {/* Main Body */}
        <div className="flex-1 flex flex-col justify-between px-2.5 py-2 gap-1.5 min-h-0">
          {/* Student Details + Photo & QR Side Column */}
          <div className="flex items-stretch gap-2 flex-1 min-h-0">
            {/* Details Box */}
            <div
              className={cn(
                'flex-1 rounded-[2px] border px-2.5 py-2 flex flex-col justify-between text-[10px] leading-snug min-w-0',
                t.isMono ? 'border-black bg-white' : 'border-slate-300/90 bg-slate-50/80'
              )}
            >
              <div className="space-y-1.5">
                <div className="flex items-baseline gap-1.5 border-b border-slate-200/80 pb-1 min-w-0">
                  <span className="text-[9px] font-semibold text-slate-600 shrink-0 w-[86px]">পৰীক্ষাৰ্থী (Name):</span>
                  <span className={cn('text-[11.5px] font-extrabold uppercase truncate', t.accentText)}>
                    {student.name || '-'}
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5 min-w-0">
                  <span className="text-[9px] font-semibold text-slate-600 shrink-0 w-[86px]">পিতাৰ নাম (Father):</span>
                  <span className="font-bold text-slate-900 uppercase truncate">{student.fatherName || '—'}</span>
                </div>
                {student.motherName && student.motherName !== '-' && (
                  <div className="flex items-baseline gap-1.5 min-w-0">
                    <span className="text-[9px] font-semibold text-slate-600 shrink-0 w-[86px]">মাতৃৰ নাম (Mother):</span>
                    <span className="font-bold text-slate-800 uppercase truncate">{student.motherName}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-1 border-t border-slate-200/80">
                  <div className="flex items-baseline gap-1 min-w-0">
                    <span className="text-[8.5px] font-semibold text-slate-600 shrink-0">শ্ৰেণী (Class):</span>
                    <span className="font-extrabold text-slate-950 truncate">
                      {student.className || '-'}
                      {student.section ? ` - ${student.section}` : ''}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1 min-w-0">
                    <span className="text-[8.5px] font-semibold text-slate-600 shrink-0">ক্ৰমিক নং (Roll):</span>
                    <span className="font-mono font-extrabold text-slate-950 tabular-nums truncate">
                      {student.roll || '-'}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1 min-w-0">
                    <span className="text-[8.5px] font-semibold text-slate-600 shrink-0">নামভৰ্তি নং (ID):</span>
                    <span className="font-mono font-bold text-slate-900 truncate">{student.studentId || '-'}</span>
                  </div>
                  <div className="flex items-baseline gap-1 min-w-0">
                    <span className="text-[8.5px] font-semibold text-slate-600 shrink-0">জন্ম তাৰিখ (DOB):</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums truncate">
                      {student.dob || '—'}
                    </span>
                  </div>
                </div>

                {options.examCenter?.trim() && (
                  <div className="flex items-baseline gap-1 pt-1 border-t border-slate-200/80 min-w-0">
                    <span className="text-[8.5px] font-semibold text-slate-600 shrink-0">কেন্দ্ৰ (Center):</span>
                    <span className="font-bold text-slate-900 truncate">{options.examCenter}</span>
                  </div>
                )}
              </div>

              <div className="text-[8px] font-bold text-slate-600 pt-1 border-t border-dashed border-slate-300 flex items-center justify-between gap-1">
                <span>পৰীক্ষাৰ সময়সূচী পাছফালে চাওক (Schedule on Back)</span>
                <span className="font-mono uppercase text-[7.5px] text-slate-500">FRONT</span>
              </div>
            </div>

            {/* Right Rail: Passport Photo + Scannable Vector QR Code */}
            {(options.showPhoto || options.showQrCode) && (
              <div className="w-[82px] shrink-0 flex flex-col justify-between gap-1.5 items-center">
                {options.showPhoto && (
                  <div
                    className={cn(
                      'w-[78px] h-[88px] rounded-[2px] border overflow-hidden flex flex-col items-center justify-center bg-white shrink-0',
                      t.isMono ? 'border-black' : 'border-slate-400'
                    )}
                  >
                    {student.photoUrl ? (
                      <img
                        src={student.photoUrl}
                        alt={student.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-slate-700 p-1 text-center">
                        <span className="text-sm font-black text-slate-900">{getInitials(student.name)}</span>
                        <span className="text-[7px] font-bold uppercase tracking-wider mt-0.5">Photo</span>
                      </div>
                    )}
                  </div>
                )}

                {options.showQrCode && (
                  <div
                    className={cn(
                      'w-[78px] rounded-[2px] border bg-white p-1 flex flex-col items-center justify-center shrink-0',
                      t.isMono ? 'border-black' : 'border-slate-300'
                    )}
                  >
                    <QRCodeSVG
                      value={qrValue}
                      size={66}
                      level="M"
                      fgColor={t.qrFg}
                      bgColor="#ffffff"
                      marginSize={0}
                    />
                    <span className="text-[6px] font-mono font-bold tracking-wider uppercase text-slate-700 mt-0.5 leading-none">
                      SCAN VERIFY
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Mini Fee Status Horizontal Strip */}
          {options.showFeeColumn && (
            <div
              className={cn(
                'rounded-[2px] border px-2 py-1 flex items-center justify-between gap-2 text-[8.5px] shrink-0',
                t.feeCardBg
              )}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span className={cn('font-extrabold whitespace-nowrap', t.accentText)}>মাচুলৰ স্থিতি:</span>
                <span
                  className={cn(
                    'px-1.5 py-[1px] rounded-[2px] border inline-flex items-center gap-0.5 font-extrabold whitespace-nowrap text-[8px]',
                    feeTone.bg,
                    feeTone.text
                  )}
                >
                  {student.fee.status === 'Clear' ? (
                    <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                  ) : student.fee.status === 'Due' || student.fee.status === 'Overdue' ? (
                    <AlertCircle className="w-2.5 h-2.5 shrink-0" />
                  ) : (
                    <ShieldCheck className="w-2.5 h-2.5 shrink-0" />
                  )}
                  {feeTone.labelAs}
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono tabular-nums whitespace-nowrap text-[8px] font-bold">
                <span className="text-slate-700">জমা: {formatINR(student.fee.paidAmount)}</span>
                <span className={!t.isMono && student.fee.dueAmount > 0 ? 'text-rose-700 font-black' : 'text-slate-800'}>
                  বাকী: {formatINR(student.fee.dueAmount)}
                </span>
                <span className="text-slate-600 hidden sm:inline">□ Paid □ Due</span>
              </div>
            </div>
          )}

          {/* 2-Column Signatures Row (NO Controller of Exams) */}
          {options.showSignatures && (
            <div className="grid grid-cols-2 gap-16 pt-3 px-4 items-end shrink-0">
              <div className="text-center">
                <div className={cn('border-t-[1.5px] pt-0.5 text-[8.5px] font-extrabold leading-tight', t.sigLine, t.accentText)}>
                  শ্ৰেণী শিক্ষক (Class Teacher)
                </div>
              </div>
              <div className="text-center relative">
                {school.principalSignatureUrl && (
                  <img
                    src={school.principalSignatureUrl}
                    alt="Principal Signature"
                    referrerPolicy="no-referrer"
                    className="h-5 mx-auto object-contain -mb-0.5"
                  />
                )}
                <div className={cn('border-t-[1.5px] pt-0.5 text-[8.5px] font-extrabold leading-tight', t.sigLine, t.accentText)}>
                  অধ্যক্ষ (Principal)
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** BACK FACE — Exact A6 Quadrant (538×374 px) with Full Assamese Exam Schedule in Tiro Bangla, Instructions, Fee Check & Matching QR */
export function SingleAdmitCardBack({
  template,
  student,
  school,
  schedule,
  options
}: SingleAdmitCardProps) {
  const t = THEMES[template] || THEMES['royal-pass'];
  const maxRows = 9;
  const visibleSchedule = schedule.slice(0, maxRows);
  const feeTone = getFeeTone(student.fee.status, t.isMono);
  const qrValue = buildAdmitQrPayload(student, school);

  return (
    <div
      style={{
        fontFamily: TIRO_FONT,
        width: `${CARD_WIDTH_PX}px`,
        height: `${CARD_HEIGHT_PX}px`,
        WebkitFontSmoothing: 'antialiased',
        MozOsxFontSmoothing: 'grayscale',
        textRendering: 'geometricPrecision'
      }}
      className={cn(
        'relative overflow-hidden rounded-[3px] flex flex-col box-border',
        t.paperBg || 'bg-white',
        t.outerBorder
      )}
    >
      {t.railBg && <div className={cn('absolute left-0 top-0 bottom-0 w-1.5 z-10', t.railBg)} />}

      <div
        className={cn(
          'relative z-10 flex flex-col h-full m-[3px] overflow-hidden',
          t.innerBorder,
          t.railBg && 'ml-[9px]'
        )}
      >
        {t.isOrnate && (
          <>
            <span className="pointer-events-none absolute top-0.5 left-0.5 w-2 h-2 border-t-2 border-l-2 border-[#c89d28] z-20" />
            <span className="pointer-events-none absolute top-0.5 right-0.5 w-2 h-2 border-t-2 border-r-2 border-[#c89d28] z-20" />
            <span className="pointer-events-none absolute bottom-0.5 left-0.5 w-2 h-2 border-b-2 border-l-2 border-[#c89d28] z-20" />
            <span className="pointer-events-none absolute bottom-0.5 right-0.5 w-2 h-2 border-b-2 border-r-2 border-[#c89d28] z-20" />
          </>
        )}

        {/* Compact Back Header Band tying this back face unambiguously to its student */}
        <div className={cn('px-2.5 py-1.5 flex items-center justify-between gap-2 shrink-0', t.headerBg)}>
          <div className="flex items-center gap-1.5 min-w-0">
            <div
              className={cn(
                'w-6 h-6 rounded-full shrink-0 overflow-hidden flex items-center justify-center border',
                t.isMono ? 'border-black bg-white' : 'border-white/55 bg-white'
              )}
            >
              {school.logoUrl ? (
                <img
                  src={school.logoUrl}
                  alt={school.schoolName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain p-0.5"
                />
              ) : (
                <GraduationCap className={cn('w-3.5 h-3.5', t.accentText)} />
              )}
            </div>
            <div className="min-w-0">
              <div className={cn('text-[10.5px] font-extrabold leading-tight truncate', t.titleColor)}>
                পৰীক্ষাৰ সময়সূচী · EXAM SCHEDULE
              </div>
              <div className={cn('text-[7.5px] leading-tight truncate', t.headerSub)}>
                {student.examName || 'Examination'} · {school.schoolName}
              </div>
            </div>
          </div>

          <div className={cn('text-right shrink-0 max-w-[205px]', t.headerText)}>
            <div className="text-[9.5px] font-extrabold uppercase truncate leading-tight">
              {student.name || '-'}
            </div>
            <div className={cn('text-[8px] font-mono tabular-nums truncate leading-tight', t.headerSub)}>
              {student.className}
              {student.section ? `-${student.section}` : ''} · Roll {student.roll || '-'} · {student.studentId || '-'}
            </div>
          </div>
        </div>

        {/* Body: Full Assamese Exam Schedule Table + Instructions + Cashier & Invigilator Strip */}
        <div className="flex-1 flex flex-col justify-between px-2.5 py-2 gap-1.5 min-h-0">
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            <table className={cn('w-full border-collapse border text-[9.5px] leading-tight', t.tableBorder)}>
              <thead>
                <tr className={cn(t.tableHeadBg, t.tableHeadText)}>
                  <th className={cn('py-1 px-1.5 text-left font-bold border w-[78px]', t.tableBorder)}>তাৰিখ</th>
                  <th className={cn('py-1 px-1.5 text-left font-bold border w-[78px]', t.tableBorder)}>বাৰ</th>
                  <th className={cn('py-1 px-1.5 text-left font-bold border', t.tableBorder)}>বিষয়</th>
                  <th className={cn('py-1 px-1.5 text-center font-bold border w-[84px]', t.tableBorder)}>সময়</th>
                  {options.showRoomColumn && (
                    <th className={cn('py-1 px-1 text-center font-bold border w-[42px]', t.tableBorder)}>কোঠা</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {visibleSchedule.length === 0 ? (
                  <tr>
                    <td
                      colSpan={options.showRoomColumn ? 5 : 4}
                      className={cn('py-6 text-center text-slate-600 border', t.tableBorder)}
                    >
                      পৰীক্ষাৰ সময়সূচী সংযোগ কৰা হোৱা নাই
                    </td>
                  </tr>
                ) : (
                  visibleSchedule.map((row, idx) => (
                    <tr key={row.id || idx} className={idx % 2 === 1 ? t.stripeBg : 'bg-white'}>
                      <td className={cn('py-[4px] px-1.5 font-mono font-bold text-slate-900 border whitespace-nowrap tabular-nums text-[9px]', t.tableBorder)}>
                        {row.date || '—'}
                      </td>
                      <td className={cn('py-[4px] px-1.5 text-slate-900 border whitespace-nowrap', t.tableBorder)}>
                        {row.day || '—'}
                      </td>
                      <td className={cn('py-[4px] px-1.5 font-bold text-slate-950 border truncate max-w-[180px]', t.tableBorder)}>
                        {row.subject || '—'}
                      </td>
                      <td className={cn('py-[4px] px-1 text-center font-mono text-slate-900 border whitespace-nowrap tabular-nums text-[8.5px]', t.tableBorder)}>
                        {row.time || '—'}
                      </td>
                      {options.showRoomColumn && (
                        <td className={cn('py-[4px] px-1 text-center font-mono font-bold text-slate-950 border tabular-nums text-[9px]', t.tableBorder)}>
                          {row.room || '—'}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            {schedule.length > maxRows && (
              <div className="text-[7.5px] text-slate-600 mt-0.5 text-right">
                + {schedule.length - maxRows} more subject(s)
              </div>
            )}
          </div>

          {/* Instructions in Assamese (Tiro Bangla) */}
          {options.showInstructions && (
            <div
              className={cn(
                'text-[8px] leading-snug px-2 py-1 rounded-[2px] border shrink-0',
                t.isMono ? 'border-black/70 text-black' : 'border-slate-300 bg-slate-50/80 text-slate-800'
              )}
            >
              <strong className={t.accentText}>নিৰ্দেশনাৱলী: </strong>
              ১) প্ৰৱেশ পত্ৰ অবিহনে পৰীক্ষা গৃহত প্ৰৱেশ নিষিদ্ধ।
              {' '}২) পৰীক্ষা আৰম্ভ হোৱাৰ ৩০ মিনিট আগতে উপস্থিত থাকিব।
              {' '}৩) মোবাইল বা যিকোনো ইলেক্ট্ৰনিক সঁজুলি অনা সম্পূৰ্ণ নিষিদ্ধ।
            </div>
          )}

          {/* Back Bottom Verification Bar: Fee Ledger Check + Tiny Matching QR + Invigilator Sign */}
          <div className="flex items-end justify-between gap-2 pt-0.5 shrink-0">
            <div
              className={cn(
                'flex-1 rounded-[2px] border px-2 py-1 flex items-center justify-between gap-2 text-[8px]',
                t.isMono ? 'border-black bg-white' : 'border-slate-300 bg-slate-50/70'
              )}
            >
              <div className="min-w-0">
                <div className="font-bold text-slate-800 truncate">
                  {options.examFeeNote || 'পৰীক্ষাৰ মাচুল / Exam Fee'}
                </div>
                <div className="flex items-center gap-2 text-[7.5px] text-slate-700 font-semibold">
                  <span className={feeTone.text}>স্থিতি: {feeTone.labelAs}</span>
                  <span>ৰচিদ: {student.fee.txCount}</span>
                </div>
              </div>
              <div className="text-center shrink-0 pt-2">
                <div className={cn('w-20 border-t border-dotted', t.sigLine)} />
                <div className="text-[7px] font-bold text-slate-700 leading-tight mt-0.5">হিচাপৰক্ষক / Cashier</div>
              </div>
            </div>

            {options.showQrCode && (
              <div className={cn('p-0.5 rounded-[2px] border bg-white shrink-0', t.isMono ? 'border-black' : 'border-slate-300')}>
                <QRCodeSVG
                  value={qrValue}
                  size={36}
                  level="L"
                  fgColor={t.qrFg}
                  bgColor="#ffffff"
                  marginSize={0}
                />
              </div>
            )}

            <div className="text-center shrink-0 pt-2 w-[96px]">
              <div className={cn('border-t-[1.5px]', t.sigLine)} />
              <div className={cn('text-[7.5px] font-extrabold leading-tight mt-0.5', t.accentText)}>
                পৰীক্ষকৰ স্বাক্ষৰ
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Legacy compatibility export pointing to Front Face */
export function SingleAdmitCard(props: SingleAdmitCardProps) {
  return <SingleAdmitCardFront {...props} />;
}

interface AdmitCardQuadSheetProps {
  template: AdmitCardTemplateId;
  students: AdmitCardStudentData[]; // Up to 4 students per A4 Landscape sheet
  school: MarksheetSchoolInfo;
  schedule: AdmitScheduleRow[];
  options: AdmitCardOptions;
  side?: 'front' | 'back';
  sheetNumber?: number;
}

/**
 * Exact A4 Landscape 4-Up Sheet (1122 × 794 px, symmetrical 2×2 grid).
 * On `side="back"`, card positions mirror cleanly so duplex printing aligns every
 * student's Assamese Exam Schedule directly behind their own Front Admit Card!
 */
export function AdmitCardQuadSheet({
  template,
  students,
  school,
  schedule,
  options,
  side = 'front',
  sheetNumber
}: AdmitCardQuadSheetProps) {
  // Exact 4 slots: [Top-Left, Top-Right, Bottom-Left, Bottom-Right]
  const rawSlots: (AdmitCardStudentData | undefined)[] = [
    students[0],
    students[1],
    students[2],
    students[3]
  ];

  // Mirror layout on back page for perfect two-sided duplex alignment
  const slots: (AdmitCardStudentData | undefined)[] = (() => {
    if (side === 'front' || options.duplexFlip === 'none') return rawSlots;
    if (options.duplexFlip === 'long-edge') {
      // Top ↔ Bottom flip (rows swap)
      return [rawSlots[2], rawSlots[3], rawSlots[0], rawSlots[1]];
    }
    // Standard landscape 'short-edge' flip (Left ↔ Right columns swap)
    return [rawSlots[1], rawSlots[0], rawSlots[3], rawSlots[2]];
  })();

  const renderSlot = (student: AdmitCardStudentData | undefined) => {
    if (!student) {
      return (
        <div
          style={{ width: `${CARD_WIDTH_PX}px`, height: `${CARD_HEIGHT_PX}px` }}
          className="rounded-[3px] border border-dashed border-slate-200 flex items-center justify-center text-slate-400 text-[11px] font-semibold print:border-transparent"
        >
          <span className="print:hidden">Empty slot</span>
        </div>
      );
    }

    if (side === 'back') {
      return (
        <SingleAdmitCardBack
          template={template}
          student={student}
          school={school}
          schedule={schedule}
          options={options}
        />
      );
    }

    return (
      <SingleAdmitCardFront
        template={template}
        student={student}
        school={school}
        options={options}
      />
    );
  };

  return (
    <div
      style={{ width: '1122px', height: '794px', padding: '14px' }}
      className="relative bg-white box-border overflow-hidden select-none"
    >
      {/* Subtle screen-only sheet label in outer corner */}
      {sheetNumber !== undefined && (
        <div className="print:hidden pointer-events-none absolute top-0.5 left-3 text-[8px] font-mono font-bold uppercase tracking-widest text-slate-400 z-30">
          Sheet {sheetNumber} · {side === 'front' ? 'FRONT (4-UP A4 LANDSCAPE)' : `BACK MIRRORED (${options.duplexFlip.toUpperCase()})`}
        </div>
      )}

      {/* Symmetrical Exact Center Cross Cut Lines (x = 561px, y = 397px) */}
      {options.showCutLine && (
        <>
          <div
            aria-hidden="true"
            style={{ left: '560.5px', top: '8px', bottom: '8px' }}
            className="pointer-events-none absolute border-l border-dashed border-slate-400/90 z-20"
          />
          <div
            aria-hidden="true"
            style={{ top: '396.5px', left: '8px', right: '8px' }}
            className="pointer-events-none absolute border-t border-dashed border-slate-400/90 z-20"
          />
          <Scissors
            aria-hidden="true"
            style={{ left: '554px', top: '390px' }}
            className="pointer-events-none absolute w-3.5 h-3.5 text-slate-500 bg-white rounded-full p-[1px] z-30"
          />
        </>
      )}

      {/* Symmetrical 2×2 Grid: 538 + 18 + 538 = 1094 (+ 28 outer padding = 1122px exact)
          374 + 18 + 374 = 766 (+ 28 outer padding = 794px exact) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `${CARD_WIDTH_PX}px ${CARD_WIDTH_PX}px`,
          gridTemplateRows: `${CARD_HEIGHT_PX}px ${CARD_HEIGHT_PX}px`,
          columnGap: '18px',
          rowGap: '18px'
        }}
      >
        {slots.map((stu, i) => (
          <React.Fragment key={`${side}-${stu?.id || 'empty'}-${i}`}>
            {renderSlot(stu)}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

export default AdmitCardQuadSheet;
