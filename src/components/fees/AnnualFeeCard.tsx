import React from 'react';
import { Award, GraduationCap, Phone, MapPin, Scissors, Star } from 'lucide-react';
import type { Student } from '@/context/SchoolContext';
import type { Topper } from '@/context/WebsiteContext';
import { cn, formatSerialRoll } from '@/lib/utils';

export type FeeCardTheme = 'color' | 'inksaver';
export type FeeMonthCycle = 'apr-mar' | 'jan-dec';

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

interface TopperTileProps {
  topper: Topper;
  isInkSaver: boolean;
  accent: 'hslc' | 'hs';
}

function TopperTile({ topper, isInkSaver, accent }: TopperTileProps) {
  const badgeText = getShortStreamBadge(topper.stream);
  return (
    <div
      className={cn(
        'flex flex-col items-center text-center rounded-md border px-1 py-1.5 min-w-0',
        isInkSaver
          ? 'bg-white border-slate-400'
          : accent === 'hslc'
            ? 'bg-white/95 border-indigo-200/90'
            : 'bg-white/95 border-amber-200/90'
      )}
    >
      <div
        className={cn(
          'w-[42px] h-[42px] rounded-full overflow-hidden border-[1.5px] flex items-center justify-center shrink-0 mb-1',
          isInkSaver
            ? 'border-slate-700 bg-slate-100'
            : accent === 'hslc'
              ? 'border-indigo-500 bg-indigo-50'
              : 'border-amber-500 bg-amber-50'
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
              'text-[11px] font-bold tracking-tight',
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

      <div className="text-[8.5px] font-bold text-slate-900 leading-tight line-clamp-1 w-full">
        {topper.name}
      </div>

      <div className="flex items-center justify-center gap-0.5 mt-0.5 leading-none">
        <span
          className={cn(
            'text-[9px] font-extrabold font-mono tabular-nums',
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
          <span className="text-[7px] text-slate-500 font-mono">
            ·{topper.year.slice(-2)}
          </span>
        )}
      </div>

      <div className="text-[7px] font-medium text-slate-600 leading-tight truncate w-full mt-0.5">
        {topper.rank || badgeText}
      </div>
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
  hslcToppers: Topper[];
  hsToppers: Topper[];
  config: FeeCardConfig;
}

export function SingleAnnualFeeCard({
  item,
  schoolName,
  schoolAddress,
  schoolPhone,
  logoUrl,
  principalSignatureUrl,
  hslcToppers,
  hsToppers,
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

  const visibleHslc = hslcToppers.slice(0, 4);
  const visibleHs = hsToppers.slice(0, 4);

  return (
    <div
      className={cn(
        'w-[766px] h-[534px] flex rounded-lg overflow-hidden bg-white box-border relative',
        isInkSaver ? 'border-[1.5px] border-slate-900' : 'border-[1.5px] border-indigo-900'
      )}
    >
      {/* LEFT SIDE (~55%): ANNUAL FEE CARD DETAILS & 12-MONTH PAYMENT LEDGER */}
      <div className="w-[422px] h-full flex flex-col p-2.5 box-border">
        {/* School Header */}
        <div
          className={cn(
            'rounded-md px-2.5 py-1.5 flex items-center gap-2 shrink-0',
            isInkSaver
              ? 'border border-slate-800 bg-white text-slate-900'
              : 'bg-gradient-to-r from-indigo-950 via-indigo-900 to-blue-900 text-white'
          )}
        >
          <div
            className={cn(
              'w-9 h-9 rounded-full flex items-center justify-center shrink-0 overflow-hidden',
              isInkSaver ? 'border border-slate-700 bg-white' : 'bg-white border border-amber-300/80'
            )}
          >
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={schoolName}
                className={cn('w-7 h-7 object-contain', isInkSaver && 'grayscale')}
                referrerPolicy="no-referrer"
              />
            ) : (
              <GraduationCap className={cn('w-5 h-5', isInkSaver ? 'text-slate-800' : 'text-indigo-900')} />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <h2 className="text-[11.5px] font-extrabold tracking-tight uppercase leading-tight truncate">
              {schoolName || 'Bhogamur Jatiya Vidya Niketon'}
            </h2>
            <p
              className={cn(
                'text-[7.5px] leading-tight truncate mt-0.5',
                isInkSaver ? 'text-slate-600' : 'text-indigo-100'
              )}
            >
              {schoolAddress || 'Goreswar, Assam'}
              {schoolPhone ? ` · ${schoolPhone}` : ''}
            </p>
          </div>

          <div className="text-right shrink-0">
            <div
              className={cn(
                'text-[9px] font-extrabold uppercase tracking-wide px-1.5 py-0.5 rounded leading-tight',
                isInkSaver
                  ? 'border border-slate-800 text-slate-900'
                  : 'bg-amber-400 text-indigo-950'
              )}
            >
              Fee Card
            </div>
            <div
              className={cn(
                'text-[7.5px] font-mono font-bold mt-0.5 tabular-nums',
                isInkSaver ? 'text-slate-800' : 'text-amber-200'
              )}
            >
              {config.session}
            </div>
          </div>
        </div>

        {/* Student Details Compact Grid */}
        <div
          className={cn(
            'mt-1.5 rounded-md overflow-hidden border text-[8.5px] shrink-0',
            isInkSaver ? 'border-slate-700' : 'border-indigo-200'
          )}
        >
          <div
            className={cn(
              'grid grid-cols-12 border-b',
              isInkSaver ? 'border-slate-500 bg-slate-50' : 'border-indigo-200 bg-indigo-50/60'
            )}
          >
            <div className={cn('col-span-8 px-1.5 py-1 border-r flex items-baseline gap-1 min-w-0', isInkSaver ? 'border-slate-400' : 'border-indigo-200')}>
              <span className="text-[7.5px] font-semibold text-slate-500 shrink-0">Student:</span>
              <span className="font-bold text-slate-900 truncate">{student?.name || ''}</span>
            </div>
            <div className="col-span-4 px-1.5 py-1 flex items-baseline gap-1 min-w-0">
              <span className="text-[7.5px] font-semibold text-slate-500 shrink-0">Adm:</span>
              <span className="font-mono font-bold text-slate-900 truncate tabular-nums">{student?.id || ''}</span>
            </div>
          </div>

          <div
            className={cn(
              'grid grid-cols-12 border-b',
              isInkSaver ? 'border-slate-500' : 'border-indigo-200'
            )}
          >
            <div className={cn('col-span-6 px-1.5 py-1 border-r flex items-baseline gap-1 min-w-0', isInkSaver ? 'border-slate-400' : 'border-indigo-200')}>
              <span className="text-[7.5px] font-semibold text-slate-500 shrink-0">Guardian:</span>
              <span className="font-semibold text-slate-800 truncate">{student?.parentName || ''}</span>
            </div>
            <div className={cn('col-span-4 px-1.5 py-1 border-r flex items-baseline gap-1 min-w-0', isInkSaver ? 'border-slate-400' : 'border-indigo-200')}>
              <span className="text-[7.5px] font-semibold text-slate-500 shrink-0">Class:</span>
              <span className="font-bold text-slate-900 truncate">{classText}</span>
            </div>
            <div className="col-span-2 px-1.5 py-1 flex items-baseline gap-1 min-w-0">
              <span className="text-[7.5px] font-semibold text-slate-500 shrink-0">Roll:</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">{rollText}</span>
            </div>
          </div>

          <div className="grid grid-cols-12 bg-white">
            <div className={cn('col-span-5 px-1.5 py-1 border-r flex items-baseline gap-1 min-w-0', isInkSaver ? 'border-slate-400' : 'border-indigo-200')}>
              <span className="text-[7.5px] font-semibold text-slate-500 shrink-0">Phone:</span>
              <span className="font-mono font-semibold text-slate-800 truncate tabular-nums">{student?.phone || ''}</span>
            </div>
            <div className={cn('col-span-4 px-1.5 py-1 border-r flex items-baseline gap-1 min-w-0', isInkSaver ? 'border-slate-400' : 'border-indigo-200')}>
              <span className="text-[7.5px] font-semibold text-slate-500 shrink-0">Monthly:</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {config.defaultTuition ? `₹${config.defaultTuition}` : ''}
              </span>
            </div>
            <div className="col-span-3 px-1.5 py-1 flex items-baseline gap-1 min-w-0">
              <span className="text-[7.5px] font-semibold text-slate-500 shrink-0">Bus/Other:</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {config.defaultOtherFee ? `₹${config.defaultOtherFee}` : ''}
              </span>
            </div>
          </div>
        </div>

        {/* 12-Month Payment Ledger Table */}
        <div
          className={cn(
            'mt-1.5 flex-1 rounded-md overflow-hidden border flex flex-col',
            isInkSaver ? 'border-slate-800' : 'border-indigo-300'
          )}
        >
          <table className="w-full h-full border-collapse text-[8px] table-fixed">
            <thead>
              <tr
                className={cn(
                  'h-[22px] font-bold uppercase tracking-tight',
                  isInkSaver
                    ? 'bg-slate-100 text-slate-900 border-b border-slate-800'
                    : 'bg-indigo-100/85 text-indigo-950 border-b border-indigo-300'
                )}
              >
                <th className={cn('w-[66px] px-1 text-left border-r', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
                  Month
                </th>
                <th className={cn('w-[48px] px-1 text-center border-r', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
                  Tuition
                </th>
                <th className={cn('w-[42px] px-1 text-center border-r', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
                  Other
                </th>
                <th className={cn('w-[50px] px-1 text-center border-r', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
                  Total
                </th>
                <th className={cn('w-[56px] px-1 text-center border-r', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
                  Date
                </th>
                <th className={cn('w-[76px] px-1 text-center border-r', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
                  Rcpt / Mode
                </th>
                <th className="px-1 text-center">Sign</th>
              </tr>
            </thead>
            <tbody>
              {item.monthEntries.map((row, idx) => (
                <tr
                  key={row.monthLabel}
                  className={cn(
                    'border-b',
                    isInkSaver ? 'border-slate-400' : 'border-slate-200',
                    idx % 2 === 1 && !isInkSaver ? 'bg-slate-50/60' : 'bg-white'
                  )}
                >
                  <td
                    className={cn(
                      'px-1.5 font-bold text-slate-800 border-r truncate',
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
                  <td className={cn('px-1 text-center font-mono tabular-nums text-[7.5px] text-slate-700 border-r', isInkSaver ? 'border-slate-400' : 'border-slate-200')}>
                    {row.paidDate || ''}
                  </td>
                  <td className={cn('px-1 text-center font-mono text-[7px] text-slate-700 border-r truncate', isInkSaver ? 'border-slate-400' : 'border-slate-200')}>
                    {row.receiptNo ? `${row.receiptNo}${row.mode ? ` · ${row.mode}` : ''}` : ''}
                  </td>
                  <td className="px-1 text-center">
                    {row.isPaid ? (
                      <span
                        className={cn(
                          'text-[7px] font-bold uppercase tracking-tight',
                          isInkSaver ? 'text-slate-900' : 'text-emerald-700'
                        )}
                      >
                        Paid
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr
                className={cn(
                  'h-[22px] font-bold border-t',
                  isInkSaver
                    ? 'bg-slate-100 border-slate-800 text-slate-900'
                    : 'bg-indigo-50 border-indigo-300 text-indigo-950'
                )}
              >
                <td colSpan={3} className={cn('px-1.5 text-right text-[7.5px] uppercase border-r', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
                  Annual Paid Total
                </td>
                <td className={cn('px-1 text-center font-mono tabular-nums text-[8.5px] border-r', isInkSaver ? 'border-slate-500' : 'border-indigo-200')}>
                  {totalAutoPaid > 0 ? `₹${Math.round(totalAutoPaid).toLocaleString('en-IN')}` : ''}
                </td>
                <td colSpan={3} className="px-1.5 text-[7px] text-slate-600 text-center">
                  Keep card safe for full session
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Guardian Note & Signatures */}
        <div className="mt-1.5 shrink-0">
          <div className="flex items-start justify-between gap-2 text-[7px] text-slate-600 leading-tight mb-1">
            <p className="flex-1 line-clamp-2">
              <strong className="text-slate-800">Note:</strong> {config.guardianNote}
              {config.officeTiming ? ` (${config.officeTiming})` : ''}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-3.5 text-center text-[7.5px] font-semibold text-slate-700">
            <div className="border-t border-slate-400 pt-0.5">Guardian</div>
            <div className="border-t border-slate-400 pt-0.5">Cashier / Office</div>
            <div className="border-t border-slate-400 pt-0.5 relative">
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

      {/* CENTER VERTICAL FOLD LINE */}
      <div
        className={cn(
          'w-[1px] h-full border-l border-dashed shrink-0 relative flex items-center justify-center',
          isInkSaver ? 'border-slate-500' : 'border-indigo-300'
        )}
      >
        <span className="bg-white px-0.5 py-1 text-[6px] font-bold uppercase tracking-widest text-slate-400 [writing-mode:vertical-rl] rotate-180 select-none">
          Fold Here
        </span>
      </div>

      {/* RIGHT SIDE (~45%): HSLC & HS TOPPERS SHOWCASE (ADMISSION PROMOTION) */}
      <div
        className={cn(
          'flex-1 h-full flex flex-col p-2.5 box-border overflow-hidden',
          isInkSaver
            ? 'bg-white'
            : 'bg-gradient-to-b from-indigo-50/75 via-white to-amber-50/60'
        )}
      >
        {/* Topper Showcase Header */}
        <div
          className={cn(
            'rounded-md px-2.5 py-2 text-center shrink-0',
            isInkSaver
              ? 'border-[1.5px] border-slate-900 bg-white text-slate-900'
              : 'bg-gradient-to-r from-indigo-900 via-blue-900 to-indigo-950 text-white'
          )}
        >
          <div className="flex items-center justify-center gap-1.5">
            <Award className={cn('w-3.5 h-3.5 shrink-0', isInkSaver ? 'text-slate-900' : 'text-amber-300')} />
            <span className="text-[10.5px] font-extrabold tracking-wide uppercase leading-none">
              Our Pride · Board Toppers
            </span>
            <Award className={cn('w-3.5 h-3.5 shrink-0', isInkSaver ? 'text-slate-900' : 'text-amber-300')} />
          </div>
          <p
            className={cn(
              'text-[7.5px] mt-1 leading-tight',
              isInkSaver ? 'text-slate-600' : 'text-indigo-100'
            )}
          >
            Celebrating Merit in HSLC &amp; Higher Secondary Examinations
          </p>
        </div>

        {/* HSLC Toppers Block */}
        <div className="mt-2 flex-1 flex flex-col min-h-0">
          <div className="flex items-center justify-between mb-1 px-0.5">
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
                  isInkSaver ? 'text-slate-900' : 'text-indigo-900'
                )}
              >
                HSLC Toppers (Class X)
              </span>
            </div>
            <span className={cn('text-[7px] font-semibold', isInkSaver ? 'text-slate-500' : 'text-indigo-600')}>
              SEBA / State Board
            </span>
          </div>

          {visibleHslc.length > 0 ? (
            <div
              className={cn(
                'grid gap-1.5',
                visibleHslc.length <= 2 ? 'grid-cols-2' : visibleHslc.length === 3 ? 'grid-cols-3' : 'grid-cols-4'
              )}
            >
              {visibleHslc.map((t) => (
                <div key={t.id} className="contents">
                  <TopperTile topper={t} isInkSaver={isInkSaver} accent="hslc" />
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-md border border-dashed border-slate-300 px-2 py-3 text-center text-[7.5px] text-slate-400">
              Add HSLC toppers from Manage Toppers
            </div>
          )}

          {/* HS Toppers Block */}
          <div className="flex items-center justify-between mt-2.5 mb-1 px-0.5">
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
                  isInkSaver ? 'text-slate-900' : 'text-amber-900'
                )}
              >
                HS Toppers (Class XII)
              </span>
            </div>
            <span className={cn('text-[7px] font-semibold', isInkSaver ? 'text-slate-500' : 'text-amber-700')}>
              Science · Arts · Commerce
            </span>
          </div>

          {visibleHs.length > 0 ? (
            <div
              className={cn(
                'grid gap-1.5',
                visibleHs.length <= 2 ? 'grid-cols-2' : visibleHs.length === 3 ? 'grid-cols-3' : 'grid-cols-4'
              )}
            >
              {visibleHs.map((t) => (
                <div key={t.id} className="contents">
                  <TopperTile topper={t} isInkSaver={isInkSaver} accent="hs" />
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-md border border-dashed border-slate-300 px-2 py-3 text-center text-[7.5px] text-slate-400">
              Add HS toppers from Manage Toppers
            </div>
          )}

          {/* Why Choose Us — Economical 3-Point Trust Strip */}
          <div
            className={cn(
              'mt-auto pt-2',
            )}
          >
            <div
              className={cn(
                'grid grid-cols-3 divide-x rounded-md border py-1 text-center mb-1.5',
                isInkSaver
                  ? 'border-slate-500 divide-slate-400 bg-slate-50'
                  : 'border-indigo-200 divide-indigo-200 bg-white/90'
              )}
            >
              <div className="px-1">
                <div className="text-[7.5px] font-bold text-slate-900 leading-tight">Experienced</div>
                <div className="text-[6.5px] text-slate-500 leading-tight">Dedicated Faculty</div>
              </div>
              <div className="px-1">
                <div className="text-[7.5px] font-bold text-slate-900 leading-tight">Disciplined</div>
                <div className="text-[6.5px] text-slate-500 leading-tight">Moral &amp; Modern</div>
              </div>
              <div className="px-1">
                <div className="text-[7.5px] font-bold text-slate-900 leading-tight">Result Focused</div>
                <div className="text-[6.5px] text-slate-500 leading-tight">Personal Care</div>
              </div>
            </div>

            {/* Admission Open CTA Banner */}
            {config.showAdmissionCta && (
              <div
                className={cn(
                  'rounded-md px-2.5 py-2 text-center',
                  isInkSaver
                    ? 'border-[1.5px] border-slate-900 bg-slate-100 text-slate-900'
                    : 'bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white'
                )}
              >
                <div className="text-[10px] font-extrabold uppercase tracking-wide leading-tight">
                  {config.admissionTitle || 'Admission Open'}
                </div>
                <div
                  className={cn(
                    'text-[7.5px] font-semibold leading-tight mt-0.5',
                    isInkSaver ? 'text-slate-700' : 'text-amber-50'
                  )}
                >
                  {config.admissionSubtitle || `Session ${config.session} · Nursery to Class XII`}
                </div>
                <div
                  className={cn(
                    'mt-1 pt-1 border-t flex items-center justify-center gap-2 text-[7px] font-semibold flex-wrap',
                    isInkSaver
                      ? 'border-slate-400 text-slate-800'
                      : 'border-white/30 text-white'
                  )}
                >
                  {schoolPhone && (
                    <span className="inline-flex items-center gap-0.5 font-mono">
                      <Phone className="w-2.5 h-2.5" />
                      {schoolPhone}
                    </span>
                  )}
                  {schoolAddress && (
                    <span className="inline-flex items-center gap-0.5 truncate max-w-[190px]">
                      <MapPin className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">{schoolAddress}</span>
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface A4FeeCardSheetProps {
  sheetIndex: number;
  cards: FeeCardSheetItem[];
  schoolName: string;
  schoolAddress: string;
  schoolPhone: string;
  logoUrl: string | null;
  principalSignatureUrl?: string;
  hslcToppers: Topper[];
  hsToppers: Topper[];
  config: FeeCardConfig;
}

export function A4FeeCardSheet({
  sheetIndex,
  cards,
  schoolName,
  schoolAddress,
  schoolPhone,
  logoUrl,
  principalSignatureUrl,
  hslcToppers,
  hsToppers,
  config
}: A4FeeCardSheetProps) {
  return (
    <div
      data-fee-sheet-index={sheetIndex}
      className="w-[794px] h-[1122px] bg-white px-[14px] py-[14px] box-border flex flex-col justify-start shadow-md border border-slate-200 print:shadow-none print:border-none fee-card-a4-sheet"
    >
      {cards[0] && (
        <SingleAnnualFeeCard
          item={cards[0]}
          schoolName={schoolName}
          schoolAddress={schoolAddress}
          schoolPhone={schoolPhone}
          logoUrl={logoUrl}
          principalSignatureUrl={principalSignatureUrl}
          hslcToppers={hslcToppers}
          hsToppers={hsToppers}
          config={config}
        />
      )}

      {/* Economical Cut Guide */}
      <div className="h-[26px] flex items-center gap-2 px-2 text-slate-400 select-none shrink-0">
        <Scissors className="w-3 h-3 shrink-0" />
        <div className="flex-1 border-t border-dashed border-slate-400" />
        <span className="text-[7px] font-mono uppercase tracking-wider shrink-0">
          Cut Along Line · Sheet {sheetIndex + 1} · 2 Fee Cards per A4
        </span>
        <div className="flex-1 border-t border-dashed border-slate-400" />
        <Scissors className="w-3 h-3 shrink-0 rotate-180" />
      </div>

      {cards[1] ? (
        <SingleAnnualFeeCard
          item={cards[1]}
          schoolName={schoolName}
          schoolAddress={schoolAddress}
          schoolPhone={schoolPhone}
          logoUrl={logoUrl}
          principalSignatureUrl={principalSignatureUrl}
          hslcToppers={hslcToppers}
          hsToppers={hsToppers}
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
