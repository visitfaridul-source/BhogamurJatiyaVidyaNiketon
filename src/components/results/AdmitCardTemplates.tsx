import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Scissors, CheckCircle2, AlertCircle, GraduationCap } from 'lucide-react';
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
  // Front selective fields
  showSchoolSub: boolean;
  showExamSession: boolean;
  showFatherName: boolean;
  showMotherName: boolean;
  showClassRoll: boolean;
  showIdDob: boolean;
  showPhoto: boolean;
  showQrCode: boolean;
  showScheduleOnFront: boolean;
  showFeeColumn: boolean;
  showSignatures: boolean;
  showWatermark: boolean;
  // Back selective fields
  showBackHeaderStudent: boolean;
  showDayColumn: boolean;
  showTimeColumn: boolean;
  showRoomColumn: boolean;
  showInstructions: boolean;
  showBackFeeStrip: boolean;
  showBackQr: boolean;
  showInvigilatorSign: boolean;
  // Sheet / Layout
  showCutLine: boolean;
  customExamName?: string;
  examFeeNote: string;
  examCenter?: string;
  duplexFlip: AdmitCardDuplexFlip;
  printSide: AdmitCardPrintSide;
}

export type AdmitCardToggleKey = keyof Pick<
  AdmitCardOptions,
  | 'showSchoolSub'
  | 'showExamSession'
  | 'showFatherName'
  | 'showMotherName'
  | 'showClassRoll'
  | 'showIdDob'
  | 'showPhoto'
  | 'showQrCode'
  | 'showScheduleOnFront'
  | 'showFeeColumn'
  | 'showSignatures'
  | 'showWatermark'
  | 'showBackHeaderStudent'
  | 'showDayColumn'
  | 'showTimeColumn'
  | 'showRoomColumn'
  | 'showInstructions'
  | 'showBackFeeStrip'
  | 'showBackQr'
  | 'showInvigilatorSign'
  | 'showCutLine'
>;

