import React, { useState } from 'react';
import { useSchool } from '@/context/SchoolContext';
import { useWebsite } from '@/context/WebsiteContext';
import { Search, GraduationCap, ArrowRight, FileText, Printer, CheckCircle, X, ScrollText, UserMinus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { motion } from 'motion/react';
import { format } from 'date-fns';

export default function Promotions() {
  const { students, setStudents } = useSchool();
  const { settings } = useWebsite();
  
  const [activeTab, setActiveTab] = useState<'promote' | 'tc'>('promote');

  // Promotion State
  const [promoteSourceClass, setPromoteSourceClass] = useState('');
  const [promoteDestClass, setPromoteDestClass] = useState('');
  const [promoteStudents, setPromoteStudents] = useState<string[]>([]); // Selected IDs for promotion
  const [isPromoteModalOpen, setIsPromoteModalOpen] = useState(false);
  const [promoteSearch, setPromoteSearch] = useState('');

  // TC State
  const [tcSearch, setTcSearch] = useState('');
  const [tcClassFilter, setTcClassFilter] = useState('');
  const [isTcModalOpen, setIsTcModalOpen] = useState(false);
  const [selectedTcStudent, setSelectedTcStudent] = useState<any>(null);
  
  const uniqueClasses = ['Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'];

  const filteredPromoteStudents = students.filter(s => 
    s.class === promoteSourceClass && 
    s.status !== 'Transferred' &&
    (s.name.toLowerCase().includes(promoteSearch.toLowerCase()) || s.id.toLowerCase().includes(promoteSearch.toLowerCase()))
  );

  const handleSourceClassChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setPromoteSourceClass(e.target.value);
    setPromoteDestClass('');
    // Auto-select all students in that class
    const ids = students.filter(s => s.class === e.target.value && s.status !== 'Transferred').map(s => s.id);
    setPromoteStudents(ids);
  };

  const toggleStudentPromotion = (id: string) => {
    setPromoteStudents(prev => 
      prev.includes(id) ? prev.filter(sid => sid !== id) : [...prev, id]
    );
  };

  const handlePromoteSubmit = () => {
    if (!promoteDestClass || promoteStudents.length === 0) return;
    
    setStudents(prev => prev.map(s => {
      if (promoteStudents.includes(s.id)) {
        return { ...s, class: promoteDestClass };
      }
      return s;
    }));
    
    setIsPromoteModalOpen(true);
    setTimeout(() => {
      setIsPromoteModalOpen(false);
      setPromoteSourceClass('');
      setPromoteDestClass('');
      setPromoteStudents([]);
    }, 3000);
  };
  
  const handleIssueTc = (student: any) => {
    setSelectedTcStudent(student);
    setIsTcModalOpen(true);
  };

  const handleConfirmTc = () => {
    setStudents(prev => prev.map(s => s.id === selectedTcStudent.id ? { ...s, status: 'Transferred' } : s));
  };

  const filteredStudentsForTc = students.filter(s => 
    (s.name.toLowerCase().includes(tcSearch.toLowerCase()) || 
     s.id.toLowerCase().includes(tcSearch.toLowerCase())) &&
    (tcClassFilter ? s.class === tcClassFilter : true) &&
    s.status !== 'Transferred'
  );

  return (
    <div className="space-y-3 sm:space-y-4 animate-fade-in print:bg-white print:m-0 print:p-0">
      
      {/* Compact Header + Colorful Tab Switcher in One Row */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight truncate">
            Promotions &amp; Transfers
          </h1>
          <p className="text-[11px] sm:text-xs text-slate-500">
            Active students: <span className="font-semibold tabular-nums text-slate-700">{students.filter(s => s.status !== 'Transferred').length}</span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            Transferred: <span className="font-semibold tabular-nums text-slate-700">{students.filter(s => s.status === 'Transferred').length}</span>
          </p>
        </div>

        <div className="grid grid-cols-2 sm:inline-flex items-center gap-1.5 bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 p-1 rounded-xl border border-indigo-400/35 shadow-sm relative overflow-hidden shrink-0">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-indigo-400 to-amber-400" />
          <button
            type="button"
            onClick={() => setActiveTab('promote')}
            className={cn(
              "min-h-[38px] sm:min-h-[36px] flex items-center justify-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap border",
              activeTab === 'promote'
                ? "bg-gradient-to-r from-cyan-500 to-indigo-600 text-white border-white/30 shadow-md shadow-cyan-500/25"
                : "bg-indigo-500/15 text-indigo-100 border-indigo-400/25 hover:bg-indigo-500/25"
            )}
          >
            <GraduationCap className="w-3.5 h-3.5 shrink-0" />
            <span>Promote Students</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tc')}
            className={cn(
              "min-h-[38px] sm:min-h-[36px] flex items-center justify-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap border",
              activeTab === 'tc'
                ? "bg-gradient-to-r from-amber-500 to-orange-600 text-white border-white/30 shadow-md shadow-amber-500/25"
                : "bg-amber-500/15 text-amber-100 border-amber-400/25 hover:bg-amber-500/25"
            )}
          >
            <ScrollText className="w-3.5 h-3.5 shrink-0" />
            <span>Transfer Certificate</span>
          </button>
        </div>
      </div>

      {/* Promotion Panel */}
      {activeTab === 'promote' && (
        <div className="print:hidden space-y-3">
          {/* Compact Class Selection Bar */}
          <div className="bg-white rounded-xl p-3 sm:p-4 border border-slate-200 shadow-xs">
            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto] gap-2.5 sm:gap-3 items-end">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Current Class</label>
                <select 
                  value={promoteSourceClass}
                  onChange={handleSourceClassChange}
                  className="w-full min-h-[38px] bg-indigo-50/50 border border-indigo-200 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-400 cursor-pointer"
                >
                  <option value="">Select Class</option>
                  {uniqueClasses.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="hidden md:flex justify-center items-center h-[38px] text-indigo-500">
                <ArrowRight className="w-4 h-4" />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Promote To Class</label>
                <select 
                  value={promoteDestClass}
                  onChange={(e) => setPromoteDestClass(e.target.value)}
                  className="w-full min-h-[38px] bg-emerald-50/50 border border-emerald-200 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-400 cursor-pointer"
                >
                  <option value="">Select Destination Class</option>
                  {uniqueClasses.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <button 
                type="button"
                onClick={handlePromoteSubmit}
                disabled={!promoteDestClass || promoteStudents.length === 0}
                className="min-h-[38px] px-4 py-1.5 bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-700 hover:to-cyan-700 text-white text-xs sm:text-sm font-bold rounded-lg shadow-sm transition-all disabled:opacity-45 disabled:shadow-none disabled:cursor-not-allowed flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Confirm Promotion</span>
                <span className="tabular-nums">({promoteStudents.length})</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>
          </div>

          {!promoteSourceClass ? (
            <div className="bg-white rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center">
              <GraduationCap className="w-8 h-8 text-indigo-400 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700">Select a source class to view students</p>
              <p className="text-xs text-slate-500 mt-0.5">Choose Current Class and Promote To Class above to start bulk promotion.</p>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-3 py-2.5 sm:px-4 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-stretch sm:items-center bg-slate-50/80 gap-2">
                <div className="flex items-center gap-2 min-w-0 text-xs sm:text-sm">
                  <h3 className="font-bold text-slate-800 truncate">{promoteSourceClass}</h3>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap">
                    Selected {promoteStudents.length} / {filteredPromoteStudents.length}
                  </span>
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <div className="relative flex-1 sm:w-56">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input 
                      type="text" 
                      placeholder="Search inside class..." 
                      value={promoteSearch}
                      onChange={(e) => setPromoteSearch(e.target.value)}
                      className="w-full min-h-[34px] pl-8 pr-3 py-1 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (promoteStudents.length === filteredPromoteStudents.length && filteredPromoteStudents.length > 0) {
                        setPromoteStudents([]);
                      } else {
                        setPromoteStudents(filteredPromoteStudents.map(s => s.id));
                      }
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {promoteStudents.length === filteredPromoteStudents.length && filteredPromoteStudents.length > 0 ? 'Clear All' : 'Select All'}
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto p-1">
                <table className="w-full text-left text-xs border-collapse border border-slate-300 [&_th]:border [&_th]:border-indigo-300/50 [&_td]:border [&_td]:border-slate-300">
                  <thead className="bg-gradient-to-r from-indigo-700 via-violet-700 to-cyan-700 text-white">
                    <tr>
                      <th className="py-2.5 px-3 font-bold w-10 text-center">
                        <input 
                          type="checkbox" 
                          checked={filteredPromoteStudents.length > 0 && promoteStudents.length === filteredPromoteStudents.length}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setPromoteStudents(filteredPromoteStudents.map(s => s.id));
                            } else {
                              setPromoteStudents([]);
                            }
                          }}
                          className="rounded text-indigo-600 focus:ring-indigo-500/20 w-3.5 h-3.5 cursor-pointer"
                          aria-label="Select all students"
                        />
                      </th>
                      <th className="py-2.5 px-3 font-bold whitespace-nowrap">Admission No</th>
                      <th className="py-2.5 px-3 font-bold whitespace-nowrap">Roll No</th>
                      <th className="py-2.5 px-3 font-bold whitespace-nowrap">Student Name</th>
                      <th className="py-2.5 px-3 font-bold whitespace-nowrap">Parent Name</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white">
                    {filteredPromoteStudents.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 px-4 text-center text-slate-500 font-medium">
                          No active students found in {promoteSourceClass}.
                        </td>
                      </tr>
                    ) : (
                      filteredPromoteStudents.map(s => {
                        const isChecked = promoteStudents.includes(s.id);
                        return (
                          <tr
                            key={s.id}
                            onClick={() => toggleStudentPromotion(s.id)}
                            className={cn(
                              "transition-colors cursor-pointer",
                              isChecked ? "bg-indigo-50/70 hover:bg-indigo-50" : "odd:bg-white even:bg-slate-50/60 hover:bg-cyan-50/40"
                            )}
                          >
                            <td className="py-2 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                              <input 
                                type="checkbox" 
                                checked={isChecked}
                                onChange={() => toggleStudentPromotion(s.id)}
                                className="rounded text-indigo-600 focus:ring-indigo-500/20 w-3.5 h-3.5 cursor-pointer"
                                aria-label={`Select ${s.name || s.id}`}
                              />
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums font-medium text-slate-700 whitespace-nowrap">{s.id}</td>
                            <td className="py-2 px-3 font-mono tabular-nums font-semibold text-slate-700 whitespace-nowrap">{s.roll || '-'}</td>
                            <td className="py-2 px-3 font-bold text-slate-900 whitespace-nowrap">{s.name || ''}</td>
                            <td className="py-2 px-3 text-slate-600 whitespace-nowrap">{s.parentName || '-'}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TC Panel */}
      {activeTab === 'tc' && (
        <div className="print:hidden space-y-3">
          <div className="bg-white rounded-xl p-3 border border-slate-200 shadow-xs flex flex-col sm:flex-row gap-2.5 justify-between sm:items-center">
            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto flex-1">
              <div className="w-full sm:max-w-xs relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input 
                  type="text" 
                  placeholder="Search student by name or adm no..." 
                  value={tcSearch}
                  onChange={(e) => setTcSearch(e.target.value)}
                  className="w-full min-h-[36px] pl-8.5 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400 transition-all"
                />
              </div>
              <select
                value={tcClassFilter}
                onChange={(e) => setTcClassFilter(e.target.value)}
                className="min-h-[36px] bg-amber-50/50 border border-amber-200 text-slate-800 text-xs font-semibold rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400 min-w-[140px] cursor-pointer"
              >
                <option value="">All Classes</option>
                {uniqueClasses.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              {(tcSearch || tcClassFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setTcSearch('');
                    setTcClassFilter('');
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Clear Filter
                </button>
              )}
            </div>
            <div className="text-[11px] font-medium text-slate-500 whitespace-nowrap tabular-nums">
              Active students only · {filteredStudentsForTc.length} shown
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
            {filteredStudentsForTc.map(student => (
              <div
                key={student.id}
                className="bg-white p-3 rounded-xl border border-slate-200 hover:border-amber-300 transition-colors flex flex-col gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-amber-50 overflow-hidden flex items-center justify-center border border-amber-200 shrink-0">
                    {student.avatar ? (
                      <img
                        src={student.avatar}
                        alt={student.name || 'Student'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-sm font-bold text-amber-700">
                        {(student.name || '?').charAt(0)}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold text-slate-900 text-xs sm:text-sm leading-tight truncate">
                      {student.name || ''}
                    </h3>
                    <div className="text-[11px] text-slate-500 tabular-nums truncate mt-0.5">
                      <span>{student.class}</span>
                      <span aria-hidden="true" className="mx-1">·</span>
                      <span>Adm {student.id}</span>
                    </div>
                  </div>
                </div>

                <button 
                  type="button"
                  onClick={() => handleIssueTc(student)}
                  className="w-full min-h-[34px] py-1.5 px-3 flex items-center justify-center gap-1.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white text-xs font-bold rounded-lg transition-all shadow-2xs cursor-pointer"
                >
                  <ScrollText className="w-3.5 h-3.5 shrink-0" />
                  <span>Generate TC</span>
                </button>
              </div>
            ))}
          </div>
          
          {filteredStudentsForTc.length === 0 && (
            <div className="py-12 text-center bg-white rounded-xl border border-slate-200 border-dashed">
              <UserMinus className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-700">No active students found</h3>
              <p className="text-slate-500 text-xs mt-0.5">Try refining your search or class filter</p>
            </div>
          )}
        </div>
      )}

      {/* Modals */}

      {/* Promotion Success Modal */}
      {isPromoteModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200 print:hidden">
           <div className="bg-white p-6 rounded-2xl w-full max-w-xs flex flex-col items-center text-center shadow-xl border border-emerald-100">
             <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-teal-600 text-white rounded-xl flex items-center justify-center mb-3 shadow-sm">
               <CheckCircle className="w-6 h-6" />
             </div>
             <h2 className="text-base font-bold text-slate-900 mb-1">Promoted Successfully!</h2>
             <p className="text-xs text-slate-600 font-medium tabular-nums">
               {promoteStudents.length} student(s) moved to {promoteDestClass}.
             </p>
           </div>
        </div>
      )}

      {/* TC Modal / Preview */}
      {isTcModalOpen && selectedTcStudent && (
        <div className="fixed inset-0 z-[100] flex flex-col md:flex-row bg-slate-50 overflow-hidden print:bg-white">
          
          {/* Controls Sidebar - Hidden in Print */}
          <div className="w-full md:w-72 bg-white border-r border-slate-200 flex flex-col shadow-xl z-10 print:hidden">
             <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
               <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                 <ScrollText className="w-4 h-4 text-amber-500" /> TC Generator
               </h3>
               <button
                 type="button"
                 onClick={() => setIsTcModalOpen(false)}
                 className="p-1.5 text-white bg-rose-500 hover:bg-rose-600 rounded-lg transition-colors cursor-pointer"
                 aria-label="Close TC preview"
               >
                 <X className="w-4 h-4" />
               </button>
             </div>
             
             <div className="p-4 flex-1 overflow-y-auto space-y-3">
                <div>
                  <h4 className="text-[11px] font-bold text-slate-500 mb-1.5">Student Details</h4>
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1.5 text-xs">
                    <p><span className="text-slate-500">Name:</span> <span className="font-bold text-slate-800 ml-1">{selectedTcStudent.name || ''}</span></p>
                    <p><span className="text-slate-500">Admission No:</span> <span className="font-mono tabular-nums font-bold text-slate-800 ml-1">{selectedTcStudent.id}</span></p>
                    <p><span className="text-slate-500">Class:</span> <span className="font-bold text-slate-800 ml-1">{selectedTcStudent.class}</span></p>
                  </div>
                </div>

                <div className="bg-amber-50 p-3 rounded-xl border border-amber-200">
                  <h4 className="font-bold text-amber-800 text-xs mb-1">Confirm Transfer</h4>
                  <p className="text-[11px] text-amber-700 mb-2.5 leading-snug">Make sure the student&apos;s dues are clear before marking as transferred.</p>
                  <button 
                    type="button"
                    onClick={handleConfirmTc}
                    className="w-full min-h-[36px] py-1.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-bold rounded-lg text-xs shadow-sm transition-all cursor-pointer"
                  >
                    Mark as Transferred
                  </button>
                </div>
             </div>

             <div className="p-4 border-t border-slate-100 bg-white">
                <button 
                  type="button"
                  onClick={() => window.print()}
                  className="w-full min-h-[38px] flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-600 via-violet-600 to-cyan-600 hover:from-indigo-700 hover:to-cyan-700 text-white py-2 rounded-lg text-xs font-bold shadow-sm transition-all mb-2 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print A4 Certificate</span>
                </button>
                <div className="text-center text-[11px] text-slate-500 font-medium">
                  Update school logo &amp; details in <span className="font-bold text-slate-700">Website Settings</span>.
                </div>
             </div>
          </div>

          {/* Document Preview Area */}
          <div className="flex-1 overflow-y-auto bg-slate-200/50 p-4 sm:p-8 flex items-start justify-center print:bg-white print:p-0 print:overflow-visible relative">
            <style>{`
              @media print {
                @page { size: A4 portrait; margin: 0; }
                body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: white; margin: 0; padding: 0; overflow: visible !important; }
                body * { visibility: hidden; }
                #tc-print-zone, #tc-print-zone * { visibility: visible; }
                #tc-print-zone { position: absolute !important; left: 0 !important; top: 0 !important; width: 100% !important; margin: 0 !important; }
              }
              .tc-font { font-family: 'Times New Roman', Times, serif; }
            `}</style>
            
            <div id="tc-print-zone" className="w-[210mm] h-[297mm] bg-white text-slate-900 relative shadow-2xl print:shadow-none mx-auto shrink-0 print:m-0 flex flex-col font-serif box-border p-[15mm]">
               {/* Borders */}
               <div className="absolute inset-[10mm] border-[2px] border-slate-900 pointer-events-none z-0"></div>
               <div className="absolute inset-[11mm] border-[1px] border-slate-900 pointer-events-none z-0"></div>

               {/* Watermark Logo */}
               {settings.logoUrl && (
                 <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.03] z-0">
                    <img src={settings.logoUrl} alt="Watermark" className="w-[60%] object-contain grayscale" />
                 </div>
               )}

               <div className="relative z-10 flex flex-col h-full">
                 {/* Header */}
                 <div className="flex items-center justify-between mb-4 pb-4 border-b-[2px] border-slate-900">
                     <div className="w-[100px] flex justify-center">
                         {settings.logoUrl && <img src={settings.logoUrl} alt="Logo" className="w-24 h-24 object-contain" />}
                     </div>
                     <div className="flex-1 text-center px-4">
                         <h1 className="text-3xl sm:text-[36px] font-black uppercase text-slate-900 mb-2 leading-none" style={{ fontFamily: '"Alkatra", cursive', letterSpacing: '1px' }}>
                             {settings.schoolName || "SMART PUBLIC SCHOOL"}
                         </h1>
                         <p className="text-[14px] font-bold uppercase tracking-widest text-slate-700 leading-tight">
                             {settings.address || "123 Education Lane, Knowledge City"}
                         </p>
                         <p className="text-[12px] font-semibold mt-1">
                             (Recognized by / Affiliated to CBSE / State Board)
                         </p>
                         <p className="text-[12px] font-bold mt-1 tracking-wide">
                             Affiliation No: 1234567 &nbsp;|&nbsp; School Code: 98765
                         </p>
                     </div>
                     <div className="w-[100px]"></div> {/* Space balance */}
                 </div>

                 {/* Title */}
                 <div className="text-center mb-6">
                     <h2 className="inline-block border-[2px] border-slate-900 px-6 py-2 text-xl font-black uppercase tracking-widest bg-slate-100 shadow-[4px_4px_0_0_#0f172a]">
                       Transfer Certificate
                     </h2>
                 </div>

                 {/* Meta Data */}
                 <div className="flex justify-between font-bold text-[14px] mb-6 px-4" style={{ fontFamily: '"Playfair Display", serif' }}>
                     <div>TC No: <span className="underline underline-offset-4 ml-2">TC-{selectedTcStudent.id.slice(-4)}</span></div>
                     <div>Admission No: <span className="underline underline-offset-4 ml-2">{selectedTcStudent.id}</span></div>
                     <div>Date: <span className="underline underline-offset-4 ml-2">{format(new Date(), 'dd/MM/yyyy')}</span></div>
                 </div>

                 {/* Form List */}
                 <div className="flex-1 px-4 text-[15px] font-medium text-slate-900 flex flex-col justify-between py-2">
                     <div className="w-full space-y-[11px]">
                         {[
                             { label: "Name of Pupil", value: selectedTcStudent.name },
                             { label: "Mother's Name", value: (selectedTcStudent as any).motherName || "-" },
                             { label: "Father's / Guardian's Name", value: selectedTcStudent.parentName },
                             { label: "Date of Birth (in Christian Era) according to Admission Register", value: `${selectedTcStudent.dob || '14/08/2010'}` },
                             { label: "Date of Birth (in words)", value: "Fourteenth August Two Thousand Ten" },
                             { label: "Nationality", value: "Indian" },
                             { label: "Whether the candidate belongs to SC / ST / OBC", value: "General" },
                             { label: "Date of first admission in the School with class", value: `${selectedTcStudent.admissionDate || '01/04/2015'} - Class X` },
                             { label: "Class in which the pupil last studied (in figures & words)", value: `${selectedTcStudent.class}` },
                             { label: "School / Board Annual examination last taken with result", value: `Passed ${selectedTcStudent.class}` },
                             { label: "Whether failed, if so once/twice in the same class", value: "No" },
                             { label: "Subjects Studied", value: "1. English  2. Hindi  3. Maths  4. Science  5. Social Sci." },
                             { label: "Whether qualified for promotion to the higher class", value: "Yes, to the next grade" },
                             { label: "Month up to which the pupil has paid school dues", value: "March 2026" },
                             { label: "Any fee concession availed of. If so, the nature", value: "No" },
                             { label: "Total No. of working days in the academic session", value: "220" },
                             { label: "Total No. of working days pupil present in the school", value: "205" },
                             { label: "General conduct", value: "Excellent" },
                             { label: "Date of application for certificate", value: format(new Date(), 'dd MMMM yyyy') },
                             { label: "Date of issue of certificate", value: format(new Date(), 'dd MMMM yyyy') },
                             { label: "Reasons for leaving the school", value: "Transfer of Parents" },
                             { label: "Any other remarks", value: "Nil" }
                         ].map((item, i) => (
                             <div key={i} className="flex min-h-[30px] items-end">
                                 <div className="w-[30px] shrink-0 font-bold">{i + 1}.</div>
                                 <div className="w-[380px] shrink-0 font-semibold">{item.label}</div>
                                 <div className="w-[15px] shrink-0 font-bold">:</div>
                                 <div className="flex-1 font-bold uppercase pl-2 border-b-[1.5px] border-dotted border-slate-600 truncate pb-0.5" style={{ fontFamily: '"Playfair Display", serif' }}>
                                     {item.value}
                                 </div>
                             </div>
                         ))}
                     </div>
                 </div>

                 {/* Signatures */}
                 <div className="flex justify-between items-end mt-4 pt-12 font-bold text-[14px] px-4">
                     <div className="text-center w-[180px]">
                         <div className="w-full border-b-[1.5px] border-slate-900 mb-1"></div>
                         <p>Class Teacher</p>
                     </div>
                     <div className="text-center w-[180px]">
                         <div className="w-full border-b-[1.5px] border-slate-900 mb-1"></div>
                         <p>Checked By</p>
                         <p className="text-[10px] uppercase font-normal text-slate-600">(State full name & designation)</p>
                     </div>
                     <div className="text-center w-[180px]">
                         <div className="w-full border-b-[1.5px] border-slate-900 mb-1"></div>
                         <p>Principal</p>
                         <p className="text-[10px] uppercase font-normal text-slate-600">(Seal)</p>
                     </div>
                 </div>
               </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
