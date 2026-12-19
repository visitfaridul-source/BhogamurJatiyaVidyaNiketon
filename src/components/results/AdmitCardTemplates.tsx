import React from 'react';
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
  showRoomColumn: boolean;
  showInstructions: boolean;
  showSignatures: boolean;
  showWatermark: boolean;
  showCutLine: boolean;
  examFeeNote: string;
  examCenter?: string;
}

export const DEFAULT_ADMIT_CARD_OPTIONS: AdmitCardOptions = {
  showFeeColumn: true,
  showPhoto: true,
  showRoomColumn: true,
  showInstructions: true,
  showSignatures: true,
  showWatermark: true,
  showCutLine: true,
  examFeeNote: 'পৰীক্ষাৰ মাচুল / Exam Fee',
  examCenter: ''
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
}

const THEMES: Record<AdmitCardTemplateId, TemplateTheme> = {
  'royal-pass': {
    outerBorder: 'border-[2.5px] border-[#0f2347]',
    innerBorder: 'border border-[#b8860b]',
    headerBg: 'bg-gradient-to-r from-[#0f2347] via-[#1a3766] to-[#0f2347]',
    headerText: 'text-amber-50',
    headerSub: 'text-amber-200/90',
    titleColor: 'text-[#fde68a]',
    accentText: 'text-[#0f2347]',
    tableHeadBg: 'bg-[#0f2347]',
    tableHeadText: 'text-amber-100',
    tableBorder: 'border-[#cbd5e1]',
    stripeBg: 'bg-[#fdfaf2]',
    feeCardBg: 'bg-[#fffdf6] border-[#c89d28]',
    feeHeaderBg: 'bg-[#9a6f07]',
    feeHeaderText: 'text-white',
    watermarkColor: 'text-[#0f2347]/[0.04]',
    sigLine: 'border-[#0f2347]',
    isOrnate: true
  },
  'oxford-emerald': {
    outerBorder: 'border-2 border-emerald-900',
    innerBorder: 'border border-amber-500/70',
    headerBg: 'bg-gradient-to-r from-emerald-950 via-emerald-800 to-emerald-900',
    headerText: 'text-emerald-50',
    headerSub: 'text-emerald-200',
    titleColor: 'text-amber-300',
    accentText: 'text-emerald-900',
    tableHeadBg: 'bg-emerald-900',
    tableHeadText: 'text-emerald-50',
    tableBorder: 'border-emerald-200',
    stripeBg: 'bg-emerald-50/55',
    feeCardBg: 'bg-emerald-50/40 border-emerald-600/60',
    feeHeaderBg: 'bg-amber-700',
    feeHeaderText: 'text-white',
    watermarkColor: 'text-emerald-900/[0.04]',
    sigLine: 'border-emerald-900',
    paperBg: 'bg-[#fcfffd]'
  },
  'imperial-board': {
    outerBorder: 'border-[2.5px] border-[#7f1d1d]',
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
    feeCardBg: 'bg-[#fffaf0] border-[#991b1b]/60',
    feeHeaderBg: 'bg-[#991b1b]',
    feeHeaderText: 'text-[#fef3c7]',
    watermarkColor: 'text-[#7f1d1d]/[0.045]',
    sigLine: 'border-[#7f1d1d]',
    isOrnate: true,
    paperBg: 'bg-[#fffdf8]'
  },
  'modern-indigo': {
    outerBorder: 'border border-indigo-300',
    innerBorder: 'border-0',
    headerBg: 'bg-slate-900',
    headerText: 'text-white',
    headerSub: 'text-indigo-200',
    titleColor: 'text-cyan-300',
    accentText: 'text-indigo-900',
    tableHeadBg: 'bg-indigo-700',
    tableHeadText: 'text-white',
    tableBorder: 'border-slate-200',
    stripeBg: 'bg-indigo-50/45',
    feeCardBg: 'bg-indigo-50/35 border-indigo-300',
    feeHeaderBg: 'bg-slate-900',
    feeHeaderText: 'text-cyan-200',
    watermarkColor: 'text-indigo-900/[0.04]',
    sigLine: 'border-slate-800',
    railBg: 'bg-gradient-to-b from-indigo-700 via-violet-600 to-slate-900'
  },
  'horizon-teal': {
    outerBorder: 'border border-teal-400',
    innerBorder: 'border-0',
    headerBg: 'bg-gradient-to-r from-teal-700 via-cyan-700 to-blue-800',
    headerText: 'text-white',
    headerSub: 'text-cyan-100',
    titleColor: 'text-yellow-200',
    accentText: 'text-teal-900',
    tableHeadBg: 'bg-gradient-to-r from-teal-700 to-blue-800',
    tableHeadText: 'text-white',
    tableBorder: 'border-cyan-200',
    stripeBg: 'bg-cyan-50/45',
    feeCardBg: 'bg-teal-50/40 border-teal-400',
    feeHeaderBg: 'bg-blue-900',
    feeHeaderText: 'text-cyan-100',
    watermarkColor: 'text-teal-900/[0.04]',
    sigLine: 'border-teal-800'
  },
  'ink-saver': {
    outerBorder: 'border-2 border-black',
    innerBorder: 'border border-black/70',
    headerBg: 'bg-white border-b-2 border-black',
    headerText: 'text-black',
    headerSub: 'text-neutral-700',
    titleColor: 'text-black',
    accentText: 'text-black',
    tableHeadBg: 'bg-neutral-100 border-b border-black',
    tableHeadText: 'text-black',
    tableBorder: 'border-black',
    stripeBg: 'bg-neutral-50',
    feeCardBg: 'bg-white border-black',
    feeHeaderBg: 'bg-neutral-200 border-b border-black',
    feeHeaderText: 'text-black',
    watermarkColor: 'text-black/[0.03]',
    sigLine: 'border-black',
    isMono: true
  }
};

