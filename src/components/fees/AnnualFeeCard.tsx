import React from 'react';
import { Award, GraduationCap, Phone, MapPin, Scissors, Star } from 'lucide-react';
import type { Student } from '@/context/SchoolContext';
import type { Topper } from '@/context/WebsiteContext';
import { cn, formatSerialRoll } from '@/lib/utils';

export type FeeCardTheme = 'color' | 'inksaver';
export type FeeMonthCycle = 'apr-mar' | 'jan-dec';
export type FeeCardDuplexFlip = 'long-edge' | 'short-edge';
export type FeeCardBackDensity = 'auto' | 'dense' | 'balanced' | 'showcase';

export interface FeeCardConfig {
  session: string;
  monthCycle: FeeMonthCycle;
  defaultTuition: string;
  defaultOtherFee: string;
  sessionFee: string;
  previousBalance: string;
  pageNoPrefix: string;
  pageNoStart: number;
  theme: FeeCardTheme;
  autoFillPayments: boolean;
  showAdmissionCta: boolean;
  admissionTitle: string;
  admissionSubtitle: string;
  guardianNote: string;
  officeTiming: string;
  duplexFlip: FeeCardDuplexFlip;
  backDensity: FeeCardBackDensity;
  showCutGuides: boolean;
  showStudentPhoto: boolean;
}

export interface FeeCardMonthEntry {
  monthLabel: string;
  shortLabel: string;
  tuition?: string;
  other?: string;
  total?: string;
  paidDate?: string;
  receiptNo?: string;
  mode?: string;
  isPaid?: boolean;
}

export interface FeeCardPaidEntry {
  date: string;
  amount: string;
  balance: string;
  collector: string;
}

export interface FeeCardSheetItem {
  id: string;
  isBlank: boolean;
  pageNo: string;
  student?: Student;
  monthEntries: FeeCardMonthEntry[];
  paidEntries: FeeCardPaidEntry[];
}

export const MONTHS_APR_MAR = [
  { full: 'April', short: 'Apr', idx: 3 },
  { full: 'May', short: 'May', idx: 4 },
  { full: 'June', short: 'Jun', idx: 5 },
  { full: 'July', short: 'Jul', idx: 6 },
  { full: 'August', short: 'Aug', idx: 7 },
  { full: 'September', short: 'Sep', idx: 8 },
  { full: 'October', short: 'Oct', idx: 9 },
  { full: 'November', short: 'Nov', idx: 10 },
  { full: 'December', short: 'Dec', idx: 11 },
  { full: 'January', short: 'Jan', idx: 0 },
  { full: 'February', short: 'Feb', idx: 1 },
  { full: 'March', short: 'Mar', idx: 2 }
];

export const MONTHS_JAN_DEC = [
  { full: 'January', short: 'Jan', idx: 0 },
  { full: 'February', short: 'Feb', idx: 1 },
  { full: 'March', short: 'Mar', idx: 2 },
  { full: 'April', short: 'Apr', idx: 3 },
  { full: 'May', short: 'May', idx: 4 },
  { full: 'June', short: 'Jun', idx: 5 },
  { full: 'July', short: 'Jul', idx: 6 },
  { full: 'August', short: 'Aug', idx: 7 },
  { full: 'September', short: 'Sep', idx: 8 },
  { full: 'October', short: 'Oct', idx: 9 },
  { full: 'November', short: 'Nov', idx: 10 },
  { full: 'December', short: 'Dec', idx: 11 }
];

export function isHslcTopper(t: Topper): boolean {
  const s = (t.stream || '').toLowerCase();
  return s.includes('hslc') || s.includes('class x') || s.includes('10th') || s.includes('seba');
}

export function getShortStreamBadge(stream: string): string {
  const s = (stream || '').toLowerCase();
  if (s.includes('science')) return 'Sci';
  if (s.includes('arts')) return 'Arts';
  if (s.includes('commerce')) return 'Com';
  if (s.includes('hslc')) return 'HSLC';
  if (s.includes('hs')) return 'HS';
  return (stream || '').slice(0, 6);
}

