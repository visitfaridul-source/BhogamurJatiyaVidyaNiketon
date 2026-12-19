import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSchool, OnlineAdmissionForm } from '../../context/SchoolContext';
import { useConfirm } from '../../context/ConfirmationContext';
import {
  Download,
  Check,
  X,
  Search,
  Trash2,
  Eye,
  Phone,
  MapPin,
  Calendar,
  User,
  ShieldCheck,
  Hash,
  Pencil,
  Save,
  Upload,
  CheckCircle2,
  AlertCircle,
  GraduationCap,
  FileText,
  FolderOpen,
  LayoutGrid,
  Table2,
  Clock,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { buildAdmissionRequestNoMap, compressImage, optimizeDocumentDataUrl } from '../../lib/utils';

type AdmissionDraft = OnlineAdmissionForm & {
  section: string;
  roll: string;
};

const STANDARD_CLASS_OPTIONS = [
  'Ankur',
  'Mukul',
  'Nursery',
  'LKG',
  'UKG',
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
  'HS 1st Year',
  'HS 2nd Year',
];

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
  const [viewMode, setViewMode] = useState<'table' | 'cards'>(() => {
    try {
      const saved = localStorage.getItem('admission_data_view_mode');
      return saved === 'cards' ? 'cards' : 'table';
    } catch {
      return 'table';
    }
  });
  const [viewingAdmission, setViewingAdmission] = useState<OnlineAdmissionForm | null>(null);
  const [editDraft, setEditDraft] = useState<AdmissionDraft | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [modalNotice, setModalNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{ title: string; url: string } | null>(null);

  const handleViewModeChange = (mode: 'table' | 'cards') => {
    setViewMode(mode);
    try {
      localStorage.setItem('admission_data_view_mode', mode);
    } catch {
      // Ignore storage failures
    }
  };
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const dobDocInputRef = useRef<HTMLInputElement | null>(null);
  const aadhaarDocInputRef = useRef<HTMLInputElement | null>(null);
  const admitCardInputRef = useRef<HTMLInputElement | null>(null);
  const passCertInputRef = useRef<HTMLInputElement | null>(null);

  const requestNoMap = useMemo(
    () => buildAdmissionRequestNoMap(onlineAdmissions),
    [onlineAdmissions]
  );

  const filteredAdmissions = onlineAdmissions
    .filter((admission) => {
      const reqNo = requestNoMap.get(admission.id) || '';
      const q = searchTerm.toLowerCase();
      const matchesSearch =
        (admission.name || '').toLowerCase().includes(q) ||
        (admission.id || '').toLowerCase().includes(q) ||
        reqNo.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'All' || admission.status === statusFilter;
      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => {
      const numA = Number(requestNoMap.get(a.id) || 0);
      const numB = Number(requestNoMap.get(b.id) || 0);
      return numA - numB;
    });

  const openAdmissionModal = (admission: OnlineAdmissionForm, editOnOpen: boolean) => {
    setViewingAdmission(admission);
    setEditDraft({
      ...admission,
      name: admission.name || '',
      gender: admission.gender || 'Male',
      class: admission.class || '',
      hsRoll: admission.hsRoll || '',
      hsNumber: admission.hsNumber || '',
      admitCardUrl: admission.admitCardUrl || '',
      passCertificateUrl: admission.passCertificateUrl || '',
      dob: admission.dob || '',
      phone: admission.phone || '',
      parentName: admission.parentName || '',
      motherName: admission.motherName || '',
      address: admission.address || '',
      aadhaar: admission.aadhaar || '',
      dobDocumentUrl: admission.dobDocumentUrl || '',
      aadhaarDocumentUrl: admission.aadhaarDocumentUrl || '',
      pen: admission.pen || '',
      apaar: admission.apaar || '',
      photoUrl: admission.photoUrl || '',
      section: 'A',
      roll: '-',
    });
    setIsEditing(editOnOpen);
    setModalNotice(null);
  };

  const closeAdmissionModal = () => {
    setViewingAdmission(null);
    setEditDraft(null);
    setIsEditing(false);
    setModalNotice(null);
    setPreviewDoc(null);
  };

  const updateDraftField = <K extends keyof AdmissionDraft>(field: K, value: AdmissionDraft[K]) => {
    setEditDraft((prev) => (prev ? { ...prev, [field]: value } : prev));
    if (modalNotice?.type === 'error') {
      setModalNotice(null);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!result) return;
        const compressed = await compressImage(result, 400, 400, 0.8);
        updateDraftField('photoUrl', compressed);
      } catch {
        setModalNotice({ type: 'error', message: 'Unable to process the selected photo.' });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDocumentUpload = (
    field: 'dobDocumentUrl' | 'aadhaarDocumentUrl' | 'admitCardUrl' | 'passCertificateUrl',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.type === 'application/pdf') {
      if (file.size > 220 * 1024) {
        setModalNotice({ type: 'error', message: 'PDF document must be under 220 KB.' });
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          updateDraftField(field, reader.result);
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!result) return;
        const optimized = await optimizeDocumentDataUrl(result, 1280, 195_000);
        updateDraftField(field, optimized);
      } catch {
        setModalNotice({ type: 'error', message: 'Unable to process the selected document.' });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExportExcel = () => {
    const formattedData = filteredAdmissions.map(a => ({
      'Request No': requestNoMap.get(a.id) || a.id,
      'Submit Date': ensureDDMMYYYY(a.submitDate),
      'Name': a.name,
      'Gender': a.gender || 'Male',
      'Class Applied': a.class,
      'HS Roll': a.hsRoll || '',
      'HS Number': a.hsNumber || '',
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

  const buildUpdatedAdmission = (draft: AdmissionDraft, nextStatus?: OnlineAdmissionForm['status']): OnlineAdmissionForm => {
    const cleanPhoto = (draft.photoUrl || '').trim();
    const cleanDobDoc = (draft.dobDocumentUrl || '').trim();
    const cleanAadhaarDoc = (draft.aadhaarDocumentUrl || '').trim();
    const cleanAdmitCard = (draft.admitCardUrl || '').trim();
    const cleanPassCert = (draft.passCertificateUrl || '').trim();
    const cleanHsRoll = (draft.hsRoll || '').trim();
    const cleanHsNumber = (draft.hsNumber || '').trim();
    const updated: OnlineAdmissionForm = {
      id: draft.id,
      ...(draft.requestNo ? { requestNo: draft.requestNo } : {}),
      ...(draft.createdAt !== undefined ? { createdAt: draft.createdAt } : {}),
      submitDate: draft.submitDate,
      name: (draft.name || '').trim(),
      gender: draft.gender || 'Male',
      class: (draft.class || '').trim(),
      ...(cleanHsRoll ? { hsRoll: cleanHsRoll } : {}),
      ...(cleanHsNumber ? { hsNumber: cleanHsNumber } : {}),
      ...(cleanAdmitCard ? { admitCardUrl: cleanAdmitCard } : {}),
      ...(cleanPassCert ? { passCertificateUrl: cleanPassCert } : {}),
      dob: (draft.dob || '').trim(),
      ...(cleanDobDoc ? { dobDocumentUrl: cleanDobDoc } : {}),
      parentName: (draft.parentName || '').trim(),
      motherName: (draft.motherName || '').trim(),
      phone: (draft.phone || '').trim(),
      address: (draft.address || '').trim(),
      aadhaar: (draft.aadhaar || '').trim(),
      ...(cleanAadhaarDoc ? { aadhaarDocumentUrl: cleanAadhaarDoc } : {}),
      pen: (draft.pen || '').trim(),
      apaar: (draft.apaar || '').trim(),
      ...(cleanPhoto ? { photoUrl: cleanPhoto } : {}),
      status: nextStatus || draft.status,
    };
    return updated;
  };

  const handleSaveEdits = () => {
    if (!editDraft) return;
    if (!(editDraft.name || '').trim() || !(editDraft.class || '').trim()) {
      setModalNotice({ type: 'error', message: 'Student Name and Class are required before saving.' });
      return;
    }

    const updatedAdmission = buildUpdatedAdmission(editDraft);
    setOnlineAdmissions((prev) =>
      prev.map((a) => (a.id === updatedAdmission.id ? updatedAdmission : a))
    );
    setViewingAdmission(updatedAdmission);
    setIsEditing(false);
    setModalNotice({ type: 'success', message: 'Application details updated.' });
  };

  const handleConfirmEnroll = () => {
    if (!editDraft) return;
    const cleanName = (editDraft.name || '').trim();
    const cleanClass = (editDraft.class || '').trim();

    if (!cleanName || !cleanClass) {
      setModalNotice({ type: 'error', message: 'Please enter Student Name and Class before enrolling.' });
      return;
    }

    const updatedAdmission = buildUpdatedAdmission(editDraft, 'Approved');
    setOnlineAdmissions((prev) =>
      prev.map((a) => (a.id === updatedAdmission.id ? updatedAdmission : a))
    );

    const assignedId = `ADM${new Date().getFullYear()}${Math.floor(Math.random() * 1000)
      .toString()
      .padStart(3, '0')}`;

    const newStudent = {
      id: assignedId,
      name: updatedAdmission.name,
      gender: updatedAdmission.gender || 'Male',
      class: updatedAdmission.class,
      ...(updatedAdmission.hsRoll ? { hsRoll: updatedAdmission.hsRoll } : {}),
      ...(updatedAdmission.hsNumber ? { hsNumber: updatedAdmission.hsNumber } : {}),
      ...(updatedAdmission.admitCardUrl ? { admitCardUrl: updatedAdmission.admitCardUrl } : {}),
      ...(updatedAdmission.passCertificateUrl ? { passCertificateUrl: updatedAdmission.passCertificateUrl } : {}),
      section: (editDraft.section || 'A').trim() || 'A',
      roll: (editDraft.roll || '-').trim() || '-',
      parentName: updatedAdmission.parentName,
      phone: updatedAdmission.phone,
      status: 'Active',
      admissionDate: ensureDDMMYYYY(new Date()),
      dob: ensureDDMMYYYY(updatedAdmission.dob),
      ...(updatedAdmission.dobDocumentUrl ? { dobDocumentUrl: updatedAdmission.dobDocumentUrl } : {}),
      motherName: updatedAdmission.motherName,
      address: updatedAdmission.address,
      aadhaar: updatedAdmission.aadhaar,
      ...(updatedAdmission.aadhaarDocumentUrl ? { aadhaarDocumentUrl: updatedAdmission.aadhaarDocumentUrl } : {}),
      pen: updatedAdmission.pen,
      apaar: updatedAdmission.apaar,
      ...(updatedAdmission.photoUrl ? { photoUrl: updatedAdmission.photoUrl } : {}),
    };

    setStudents((prev) => [newStudent, ...prev]);
    closeAdmissionModal();
    setActionFeedback({
      type: 'success',
      message: `${updatedAdmission.name} approved and enrolled! Assigned ID: ${assignedId}`,
    });
  };

  const handleRejectAdmission = (id: string) => {
    const target = onlineAdmissions.find((a) => a.id === id);
    setOnlineAdmissions((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: 'Rejected' } : a))
    );
    setActionFeedback({
      type: 'error',
      message: `Application${target?.name ? ` for ${target.name}` : ''} marked as Rejected.`,
    });
  };

  const handleDeleteAdmission = async (id: string) => {
    const isConfirmed = await confirm({
      title: 'Delete Admission Request',
      message: 'Are you sure you want to delete this admission request? You can restore it later from Trash.',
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
      message: '⚠️ WARNING: All online admission request records will be moved to Trash. Are you sure you want to proceed?',
      variant: 'danger',
      confirmLabel: 'Delete All',
      cancelLabel: 'Cancel'
    });
    if (isConfirmed) {
      setOnlineAdmissions([]);
    }
  };

  const activeRecord = editDraft || (viewingAdmission ? { ...viewingAdmission, section: 'A', roll: '-' } : null);

  return (
    <div className="space-y-6 animate-fade-in relative z-10">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-indigo-900 via-blue-800 to-teal-700 px-5 py-4 sm:px-6 sm:py-5 shadow-md shadow-indigo-950/15 border border-indigo-400/20">
        {/* Subtle decorative multi-color atmospheric highlights */}
        <div className="pointer-events-none absolute -top-12 -right-10 h-40 w-40 rounded-full bg-amber-400/20 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-14 left-1/3 h-36 w-48 rounded-full bg-cyan-400/20 blur-2xl" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-amber-300 via-cyan-300 to-emerald-300 opacity-80" />

        <div className="relative z-10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 border border-white/25 text-amber-300 shadow-inner">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                Online Admissions Data
              </h1>
              <p className="text-indigo-100/90 text-xs sm:text-sm mt-0.5">
                Review, approve, and export online admission requests.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {onlineAdmissions.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="flex items-center gap-2 bg-rose-500/25 hover:bg-rose-500/40 text-rose-50 border border-rose-300/40 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors shadow-sm cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-4 h-4 text-rose-200" />
                Clear All Data
              </button>
            )}
            <button
              type="button"
              onClick={handleExportExcel}
              className="flex items-center gap-2 bg-gradient-to-r from-emerald-400 to-teal-300 hover:from-emerald-300 hover:to-teal-200 text-slate-950 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors shadow-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Download Excel
            </button>
          </div>
        </div>
      </div>

      {actionFeedback && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-sm font-semibold shadow-sm animate-fade-in ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {actionFeedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span className="truncate">{actionFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 transition-colors shrink-0 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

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
          <div className="flex flex-wrap items-center gap-2.5">
            <select 
              className="bg-white border border-slate-200 text-slate-700 text-sm rounded-xl px-4 py-2 min-h-[40px] focus:outline-none focus:border-blue-500 cursor-pointer"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="All">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>

            <div
              className="inline-flex items-center p-1 bg-slate-200/75 rounded-xl border border-slate-200"
              role="group"
              aria-label="View layout"
            >
              <button
                type="button"
                onClick={() => handleViewModeChange('table')}
                className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Table</span>
              </button>
              <button
                type="button"
                onClick={() => handleViewModeChange('cards')}
                className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Card View</span>
              </button>
            </div>
          </div>
        </div>

        {viewMode === 'cards' ? (
          filteredAdmissions.length === 0 ? (
            <div className="px-4 py-12 text-center space-y-3 bg-slate-50/30">
              <p className="text-sm text-slate-500">No admission requests found.</p>
              {(searchTerm || statusFilter !== 'All') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setStatusFilter('All');
                  }}
                  className="min-h-[38px] inline-flex items-center px-4 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 bg-slate-50/40">
              {filteredAdmissions.map((admission) => {
                const reqNo = requestNoMap.get(admission.id) || admission.id;
                const fallbackAvatar = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                  admission.name || 'Student'
                )}`;
                const attachedDocs = [
                  admission.dobDocumentUrl
                    ? { label: 'DOB Doc', title: 'Date of Birth Document', url: admission.dobDocumentUrl }
                    : null,
                  admission.aadhaarDocumentUrl
                    ? { label: 'Aadhaar', title: 'Aadhaar Document', url: admission.aadhaarDocumentUrl }
                    : null,
                  admission.admitCardUrl
                    ? { label: 'Admit Card', title: 'Admit Card', url: admission.admitCardUrl }
                    : null,
                  admission.passCertificateUrl
                    ? { label: 'Pass Cert', title: 'Pass Certificate', url: admission.passCertificateUrl }
                    : null,
                ].filter((d): d is { label: string; title: string; url: string } => d !== null);

                return (
                  <article
                    key={admission.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs hover:border-indigo-300 transition-colors flex flex-col justify-between gap-3.5"
                  >
                    <div className="space-y-3">
                      {/* Unboxed Top Kicker + Semantic Status */}
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono tabular-nums text-slate-500 truncate">
                          REQ #{reqNo} <span aria-hidden="true">·</span> {ensureDDMMYYYY(admission.submitDate)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap shrink-0 ${
                            admission.status === 'Approved'
                              ? 'text-emerald-700'
                              : admission.status === 'Rejected'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {admission.status === 'Approved' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : admission.status === 'Rejected' ? (
                            <AlertCircle className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          <span>{admission.status}</span>
                        </span>
                      </div>

                      {/* Applicant Identity */}
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={admission.photoUrl || fallbackAvatar}
                          alt={admission.name || 'Applicant'}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            if (e.currentTarget.src !== fallbackAvatar) {
                              e.currentTarget.src = fallbackAvatar;
                            }
                          }}
                          className="w-14 h-14 rounded-xl object-cover border border-slate-200 bg-slate-50 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm sm:text-base font-bold text-slate-900 uppercase truncate">
                            {admission.name || '-'}
                          </h3>
                          <p className="text-xs text-slate-600 mt-0.5 truncate">
                            <span className="font-semibold text-indigo-700">
                              {admission.class || '-'}
                            </span>
                            <span aria-hidden="true"> · </span>
                            <span>{admission.gender || 'Male'}</span>
                          </p>
                        </div>
                      </div>

                      {/* Hairline-Separated Structured Fields */}
                      <dl className="border-t border-slate-100 pt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                        <div className="min-w-0">
                          <dt className="text-[11px] text-slate-400">Father&apos;s Name</dt>
                          <dd className="font-semibold text-slate-800 uppercase truncate mt-0.5">
                            {admission.parentName || '-'}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-[11px] text-slate-400">Mother&apos;s Name</dt>
                          <dd className="font-semibold text-slate-800 uppercase truncate mt-0.5">
                            {admission.motherName || '-'}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-[11px] text-slate-400">Date of Birth</dt>
                          <dd className="font-semibold text-slate-800 tabular-nums mt-0.5">
                            {ensureDDMMYYYY(admission.dob)}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-[11px] text-slate-400">Mobile No</dt>
                          <dd className="font-semibold text-slate-800 tabular-nums mt-0.5">
                            {admission.phone || '-'}
                          </dd>
                        </div>
                        {(admission.hsRoll || admission.hsNumber) && (
                          <div className="col-span-2 min-w-0">
                            <dt className="text-[11px] text-slate-400">HS Roll &amp; Number</dt>
                            <dd className="font-semibold font-mono tabular-nums text-slate-800 uppercase truncate mt-0.5">
                              Roll: {admission.hsRoll || '-'} <span aria-hidden="true">·</span> No: {admission.hsNumber || '-'}
                            </dd>
                          </div>
                        )}
                        <div className="col-span-2 min-w-0">
                          <dt className="text-[11px] text-slate-400">Address</dt>
                          <dd className="font-medium text-slate-700 uppercase truncate mt-0.5">
                            {admission.address || '-'}
                          </dd>
                        </div>
                      </dl>

                      {attachedDocs.length > 0 && (
                        <div className="border-t border-slate-100 pt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="text-[11px] text-slate-400">Docs:</span>
                          {attachedDocs.map((doc) => (
                            <button
                              key={doc.label}
                              type="button"
                              onClick={() => setPreviewDoc({ title: `${admission.name} — ${doc.title}`, url: doc.url })}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer whitespace-nowrap"
                            >
                              <FileText className="w-3 h-3" />
                              <span>{doc.label}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Card Footer Actions */}
                    <div className="border-t border-slate-100 pt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openAdmissionModal(admission, false)}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View / Edit</span>
                      </button>

                      {admission.status === 'Pending' && (
                        <button
                          type="button"
                          onClick={() => openAdmissionModal(admission, true)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Enroll</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDeleteAdmission(admission.id)}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition-colors ml-auto cursor-pointer shrink-0"
                        title="Delete Request"
                        aria-label="Delete Request"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : (
        <div className="overflow-x-auto p-1">
          <table className="w-full text-left text-sm text-slate-600 border-collapse border border-slate-300 [&_th]:border [&_th]:border-slate-300 [&_td]:border [&_td]:border-slate-300">
            <thead className="bg-slate-100 text-slate-700">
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
            <tbody className="bg-white">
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
                          onClick={() => openAdmissionModal(admission, false)}
                          className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors border border-indigo-200 cursor-pointer"
                          title="View & Edit Application"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {admission.status === 'Pending' ? (
                          <button 
                            type="button"
                            onClick={() => openAdmissionModal(admission, true)}
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors border border-emerald-200 cursor-pointer"
                            title="Review, Edit & Enroll"
                          >
                            <Check className="w-4 h-4" />
                          </button>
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
        )}
      </div>

      {viewingAdmission && activeRecord && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in"
          onClick={closeAdmissionModal}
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
                  {isEditing && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/30 text-indigo-100 border border-indigo-400/40">
                      Edit & Review Mode
                    </span>
                  )}
                </div>
                <p className="text-xs text-indigo-200 mt-1">
                  Submitted on {ensureDDMMYYYY(viewingAdmission.submitDate)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing((prev) => !prev);
                    setModalNotice(null);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    isEditing
                      ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40 hover:bg-cyan-500/35'
                      : 'bg-white/10 text-white hover:bg-white/20 border border-white/15'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  {isEditing ? 'View Mode' : 'Edit Data'}
                </button>
                <button
                  type="button"
                  onClick={closeAdmissionModal}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                  aria-label="Close application view"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-5">
              {modalNotice && (
                <div
                  className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-bold ${
                    modalNotice.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {modalNotice.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{modalNotice.message}</span>
                </div>
              )}

              {/* Applicant Hero Strip */}
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                <div className="flex flex-col items-center gap-2 shrink-0">
                  <img
                    src={activeRecord.photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(activeRecord.name || 'Student')}`}
                    alt={activeRecord.name || 'Applicant'}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const fallback = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(activeRecord.name || 'Student')}`;
                      if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                    }}
                    className="w-24 h-24 rounded-2xl object-cover border-2 border-white shadow-md bg-white shrink-0"
                  />
                  {isEditing && (
                    <div className="flex items-center gap-1.5">
                      <input
                        ref={photoInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => photoInputRef.current?.click()}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-indigo-300 text-[11px] font-bold text-indigo-700 shadow-xs cursor-pointer"
                      >
                        <Upload className="w-3 h-3" />
                        Photo
                      </button>
                      {activeRecord.photoUrl && (
                        <button
                          type="button"
                          onClick={() => updateDraftField('photoUrl', '')}
                          className="p-1 rounded-lg bg-white border border-slate-200 hover:border-rose-300 text-rose-600 cursor-pointer"
                          title="Remove photo"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="text-center sm:text-left min-w-0 flex-1 space-y-2 w-full">
                  {isEditing ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                          Student Full Name *
                        </label>
                        <input
                          type="text"
                          value={activeRecord.name || ''}
                          onChange={(e) => updateDraftField('name', e.target.value)}
                          placeholder="Student full name"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-800 uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                          Class *
                        </label>
                        <input
                          type="text"
                          list="admission-classes-list"
                          value={activeRecord.class || ''}
                          onChange={(e) => updateDraftField('class', e.target.value)}
                          placeholder="e.g. Class 1"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        />
                        <datalist id="admission-classes-list">
                          {STANDARD_CLASS_OPTIONS.map((cls) => (
                            <option key={cls} value={cls} />
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                          Gender
                        </label>
                        <select
                          value={activeRecord.gender || 'Male'}
                          onChange={(e) => updateDraftField('gender', e.target.value as 'Male' | 'Female' | 'Other')}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                    </div>
                  ) : (
                    <>
                      <h2 className="text-lg sm:text-xl font-black text-slate-900 uppercase tracking-tight break-words">
                        {activeRecord.name || '-'}
                      </h2>
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold">
                          Class Applied: {activeRecord.class || '-'}
                        </span>
                        <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                          activeRecord.gender === 'Female' ? 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200' :
                          activeRecord.gender === 'Other' ? 'bg-slate-100 text-slate-700 border-slate-200' :
                          'bg-sky-50 text-sky-700 border-sky-200'
                        }`}>
                          {activeRecord.gender || 'Male'}
                        </span>
                      </div>
                    </>
                  )}
                  <p className="text-xs font-mono text-slate-500">
                    Reference ID: {viewingAdmission.id}
                  </p>
                </div>
              </div>

              {/* Enrollment Assignment Strip (shown when Pending or Editing) */}
              {viewingAdmission.status === 'Pending' && (
                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                      <GraduationCap className="w-4 h-4 text-emerald-600" />
                      Enrollment Assignment (Applied on Enroll)
                    </p>
                    <span className="text-[11px] font-semibold text-emerald-700">
                      Review or adjust before enrolling
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-emerald-800/80 mb-1">
                        Section
                      </label>
                      <select
                        value={activeRecord.section || 'A'}
                        onChange={(e) => updateDraftField('section', e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-emerald-200 rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      >
                        <option value="A">Section A</option>
                        <option value="B">Section B</option>
                        <option value="C">Section C</option>
                        <option value="D">Section D</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-emerald-800/80 mb-1">
                        Roll No.
                      </label>
                      <input
                        type="text"
                        value={activeRecord.roll || ''}
                        onChange={(e) => updateDraftField('roll', e.target.value)}
                        placeholder="-"
                        className="w-full px-3 py-2 bg-white border border-emerald-200 rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Application Details Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/70">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-indigo-500" /> Father's Name
                  </p>
                  {isEditing ? (
                    <input
                      type="text"
                      value={activeRecord.parentName || ''}
                      onChange={(e) => updateDraftField('parentName', e.target.value)}
                      placeholder="Father's name"
                      className="w-full mt-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-800 uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  ) : (
                    <p className="font-bold text-slate-800 mt-1 uppercase">{activeRecord.parentName || '-'}</p>
                  )}
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/70">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-fuchsia-500" /> Mother's Name
                  </p>
                  {isEditing ? (
                    <input
                      type="text"
                      value={activeRecord.motherName || ''}
                      onChange={(e) => updateDraftField('motherName', e.target.value)}
                      placeholder="Mother's name"
                      className="w-full mt-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-800 uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  ) : (
                    <p className="font-bold text-slate-800 mt-1 uppercase">{activeRecord.motherName || '-'}</p>
                  )}
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/70">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-emerald-500" /> Date of Birth
                    </p>
                    <div className="flex items-center gap-1.5">
                      {activeRecord.dobDocumentUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewDoc({ title: 'Date of Birth Document', url: activeRecord.dobDocumentUrl || '' })}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold hover:bg-emerald-100 cursor-pointer"
                        >
                          <FileText className="w-3 h-3" /> View Doc
                        </button>
                      )}
                      {isEditing && (
                        <>
                          <input
                            ref={dobDocInputRef}
                            type="file"
                            accept="image/*,application/pdf"
                            onChange={(e) => handleDocumentUpload('dobDocumentUrl', e)}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => dobDocInputRef.current?.click()}
                            title="Upload / Replace DOB Document"
                            className="p-1 rounded-md bg-white border border-slate-200 text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                          >
                            <FolderOpen className="w-3 h-3" />
                          </button>
                          {activeRecord.dobDocumentUrl && (
                            <button
                              type="button"
                              onClick={() => updateDraftField('dobDocumentUrl', '')}
                              title="Remove DOB Document"
                              className="p-1 rounded-md bg-white border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                  {isEditing ? (
                    <input
                      type="text"
                      value={activeRecord.dob || ''}
                      onChange={(e) => updateDraftField('dob', e.target.value)}
                      placeholder="DD/MM/YYYY"
                      className="w-full mt-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  ) : (
                    <p className="font-bold text-slate-800 mt-1">{ensureDDMMYYYY(activeRecord.dob)}</p>
                  )}
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/70">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-sky-500" /> Mobile Number
                  </p>
                  {isEditing ? (
                    <input
                      type="text"
                      value={activeRecord.phone || ''}
                      onChange={(e) => updateDraftField('phone', e.target.value)}
                      placeholder="Mobile number"
                      className="w-full mt-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  ) : (
                    <p className="font-bold text-slate-800 mt-1">{activeRecord.phone || '-'}</p>
                  )}
                </div>

                <div className="sm:col-span-2 p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/70">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-rose-500" /> Residential Address
                  </p>
                  {isEditing ? (
                    <textarea
                      rows={2}
                      value={activeRecord.address || ''}
                      onChange={(e) => updateDraftField('address', e.target.value)}
                      placeholder="Residential address"
                      className="w-full mt-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none"
                    />
                  ) : (
                    <p className="font-semibold text-slate-800 mt-1 uppercase">{activeRecord.address || '-'}</p>
                  )}
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/70">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-amber-500" /> Aadhaar Number
                    </p>
                    <div className="flex items-center gap-1.5">
                      {activeRecord.aadhaarDocumentUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewDoc({ title: 'Aadhaar Document', url: activeRecord.aadhaarDocumentUrl || '' })}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold hover:bg-emerald-100 cursor-pointer"
                        >
                          <FileText className="w-3 h-3" /> View Doc
                        </button>
                      )}
                      {isEditing && (
                        <>
                          <input
                            ref={aadhaarDocInputRef}
                            type="file"
                            accept="image/*,application/pdf"
                            onChange={(e) => handleDocumentUpload('aadhaarDocumentUrl', e)}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => aadhaarDocInputRef.current?.click()}
                            title="Upload / Replace Aadhaar Document"
                            className="p-1 rounded-md bg-white border border-slate-200 text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                          >
                            <FolderOpen className="w-3 h-3" />
                          </button>
                          {activeRecord.aadhaarDocumentUrl && (
                            <button
                              type="button"
                              onClick={() => updateDraftField('aadhaarDocumentUrl', '')}
                              title="Remove Aadhaar Document"
                              className="p-1 rounded-md bg-white border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                  {isEditing ? (
                    <input
                      type="text"
                      value={activeRecord.aadhaar || ''}
                      onChange={(e) => updateDraftField('aadhaar', e.target.value)}
                      placeholder="12-digit Aadhaar"
                      className="w-full mt-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-bold font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  ) : (
                    <p className="font-bold font-mono text-slate-800 mt-1">{activeRecord.aadhaar || '-'}</p>
                  )}
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/70">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-teal-500" /> PEN / APAAR ID
                  </p>
                  {isEditing ? (
                    <div className="grid grid-cols-2 gap-2 mt-1.5">
                      <input
                        type="text"
                        value={activeRecord.pen || ''}
                        onChange={(e) => updateDraftField('pen', e.target.value)}
                        placeholder="PEN ID"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                      <input
                        type="text"
                        value={activeRecord.apaar || ''}
                        onChange={(e) => updateDraftField('apaar', e.target.value)}
                        placeholder="APAAR ID"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                    </div>
                  ) : (
                    <p className="font-bold font-mono text-slate-800 mt-1">
                      PEN: {activeRecord.pen || '-'} &bull; APAAR: {activeRecord.apaar || '-'}
                    </p>
                  )}
                </div>

                {(isEditing ||
                  activeRecord.class === 'HS 1st Year' ||
                  activeRecord.class === 'HS 2nd Year' ||
                  activeRecord.hsRoll ||
                  activeRecord.hsNumber ||
                  activeRecord.admitCardUrl ||
                  activeRecord.passCertificateUrl) && (
                  <div className="sm:col-span-2 p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200/80 space-y-2.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-800">
                      HS Roll, Number &amp; Documents
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Roll</p>
                        {isEditing ? (
                          <input
                            type="text"
                            value={activeRecord.hsRoll || ''}
                            onChange={(e) => updateDraftField('hsRoll', e.target.value)}
                            placeholder="HS Roll"
                            className="w-full mt-1 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold font-mono text-slate-800 uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          />
                        ) : (
                          <p className="font-bold font-mono text-slate-800 mt-0.5 uppercase">{activeRecord.hsRoll || '-'}</p>
                        )}
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Number</p>
                        {isEditing ? (
                          <input
                            type="text"
                            value={activeRecord.hsNumber || ''}
                            onChange={(e) => updateDraftField('hsNumber', e.target.value)}
                            placeholder="HS Number"
                            className="w-full mt-1 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold font-mono text-slate-800 uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          />
                        ) : (
                          <p className="font-bold font-mono text-slate-800 mt-0.5 uppercase">{activeRecord.hsNumber || '-'}</p>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-indigo-100">
                        <span className="text-xs font-bold text-slate-700">Admit Card</span>
                        <div className="flex items-center gap-1.5">
                          {activeRecord.admitCardUrl ? (
                            <button
                              type="button"
                              onClick={() => setPreviewDoc({ title: 'Admit Card', url: activeRecord.admitCardUrl || '' })}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold hover:bg-emerald-100 cursor-pointer"
                            >
                              <FileText className="w-3 h-3" /> View Doc
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">Not attached</span>
                          )}
                          {isEditing && (
                            <>
                              <input
                                ref={admitCardInputRef}
                                type="file"
                                accept="image/*,application/pdf"
                                onChange={(e) => handleDocumentUpload('admitCardUrl', e)}
                                className="hidden"
                              />
                              <button
                                type="button"
                                onClick={() => admitCardInputRef.current?.click()}
                                title="Upload / Replace Admit Card"
                                className="p-1 rounded-md bg-slate-50 border border-slate-200 text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                              >
                                <FolderOpen className="w-3 h-3" />
                              </button>
                              {activeRecord.admitCardUrl && (
                                <button
                                  type="button"
                                  onClick={() => updateDraftField('admitCardUrl', '')}
                                  title="Remove Admit Card"
                                  className="p-1 rounded-md bg-slate-50 border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-indigo-100">
                        <span className="text-xs font-bold text-slate-700">Pass Certificate</span>
                        <div className="flex items-center gap-1.5">
                          {activeRecord.passCertificateUrl ? (
                            <button
                              type="button"
                              onClick={() => setPreviewDoc({ title: 'Pass Certificate', url: activeRecord.passCertificateUrl || '' })}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold hover:bg-emerald-100 cursor-pointer"
                            >
                              <FileText className="w-3 h-3" /> View Doc
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">Not attached</span>
                          )}
                          {isEditing && (
                            <>
                              <input
                                ref={passCertInputRef}
                                type="file"
                                accept="image/*,application/pdf"
                                onChange={(e) => handleDocumentUpload('passCertificateUrl', e)}
                                className="hidden"
                              />
                              <button
                                type="button"
                                onClick={() => passCertInputRef.current?.click()}
                                title="Upload / Replace Pass Certificate"
                                className="p-1 rounded-md bg-slate-50 border border-slate-200 text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                              >
                                <FolderOpen className="w-3 h-3" />
                              </button>
                              {activeRecord.passCertificateUrl && (
                                <button
                                  type="button"
                                  onClick={() => updateDraftField('passCertificateUrl', '')}
                                  title="Remove Pass Certificate"
                                  className="p-1 rounded-md bg-slate-50 border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {isEditing && (
                  <button
                    type="button"
                    onClick={handleSaveEdits}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Save className="w-4 h-4" /> Save Changes
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 ml-auto">
                {viewingAdmission.status === 'Pending' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        handleRejectAdmission(viewingAdmission.id);
                        closeAdmissionModal();
                      }}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" /> Reject
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmEnroll}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
                    >
                      <Check className="w-4 h-4" /> Enroll Student
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={closeAdmissionModal}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {previewDoc && createPortal(
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-lg max-h-[85vh] overflow-hidden shadow-2xl border border-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
              <span className="text-sm font-bold">{previewDoc.title}</span>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
                aria-label="Close document preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-auto flex items-center justify-center bg-slate-50">
              {previewDoc.url.startsWith('data:application/pdf') ? (
                <iframe
                  src={previewDoc.url}
                  title={previewDoc.title}
                  className="w-full h-[60vh] rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <img
                  src={previewDoc.url}
                  alt={previewDoc.title}
                  className="max-h-[65vh] w-auto rounded-lg object-contain border border-slate-200"
                />
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
