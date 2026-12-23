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

export interface FeeCardSheetItem {
  id: string;
  isBlank: boolean;
  student?: Student;
  monthEntries: FeeCardMonthEntry[];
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
 * dedicated 766×534px Back Card (~742×406px available for HSLC + HS topper grids).
 */
function computeBackGridLayout(
  hslcCount: number,
  hsCount: number,
  density: FeeCardBackDensity
): BackGridLayout {
  const total = hslcCount + hsCount;

  if (density === 'showcase') {
    return {
      cols: 4,
      photoSize: 56,
      cardPadding: 'p-1.5',
      gapClass: 'gap-2',
      nameClass: 'text-[9.5px]',
      pctClass: 'text-[9.5px]',
      metaClass: 'text-[7.5px]',
      showRankLine: true,
      hslcLimit: 8,
      hsLimit: 8
    };
  }

  if (density === 'balanced') {
    const rowsNeeded =
      (hslcCount > 0 ? Math.ceil(Math.min(hslcCount, 18) / 6) : 0) +
      (hsCount > 0 ? Math.ceil(Math.min(hsCount, 18) / 6) : 0);
    return {
      cols: 6,
      photoSize: rowsNeeded <= 3 ? 52 : rowsNeeded === 4 ? 44 : 36,
      cardPadding: rowsNeeded <= 3 ? 'p-1.5' : 'px-1 py-1',
      gapClass: rowsNeeded <= 3 ? 'gap-1.5' : 'gap-1',
      nameClass: rowsNeeded <= 3 ? 'text-[8.5px]' : 'text-[7.5px]',
      pctClass: rowsNeeded <= 3 ? 'text-[8.5px]' : 'text-[7.5px]',
      metaClass: 'text-[6.5px]',
      showRankLine: rowsNeeded <= 4,
      hslcLimit: 18,
      hsLimit: 18
    };
  }

  if (density === 'dense') {
    return {
      cols: 10,
      photoSize: 32,
      cardPadding: 'px-0.5 py-0.5',
      gapClass: 'gap-1',
      nameClass: 'text-[6.5px]',
      pctClass: 'text-[7px]',
      metaClass: 'text-[5.5px]',
      showRankLine: total <= 40,
      hslcLimit: 30,
      hsLimit: 30
    };
  }

  // AUTO (Best Fit): maximize photo clarity while fitting every topper economically
  let cols = 6;
  if (total <= 6) cols = Math.max(4, Math.min(6, Math.max(hslcCount, hsCount, 4)));
  else if (total <= 12) cols = 6;
  else if (total <= 16) cols = 8;
  else if (total <= 24) cols = 8;
  else if (total <= 36) cols = 9;
  else cols = 10;

  const hslcRows = hslcCount > 0 ? Math.ceil(hslcCount / cols) : 0;
  const hsRows = hsCount > 0 ? Math.ceil(hsCount / cols) : 0;
  const totalRows = Math.max(1, hslcRows + hsRows);
  const bothSections = hslcCount > 0 && hsCount > 0;
  const availableHeight = 398 - (bothSections ? 42 : 24);
  const maxRowHeight = Math.floor(availableHeight / totalRows);

  // Reserve room for name + percentage + optional rank line + padding
  const showRankLine = maxRowHeight >= 66;
  const chromeHeight = showRankLine ? 34 : 24;
  const photoSize = Math.max(24, Math.min(62, maxRowHeight - chromeHeight));

  if (totalRows <= 2) {
    return {
      cols,
      photoSize,
      cardPadding: 'p-1.5',
      gapClass: 'gap-2',
      nameClass: 'text-[9px]',
      pctClass: 'text-[9px]',
      metaClass: 'text-[7px]',
      showRankLine,
      hslcLimit: 40,
      hsLimit: 40
    };
  }
  if (totalRows === 3) {
    return {
      cols,
      photoSize,
      cardPadding: 'px-1 py-1',
      gapClass: 'gap-1.5',
      nameClass: 'text-[8px]',
      pctClass: 'text-[8px]',
      metaClass: 'text-[6.5px]',
      showRankLine,
      hslcLimit: 40,
      hsLimit: 40
    };
  }
  if (totalRows === 4) {
    return {
      cols,
      photoSize,
      cardPadding: 'px-0.5 py-1',
      gapClass: 'gap-1',
      nameClass: 'text-[7px]',
      pctClass: 'text-[7.5px]',
      metaClass: 'text-[6px]',
      showRankLine,
      hslcLimit: 50,
      hsLimit: 50
    };
  }
  return {
    cols,
    photoSize,
    cardPadding: 'px-0.5 py-0.5',
    gapClass: 'gap-[3px]',
    nameClass: 'text-[6.5px]',
    pctClass: 'text-[6.5px]',
    metaClass: 'text-[5.5px]',
    showRankLine,
    hslcLimit: 60,
    hsLimit: 60
  };
}

function getGridColsClass(cols: number): string {
  switch (cols) {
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
 * FULL-WIDTH FRONT CARD (766×534px):
 * Spacious annual fee card with crisp student info and wide writable 12-month payment ledger.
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

  const totalAutoPaid = item.monthEntries.reduce((sum, entry) => {
    const val = parseFloat(entry.total || '');
    return Number.isFinite(val) ? sum + val : sum;
  }, 0);

  return (
    <div
      className={cn(
        'w-[766px] h-[534px] flex flex-col p-3 rounded-lg overflow-hidden bg-white box-border relative',
        isInkSaver ? 'border-[1.5px] border-slate-900' : 'border-[1.5px] border-indigo-900'
      )}
    >
      {/* School Header Bar */}
      <div
        className={cn(
          'rounded-md px-3 py-2 flex items-center gap-3 shrink-0',
          isInkSaver
            ? 'border border-slate-900 bg-white text-slate-900'
            : 'bg-gradient-to-r from-indigo-950 via-indigo-900 to-blue-900 text-white'
        )}
      >
        <div
          className={cn(
            'w-10 h-10 rounded-full flex items-center justify-center shrink-0 overflow-hidden',
            isInkSaver ? 'border border-slate-800 bg-white' : 'bg-white border border-amber-300/90'
          )}
        >
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={schoolName}
              className={cn('w-8 h-8 object-contain', isInkSaver && 'grayscale')}
              referrerPolicy="no-referrer"
            />
          ) : (
            <GraduationCap className={cn('w-5 h-5', isInkSaver ? 'text-slate-900' : 'text-indigo-900')} />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <h2 className="text-[15px] font-extrabold tracking-tight uppercase leading-tight truncate">
            {schoolName || 'Bhogamur Jatiya Vidya Niketon'}
          </h2>
          <p
            className={cn(
              'text-[9px] leading-tight truncate mt-0.5 flex items-center gap-2',
              isInkSaver ? 'text-slate-700' : 'text-indigo-100'
            )}
          >
            <span>{schoolAddress || 'Goreswar, Assam'}</span>
            {schoolPhone && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{schoolPhone}</span>
              </>
            )}
          </p>
        </div>

        <div className="text-right shrink-0 flex flex-col items-end gap-0.5">
          <div
            className={cn(
              'text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded leading-tight',
              isInkSaver
                ? 'border border-slate-900 text-slate-900'
                : 'bg-amber-400 text-indigo-950'
            )}
          >
            Annual Fee Card · {config.session}
          </div>
          <div
            className={cn(
              'text-[7.5px] font-semibold leading-tight',
              isInkSaver ? 'text-slate-600' : 'text-indigo-200'
            )}
          >
            See back side for Board Toppers
          </div>
        </div>
      </div>

      {/* Student Details Wide 2-Row Grid */}
      <div
        className={cn(
          'mt-2 rounded-md overflow-hidden border text-[9.5px] shrink-0',
          isInkSaver ? 'border-slate-800' : 'border-indigo-200'
        )}
      >
        <div
          className={cn(
            'grid grid-cols-12 border-b',
            isInkSaver ? 'border-slate-600 bg-slate-50' : 'border-indigo-200 bg-indigo-50/70'
          )}
        >
          <div className={cn('col-span-5 px-2 py-1.5 border-r flex items-baseline gap-1.5 min-w-0', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
            <span className="text-[8px] font-semibold uppercase tracking-wide text-slate-500 shrink-0">Student:</span>
            <span className="font-bold text-slate-900 truncate">{student?.name || ''}</span>
          </div>
          <div className={cn('col-span-4 px-2 py-1.5 border-r flex items-baseline gap-1.5 min-w-0', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
            <span className="text-[8px] font-semibold uppercase tracking-wide text-slate-500 shrink-0">Guardian:</span>
            <span className="font-semibold text-slate-800 truncate">{student?.parentName || ''}</span>
          </div>
          <div className="col-span-3 px-2 py-1.5 flex items-baseline gap-1.5 min-w-0">
            <span className="text-[8px] font-semibold uppercase tracking-wide text-slate-500 shrink-0">Adm No:</span>
            <span className="font-mono font-bold text-slate-900 truncate tabular-nums">{student?.id || ''}</span>
          </div>
        </div>

        <div className="grid grid-cols-12 bg-white">
          <div className={cn('col-span-3 px-2 py-1.5 border-r flex items-baseline gap-1.5 min-w-0', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
            <span className="text-[8px] font-semibold uppercase tracking-wide text-slate-500 shrink-0">Class:</span>
            <span className="font-bold text-slate-900 truncate">{classText}</span>
          </div>
          <div className={cn('col-span-2 px-2 py-1.5 border-r flex items-baseline gap-1.5 min-w-0', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
            <span className="text-[8px] font-semibold uppercase tracking-wide text-slate-500 shrink-0">Roll:</span>
            <span className="font-mono font-bold text-slate-900 tabular-nums">{rollText}</span>
          </div>
          <div className={cn('col-span-3 px-2 py-1.5 border-r flex items-baseline gap-1.5 min-w-0', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
            <span className="text-[8px] font-semibold uppercase tracking-wide text-slate-500 shrink-0">Phone:</span>
            <span className="font-mono font-semibold text-slate-800 truncate tabular-nums">{student?.phone || ''}</span>
          </div>
          <div className={cn('col-span-2 px-2 py-1.5 border-r flex items-baseline gap-1 min-w-0', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
            <span className="text-[8px] font-semibold text-slate-500 shrink-0">Monthly:</span>
            <span className="font-mono font-bold text-slate-900 tabular-nums">
              {config.defaultTuition ? `₹${config.defaultTuition}` : ''}
            </span>
          </div>
          <div className="col-span-2 px-2 py-1.5 flex items-baseline gap-1 min-w-0">
            <span className="text-[8px] font-semibold text-slate-500 shrink-0">Other:</span>
            <span className="font-mono font-bold text-slate-900 tabular-nums">
              {config.defaultOtherFee ? `₹${config.defaultOtherFee}` : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Wide 9-Column 12-Month Payment Ledger Table */}
      <div
        className={cn(
          'mt-2 flex-1 rounded-md overflow-hidden border flex flex-col',
          isInkSaver ? 'border-slate-900' : 'border-indigo-300'
        )}
      >
        <table className="w-full h-full border-collapse text-[9px] table-fixed">
          <thead>
            <tr
              className={cn(
                'h-[26px] font-bold uppercase tracking-tight text-[8.5px]',
                isInkSaver
                  ? 'bg-slate-100 text-slate-900 border-b border-slate-900'
                  : 'bg-indigo-100/90 text-indigo-950 border-b border-indigo-300'
              )}
            >
              <th className={cn('w-[84px] px-2 text-left border-r', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
                Month
              </th>
              <th className={cn('w-[70px] px-1 text-center border-r', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
                Tuition (₹)
              </th>
              <th className={cn('w-[70px] px-1 text-center border-r', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
                Bus / Other
              </th>
              <th className={cn('w-[76px] px-1 text-center border-r', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
                Total Paid
              </th>
              <th className={cn('w-[76px] px-1 text-center border-r', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
                Date
              </th>
              <th className={cn('w-[86px] px-1 text-center border-r', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
                Receipt No.
              </th>
              <th className={cn('w-[60px] px-1 text-center border-r', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
                Mode
              </th>
              <th className={cn('w-[100px] px-1 text-center border-r', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
                Cashier Sign
              </th>
              <th className="px-1.5 text-center">Remarks</th>
            </tr>
          </thead>
          <tbody>
            {item.monthEntries.map((row, idx) => (
              <tr
                key={row.monthLabel}
                className={cn(
                  'border-b',
                  isInkSaver ? 'border-slate-400' : 'border-slate-200',
                  idx % 2 === 1 && !isInkSaver ? 'bg-slate-50/70' : 'bg-white'
                )}
              >
                <td
                  className={cn(
                    'px-2 font-bold text-slate-900 border-r truncate',
                    isInkSaver ? 'border-slate-400' : 'border-slate-200'
                  )}
                >
                  {row.monthLabel}
                </td>
                <td className={cn('px-1 text-center font-mono tabular-nums text-slate-800 border-r', isInkSaver ? 'border-slate-400' : 'border-slate-200')}>
                  {row.tuition || ''}
                </td>
                <td className={cn('px-1 text-center font-mono tabular-nums text-slate-700 border-r', isInkSaver ? 'border-slate-400' : 'border-slate-200')}>
                  {row.other || ''}
                </td>
                <td
                  className={cn(
                    'px-1 text-center font-mono font-bold tabular-nums border-r',
                    isInkSaver ? 'border-slate-400 text-slate-900' : 'border-slate-200 text-emerald-800'
                  )}
                >
                  {row.total ? `₹${row.total}` : ''}
                </td>
                <td className={cn('px-1 text-center font-mono tabular-nums text-[8.5px] text-slate-700 border-r', isInkSaver ? 'border-slate-400' : 'border-slate-200')}>
                  {row.paidDate || ''}
                </td>
                <td className={cn('px-1 text-center font-mono text-[8.5px] text-slate-700 border-r truncate', isInkSaver ? 'border-slate-400' : 'border-slate-200')}>
                  {row.receiptNo || ''}
                </td>
                <td className={cn('px-1 text-center text-[8px] font-semibold text-slate-700 border-r truncate', isInkSaver ? 'border-slate-400' : 'border-slate-200')}>
                  {row.mode || ''}
                </td>
                <td className={cn('px-1 text-center border-r', isInkSaver ? 'border-slate-400' : 'border-slate-200')}>
                  {row.isPaid ? (
                    <span
                      className={cn(
                        'text-[8px] font-bold uppercase tracking-wide',
                        isInkSaver ? 'text-slate-900' : 'text-emerald-700'
                      )}
                    >
                      Paid
                    </span>
                  ) : null}
                </td>
                <td className="px-1.5 text-center text-[8px] text-slate-500" />
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr
              className={cn(
                'h-[24px] font-bold border-t',
                isInkSaver
                  ? 'bg-slate-100 border-slate-900 text-slate-900'
                  : 'bg-indigo-50 border-indigo-300 text-indigo-950'
              )}
            >
              <td colSpan={3} className={cn('px-2 text-right text-[8.5px] uppercase tracking-wide border-r', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
                Annual Paid Total
              </td>
              <td className={cn('px-1 text-center font-mono tabular-nums text-[9.5px] border-r', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
                {totalAutoPaid > 0 ? `₹${Math.round(totalAutoPaid).toLocaleString('en-IN')}` : ''}
              </td>
              <td colSpan={5} className="px-2 text-[8px] font-medium text-slate-600 text-center">
                Please keep this card safe for the complete academic session · Duplicate card chargeable
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Guardian Note & 3-Column Signature Block */}
      <div className="mt-2 shrink-0 flex items-end justify-between gap-4">
        <div className="flex-1 text-[8px] text-slate-600 leading-snug">
          <p className="line-clamp-2">
            <strong className="text-slate-900">Guardian Note:</strong> {config.guardianNote}
            {config.officeTiming ? ` (${config.officeTiming})` : ''}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4 w-[350px] shrink-0 pt-3.5 text-center text-[8px] font-semibold text-slate-700">
          <div className="border-t border-slate-500 pt-0.5">Guardian Sign</div>
          <div className="border-t border-slate-500 pt-0.5">Cashier / Office Seal</div>
          <div className="border-t border-slate-500 pt-0.5 relative">
            {principalSignatureUrl && (
              <img
                src={principalSignatureUrl}
                alt="Principal signature"
                className={cn(
                  'h-6 object-contain absolute bottom-3 left-1/2 -translate-x-1/2 mix-blend-multiply',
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

interface SingleToppersBackCardProps {
  schoolName: string;
  schoolAddress: string;
  schoolPhone: string;
  logoUrl: string | null;
  hslcToppers: Topper[];
  hsToppers: Topper[];
  config: FeeCardConfig;
}

/**
 * FULL-WIDTH BACK CARD (766×534px):
 * Dedicated "Our Pride · Board Toppers" showcase designed to pack as many
 * HSLC & HS topper photos as economically possible with zero wasted space.
 */
export function SingleToppersBackCard({
  schoolName,
  schoolAddress,
  schoolPhone,
  logoUrl,
  hslcToppers,
  hsToppers,
  config
}: SingleToppersBackCardProps) {
  const isInkSaver = config.theme === 'inksaver';
  const layout = computeBackGridLayout(hslcToppers.length, hsToppers.length, config.backDensity);
  const visibleHslc = hslcToppers.slice(0, layout.hslcLimit);
  const visibleHs = hsToppers.slice(0, layout.hsLimit);
  const totalShown = visibleHslc.length + visibleHs.length;
  const hiddenCount = Math.max(0, hslcToppers.length - visibleHslc.length) + Math.max(0, hsToppers.length - visibleHs.length);

  return (
    <div
      className={cn(
        'w-[766px] h-[534px] flex flex-col p-2.5 rounded-lg overflow-hidden box-border relative',
        isInkSaver
          ? 'bg-white border-[1.5px] border-slate-900'
          : 'bg-gradient-to-b from-indigo-50/80 via-white to-amber-50/65 border-[1.5px] border-indigo-900'
      )}
    >
      {/* Compact Prestigious Header */}
      <div
        className={cn(
          'rounded-md px-3 py-1.5 flex items-center justify-between gap-2 shrink-0',
          isInkSaver
            ? 'border-[1.5px] border-slate-900 bg-white text-slate-900'
            : 'bg-gradient-to-r from-indigo-950 via-blue-900 to-indigo-950 text-white'
        )}
      >
        <div className="flex items-center gap-2 shrink-0 min-w-0 max-w-[180px]">
          <div
            className={cn(
              'w-8 h-8 rounded-full flex items-center justify-center shrink-0 overflow-hidden',
              isInkSaver ? 'border border-slate-800 bg-white' : 'bg-white border border-amber-300/90'
            )}
          >
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={schoolName}
                className={cn('w-6 h-6 object-contain', isInkSaver && 'grayscale')}
                referrerPolicy="no-referrer"
              />
            ) : (
              <GraduationCap className={cn('w-4 h-4', isInkSaver ? 'text-slate-900' : 'text-indigo-900')} />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-[8.5px] font-bold uppercase tracking-tight truncate leading-tight">
              {schoolName || 'Bhogamur Jatiya Vidya Niketon'}
            </div>
            <div className={cn('text-[7px] truncate leading-tight', isInkSaver ? 'text-slate-600' : 'text-indigo-200')}>
              Session {config.session}
            </div>
          </div>
        </div>

        <div className="flex-1 text-center min-w-0">
          <div className="flex items-center justify-center gap-1.5">
            <Award className={cn('w-3.5 h-3.5 shrink-0', isInkSaver ? 'text-slate-900' : 'text-amber-300')} />
            <h3 className="text-[13px] font-extrabold uppercase tracking-wider leading-none truncate">
              Our Pride · Board Toppers
            </h3>
            <Award className={cn('w-3.5 h-3.5 shrink-0', isInkSaver ? 'text-slate-900' : 'text-amber-300')} />
          </div>
          <p className={cn('text-[8px] mt-0.5 leading-tight truncate', isInkSaver ? 'text-slate-700' : 'text-indigo-100')}>
            Celebrating Merit in HSLC &amp; Higher Secondary Examinations
          </p>
        </div>

        <div className="shrink-0 text-right">
          <div
            className={cn(
              'text-[8.5px] font-extrabold uppercase tracking-wide px-2 py-0.5 rounded leading-tight tabular-nums',
              isInkSaver
                ? 'border border-slate-900 text-slate-900'
                : 'bg-amber-400 text-indigo-950'
            )}
          >
            {totalShown > 0 ? `${totalShown} Achievers` : 'Hall of Merit'}
          </div>
          {hiddenCount > 0 && (
            <div className={cn('text-[6.5px] mt-0.5', isInkSaver ? 'text-slate-600' : 'text-amber-200')}>
              +{hiddenCount} more (use Auto/Dense)
            </div>
          )}
        </div>
      </div>

      {/* Main Economical Topper Grids Area */}
      <div className="mt-1.5 flex-1 flex flex-col justify-evenly min-h-0 overflow-hidden gap-1.5">
        {/* HSLC Toppers Section */}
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
                    'text-[8.5px] font-extrabold uppercase tracking-wider',
                    isInkSaver ? 'text-slate-900' : 'text-indigo-950'
                  )}
                >
                  HSLC Toppers (Class X)
                </span>
                {visibleHslc.length > 0 && (
                  <span className={cn('text-[7px] font-mono font-bold', isInkSaver ? 'text-slate-600' : 'text-indigo-600')}>
                    ({visibleHslc.length})
                  </span>
                )}
              </div>
              <span className={cn('text-[7px] font-semibold uppercase tracking-wide', isInkSaver ? 'text-slate-500' : 'text-indigo-600')}>
                SEBA / State Board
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
              <div className="rounded-md border border-dashed border-slate-300 px-3 py-8 text-center text-[10px] text-slate-400">
                Add HSLC toppers &amp; photos from the <strong className="text-slate-600">Toppers</strong> tab to display them here
              </div>
            )}
          </div>
        )}

        {/* HS Toppers Section */}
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
                    'text-[8.5px] font-extrabold uppercase tracking-wider',
                    isInkSaver ? 'text-slate-900' : 'text-amber-950'
                  )}
                >
                  HS Toppers (Class XII)
                </span>
                {visibleHs.length > 0 && (
                  <span className={cn('text-[7px] font-mono font-bold', isInkSaver ? 'text-slate-600' : 'text-amber-700')}>
                    ({visibleHs.length})
                  </span>
                )}
              </div>
              <span className={cn('text-[7px] font-semibold uppercase tracking-wide', isInkSaver ? 'text-slate-500' : 'text-amber-700')}>
                Science · Arts · Commerce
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
              <div className="rounded-md border border-dashed border-slate-300 px-3 py-8 text-center text-[10px] text-slate-400">
                Add HS toppers &amp; photos from the <strong className="text-slate-600">Toppers</strong> tab to display them here
              </div>
            )}
          </div>
        )}
      </div>

      {/* Compact Horizontal Footer: Trust Highlights + Admission Open CTA */}
      <div className="mt-1.5 shrink-0 flex items-stretch gap-2">
        <div
          className={cn(
            'grid grid-cols-3 divide-x rounded-md border py-1 text-center shrink-0 w-[300px]',
            isInkSaver
              ? 'border-slate-700 divide-slate-400 bg-slate-50'
              : 'border-indigo-200 divide-indigo-200 bg-white/95'
          )}
        >
          <div className="px-1.5 flex flex-col justify-center">
            <div className="text-[7.5px] font-bold text-slate-900 leading-tight">Experienced</div>
            <div className="text-[6.5px] text-slate-500 leading-tight">Dedicated Faculty</div>
          </div>
          <div className="px-1.5 flex flex-col justify-center">
            <div className="text-[7.5px] font-bold text-slate-900 leading-tight">Disciplined</div>
            <div className="text-[6.5px] text-slate-500 leading-tight">Moral &amp; Modern</div>
          </div>
          <div className="px-1.5 flex flex-col justify-center">
            <div className="text-[7.5px] font-bold text-slate-900 leading-tight">Result Focused</div>
            <div className="text-[6.5px] text-slate-500 leading-tight">Personal Care</div>
          </div>
        </div>

        {config.showAdmissionCta ? (
          <div
            className={cn(
              'flex-1 rounded-md px-3 py-1 flex items-center justify-between gap-2 min-w-0',
              isInkSaver
                ? 'border-[1.5px] border-slate-900 bg-slate-100 text-slate-900'
                : 'bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white'
            )}
          >
            <div className="min-w-0">
              <div className="text-[10.5px] font-extrabold uppercase tracking-wide leading-tight truncate">
                {config.admissionTitle || 'Admission Open'}
              </div>
              <div className={cn('text-[7.5px] font-semibold leading-tight truncate', isInkSaver ? 'text-slate-700' : 'text-amber-50')}>
                {config.admissionSubtitle || `Session ${config.session} · Nursery to Class XII`}
              </div>
            </div>
            <div className={cn('text-right text-[7.5px] font-semibold leading-tight shrink-0', isInkSaver ? 'text-slate-800' : 'text-white')}>
              {schoolPhone && (
                <div className="inline-flex items-center gap-1 font-mono">
                  <Phone className="w-2.5 h-2.5 shrink-0" />
                  <span>{schoolPhone}</span>
                </div>
              )}
              {schoolAddress && (
                <div className="flex items-center justify-end gap-0.5 max-w-[170px] truncate mt-0.5">
                  <MapPin className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate">{schoolAddress}</span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div
            className={cn(
              'flex-1 rounded-md px-3 py-1 flex items-center justify-center text-[8px] font-semibold',
              isInkSaver ? 'border border-slate-400 text-slate-700' : 'border border-indigo-200 bg-white/80 text-indigo-900'
            )}
          >
            {schoolName || 'Bhogamur Jatiya Vidya Niketon'} · {schoolAddress || 'Goreswar, Assam'}
          </div>
        )}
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
  config
}: A4FeeCardBackSheetProps) {
  const hasTopFront = Boolean(cards[0]);
  const hasBottomFront = Boolean(cards[1]);
  const showTopBack = config.duplexFlip === 'short-edge' ? hasBottomFront : hasTopFront;
  const showBottomBack = config.duplexFlip === 'short-edge' ? hasTopFront : hasBottomFront;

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

      {showTopBack ? (
        <SingleToppersBackCard
          schoolName={schoolName}
          schoolAddress={schoolAddress}
          schoolPhone={schoolPhone}
          logoUrl={logoUrl}
          hslcToppers={hslcToppers}
          hsToppers={hsToppers}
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
              BACK (Toppers) · Sheet {sheetIndex + 1} · {config.duplexFlip === 'short-edge' ? 'Short-Edge Flip' : 'Long-Edge Flip'}
            </span>
            <div className="flex-1 border-t border-dashed border-slate-400" />
            <Scissors className="w-3 h-3 shrink-0 rotate-180" />
          </>
        ) : (
          <div className="flex-1 border-t border-dotted border-slate-200" />
        )}
      </div>

      {showBottomBack ? (
        <SingleToppersBackCard
          schoolName={schoolName}
          schoolAddress={schoolAddress}
          schoolPhone={schoolPhone}
          logoUrl={logoUrl}
          hslcToppers={hslcToppers}
          hsToppers={hsToppers}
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