const getInitials = (name: string) =>
  (name || 'S')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();

const formatINR = (amount: number) => `₹${Math.round(amount || 0).toLocaleString('en-IN')}`;

interface SingleAdmitCardProps {
  template: AdmitCardTemplateId;
  student: AdmitCardStudentData;
  school: MarksheetSchoolInfo;
  schedule: AdmitScheduleRow[];
  options: AdmitCardOptions;
}

export function SingleAdmitCard({
  template,
  student,
  school,
  schedule,
  options
}: SingleAdmitCardProps) {
  const t = THEMES[template] || THEMES['royal-pass'];
  const fontFamily = "'Noto Sans Bengali', ui-sans-serif, system-ui, sans-serif";
  const maxRows = 8;
  const visibleSchedule = schedule.slice(0, maxRows);

  const feeTone = (() => {
    if (t.isMono) return { text: 'text-black', bg: 'bg-neutral-100', labelAs: student.fee.status === 'Clear' ? 'পৰিশোধিত' : student.fee.status === 'No Record' ? 'তথ্য নাই' : 'বাকী' };
    if (student.fee.status === 'Clear') return { text: 'text-emerald-800', bg: 'bg-emerald-50 border-emerald-300', labelAs: 'পৰিশোধিত' };
    if (student.fee.status === 'Due' || student.fee.status === 'Overdue') return { text: 'text-rose-800', bg: 'bg-rose-50 border-rose-300', labelAs: 'বাকী' };
    return { text: 'text-slate-700', bg: 'bg-slate-50 border-slate-300', labelAs: 'তথ্য নাই' };
  })();

  return (
    <div
      style={{ fontFamily, height: '520px' }}
      className={cn(
        'relative w-full overflow-hidden rounded-[3px] flex flex-col',
        t.paperBg || 'bg-white',
        t.outerBorder
      )}
    >
      {/* Left accent rail for Swiss Indigo */}
      {t.railBg && <div className={cn('absolute left-0 top-0 bottom-0 w-2 z-10', t.railBg)} />}

      {/* Subtle watermark */}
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
              className="w-40 h-40 object-contain opacity-[0.06] grayscale"
            />
          ) : (
            <GraduationCap className="w-44 h-44" />
          )}
        </div>
      )}

      {/* Inner frame */}
      <div
        className={cn(
          'relative z-10 flex flex-col h-full m-[4px] overflow-hidden',
          t.innerBorder,
          t.railBg && 'ml-[11px]'
        )}
      >
        {/* Ornate Corner Accents */}
        {t.isOrnate && (
          <>
            <span className="pointer-events-none absolute top-0.5 left-0.5 w-2.5 h-2.5 border-t-2 border-l-2 border-[#c89d28] z-20" />
            <span className="pointer-events-none absolute top-0.5 right-0.5 w-2.5 h-2.5 border-t-2 border-r-2 border-[#c89d28] z-20" />
            <span className="pointer-events-none absolute bottom-0.5 left-0.5 w-2.5 h-2.5 border-b-2 border-l-2 border-[#c89d28] z-20" />
            <span className="pointer-events-none absolute bottom-0.5 right-0.5 w-2.5 h-2.5 border-b-2 border-r-2 border-[#c89d28] z-20" />
          </>
        )}

        {/* Header Band */}
        <div className={cn('px-3 py-2 flex items-center justify-between gap-2 shrink-0', t.headerBg)}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={cn(
                'w-10 h-10 rounded-full shrink-0 overflow-hidden flex items-center justify-center border',
                t.isMono ? 'border-black bg-white' : 'border-white/50 bg-white'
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
                <GraduationCap className={cn('w-5 h-5', t.accentText)} />
              )}
            </div>
            <div className="min-w-0">
              <div className={cn('text-[14px] font-extrabold leading-tight uppercase tracking-wide truncate', t.headerText)}>
                {school.schoolName || 'School Name'}
              </div>
              <div className={cn('text-[9.5px] leading-tight truncate', t.headerSub)}>
                {[school.address, school.phone].filter(Boolean).join(' · ') || 'Official Examination Authority'}
              </div>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className={cn('text-[11px] font-extrabold leading-tight tracking-wide', t.titleColor)}>
              প্ৰৱেশ পত্ৰ · ADMIT CARD
            </div>
            <div className={cn('text-[9.5px] font-semibold leading-tight mt-0.5', t.headerSub)}>
              {student.examName || 'Examination'}
              {school.sessionLabel ? ` · ${school.sessionLabel}` : ''}
            </div>
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 flex flex-col justify-between px-3 py-2 gap-1.5 min-h-0">
          {/* Student Details + Passport Photo */}
          <div className="flex items-stretch gap-2.5 shrink-0">
            <div
              className={cn(
                'flex-1 grid grid-cols-12 gap-x-2 gap-y-1 px-2.5 py-1.5 rounded-[2px] border text-[10.5px] leading-tight',
                t.isMono ? 'border-black bg-white' : 'border-slate-200/90 bg-slate-50/75'
              )}
            >
              <div className="col-span-7 flex items-baseline gap-1 min-w-0">
                <span className="text-[9.5px] font-semibold text-slate-600 shrink-0">পৰীক্ষাৰ্থী (Name):</span>
                <span className={cn('font-extrabold uppercase truncate', t.accentText)}>{student.name || '-'}</span>
              </div>
              <div className="col-span-5 flex items-baseline gap-1 min-w-0">
                <span className="text-[9.5px] font-semibold text-slate-600 shrink-0">ক্ৰমিক নং (Roll):</span>
                <span className="font-mono font-extrabold text-slate-900 tabular-nums truncate">
                  {student.roll || '-'}
                </span>
              </div>

              <div className="col-span-7 flex items-baseline gap-1 min-w-0">
                <span className="text-[9.5px] font-semibold text-slate-600 shrink-0">পিতাৰ নাম (Father):</span>
                <span className="font-bold text-slate-800 uppercase truncate">{student.fatherName || '—'}</span>
              </div>
              <div className="col-span-5 flex items-baseline gap-1 min-w-0">
                <span className="text-[9.5px] font-semibold text-slate-600 shrink-0">শ্ৰেণী (Class):</span>
                <span className="font-bold text-slate-900 truncate">
                  {student.className || '-'}
                  {student.section ? ` - ${student.section}` : ''}
                </span>
              </div>

              <div className="col-span-7 flex items-baseline gap-1 min-w-0">
                <span className="text-[9.5px] font-semibold text-slate-600 shrink-0">নামভৰ্তি নং (Adm):</span>
                <span className="font-mono font-bold text-slate-800 truncate">{student.studentId || '-'}</span>
              </div>
              <div className="col-span-5 flex items-baseline gap-1 min-w-0">
                <span className="text-[9.5px] font-semibold text-slate-600 shrink-0">জন্ম তাৰিখ (DOB):</span>
                <span className="font-mono font-semibold text-slate-800 truncate">{student.dob || '—'}</span>
              </div>

              {options.examCenter?.trim() && (
                <div className="col-span-12 flex items-baseline gap-1 min-w-0 pt-0.5 border-t border-slate-200/70">
                  <span className="text-[9.5px] font-semibold text-slate-600 shrink-0">পৰীক্ষা কেন্দ্ৰ (Center):</span>
                  <span className="font-bold text-slate-900 truncate">{options.examCenter}</span>
                </div>
              )}
            </div>

            {options.showPhoto && (
              <div
                className={cn(
                  'w-[62px] shrink-0 rounded-[2px] border overflow-hidden flex flex-col items-center justify-center bg-white',
                  t.isMono ? 'border-black' : 'border-slate-300'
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
                  <div className="flex flex-col items-center justify-center text-slate-400 p-1 text-center">
                    <span className="text-sm font-black text-slate-600">{getInitials(student.name)}</span>
                    <span className="text-[7.5px] uppercase tracking-wider mt-0.5">Photo</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Main Split: Assamese Exam Schedule + Mini Fee Status Column */}
          <div className="flex-1 flex gap-2 min-h-0 overflow-hidden">
            {/* Exam Schedule Table in Assamese */}
            <div className={cn('flex flex-col min-w-0', options.showFeeColumn ? 'flex-[1_1_71%]' : 'flex-1')}>
              <div className="flex items-center justify-between mb-0.5">
                <span className={cn('text-[10.5px] font-extrabold tracking-tight', t.accentText)}>
                  পৰীক্ষাৰ সময়সূচী (Exam Schedule)
                </span>
                <span className="text-[8.5px] text-slate-500 font-medium">
                  মুঠ বিষয়: {schedule.length}
                </span>
              </div>
              <table className={cn('w-full border-collapse border text-[9.5px] leading-tight', t.tableBorder)}>
                <thead>
                  <tr className={cn(t.tableHeadBg, t.tableHeadText)}>
                    <th className={cn('py-1 px-1.5 text-left font-bold border', t.tableBorder, 'w-[70px]')}>তাৰিখ</th>
                    <th className={cn('py-1 px-1.5 text-left font-bold border', t.tableBorder, 'w-[72px]')}>বাৰ</th>
                    <th className={cn('py-1 px-1.5 text-left font-bold border', t.tableBorder)}>বিষয়</th>
                    <th className={cn('py-1 px-1.5 text-center font-bold border', t.tableBorder, 'w-[76px]')}>সময়</th>
                    {options.showRoomColumn && (
                      <th className={cn('py-1 px-1 text-center font-bold border', t.tableBorder, 'w-[40px]')}>কোঠা</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {visibleSchedule.length === 0 ? (
                    <tr>
                      <td
                        colSpan={options.showRoomColumn ? 5 : 4}
                        className={cn('py-5 text-center text-slate-500 border', t.tableBorder)}
                      >
                        পৰীক্ষাৰ সময়সূচী সংযোগ কৰা হোৱা নাই
                      </td>
                    </tr>
                  ) : (
                    visibleSchedule.map((row, idx) => (
                      <tr key={row.id || idx} className={idx % 2 === 1 ? t.stripeBg : 'bg-white'}>
                        <td className={cn('py-1 px-1.5 font-mono font-semibold text-slate-900 border whitespace-nowrap tabular-nums', t.tableBorder)}>
                          {row.date || '—'}
                        </td>
                        <td className={cn('py-1 px-1.5 text-slate-800 border whitespace-nowrap', t.tableBorder)}>
                          {row.day || '—'}
                        </td>
                        <td className={cn('py-1 px-1.5 font-bold text-slate-900 border truncate max-w-[160px]', t.tableBorder)}>
                          {row.subject || '—'}
                        </td>
                        <td className={cn('py-1 px-1 text-center font-mono text-slate-800 border whitespace-nowrap tabular-nums', t.tableBorder)}>
                          {row.time || '—'}
                        </td>
                        {options.showRoomColumn && (
                          <td className={cn('py-1 px-1 text-center font-mono font-bold text-slate-900 border tabular-nums', t.tableBorder)}>
                            {row.room || '—'}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              {schedule.length > maxRows && (
                <div className="text-[8.5px] text-slate-500 mt-0.5 text-right">
                  + {schedule.length - maxRows} more subject(s)
                </div>
              )}
            </div>

            {/* Mini Fee Status Column */}
            {options.showFeeColumn && (
              <div className={cn('flex-[0_0_27.5%] rounded-[2px] border flex flex-col overflow-hidden', t.feeCardBg)}>
                <div className={cn('px-2 py-1 text-center shrink-0', t.feeHeaderBg, t.feeHeaderText)}>
                  <div className="text-[10px] font-extrabold leading-tight">মাচুলৰ স্থিতি</div>
                  <div className="text-[8px] uppercase tracking-wider opacity-90">Fee Status</div>
                </div>
                <div className="flex-1 p-2 flex flex-col justify-between gap-1.5 text-[9.5px]">
                  <div className="space-y-1.5">
                    {/* Status Indicator */}
                    <div
                      className={cn(
                        'rounded-[2px] border px-1.5 py-1 flex items-center justify-center gap-1 font-extrabold text-[10px]',
                        feeTone.bg,
                        feeTone.text
                      )}
                    >
                      {student.fee.status === 'Clear' ? (
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                      ) : student.fee.status === 'Due' || student.fee.status === 'Overdue' ? (
                        <AlertCircle className="w-3 h-3 shrink-0" />
                      ) : (
                        <ShieldCheck className="w-3 h-3 shrink-0" />
                      )}
                      <span>{feeTone.labelAs}</span>
                      <span className="text-[8.5px] font-bold uppercase opacity-80">
                        ({student.fee.status === 'No Record' ? 'N/A' : student.fee.status})
                      </span>
                    </div>

                    {/* Mini Ledger Rows */}
                    <div className="border-t border-slate-200/90 pt-1 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-slate-600 font-medium">জমা (Paid):</span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatINR(student.fee.paidAmount)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-slate-600 font-medium">বাকী (Due):</span>
                        <span
                          className={cn(
                            'font-mono font-extrabold tabular-nums',
                            !t.isMono && student.fee.dueAmount > 0 ? 'text-rose-700' : 'text-slate-900'
                          )}
                        >
                          {formatINR(student.fee.dueAmount)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-slate-600 font-medium">ৰচিদ (Rec):</span>
                        <span className="font-mono font-semibold text-slate-800 tabular-nums">
                          {student.fee.txCount}
                        </span>
                      </div>
                    </div>

                    {options.examFeeNote && (
                      <div className="text-[8.5px] leading-snug text-slate-600 border-t border-dashed border-slate-300 pt-1">
                        <div className="font-bold text-slate-700 truncate">{options.examFeeNote}</div>
                        <div className="flex items-center gap-2 mt-0.5 text-[8.5px]">
                          <span>□ Paid</span>
                          <span>□ Due</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Mini Accountant Sign */}
                  <div className="pt-3 border-t border-slate-200/70 text-center">
                    <div className={cn('border-b border-dotted mx-2 mb-0.5', t.sigLine)} />
                    <div className="text-[8px] font-bold text-slate-600 leading-tight">
                      হিচাপৰক্ষক / Cashier
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Compact Assamese Instructions */}
          {options.showInstructions && (
            <div
              className={cn(
                'text-[8.5px] leading-snug px-2 py-1 rounded-[2px] border shrink-0',
                t.isMono ? 'border-black/60 text-black' : 'border-slate-200 bg-slate-50/70 text-slate-700'
              )}
            >
              <strong className={t.accentText}>নিৰ্দেশনা: </strong>
              প্ৰৱেশ পত্ৰ অবিহনে পৰীক্ষা গৃহত প্ৰৱেশ নিষিদ্ধ। পৰীক্ষা আৰম্ভ হোৱাৰ ৩০ মিনিট আগতে উপস্থিত থাকিব লাগিব। মোবাইল বা যিকোনো ইলেক্ট্ৰনিক সঁজুলি অনা সম্পূৰ্ণ নিষিদ্ধ।
            </div>
          )}

          {/* Signatures Row */}
          {options.showSignatures && (
            <div className="grid grid-cols-3 gap-6 pt-3 px-2 items-end shrink-0">
              <div className="text-center">
                <div className={cn('border-t pt-0.5 text-[9px] font-bold', t.sigLine, t.accentText)}>
                  শ্ৰেণী শিক্ষক (Class Teacher)
                </div>
              </div>
              <div className="text-center">
                <div className={cn('border-t pt-0.5 text-[9px] font-bold', t.sigLine, t.accentText)}>
                  পৰীক্ষা নিয়ন্ত্ৰক (Controller)
                </div>
              </div>
              <div className="text-center relative">
                {school.principalSignatureUrl && (
                  <img
                    src={school.principalSignatureUrl}
                    alt="Principal Signature"
                    referrerPolicy="no-referrer"
                    className="h-6 mx-auto object-contain -mb-1"
                  />
                )}
                <div className={cn('border-t pt-0.5 text-[9px] font-bold', t.sigLine, t.accentText)}>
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

interface AdmitCardPairSheetProps {
  template: AdmitCardTemplateId;
  students: AdmitCardStudentData[]; // 1 or 2 students per A4 sheet
  school: MarksheetSchoolInfo;
  schedule: AdmitScheduleRow[];
  options: AdmitCardOptions;
}

export default function AdmitCardPairSheet({
  template,
  students,
  school,
  schedule,
  options
}: AdmitCardPairSheetProps) {
  const [first, second] = students;

  return (
    <div
      style={{ width: '794px', height: '1122px' }}
      className="bg-white p-[18px] flex flex-col justify-between box-border overflow-hidden"
    >
      {/* Card 1 (Top Half) */}
      <div className="w-full">
        {first && (
          <SingleAdmitCard
            template={template}
            student={first}
            school={school}
            schedule={schedule}
            options={options}
          />
        )}
      </div>

      {/* Scissor Cut Line between the 2 Admit Cards */}
      <div className="flex items-center gap-2 py-1 text-slate-400 shrink-0">
        {options.showCutLine ? (
          <>
            <Scissors className="w-3.5 h-3.5 shrink-0" />
            <div className="flex-1 border-t border-dashed border-slate-400" />
            <span className="text-[8.5px] font-bold uppercase tracking-widest text-slate-500">
              Cut Here · ইয়াত কাটিব
            </span>
            <div className="flex-1 border-t border-dashed border-slate-400" />
            <Scissors className="w-3.5 h-3.5 shrink-0 rotate-180" />
          </>
        ) : (
          <div className="h-2" />
        )}
      </div>

      {/* Card 2 (Bottom Half) */}
      <div className="w-full">
        {second ? (
          <SingleAdmitCard
            template={template}
            student={second}
            school={school}
            schedule={schedule}
            options={options}
          />
        ) : (
          <div
            style={{ height: '520px' }}
            className="w-full rounded-[3px] border border-dashed border-slate-200 flex items-center justify-center text-slate-300 text-xs font-semibold print:border-transparent"
          >
            <span className="print:hidden">2nd slot empty on this page (odd number of students)</span>
          </div>
        )}
      </div>
    </div>
  );
}
