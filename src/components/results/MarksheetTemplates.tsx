import React from 'react';
import { Award, ShieldCheck, CheckCircle2, XCircle, BookOpen, Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { StudentResult } from '../../context/SchoolContext';

export type MarksheetTemplateId =
  | 'heritage-gold'
  | 'executive-minimal'
  | 'emerald-academy'
  | 'imperial-crimson'
  | 'ocean-gradient'
  | 'classic-monochrome';

export interface MarksheetTemplateMeta {
  id: MarksheetTemplateId;
  name: string;
  tag: string;
  swatch: string;
  accent: string;
  border: string;
  bestFor: string;
}

export const MARKSHEET_TEMPLATES: MarksheetTemplateMeta[] = [
  {
    id: 'heritage-gold',
    name: 'Royal Heritage',
    tag: 'Gold & Navy Crest',
    swatch: 'from-[#0f2347] via-[#1e3a6d] to-[#b8860b]',
    accent: 'text-amber-800',
    border: 'border-amber-400',
    bestFor: 'Annual & Final Ceremonies'
  },
  {
    id: 'executive-minimal',
    name: 'Swiss Modern',
    tag: 'Indigo Ledger',
    swatch: 'from-slate-900 via-indigo-700 to-violet-500',
    accent: 'text-indigo-700',
    border: 'border-indigo-400',
    bestFor: 'Private Academies'
  },
  {
    id: 'emerald-academy',
    name: 'Oxford Botanical',
    tag: 'Emerald & Copper',
    swatch: 'from-emerald-950 via-emerald-700 to-amber-600',
    accent: 'text-emerald-800',
    border: 'border-emerald-400',
    bestFor: 'Progress Reports'
  },
  {
    id: 'imperial-crimson',
    name: 'Imperial Board',
    tag: 'Crimson Official',
    swatch: 'from-[#7f1d1d] via-[#991b1b] to-[#ca8a04]',
    accent: 'text-red-800',
    border: 'border-red-400',
    bestFor: 'Board & Half-Yearly'
  },
  {
    id: 'ocean-gradient',
    name: 'STEM Horizon',
    tag: 'Teal & Sapphire',
    swatch: 'from-teal-700 via-cyan-600 to-blue-800',
    accent: 'text-teal-700',
    border: 'border-cyan-400',
    bestFor: 'Contemporary Schools'
  },
  {
    id: 'classic-monochrome',
    name: 'Ink-Saver Pro',
    tag: 'B&W Laser Print',
    swatch: 'from-slate-900 via-slate-600 to-slate-300',
    accent: 'text-slate-800',
    border: 'border-slate-500',
    bestFor: 'Bulk Photocopy & Laser'
  }
];

export interface MarksheetSchoolInfo {
  schoolName: string;
  address?: string;
  phone?: string;
  email?: string;
  logoUrl?: string | null;
  principalName?: string;
  principalSignatureUrl?: string;
  sessionLabel?: string;
}

export interface MarksheetStudentMeta {
  fatherName?: string;
  motherName?: string;
  dob?: string;
  section?: string;
  photoUrl?: string;
}

export interface MarksheetOptions {
  showGradingScale: boolean;
  showSignatures: boolean;
  showRemarks: boolean;
  showPassMarks: boolean;
  showWatermark: boolean;
}

export const DEFAULT_MARKSHEET_OPTIONS: MarksheetOptions = {
  showGradingScale: true,
  showSignatures: true,
  showRemarks: true,
  showPassMarks: true,
  showWatermark: true
};

interface MarksheetProps {
  template: MarksheetTemplateId;
  result: StudentResult;
  school: MarksheetSchoolInfo;
  studentMeta?: MarksheetStudentMeta;
  options?: MarksheetOptions;
}

function getSubjectGrade(pct: number): string {
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  if (pct >= 40) return 'D';
  return 'F';
}

function numberToWords(num: number): string {
  const n = Math.max(0, Math.round(num));
  if (n === 0) return 'Zero';
  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const helper = (val: number): string => {
    if (val === 0) return '';
    if (val < 20) return ones[val];
    if (val < 100) return `${tens[Math.floor(val / 10)]}${val % 10 ? ' ' + ones[val % 10] : ''}`;
    return `${ones[Math.floor(val / 100)]} Hundred${val % 100 ? ' ' + helper(val % 100) : ''}`;
  };

  if (n >= 1000) {
    return `${helper(Math.floor(n / 1000))} Thousand${n % 1000 ? ' ' + helper(n % 1000) : ''}`;
  }
  return helper(n);
}

function SchoolMonogram({ name, className }: { name: string; className?: string }) {
  const initials = (name || 'SC')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');
  return (
    <div className={cn('flex items-center justify-center font-black tracking-tight shrink-0', className)}>
      {initials || 'SC'}
    </div>
  );
}

function StudentPhotoBox({
  photoUrl,
  name,
  className,
  fallbackClass
}: {
  photoUrl?: string;
  name: string;
  className?: string;
  fallbackClass?: string;
}) {
  const initials = (name || 'S')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');
  return (
    <div className={cn('overflow-hidden flex flex-col items-center justify-center shrink-0 bg-white', className)}>
      {photoUrl ? (
        <img
          src={photoUrl}
          alt={name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <div className={cn('w-full h-full flex flex-col items-center justify-center text-center', fallbackClass)}>
          <span className="text-sm font-black leading-none">{initials || 'ST'}</span>
          <span className="text-[7px] font-extrabold uppercase tracking-wider mt-0.5">Photo</span>
        </div>
      )}
    </div>
  );
}

const SHARP_TEXT_STYLE: React.CSSProperties = {
  WebkitFontSmoothing: 'antialiased',
  MozOsxFontSmoothing: 'grayscale',
  textRendering: 'geometricPrecision'
};

function GradingScaleStrip({ tone }: { tone: 'gold' | 'indigo' | 'emerald' | 'crimson' | 'teal' | 'mono' }) {
  const items = [
    ['A+', '90–100%'],
    ['A', '80–89%'],
    ['B+', '70–79%'],
    ['B', '60–69%'],
    ['C', '50–59%'],
    ['D', '40–49%'],
    ['F', '< 40%']
  ];
  const styleMap = {
    gold: 'border-amber-800/50 bg-amber-50/90 text-[#0f2347]',
    indigo: 'border-indigo-300 bg-indigo-50/80 text-indigo-950',
    emerald: 'border-emerald-300 bg-emerald-50/90 text-emerald-950',
    crimson: 'border-red-900/45 bg-red-50/80 text-red-950',
    teal: 'border-cyan-300 bg-cyan-50/80 text-slate-950',
    mono: 'border-black bg-white text-black'
  };
  return (
    <div className={cn('grid grid-cols-7 border rounded text-[9.5px] text-center', styleMap[tone])}>
      {items.map(([g, range], i) => (
        <div
          key={g}
          className={cn(
            'py-1 px-1',
            i !== items.length - 1 && 'border-r border-current/25'
          )}
        >
          <div className="font-black text-[10.5px]">{g}</div>
          <div className="font-semibold font-mono">{range}</div>
        </div>
      ))}
    </div>
  );
}

function SignatureRow({
  school,
  accentClass,
  lineClass
}: {
  school: MarksheetSchoolInfo;
  accentClass: string;
  lineClass: string;
}) {
  return (
    <div className="grid grid-cols-2 gap-24 pt-8 px-6 items-end text-center text-[10.5px]">
      <div>
        <div className={cn('border-b-2 h-10 mb-1.5', lineClass)} />
        <div className={cn('font-extrabold uppercase tracking-wider', accentClass)}>Class Teacher</div>
      </div>
      <div>
        <div className={cn('border-b-2 h-10 mb-1.5 flex items-end justify-center pb-1', lineClass)}>
          {school.principalSignatureUrl ? (
            <img
              src={school.principalSignatureUrl}
              alt="Principal Signature"
              referrerPolicy="no-referrer"
              className="h-9 object-contain"
            />
          ) : null}
        </div>
        <div className={cn('font-extrabold uppercase tracking-wider', accentClass)}>Principal</div>
        {school.principalName && (
          <div className="text-[9.5px] font-bold text-slate-800">{school.principalName}</div>
        )}
      </div>
    </div>
  );
}

function ScoreRing({ percentage }: { percentage: number }) {
  const clamped = Math.max(0, Math.min(100, percentage));
  const r = 28;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  return (
    <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
      <svg className="w-16 h-16 -rotate-90" viewBox="0 0 68 68">
        <circle cx="34" cy="34" r={r} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="6" />
        <circle
          cx="34"
          cy="34"
          r={r}
          fill="none"
          stroke={clamped >= 40 ? '#5eead4' : '#fda4af'}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-[12px] font-black text-white font-mono">{clamped.toFixed(0)}%</span>
        <span className="text-[7px] uppercase tracking-wider text-cyan-100 font-bold mt-0.5">Score</span>
      </div>
    </div>
  );
}

export default function MarksheetCard({
  template,
  result,
  school,
  studentMeta,
  options = DEFAULT_MARKSHEET_OPTIONS
}: MarksheetProps) {
  const totalMax = result.subjects.reduce((s, sub) => s + (Number(sub.maxMarks) || 0), 0);
  const totalObtained = result.subjects.reduce((s, sub) => s + (Number(sub.obtainedMarks) || 0), 0);
  const pct = totalMax > 0 ? Number(((totalObtained / totalMax) * 100).toFixed(2)) : Number(result.percentage) || 0;
  const isPass = result.status === 'Pass';
  const sessionText = school.sessionLabel || `${new Date().getFullYear() - 1}–${new Date().getFullYear()}`;
  const todayStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const schoolName = school.schoolName || 'School Name';

  const logoEl = (sizeClass: string, monoClass: string) =>
    school.logoUrl ? (
      <img
        src={school.logoUrl}
        alt={schoolName}
        referrerPolicy="no-referrer"
        className={cn(sizeClass, 'object-contain shrink-0')}
      />
    ) : (
      <SchoolMonogram name={schoolName} className={cn(sizeClass, monoClass)} />
    );

  // =========================================================================
  // 1. ROYAL HERITAGE (Deep Navy & Antique Gold Certificate Style)
  // =========================================================================
  if (template === 'heritage-gold') {
    return (
      <div
        style={SHARP_TEXT_STYLE}
        className="relative bg-[#fffdf7] text-[#0f2347] p-5 w-full max-w-[794px] mx-auto shadow-lg overflow-hidden print:shadow-none print:max-w-none print:min-h-[287mm] flex flex-col justify-between font-serif"
      >
        {/* Double ornate border */}
        <div className="border-[3px] border-[#0f2347] p-1.5 flex-1 flex flex-col relative">
          <div className="border border-[#b8860b] p-5 flex-1 flex flex-col justify-between relative">
            {/* Corner ornaments */}
            <div className="absolute top-0 left-0 w-6 h-6 border-t-[3px] border-l-[3px] border-[#b8860b]" />
            <div className="absolute top-0 right-0 w-6 h-6 border-t-[3px] border-r-[3px] border-[#b8860b]" />
            <div className="absolute bottom-0 left-0 w-6 h-6 border-b-[3px] border-l-[3px] border-[#b8860b]" />
            <div className="absolute bottom-0 right-0 w-6 h-6 border-b-[3px] border-r-[3px] border-[#b8860b]" />

            {/* Subtle Crest Watermark */}
            {options.showWatermark && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.045]">
                <Award className="w-72 h-72 text-[#b8860b]" />
              </div>
            )}

            <div className="relative z-10 space-y-4">
              {/* Header */}
              <div className="flex items-center justify-between gap-4 border-b-2 border-[#b8860b] pb-3.5">
                {logoEl('w-16 h-16 rounded-full border-2 border-[#b8860b] bg-white p-0.5', 'bg-[#0f2347] text-[#f5d78e] text-lg')}
                <div className="text-center flex-1">
                  <div className="text-[10px] font-sans font-extrabold uppercase tracking-[0.26em] text-[#8a6506]">
                    Academic Session {sessionText}
                  </div>
                  <h1 className="text-2xl font-black uppercase tracking-wide text-[#0f2347] leading-tight mt-0.5">
                    {schoolName}
                  </h1>
                  <p className="text-[10.5px] font-sans font-semibold text-slate-800 mt-0.5">
                    {school.address || ''}{school.phone ? ` • Tel: ${school.phone}` : ''}
                  </p>
                </div>
                <StudentPhotoBox
                  photoUrl={studentMeta?.photoUrl}
                  name={result.studentName}
                  className="w-[64px] h-[76px] rounded-[4px] border-2 border-[#0f2347] ring-1 ring-[#b8860b] shadow-xs font-sans"
                  fallbackClass="bg-amber-50 text-[#0f2347]"
                />
              </div>

              {/* Certificate Ribbon */}
              <div className="text-center py-1">
                <div className="inline-block bg-[#0f2347] text-[#fde68a] px-6 py-1.5 font-sans text-xs font-black uppercase tracking-[0.2em] border border-[#b8860b]">
                  Statement of Marks — {result.examName}
                </div>
              </div>

              {/* Student Details Box */}
              <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 bg-amber-50/60 border border-[#b8860b]/60 px-4 py-3 text-[11.5px] font-sans">
                <div className="flex justify-between border-b border-amber-300/80 pb-1">
                  <span className="text-slate-700 font-bold uppercase text-[10px]">Student Name</span>
                  <span className="font-black text-[#0f2347]">{result.studentName}</span>
                </div>
                <div className="flex justify-between border-b border-amber-300/80 pb-1">
                  <span className="text-slate-700 font-bold uppercase text-[10px]">Admission No</span>
                  <span className="font-mono font-extrabold text-[#0f2347]">{result.studentId}</span>
                </div>
                <div className="flex justify-between border-b border-amber-300/80 pb-1">
                  <span className="text-slate-700 font-bold uppercase text-[10px]">Class / Section</span>
                  <span className="font-extrabold text-[#0f2347]">{result.className}</span>
                </div>
                <div className="flex justify-between border-b border-amber-300/80 pb-1">
                  <span className="text-slate-700 font-bold uppercase text-[10px]">Roll No</span>
                  <span className="font-mono font-extrabold text-[#0f2347]">{result.roll || '-'}</span>
                </div>
                {studentMeta?.fatherName && (
                  <div className="flex justify-between">
                    <span className="text-slate-700 font-bold uppercase text-[10px]">Guardian</span>
                    <span className="font-bold text-[#0f2347]">{studentMeta.fatherName}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-700 font-bold uppercase text-[10px]">Issue Date</span>
                  <span className="font-bold text-[#0f2347]">{todayStr}</span>
                </div>
              </div>

              {/* Marks Table */}
              <table className="w-full border-collapse text-[11px] font-sans border border-[#0f2347]">
                <thead>
                  <tr className="bg-[#0f2347] text-[#f5d78e] uppercase tracking-wider text-[10px]">
                    <th className="py-2 px-2.5 border border-[#0f2347] w-10 text-center">Sl.</th>
                    <th className="py-2 px-3 border border-[#0f2347] text-left">Subject</th>
                    <th className="py-2 px-2.5 border border-[#0f2347] text-center w-20">Max Marks</th>
                    {options.showPassMarks && (
                      <th className="py-2 px-2.5 border border-[#0f2347] text-center w-20">Pass Marks</th>
                    )}
                    <th className="py-2 px-2.5 border border-[#0f2347] text-center w-24">Obtained</th>
                    <th className="py-2 px-2.5 border border-[#0f2347] text-center w-16">Grade</th>
                    <th className="py-2 px-2.5 border border-[#0f2347] text-center w-20">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {result.subjects.map((sub, i) => {
                    const max = Number(sub.maxMarks) || 100;
                    const obt = Number(sub.obtainedMarks) || 0;
                    const passM = Math.ceil(max * 0.4);
                    const subPct = max > 0 ? (obt / max) * 100 : 0;
                    const subPass = obt >= passM;
                    return (
                      <tr key={`${sub.subject}-${i}`} className={i % 2 === 0 ? 'bg-white' : 'bg-amber-50/45'}>
                        <td className="py-1.5 px-2.5 border border-[#0f2347]/55 text-center font-mono font-bold text-[#0f2347]">{i + 1}</td>
                        <td className="py-1.5 px-3 border border-[#0f2347]/55 font-extrabold text-[#0f2347]">{sub.subject}</td>
                        <td className="py-1.5 px-2.5 border border-[#0f2347]/55 text-center font-mono font-bold text-slate-900 tabular-nums">{max}</td>
                        {options.showPassMarks && (
                          <td className="py-1.5 px-2.5 border border-[#0f2347]/55 text-center font-mono font-bold text-slate-800 tabular-nums">{passM}</td>
                        )}
                        <td className="py-1.5 px-2.5 border border-[#0f2347]/55 text-center font-mono font-black text-[#0f2347] tabular-nums">{obt}</td>
                        <td className="py-1.5 px-2.5 border border-[#0f2347]/55 text-center font-mono font-extrabold text-[#8a6506]">{getSubjectGrade(subPct)}</td>
                        <td className={cn('py-1.5 px-2.5 border border-[#0f2347]/55 text-center font-extrabold', subPass ? 'text-emerald-900' : 'text-rose-800')}>
                          {subPass ? 'Pass' : 'Fail'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-amber-100/75 font-black text-[#0f2347] border-t-2 border-[#0f2347]">
                    <td colSpan={2} className="py-2 px-3 border border-[#0f2347]/40 uppercase text-[10px] tracking-wider">
                      Grand Total ({numberToWords(totalObtained)} Only)
                    </td>
                    <td className="py-2 px-2.5 border border-[#0f2347]/40 text-center font-mono tabular-nums">{totalMax}</td>
                    {options.showPassMarks && <td className="py-2 px-2.5 border border-[#0f2347]/40 text-center font-mono">—</td>}
                    <td className="py-2 px-2.5 border border-[#0f2347]/40 text-center font-mono text-sm tabular-nums">{totalObtained}</td>
                    <td className="py-2 px-2.5 border border-[#0f2347]/40 text-center font-mono text-sm">{result.grade}</td>
                    <td className={cn('py-2 px-2.5 border border-[#0f2347]/40 text-center font-black uppercase', isPass ? 'text-emerald-800' : 'text-rose-700')}>
                      {result.status}
                    </td>
                  </tr>
                </tfoot>
              </table>

              {/* Summary Seal Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0f2347] text-white px-4 py-2.5 font-sans">
                <div className="flex items-center gap-6">
                  <div>
                    <div className="text-[9px] uppercase tracking-widest text-[#f5d78e]">Percentage</div>
                    <div className="text-lg font-black font-mono tabular-nums">{pct.toFixed(2)}%</div>
                  </div>
                  <div className="h-8 w-px bg-white/20" />
                  <div>
                    <div className="text-[9px] uppercase tracking-widest text-[#f5d78e]">Overall Grade</div>
                    <div className="text-lg font-black font-mono">{result.grade}</div>
                  </div>
                  <div className="h-8 w-px bg-white/20" />
                  <div>
                    <div className="text-[9px] uppercase tracking-widest text-[#f5d78e]">Final Result</div>
                    <div className={cn('text-sm font-black uppercase tracking-wider', isPass ? 'text-emerald-300' : 'text-rose-300')}>
                      {isPass ? 'PASSED' : 'NEEDS IMPROVEMENT'}
                    </div>
                  </div>
                </div>
                <div className="w-11 h-11 rounded-full bg-gradient-to-br from-amber-300 to-[#b8860b] text-[#0f2347] flex items-center justify-center shadow-md shrink-0">
                  <Star className="w-5 h-5 fill-current" />
                </div>
              </div>

              {options.showRemarks && result.remarks && (
                <div className="border-l-4 border-[#b8860b] bg-amber-50/75 px-3 py-2 text-[11px] font-sans">
                  <strong className="text-[#0f2347] uppercase text-[10px] tracking-wider">Teacher&apos;s Remark: </strong>
                  <span className="italic font-semibold text-slate-900">{result.remarks}</span>
                </div>
              )}
            </div>

            <div className="relative z-10 space-y-3 pt-4 font-sans">
              {options.showGradingScale && <GradingScaleStrip tone="gold" />}
              {options.showSignatures && (
                <SignatureRow school={school} accentClass="text-[#0f2347]" lineClass="border-[#0f2347]" />
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. SWISS MODERN (Crisp Minimal Ledger + Left Indigo Accent + Visual Bars)
  // =========================================================================
  if (template === 'executive-minimal') {
    return (
      <div
        style={SHARP_TEXT_STYLE}
        className="bg-white text-slate-950 w-full max-w-[794px] mx-auto shadow-lg overflow-hidden print:shadow-none print:max-w-none print:min-h-[287mm] flex border border-slate-300 font-sans"
      >
        {/* Left Vertical Accent Rail */}
        <div className="w-3 bg-gradient-to-b from-slate-950 via-indigo-700 to-violet-500 shrink-0" />
        <div className="flex-1 p-7 flex flex-col justify-between">
          <div className="space-y-5">
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                {logoEl('w-14 h-14 rounded-xl border border-slate-300 p-1 bg-white', 'bg-indigo-700 text-white text-base')}
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-indigo-700">
                    Academic Report Card • {sessionText}
                  </div>
                  <h1 className="text-xl font-black tracking-tight text-slate-950 leading-tight mt-0.5">
                    {schoolName}
                  </h1>
                  <p className="text-[10.5px] font-semibold text-slate-800 mt-0.5">
                    {school.address || ''}{school.email ? ` · ${school.email}` : ''}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[10px] font-extrabold uppercase tracking-widest text-slate-700">Examination</div>
                <div className="text-sm font-black text-indigo-800">{result.examName}</div>
                <div className="text-[10px] font-mono font-bold text-slate-700 mt-0.5">Issued {todayStr}</div>
              </div>
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-4 border border-slate-300 rounded-xl overflow-hidden divide-x divide-slate-300">
              <div className="p-3 bg-slate-50">
                <div className="text-[9.5px] uppercase tracking-wider font-extrabold text-slate-700">Total Score</div>
                <div className="text-base font-black font-mono text-slate-950 tabular-nums">{totalObtained}<span className="text-slate-700 font-bold text-xs">/{totalMax}</span></div>
              </div>
              <div className="p-3 bg-indigo-50/80">
                <div className="text-[9.5px] uppercase tracking-wider font-extrabold text-indigo-800">Percentage</div>
                <div className="text-base font-black font-mono text-indigo-950 tabular-nums">{pct.toFixed(2)}%</div>
              </div>
              <div className="p-3 bg-violet-50/80">
                <div className="text-[9.5px] uppercase tracking-wider font-extrabold text-violet-800">Grade</div>
                <div className="text-base font-black font-mono text-violet-950">{result.grade}</div>
              </div>
              <div className={cn('p-3', isPass ? 'bg-emerald-50' : 'bg-rose-50')}>
                <div className={cn('text-[9.5px] uppercase tracking-wider font-extrabold', isPass ? 'text-emerald-800' : 'text-rose-800')}>Outcome</div>
                <div className={cn('text-base font-black uppercase', isPass ? 'text-emerald-950' : 'text-rose-900')}>{result.status}</div>
              </div>
            </div>

            {/* Student Identity + Photo */}
            <div className="flex items-center justify-between gap-4 py-2 border-y border-slate-300">
              <div className="grid grid-cols-4 gap-3 text-[11px] flex-1">
                <div className="col-span-2">
                  <div className="text-[9.5px] uppercase tracking-wider font-extrabold text-slate-700">Student</div>
                  <div className="font-black text-sm text-slate-950">{result.studentName}</div>
                </div>
                <div>
                  <div className="text-[9.5px] uppercase tracking-wider font-extrabold text-slate-700">Admission ID</div>
                  <div className="font-mono font-extrabold text-indigo-800">{result.studentId}</div>
                </div>
                <div>
                  <div className="text-[9.5px] uppercase tracking-wider font-extrabold text-slate-700">Class · Roll</div>
                  <div className="font-extrabold text-slate-950">{result.className} · #{result.roll || '-'}</div>
                </div>
              </div>
              <StudentPhotoBox
                photoUrl={studentMeta?.photoUrl}
                name={result.studentName}
                className="w-[54px] h-[64px] rounded-md border border-indigo-400 shadow-xs"
                fallbackClass="bg-indigo-50 text-indigo-900"
              />
            </div>

            {/* Subject Breakdown with Progress Bars */}
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="border-b-2 border-slate-900 text-slate-800 uppercase tracking-wider text-[9.5px] font-extrabold">
                  <th className="py-2 text-left">Subject</th>
                  <th className="py-2 px-2 text-left w-36">Performance</th>
                  <th className="py-2 px-2 text-right w-16">Max</th>
                  {options.showPassMarks && <th className="py-2 px-2 text-right w-16">Pass</th>}
                  <th className="py-2 px-2 text-right w-16">Score</th>
                  <th className="py-2 pl-2 text-center w-14">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {result.subjects.map((sub, i) => {
                  const max = Number(sub.maxMarks) || 100;
                  const obt = Number(sub.obtainedMarks) || 0;
                  const passM = Math.ceil(max * 0.4);
                  const subPct = Math.min(100, Math.max(0, max > 0 ? (obt / max) * 100 : 0));
                  return (
                    <tr key={`${sub.subject}-${i}`}>
                      <td className="py-2.5 font-bold text-slate-900">{sub.subject}</td>
                      <td className="py-2.5 px-2">
                        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={cn(
                              'h-full rounded-full',
                              subPct >= 80 ? 'bg-indigo-600' : subPct >= 60 ? 'bg-sky-500' : subPct >= 40 ? 'bg-amber-500' : 'bg-rose-500'
                            )}
                            style={{ width: `${subPct}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono font-bold text-slate-800 tabular-nums">{max}</td>
                      {options.showPassMarks && <td className="py-2.5 px-2 text-right font-mono font-bold text-slate-700 tabular-nums">{passM}</td>}
                      <td className="py-2.5 px-2 text-right font-mono font-black text-slate-950 tabular-nums">{obt}</td>
                      <td className="py-2.5 pl-2 text-center font-mono font-black text-indigo-800">{getSubjectGrade(subPct)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {options.showRemarks && result.remarks && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-300 text-[11px]">
                <span className="text-[9.5px] font-black uppercase tracking-widest text-indigo-800 block mb-0.5">Faculty Evaluation</span>
                <p className="text-slate-900 font-semibold">{result.remarks}</p>
              </div>
            )}
          </div>

          <div className="space-y-3 pt-4">
            {options.showGradingScale && <GradingScaleStrip tone="indigo" />}
            {options.showSignatures && (
              <SignatureRow school={school} accentClass="text-slate-950" lineClass="border-slate-700" />
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 3. OXFORD BOTANICAL (Rich Emerald & Copper Prestigious Academy)
  // =========================================================================
  if (template === 'emerald-academy') {
    return (
      <div
        style={SHARP_TEXT_STYLE}
        className="bg-[#f8fdfb] text-emerald-950 w-full max-w-[794px] mx-auto shadow-lg overflow-hidden print:shadow-none print:max-w-none print:min-h-[287mm] flex flex-col justify-between border-2 border-emerald-900 font-serif"
      >
        {/* Emerald Top Banner */}
        <div className="bg-gradient-to-r from-emerald-950 via-emerald-800 to-teal-900 text-white px-7 py-4 relative">
          <div className="h-1 bg-gradient-to-r from-amber-300 via-amber-500 to-amber-300 absolute inset-x-0 bottom-0" />
          <div className="flex items-center justify-between gap-4">
            {logoEl('w-16 h-16 rounded-full bg-white p-1 border-2 border-amber-400', 'bg-amber-400 text-emerald-950 text-lg')}
            <div className="text-center flex-1">
              <div className="text-[9.5px] font-sans font-extrabold uppercase tracking-[0.26em] text-amber-300">
                Academic Progress Report • {sessionText}
              </div>
              <h1 className="text-2xl font-black tracking-wide leading-tight mt-0.5">{schoolName}</h1>
              <p className="text-[10.5px] font-sans font-medium text-emerald-50 mt-0.5">
                {school.address || ''}{school.phone ? ` | ${school.phone}` : ''}
              </p>
              <div className="text-[10.5px] font-sans font-extrabold text-amber-200 mt-1">
                {result.examName}
              </div>
            </div>
            <StudentPhotoBox
              photoUrl={studentMeta?.photoUrl}
              name={result.studentName}
              className="w-[58px] h-[70px] rounded-md border-2 border-amber-400 shadow-sm font-sans"
              fallbackClass="bg-emerald-50 text-emerald-950"
            />
          </div>
        </div>

        <div className="p-6 flex-1 flex flex-col justify-between relative">
          {options.showWatermark && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.04]">
              <BookOpen className="w-72 h-72 text-emerald-900" />
            </div>
          )}

          <div className="relative z-10 space-y-4">
            {/* Student Info Card */}
            <div className="grid grid-cols-3 gap-2.5 font-sans text-[11px]">
              <div className="col-span-2 p-2.5 rounded-lg bg-white border border-emerald-200">
                <span className="text-[9px] uppercase font-bold text-emerald-700 tracking-wider block">Scholar Name</span>
                <span className="text-sm font-black text-emerald-950">{result.studentName}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-emerald-200">
                <span className="text-[9px] uppercase font-bold text-emerald-700 tracking-wider block">Admission No</span>
                <span className="font-mono font-black text-emerald-950">{result.studentId}</span>
              </div>
              <div className="p-2 rounded-lg bg-emerald-50/80 border border-emerald-200">
                <span className="text-[9px] uppercase font-bold text-emerald-700 tracking-wider block">Class / Section</span>
                <span className="font-bold">{result.className}</span>
              </div>
              <div className="p-2 rounded-lg bg-emerald-50/80 border border-emerald-200">
                <span className="text-[9px] uppercase font-bold text-emerald-700 tracking-wider block">Roll No</span>
                <span className="font-mono font-bold">{result.roll || '-'}</span>
              </div>
              <div className="p-2 rounded-lg bg-amber-50/80 border border-amber-200">
                <span className="text-[9px] uppercase font-bold text-amber-800 tracking-wider block">Date Issued</span>
                <span className="font-bold">{todayStr}</span>
              </div>
            </div>

            {/* Table */}
            <table className="w-full border-collapse font-sans text-[11px] border border-emerald-800">
              <thead>
                <tr className="bg-emerald-900 text-amber-100 uppercase tracking-wider text-[10px]">
                  <th className="py-2 px-2.5 border border-emerald-800 text-center w-10">#</th>
                  <th className="py-2 px-3 border border-emerald-800 text-left">Subject</th>
                  <th className="py-2 px-2.5 border border-emerald-800 text-center w-20">Max</th>
                  {options.showPassMarks && <th className="py-2 px-2.5 border border-emerald-800 text-center w-20">Pass</th>}
                  <th className="py-2 px-2.5 border border-emerald-800 text-center w-24">Obtained</th>
                  <th className="py-2 px-2.5 border border-emerald-800 text-center w-20">%</th>
                  <th className="py-2 px-2.5 border border-emerald-800 text-center w-16">Grade</th>
                </tr>
              </thead>
              <tbody>
                {result.subjects.map((sub, i) => {
                  const max = Number(sub.maxMarks) || 100;
                  const obt = Number(sub.obtainedMarks) || 0;
                  const passM = Math.ceil(max * 0.4);
                  const subPct = max > 0 ? (obt / max) * 100 : 0;
                  return (
                    <tr key={`${sub.subject}-${i}`} className={i % 2 === 0 ? 'bg-white' : 'bg-emerald-50/60'}>
                      <td className="py-1.5 px-2.5 border border-emerald-200 text-center font-mono text-emerald-700">{i + 1}</td>
                      <td className="py-1.5 px-3 border border-emerald-200 font-bold">{sub.subject}</td>
                      <td className="py-1.5 px-2.5 border border-emerald-200 text-center font-mono tabular-nums">{max}</td>
                      {options.showPassMarks && <td className="py-1.5 px-2.5 border border-emerald-300 text-center font-mono font-bold text-slate-800 tabular-nums">{passM}</td>}
                      <td className="py-1.5 px-2.5 border border-emerald-200 text-center font-mono font-black tabular-nums">{obt}</td>
                      <td className="py-1.5 px-2.5 border border-emerald-200 text-center font-mono tabular-nums">{subPct.toFixed(0)}%</td>
                      <td className="py-1.5 px-2.5 border border-emerald-200 text-center font-mono font-black text-amber-700">{getSubjectGrade(subPct)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-emerald-100/90 font-black text-emerald-950 border-t-2 border-emerald-800">
                  <td colSpan={2} className="py-2 px-3 border border-emerald-300 uppercase text-[10px]">Total Aggregate</td>
                  <td className="py-2 px-2.5 border border-emerald-300 text-center font-mono tabular-nums">{totalMax}</td>
                  {options.showPassMarks && <td className="py-2 px-2.5 border border-emerald-300 text-center font-mono">—</td>}
                  <td className="py-2 px-2.5 border border-emerald-300 text-center font-mono text-sm tabular-nums">{totalObtained}</td>
                  <td className="py-2 px-2.5 border border-emerald-300 text-center font-mono tabular-nums">{pct.toFixed(1)}%</td>
                  <td className="py-2 px-2.5 border border-emerald-300 text-center font-mono text-amber-800">{result.grade}</td>
                </tr>
              </tfoot>
            </table>

            {/* Result Banner */}
            <div className={cn(
              'rounded-lg px-4 py-2.5 border flex items-center justify-between font-sans',
              isPass ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : 'bg-rose-50 border-rose-300 text-rose-900'
            )}>
              <div className="flex items-center gap-2 font-black text-xs uppercase tracking-wider">
                {isPass ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <XCircle className="w-4 h-4 text-rose-600" />}
                <span>Result: {result.status}</span>
              </div>
              <div className="text-[11px] font-semibold">
                In Words: <strong>{numberToWords(totalObtained)} Only</strong>
              </div>
            </div>

            {options.showRemarks && result.remarks && (
              <div className="border border-amber-300 bg-amber-50/50 rounded-lg px-3 py-2 text-[11px] font-sans">
                <strong className="text-amber-900 uppercase text-[10px] tracking-wider">Remarks: </strong>
                <span className="text-slate-700">{result.remarks}</span>
              </div>
            )}
          </div>

          <div className="relative z-10 space-y-3 pt-4 font-sans">
            {options.showGradingScale && <GradingScaleStrip tone="emerald" />}
            {options.showSignatures && (
              <SignatureRow school={school} accentClass="text-emerald-900" lineClass="border-emerald-700/50" />
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 4. IMPERIAL BOARD (Classic Maroon & Parchment State/CBSE Board Official)
  // =========================================================================
  if (template === 'imperial-crimson') {
    return (
      <div
        style={SHARP_TEXT_STYLE}
        className="bg-[#fffef5] text-stone-950 p-4 w-full max-w-[794px] mx-auto shadow-lg overflow-hidden print:shadow-none print:max-w-none print:min-h-[287mm] flex flex-col font-serif"
      >
        <div className="border-[3px] border-[#7f1d1d] p-1 flex-1 flex flex-col">
          <div className="border border-[#ca8a04] p-5 flex-1 flex flex-col justify-between relative">
            {options.showWatermark && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.04]">
                <ShieldCheck className="w-72 h-72 text-[#7f1d1d]" />
              </div>
            )}

            <div className="relative z-10 space-y-3.5">
              {/* Official Board Header */}
              <div className="flex items-center gap-4 border-b-2 border-[#7f1d1d] pb-3">
                {logoEl('w-16 h-16 rounded-md border-2 border-[#7f1d1d] bg-white p-0.5', 'bg-[#7f1d1d] text-amber-200 text-lg')}
                <div className="text-center flex-1">
                  <h1 className="text-2xl font-black uppercase tracking-wider text-[#7f1d1d] leading-tight">
                    {schoolName}
                  </h1>
                  <p className="text-[10.5px] font-sans font-semibold text-stone-800 mt-0.5">
                    {school.address || ''}{school.phone ? ` • Ph: ${school.phone}` : ''}
                  </p>
                  <div className="inline-block mt-1.5 px-4 py-0.5 border border-[#7f1d1d] bg-[#7f1d1d] text-amber-100 font-sans text-[10px] font-black uppercase tracking-[0.2em]">
                    Marks Statement • {sessionText}
                  </div>
                </div>
                <StudentPhotoBox
                  photoUrl={studentMeta?.photoUrl}
                  name={result.studentName}
                  className="w-[58px] h-[70px] rounded-[2px] border-2 border-[#7f1d1d] font-sans"
                  fallbackClass="bg-red-50 text-[#7f1d1d]"
                />
              </div>

              <div className="text-center font-sans font-black text-xs uppercase tracking-[0.18em] text-stone-800 underline underline-offset-4 decoration-[#ca8a04]">
                {result.examName}
              </div>

              {/* Tabular Candidate Details */}
              <table className="w-full border-collapse text-[11px] font-sans border border-[#7f1d1d]/50">
                <tbody>
                  <tr>
                    <td className="px-2.5 py-1.5 bg-red-50/60 border border-[#7f1d1d]/30 font-bold text-[#7f1d1d] w-32">Candidate Name</td>
                    <td className="px-2.5 py-1.5 border border-[#7f1d1d]/30 font-black uppercase">{result.studentName}</td>
                    <td className="px-2.5 py-1.5 bg-red-50/60 border border-[#7f1d1d]/30 font-bold text-[#7f1d1d] w-28">Admission No</td>
                    <td className="px-2.5 py-1.5 border border-[#7f1d1d]/30 font-mono font-bold w-32">{result.studentId}</td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-1.5 bg-red-50/60 border border-[#7f1d1d]/30 font-bold text-[#7f1d1d]">Class / Section</td>
                    <td className="px-2.5 py-1.5 border border-[#7f1d1d]/30 font-bold">{result.className}</td>
                    <td className="px-2.5 py-1.5 bg-red-50/60 border border-[#7f1d1d]/30 font-bold text-[#7f1d1d]">Date of Issue</td>
                    <td className="px-2.5 py-1.5 border border-[#7f1d1d]/30 font-semibold">{todayStr}</td>
                  </tr>
                </tbody>
              </table>

              {/* Statement Table */}
              <table className="w-full border-collapse text-[11px] font-sans border-2 border-[#7f1d1d]">
                <thead>
                  <tr className="bg-[#7f1d1d] text-white uppercase tracking-wider text-[10px]">
                    <th className="py-2 px-2 border border-[#7f1d1d] w-14 text-center">Code</th>
                    <th className="py-2 px-3 border border-[#7f1d1d] text-left">Subject Title</th>
                    <th className="py-2 px-2 border border-[#7f1d1d] text-center w-16">Max</th>
                    {options.showPassMarks && <th className="py-2 px-2 border border-[#7f1d1d] text-center w-16">Min</th>}
                    <th className="py-2 px-2 border border-[#7f1d1d] text-center w-20">Marks</th>
                    <th className="py-2 px-2 border border-[#7f1d1d] text-left">In Words</th>
                    <th className="py-2 px-2 border border-[#7f1d1d] text-center w-14">Grade</th>
                  </tr>
                </thead>
                <tbody>
                  {result.subjects.map((sub, i) => {
                    const max = Number(sub.maxMarks) || 100;
                    const obt = Number(sub.obtainedMarks) || 0;
                    const passM = Math.ceil(max * 0.4);
                    const subPct = max > 0 ? (obt / max) * 100 : 0;
                    return (
                      <tr key={`${sub.subject}-${i}`} className={i % 2 === 0 ? 'bg-white' : 'bg-amber-50/40'}>
                        <td className="py-1.5 px-2 border border-[#7f1d1d]/45 text-center font-mono font-bold text-stone-800">
                          {String(101 + i)}
                        </td>
                        <td className="py-1.5 px-3 border border-[#7f1d1d]/45 font-extrabold uppercase text-[10px]">{sub.subject}</td>
                        <td className="py-1.5 px-2 border border-[#7f1d1d]/45 text-center font-mono font-bold tabular-nums">{max}</td>
                        {options.showPassMarks && <td className="py-1.5 px-2 border border-[#7f1d1d]/45 text-center font-mono font-bold text-stone-800 tabular-nums">{passM}</td>}
                        <td className="py-1.5 px-2 border border-[#7f1d1d]/35 text-center font-mono font-black tabular-nums">{obt}</td>
                        <td className="py-1.5 px-2 border border-[#7f1d1d]/35 text-[10px] text-stone-600">{numberToWords(obt)}</td>
                        <td className="py-1.5 px-2 border border-[#7f1d1d]/35 text-center font-mono font-black text-[#7f1d1d]">{getSubjectGrade(subPct)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-red-50 font-black border-t-2 border-[#7f1d1d]">
                    <td colSpan={2} className="py-2 px-3 border border-[#7f1d1d]/40 uppercase text-[10px] text-[#7f1d1d]">
                      Aggregate Total
                    </td>
                    <td className="py-2 px-2 border border-[#7f1d1d]/40 text-center font-mono tabular-nums">{totalMax}</td>
                    {options.showPassMarks && <td className="py-2 px-2 border border-[#7f1d1d]/40 text-center font-mono">—</td>}
                    <td className="py-2 px-2 border border-[#7f1d1d]/40 text-center font-mono text-sm text-[#7f1d1d] tabular-nums">{totalObtained}</td>
                    <td className="py-2 px-2 border border-[#7f1d1d]/40 text-[10px]">{numberToWords(totalObtained)} Only</td>
                    <td className="py-2 px-2 border border-[#7f1d1d]/40 text-center font-mono text-[#7f1d1d]">{result.grade}</td>
                  </tr>
                </tfoot>
              </table>

              <div className="grid grid-cols-3 gap-2 font-sans text-[11px] text-center">
                <div className="border border-[#7f1d1d]/55 bg-white py-2 px-2">
                  <div className="text-[9.5px] uppercase font-extrabold text-stone-800">Percentage</div>
                  <div className="text-base font-black font-mono text-[#7f1d1d] tabular-nums">{pct.toFixed(2)}%</div>
                </div>
                <div className="border border-[#7f1d1d]/55 bg-white py-2 px-2">
                  <div className="text-[9.5px] uppercase font-extrabold text-stone-800">Division / Grade</div>
                  <div className="text-base font-black text-stone-950">{result.grade}</div>
                </div>
                <div className={cn('border py-2 px-2 font-black uppercase', isPass ? 'border-emerald-800 bg-emerald-50 text-emerald-950' : 'border-rose-800 bg-rose-50 text-rose-950')}>
                  <div className="text-[9.5px] font-extrabold">Result</div>
                  <div className="text-base">{result.status}</div>
                </div>
              </div>

              {options.showRemarks && result.remarks && (
                <div className="border border-stone-300 bg-white px-3 py-2 text-[11px] font-sans">
                  <strong className="text-[#7f1d1d] uppercase text-[10px]">Remark: </strong>
                  <span>{result.remarks}</span>
                </div>
              )}
            </div>

            <div className="relative z-10 space-y-3 pt-4 font-sans">
              {options.showGradingScale && <GradingScaleStrip tone="crimson" />}
              {options.showSignatures && (
                <SignatureRow school={school} accentClass="text-[#7f1d1d]" lineClass="border-[#7f1d1d]/50" />
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 5. STEM HORIZON (Modern Teal → Sapphire Gradient + Score Ring Gauge)
  // =========================================================================
  if (template === 'ocean-gradient') {
    return (
      <div
        style={SHARP_TEXT_STYLE}
        className="bg-slate-50 text-slate-950 w-full max-w-[794px] mx-auto shadow-lg overflow-hidden print:shadow-none print:max-w-none print:min-h-[287mm] flex flex-col justify-between rounded-xl border border-cyan-300 font-sans"
      >
        {/* Vibrant Hero Header */}
        <div className="bg-gradient-to-r from-teal-700 via-cyan-700 to-blue-900 text-white px-6 py-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {logoEl('w-14 h-14 rounded-2xl bg-white p-1 shadow-md', 'bg-cyan-400 text-slate-950 text-base')}
            <div className="min-w-0">
              <div className="text-[9.5px] font-extrabold uppercase tracking-[0.22em] text-cyan-100">
                Performance Transcript • {sessionText}
              </div>
              <h1 className="text-xl font-black tracking-tight leading-tight truncate">{schoolName}</h1>
              <p className="text-[10.5px] font-medium text-cyan-50 truncate">{school.address || ''}</p>
            </div>
          </div>
          <ScoreRing percentage={pct} />
        </div>

        <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            {/* Student Strip + Photo */}
            <div className="bg-white rounded-xl border border-cyan-300 p-3 flex items-center gap-3 text-[11px] shadow-xs">
              <StudentPhotoBox
                photoUrl={studentMeta?.photoUrl}
                name={result.studentName}
                className="w-[52px] h-[62px] rounded-lg border border-cyan-400"
                fallbackClass="bg-cyan-50 text-teal-900"
              />
              <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3 min-w-0">
                <div>
                  <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-teal-800">Student Name</div>
                  <div className="font-black text-slate-950 truncate">{result.studentName}</div>
                </div>
                <div>
                  <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-cyan-800">Admission ID</div>
                  <div className="font-mono font-extrabold text-slate-900">{result.studentId}</div>
                </div>
                <div>
                  <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-blue-800">Class · Roll</div>
                  <div className="font-extrabold text-slate-950">{result.className} · {result.roll || '-'}</div>
                </div>
                <div>
                  <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-indigo-800">Examination</div>
                  <div className="font-extrabold text-slate-950 truncate">{result.examName}</div>
                </div>
              </div>
            </div>

            {/* Subject Grid Table */}
            <div className="bg-white rounded-xl border border-cyan-200/80 overflow-hidden shadow-xs">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="bg-gradient-to-r from-slate-900 to-blue-950 text-cyan-100 uppercase tracking-wider text-[10px]">
                    <th className="py-2 px-3 text-left">Subject</th>
                    <th className="py-2 px-2 text-center w-16">Max</th>
                    {options.showPassMarks && <th className="py-2 px-2 text-center w-16">Pass</th>}
                    <th className="py-2 px-2 text-center w-20">Obtained</th>
                    <th className="py-2 px-2 text-left w-36">Mastery</th>
                    <th className="py-2 px-2 text-center w-16">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.subjects.map((sub, i) => {
                    const max = Number(sub.maxMarks) || 100;
                    const obt = Number(sub.obtainedMarks) || 0;
                    const passM = Math.ceil(max * 0.4);
                    const subPct = Math.min(100, Math.max(0, max > 0 ? (obt / max) * 100 : 0));
                    const g = getSubjectGrade(subPct);
                    return (
                      <tr key={`${sub.subject}-${i}`} className={i % 2 === 0 ? 'bg-white' : 'bg-cyan-50/30'}>
                        <td className="py-2 px-3 font-bold text-slate-900">{sub.subject}</td>
                        <td className="py-2 px-2 text-center font-mono font-bold text-slate-800 tabular-nums">{max}</td>
                        {options.showPassMarks && <td className="py-2 px-2 text-center font-mono font-bold text-slate-700 tabular-nums">{passM}</td>}
                        <td className="py-2 px-2 text-center font-mono font-black text-slate-950 tabular-nums">{obt}</td>
                        <td className="py-2 px-2">
                          <div className="flex items-center gap-1.5">
                            <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className={cn(
                                  'h-full rounded-full',
                                  subPct >= 80 ? 'bg-gradient-to-r from-teal-500 to-cyan-500' :
                                    subPct >= 60 ? 'bg-gradient-to-r from-blue-500 to-indigo-500' :
                                      subPct >= 40 ? 'bg-gradient-to-r from-amber-400 to-orange-500' :
                                        'bg-gradient-to-r from-rose-500 to-pink-500'
                                )}
                                style={{ width: `${subPct}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-mono font-extrabold text-slate-800 w-8 text-right tabular-nums">{subPct.toFixed(0)}%</span>
                          </div>
                        </td>
                        <td className={cn(
                          'py-2 px-2 text-center font-mono font-black',
                          g === 'F' ? 'text-rose-600' : g === 'A+' || g === 'A' ? 'text-teal-700' : 'text-blue-700'
                        )}>
                          {g}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-gradient-to-r from-teal-50 via-cyan-50 to-blue-50 font-black border-t-2 border-teal-600">
                    <td className="py-2.5 px-3 text-teal-900 uppercase text-[10px] tracking-wider">Overall Summary</td>
                    <td className="py-2.5 px-2 text-center font-mono tabular-nums">{totalMax}</td>
                    {options.showPassMarks && <td className="py-2.5 px-2 text-center font-mono">—</td>}
                    <td className="py-2.5 px-2 text-center font-mono text-sm text-teal-900 tabular-nums">{totalObtained}</td>
                    <td className="py-2.5 px-2 font-mono text-blue-900 tabular-nums">{pct.toFixed(2)}% • {result.status}</td>
                    <td className="py-2.5 px-2 text-center font-mono text-sm text-blue-900">{result.grade}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {options.showRemarks && result.remarks && (
              <div className="bg-gradient-to-r from-teal-50 to-cyan-50 border border-teal-200 rounded-xl px-3.5 py-2.5 text-[11px]">
                <span className="text-[9px] font-black uppercase tracking-widest text-teal-700 block mb-0.5">Mentor Remark</span>
                <span className="text-slate-800 font-medium">{result.remarks}</span>
              </div>
            )}
          </div>

          <div className="space-y-3 pt-4">
            {options.showGradingScale && <GradingScaleStrip tone="teal" />}
            {options.showSignatures && (
              <SignatureRow school={school} accentClass="text-teal-900" lineClass="border-cyan-400" />
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 6. INK-SAVER PRO (Economical High-Contrast B&W Laser Print)
  // =========================================================================
  return (
    <div
      style={SHARP_TEXT_STYLE}
      className="bg-white text-black p-5 w-full max-w-[794px] mx-auto shadow-lg print:shadow-none print:max-w-none print:min-h-[287mm] flex flex-col justify-between font-sans"
    >
      <div className="border-2 border-black p-5 flex-1 flex flex-col justify-between">
        <div className="space-y-4">
          {/* Crisp B&W Header */}
          <div className="flex items-center justify-between gap-4 border-b-2 border-black pb-3">
            {logoEl('w-14 h-14 border border-black p-0.5 grayscale', 'border border-black bg-white text-black text-base')}
            <div className="text-center flex-1">
              <h1 className="text-xl font-black uppercase tracking-wider leading-tight">{schoolName}</h1>
              <p className="text-[10.5px] font-semibold mt-0.5">{school.address || ''}{school.phone ? ` | Ph: ${school.phone}` : ''}</p>
              <div className="text-[11px] font-black uppercase tracking-[0.2em] mt-1">
                Statement of Marks ({sessionText})
              </div>
            </div>
            <StudentPhotoBox
              photoUrl={studentMeta?.photoUrl}
              name={result.studentName}
              className="w-[56px] h-[68px] border border-black grayscale"
              fallbackClass="bg-white text-black"
            />
          </div>

          {/* Info Grid */}
          <div className="grid grid-cols-2 gap-y-1 gap-x-6 text-[11px] border border-black p-2.5">
            <div><strong>Name:</strong> {result.studentName}</div>
            <div><strong>Admission No:</strong> <span className="font-mono font-bold">{result.studentId}</span></div>
            <div><strong>Class / Section:</strong> {result.className}</div>
            <div><strong>Roll No:</strong> <span className="font-mono font-bold">{result.roll || '-'}</span></div>
            <div><strong>Exam:</strong> {result.examName}</div>
            <div><strong>Issue Date:</strong> {todayStr}</div>
          </div>

          {/* Table */}
          <table className="w-full border-collapse text-[11px] border border-black">
            <thead>
              <tr className="border-b-2 border-black uppercase text-[10px]">
                <th className="py-1.5 px-2 border border-black w-10 text-center">No</th>
                <th className="py-1.5 px-2.5 border border-black text-left">Subject</th>
                <th className="py-1.5 px-2 border border-black text-center w-20">Max Marks</th>
                {options.showPassMarks && <th className="py-1.5 px-2 border border-black text-center w-20">Pass Marks</th>}
                <th className="py-1.5 px-2 border border-black text-center w-24">Obtained</th>
                <th className="py-1.5 px-2 border border-black text-center w-16">Grade</th>
                <th className="py-1.5 px-2 border border-black text-center w-20">Status</th>
              </tr>
            </thead>
            <tbody>
              {result.subjects.map((sub, i) => {
                const max = Number(sub.maxMarks) || 100;
                const obt = Number(sub.obtainedMarks) || 0;
                const passM = Math.ceil(max * 0.4);
                const subPct = max > 0 ? (obt / max) * 100 : 0;
                return (
                  <tr key={`${sub.subject}-${i}`}>
                    <td className="py-1.5 px-2 border border-black text-center font-mono">{i + 1}</td>
                    <td className="py-1.5 px-2.5 border border-black font-bold">{sub.subject}</td>
                    <td className="py-1.5 px-2 border border-black text-center font-mono tabular-nums">{max}</td>
                    {options.showPassMarks && <td className="py-1.5 px-2 border border-black text-center font-mono tabular-nums">{passM}</td>}
                    <td className="py-1.5 px-2 border border-black text-center font-mono font-bold tabular-nums">{obt}</td>
                    <td className="py-1.5 px-2 border border-black text-center font-mono font-bold">{getSubjectGrade(subPct)}</td>
                    <td className="py-1.5 px-2 border border-black text-center font-bold">{obt >= passM ? 'Pass' : 'Fail'}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="font-black border-t-2 border-black">
                <td colSpan={2} className="py-2 px-2.5 border border-black uppercase text-[10px]">
                  Total ({numberToWords(totalObtained)} Only)
                </td>
                <td className="py-2 px-2 border border-black text-center font-mono tabular-nums">{totalMax}</td>
                {options.showPassMarks && <td className="py-2 px-2 border border-black text-center">—</td>}
                <td className="py-2 px-2 border border-black text-center font-mono tabular-nums">{totalObtained}</td>
                <td className="py-2 px-2 border border-black text-center font-mono">{result.grade}</td>
                <td className="py-2 px-2 border border-black text-center uppercase">{result.status}</td>
              </tr>
            </tfoot>
          </table>

          <div className="flex justify-between text-[11px] font-bold border border-black px-3 py-2">
            <span>Percentage: <span className="font-mono">{pct.toFixed(2)}%</span></span>
            <span>Grade: <span className="font-mono">{result.grade}</span></span>
            <span>Final Status: <span className="uppercase">{result.status}</span></span>
          </div>

          {options.showRemarks && result.remarks && (
            <div className="text-[11px] border border-black px-3 py-1.5">
              <strong>Remarks:</strong> {result.remarks}
            </div>
          )}
        </div>

        <div className="space-y-3 pt-4">
          {options.showGradingScale && <GradingScaleStrip tone="mono" />}
          {options.showSignatures && (
            <SignatureRow school={school} accentClass="text-black" lineClass="border-black" />
          )}
        </div>
      </div>
    </div>
  );
}