function getInitials(name: string): string {
  return (name || 'T')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

/**
 * Returns the student's real uploaded photo (skipping generic placeholder dicebear SVGs)
 * so Fee Cards always print genuine portraits or a neat paste-photo frame.
 */
export function getStudentRealPhoto(student?: Student): string | null {
  if (!student) return null;
  if (student.photoUrl && student.photoUrl.trim()) return student.photoUrl.trim();
  if (student.avatar && student.avatar.trim() && !student.avatar.includes('dicebear.com')) {
    return student.avatar.trim();
  }
  return null;
}

interface BackGridLayout {
  cols: number;
  photoSize: number;
  cardPadding: string;
  gapClass: string;
  nameClass: string;
  pctClass: string;
  metaClass: string;
  showRankLine: boolean;
  hslcLimit: number;
  hsLimit: number;
}

/**
 * Calculates economical, zero-overflow photo grid dimensions inside the
 * exact 50% Left Column (383×534px → ~361×365px available for HSLC + HS topper grids).
 */
function computeBackGridLayout(
  hslcCount: number,
  hsCount: number,
  density: FeeCardBackDensity
): BackGridLayout {
  const total = hslcCount + hsCount;

  if (density === 'showcase') {
    return {
      cols: 3,
      photoSize: 52,
      cardPadding: 'p-1',
      gapClass: 'gap-1.5',
      nameClass: 'text-[8px]',
      pctClass: 'text-[8px]',
      metaClass: 'text-[6.5px]',
      showRankLine: true,
      hslcLimit: 6,
      hsLimit: 6
    };
  }

  if (density === 'balanced') {
    const rowsNeeded =
      (hslcCount > 0 ? Math.ceil(Math.min(hslcCount, 12) / 4) : 0) +
      (hsCount > 0 ? Math.ceil(Math.min(hsCount, 12) / 4) : 0);
    return {
      cols: 4,
      photoSize: rowsNeeded <= 3 ? 46 : rowsNeeded === 4 ? 38 : 32,
      cardPadding: rowsNeeded <= 3 ? 'p-1' : 'px-0.5 py-0.5',
      gapClass: rowsNeeded <= 3 ? 'gap-1.5' : 'gap-1',
      nameClass: rowsNeeded <= 3 ? 'text-[7.5px]' : 'text-[6.5px]',
      pctClass: rowsNeeded <= 3 ? 'text-[7.5px]' : 'text-[7px]',
      metaClass: 'text-[6px]',
      showRankLine: rowsNeeded <= 4,
      hslcLimit: 12,
      hsLimit: 12
    };
  }

  if (density === 'dense') {
    return {
      cols: 6,
      photoSize: 30,
      cardPadding: 'px-0.5 py-0.5',
      gapClass: 'gap-[3px]',
      nameClass: 'text-[6px]',
      pctClass: 'text-[6px]',
      metaClass: 'text-[5px]',
      showRankLine: total <= 24,
      hslcLimit: 18,
      hsLimit: 18
    };
  }

  // AUTO (Best Fit) inside the 383px Left Back Cover Half
  let cols = 4;
  if (total <= 4) cols = 2;
  else if (total <= 6) cols = 3;
  else if (total <= 16) cols = 4;
  else if (total <= 25) cols = 5;
  else cols = 6;

  const hslcRows = hslcCount > 0 ? Math.ceil(hslcCount / cols) : 0;
  const hsRows = hsCount > 0 ? Math.ceil(hsCount / cols) : 0;
  const totalRows = Math.max(1, hslcRows + hsRows);
  const bothSections = hslcCount > 0 && hsCount > 0;
  const availableHeight = 365 - (bothSections ? 38 : 22);
  const maxRowHeight = Math.floor(availableHeight / totalRows);

  const showRankLine = maxRowHeight >= 60;
  const chromeHeight = showRankLine ? 32 : 22;
  const photoSize = Math.max(24, Math.min(58, maxRowHeight - chromeHeight));

  if (totalRows <= 2) {
    return {
      cols,
      photoSize,
      cardPadding: 'p-1',
      gapClass: 'gap-1.5',
      nameClass: 'text-[8px]',
      pctClass: 'text-[8px]',
      metaClass: 'text-[6.5px]',
      showRankLine,
      hslcLimit: 24,
      hsLimit: 24
    };
  }
  if (totalRows === 3) {
    return {
      cols,
      photoSize,
      cardPadding: 'px-0.5 py-1',
      gapClass: 'gap-1',
      nameClass: 'text-[7px]',
      pctClass: 'text-[7.5px]',
      metaClass: 'text-[6px]',
      showRankLine,
      hslcLimit: 24,
      hsLimit: 24
    };
  }
  if (totalRows === 4) {
    return {
      cols,
      photoSize,
      cardPadding: 'px-0.5 py-0.5',
      gapClass: 'gap-1',
      nameClass: 'text-[6.5px]',
      pctClass: 'text-[6.5px]',
      metaClass: 'text-[5.5px]',
      showRankLine,
      hslcLimit: 30,
      hsLimit: 30
    };
  }
  return {
    cols,
    photoSize,
    cardPadding: 'px-0.5 py-0.5',
    gapClass: 'gap-[3px]',
    nameClass: 'text-[6px]',
    pctClass: 'text-[6px]',
    metaClass: 'text-[5px]',
    showRankLine,
    hslcLimit: 36,
    hsLimit: 36
  };
}

function getGridColsClass(cols: number): string {
  switch (cols) {
    case 2:
      return 'grid-cols-2';
    case 3:
      return 'grid-cols-3';
    case 4:
      return 'grid-cols-4';
    case 5:
      return 'grid-cols-5';
    case 6:
      return 'grid-cols-6';
    case 7:
      return 'grid-cols-7';
    case 8:
      return 'grid-cols-8';
    case 9:
      return 'grid-cols-9';
    case 10:
      return 'grid-cols-10';
    default:
      return 'grid-cols-6';
  }
}

interface TopperPortraitTileProps {
  topper: Topper;
  isInkSaver: boolean;
  accent: 'hslc' | 'hs';
  layout: BackGridLayout;
}

function TopperPortraitTile({ topper, isInkSaver, accent, layout }: TopperPortraitTileProps) {
  const badgeText = getShortStreamBadge(topper.stream);
  const subLabel = topper.rank || badgeText;

  return (
    <div
      className={cn(
        'flex flex-col items-center text-center rounded-[5px] border min-w-0 overflow-hidden',
        layout.cardPadding,
        isInkSaver
          ? 'bg-white border-slate-400'
          : accent === 'hslc'
            ? 'bg-white/95 border-indigo-200/90'
            : 'bg-white/95 border-amber-200/90'
      )}
    >
      <div
        style={{
          width: `${layout.photoSize}px`,
          height: `${Math.round(layout.photoSize * 1.04)}px`
        }}
        className={cn(
          'rounded-[4px] overflow-hidden border flex items-center justify-center shrink-0 mb-0.5',
          isInkSaver
            ? 'border-slate-700 bg-slate-100'
            : accent === 'hslc'
              ? 'border-indigo-400 bg-indigo-50'
              : 'border-amber-400 bg-amber-50'
        )}
      >
        {topper.imageUrl ? (
          <img
            src={topper.imageUrl}
            alt={topper.name}
            className={cn('w-full h-full object-cover object-top', isInkSaver && 'grayscale')}
            referrerPolicy="no-referrer"
          />
        ) : (
          <span
            className={cn(
              'font-bold tracking-tight',
              layout.photoSize >= 44 ? 'text-[11px]' : 'text-[8.5px]',
              isInkSaver
                ? 'text-slate-800'
                : accent === 'hslc'
                  ? 'text-indigo-700'
                  : 'text-amber-700'
            )}
          >
            {getInitials(topper.name)}
          </span>
        )}
      </div>

      <div className={cn('font-bold text-slate-900 leading-tight truncate w-full', layout.nameClass)}>
        {topper.name}
      </div>

      <div className="flex items-center justify-center gap-0.5 leading-tight w-full">
        <span
          className={cn(
            'font-extrabold font-mono tabular-nums',
            layout.pctClass,
            isInkSaver
              ? 'text-slate-900'
              : accent === 'hslc'
                ? 'text-indigo-700'
                : 'text-amber-700'
          )}
        >
          {topper.percentage}
        </span>
        {topper.year && (
          <span className={cn('text-slate-500 font-mono leading-none', layout.metaClass)}>
            ·{topper.year.slice(-2)}
          </span>
        )}
      </div>

      {layout.showRankLine && (
        <div className={cn('font-medium text-slate-600 leading-tight truncate w-full', layout.metaClass)}>
          {subLabel}
        </div>
      )}
    </div>
  );
}

interface SingleAnnualFeeCardProps {
  item: FeeCardSheetItem;
  schoolName: string;
  schoolAddress: string;
  schoolPhone: string;
  logoUrl: string | null;
  principalSignatureUrl?: string;
  config: FeeCardConfig;
}

/**
 * FULL-WIDTH 2-COLUMN FRONT CARD (766×534px):
 * - Top full-width school header (white high-contrast, sharp in BOTH Color & B&W laser print)
 * - Left column: Session → Adm No. → Class → Student's Other Details (+ Photo) → Fee Due table (Session Fee, Tuition Fee, Previous Balance, Total)
 * - Right column: Unique Page No. → Fees Paid table (Date, Amount (Rs), Balance (Rs), Collector) → Signatures
 */
export function SingleAnnualFeeCard({
  item,
  schoolName,
  schoolAddress,
  schoolPhone,
  logoUrl,
  principalSignatureUrl,
  config
}: SingleAnnualFeeCardProps) {
  const isInkSaver = config.theme === 'inksaver';
  const student = item.student;
  const rollText = student ? formatSerialRoll(student.roll) : '';
  const classText = student
    ? `${student.class || ''}${student.section ? ` - ${student.section}` : ''}`
    : '';
  const guardianText = student?.parentName && student.parentName !== '-' ? student.parentName : '';
  const motherText = student?.motherName && student.motherName !== '-' ? student.motherName : '';
  const studentPhoto = config.showStudentPhoto ? getStudentRealPhoto(student) : null;

  // Fee Due calculation (shows exact entered values; blank if unset so office can handwrite)
  const parseAmt = (v?: string) => {
    const cleaned = (v || '').replace(/[^0-9.]/g, '');
    if (!cleaned) return null;
    const n = parseFloat(cleaned);
    return Number.isFinite(n) ? n : null;
  };

  const sessionFeeNum = parseAmt(config.sessionFee);
  const tuitionFeeNum = parseAmt(config.defaultTuition);
  const prevBalNum = parseAmt(config.previousBalance);
  const hasAnyDue = sessionFeeNum !== null || tuitionFeeNum !== null || prevBalNum !== null;
  const totalDue = hasAnyDue ? (sessionFeeNum || 0) + (tuitionFeeNum || 0) + (prevBalNum || 0) : null;

  // Build 14 writable rows for the Fees Paid table
  const PAID_ROWS = 14;
  const paidRows: FeeCardPaidEntry[] = Array.from({ length: PAID_ROWS }).map((_, idx) => {
    const existing = item.paidEntries?.[idx];
    return existing || { date: '', amount: '', balance: '', collector: '' };
  });

  const totalAutoPaid = (item.paidEntries || []).reduce((sum, entry) => {
    const val = parseAmt(entry.amount);
    return val !== null ? sum + val : sum;
  }, 0);

  const fmtRs = (num: number) => Math.round(num).toLocaleString('en-IN');

  const borderStrong = isInkSaver ? 'border-black' : 'border-indigo-950';
  const borderMid = isInkSaver ? 'border-slate-900' : 'border-slate-800';
  const borderSoft = isInkSaver ? 'border-slate-800' : 'border-slate-600';
  const headBg = isInkSaver ? 'bg-slate-100 text-slate-950' : 'bg-indigo-50 text-indigo-950';

  return (
    <div
      className={cn(
        'w-[766px] h-[534px] flex rounded-lg overflow-hidden bg-white box-border relative border-[1.5px]',
        borderStrong
      )}
    >
      {/* EXACT 50% CENTER VERTICAL FOLD LINE (x = 383px — zero width asymmetry) */}
      <div
        className={cn(
          'absolute left-1/2 top-0 bottom-0 -translate-x-1/2 border-l border-dashed pointer-events-none z-10',
          isInkSaver ? 'border-slate-500' : 'border-slate-400'
        )}
      />
      {config.showCutGuides && (
        <>
          <div className="absolute left-1/2 top-0 -translate-x-1/2 h-[8px] border-l-[1.5px] border-slate-700 pointer-events-none z-10" />
          <div className="absolute left-1/2 bottom-0 -translate-x-1/2 h-[8px] border-l-[1.5px] border-slate-700 pointer-events-none z-10" />
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-0.5 py-1 text-[5.5px] font-bold uppercase tracking-widest text-slate-400 [writing-mode:vertical-rl] rotate-180 select-none pointer-events-none z-10">
            Fold Here
          </span>
        </>
      )}

      {/* LEFT HALF (EXACT 50% = 383px): School Header -> Session -> Adm No -> Class -> Other Details (+ Photo) -> Fee Due Table */}
      <div className="w-1/2 h-full box-border px-[12px] py-[10px] flex flex-col gap-1.5 min-w-0 min-h-0">
        {/* High-Contrast B&W-Friendly School Header (stays cleanly on Left Half — never creased on fold) */}
        <div
          className={cn(
            'bg-white pb-1.5 pt-1 flex items-center gap-2 shrink-0 border-t-[3px] border-b-[2px]',
            borderStrong
          )}
        >
          <div
            className={cn(
              'w-9 h-9 rounded-full flex items-center justify-center shrink-0 overflow-hidden bg-white border-[1.5px]',
              borderStrong
            )}
          >
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={schoolName}
                className={cn('w-6.5 h-6.5 object-contain', isInkSaver && 'grayscale')}
                referrerPolicy="no-referrer"
              />
            ) : (
              <GraduationCap className="w-5 h-5 text-slate-950" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <h2 className="text-[12.5px] font-black tracking-tight uppercase leading-tight truncate text-slate-950">
              {schoolName || 'Bhogamur Jatiya Vidya Niketon'}
            </h2>
            <p className="text-[7.5px] font-semibold leading-tight truncate mt-0.5 text-slate-700">
              {schoolAddress || 'Goreswar, Assam'}
              {schoolPhone ? ` · ${schoolPhone}` : ''}
            </p>
          </div>
        </div>

        {/* 1. SESSION (TOP) */}
        <div
          className={cn(
            'rounded-[5px] border-[1.5px] px-2.5 py-1 flex items-center justify-between shrink-0',
            borderStrong,
            headBg
          )}
        >
          <span className="text-[8.5px] font-black uppercase tracking-wider">Session</span>
          <span className="text-[12px] font-black font-mono tabular-nums tracking-tight">
            {config.session || '2026-27'}
          </span>
        </div>

        {/* 2. ADM NO. & 3. CLASS (Exact Requested Order) */}
        <div className={cn('rounded-[5px] border-[1.5px] overflow-hidden shrink-0', borderStrong)}>
          <div className={cn('grid grid-cols-12 border-b bg-white', borderSoft)}>
            <div className={cn('col-span-4 px-2 py-1 text-[8px] font-bold uppercase tracking-wide text-slate-700 border-r bg-slate-50', borderSoft)}>
              Adm No.
            </div>
            <div className="col-span-8 px-2 py-1 text-[10px] font-mono font-black text-slate-950 truncate tabular-nums">
              {student?.id || ''}
            </div>
          </div>
          <div className="grid grid-cols-12 bg-white">
            <div className={cn('col-span-4 px-2 py-1 text-[8px] font-bold uppercase tracking-wide text-slate-700 border-r bg-slate-50', borderSoft)}>
              Class
            </div>
            <div className="col-span-8 px-2 py-1 text-[10px] font-black text-slate-950 truncate flex items-center justify-between gap-2">
              <span className="truncate">{classText}</span>
              {rollText && (
                <span className="text-[8.5px] font-mono font-bold text-slate-800 shrink-0 tabular-nums">
                  Roll: {rollText}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 4. STUDENT'S OTHER DETAILS + PASSPORT PHOTO */}
        <div className="flex items-stretch gap-1.5 shrink-0">
          <div className={cn('flex-1 min-w-0 rounded-[5px] border-[1.5px] overflow-hidden flex flex-col justify-between text-[8.5px]', borderStrong)}>
            <div className={cn('px-2 py-1 border-b bg-white flex items-baseline gap-1 min-w-0', borderSoft)}>
              <span className="text-[7px] font-bold uppercase text-slate-600 shrink-0">Student:</span>
              <span className="font-black text-slate-950 truncate">{student?.name || ''}</span>
            </div>
            <div className={cn('px-2 py-1 border-b bg-white flex items-baseline gap-1 min-w-0', borderSoft)}>
              <span className="text-[7px] font-bold uppercase text-slate-600 shrink-0">Guardian:</span>
              <span className="font-semibold text-slate-900 truncate">{guardianText}</span>
            </div>
            <div className={cn('px-2 py-1 border-b bg-white flex items-baseline gap-1 min-w-0', borderSoft)}>
              <span className="text-[7px] font-bold uppercase text-slate-600 shrink-0">Mother:</span>
              <span className="font-medium text-slate-900 truncate">{motherText}</span>
            </div>
            <div className="px-2 py-1 bg-white flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-baseline gap-1 min-w-0">
                <span className="text-[7px] font-bold uppercase text-slate-600 shrink-0">Phone:</span>
                <span className="font-mono font-semibold text-slate-950 truncate tabular-nums">{student?.phone || ''}</span>
              </div>
              {!rollText && (
                <div className="flex items-baseline gap-1 shrink-0">
                  <span className="text-[7px] font-bold uppercase text-slate-600">Roll:</span>
                  <span className="inline-block w-6 border-b border-slate-300" />
                </div>
              )}
            </div>
          </div>

          {config.showStudentPhoto && (
            <div
              className={cn(
                'w-[60px] rounded-[5px] overflow-hidden shrink-0 border-[1.5px] flex items-center justify-center bg-white',
                borderStrong
              )}
            >
              {studentPhoto ? (
                <img
                  src={studentPhoto}
                  alt={student?.name || 'Student photo'}
                  className={cn('w-full h-full object-cover object-top', isInkSaver && 'grayscale')}
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="text-[7px] font-bold uppercase tracking-wide text-slate-400 text-center leading-tight px-1">
                  Paste Photo
                </span>
              )}
            </div>
          )}
        </div>

        {/* 5. FEE DUE FOR {SESSION} TABLE (Session Fee, Tuition Fee, Previous Balance, Total) */}
        <div className={cn('flex-1 rounded-[5px] overflow-hidden border-[1.5px] flex flex-col min-h-0', borderStrong)}>
          <table className="w-full h-full border-collapse table-fixed">
            <thead>
              <tr className={cn('h-[24px] text-[8.5px] font-black uppercase tracking-wide', headBg)}>
                <th className={cn('px-2 text-left border-b-[1.5px] border-r', borderStrong)}>
                  Fee Due for {config.session || '2026-27'}
                </th>
                <th className={cn('w-[96px] px-2 text-right border-b-[1.5px]', borderStrong)}>Amount (Rs)</th>
              </tr>
            </thead>
            <tbody className="text-[9px]">
              <tr className="bg-white">
                <td className={cn('px-2 font-bold text-slate-900 border-b border-r', borderSoft)}>
                  Session Fee
                </td>
                <td className={cn('px-2 text-right font-mono font-bold text-slate-950 tabular-nums border-b', borderSoft)}>
                  {sessionFeeNum !== null ? fmtRs(sessionFeeNum) : ''}
                </td>
              </tr>
              <tr className="bg-white">
                <td className={cn('px-2 font-bold text-slate-900 border-b border-r', borderSoft)}>
                  Tuition Fee
                </td>
                <td className={cn('px-2 text-right font-mono font-bold text-slate-950 tabular-nums border-b', borderSoft)}>
                  {tuitionFeeNum !== null ? fmtRs(tuitionFeeNum) : ''}
                </td>
              </tr>
              <tr className="bg-white">
                <td className={cn('px-2 font-bold text-slate-900 border-b border-r', borderSoft)}>
                  Previous Balance
                </td>
                <td className={cn('px-2 text-right font-mono font-bold text-slate-950 tabular-nums border-b', borderSoft)}>
                  {prevBalNum !== null ? fmtRs(prevBalNum) : ''}
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr className={cn('h-[26px] border-t-[1.5px] text-[10px] font-black', borderStrong, headBg)}>
                <td className={cn('px-2 uppercase tracking-wide border-r', borderMid)}>
                  Total
                </td>
                <td className="px-2 text-right font-mono tabular-nums">
                  {totalDue !== null ? `₹${fmtRs(totalDue)}` : ''}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Guardian Note */}
        <div className="text-[7px] text-slate-700 leading-snug shrink-0">
          <p className="line-clamp-2">
            <strong className="text-slate-950">Note:</strong> {config.guardianNote}
            {config.officeTiming ? ` (${config.officeTiming})` : ''}
          </p>
        </div>
      </div>

      {/* RIGHT HALF (EXACT 50% = 383px): Annual Fee Card Badge + Unique Page No. -> Fees Paid Table -> Signatures */}
      <div className="w-1/2 h-full box-border px-[12px] py-[10px] flex flex-col gap-1.5 min-w-0 min-h-0">
        {/* TOP STRIP: FEE CARD TITLE & UNIQUE PAGE NO. */}
        <div
          className={cn(
            'rounded-[5px] border-[1.5px] px-2.5 py-1.5 flex items-center justify-between gap-2 shrink-0',
            borderStrong,
            headBg
          )}
        >
          <div className="flex flex-col leading-tight min-w-0">
            <span className="text-[9.5px] font-black uppercase tracking-wider truncate">
              Annual Fee Card
            </span>
            <span className="text-[6.5px] font-semibold text-slate-600 uppercase tracking-wide truncate">
              Fees Paid Record · Keep Safe
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[7.5px] font-bold uppercase tracking-wide text-slate-700">Page No.:</span>
            <span
              className={cn(
                'px-2 py-0.5 rounded bg-white border font-mono font-black text-[11px] tabular-nums tracking-tight text-slate-950',
                borderStrong
              )}
            >
              {item.pageNo}
            </span>
          </div>
        </div>

        {/* FEES PAID TABLE (Date, Amount (Rs), Balance (Rs), Collector) */}
        <div className={cn('flex-1 rounded-[5px] overflow-hidden border-[1.5px] flex flex-col min-h-0', borderStrong)}>
          <table className="w-full h-full border-collapse table-fixed">
            <thead>
              <tr className={cn('h-[24px] text-[8.5px] font-black uppercase tracking-tight', headBg)}>
                <th className={cn('w-[70px] px-1 text-center border-b-[1.5px] border-r', borderStrong)}>
                  Date
                </th>
                <th className={cn('w-[76px] px-1 text-center border-b-[1.5px] border-r', borderStrong)}>
                  Amount (Rs)
                </th>
                <th className={cn('w-[78px] px-1 text-center border-b-[1.5px] border-r', borderStrong)}>
                  Balance (Rs)
                </th>
                <th className={cn('px-1 text-center border-b-[1.5px]', borderStrong)}>
                  Collector
                </th>
              </tr>
            </thead>
            <tbody className="text-[8.5px]">
              {paidRows.map((row, idx) => (
                <tr
                  key={`paid-row-${idx}`}
                  className={cn(
                    idx % 2 === 1 && !isInkSaver ? 'bg-slate-50/55' : 'bg-white'
                  )}
                >
                  <td className={cn('px-1 text-center font-mono tabular-nums text-[7.5px] text-slate-900 border-b border-r truncate', borderSoft)}>
                    {row.date}
                  </td>
                  <td className={cn('px-1.5 text-right font-mono font-bold tabular-nums text-slate-950 border-b border-r', borderSoft)}>
                    {row.amount}
                  </td>
                  <td className={cn('px-1.5 text-right font-mono font-semibold tabular-nums text-slate-900 border-b border-r', borderSoft)}>
                    {row.balance}
                  </td>
                  <td className={cn('px-1 text-center text-[7px] font-semibold text-slate-800 border-b truncate', borderSoft)}>
                    {row.collector}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className={cn('h-[22px] border-t-[1.5px] text-[8.5px] font-black', borderStrong, headBg)}>
                <td className={cn('px-1 text-center uppercase border-r', borderMid)}>
                  Total
                </td>
                <td className={cn('px-1.5 text-right font-mono tabular-nums border-r', borderMid)}>
                  {totalAutoPaid > 0 ? `₹${fmtRs(totalAutoPaid)}` : ''}
                </td>
                <td colSpan={2} className="px-1.5 text-[6.5px] font-semibold text-slate-700 text-center">
                  Turn over for Board Toppers
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* 3-COLUMN SIGNATURE BLOCK */}
        <div className="grid grid-cols-3 gap-3 pt-4 shrink-0 text-center text-[7.5px] font-bold text-slate-800">
          <div className={cn('border-t pt-0.5', borderMid)}>Guardian Sign</div>
          <div className={cn('border-t pt-0.5', borderMid)}>Cashier / Seal</div>
          <div className={cn('border-t pt-0.5 relative', borderMid)}>
            {principalSignatureUrl && (
              <img
                src={principalSignatureUrl}
                alt="Principal signature"
                className={cn(
                  'h-5 object-contain absolute bottom-3 left-1/2 -translate-x-1/2 mix-blend-multiply',
                  isInkSaver && 'grayscale'
                )}
                referrerPolicy="no-referrer"
              />
            )}
            <span>Principal</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function computeCoverTopperGrid(count: number): BackGridLayout {
  if (count <= 1) {
    return {
      cols: 1,
      photoSize: 102,
      cardPadding: 'p-1.5',
      gapClass: 'gap-2',
      nameClass: 'text-[10px]',
      pctClass: 'text-[9.5px]',
      metaClass: 'text-[7.5px]',
      showRankLine: true,
      hslcLimit: 1,
      hsLimit: 1
    };
  }
  if (count === 2) {
    return {
      cols: 2,
      photoSize: 82,
      cardPadding: 'p-1.5',
      gapClass: 'gap-2',
      nameClass: 'text-[9px]',
      pctClass: 'text-[8.5px]',
      metaClass: 'text-[7px]',
      showRankLine: true,
      hslcLimit: 2,
      hsLimit: 2
    };
  }
  if (count === 3) {
    return {
      cols: 3,
      photoSize: 70,
      cardPadding: 'p-1',
      gapClass: 'gap-1.5',
      nameClass: 'text-[8px]',
      pctClass: 'text-[8px]',
      metaClass: 'text-[6.5px]',
      showRankLine: true,
      hslcLimit: 3,
      hsLimit: 3
    };
  }
  if (count === 4) {
    return {
      cols: 2,
      photoSize: 54,
      cardPadding: 'px-1.5 py-1',
      gapClass: 'gap-1.5',
      nameClass: 'text-[8px]',
      pctClass: 'text-[8px]',
      metaClass: 'text-[6.5px]',
      showRankLine: true,
      hslcLimit: 4,
      hsLimit: 4
    };
  }
  if (count <= 6) {
    return {
      cols: 3,
      photoSize: 50,
      cardPadding: 'px-1 py-1',
      gapClass: 'gap-1.5',
      nameClass: 'text-[7.5px]',
      pctClass: 'text-[7.5px]',
      metaClass: 'text-[6px]',
      showRankLine: true,
      hslcLimit: 6,
      hsLimit: 6
    };
  }
  if (count <= 8) {
    return {
      cols: 4,
      photoSize: 44,
      cardPadding: 'px-0.5 py-1',
      gapClass: 'gap-1',
      nameClass: 'text-[7px]',
      pctClass: 'text-[7px]',
      metaClass: 'text-[6px]',
      showRankLine: true,
      hslcLimit: 8,
      hsLimit: 8
    };
  }
  if (count <= 12) {
    return {
      cols: 4,
      photoSize: 34,
      cardPadding: 'px-0.5 py-0.5',
      gapClass: 'gap-1',
      nameClass: 'text-[6.5px]',
      pctClass: 'text-[6.5px]',
      metaClass: 'text-[5.5px]',
      showRankLine: false,
      hslcLimit: 12,
      hsLimit: 12
    };
  }
  return {
    cols: 6,
    photoSize: 28,
    cardPadding: 'px-0.5 py-0.5',
    gapClass: 'gap-[3px]',
    nameClass: 'text-[5.8px]',
    pctClass: 'text-[5.8px]',
    metaClass: 'text-[5px]',
    showRankLine: false,
    hslcLimit: 18,
    hsLimit: 18
  };
}

interface SingleToppersBackCardProps {
  item?: FeeCardSheetItem;
  schoolName: string;
  schoolAddress: string;
  schoolPhone: string;
  logoUrl: string | null;
  hslcToppers: Topper[];
  hsToppers: Topper[];
  coverToppers?: Topper[];
  config: FeeCardConfig;
}

/**
 * FULL-WIDTH 2-COLUMN BACK SHEET CARD (766×534px = exact 383px | 383px booklet cover spread):
 * - LEFT HALF (Outside Back Cover): "Our Pride · Board Toppers" (HSLC & HS economical photo grid + Admission Open)
 * - RIGHT HALF (Outside Front Cover): Top "FEES CARD" title + School Logo/Name + Selected Toppers photo grid + student details
 */
export function SingleToppersBackCard({
  item,
  schoolName,
  schoolAddress,
  schoolPhone,
  logoUrl,
  hslcToppers,
  hsToppers,
  coverToppers,
  config
}: SingleToppersBackCardProps) {
  const isInkSaver = config.theme === 'inksaver';
  const layout = computeBackGridLayout(hslcToppers.length, hsToppers.length, config.backDensity);
  const visibleHslc = hslcToppers.slice(0, layout.hslcLimit);
  const visibleHs = hsToppers.slice(0, layout.hsLimit);
  const totalShown = visibleHslc.length + visibleHs.length;

  const selectedCoverList = (coverToppers || []).slice(0, 18);
  const coverLayout = computeCoverTopperGrid(selectedCoverList.length);

  const student = item?.student;
  const classText = student
    ? `${student.class || ''}${student.section ? ` - ${student.section}` : ''}`
    : '';
  const rollText = student ? formatSerialRoll(student.roll) : '';
  const guardianText = student?.parentName && student.parentName !== '-' ? student.parentName : '';

  const borderStrong = isInkSaver ? 'border-black' : 'border-indigo-950';
  const borderMid = isInkSaver ? 'border-slate-900' : 'border-slate-800';
  const borderSoft = isInkSaver ? 'border-slate-800' : 'border-slate-600';

  return (
    <div
      className={cn(
        'w-[766px] h-[534px] flex rounded-lg overflow-hidden box-border relative bg-white border-[1.5px]',
        borderStrong
      )}
    >
      {/* EXACT 50% CENTER VERTICAL FOLD LINE (matches Front Sheet x = 383px) */}
      <div
        className={cn(
          'absolute left-1/2 top-0 bottom-0 -translate-x-1/2 border-l border-dashed pointer-events-none z-10',
          isInkSaver ? 'border-slate-500' : 'border-slate-400'
        )}
      />
      {config.showCutGuides && (
        <>
          <div className="absolute left-1/2 top-0 -translate-x-1/2 h-[8px] border-l-[1.5px] border-slate-700 pointer-events-none z-10" />
          <div className="absolute left-1/2 bottom-0 -translate-x-1/2 h-[8px] border-l-[1.5px] border-slate-700 pointer-events-none z-10" />
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-0.5 py-1 text-[5.5px] font-bold uppercase tracking-widest text-slate-400 [writing-mode:vertical-rl] rotate-180 select-none pointer-events-none z-10">
            Fold Here
          </span>
        </>
      )}

      {/* LEFT HALF (EXACT 50% = 383px): OUTSIDE BACK COVER — OUR PRIDE · BOARD TOPPERS */}
      <div
        className={cn(
          'w-1/2 h-full box-border px-[11px] py-[10px] flex flex-col min-w-0 min-h-0 overflow-hidden',
          isInkSaver
            ? 'bg-white'
            : 'bg-gradient-to-b from-indigo-50/75 via-white to-amber-50/60'
        )}
      >
        {/* Toppers Header */}
        <div
          className={cn(
            'rounded-md px-2 py-1.5 text-center shrink-0',
            isInkSaver
              ? 'border-[1.5px] border-slate-900 bg-white text-slate-950'
              : 'bg-gradient-to-r from-indigo-950 via-blue-900 to-indigo-950 text-white'
          )}
        >
          <div className="flex items-center justify-center gap-1">
            <Award className={cn('w-3 h-3 shrink-0', isInkSaver ? 'text-slate-950' : 'text-amber-300')} />
            <h3 className="text-[10.5px] font-black uppercase tracking-wider leading-none truncate">
              Our Pride · Board Toppers
            </h3>
            <Award className={cn('w-3 h-3 shrink-0', isInkSaver ? 'text-slate-950' : 'text-amber-300')} />
          </div>
          <p className={cn('text-[6.8px] mt-0.5 leading-tight truncate', isInkSaver ? 'text-slate-700' : 'text-indigo-100')}>
            Celebrating Merit in HSLC &amp; Higher Secondary Examinations
            {totalShown > 0 ? ` · ${totalShown} Achievers` : ''}
          </p>
        </div>

        {/* Economical HSLC & HS Photo Grids */}
        <div className="mt-1.5 flex-1 flex flex-col justify-evenly min-h-0 overflow-hidden gap-1.5">
          {(visibleHslc.length > 0 || visibleHs.length === 0) && (
            <div className="flex flex-col min-h-0">
              <div className="flex items-center justify-between mb-1 px-0.5 shrink-0">
                <div className="flex items-center gap-1">
                  <Star
                    className={cn(
                      'w-2.5 h-2.5 shrink-0',
                      isInkSaver ? 'text-slate-900' : 'text-indigo-600 fill-indigo-600'
                    )}
                  />
                  <span
                    className={cn(
                      'text-[8px] font-extrabold uppercase tracking-wider',
                      isInkSaver ? 'text-slate-950' : 'text-indigo-950'
                    )}
                  >
                    HSLC Toppers (Class X)
                  </span>
                </div>
                <span className={cn('text-[6.5px] font-semibold uppercase', isInkSaver ? 'text-slate-600' : 'text-indigo-600')}>
                  SEBA Board
                </span>
              </div>

              {visibleHslc.length > 0 ? (
                <div className={cn('grid', getGridColsClass(layout.cols), layout.gapClass)}>
                  {visibleHslc.map((t) => (
                    <div key={t.id} className="contents">
                      <TopperPortraitTile topper={t} isInkSaver={isInkSaver} accent="hslc" layout={layout} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-md border border-dashed border-slate-300 px-2 py-6 text-center text-[8.5px] text-slate-400">
                  Add HSLC toppers &amp; photos from Toppers tab
                </div>
              )}
            </div>
          )}

          {(visibleHs.length > 0 || visibleHslc.length === 0) && (
            <div className="flex flex-col min-h-0">
              <div className="flex items-center justify-between mb-1 px-0.5 shrink-0">
                <div className="flex items-center gap-1">
                  <Star
                    className={cn(
                      'w-2.5 h-2.5 shrink-0',
                      isInkSaver ? 'text-slate-900' : 'text-amber-500 fill-amber-500'
                    )}
                  />
                  <span
                    className={cn(
                      'text-[8px] font-extrabold uppercase tracking-wider',
                      isInkSaver ? 'text-slate-950' : 'text-amber-950'
                    )}
                  >
                    HS Toppers (Class XII)
                  </span>
                </div>
                <span className={cn('text-[6.5px] font-semibold uppercase', isInkSaver ? 'text-slate-600' : 'text-amber-700')}>
                  Sci · Arts · Com
                </span>
              </div>

              {visibleHs.length > 0 ? (
                <div className={cn('grid', getGridColsClass(layout.cols), layout.gapClass)}>
                  {visibleHs.map((t) => (
                    <div key={t.id} className="contents">
                      <TopperPortraitTile topper={t} isInkSaver={isInkSaver} accent="hs" layout={layout} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-md border border-dashed border-slate-300 px-2 py-6 text-center text-[8.5px] text-slate-400">
                  Add HS toppers &amp; photos from Toppers tab
                </div>
              )}
            </div>
          )}
        </div>

        {/* Compact Trust Strip & Admission Open Banner */}
        <div className="mt-1.5 shrink-0 space-y-1">
          <div
            className={cn(
              'grid grid-cols-3 divide-x rounded border py-0.5 text-center',
              isInkSaver
                ? 'border-slate-700 divide-slate-400 bg-slate-50'
                : 'border-indigo-200 divide-indigo-200 bg-white/95'
            )}
          >
            <div className="px-1">
              <div className="text-[7px] font-bold text-slate-900 leading-tight">Experienced</div>
              <div className="text-[5.8px] text-slate-500 leading-tight">Faculty</div>
            </div>
            <div className="px-1">
              <div className="text-[7px] font-bold text-slate-900 leading-tight">Disciplined</div>
              <div className="text-[5.8px] text-slate-500 leading-tight">Care &amp; Values</div>
            </div>
            <div className="px-1">
              <div className="text-[7px] font-bold text-slate-900 leading-tight">Result Focused</div>
              <div className="text-[5.8px] text-slate-500 leading-tight">Top Ranks</div>
            </div>
          </div>

          {config.showAdmissionCta && (
            <div
              className={cn(
                'rounded-md px-2 py-1 text-center',
                isInkSaver
                  ? 'border-[1.5px] border-slate-900 bg-slate-100 text-slate-950'
                  : 'bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white'
              )}
            >
              <div className="text-[9px] font-black uppercase tracking-wide leading-tight">
                {config.admissionTitle || 'Admission Open'}
              </div>
              <div className={cn('text-[6.5px] font-semibold leading-tight mt-0.5', isInkSaver ? 'text-slate-700' : 'text-amber-50')}>
                {config.admissionSubtitle || `Session ${config.session} · Nursery to Class XII`}
              </div>
              {(schoolPhone || schoolAddress) && (
                <div className={cn('mt-0.5 flex items-center justify-center gap-2 text-[6.5px] font-semibold flex-wrap', isInkSaver ? 'text-slate-900' : 'text-white')}>
                  {schoolPhone && (
                    <span className="inline-flex items-center gap-0.5 font-mono">
                      <Phone className="w-2 h-2" />
                      {schoolPhone}
                    </span>
                  )}
                  {schoolAddress && (
                    <span className="inline-flex items-center gap-0.5 truncate max-w-[160px]">
                      <MapPin className="w-2 h-2 shrink-0" />
                      <span className="truncate">{schoolAddress}</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT HALF (EXACT 50% = 383px): OUTSIDE FRONT COVER — FEES CARD + SELECTED TOPPERS */}
      <div className="w-1/2 h-full box-border px-[12px] py-[10px] flex flex-col bg-white min-w-0 min-h-0">
        <div
          className={cn(
            'flex-1 rounded-md border-[2px] p-2.5 flex flex-col items-center justify-between text-center bg-white relative min-h-0 overflow-hidden',
            borderStrong
          )}
        >
          {/* Decorative Inner Corner Hairline Frame */}
          <div
            className={cn(
              'w-full flex flex-col items-center border-b-[2px] pb-2 shrink-0',
              borderStrong
            )}
          >
            {/* Top Bold Title: FEES CARD */}
            <div
              className={cn(
                'w-full rounded py-1.5 px-2 mb-2 border-[1.5px] text-center',
                isInkSaver
                  ? 'bg-slate-100 border-slate-900 text-slate-950'
                  : 'bg-amber-100 border-indigo-950 text-indigo-950'
              )}
            >
              <div className="text-[19px] font-black uppercase tracking-[0.18em] leading-none">
                Fees Card
              </div>
              <div className="text-[8px] font-bold uppercase tracking-widest mt-1 text-slate-800 font-mono">
                Session {config.session || '2026-27'}
              </div>
            </div>

            {/* School Logo & Name */}
            <div className="flex items-center justify-center gap-2 w-full">
              <div
                className={cn(
                  'w-9 h-9 rounded-full flex items-center justify-center shrink-0 overflow-hidden bg-white border-[1.5px]',
                  borderStrong
                )}
              >
                {logoUrl ? (
                  <img
                    src={logoUrl}
                    alt={schoolName}
                    className={cn('w-6.5 h-6.5 object-contain', isInkSaver && 'grayscale')}
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <GraduationCap className="w-4.5 h-4.5 text-slate-950" />
                )}
              </div>
              <div className="text-left min-w-0">
                <h2 className="text-[12px] font-black uppercase tracking-tight text-slate-950 leading-tight line-clamp-2">
                  {schoolName || 'Bhogamur Jatiya Vidya Niketon'}
                </h2>
                <p className="text-[7px] font-semibold text-slate-700 leading-tight truncate mt-0.5">
                  {schoolAddress || 'Goreswar, Assam'}
                  {schoolPhone ? ` · ${schoolPhone}` : ''}
                </p>
              </div>
            </div>
          </div>

          {/* CENTER: SELECTED TOPPERS SHOWCASE (NO STUDENT PHOTO) */}
          <div className="w-full flex-1 min-h-0 flex flex-col justify-center items-center py-1.5 overflow-hidden">
            {selectedCoverList.length > 0 ? (
              <div className="w-full flex flex-col items-center gap-1 min-h-0">
                <div className="flex items-center justify-center gap-1 shrink-0">
                  <Star
                    className={cn(
                      'w-2.5 h-2.5 shrink-0',
                      isInkSaver ? 'text-slate-900' : 'text-amber-500 fill-amber-500'
                    )}
                  />
                  <span
                    className={cn(
                      'text-[8px] font-black uppercase tracking-widest',
                      isInkSaver ? 'text-slate-950' : 'text-indigo-950'
                    )}
                  >
                    Our Pride · Top Achievers
                  </span>
                  <Star
                    className={cn(
                      'w-2.5 h-2.5 shrink-0',
                      isInkSaver ? 'text-slate-900' : 'text-amber-500 fill-amber-500'
                    )}
                  />
                </div>
                <div
                  className={cn(
                    'w-full grid items-start justify-items-center',
                    selectedCoverList.length === 1
                      ? 'grid-cols-1'
                      : getGridColsClass(coverLayout.cols),
                    coverLayout.gapClass
                  )}
                >
                  {selectedCoverList.map((t) => (
                    <div
                      key={t.id}
                      className={cn(
                        'w-full min-w-0',
                        selectedCoverList.length === 1 && 'max-w-[165px]'
                      )}
                    >
                      <TopperPortraitTile
                        topper={t}
                        isInkSaver={isInkSaver}
                        accent={isHslcTopper(t) ? 'hslc' : 'hs'}
                        layout={coverLayout}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="w-full rounded-md border border-dashed border-slate-300 px-3 py-8 flex flex-col items-center justify-center text-center gap-1">
                <Award className="w-6 h-6 text-slate-300 print:hidden" />
                <span className="text-[8.5px] font-semibold text-slate-400 print:hidden">
                  Select toppers from the Toppers tab to show on cover
                </span>
                <span className="hidden print:inline text-[9px] font-bold uppercase tracking-widest text-slate-500">
                  Excellence in Education
                </span>
              </div>
            )}

            <div className="mt-1.5 text-[11px] font-black uppercase tracking-tight text-slate-950 leading-tight min-h-[14px] max-w-[300px] truncate shrink-0">
              {student?.name || '____________________________'}
            </div>
          </div>

          {/* STUDENT COVER SUMMARY TABLE */}
          <div className={cn('w-full rounded-[5px] border-[1.5px] overflow-hidden text-left text-[8.5px]', borderStrong)}>
            <div className={cn('grid grid-cols-12 border-b bg-slate-50', borderSoft)}>
              <div className={cn('col-span-6 px-2 py-1 border-r flex items-baseline gap-1 min-w-0', borderSoft)}>
                <span className="text-[7px] font-bold uppercase text-slate-600 shrink-0">Class:</span>
                <span className="font-black text-slate-950 truncate">{classText}</span>
              </div>
              <div className="col-span-6 px-2 py-1 flex items-baseline gap-1 min-w-0">
                <span className="text-[7px] font-bold uppercase text-slate-600 shrink-0">Roll:</span>
                <span className="font-mono font-black text-slate-950 tabular-nums">{rollText}</span>
              </div>
            </div>
            <div className={cn('grid grid-cols-12 border-b bg-white', borderSoft)}>
              <div className={cn('col-span-7 px-2 py-1 border-r flex items-baseline gap-1 min-w-0', borderSoft)}>
                <span className="text-[7px] font-bold uppercase text-slate-600 shrink-0">Adm No.:</span>
                <span className="font-mono font-black text-slate-950 truncate tabular-nums">{student?.id || ''}</span>
              </div>
              <div className="col-span-5 px-2 py-1 flex items-baseline gap-1 min-w-0">
                <span className="text-[7px] font-bold uppercase text-slate-600 shrink-0">Page:</span>
                <span className="font-mono font-black text-slate-950 truncate tabular-nums">{item?.pageNo || ''}</span>
              </div>
            </div>
            <div className="px-2 py-1 bg-white flex items-baseline justify-between gap-2 min-w-0">
              <div className="flex items-baseline gap-1 min-w-0">
                <span className="text-[7px] font-bold uppercase text-slate-600 shrink-0">Guardian:</span>
                <span className="font-semibold text-slate-900 truncate">{guardianText}</span>
              </div>
              {student?.phone && (
                <span className="font-mono text-[8px] font-semibold text-slate-900 shrink-0 tabular-nums">
                  {student.phone}
                </span>
              )}
            </div>
          </div>

          {/* BOTTOM COVER INSTRUCTION */}
          <div className="w-full pt-2 mt-1.5 border-t border-dashed border-slate-300 text-[7px] font-semibold text-slate-600 uppercase tracking-wide">
            Please bring this card during every fee payment
          </div>
        </div>
      </div>
    </div>
  );
}

interface A4FeeCardFrontSheetProps {
  sheetIndex: number;
  cards: FeeCardSheetItem[];
  schoolName: string;
  schoolAddress: string;
  schoolPhone: string;
  logoUrl: string | null;
  principalSignatureUrl?: string;
  config: FeeCardConfig;
}

/**
 * Exact symmetrical A4 Portrait sheet (794×1122px):
 * 14px margins on all 4 sides + 534px top + 26px center cut gap + 534px bottom = 1122px.
 * Center cut line lies at EXACTLY y = 561px (50%) for flawless front/back duplex registration!
 */
export function A4FeeCardFrontSheet({
  sheetIndex,
  cards,
  schoolName,
  schoolAddress,
  schoolPhone,
  logoUrl,
  principalSignatureUrl,
  config
}: A4FeeCardFrontSheetProps) {
  return (
    <div
      data-fee-sheet-index={sheetIndex}
      data-fee-sheet-side="front"
      className="w-[794px] h-[1122px] bg-white px-[14px] py-[14px] box-border flex flex-col justify-start shadow-md border border-slate-200 print:shadow-none print:border-none fee-card-a4-sheet relative"
    >
      {/* Duplex Center Alignment Registration Ticks */}
      {config.showCutGuides && (
        <>
          <div className="absolute left-0 top-[561px] -translate-y-1/2 w-[10px] border-t border-slate-500 pointer-events-none" />
          <div className="absolute right-0 top-[561px] -translate-y-1/2 w-[10px] border-t border-slate-500 pointer-events-none" />
        </>
      )}

      {cards[0] ? (
        <SingleAnnualFeeCard
          item={cards[0]}
          schoolName={schoolName}
          schoolAddress={schoolAddress}
          schoolPhone={schoolPhone}
          logoUrl={logoUrl}
          principalSignatureUrl={principalSignatureUrl}
          config={config}
        />
      ) : (
        <div className="w-[766px] h-[534px] rounded-lg border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400 print:invisible">
          Slot 1 empty
        </div>
      )}

      {/* Symmetrical Center Cut Guide (y = 548..574, line at exact 561px) */}
      <div className="h-[26px] flex items-center gap-2 px-2 text-slate-400 select-none shrink-0">
        {config.showCutGuides ? (
          <>
            <Scissors className="w-3 h-3 shrink-0" />
            <div className="flex-1 border-t border-dashed border-slate-400" />
            <span className="text-[7px] font-mono uppercase tracking-wider shrink-0">
              FRONT · Sheet {sheetIndex + 1} · Cut Along Line (2 Cards/A4)
            </span>
            <div className="flex-1 border-t border-dashed border-slate-400" />
            <Scissors className="w-3 h-3 shrink-0 rotate-180" />
          </>
        ) : (
          <div className="flex-1 border-t border-dotted border-slate-200" />
        )}
      </div>

      {cards[1] ? (
        <SingleAnnualFeeCard
          item={cards[1]}
          schoolName={schoolName}
          schoolAddress={schoolAddress}
          schoolPhone={schoolPhone}
          logoUrl={logoUrl}
          principalSignatureUrl={principalSignatureUrl}
          config={config}
        />
      ) : (
        <div className="w-[766px] h-[534px] rounded-lg border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400 print:invisible">
          2nd slot empty — add another student or a blank card to fill this A4 sheet economically
        </div>
      )}
    </div>
  );
}

interface A4FeeCardBackSheetProps {
  sheetIndex: number;
  cards: FeeCardSheetItem[];
  schoolName: string;
  schoolAddress: string;
  schoolPhone: string;
  logoUrl: string | null;
  hslcToppers: Topper[];
  hsToppers: Topper[];
  coverToppers?: Topper[];
  config: FeeCardConfig;
}

/**
 * Exact duplex-aligned BACK sheet matching A4FeeCardFrontSheet millimeter-for-millimeter:
 * - Long-Edge Flip (default book flip): Top aligns to Top, Bottom aligns to Bottom.
 * - Short-Edge Flip (calendar flip): Top flips to Bottom, Bottom flips to Top.
 */
export function A4FeeCardBackSheet({
  sheetIndex,
  cards,
  schoolName,
  schoolAddress,
  schoolPhone,
  logoUrl,
  hslcToppers,
  hsToppers,
  coverToppers,
  config
}: A4FeeCardBackSheetProps) {
  const topItem = config.duplexFlip === 'short-edge' ? cards[1] : cards[0];
  const bottomItem = config.duplexFlip === 'short-edge' ? cards[0] : cards[1];

  return (
    <div
      data-fee-sheet-index={sheetIndex}
      data-fee-sheet-side="back"
      className="w-[794px] h-[1122px] bg-white px-[14px] py-[14px] box-border flex flex-col justify-start shadow-md border border-slate-200 print:shadow-none print:border-none fee-card-a4-sheet relative"
    >
      {/* Matching Duplex Center Alignment Registration Ticks */}
      {config.showCutGuides && (
        <>
          <div className="absolute left-0 top-[561px] -translate-y-1/2 w-[10px] border-t border-slate-500 pointer-events-none" />
          <div className="absolute right-0 top-[561px] -translate-y-1/2 w-[10px] border-t border-slate-500 pointer-events-none" />
        </>
      )}

      {topItem ? (
        <SingleToppersBackCard
          item={topItem}
          schoolName={schoolName}
          schoolAddress={schoolAddress}
          schoolPhone={schoolPhone}
          logoUrl={logoUrl}
          hslcToppers={hslcToppers}
          hsToppers={hsToppers}
          coverToppers={coverToppers}
          config={config}
        />
      ) : (
        <div className="w-[766px] h-[534px] rounded-lg border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400 print:invisible">
          Blank back slot (matches empty front slot for {config.duplexFlip === 'short-edge' ? 'short-edge' : 'long-edge'} flip)
        </div>
      )}

      {/* Symmetrical Center Cut Guide (exact match to Front Sheet y = 561px) */}
      <div className="h-[26px] flex items-center gap-2 px-2 text-slate-400 select-none shrink-0">
        {config.showCutGuides ? (
          <>
            <Scissors className="w-3 h-3 shrink-0" />
            <div className="flex-1 border-t border-dashed border-slate-400" />
            <span className="text-[7px] font-mono uppercase tracking-wider shrink-0">
              OUTSIDE COVER (Toppers | Fees Card) · Sheet {sheetIndex + 1} · {config.duplexFlip === 'short-edge' ? 'Short-Edge Flip' : 'Long-Edge Flip'}
            </span>
            <div className="flex-1 border-t border-dashed border-slate-400" />
            <Scissors className="w-3 h-3 shrink-0 rotate-180" />
          </>
        ) : (
          <div className="flex-1 border-t border-dotted border-slate-200" />
        )}
      </div>

      {bottomItem ? (
        <SingleToppersBackCard
          item={bottomItem}
          schoolName={schoolName}
          schoolAddress={schoolAddress}
          schoolPhone={schoolPhone}
          logoUrl={logoUrl}
          hslcToppers={hslcToppers}
          hsToppers={hsToppers}
          coverToppers={coverToppers}
          config={config}
        />
      ) : (
        <div className="w-[766px] h-[534px] rounded-lg border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400 print:invisible">
          Blank back slot (matches empty front slot for {config.duplexFlip === 'short-edge' ? 'short-edge' : 'long-edge'} flip)
        </div>
      )}
    </div>
  );
}
