import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  ShieldCheck, 
  Plus, 
  Edit2, 
  Trash2, 
  Phone, 
  Mail, 
  Clock, 
  MapPin, 
  Calendar, 
  Download, 
  Printer, 
  Camera, 
  X, 
  CheckCircle2, 
  AlertCircle, 
  Award, 
  Building2, 
  GraduationCap, 
  Sparkles, 
  BookOpen, 
  UserCheck, 
  Search,
  Upload,
  RefreshCcw,
  LayoutGrid,
  List,
  RotateCcw
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '@/firebase';
import { collection, onSnapshot, doc, setDoc, deleteDoc } from 'firebase/firestore';
import { useAuth } from '@/context/AuthContext';
import { useWebsite } from '@/context/WebsiteContext';
import { useConfirm } from '@/context/ConfirmationContext';
import { useSchool } from '@/context/SchoolContext';
import { cn, compressImage, safeSaveRosterCache } from '@/lib/utils';

export interface AdministratorMember {
  id: string;
  name: string;
  designation: string; // Principal & Director, Vice Principal, Managing Secretary, Academic In-Charge, etc.
  gender: 'Male' | 'Female' | 'Other';
  phone: string;
  email: string;
  qualification: string;
  officeLocation?: string;
  officeHours?: string;
  joiningDate?: string;
  responsibilities?: string;
  bio?: string;
  status: 'Active' | 'On Leave' | 'Inactive';
  avatar?: string;
  isPrimarySignatory?: boolean;
}

export const DEFAULT_ADMINISTRATORS: AdministratorMember[] = [];

const PRESET_DESIGNATIONS = [
  'Principal & Director',
  'Vice Principal',
  'Managing Trustee / Secretary',
  'Academic In-Charge / Coordinator',
  'Examination Controller',
  'Head Administrator',
  'Finance & Operations In-Charge',
  'Administrative Officer'
];

