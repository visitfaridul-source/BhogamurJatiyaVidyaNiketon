import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSchool, OnlineAdmissionForm } from '../../context/SchoolContext';
import { useConfirm } from '../../context/ConfirmationContext';
import { Download, Check, X, Search, Trash2, Eye, Phone, MapPin, Calendar, User, ShieldCheck, Hash } from 'lucide-react';
import * as XLSX from 'xlsx';
import { buildAdmissionRequestNoMap } from '../../lib/utils';

const ensureDDMMYYYY = (dateVal: string | Date | undefined | null) => {
  if (!dateVal) return '-';
  if (typeof dateVal === 'object' && dateVal instanceof Date) {
    const d = dateVal.getDate().toString().padStart(2, '0');
    const m = (dateVal.getMonth() + 1).toString().padStart(2, '0');
    const y = dateVal.getFullYear();
    return `${d}/${m}/${y}`;
  }
  const dateStr = String(dateVal).trim();
  if (!dateStr || dateStr === '-') return '-';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) return dateStr;
  
  // if format is YYYY-MM-DD
  const matchesYMD = dateStr.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (matchesYMD) {
    return `${matchesYMD[3].padStart(2, '0')}/${matchesYMD[2].padStart(2, '0')}/${matchesYMD[1]}`;
  }
  
  // if format is YYYY/MM/DD
  const parts = dateStr.split('/');
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[0]}`;
  }

  // Try parsing in native JS Date parser
  try {
    const dObj = new Date(dateStr);
    if (!isNaN(dObj.getTime())) {
      const d = dObj.getDate().toString().padStart(2, '0');
      const m = (dObj.getMonth() + 1).toString().padStart(2, '0');
      const y = dObj.getFullYear();
      return `${d}/${m}/${y}`;
    }
  } catch (err) {}

  return dateStr;
};

export default function AdmissionData() {
  const { onlineAdmissions, setOnlineAdmissions, setStudents } = useSchool();
  const { confirm } = useConfirm();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [viewingAdmission, setViewingAdmission] = useState<OnlineAdmissionForm | null>(null);

  const requestNoMap = useMemo(
    () => buildAdmissionRequestNoMap(onlineAdmissions),
    [onlineAdmissions]
  );

  const filteredAdmissions = onlineAdmissions
    .filter((admission) => {
      const reqNo = requestNoMap.get(admission.id) || '';
      const q = searchTerm.toLowerCase();
      const matchesSearch =
        admission.name.toLowerCase().includes(q) ||
        admission.id.toLowerCase().includes(q) ||
        reqNo.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'All' || admission.status === statusFilter;
      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => {
      const numA = Number(requestNoMap.get(a.id) || 0);
      const numB = Number(requestNoMap.get(b.id) || 0);
      return numA - numB;
    });

  const handleExportExcel = () => {
    const formattedData = filteredAdmissions.map(a => ({
      'Request No': requestNoMap.get(a.id) || a.id,
      'Submit Date': ensureDDMMYYYY(a.submitDate),
      'Name': a.name,
      'Gender': a.gender || 'Male',
      'Class Applied': a.class,
      'DOB': ensureDDMMYYYY(a.dob),
      'Mobile No': a.phone,
      "Father's Name": a.parentName,
      "Mother's Name": a.motherName,
      'Address': a.address,
      'Aadhaar No': a.aadhaar,
      'PEN No': a.pen,
      'APAAR ID': a.apaar,
      'Status': a.status
    }));

    const ws = XLSX.utils.json_to_sheet(formattedData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Online_Admissions");
    XLSX.writeFile(wb, "Online_Admissions_Data.xlsx");
  };

  const handleUpdateStatus = (id: string, newStatus: 'Approved' | 'Rejected') => {
    setOnlineAdmissions(prev => prev.map(a => 
      a.id === id ? { ...a, status: newStatus } : a
    ));

    if (newStatus === 'Approved') {
      const admission = onlineAdmissions.find(a => a.id === id);
      if (admission) {
        // Enrol automatically
        const newStudent = {
          id: `ADM${new Date().getFullYear()}${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`,
          name: admission.name,
          gender: admission.gender || 'Male',
          class: admission.class,
          section: 'A', // Default to section A
          roll: '-',
          parentName: admission.parentName,
          phone: admission.phone,
          status: 'Active',
          admissionDate: ensureDDMMYYYY(new Date()),
          dob: ensureDDMMYYYY(admission.dob),
          motherName: admission.motherName,
          address: admission.address,
          aadhaar: admission.aadhaar,
          pen: admission.pen,
          apaar: admission.apaar,
          ...(admission.photoUrl ? { photoUrl: admission.photoUrl } : {})
        };
        setStudents(prev => [newStudent, ...prev]);
        alert(`Student approved and enrolled! Assigned ID: ${newStudent.id}`);
      }
    }
  };

  const handleDeleteAdmission = async (id: string) => {
    const isConfirmed = await confirm({
      title: 'Delete Admission Request',
      message: 'Are you sure you want to permanently delete this admission request? This action cannot be undone.',
      variant: 'danger',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel'
    });
    if (isConfirmed) {
      setOnlineAdmissions(prev => prev.filter(a => a.id !== id));
    }
  };

  const handleClearAll = async () => {
    const isConfirmed = await confirm({
      title: 'Clear All Admission Requests',
      message: '⚠️ WARNING: All online admission request records will be permanently deleted! This action is irreversible and cannot be undone. Are you sure you want to proceed?',
      variant: 'danger',
      confirmLabel: 'Delete All',
      cancelLabel: 'Cancel'
    });
    if (isConfirmed) {
      setOnlineAdmissions([]);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in relative z-10">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Online Admissions Data</h1>
          <p className="text-slate-500 text-sm mt-1">Review, approve, and export online admission requests.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {onlineAdmissions.length > 0 && (
            <button 
              onClick={handleClearAll}
              className="flex items-center gap-2 bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 px-4 py-2 rounded-xl text-sm font-semibold transition-all shadow-sm"
            >
              <Trash2 className="w-4 h-4" />
              Clear All Data
            </button>
          )}
          <button 
            onClick={handleExportExcel}
            className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-emerald-700 transition-colors shadow-sm"
          >
            <Download className="w-4 h-4" />
            Download Excel
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 shadow-sm rounded-[2rem] overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row justify-between gap-4 bg-slate-50/50">
          <div className="relative w-full sm:max-w-xs">
            <Search className="w-5 h-5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input 
              type="text" 
              placeholder="Search by name or ID..." 
              className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <select 
              className="bg-white border border-slate-200 text-slate-700 text-sm rounded-xl px-4 py-2 focus:outline-none focus:border-blue-500"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="All">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-4 font-semibold whitespace-nowrap">Request No</th>
                <th className="px-4 py-4 font-semibold whitespace-nowrap">Submitted On</th>
                <th className="px-4 py-4 font-semibold whitespace-nowrap">Name</th>
                <th className="px-4 py-4 font-semibold whitespace-nowrap">Gender</th>
                <th className="px-4 py-4 font-semibold whitespace-nowrap">Class (Applied)</th>
                <th className="px-4 py-4 font-semibold whitespace-nowrap">DOB</th>
                <th className="px-4 py-4 font-semibold whitespace-nowrap">Mobile No</th>
                <th className="px-4 py-4 font-semibold whitespace-nowrap">Father's Name</th>
                <th className="px-4 py-4 font-semibold whitespace-nowrap">Status</th>
                <th className="px-4 py-4 font-semibold whitespace-nowrap text-right rounded-none">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAdmissions.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-500">
                    No admission requests found.
                  </td>
                </tr>
              ) : (
                filteredAdmissions.map((admission) => (
                  <tr key={admission.id} className="hover:bg-slate-50/50 transition-colors uppercase">
                    <td className="px-4 py-3 whitespace-nowrap font-bold text-slate-800">
                      {requestNoMap.get(admission.id) || admission.id}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">{ensureDDMMYYYY(admission.submitDate)}</td>
                    <td className="px-4 py-3 whitespace-nowrap font-bold text-slate-800">{admission.name}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold border ${
                        admission.gender === 'Female' ? 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-100' : 
                        admission.gender === 'Other' ? 'bg-slate-50 text-slate-700 border-slate-200' : 
                        'bg-sky-50 text-sky-700 border-sky-100'
                      }`}>
                        {admission.gender || 'Male'}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-700">{admission.class}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">{ensureDDMMYYYY(admission.dob)}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-700">{admission.phone}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-700">{admission.parentName}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        admission.status === 'Approved' ? 'bg-emerald-100 text-emerald-700' : 
                        admission.status === 'Rejected' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                      }`}>
                        {admission.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setViewingAdmission(admission)}
                          className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors border border-indigo-200 cursor-pointer"
                          title="View Application Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {admission.status === 'Pending' ? (
                          <>
                            <button 
                              type="button"
                              onClick={() => handleUpdateStatus(admission.id, 'Approved')}
                              className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors border border-emerald-200 cursor-pointer" title="Approve & Enroll"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button 
                              type="button"
                              onClick={() => handleUpdateStatus(admission.id, 'Rejected')}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors border border-rose-200 cursor-pointer" title="Reject">
                              <X className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          <span className="text-xs font-bold text-slate-400 mr-1.5">Processed</span>
                        )}
                        <button 
                          type="button"
                          onClick={() => handleDeleteAdmission(admission.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors border border-slate-200 hover:border-rose-200 cursor-pointer"
                          title="Delete Request"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {viewingAdmission && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in"
          onClick={() => setViewingAdmission(null)}
        >
          <div
            className="bg-white rounded-3xl w-full max-w-2xl max-h-[92vh] overflow-hidden shadow-2xl border border-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-indigo-950 via-slate-900 to-indigo-900 text-white px-5 py-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-xs font-black tracking-wider">
                    REQ #{requestNoMap.get(viewingAdmission.id) || viewingAdmission.id}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    viewingAdmission.status === 'Approved' ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40' :
                    viewingAdmission.status === 'Rejected' ? 'bg-rose-500/20 text-rose-200 border border-rose-400/40' :
                    'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                  }`}>
                    {viewingAdmission.status}
                  </span>
                </div>
                <p className="text-xs text-indigo-200 mt-1">
                  Submitted on {ensureDDMMYYYY(viewingAdmission.submitDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingAdmission(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
                aria-label="Close application view"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-5">
              {/* Applicant Hero Strip */}
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                <img
                  src={viewingAdmission.photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(viewingAdmission.name || 'Student')}`}
                  alt={viewingAdmission.name || 'Applicant'}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const fallback = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(viewingAdmission.name || 'Student')}`;
                    if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                  }}
                  className="w-24 h-24 rounded-2xl object-cover border-2 border-white shadow-md bg-white shrink-0"
                />
                <div className="text-center sm:text-left min-w-0 flex-1 space-y-1.5">
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 uppercase tracking-tight break-words">
                    {viewingAdmission.name || '-'}
                  </h2>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold">
                      Class Applied: {viewingAdmission.class || '-'}
                    </span>
                    <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                      viewingAdmission.gender === 'Female' ? 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200' :
                      viewingAdmission.gender === 'Other' ? 'bg-slate-100 text-slate-700 border-slate-200' :
                      'bg-sky-50 text-sky-700 border-sky-200'
                    }`}>
                      {viewingAdmission.gender || 'Male'}
                    </span>
                  </div>
                  <p className="text-xs font-mono text-slate-500">
                    Reference ID: {viewingAdmission.id}
                  </p>
                </div>
              </div>

              {/* Application Details Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/70">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-indigo-500" /> Father's Name
                  </p>
                  <p className="font-bold text-slate-800 mt-1 uppercase">{viewingAdmission.parentName || '-'}</p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/70">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-fuchsia-500" /> Mother's Name
                  </p>
                  <p className="font-bold text-slate-800 mt-1 uppercase">{viewingAdmission.motherName || '-'}</p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/70">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-emerald-500" /> Date of Birth
                  </p>
                  <p className="font-bold text-slate-800 mt-1">{ensureDDMMYYYY(viewingAdmission.dob)}</p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/70">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-sky-500" /> Mobile Number
                  </p>
                  <p className="font-bold text-slate-800 mt-1">{viewingAdmission.phone || '-'}</p>
                </div>

                <div className="sm:col-span-2 p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/70">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-rose-500" /> Residential Address
                  </p>
                  <p className="font-semibold text-slate-800 mt-1 uppercase">{viewingAdmission.address || '-'}</p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/70">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-500" /> Aadhaar Number
                  </p>
                  <p className="font-bold font-mono text-slate-800 mt-1">{viewingAdmission.aadhaar || '-'}</p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/70">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-teal-500" /> PEN / APAAR ID
                  </p>
                  <p className="font-bold font-mono text-slate-800 mt-1">
                    PEN: {viewingAdmission.pen || '-'} &bull; APAAR: {viewingAdmission.apaar || '-'}
                  </p>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5">
              {viewingAdmission.status === 'Pending' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      handleUpdateStatus(viewingAdmission.id, 'Rejected');
                      setViewingAdmission(null);
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" /> Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleUpdateStatus(viewingAdmission.id, 'Approved');
                      setViewingAdmission(null);
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
                  >
                    <Check className="w-4 h-4" /> Approve & Enroll
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setViewingAdmission(null)}
                className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
