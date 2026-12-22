import React, { useEffect, useState } from 'react';
import {
  Lock,
  Unlock,
  Check,
  ExternalLink,
  FileSpreadsheet,
  ClipboardList,
  Award,
  FileText,
  Save,
  Loader2
} from 'lucide-react';
import type { ResultGradingRules } from '../../context/WebsiteContext';
import { getGradeScale, resolveGradingRules } from './resultAnalytics';
import { cn } from '../../lib/utils';

interface ResultPortalRulesViewProps {
  classes: string[];
  restrictedClasses: string[];
  classResultCounts: Record<string, number>;
  gradingRules?: Partial<ResultGradingRules>;
  isSuperAdmin: boolean;
  isUpdatingRestriction: boolean;
  onToggleClassRestriction: (className: string) => void;
  onSaveGradingRules: (rules: ResultGradingRules) => Promise<void>;
  onOpenImport: () => void;
  onOpenImportedStudents: () => void;
  onOpenConsolidatedStudio: () => void;
  onOpenDocumentsStudio: () => void;
  onOpenStudentPortal: () => void;
}

export default function ResultPortalRulesView({
  classes,
  restrictedClasses,
  classResultCounts,
  gradingRules,
  isSuperAdmin,
  isUpdatingRestriction,
  onToggleClassRestriction,
  onSaveGradingRules,
  onOpenImport,
  onOpenImportedStudents,
  onOpenConsolidatedStudio,
  onOpenDocumentsStudio,
  onOpenStudentPortal
}: ResultPortalRulesViewProps) {
  const [draftRules, setDraftRules] = useState<ResultGradingRules>(() => resolveGradingRules(gradingRules));
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraftRules(resolveGradingRules(gradingRules));
  }, [gradingRules]);

  const gradeScale = getGradeScale(draftRules.passPercentage);

  const handleSave = async () => {
    try {
      setIsSaving(true);
      await onSaveGradingRules(resolveGradingRules(draftRules));
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Grading & Pass Criteria */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-5 flex flex-col gap-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Grading &amp; Pass Rules</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Applied when calculating new or edited results, analytics, and merit lists.
              </p>
            </div>
            {savedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <Check className="w-3.5 h-3.5" />
                Saved
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Overall Pass Percentage (%)</span>
              <input
                type="number"
                min={20}
                max={60}
                disabled={!isSuperAdmin}
                value={draftRules.passPercentage}
                onChange={(e) =>
                  setDraftRules((prev) => ({
                    ...prev,
                    passPercentage: Number(e.target.value) || 40
                  }))
                }
                className="mt-1.5 w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono text-slate-900 focus:outline-none focus:border-slate-400 disabled:bg-slate-50 disabled:text-slate-500"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Distinction Threshold (%)</span>
              <input
                type="number"
                min={60}
                max={95}
                disabled={!isSuperAdmin}
                value={draftRules.distinctionPercentage}
                onChange={(e) =>
                  setDraftRules((prev) => ({
                    ...prev,
                    distinctionPercentage: Number(e.target.value) || 75
                  }))
                }
                className="mt-1.5 w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono text-slate-900 focus:outline-none focus:border-slate-400 disabled:bg-slate-50 disabled:text-slate-500"
              />
            </label>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                disabled={!isSuperAdmin}
                checked={draftRules.requireSubjectPass}
                onChange={(e) =>
                  setDraftRules((prev) => ({
                    ...prev,
                    requireSubjectPass: e.target.checked
                  }))
                }
                className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-400"
              />
              <div>
                <div className="text-xs font-medium text-slate-800">Require pass in every subject</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Students scoring below the subject minimum are marked Fail even if overall percentage passes.
                </div>
              </div>
            </label>

            <label className="block max-w-[200px]">
              <span className="text-xs font-medium text-slate-700">Subject Minimum (%)</span>
              <input
                type="number"
                min={15}
                max={50}
                disabled={!isSuperAdmin}
                value={draftRules.subjectPassPercentage}
                onChange={(e) =>
                  setDraftRules((prev) => ({
                    ...prev,
                    subjectPassPercentage: Number(e.target.value) || 33
                  }))
                }
                className="mt-1.5 w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono text-slate-900 focus:outline-none focus:border-slate-400 disabled:bg-slate-50 disabled:text-slate-500"
              />
            </label>
          </div>

          {/* Active Grade Scale Table */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs border-collapse tabular-nums">
              <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2 w-16">Grade</th>
                  <th className="px-3 py-2 w-28">Range</th>
                  <th className="px-3 py-2">Classification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {gradeScale.map((band) => (
                  <tr key={band.grade} className="h-8">
                    <td className="px-3 py-1 font-mono font-semibold text-slate-900">{band.grade}</td>
                    <td className="px-3 py-1 font-mono text-slate-600">
                      {band.grade === 'F'
                        ? `< ${draftRules.passPercentage}%`
                        : `${band.min}% – ${Math.floor(band.max)}%`}
                    </td>
                    <td className="px-3 py-1 text-slate-600">{band.label}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {isSuperAdmin ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{isSaving ? 'Saving...' : 'Save Grading Rules'}</span>
              </button>
            </div>
          ) : (
            <p className="text-[11px] text-slate-400">
              Only Super Administrators can modify school-wide grading rules.
            </p>
          )}
        </div>

        {/* Right: Portal Visibility Matrix + Workflow Shortcuts */}
        <div className="lg:col-span-6 space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Public Result Portal Visibility</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Control which classes can check marks online. Locked classes stay hidden until released.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenStudentPortal}
                className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                <span>Portal</span>
              </button>
            </div>

            <div className="divide-y divide-slate-100 max-h-[360px] overflow-y-auto">
              {classes.map((cls) => {
                const isRestricted = restrictedClasses.includes(cls);
                const count = classResultCounts[cls] || 0;
                return (
                  <div
                    key={cls}
                    className="px-5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900">{cls}</div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {count} {count === 1 ? 'record' : 'records'}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={cn(
                          'text-xs font-medium inline-flex items-center gap-1',
                          isRestricted ? 'text-rose-700' : 'text-emerald-700'
                        )}
                      >
                        {isRestricted ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                        <span>{isRestricted ? 'Locked' : 'Published'}</span>
                      </span>

                      {isSuperAdmin && (
                        <button
                          type="button"
                          disabled={isUpdatingRestriction}
                          onClick={() => onToggleClassRestriction(cls)}
                          className={cn(
                            'h-7 px-2.5 rounded-md border text-xs font-medium transition-colors cursor-pointer disabled:opacity-50',
                            isRestricted
                              ? 'border-emerald-200 text-emerald-700 bg-white hover:bg-emerald-50'
                              : 'border-slate-200 text-slate-700 bg-white hover:bg-slate-100'
                          )}
                        >
                          {isRestricted ? 'Publish' : 'Lock'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Workflow Launchers */}
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <h3 className="text-xs font-semibold text-slate-900 mb-3">Connected Result Workflows</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenImport}
                className="p-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-left flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-slate-500 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-900 truncate">Import Excel Sheet</div>
                  <div className="text-[11px] text-slate-400 truncate">Upload marks in bulk</div>
                </div>
              </button>
              <button
                type="button"
                onClick={onOpenImportedStudents}
                className="p-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-left flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <ClipboardList className="w-4 h-4 text-slate-500 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-900 truncate">Imported Register</div>
                  <div className="text-[11px] text-slate-400 truncate">Manage imported rosters</div>
                </div>
              </button>
              <button
                type="button"
                onClick={onOpenConsolidatedStudio}
                className="p-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-left flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <Award className="w-4 h-4 text-slate-500 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-900 truncate">4-Exam Studio</div>
                  <div className="text-[11px] text-slate-400 truncate">Cross-term mark ledger</div>
                </div>
              </button>
              <button
                type="button"
                onClick={onOpenDocumentsStudio}
                className="p-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-left flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-900 truncate">Marksheets &amp; Admit</div>
                  <div className="text-[11px] text-slate-400 truncate">Print official sheets</div>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