export default function Administrators() {
  const { user } = useAuth();
  const { settings, updateSettings } = useWebsite();
  const { confirm } = useConfirm();
  const { moveToTrash } = useSchool();

  const [adminList, setAdminList] = useState<AdministratorMember[]>(() => {
    try {
      const local = localStorage.getItem('school_administrators_v1');
      if (local) return JSON.parse(local);
    } catch (e) {}
    return [];
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [designationFilter, setDesignationFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>(() => {
    try {
      const saved = localStorage.getItem('administrators_view_mode');
      return saved === 'cards' ? 'cards' : 'table';
    } catch {
      return 'table';
    }
  });

  const handleSetViewMode = (mode: 'table' | 'cards') => {
    setViewMode(mode);
    try {
      localStorage.setItem('administrators_view_mode', mode);
    } catch {}
  };

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<AdministratorMember | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form State
  const [formData, setFormData] = useState<Partial<AdministratorMember>>({
    name: '',
    designation: 'Vice Principal',
    gender: 'Male',
    phone: '',
    email: '',
    qualification: '',
    officeLocation: '',
    officeHours: '08:30 AM - 03:00 PM',
    joiningDate: new Date().toLocaleDateString('en-GB'),
    responsibilities: '',
    bio: '',
    status: 'Active',
    avatar: '',
    isPrimarySignatory: false
  });

  // Camera capture states for direct photo capture
  const [isCameraActive, setIsCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");

  const startCamera = async (mode = facingMode) => {
    setIsCameraActive(true);
    try {
      if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: mode,
          width: { ideal: 640 },
          height: { ideal: 480 }
        }
      });
      setMediaStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error("Camera access denied:", err);
      setIsCameraActive(false);
      setErrorMsg("Camera access denied or unavailable. Please allow camera permissions in your browser.");
    }
  };

  const toggleCamera = () => {
    const newMode = facingMode === "user" ? "environment" : "user";
    setFacingMode(newMode);
    startCamera(newMode);
  };

  const capturePhoto = () => {
    if (videoRef.current) {
      const canvas = document.createElement("canvas");
      const MAX_WIDTH = 300;
      let targetWidth = videoRef.current.videoWidth || 300;
      let targetHeight = videoRef.current.videoHeight || 300;

      if (targetWidth > MAX_WIDTH) {
        const aspectRatio = targetHeight / targetWidth;
        targetWidth = MAX_WIDTH;
        targetHeight = targetWidth * aspectRatio;
      }

      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        if (facingMode === "user") {
          ctx.translate(targetWidth, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(videoRef.current, 0, 0, targetWidth, targetHeight);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.65);
        setFormData(prev => ({ ...prev, avatar: dataUrl }));
        stopCamera();
      }
    }
  };

  const stopCamera = () => {
    if (mediaStream) {
      mediaStream.getTracks().forEach(track => track.stop());
    }
    setMediaStream(null);
    setIsCameraActive(false);
  };

  const closeModal = () => {
    stopCamera();
    setIsModalOpen(false);
  };

  useEffect(() => {
    return () => {
      if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
      }
    };
  }, [mediaStream]);

  // Sync with Firestore (strictly user-managed records only — never auto-seed AI sample data)
  useEffect(() => {
    let unsub = () => {};
    if (user) {
      unsub = onSnapshot(collection(db, 'administrators'), (snapshot) => {
        const list: AdministratorMember[] = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...(docSnap.data() as any) });
        });
        setAdminList(list);
        safeSaveRosterCache('school_administrators_v1', list);
      }, () => {
        // Suppress background permission errors and keep local state
      });
    }
    return () => unsub();
  }, [user]);

  const updateAdminState = (updated: AdministratorMember[]) => {
    setAdminList(updated);
    safeSaveRosterCache('school_administrators_v1', updated);
  };

  const handleOpenAdd = () => {
    stopCamera();
    setEditingAdmin(null);
    const newId = `ADM-EXEC-${Date.now().toString().slice(-4)}`;
    setFormData({
      id: newId,
      name: '',
      designation: 'Vice Principal',
      gender: 'Male',
      phone: '',
      email: '',
      qualification: '',
      officeLocation: 'Administrative Wing',
      officeHours: '08:30 AM - 03:00 PM',
      joiningDate: new Date().toLocaleDateString('en-GB'),
      responsibilities: '',
      bio: '',
      status: 'Active',
      avatar: '',
      isPrimarySignatory: false
    });
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (admin: AdministratorMember) => {
    stopCamera();
    setEditingAdmin(admin);
    setFormData(admin);
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const handleDeleteAdmin = async (id: string, name: string) => {
    const isConfirmed = await confirm({
      title: 'Move Administrator to Trash',
      message: `Are you sure you want to move "${name}" to Trash? You can restore them anytime from the Trash section.`,
      confirmLabel: 'Move to Trash',
      variant: 'danger'
    });

    if (isConfirmed) {
      const target = adminList.find((a) => a.id === id);
      if (target) {
        await moveToTrash({
          entityType: 'administrator',
          originalId: target.id,
          title: target.name || target.id,
          subtitle: `${target.designation || 'Administrator'}${target.phone ? ` · ${target.phone}` : ''}`,
          payload: target
        });
      }
      const next = adminList.filter((a) => a.id !== id);
      updateAdminState(next);
      try {
        await deleteDoc(doc(db, 'administrators', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `administrators/${id}`);
      }
    }
  };

  const handleSaveAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name?.trim()) {
      setErrorMsg('Administrator name is required.');
      return;
    }
    if (!formData.phone?.trim()) {
      setErrorMsg('Phone contact is required.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);

    try {
      const adminId = editingAdmin ? editingAdmin.id : (formData.id || `ADM-EXEC-${Date.now().toString().slice(-4)}`);
      const payload: AdministratorMember = {
        id: adminId,
        name: formData.name.trim().toUpperCase(),
        designation: formData.designation || 'Administrator',
        gender: formData.gender || 'Male',
        phone: formData.phone.trim(),
        email: formData.email?.trim() || '',
        qualification: formData.qualification?.trim() || '',
        officeLocation: formData.officeLocation || '',
        officeHours: formData.officeHours || '08:30 AM - 03:00 PM',
        joiningDate: formData.joiningDate || new Date().toLocaleDateString('en-GB'),
        responsibilities: formData.responsibilities || '',
        bio: formData.bio || '',
        status: formData.status || 'Active',
        avatar: formData.avatar || '',
        isPrimarySignatory: !!formData.isPrimarySignatory
      };

      if (editingAdmin) {
        const next = adminList.map((a) => (a.id === adminId ? payload : a));
        updateAdminState(next);
      } else {
        const next = [payload, ...adminList];
        updateAdminState(next);
      }

      // If this is Principal, also update website settings Principal fields
      if (payload.designation.toLowerCase().includes('principal') && !payload.designation.toLowerCase().includes('vice')) {
        updateSettings({
          principalName: payload.name,
          principalTitle: payload.designation,
          principalHeroName: payload.name,
          principalImageUrl: payload.avatar || settings.principalImageUrl
        } as any).catch(() => {});
      } else if (payload.designation.toLowerCase().includes('vice principal')) {
        updateSettings({
          vicePrincipalHeroName: payload.name,
          vicePrincipalHeroImage: payload.avatar || settings.vicePrincipalHeroImage
        } as any).catch(() => {});
      }

      await setDoc(doc(db, 'administrators', adminId), payload);
      stopCamera();
      setIsModalOpen(false);
    } catch (err) {
      console.error('Error saving administrator:', err);
      setErrorMsg('Failed to save administrator record. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressed = await compressImage(file, 400, 400, 0.85);
        setFormData((prev) => ({ ...prev, avatar: compressed }));
      } catch (err) {
        console.error('Failed to compress image:', err);
      }
    }
  };

  // Filtered
  const filteredAdmins = useMemo(() => {
    return adminList.filter((admin) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (admin.name || '').toLowerCase().includes(q) ||
        (admin.id || '').toLowerCase().includes(q) ||
        (admin.designation || '').toLowerCase().includes(q) ||
        (admin.email || '').toLowerCase().includes(q) ||
        (admin.phone || '').includes(q);

      const desig = (admin.designation || '').toLowerCase();
      const matchesDesignation =
        designationFilter === 'All' ||
        (designationFilter === 'Principal' && desig.includes('principal') && !desig.includes('vice')) ||
        (designationFilter === 'Vice Principal' && desig.includes('vice principal')) ||
        (designationFilter === 'Principal & VP' && desig.includes('principal')) ||
        (designationFilter === 'Coordinator' && desig.includes('coordinator')) ||
        (designationFilter === 'Exam Controller' && desig.includes('exam')) ||
        (designationFilter === 'Signatories' && Boolean(admin.isPrimarySignatory));

      const matchesStatus = statusFilter === 'All' || admin.status === statusFilter;

      return matchesSearch && matchesDesignation && matchesStatus;
    });
  }, [adminList, searchQuery, designationFilter, statusFilter]);

  // Export CSV
  const handleExportCSV = () => {
    const headers = 'ID,Name,Designation,Qualification,Email,Phone,Office Location,Office Hours,Status\n';
    const rows = filteredAdmins.map((a) =>
      `"${a.id}","${a.name}","${a.designation}","${a.qualification}","${a.email}","${a.phone}","${a.officeLocation || ''}","${a.officeHours || ''}","${a.status}"`
    );
    const blob = new Blob([headers + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Administrative_Council_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const activeCount = adminList.filter((a) => a.status === 'Active').length;
  const onLeaveCount = adminList.filter((a) => a.status === 'On Leave').length;
  const signatoryCount = adminList.filter((a) => a.isPrimarySignatory).length;
  const principalCount = adminList.filter((a) => {
    const d = (a.designation || '').toLowerCase();
    return d.includes('principal') && !d.includes('vice');
  }).length;
  const vpCount = adminList.filter((a) => (a.designation || '').toLowerCase().includes('vice principal')).length;
  const principalVpCount = principalCount + vpCount;
  const coordinatorCount = adminList.filter((a) => (a.designation || '').toLowerCase().includes('coordinator')).length;
  const examCount = adminList.filter((a) => (a.designation || '').toLowerCase().includes('exam')).length;
  const hasFilters = Boolean(searchQuery.trim() || designationFilter !== 'All' || statusFilter !== 'All');

  const DESIGNATION_FILTERS = [
    { label: 'All', count: adminList.length, key: 'All', active: 'from-slate-800 to-slate-950', inactive: 'bg-white text-slate-700 hover:bg-slate-100 border-slate-300' },
    { label: 'Principal', count: principalCount, key: 'Principal', active: 'from-indigo-600 to-blue-600', inactive: 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border-indigo-200' },
    { label: 'VP', count: vpCount, key: 'Vice Principal', active: 'from-violet-600 to-purple-600', inactive: 'bg-violet-50 text-violet-700 hover:bg-violet-100 border-violet-200' },
    { label: 'Coord.', count: coordinatorCount, key: 'Coordinator', active: 'from-cyan-600 to-sky-600', inactive: 'bg-cyan-50 text-cyan-700 hover:bg-cyan-100 border-cyan-200' },
    { label: 'Exam', count: examCount, key: 'Exam Controller', active: 'from-amber-500 to-orange-600', inactive: 'bg-amber-50 text-amber-800 hover:bg-amber-100 border-amber-200' },
    { label: 'Signatory', count: signatoryCount, key: 'Signatories', active: 'from-emerald-600 to-teal-600', inactive: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200' }
  ];

  const getDesignationAccent = (designation: string) => {
    const d = (designation || '').toLowerCase();
    if (d.includes('vice principal')) {
      return {
        text: 'text-violet-800',
        cellBg: 'bg-violet-50/45',
        avatar: 'from-violet-600 to-purple-600',
        bar: 'from-violet-500 via-purple-500 to-fuchsia-500'
      };
    }
    if (d.includes('principal')) {
      return {
        text: 'text-indigo-800',
        cellBg: 'bg-indigo-50/45',
        avatar: 'from-indigo-600 to-blue-600',
        bar: 'from-indigo-500 via-blue-500 to-cyan-500'
      };
    }
    if (d.includes('coordinator')) {
      return {
        text: 'text-cyan-800',
        cellBg: 'bg-cyan-50/45',
        avatar: 'from-cyan-600 to-sky-600',
        bar: 'from-cyan-500 via-sky-500 to-blue-500'
      };
    }
    if (d.includes('exam')) {
      return {
        text: 'text-amber-800',
        cellBg: 'bg-amber-50/50',
        avatar: 'from-amber-500 to-orange-600',
        bar: 'from-amber-500 via-orange-500 to-rose-500'
      };
    }
    if (d.includes('finance') || d.includes('trustee') || d.includes('secretary')) {
      return {
        text: 'text-emerald-800',
        cellBg: 'bg-emerald-50/45',
        avatar: 'from-emerald-600 to-teal-600',
        bar: 'from-emerald-500 via-teal-500 to-cyan-500'
      };
    }
    return {
      text: 'text-slate-800',
      cellBg: 'bg-slate-50/60',
      avatar: 'from-slate-600 to-indigo-600',
      bar: 'from-slate-500 via-indigo-500 to-blue-500'
    };
  };

  return (
    <div className="space-y-2">
      
      {/* BAND 1: Unified Dark Command Header + Inline Clickable Colorized KPIs + Action Buttons */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-950 via-indigo-950 to-purple-950 text-white px-3 py-2 rounded-xl border border-indigo-400/30 shadow-sm print:hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-fuchsia-500 to-amber-400" />
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2">
          
          {/* Brand Title */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 via-indigo-500 to-violet-600 flex items-center justify-center text-white shadow-xs shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-extrabold tracking-tight truncate leading-none">
                  Administrators
                </h1>
                <p className="text-[10px] text-indigo-200/80 truncate mt-0.5 leading-none">
                  Executive Leadership Council
                </p>
              </div>
            </div>

            {/* Mobile-only compact action buttons */}
            <div className="flex xl:hidden items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleExportCSV}
                className="h-8 w-8 inline-flex items-center justify-center bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-lg shadow-xs cursor-pointer"
                title="Export CSV"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="h-8 w-8 inline-flex items-center justify-center bg-gradient-to-r from-sky-600 to-cyan-600 hover:from-sky-700 hover:to-cyan-700 text-white rounded-lg shadow-xs cursor-pointer"
                title="Print Council"
              >
                <Printer className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleOpenAdd}
                className="h-8 inline-flex items-center gap-1 px-2.5 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 hover:from-amber-600 hover:to-rose-600 text-white rounded-lg text-[11px] font-extrabold shadow-xs cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </div>

          {/* Inline Clickable Colorized KPI Strip */}
          <div className="grid grid-cols-4 gap-1.5 flex-1 xl:max-w-xl">
            <button
              type="button"
              onClick={() => {
                setDesignationFilter('All');
                setStatusFilter('All');
              }}
              className={cn(
                'flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-600 hover:brightness-110 text-white transition-all cursor-pointer text-left',
                designationFilter === 'All' && statusFilter === 'All' && 'ring-1 ring-white/70'
              )}
              title="Show all administrators"
            >
              <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-100 truncate">Total</span>
              <span className="text-sm font-black tabular-nums leading-none">{adminList.length}</span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === 'Active' ? 'All' : 'Active')}
              className={cn(
                'flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 hover:brightness-110 text-white transition-all cursor-pointer text-left',
                statusFilter === 'Active' && 'ring-1 ring-white'
              )}
              title="Filter Active administrators"
            >
              <span className="text-[10px] font-bold uppercase tracking-wide text-amber-50 truncate">Active</span>
              <span className="text-sm font-black tabular-nums leading-none">{activeCount}</span>
            </button>

            <button
              type="button"
              onClick={() => setDesignationFilter(designationFilter === 'Signatories' ? 'All' : 'Signatories')}
              className={cn(
                'flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white transition-all cursor-pointer text-left',
                designationFilter === 'Signatories' && 'ring-1 ring-white'
              )}
              title="Filter Authorized Signatories"
            >
              <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-100 truncate">Sign.</span>
              <span className="text-sm font-black tabular-nums leading-none">{signatoryCount}</span>
            </button>

            <button
              type="button"
              onClick={() => setDesignationFilter(designationFilter === 'Principal & VP' ? 'All' : 'Principal & VP')}
              className={cn(
                'flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:brightness-110 text-white transition-all cursor-pointer text-left',
                designationFilter === 'Principal & VP' && 'ring-1 ring-white'
              )}
              title="Filter Principal & Vice Principal"
            >
              <span className="text-[10px] font-bold uppercase tracking-wide text-violet-100 truncate">P / VP</span>
              <span className="text-sm font-black tabular-nums leading-none">{principalVpCount}</span>
            </button>
          </div>

          {/* Desktop Action Buttons */}
          <div className="hidden xl:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleExportCSV}
              className="h-8 inline-flex items-center gap-1 px-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-lg text-[11px] font-bold transition-all shadow-xs cursor-pointer whitespace-nowrap"
              title="Export Directory CSV"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>CSV</span>
            </button>
            
            <button
              type="button"
              onClick={() => window.print()}
              className="h-8 inline-flex items-center gap-1 px-2.5 bg-gradient-to-r from-sky-600 to-cyan-600 hover:from-sky-700 hover:to-cyan-700 text-white rounded-lg text-[11px] font-bold transition-all shadow-xs cursor-pointer whitespace-nowrap"
              title="Print Administrative Council"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={handleOpenAdd}
              className="h-8 inline-flex items-center gap-1 px-3 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 hover:from-amber-600 hover:via-orange-600 hover:to-rose-600 text-white rounded-lg text-[11px] font-extrabold transition-all shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Add Admin</span>
            </button>
          </div>
        </div>
      </div>

      {/* BAND 2: Single-Row Unified Toolbar (Search + Role Filters + Status + Reset + Table/Cards) */}
      <div className="bg-gradient-to-r from-slate-50 via-indigo-50/45 to-cyan-50/45 p-1.5 rounded-xl border border-indigo-200/80 shadow-xs print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center gap-1.5">
          {/* Search Input */}
          <div className="relative lg:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-indigo-600 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search name, ID, role, phone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-8 pl-8 pr-2.5 bg-white border border-indigo-200/90 rounded-lg text-[11px] font-semibold outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800 placeholder:text-slate-400"
            />
          </div>

          {/* Inline Colorized Role Filters */}
          <div className="flex items-center gap-1 overflow-x-auto flex-1 min-w-0 pb-0.5 lg:pb-0">
            {DESIGNATION_FILTERS.map((item) => {
              const isActive = designationFilter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setDesignationFilter(item.key)}
                  className={cn(
                    'h-7 inline-flex items-center gap-1 px-2 rounded-lg border text-[11px] font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer tabular-nums',
                    isActive
                      ? `bg-gradient-to-r ${item.active} text-white border-transparent shadow-xs`
                      : item.inactive
                  )}
                >
                  <span>{item.label}</span>
                  <span className={cn('text-[10px] font-black', isActive ? 'text-white/85' : 'opacity-65')}>
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Right Controls: Status + Reset + View Switcher */}
          <div className="flex items-center gap-1.5 shrink-0 justify-end">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="h-8 px-2 bg-white border border-indigo-200/90 rounded-lg text-[11px] font-bold text-slate-700 outline-none focus:border-indigo-500 cursor-pointer"
            >
              <option value="All">All Status</option>
              <option value="Active">Active ({activeCount})</option>
              <option value="On Leave">On Leave ({onLeaveCount})</option>
              <option value="Inactive">Inactive</option>
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDesignationFilter('All');
                  setStatusFilter('All');
                }}
                className="h-8 inline-flex items-center gap-1 px-2 rounded-lg bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                title="Reset all filters"
              >
                <RotateCcw className="w-3 h-3" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            )}

            <div className="inline-flex items-center p-0.5 rounded-lg bg-white border border-indigo-200/90 shrink-0">
              <button
                type="button"
                onClick={() => handleSetViewMode('table')}
                className={cn(
                  'h-7 inline-flex items-center gap-1 px-2 rounded-md text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap',
                  viewMode === 'table'
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-indigo-700'
                )}
              >
                <List className="w-3 h-3" />
                <span>Table</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode('cards')}
                className={cn(
                  'h-7 inline-flex items-center gap-1 px-2 rounded-md text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap',
                  viewMode === 'cards'
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-indigo-700'
                )}
              >
                <LayoutGrid className="w-3 h-3" />
                <span>Cards</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Results: Ultra-Compact Color-Coded Excel-Bordered Table View (default) */}
      {filteredAdmins.length > 0 && viewMode === 'table' && (
        <div className="bg-white rounded-xl border border-slate-300 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse border border-slate-300 [&_th]:border [&_th]:border-slate-300 [&_td]:border [&_td]:border-slate-300">
              <thead>
                <tr className="bg-gradient-to-r from-indigo-700 via-purple-700 to-cyan-700 text-white text-[10px] uppercase tracking-wider">
                  <th className="px-2 py-1.5 font-extrabold text-center w-8">#</th>
                  <th className="px-2 py-1.5 font-extrabold whitespace-nowrap">ID</th>
                  <th className="px-2.5 py-1.5 font-extrabold whitespace-nowrap">Administrator</th>
                  <th className="px-2.5 py-1.5 font-extrabold whitespace-nowrap">Designation</th>
                  <th className="px-2.5 py-1.5 font-extrabold whitespace-nowrap">Phone / Email</th>
                  <th className="px-2.5 py-1.5 font-extrabold whitespace-nowrap">Office &amp; Hours</th>
                  <th className="px-2 py-1.5 font-extrabold text-center whitespace-nowrap">Sign.</th>
                  <th className="px-2 py-1.5 font-extrabold text-center whitespace-nowrap">Status</th>
                  <th className="px-2 py-1.5 font-extrabold text-center whitespace-nowrap print:hidden">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredAdmins.map((admin, idx) => {
                  const accent = getDesignationAccent(admin.designation);
                  const rowHover = 'hover:bg-indigo-100/55 transition-colors';

                  return (
                    <tr
                      key={admin.id}
                      className={cn(
                        idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/75',
                        rowHover
                      )}
                    >
                      <td className="px-1.5 py-1 text-center font-extrabold text-[11px] text-indigo-700 bg-indigo-50/40 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-2 py-1 font-mono text-[10px] font-extrabold text-indigo-900 bg-slate-50/80 whitespace-nowrap">
                        {admin.id}
                      </td>
                      <td className="px-2.5 py-1">
                        <div className="flex items-center gap-2 min-w-[175px]">
                          {admin.avatar ? (
                            <img
                              src={admin.avatar}
                              alt={admin.name}
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 rounded-md object-cover border border-indigo-200 shrink-0 bg-slate-50"
                            />
                          ) : (
                            <div
                              className={cn(
                                'w-7 h-7 rounded-md bg-gradient-to-br text-white font-black text-[10px] flex items-center justify-center shrink-0 shadow-xs',
                                accent.avatar
                              )}
                            >
                              {(admin.name || 'A').trim().slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0 leading-tight">
                            <p className="font-extrabold text-[11px] text-slate-900 truncate">{admin.name}</p>
                            {admin.qualification && (
                              <p className="text-[10px] text-slate-500 font-medium truncate">{admin.qualification}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className={cn('px-2.5 py-1 whitespace-nowrap', accent.cellBg)}>
                        <p className={cn('font-extrabold text-[11px] leading-tight', accent.text)}>
                          {admin.designation}
                        </p>
                        {admin.joiningDate && (
                          <p className="text-[10px] text-slate-500 tabular-nums leading-tight">Since {admin.joiningDate}</p>
                        )}
                      </td>
                      <td className="px-2.5 py-1 bg-sky-50/30">
                        <div className="min-w-[140px] leading-tight">
                          <p className="font-mono font-bold text-[11px] text-emerald-900 tabular-nums flex items-center gap-1 whitespace-nowrap">
                            <Phone className="w-3 h-3 text-emerald-600 shrink-0" />
                            <span>{admin.phone}</span>
                          </p>
                          {admin.email && (
                            <p className="text-[10px] text-sky-800 truncate flex items-center gap-1 max-w-[175px]">
                              <Mail className="w-3 h-3 text-sky-600 shrink-0" />
                              <span className="truncate">{admin.email}</span>
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="px-2.5 py-1 bg-amber-50/25">
                        <div className="min-w-[125px] leading-tight text-[10px]">
                          <p className="font-bold text-slate-800 truncate flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-amber-600 shrink-0" />
                            <span className="truncate">{admin.officeLocation || '—'}</span>
                          </p>
                          {admin.officeHours && (
                            <p className="text-slate-500 tabular-nums truncate flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5 text-indigo-500 shrink-0" />
                              <span className="truncate">{admin.officeHours}</span>
                            </p>
                          )}
                        </div>
                      </td>
                      <td
                        className={cn(
                          'px-2 py-1 text-center whitespace-nowrap',
                          admin.isPrimarySignatory ? 'bg-emerald-50/75' : 'bg-white'
                        )}
                      >
                        {admin.isPrimarySignatory ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-emerald-700">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Yes</span>
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-slate-400">No</span>
                        )}
                      </td>
                      <td
                        className={cn(
                          'px-2 py-1 text-center whitespace-nowrap',
                          admin.status === 'Active'
                            ? 'bg-emerald-50/50 text-emerald-800'
                            : admin.status === 'On Leave'
                            ? 'bg-amber-50/70 text-amber-800'
                            : 'bg-rose-50/60 text-rose-800'
                        )}
                      >
                        <span className="text-[10px] font-black uppercase tracking-wide">{admin.status}</span>
                      </td>
                      <td className="px-1.5 py-1 text-center whitespace-nowrap print:hidden">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(admin)}
                            className="p-1 rounded-md bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white shadow-xs transition-all cursor-pointer"
                            title="Edit Administrator"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAdmin(admin.id, admin.name)}
                            className="p-1 rounded-md bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white shadow-xs transition-all cursor-pointer"
                            title="Move to Trash"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-3 py-1 bg-gradient-to-r from-indigo-50 via-purple-50 to-cyan-50 border-t border-slate-300 flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold text-slate-700 tabular-nums">
            <span>
              Showing <strong className="text-indigo-800">{filteredAdmins.length}</strong> of <strong>{adminList.length}</strong> administrators
            </span>
            <span className="flex items-center gap-2.5">
              <span className="text-emerald-700">{activeCount} Active</span>
              <span className="text-amber-700">{onLeaveCount} Leave</span>
              <span className="text-violet-700">{principalVpCount} Principal/VP</span>
              <span className="text-teal-700">{signatoryCount} Signatories</span>
            </span>
          </div>
        </div>
      )}

      {/* Results: Ultra-Compact Well-Arranged Colorized Cards View */}
      {filteredAdmins.length > 0 && viewMode === 'cards' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
          {filteredAdmins.map((admin) => {
            const accent = getDesignationAccent(admin.designation);
            return (
              <div
                key={admin.id}
                className="bg-white rounded-xl border border-slate-200/90 p-2.5 shadow-xs hover:border-indigo-400 hover:shadow-sm transition-all flex flex-col justify-between relative overflow-hidden"
              >
                <div className={cn('absolute top-0 left-0 right-0 h-1 bg-gradient-to-r', accent.bar)} />

                <div>
                  <div className="flex items-start gap-2 pt-0.5 mb-2">
                    {admin.avatar ? (
                      <img
                        src={admin.avatar}
                        alt={admin.name}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-lg object-cover border border-indigo-200 shrink-0 bg-slate-50"
                      />
                    ) : (
                      <div
                        className={cn(
                          'w-10 h-10 rounded-lg bg-gradient-to-br shrink-0 flex items-center justify-center text-white font-black text-xs shadow-xs',
                          accent.avatar
                        )}
                      >
                        {(admin.name || 'A').trim().slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1 leading-tight">
                      <h3 className="text-xs font-black text-slate-900 tracking-tight truncate">
                        {admin.name}
                      </h3>
                      <p className={cn('text-[10px] font-extrabold truncate mt-0.5', accent.text)}>
                        {admin.designation}
                      </p>
                      <p className="text-[10px] text-slate-500 font-mono truncate tabular-nums">
                        {admin.id}{admin.qualification ? ` · ${admin.qualification}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 print:hidden">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(admin)}
                        className="p-1 rounded-md bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white shadow-xs transition-all cursor-pointer"
                        title="Edit Administrator"
                      >
                        <Edit2 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAdmin(admin.id, admin.name)}
                        className="p-1 rounded-md bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white shadow-xs transition-all cursor-pointer"
                        title="Move to Trash"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {admin.responsibilities && (
                    <p className="text-[10px] text-slate-600 line-clamp-2 mb-1.5 pb-1.5 border-b border-slate-100 leading-snug">
                      {admin.responsibilities}
                    </p>
                  )}

                  <div className="rounded-lg border border-slate-100 divide-y divide-slate-100 text-[10px] overflow-hidden">
                    <div className="px-2 py-1 bg-emerald-50/55 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-mono font-bold text-emerald-900 tabular-nums truncate">
                        <Phone className="w-3 h-3 text-emerald-600 shrink-0" />
                        {admin.phone}
                      </span>
                      {admin.isPrimarySignatory && (
                        <span className="inline-flex items-center gap-0.5 font-black text-emerald-700 shrink-0">
                          <ShieldCheck className="w-3 h-3" /> Sign.
                        </span>
                      )}
                    </div>
                    {admin.email && (
                      <p className="px-2 py-1 bg-sky-50/55 flex items-center gap-1 truncate text-sky-900">
                        <Mail className="w-3 h-3 text-sky-600 shrink-0" />
                        <span className="truncate">{admin.email}</span>
                      </p>
                    )}
                    {(admin.officeLocation || admin.officeHours) && (
                      <p className="px-2 py-1 bg-amber-50/50 flex items-center gap-1 truncate text-slate-700">
                        <MapPin className="w-3 h-3 text-amber-600 shrink-0" />
                        <span className="truncate">
                          {admin.officeLocation || 'Office'}{admin.officeHours ? ` · ${admin.officeHours}` : ''}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between text-[10px]">
                  <span
                    className={cn(
                      'font-black uppercase tracking-wide',
                      admin.status === 'Active'
                        ? 'text-emerald-700'
                        : admin.status === 'On Leave'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    )}
                  >
                    {admin.status}
                  </span>
                  {admin.joiningDate && (
                    <span className="text-slate-500 font-medium tabular-nums">
                      Since {admin.joiningDate}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {filteredAdmins.length === 0 && (
        <div className="bg-gradient-to-br from-white via-indigo-50/40 to-cyan-50/40 rounded-xl border border-indigo-200/80 p-6 text-center shadow-xs">
          <div className="w-10 h-10 mx-auto mb-2 rounded-xl bg-gradient-to-br from-indigo-500 via-purple-500 to-cyan-500 text-white flex items-center justify-center shadow-xs">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-extrabold text-slate-900">
            {adminList.length === 0 ? 'No Administrators Added Yet' : 'No Matching Administrators'}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 max-w-sm mx-auto">
            {adminList.length === 0
              ? 'Click "Add Admin" to register Principal, Vice Principal & school authorities.'
              : 'Clear search or switch filters to view all administrators.'}
          </p>
          {adminList.length === 0 ? (
            <button
              type="button"
              onClick={handleOpenAdd}
              className="mt-3 inline-flex items-center gap-1.5 px-4 py-1.5 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 hover:from-amber-600 hover:to-rose-600 text-white rounded-lg text-xs font-extrabold shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Admin</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setDesignationFilter('All');
                setStatusFilter('All');
              }}
              className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>
      )}

      {/* Compact Color-Coded Add / Edit Administrator Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-indigo-200 w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
            
            {/* Dark Gradient Modal Header */}
            <div className="relative px-4 py-2.5 flex items-center justify-between bg-gradient-to-r from-slate-950 via-indigo-950 to-purple-950 text-white">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-fuchsia-500 to-amber-400" />
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 via-indigo-500 to-violet-600 text-white flex items-center justify-center shadow-xs shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold truncate leading-tight">
                    {editingAdmin ? 'Edit Administrator' : 'Add Administrator'}
                  </h3>
                  <p className="text-[10px] text-indigo-200/80 truncate">
                    Principal, Vice Principal &amp; Authorized Authorities
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="w-7 h-7 rounded-lg bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Compact Color-Coded Modal Form */}
            <form onSubmit={handleSaveAdmin} className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
              {errorMsg && (
                <div className="p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Photo Upload & Camera Capture Block */}
              <div className="bg-amber-50/60 p-2.5 rounded-xl border border-amber-200/80">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[10px] font-extrabold text-amber-900 flex items-center gap-1.5 uppercase tracking-wider">
                    <Camera className="w-3.5 h-3.5 text-amber-600" />
                    <span>Portrait Photo</span>
                  </label>
                  {isCameraActive && (
                    <div className="flex items-center gap-1">
                      <button 
                        type="button" 
                        onClick={toggleCamera} 
                        className="px-2 py-0.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer" 
                      >
                        <RefreshCcw className="w-3 h-3" /> Switch
                      </button>
                      <button 
                        type="button" 
                        onClick={stopCamera} 
                        className="p-1 bg-rose-600 hover:bg-rose-700 text-white rounded-md transition-colors cursor-pointer" 
                        title="Close Camera"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <div className="relative w-20 h-24 rounded-xl border-2 border-dashed border-amber-300 bg-white overflow-hidden shrink-0 flex items-center justify-center">
                    {isCameraActive ? (
                      <>
                        <video 
                          ref={videoRef} 
                          autoPlay 
                          playsInline 
                          muted 
                          className={`absolute inset-0 w-full h-full object-cover z-10 ${facingMode === "user" ? "scale-x-[-1]" : ""}`} 
                        />
                        <button 
                          type="button" 
                          onClick={capturePhoto} 
                          className="absolute bottom-1 left-1/2 -translate-x-1/2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white px-2 py-0.5 rounded-md text-[10px] font-black shadow-md z-20 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Camera className="w-3 h-3" /> Snap
                        </button>
                      </>
                    ) : (
                      <>
                        {formData.avatar ? (
                          <img
                            src={formData.avatar}
                            alt="Admin Preview"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center text-amber-400 text-[10px] font-semibold text-center px-1">
                            <Camera className="w-5 h-5 mb-0.5" />
                            <span>No Photo</span>
                          </div>
                        )}
                        {formData.avatar && (
                          <div className="absolute top-1 right-1 bg-emerald-500 text-white rounded-full p-0.5 shadow-xs">
                            <CheckCircle2 className="w-3 h-3" />
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  <div className="flex-1 space-y-1.5 text-center sm:text-left w-full">
                    {!isCameraActive ? (
                      <div className="flex flex-wrap justify-center sm:justify-start gap-1.5">
                        <button
                          type="button"
                          onClick={() => startCamera()}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white rounded-lg text-[11px] font-bold shadow-xs transition-all cursor-pointer whitespace-nowrap"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Camera Capture</span>
                        </button>

                        <label className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-gradient-to-r from-sky-600 to-cyan-600 hover:from-sky-700 hover:to-cyan-700 text-white rounded-lg text-[11px] font-bold cursor-pointer shadow-xs transition-all whitespace-nowrap">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload Photo</span>
                          <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                        </label>
                      </div>
                    ) : (
                      <div className="p-2 bg-white border border-indigo-200 rounded-lg text-[11px] text-indigo-900">
                        <p className="font-bold">Live Camera Active</p>
                        <p className="text-indigo-700 mt-0.5">
                          Position in frame and click <strong>Snap</strong>.
                        </p>
                      </div>
                    )}
                    <p className="text-[10px] text-amber-800/80">
                      Used on ID cards, council directory &amp; website leadership.
                    </p>
                  </div>
                </div>
              </div>

              {/* Identity & Role Section */}
              <div className="bg-indigo-50/55 p-2.5 rounded-xl border border-indigo-200/75 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wide text-indigo-900 mb-0.5">Full Name &amp; Title *</label>
                  <input
                    type="text"
                    required
                    value={formData.name || ''}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                    placeholder="e.g. MUBARAK HUSSAIN"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wide text-indigo-900 mb-0.5">Official Designation *</label>
                  <input
                    list="admin-designations"
                    type="text"
                    required
                    value={formData.designation || ''}
                    onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                    placeholder="e.g. Principal & Director"
                  />
                  <datalist id="admin-designations">
                    {PRESET_DESIGNATIONS.map((desig) => (
                      <option key={desig} value={desig} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wide text-indigo-900 mb-0.5">Qualifications</label>
                  <input
                    type="text"
                    value={formData.qualification || ''}
                    onChange={(e) => setFormData({ ...formData, qualification: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                    placeholder="M.A., M.Ed., Ph.D."
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wide text-indigo-900 mb-0.5">Status</label>
                  <select
                    value={formData.status || 'Active'}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                    className="w-full px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                  >
                    <option value="Active">Active</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              {/* Contact & Office Section */}
              <div className="bg-sky-50/55 p-2.5 rounded-xl border border-sky-200/75 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wide text-sky-900 mb-0.5">Phone Number *</label>
                  <input
                    type="text"
                    required
                    value={formData.phone || ''}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-sky-200 rounded-lg text-xs font-mono font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
                    placeholder="+91 94350-XXXXX"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wide text-sky-900 mb-0.5">Official Email</label>
                  <input
                    type="email"
                    value={formData.email || ''}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-sky-200 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
                    placeholder="principal@bjvn.edu"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wide text-sky-900 mb-0.5">Office Location</label>
                  <input
                    type="text"
                    value={formData.officeLocation || ''}
                    onChange={(e) => setFormData({ ...formData, officeLocation: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-sky-200 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
                    placeholder="Admin Block - Room 101"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wide text-sky-900 mb-0.5">Office Hours</label>
                  <input
                    type="text"
                    value={formData.officeHours || ''}
                    onChange={(e) => setFormData({ ...formData, officeHours: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-sky-200 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
                    placeholder="08:30 AM - 03:00 PM"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-extrabold uppercase tracking-wide text-sky-900 mb-0.5">Key Responsibilities</label>
                  <textarea
                    rows={2}
                    value={formData.responsibilities || ''}
                    onChange={(e) => setFormData({ ...formData, responsibilities: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-sky-200 rounded-lg text-xs text-slate-800 outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
                    placeholder="Institutional administration, curriculum oversight, examination governance..."
                  />
                </div>
              </div>

              {/* Authorized Signatory Toggle */}
              <div className="bg-emerald-50/80 px-3 py-2 rounded-xl border border-emerald-200 flex items-center gap-2">
                <input
                  type="checkbox"
                  id="signatory-check"
                  checked={formData.isPrimarySignatory || false}
                  onChange={(e) => setFormData({ ...formData, isPrimarySignatory: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-emerald-300 cursor-pointer"
                />
                <label htmlFor="signatory-check" className="text-xs font-bold text-emerald-900 cursor-pointer">
                  Authorized Signatory for ID Cards &amp; Official Documents
                </label>
              </div>

              {/* Colorized Modal Footer */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-1.5 rounded-lg border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-lg text-xs font-extrabold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'Saving...' : editingAdmin ? 'Save Changes' : 'Add Administrator'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
}