export const DEFAULT_ADMIT_CARD_OPTIONS: AdmitCardOptions = {
  showSchoolSub: true,
  showExamSession: true,
  showFatherName: true,
  showMotherName: true,
  showClassRoll: true,
  showIdDob: true,
  showPhoto: true,
  showQrCode: true,
  showScheduleOnFront: true,
  showFeeColumn: true,
  showSignatures: true,
  showWatermark: true,
  showBackHeaderStudent: true,
  showDayColumn: true,
  showTimeColumn: true,
  showRoomColumn: true,
  showInstructions: true,
  showBackFeeStrip: true,
  showBackQr: true,
  showInvigilatorSign: true,
  showCutLine: true,
  customExamName: '',
  examFeeNote: 'পৰীক্ষাৰ মাচুল / Exam Fee',
  examCenter: '',
  duplexFlip: 'short-edge',
  printSide: 'front'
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
    headerBg: 'bg-gradient-to-b from-[#f9fbff] to-[#eef2f8] border-b-2 border-[#0f2347]',
    headerText: 'text-[#0f2347]',
    headerSub: 'text-slate-700',
    titleColor: 'text-[#785305]',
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
    headerBg: 'bg-gradient-to-b from-[#f6fcf9] to-[#e6f3ec] border-b-2 border-emerald-900',
    headerText: 'text-emerald-950',
    headerSub: 'text-slate-700',
    titleColor: 'text-emerald-900',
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
    headerBg: 'bg-gradient-to-b from-[#fffbf7] to-[#f6eae4] border-b-2 border-[#7f1d1d]',
    headerText: 'text-[#7f1d1d]',
    headerSub: 'text-slate-700',
    titleColor: 'text-[#7f1d1d]',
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
    headerBg: 'bg-gradient-to-b from-[#f9faff] to-[#edeffb] border-b-2 border-indigo-900',
    headerText: 'text-slate-900',
    headerSub: 'text-slate-700',
    titleColor: 'text-indigo-900',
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
    headerBg: 'bg-gradient-to-b from-[#f5fcfc] to-[#e4f3f5] border-b-2 border-teal-900',
    headerText: 'text-teal-950',
    headerSub: 'text-slate-700',
    titleColor: 'text-teal-900',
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

const buildAdmitQrPayload = (
  student: AdmitCardStudentData,
  school: MarksheetSchoolInfo,
  resolvedExamName?: string
) =>
  JSON.stringify({
    s: school.schoolName || 'School',
    id: student.studentId || student.id || '',
    n: student.name || '',
    c: student.section ? `${student.className}-${student.section}` : student.className || '',
    r: student.roll || '',
    e: resolvedExamName || student.examName || '',
    f: student.fee.status
  });

const getFeeTone = (status: AdmitCardFeeSummary['status'], isMono?: boolean) => {
  if (isMono) {
    return {
      text: 'text-black',
      bg: 'bg-neutral-100 border-black',
      labelAs: status === 'Clear' ? 'পৰিশোধিত' : status === 'No Record' ? '' : 'বাকী'
    };
  }
  if (status === 'Clear') {
    return { text: 'text-emerald-800', bg: 'bg-emerald-50 border-emerald-400', labelAs: 'পৰিশোধিত' };
  }
  if (status === 'Due' || status === 'Overdue') {
    return { text: 'text-rose-800', bg: 'bg-rose-50 border-rose-400', labelAs: 'বাকী' };
  }
  return { text: 'text-slate-700', bg: 'bg-slate-50 border-slate-300', labelAs: '' };
};

interface SingleAdmitCardProps {
  template: AdmitCardTemplateId;
  student: AdmitCardStudentData;
  school: MarksheetSchoolInfo;
  schedule: AdmitScheduleRow[];
  options: AdmitCardOptions;
}

/** FRONT FACE — Exact A6 Quadrant (538×374 px, 4 per A4 Landscape sheet) with Photo, Details, Optional Exam Schedule, QR Code, Fee Strip & Signatures */
export function SingleAdmitCardFront({
  template,
  student,
  school,
  schedule = [],
  options
}: Omit<SingleAdmitCardProps, 'schedule'> & { schedule?: AdmitScheduleRow[] }) {
  const t = THEMES[template] || THEMES['royal-pass'];
  const feeTone = getFeeTone(student.fee.status, t.isMono);
  const displayExamName = (options.customExamName || '').trim() || student.examName || '';
  const qrValue = buildAdmitQrPayload(student, school, displayExamName);
  const showSchedule = Boolean(options.showScheduleOnFront);
  const maxFrontRows = 8;
  const visibleFrontSchedule = schedule.slice(0, maxFrontRows);
  const frontColCount =
    2 +
    (options.showDayColumn ? 1 : 0) +
    (options.showTimeColumn ? 1 : 0) +
    (options.showRoomColumn ? 1 : 0);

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
        'relative overflow-hidden rounded-[3px] flex flex-col box-border select-text',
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
          'relative z-10 flex flex-col h-full m-[2px] overflow-hidden',
          t.innerBorder,
          t.railBg && 'ml-[8px]'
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

        {/* Official Symmetrical 3-Zone Header Band: Logo (Left) · School & Admit Title (Center) · Student Photo (Right) */}
        <div
          className={cn(
            'flex items-center justify-between gap-2 shrink-0',
            showSchedule ? 'px-2 py-1' : 'px-2.5 py-1.5',
            t.headerBg
          )}
        >
          {/* Left: Circular School Logo Emblem */}
          <div className={cn('shrink-0 flex items-center justify-center', showSchedule ? 'w-[54px]' : 'w-[64px]')}>
            <div
              className={cn(
                'rounded-full shrink-0 overflow-hidden flex items-center justify-center bg-white border-2 shadow-xs',
                showSchedule ? 'w-[50px] h-[50px]' : 'w-[60px] h-[60px]',
                t.sigLine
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
                <GraduationCap className={cn(showSchedule ? 'w-6 h-6' : 'w-7 h-7', t.accentText)} />
              )}
            </div>
          </div>

          {/* Center: School Branding, Address/Phone, Official Title Ribbon & Exam Session */}
          <div className={cn('flex-1 min-w-0 flex flex-col items-center justify-center text-center', showSchedule ? 'gap-[1.5px]' : 'gap-[3px]')}>
            <div
              className={cn(
                'w-full font-black uppercase tracking-tight leading-[1.1] truncate',
                showSchedule ? 'text-[15.5px]' : 'text-[15px]',
                t.headerText
              )}
            >
              {school.schoolName || 'School Name'}
            </div>

            {options.showSchoolSub && (
              <div
                className={cn(
                  'w-full text-[12px] font-sans font-medium tracking-tight leading-[1.1] truncate',
                  t.headerSub
                )}
              >
                {[school.address, school.phone].filter(Boolean).join(' · ') || 'Examination Authority'}
              </div>
            )}

            {!showSchedule && (
              <div
                className={cn(
                  'rounded-[2px] border-[1.5px] bg-white font-extrabold tracking-widest leading-[1.08] whitespace-nowrap mt-[0.5px] px-3 py-[2px] text-[12.5px] font-sans uppercase',
                  t.sigLine,
                  t.titleColor
                )}
              >
                ADMIT CARD
              </div>
            )}

            {options.showExamSession && (displayExamName || school.sessionLabel) && (
              <div
                className={cn(
                  'w-full text-[12px] font-semibold leading-[1.08] truncate',
                  t.headerSub
                )}
              >
                {[displayExamName, school.sessionLabel].filter(Boolean).join(' · ')}
              </div>
            )}
          </div>

          {/* Right: Framed Passport Student Photo (or balanced spacer if Photo toggled off) */}
          <div className={cn('shrink-0 flex items-center justify-center', showSchedule ? 'w-[54px]' : 'w-[66px]')}>
            {options.showPhoto && (
              <div
                className={cn(
                  'rounded-[2px] overflow-hidden flex flex-col items-center justify-center bg-white shrink-0 border-2 shadow-xs',
                  showSchedule ? 'w-[50px] h-[58px]' : 'w-[62px] h-[72px]',
                  t.sigLine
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
                  <div className="flex flex-col items-center justify-center text-slate-700 p-0.5 text-center">
                    <span className={cn('font-black text-slate-900 leading-none', showSchedule ? 'text-[13px]' : 'text-[14px]')}>
                      {getInitials(student.name)}
                    </span>
                    <span className="text-[12px] font-bold mt-0.5 leading-none">Photo</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Main Body */}
        <div
          className={cn(
            'flex-1 flex flex-col justify-between px-2 min-h-0',
            showSchedule ? 'py-1 gap-[3px]' : 'py-1.5 gap-1'
          )}
        >
          {/* Student Details + QR Side Column */}
          <div className={cn('flex items-stretch gap-1.5', showSchedule ? 'shrink-0' : 'flex-1 min-h-0')}>
            {/* Official Student Particulars Box */}
            <div
              className={cn(
                'flex-1 rounded-[2px] border overflow-hidden flex flex-col text-[12px] leading-[1.12] min-w-0 bg-white',
                t.isMono ? 'border-black' : t.tableBorder
              )}
            >
              <div className="flex-1 flex flex-col min-w-0">
                {/* Row 1: Candidate Name + Father's Name Side-by-Side */}
                <div
                  className={cn(
                    'flex-1 min-w-0 border-b last:border-b-0',
                    options.showFatherName ? 'grid grid-cols-2' : 'flex items-stretch',
                    t.isMono ? 'bg-neutral-100 border-black' : cn(t.stripeBg, t.tableBorder)
                  )}
                >
                  <div
                    className={cn(
                      'flex items-stretch min-w-0',
                      options.showFatherName && cn('border-r', t.isMono ? 'border-black' : t.tableBorder)
                    )}
                  >
                    <div
                      className={cn(
                        'w-[44px] shrink-0 px-1 text-[12px] font-bold border-r flex items-center justify-center',
                        showSchedule ? 'py-[2px]' : 'py-1.5',
                        t.isMono ? 'border-black text-black bg-neutral-200/70' : cn(t.tableBorder, 'text-slate-700 bg-black/[0.03]')
                      )}
                    >
                      নাম
                    </div>
                    <div className={cn('flex-1 min-w-0 px-1.5 flex items-center', showSchedule ? 'py-[2px]' : 'py-1.5')}>
                      <span className={cn('text-[12.5px] font-extrabold uppercase tracking-tight truncate leading-[1.1]', t.accentText)}>
                        {student.name || '—'}
                      </span>
                    </div>
                  </div>

                  {options.showFatherName && (
                    <div className="flex items-stretch min-w-0 bg-white">
                      <div
                        className={cn(
                          'w-[44px] shrink-0 px-1 text-[12px] font-bold border-r flex items-center justify-center',
                          showSchedule ? 'py-[2px]' : 'py-1.5',
                          t.isMono ? 'border-black text-black bg-neutral-100' : cn(t.tableBorder, 'text-slate-600 bg-slate-50')
                        )}
                      >
                        পিতা
                      </div>
                      <div className={cn('flex-1 min-w-0 px-1.5 flex items-center', showSchedule ? 'py-[2px]' : 'py-1.5')}>
                        <span className="text-[12px] font-bold text-slate-900 uppercase truncate leading-[1.1]">
                          {student.fatherName || '—'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Row 2 (Adaptive Economical Single Row): Mother | Class | Roll | DOB */}
                {((options.showMotherName && student.motherName && student.motherName !== '-') ||
                  options.showClassRoll ||
                  options.showIdDob) && (() => {
                  const hasMother = Boolean(
                    options.showMotherName && student.motherName && student.motherName !== '-'
                  );
                  const compactClassLabel = student.className
                    ? `${student.className}${student.section ? `-${student.section}` : ''}`
                    : '—';

                  return (
                    <div
                      className={cn(
                        'flex-1 flex items-stretch min-w-0 border-b last:border-b-0',
                        t.isMono ? 'border-black' : t.tableBorder
                      )}
                    >
                      {hasMother && (
                        <div
                          className={cn(
                            'flex-1 min-w-0 flex items-stretch',
                            (options.showClassRoll || options.showIdDob) &&
                              cn('border-r', t.isMono ? 'border-black' : t.tableBorder)
                          )}
                        >
                          <div
                            className={cn(
                              'shrink-0 px-0.5 text-[12px] font-bold border-r flex items-center justify-center',
                              options.showClassRoll || options.showIdDob ? 'w-[33px]' : 'w-[44px]',
                              showSchedule ? 'py-[2px]' : 'py-1',
                              t.isMono
                                ? 'border-black text-black bg-neutral-100'
                                : cn(t.tableBorder, 'text-slate-600 bg-slate-50')
                            )}
                          >
                            মাতা
                          </div>
                          <div
                            className={cn(
                              'flex-1 min-w-0 flex items-center',
                              options.showClassRoll || options.showIdDob ? 'px-1' : 'px-1.5',
                              showSchedule ? 'py-[2px]' : 'py-1'
                            )}
                          >
                            <span
                              title={student.motherName}
                              className="text-[12px] font-bold text-slate-800 uppercase tracking-tight truncate leading-[1.1]"
                            >
                              {student.motherName}
                            </span>
                          </div>
                        </div>
                      )}

                      {options.showClassRoll && (
                        <>
                          <div
                            className={cn(
                              'flex items-stretch min-w-0 border-r',
                              hasMother ? 'shrink-0' : 'flex-[1.28]',
                              t.isMono ? 'border-black' : t.tableBorder
                            )}
                          >
                            <div
                              className={cn(
                                'shrink-0 px-0.5 text-[12px] font-bold border-r flex items-center justify-center',
                                hasMother ? 'w-[35px]' : 'w-[42px]',
                                showSchedule ? 'py-[2px]' : 'py-1',
                                t.isMono
                                  ? 'border-black text-black bg-neutral-100'
                                  : cn(t.tableBorder, 'text-slate-600 bg-slate-50')
                              )}
                            >
                              শ্ৰেণী
                            </div>
                            <div
                              className={cn(
                                'flex items-center min-w-0',
                                hasMother ? 'px-1 max-w-[74px]' : 'flex-1 px-1.5',
                                showSchedule ? 'py-[2px]' : 'py-1'
                              )}
                            >
                              <span className="text-[12px] font-extrabold text-slate-950 tracking-tight truncate whitespace-nowrap leading-[1.1]">
                                {compactClassLabel}
                              </span>
                            </div>
                          </div>

                          <div
                            className={cn(
                              'flex items-stretch min-w-0',
                              hasMother ? 'shrink-0' : 'flex-[0.68]',
                              options.showIdDob &&
                                cn('border-r', t.isMono ? 'border-black' : t.tableBorder)
                            )}
                          >
                            <div
                              className={cn(
                                'shrink-0 px-0.5 text-[12px] font-bold border-r flex items-center justify-center',
                                hasMother ? 'w-[30px]' : 'w-[36px]',
                                showSchedule ? 'py-[2px]' : 'py-1',
                                t.isMono
                                  ? 'border-black text-black bg-neutral-100'
                                  : cn(t.tableBorder, 'text-slate-600 bg-slate-50')
                              )}
                            >
                              ৰোল
                            </div>
                            <div
                              className={cn(
                                'flex items-center justify-center min-w-0',
                                hasMother ? 'min-w-[24px] px-1' : 'flex-1 px-1.5',
                                showSchedule ? 'py-[2px]' : 'py-1',
                                t.isMono ? 'bg-white' : t.stripeBg
                              )}
                            >
                              <span
                                className={cn(
                                  'text-[12px] font-sans font-black tabular-nums tracking-tight whitespace-nowrap leading-[1.1]',
                                  t.accentText
                                )}
                              >
                                {student.roll || '—'}
                              </span>
                            </div>
                          </div>
                        </>
                      )}

                      {options.showIdDob && (
                        <div className={cn('flex items-stretch min-w-0', hasMother ? 'shrink-0' : 'flex-[1.12]')}>
                          <div
                            className={cn(
                              'shrink-0 px-0.5 text-[12px] font-bold border-r flex items-center justify-center',
                              hasMother ? 'w-[30px]' : 'w-[38px]',
                              showSchedule ? 'py-[2px]' : 'py-1',
                              t.isMono
                                ? 'border-black text-black bg-neutral-100'
                                : cn(t.tableBorder, 'text-slate-600 bg-slate-50')
                            )}
                          >
                            জন্ম
                          </div>
                          <div
                            className={cn(
                              'flex items-center min-w-0',
                              hasMother ? 'px-1' : 'flex-1 px-1.5',
                              showSchedule ? 'py-[2px]' : 'py-1'
                            )}
                          >
                            <span className="text-[12px] font-sans font-bold text-slate-900 tabular-nums tracking-tight whitespace-nowrap leading-[1.1]">
                              {student.dob || '—'}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Optional Lower Row: ID fallback (when QR hidden) and/or Exam Center */}
                {((!options.showQrCode && options.showIdDob) || options.examCenter?.trim()) && (
                  <div
                    className={cn(
                      'flex-1 min-w-0 border-b last:border-b-0',
                      !options.showQrCode && options.showIdDob && options.examCenter?.trim()
                        ? 'grid grid-cols-2'
                        : 'flex items-stretch',
                      t.isMono ? 'border-black' : t.tableBorder
                    )}
                  >
                    {!options.showQrCode && options.showIdDob && (
                      <div
                        className={cn(
                          'flex items-stretch min-w-0',
                          options.examCenter?.trim() && cn('border-r', t.isMono ? 'border-black' : t.tableBorder)
                        )}
                      >
                        <div
                          className={cn(
                            'w-[42px] shrink-0 px-1 py-1 text-[12px] font-sans font-bold border-r flex items-center justify-center tracking-tight',
                            t.isMono ? 'border-black text-black bg-neutral-100' : cn(t.tableBorder, 'text-slate-600 bg-slate-50')
                          )}
                        >
                          ID
                        </div>
                        <div className="flex-1 min-w-0 px-2 py-1 flex items-center">
                          <span className="text-[12px] font-sans font-extrabold text-slate-900 tracking-tight truncate leading-[1.15]">
                            {student.studentId || '—'}
                          </span>
                        </div>
                      </div>
                    )}

                    {options.examCenter?.trim() && (
                      <div className="flex items-stretch min-w-0 flex-1">
                        <div
                          className={cn(
                            'w-[46px] shrink-0 px-1 py-1 text-[12px] font-bold border-r flex items-center justify-center',
                            t.isMono ? 'border-black text-black bg-neutral-100' : cn(t.tableBorder, 'text-slate-600 bg-slate-50')
                          )}
                        >
                          কেন্দ্ৰ
                        </div>
                        <div className="flex-1 min-w-0 px-2 py-1 flex items-center">
                          <span className="text-[12px] font-bold text-slate-900 truncate leading-[1.15]">
                            {options.examCenter}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right Rail: Scannable Vector QR Code + Student ID No. */}
            {options.showQrCode && (
              <div className={cn('shrink-0 flex flex-col justify-center items-center', showSchedule ? 'w-[84px]' : 'w-[104px]')}>
                <div
                  className={cn(
                    'w-full h-full rounded-[2px] border bg-white flex flex-col items-center justify-center',
                    showSchedule ? 'p-[2px] gap-[1px]' : 'p-1 gap-1',
                    t.isMono ? 'border-black' : t.tableBorder
                  )}
                >
                  <QRCodeSVG
                    value={qrValue}
                    size={showSchedule ? 44 : 82}
                    level={showSchedule ? 'L' : 'M'}
                    fgColor={t.qrFg}
                    bgColor="#ffffff"
                    marginSize={0}
                  />
                  <span
                    title={student.studentId || ''}
                    className={cn(
                      'w-full text-center text-[12px] font-sans font-extrabold tabular-nums tracking-tight leading-none truncate px-0.5',
                      t.isMono ? 'text-black' : t.accentText
                    )}
                  >
                    {student.studentId || '—'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Economical Inline Assamese Exam Schedule Section with Crafted Tiro Bangla Vertical Spine */}
          {showSchedule && (
            <div
              className={cn(
                'flex-1 min-h-0 flex items-stretch rounded-[3px] border-[1.5px] overflow-hidden bg-white',
                t.isMono ? 'border-black' : t.sigLine
              )}
            >
              {/* Print-Safe Vertical Title Section (-rotate-90 keeps authentic Tiro Bangla conjuncts razor-sharp) */}
              <div
                className={cn(
                  'w-[30px] shrink-0 border-r-[1.5px] flex items-center justify-center overflow-hidden',
                  t.isMono ? 'bg-neutral-100 border-black' : cn(t.stripeBg, t.sigLine)
                )}
              >
                <div
                  style={{ fontFamily: TIRO_FONT }}
                  className="-rotate-90 flex items-center justify-center gap-1.5 whitespace-nowrap leading-none text-black"
                >
                  <span aria-hidden="true" className="w-2 h-[1px] bg-black/60 shrink-0" />
                  <span className="text-[16px] font-normal tracking-[0.01em] leading-none text-black">
                    পৰীক্ষাৰ সময়সূচী
                  </span>
                  <span aria-hidden="true" className="w-2 h-[1px] bg-black/60 shrink-0" />
                </div>
              </div>

              <div className="flex-1 min-w-0 min-h-0 overflow-hidden">
                <table className="w-full h-full table-fixed border-collapse text-[12px] leading-[1.08]">
                  <thead>
                    <tr className={cn(t.tableHeadBg, t.tableHeadText)}>
                      <th
                        className={cn(
                          'py-[1.5px] px-1 text-left font-bold border-b border-r w-[84px]',
                          t.isMono ? 'border-black' : t.tableBorder
                        )}
                      >
                        তাৰিখ
                      </th>
                      {options.showDayColumn && (
                        <th
                          className={cn(
                            'py-[1.5px] px-1 text-left font-bold border-b border-r w-[82px]',
                            t.isMono ? 'border-black' : t.tableBorder
                          )}
                        >
                          বাৰ
                        </th>
                      )}
                      <th
                        className={cn(
                          'py-[1.5px] px-1.5 text-left font-bold border-b border-r last:border-r-0',
                          t.isMono ? 'border-black' : t.tableBorder
                        )}
                      >
                        বিষয়
                      </th>
                      {options.showTimeColumn && (
                        <th
                          className={cn(
                            'py-[1.5px] px-1 text-center font-bold border-b border-r last:border-r-0 w-[94px]',
                            t.isMono ? 'border-black' : t.tableBorder
                          )}
                        >
                          সময়
                        </th>
                      )}
                      {options.showRoomColumn && (
                        <th
                          className={cn(
                            'py-[1.5px] px-1 text-center font-bold border-b w-[42px]',
                            t.isMono ? 'border-black' : t.tableBorder
                          )}
                        >
                          কোঠা
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleFrontSchedule.length === 0 ? (
                      <tr>
                        <td
                          colSpan={frontColCount}
                          className="py-4 text-center text-slate-600 text-[12px] font-semibold"
                        >
                          পৰীক্ষাৰ সময়সূচী সংযোগ কৰা হোৱা নাই
                        </td>
                      </tr>
                    ) : (
                      visibleFrontSchedule.map((row, idx) => (
                        <tr
                          key={row.id || idx}
                          className={cn(
                            idx % 2 === 1 ? (t.isMono ? 'bg-neutral-50' : t.stripeBg) : 'bg-white',
                            idx < visibleFrontSchedule.length - 1 && 'border-b',
                            t.isMono ? 'border-black/40' : t.tableBorder
                          )}
                        >
                          <td
                            className={cn(
                              'py-[1px] px-1 font-sans font-bold text-slate-900 border-r whitespace-nowrap tabular-nums tracking-tight text-[12px]',
                              t.isMono ? 'border-black/40' : t.tableBorder
                            )}
                          >
                            {row.date || '—'}
                          </td>
                          {options.showDayColumn && (
                            <td
                              className={cn(
                                'py-[1px] px-1.5 text-slate-900 border-r whitespace-nowrap truncate text-[12px]',
                                t.isMono ? 'border-black/40' : t.tableBorder
                              )}
                            >
                              {row.day || '—'}
                            </td>
                          )}
                          <td
                            className={cn(
                              'py-[1px] px-1.5 font-bold text-slate-950 border-r last:border-r-0 truncate text-[12px]',
                              t.isMono ? 'border-black/40' : t.tableBorder
                            )}
                          >
                            {row.subject || '—'}
                          </td>
                          {options.showTimeColumn && (
                            <td
                              className={cn(
                                'py-[1px] px-1 text-center font-sans text-slate-900 border-r last:border-r-0 whitespace-nowrap tabular-nums tracking-tight text-[12px]',
                                t.isMono ? 'border-black/40' : t.tableBorder
                              )}
                            >
                              {row.time || '—'}
                            </td>
                          )}
                          {options.showRoomColumn && (
                            <td className="py-[1px] px-1 text-center font-sans font-bold text-slate-950 tabular-nums tracking-tight text-[12px]">
                              {row.room || '—'}
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Symmetrical Right Vertical Spine: ADMIT CARD (mirror bookend) */}
              <div
                className={cn(
                  'w-[26px] shrink-0 border-l-[1.5px] flex items-center justify-center overflow-hidden',
                  t.isMono ? 'bg-neutral-100 border-black' : cn(t.stripeBg, t.sigLine)
                )}
              >
                <div className="rotate-90 flex items-center justify-center gap-1.5 whitespace-nowrap leading-none text-black">
                  <span aria-hidden="true" className="w-2 h-[1px] bg-black/60 shrink-0" />
                  <span className="text-[13px] font-sans font-black tracking-[0.12em] uppercase leading-none text-black">
                    ADMIT CARD
                  </span>
                  <span aria-hidden="true" className="w-2 h-[1px] bg-black/60 shrink-0" />
                </div>
              </div>
            </div>
          )}

          {/* Distinct Bottom Sections: Fee Clearance Ledger Box (Left) │ Principal Signature (Right) */}
          {(options.showFeeColumn || options.showSignatures) && (
            <div className="mt-[3px] pt-[3px] border-t border-dashed border-slate-300 flex items-stretch justify-between gap-2.5 shrink-0">
              {options.showFeeColumn && (
                <div
                  className={cn(
                    'flex-1 min-w-0 rounded-[3px] border-[1.5px] overflow-hidden grid grid-cols-[74px_1fr_1fr] text-[12px] leading-[1.1] bg-white',
                    t.isMono ? 'border-black' : t.sigLine
                  )}
                >
                  {/* Left Spanning Header Cell: মাচুল (shows verified status only when available, never তথ্য নাই) */}
                  <div
                    className={cn(
                      'row-span-2 px-1.5 py-[3px] flex flex-col items-center justify-center gap-0.5 font-extrabold whitespace-nowrap border-r text-center',
                      t.isMono ? 'bg-neutral-200 text-black border-black' : cn(t.feeHeaderBg, t.feeHeaderText, t.tableBorder)
                    )}
                  >
                    <span className="leading-[1.08]">মাচুল</span>
                    {feeTone.labelAs && (
                      <span
                        className={cn(
                          'inline-flex items-center gap-0.5 text-[12px] font-bold leading-none',
                          t.isMono
                            ? 'text-black'
                            : student.fee.status === 'Clear'
                              ? 'text-emerald-800'
                              : 'text-rose-800'
                        )}
                      >
                        {student.fee.status === 'Clear' ? (
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                        ) : (
                          <AlertCircle className="w-3 h-3 shrink-0" />
                        )}
                        <span>{feeTone.labelAs}</span>
                      </span>
                    )}
                  </div>

                  {/* Row 1, Col 2: Paid Amount Cell (জমা) — blank when 0 for clean pen entry */}
                  <div
                    className={cn(
                      'px-2.5 py-[3px] flex items-center justify-between gap-2 border-b border-r whitespace-nowrap',
                      t.isMono ? 'border-black bg-white' : cn(t.tableBorder, 'bg-white')
                    )}
                  >
                    <span className="font-semibold text-slate-600">জমা</span>
                    {student.fee.paidAmount > 0 && (
                      <span
                        className={cn(
                          'font-sans font-extrabold tabular-nums tracking-tight',
                          t.isMono ? 'text-black' : 'text-emerald-800'
                        )}
                      >
                        {formatINR(student.fee.paidAmount)}
                      </span>
                    )}
                  </div>

                  {/* Row 1, Col 3: Due Amount Cell (বাকী) — blank when 0 for clean pen entry */}
                  <div
                    className={cn(
                      'px-2.5 py-[3px] flex items-center justify-between gap-2 border-b whitespace-nowrap',
                      t.isMono ? 'border-black bg-white' : cn(t.tableBorder, 'bg-white')
                    )}
                  >
                    <span className="font-semibold text-slate-600">বাকী</span>
                    {student.fee.dueAmount > 0 && (
                      <span
                        className={cn(
                          'font-sans font-extrabold tabular-nums tracking-tight',
                          t.isMono ? 'text-black' : 'text-rose-700'
                        )}
                      >
                        {formatINR(student.fee.dueAmount)}
                      </span>
                    )}
                  </div>

                  {/* Row 2, Col 2: Manual Cashier Paid Checkbox */}
                  <div
                    className={cn(
                      'px-2.5 py-[3px] flex items-center justify-center gap-1.5 border-r whitespace-nowrap font-sans font-bold text-[12px]',
                      t.isMono ? 'bg-neutral-50 text-black border-black' : cn(t.stripeBg, 'text-slate-800', t.tableBorder)
                    )}
                  >
                    <span
                      className={cn(
                        'w-3 h-3 rounded-[1px] border-[1.5px] inline-flex items-center justify-center bg-white shrink-0',
                        t.isMono ? 'border-black' : student.fee.status === 'Clear' ? 'border-emerald-700 bg-emerald-50' : 'border-slate-600'
                      )}
                    >
                      {student.fee.status === 'Clear' && (
                        <span className={cn('text-[12px] font-black leading-none -mt-[1px]', t.isMono ? 'text-black' : 'text-emerald-700')}>
                          ✓
                        </span>
                      )}
                    </span>
                    <span>Paid</span>
                  </div>

                  {/* Row 2, Col 3: Manual Cashier Due Checkbox */}
                  <div
                    className={cn(
                      'px-2.5 py-[3px] flex items-center justify-center gap-1.5 whitespace-nowrap font-sans font-bold text-[12px]',
                      t.isMono ? 'bg-neutral-50 text-black' : cn(t.stripeBg, 'text-slate-800')
                    )}
                  >
                    <span
                      className={cn(
                        'w-3 h-3 rounded-[1px] border-[1.5px] inline-flex items-center justify-center bg-white shrink-0',
                        t.isMono
                          ? 'border-black'
                          : student.fee.status === 'Due' || student.fee.status === 'Overdue'
                            ? 'border-rose-700 bg-rose-50'
                            : 'border-slate-600'
                      )}
                    >
                      {(student.fee.status === 'Due' || student.fee.status === 'Overdue') && (
                        <span className={cn('text-[12px] font-black leading-none -mt-[1px]', t.isMono ? 'text-black' : 'text-rose-700')}>
                          ✓
                        </span>
                      )}
                    </span>
                    <span>Due</span>
                  </div>
                </div>
              )}

              {/* Principal Signature Only (NO Class Teacher / NO Controller of Exams) */}
              {options.showSignatures && (
                <div
                  className={cn(
                    'w-[146px] shrink-0 text-center flex flex-col justify-end relative',
                    options.showFeeColumn
                      ? cn('border-l border-dashed pl-2.5', t.isMono ? 'border-black/60' : 'border-slate-300')
                      : 'ml-auto pt-4'
                  )}
                >
                  {school.principalSignatureUrl && (
                    <img
                      src={school.principalSignatureUrl}
                      alt="Principal Signature"
                      referrerPolicy="no-referrer"
                      className="h-6 mx-auto object-contain -mb-0.5"
                    />
                  )}
                  <div
                    className={cn(
                      'border-t-[1.5px] pt-0.5 text-[12px] font-extrabold leading-[1.08] whitespace-nowrap',
                      t.sigLine,
                      t.accentText
                    )}
                  >
                    অধ্যক্ষ (Principal)
                  </div>
                </div>
              )}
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
  const displayExamName = (options.customExamName || '').trim() || student.examName || '';
  const qrValue = buildAdmitQrPayload(student, school, displayExamName);
  const backColCount =
    2 +
    (options.showDayColumn ? 1 : 0) +
    (options.showTimeColumn ? 1 : 0) +
    (options.showRoomColumn ? 1 : 0);
  const showBackBottomBar =
    options.showBackFeeStrip || options.showBackQr || options.showInvigilatorSign;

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
        'relative overflow-hidden rounded-[3px] flex flex-col box-border select-text',
        t.paperBg || 'bg-white',
        t.outerBorder
      )}
    >
      {t.railBg && <div className={cn('absolute left-0 top-0 bottom-0 w-1.5 z-10', t.railBg)} />}

      <div
        className={cn(
          'relative z-10 flex flex-col h-full m-[2px] overflow-hidden',
          t.innerBorder,
          t.railBg && 'ml-[8px]'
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
        <div className={cn('px-2 py-1 flex items-center justify-between gap-2 shrink-0', t.headerBg)}>
          <div className="flex items-center gap-1.5 min-w-0">
            <div
              className={cn(
                'w-6 h-6 rounded-full shrink-0 overflow-hidden flex items-center justify-center border bg-white',
                t.sigLine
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
              <div
                style={{ fontFamily: TIRO_FONT }}
                className={cn('text-[13.5px] font-normal leading-[1.1] truncate', t.titleColor)}
              >
                পৰীক্ষাৰ সময়সূচী
              </div>
              {options.showExamSession && (displayExamName || school.sessionLabel) && (
                <div className={cn('text-[12px] leading-[1.1] truncate', t.headerSub)}>
                  {[displayExamName, school.sessionLabel].filter(Boolean).join(' · ')}
                </div>
              )}
            </div>
          </div>

          {options.showBackHeaderStudent && (
            <div className={cn('text-right shrink-0 max-w-[235px]', t.headerText)}>
              <div className="text-[12px] font-extrabold uppercase truncate leading-[1.1]">
                {student.name || '-'}
              </div>
              <div className={cn('text-[12px] font-sans tabular-nums tracking-tight truncate leading-[1.1]', t.headerSub)}>
                {student.className}
                {student.section ? `-${student.section}` : ''} · R:{student.roll || '-'} · {student.studentId || '-'}
              </div>
            </div>
          )}
        </div>

        {/* Body: Full Assamese Exam Schedule Table + Instructions + Cashier & Invigilator Strip */}
        <div className="flex-1 flex flex-col justify-between px-2 py-1 gap-1 min-h-0">
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            <table className={cn('w-full table-fixed border-collapse border text-[12px] leading-[1.15]', t.tableBorder)}>
              <thead>
                <tr className={cn(t.tableHeadBg, t.tableHeadText)}>
                  <th className={cn('py-[2.5px] px-1 text-left font-bold border w-[86px]', t.tableBorder)}>তাৰিখ</th>
                  {options.showDayColumn && (
                    <th className={cn('py-[2.5px] px-1.5 text-left font-bold border w-[84px]', t.tableBorder)}>বাৰ</th>
                  )}
                  <th className={cn('py-[2.5px] px-1.5 text-left font-bold border', t.tableBorder)}>বিষয়</th>
                  {options.showTimeColumn && (
                    <th className={cn('py-[2.5px] px-1 text-center font-bold border w-[96px]', t.tableBorder)}>সময়</th>
                  )}
                  {options.showRoomColumn && (
                    <th className={cn('py-[2.5px] px-1 text-center font-bold border w-[44px]', t.tableBorder)}>কোঠা</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {visibleSchedule.length === 0 ? (
                  <tr>
                    <td
                      colSpan={backColCount}
                      className={cn('py-6 text-center text-slate-600 border text-[12px]', t.tableBorder)}
                    >
                      পৰীক্ষাৰ সময়সূচী সংযোগ কৰা হোৱা নাই
                    </td>
                  </tr>
                ) : (
                  visibleSchedule.map((row, idx) => (
                    <tr key={row.id || idx} className={idx % 2 === 1 ? t.stripeBg : 'bg-white'}>
                      <td className={cn('py-[2.5px] px-1 font-sans font-bold text-slate-900 border whitespace-nowrap tabular-nums tracking-tight text-[12px]', t.tableBorder)}>
                        {row.date || '—'}
                      </td>
                      {options.showDayColumn && (
                        <td className={cn('py-[2.5px] px-1.5 text-slate-900 border whitespace-nowrap text-[12px]', t.tableBorder)}>
                          {row.day || '—'}
                        </td>
                      )}
                      <td className={cn('py-[2.5px] px-1.5 font-bold text-slate-950 border truncate max-w-[185px] text-[12px]', t.tableBorder)}>
                        {row.subject || '—'}
                      </td>
                      {options.showTimeColumn && (
                        <td className={cn('py-[2.5px] px-1 text-center font-sans text-slate-900 border whitespace-nowrap tabular-nums tracking-tight text-[12px]', t.tableBorder)}>
                          {row.time || '—'}
                        </td>
                      )}
                      {options.showRoomColumn && (
                        <td className={cn('py-[2.5px] px-1 text-center font-sans font-bold text-slate-950 border tabular-nums tracking-tight text-[12px]', t.tableBorder)}>
                          {row.room || '—'}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            {schedule.length > maxRows && (
              <div className="text-[12px] text-slate-600 mt-0.5 text-right leading-none">
                + {schedule.length - maxRows} more
              </div>
            )}
          </div>

          {/* Instructions in Assamese (Tiro Bangla) */}
          {options.showInstructions && (
            <div
              className={cn(
                'text-[12px] leading-[1.15] px-1.5 py-0.5 rounded-[2px] border shrink-0',
                t.isMono ? 'border-black/70 text-black' : 'border-slate-300 bg-slate-50/80 text-slate-800'
              )}
            >
              <strong className={t.accentText}>নিৰ্দেশনা: </strong>
              ১) প্ৰৱেশ পত্ৰ অবিহনে প্ৰৱেশ নিষিদ্ধ। ২) ৩০ মিনিট আগতে উপস্থিত থাকিব। ৩) মোবাইল/ইলেক্ট্ৰনিক সঁজুলি নিষিদ্ধ।
            </div>
          )}

          {/* Back Bottom Verification Bar: Fee Ledger Check + Tiny Matching QR + Invigilator Sign */}
          {showBackBottomBar && (
            <div className="flex items-end justify-between gap-1.5 shrink-0">
              {options.showBackFeeStrip && (
                <div
                  className={cn(
                    'flex-1 min-w-0 rounded-[2px] border px-1.5 py-0.5 flex items-center justify-between gap-2 text-[12px] leading-[1.15]',
                    t.isMono ? 'border-black bg-white' : 'border-slate-300 bg-slate-50/70'
                  )}
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-800 truncate text-[12px]">
                      {options.examFeeNote || 'পৰীক্ষাৰ মাচুল'}
                    </div>
                    <div className="flex items-center gap-2 text-[12px] text-slate-700 font-semibold whitespace-nowrap">
                      {feeTone.labelAs && (
                        <span className={feeTone.text}>স্থিতি: {feeTone.labelAs}</span>
                      )}
                      <span>ৰচিদ: {student.fee.txCount}</span>
                    </div>
                  </div>
                  <div className="text-center shrink-0 pt-2.5">
                    <div className={cn('w-[66px] border-t border-dotted', t.sigLine)} />
                    <div className="text-[12px] font-bold text-slate-700 leading-none mt-0.5">Cashier</div>
                  </div>
                </div>
              )}

              {options.showBackQr && (
                <div className={cn('p-0.5 rounded-[2px] border bg-white shrink-0', t.isMono ? 'border-black' : 'border-slate-300')}>
                  <QRCodeSVG
                    value={qrValue}
                    size={34}
                    level="L"
                    fgColor={t.qrFg}
                    bgColor="#ffffff"
                    marginSize={0}
                  />
                </div>
              )}

              {options.showInvigilatorSign && (
                <div className="text-center shrink-0 pt-2.5 w-[108px] ml-auto">
                  <div className={cn('border-t-[1.5px]', t.sigLine)} />
                  <div className={cn('text-[12px] font-extrabold leading-none mt-0.5 whitespace-nowrap', t.accentText)}>
                    পৰীক্ষকৰ স্বাক্ষৰ
                  </div>
                </div>
              )}
            </div>
          )}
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
          className="rounded-[3px] border border-dashed border-slate-200 flex items-center justify-center text-slate-400 text-[12px] font-semibold print:border-transparent"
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
        schedule={schedule}
        options={options}
      />
    );
  };

  return (
    <div
      style={{ width: '1122px', height: '794px', padding: '14px' }}
      className="relative bg-white box-border overflow-hidden select-text"
    >
      {/* Subtle screen-only sheet label in outer corner */}
      {sheetNumber !== undefined && (
        <div className="print:hidden pointer-events-none absolute top-0.5 left-3 text-[8px] font-mono font-bold uppercase tracking-widest text-slate-400 z-30">
          Sheet {sheetNumber} · {side === 'front' ? '4-UP A4 LANDSCAPE' : `BACK MIRRORED (${options.duplexFlip.toUpperCase()})`}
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
