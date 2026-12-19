import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Search, 
  Plus, 
  Filter, 
  Briefcase, 
  Shield, 
  Phone, 
  Mail, 
  Clock, 
  MapPin, 
  Calendar, 
  Edit2, 
  Trash2, 
  X, 
  Download, 
  Printer, 
  UserCheck, 
  Camera, 
  Upload, 
  Sparkles, 
  Users, 
  CheckCircle2, 
  AlertCircle, 
  Wrench, 
  DollarSign,
  RefreshCcw,
  LayoutGrid,
  List
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '@/firebase';
import { collection, onSnapshot, doc, setDoc, deleteDoc } from 'firebase/firestore';
import { useAuth } from '@/context/AuthContext';
import { useConfirm } from '@/context/ConfirmationContext';
import { useSchool } from '@/context/SchoolContext';
import { cn, compressImage, safeSaveRosterCache } from '@/lib/utils';

export interface OtherStaffMember {
  id: string;
  name: string;
  role: string; // Guard, Accountant, Clerk, Receptionist, Sweeper, Technician, Caretaker, etc.
  department: string; // Security, Accounts, Admin Office, Facilities, IT & Maintenance
  gender: 'Male' | 'Female' | 'Other';
  phone: string;
  email?: string;
  shift: string; // Day Shift, Morning Shift, Night Shift, Full Time
  salary?: string;
  joiningDate: string;
  aadhaar?: string;
  address?: string;
  status: 'Active' | 'On Leave' | 'Inactive';
  avatar?: string;
  emergencyContact?: string;
}

export const DEFAULT_STAFF_LIST: OtherStaffMember[] = [
  {
    id: 'STF-GRD-01',
    name: 'RAMESHWAR BORA',
    role: 'Security Guard',
    department: 'Security',
    gender: 'Male',
    phone: '+91 94351-88201',
    shift: 'Day Shift (07:00 AM - 03:00 PM)',
    salary: '₹14,500 / month',
    joiningDate: '12/03/2021',
    aadhaar: '4589 1204 8831',
    address: 'Bhogamur Village, Ward 4',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Rameshwar'
  },
  {
    id: 'STF-GRD-02',
    name: 'BIREN SAIKIA',
    role: 'Security Guard',
    department: 'Security',
    gender: 'Male',
    phone: '+91 94351-88202',
    shift: 'Night Guard (03:00 PM - 11:00 PM)',
    salary: '₹15,000 / month',
    joiningDate: '15/08/2022',
    aadhaar: '9812 4321 0092',
    address: 'Near Station Road, Sonitpur',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Biren'
  },
  {
    id: 'STF-ACC-01',
    name: 'DEEPJYOTI KALITA',
    role: 'Accountant',
    department: 'Accounts & Finance',
    gender: 'Male',
    phone: '+91 98640-12903',
    email: 'accounts@bjvn.edu',
    shift: 'Standard Hours (08:30 AM - 04:00 PM)',
    salary: '₹28,000 / month',
    joiningDate: '01/06/2019',
    aadhaar: '7721 9912 3456',
    address: 'Main Town, Tezpur',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Deepjyoti'
  },
  {
    id: 'STF-CLK-01',
    name: 'MINAKSHI DEVI',
    role: 'Head Clerk',
    department: 'Admin Office',
    gender: 'Female',
    phone: '+91 97060-44102',
    email: 'clerk@bjvn.edu',
    shift: 'Standard Hours (08:00 AM - 03:30 PM)',
    salary: '₹22,500 / month',
    joiningDate: '10/01/2020',
    aadhaar: '3310 8821 7741',
    address: 'Bhogamur South, Block B',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Minakshi'
  },
  {
    id: 'STF-REC-01',
    name: 'PRIYANKA BHARALI',
    role: 'Receptionist',
    department: 'Admin Office',
    gender: 'Female',
    phone: '+91 98540-77190',
    email: 'reception@bjvn.edu',
    shift: 'School Front Desk (08:00 AM - 03:00 PM)',
    salary: '₹18,000 / month',
    joiningDate: '05/04/2023',
    aadhaar: '5561 2290 1148',
    address: 'College Road, Ward 2',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Priyanka'
  },
  {
    id: 'STF-TEC-01',
    name: 'ANUPAM CHOUDHURY',
    role: 'Lab & IT Technician',
    department: 'IT & Maintenance',
    gender: 'Male',
    phone: '+91 91270-33821',
    email: 'techsupport@bjvn.edu',
    shift: 'Standard Hours (08:00 AM - 04:00 PM)',
    salary: '₹24,000 / month',
    joiningDate: '18/11/2021',
    aadhaar: '8834 5512 6601',
    address: 'Bhogamur North',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Anupam'
  },
  {
    id: 'STF-CTK-01',
    name: 'BHABESH HAZARIKA',
    role: 'Caretaker',
    department: 'Facilities',
    gender: 'Male',
    phone: '+91 94350-99431',
    shift: 'Full Day Care (07:30 AM - 04:30 PM)',
    salary: '₹16,500 / month',
    joiningDate: '01/02/2018',
    aadhaar: '1290 8844 7712',
    address: 'Campus Staff Quarters, Bhogamur',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Bhabesh'
  },
  {
    id: 'STF-SWP-01',
    name: 'LAKHI DAS',
    role: 'Sweeper / Cleaning Staff',
    department: 'Facilities',
    gender: 'Female',
    phone: '+91 96130-55201',
    shift: 'Morning & Afternoon Clean (06:30 AM - 02:30 PM)',
    salary: '₹12,000 / month',
    joiningDate: '10/05/2022',
    aadhaar: '6612 4490 8823',
    address: 'Village Colony, Bhogamur',
    status: 'Active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Lakhi'
  }
];

const PRESET_ROLES = [
  'Security Guard',
  'Accountant',
  'Head Clerk',
  'Junior Clerk',
  'Receptionist',
  'Sweeper / Cleaning Staff',
  'Lab & IT Technician',
  'Caretaker',
  'Bus Driver / Transport',
  'Peon / Office Attendant',
  'Cook / Canteen Staff',
  'Librarian Assistant',
  'Electrician / Plumber'
];

const PRESET_DEPARTMENTS = [
  'Security',
  'Accounts & Finance',
  'Admin Office',
  'Facilities',
  'IT & Maintenance',
  'Transport',
  'Library & Labs'
];

export default function OtherStaff() {
  const { user } = useAuth();
  const { confirm } = useConfirm();
  const { moveToTrash } = useSchool();
  const [staffList, setStaffList] = useState<OtherStaffMember[]>(() => {
    try {
      const local = localStorage.getItem('school_other_staff_v1');
      if (local) return JSON.parse(local);
    } catch (e) {}
    return DEFAULT_STAFF_LIST;
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('All');
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>(() => {
    try {
      return localStorage.getItem('other_staff_view_mode') === 'cards' ? 'cards' : 'table';
    } catch {
      return 'table';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('other_staff_view_mode', viewMode);
    } catch {
      // ignore storage errors
    }
  }, [viewMode]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<OtherStaffMember | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form State
  const [formData, setFormData] = useState<Partial<OtherStaffMember>>({
    name: '',
    role: 'Security Guard',
    department: 'Security',
    gender: 'Male',
    phone: '',
    email: '',
    shift: 'Day Shift (07:00 AM - 03:00 PM)',
    salary: '',
    joiningDate: new Date().toLocaleDateString('en-GB'),
    aadhaar: '',
    address: '',
    status: 'Active',
    avatar: ''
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
    } catch {
      setIsCameraActive(false);
      setErrorMsg('Camera access denied or unavailable. Please allow camera permissions.');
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

  // Sync with Firestore
  useEffect(() => {
    let unsub = () => {};
    if (user) {
      unsub = onSnapshot(collection(db, 'other_staff'), (snapshot) => {
        if (!snapshot.empty) {
          const list: OtherStaffMember[] = [];
          snapshot.forEach((docSnap) => {
            list.push({ id: docSnap.id, ...(docSnap.data() as any) });
          });
          setStaffList(list);
          safeSaveRosterCache('school_other_staff_v1', list);
        } else {
          // If firestore empty, seed defaults
          DEFAULT_STAFF_LIST.forEach((item) => {
            setDoc(doc(db, 'other_staff', item.id), item).catch(() => {});
          });
          setStaffList(DEFAULT_STAFF_LIST);
          safeSaveRosterCache('school_other_staff_v1', DEFAULT_STAFF_LIST);
        }
      }, () => {
        // Silent fallback to local cached staff list
      });
    }
    return () => unsub();
  }, [user]);

  // Save to local storage when state changes
  const updateStaffState = (updated: OtherStaffMember[]) => {
    setStaffList(updated);
    safeSaveRosterCache('school_other_staff_v1', updated);
  };

  const handleOpenAdd = () => {
    stopCamera();
    setEditingStaff(null);
    const newId = `STF-${Date.now().toString().slice(-4)}`;
    setFormData({
      id: newId,
      name: '',
      role: 'Security Guard',
      department: 'Security',
      gender: 'Male',
      phone: '',
      email: '',
      shift: 'Day Shift (07:00 AM - 03:00 PM)',
      salary: '',
      joiningDate: new Date().toLocaleDateString('en-GB'),
      aadhaar: '',
      address: '',
      status: 'Active',
      avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${newId}`
    });
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (staff: OtherStaffMember) => {
    stopCamera();
    setEditingStaff(staff);
    setFormData(staff);
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const handleDeleteStaff = async (id: string, name: string) => {
    const isConfirmed = await confirm({
      title: 'Move Staff Member to Trash',
      message: `Are you sure you want to move "${name}" to Trash? You can restore them anytime from the Trash section.`,
      confirmLabel: 'Move to Trash',
      variant: 'danger'
    });

    if (isConfirmed) {
      const target = staffList.find((s) => s.id === id);
      if (target) {
        await moveToTrash({
          entityType: 'other_staff',
          originalId: target.id,
          title: target.name || target.id,
          subtitle: `${target.role || 'Staff'}${target.department ? ` · ${target.department}` : ''}`,
          payload: target
        });
      }
      const next = staffList.filter((s) => s.id !== id);
      updateStaffState(next);
      try {
        await deleteDoc(doc(db, 'other_staff', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `other_staff/${id}`);
      }
    }
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name?.trim()) {
      setErrorMsg('Staff name is required.');
      return;
    }
    if (!formData.phone?.trim()) {
      setErrorMsg('Phone number is required.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);

    try {
      const staffId = editingStaff ? editingStaff.id : (formData.id || `STF-${Date.now().toString().slice(-4)}`);
      const payload: OtherStaffMember = {
        id: staffId,
        name: formData.name.trim().toUpperCase(),
        role: formData.role || 'General Staff',
        department: formData.department || 'Facilities',
        gender: formData.gender || 'Male',
        phone: formData.phone.trim(),
        email: formData.email?.trim() || '',
        shift: formData.shift || 'Standard Shift',
        salary: formData.salary || '',
        joiningDate: formData.joiningDate || new Date().toLocaleDateString('en-GB'),
        aadhaar: formData.aadhaar || '',
        address: formData.address || '',
        status: formData.status || 'Active',
        avatar: formData.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${staffId}`
      };

      if (editingStaff) {
        const next = staffList.map((s) => (s.id === staffId ? payload : s));
        updateStaffState(next);
      } else {
        const next = [payload, ...staffList];
        updateStaffState(next);
      }

      await setDoc(doc(db, 'other_staff', staffId), payload);
      stopCamera();
      setIsModalOpen(false);
    } catch (err) {
      console.error('Error saving staff:', err);
      setErrorMsg('Failed to save staff record. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressed = await compressImage(file, 400, 400, 0.8);
        setFormData((prev) => ({ ...prev, avatar: compressed }));
      } catch (err) {
        console.error('Failed to compress image:', err);
      }
    }
  };

  // Filtered List
  const filteredStaff = useMemo(() => {
    return staffList.filter((staff) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        staff.name.toLowerCase().includes(q) ||
        staff.id.toLowerCase().includes(q) ||
        staff.role.toLowerCase().includes(q) ||
        staff.phone.includes(q) ||
        (staff.department && staff.department.toLowerCase().includes(q));

      const matchesRole =
        roleFilter === 'All' ||
        (roleFilter === 'Guards' && staff.role.toLowerCase().includes('guard')) ||
        (roleFilter === 'Accountant' && staff.role.toLowerCase().includes('accountant')) ||
        (roleFilter === 'Clerks' && staff.role.toLowerCase().includes('clerk')) ||
        (roleFilter === 'Receptionist' && staff.role.toLowerCase().includes('receptionist')) ||
        (roleFilter === 'Sweepers' && staff.role.toLowerCase().includes('sweeper')) ||
        (roleFilter === 'Technicians' && staff.role.toLowerCase().includes('technician')) ||
        (roleFilter === 'Caretakers' && staff.role.toLowerCase().includes('caretaker')) ||
        staff.role.toLowerCase() === roleFilter.toLowerCase();

      const matchesDept = departmentFilter === 'All' || staff.department === departmentFilter;
      const matchesStatus = statusFilter === 'All' || staff.status === statusFilter;

      return matchesSearch && matchesRole && matchesDept && matchesStatus;
    });
  }, [staffList, searchQuery, roleFilter, departmentFilter, statusFilter]);

  // Export CSV
  const handleExportCSV = () => {
    const headers = 'Staff ID,Name,Role/Designation,Department,Gender,Phone,Shift,Salary,Joining Date,Status,Address\n';
    const rows = filteredStaff.map((s) =>
      `"${s.id}","${s.name}","${s.role}","${s.department}","${s.gender}","${s.phone}","${s.shift}","${s.salary || ''}","${s.joiningDate}","${s.status}","${s.address || ''}"`
    );
    const blob = new Blob([headers + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Other_Staff_Directory_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Print Roster
  const handlePrint = () => {
    window.print();
  };

  const activeCount = staffList.filter((s) => s.status === 'Active').length;
  const guardCount = staffList.filter((s) => (s.role || '').toLowerCase().includes('guard')).length;
  const facilitiesCount = staffList.filter(
    (s) => s.department === 'Facilities' || (s.department || '').includes('IT')
  ).length;

  const ROLE_FILTERS = [
    { label: 'All', key: 'All', active: 'from-slate-800 to-slate-900', inactive: 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200' },
    { label: 'Guards', key: 'Guards', active: 'from-blue-600 to-indigo-600', inactive: 'bg-blue-50 text-blue-700 hover:bg-blue-100 border-blue-200' },
    { label: 'Accountant', key: 'Accountant', active: 'from-emerald-600 to-teal-600', inactive: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200' },
    { label: 'Clerks', key: 'Clerks', active: 'from-cyan-600 to-sky-600', inactive: 'bg-cyan-50 text-cyan-700 hover:bg-cyan-100 border-cyan-200' },
    { label: 'Receptionist', key: 'Receptionist', active: 'from-pink-600 to-rose-600', inactive: 'bg-pink-50 text-pink-700 hover:bg-pink-100 border-pink-200' },
    { label: 'Sweepers', key: 'Sweepers', active: 'from-amber-500 to-orange-600', inactive: 'bg-amber-50 text-amber-800 hover:bg-amber-100 border-amber-200' },
    { label: 'Technicians', key: 'Technicians', active: 'from-violet-600 to-purple-600', inactive: 'bg-violet-50 text-violet-700 hover:bg-violet-100 border-violet-200' },
    { label: 'Caretakers', key: 'Caretakers', active: 'from-teal-600 to-emerald-600', inactive: 'bg-teal-50 text-teal-700 hover:bg-teal-100 border-teal-200' }
  ];

  const getRoleColorClass = (role: string) => {
    const r = (role || '').toLowerCase();
    if (r.includes('guard')) return 'text-blue-700';
    if (r.includes('accountant')) return 'text-emerald-700';
    if (r.includes('clerk')) return 'text-cyan-700';
    if (r.includes('receptionist')) return 'text-rose-700';
    if (r.includes('technician')) return 'text-violet-700';
    if (r.includes('caretaker')) return 'text-teal-700';
    return 'text-amber-700';
  };

  return (
    <div className="space-y-2.5 sm:space-y-3 animate-fade-in">
      
      {/* Ultra-Compact Colorized Header Bar */}
      <div className="relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 text-white px-3.5 py-2.5 rounded-2xl border border-indigo-400/30 shadow-sm print:hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-amber-400 via-orange-500 to-cyan-400" />
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-xs shrink-0">
            <Briefcase className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold tracking-tight truncate leading-tight">
              Other Staff
            </h1>
            <p className="text-[11px] text-indigo-200/85 tabular-nums truncate">
              Non-Teaching &amp; Support · {staffList.length} Total · {activeCount} Active
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleExportCSV}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer whitespace-nowrap"
            title="Download CSV Spreadsheet"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>CSV</span>
          </button>
          
          <button
            type="button"
            onClick={handlePrint}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-sky-600 to-cyan-600 hover:from-sky-700 hover:to-cyan-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer whitespace-nowrap"
            title="Print Staff Directory"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span>Print</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Add Staff</span>
          </button>
        </div>
      </div>

      {/* Compact Colorized Interactive KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 print:hidden">
        <button
          type="button"
          onClick={() => {
            setRoleFilter('All');
            setDepartmentFilter('All');
            setStatusFilter('All');
          }}
          className="text-left bg-gradient-to-br from-amber-500 via-orange-500 to-orange-600 hover:brightness-105 text-white px-3 py-2 rounded-xl shadow-xs flex items-center justify-between gap-2 transition-all cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-[10px] font-bold text-amber-50 tracking-wide truncate">Total Staff</p>
            <p className="text-lg font-extrabold tabular-nums leading-tight">{staffList.length}</p>
          </div>
          <Users className="w-5 h-5 text-white/80 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'Active' ? 'All' : 'Active')}
          className="text-left bg-gradient-to-br from-emerald-500 via-teal-600 to-cyan-700 hover:brightness-105 text-white px-3 py-2 rounded-xl shadow-xs flex items-center justify-between gap-2 transition-all cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-[10px] font-bold text-emerald-50 tracking-wide truncate">Active</p>
            <p className="text-lg font-extrabold tabular-nums leading-tight">{activeCount}</p>
          </div>
          <CheckCircle2 className="w-5 h-5 text-white/80 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => setRoleFilter(roleFilter === 'Guards' ? 'All' : 'Guards')}
          className="text-left bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-700 hover:brightness-105 text-white px-3 py-2 rounded-xl shadow-xs flex items-center justify-between gap-2 transition-all cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-[10px] font-bold text-blue-50 tracking-wide truncate">Security Guards</p>
            <p className="text-lg font-extrabold tabular-nums leading-tight">{guardCount}</p>
          </div>
          <Shield className="w-5 h-5 text-white/80 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => setDepartmentFilter(departmentFilter === 'Facilities' ? 'All' : 'Facilities')}
          className="text-left bg-gradient-to-br from-purple-600 via-fuchsia-600 to-pink-600 hover:brightness-105 text-white px-3 py-2 rounded-xl shadow-xs flex items-center justify-between gap-2 transition-all cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-[10px] font-bold text-purple-50 tracking-wide truncate">Facilities &amp; Tech</p>
            <p className="text-lg font-extrabold tabular-nums leading-tight">{facilitiesCount}</p>
          </div>
          <Wrench className="w-5 h-5 text-white/80 shrink-0" />
        </button>
      </div>

      {/* Ultra-Compact Search, Filter & View Mode Toolbar */}
      <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-xs space-y-2 print:hidden">
        <div className="flex flex-col md:flex-row gap-2 items-stretch md:items-center justify-between">
          <div className="relative flex-1 md:max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search name, ID, role, phone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[34px] pl-8 pr-3 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 text-slate-800"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="min-h-[34px] px-2.5 py-1 bg-indigo-50/50 border border-indigo-200 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
            >
              <option value="All">All Depts</option>
              {PRESET_DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[34px] px-2.5 py-1 bg-emerald-50/50 border border-emerald-200 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
            >
              <option value="All">All Status</option>
              <option value="Active">Active</option>
              <option value="On Leave">On Leave</option>
              <option value="Inactive">Inactive</option>
            </select>

            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={cn(
                  "min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap",
                  viewMode === 'table'
                    ? "bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <List className="w-3.5 h-3.5" />
                <span>Table</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={cn(
                  "min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap",
                  viewMode === 'cards'
                    ? "bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Cards</span>
              </button>
            </div>
          </div>
        </div>

        {/* Colorized Role Filter Buttons */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 scrollbar-none">
          {ROLE_FILTERS.map((item) => {
            const isActive = roleFilter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setRoleFilter(item.key)}
                className={cn(
                  "px-2.5 py-1 rounded-lg font-bold whitespace-nowrap transition-all cursor-pointer text-[11px] border shrink-0",
                  isActive
                    ? cn("bg-gradient-to-r text-white border-transparent shadow-2xs", item.active)
                    : item.inactive
                )}
              >
                {item.label}
              </button>
            );
          })}
          {(searchQuery || roleFilter !== 'All' || departmentFilter !== 'All' || statusFilter !== 'All') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setRoleFilter('All');
                setDepartmentFilter('All');
                setStatusFilter('All');
              }}
              className="px-2.5 py-1 rounded-lg font-bold whitespace-nowrap cursor-pointer text-[11px] bg-rose-500 hover:bg-rose-600 text-white shrink-0 ml-auto"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Staff Content */}
      {filteredStaff.length === 0 ? (
        <div className="bg-white rounded-xl p-10 text-center border border-dashed border-slate-300">
          <Briefcase className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <h3 className="text-sm font-bold text-slate-700">No staff members found</h3>
          <p className="text-xs text-slate-500 mt-0.5">Try adjusting your search or filter.</p>
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto p-1">
            <table className="w-full text-left text-xs whitespace-nowrap border-collapse border border-slate-300 [&_th]:border [&_th]:border-indigo-300/50 [&_td]:border [&_td]:border-slate-300">
              <thead className="bg-gradient-to-r from-indigo-700 via-violet-700 to-cyan-700 text-white">
                <tr>
                  <th className="px-2.5 py-2 font-bold">ID</th>
                  <th className="px-2.5 py-2 font-bold">Staff Name</th>
                  <th className="px-2.5 py-2 font-bold">Role</th>
                  <th className="px-2.5 py-2 font-bold">Department</th>
                  <th className="px-2.5 py-2 font-bold">Phone</th>
                  <th className="px-2.5 py-2 font-bold">Shift</th>
                  <th className="px-2.5 py-2 font-bold">Salary</th>
                  <th className="px-2.5 py-2 font-bold">Joined</th>
                  <th className="px-2.5 py-2 font-bold">Status</th>
                  <th className="px-2.5 py-2 font-bold text-right print:hidden">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white">
                {filteredStaff.map((staff) => (
                  <tr
                    key={staff.id}
                    className={cn(
                      "transition-colors",
                      staff.status === 'On Leave'
                        ? "bg-amber-50/40 hover:bg-amber-50/80"
                        : staff.status === 'Inactive'
                        ? "bg-slate-100/70 hover:bg-slate-100"
                        : "odd:bg-white even:bg-indigo-50/20 hover:bg-cyan-50/45"
                    )}
                  >
                    <td className="px-2.5 py-1.5 font-mono tabular-nums font-bold text-slate-700">
                      {staff.id}
                    </td>
                    <td className="px-2.5 py-1.5">
                      <div className="flex items-center gap-2">
                        <img
                          src={staff.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${staff.id}`}
                          alt={staff.name || 'Staff'}
                          referrerPolicy="no-referrer"
                          className="w-7 h-7 rounded-md object-cover border border-slate-200 bg-white shrink-0"
                        />
                        <span className="font-bold text-slate-900">{staff.name || ''}</span>
                      </div>
                    </td>
                    <td className={cn("px-2.5 py-1.5 font-bold", getRoleColorClass(staff.role))}>
                      {staff.role || ''}
                    </td>
                    <td className="px-2.5 py-1.5 text-slate-700 font-medium">
                      {staff.department || ''}
                    </td>
                    <td className="px-2.5 py-1.5 font-mono tabular-nums text-slate-800">
                      {staff.phone || '-'}
                    </td>
                    <td className="px-2.5 py-1.5 text-slate-600 max-w-[180px] truncate" title={staff.shift || ''}>
                      {staff.shift || '-'}
                    </td>
                    <td className="px-2.5 py-1.5 font-semibold tabular-nums text-emerald-700">
                      {staff.salary || '-'}
                    </td>
                    <td className="px-2.5 py-1.5 tabular-nums text-slate-600">
                      {staff.joiningDate || '-'}
                    </td>
                    <td className="px-2.5 py-1.5">
                      <span className={cn(
                        "text-[11px] font-bold",
                        staff.status === 'Active'
                          ? "text-emerald-700"
                          : staff.status === 'On Leave'
                          ? "text-amber-700"
                          : "text-slate-500"
                      )}>
                        {staff.status}
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5 text-right print:hidden">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(staff)}
                          className="p-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md transition-colors cursor-pointer"
                          title="Edit Staff Member"
                        >
                          <Edit2 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStaff(staff.id, staff.name)}
                          className="p-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-md transition-colors cursor-pointer"
                          title="Delete Staff"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
          {filteredStaff.map((staff) => (
            <div
              key={staff.id}
              className="bg-white rounded-xl border border-slate-200 hover:border-indigo-300 transition-colors p-3 flex flex-col gap-2 shadow-2xs"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <img
                  src={staff.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${staff.id}`}
                  alt={staff.name || 'Staff'}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-lg object-cover border border-slate-200 bg-slate-50 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <h4 className="text-xs font-extrabold text-slate-900 leading-tight truncate">
                    {staff.name || ''}
                  </h4>
                  <p className={cn("text-[11px] font-bold truncate mt-0.5", getRoleColorClass(staff.role))}>
                    {staff.role || ''}
                  </p>
                  <p className="text-[10px] text-slate-500 truncate tabular-nums">
                    {staff.id} · {staff.department || ''}
                  </p>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-2 space-y-1 text-[11px] text-slate-600">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-slate-500 shrink-0">
                    <Phone className="w-3 h-3" /> Phone
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-800 truncate">{staff.phone || '-'}</span>
                </div>
                {staff.salary && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-slate-500 shrink-0">
                      <DollarSign className="w-3 h-3" /> Salary
                    </span>
                    <span className="font-bold tabular-nums text-emerald-700 truncate">{staff.salary}</span>
                  </div>
                )}
                {staff.shift && (
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-500 truncate" title={staff.shift}>
                    <Clock className="w-3 h-3 shrink-0" />
                    <span className="truncate">{staff.shift}</span>
                  </div>
                )}
              </div>

              <div className="border-t border-slate-100 pt-2 flex items-center justify-between gap-2">
                <span className={cn(
                  "text-[10px] font-bold",
                  staff.status === 'Active'
                    ? "text-emerald-700"
                    : staff.status === 'On Leave'
                    ? "text-amber-700"
                    : "text-slate-500"
                )}>
                  {staff.status} · {staff.gender}
                </span>
                <div className="flex items-center gap-1 print:hidden">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(staff)}
                    className="p-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md transition-colors cursor-pointer"
                    title="Edit Staff Member"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteStaff(staff.id, staff.name)}
                    className="p-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-md transition-colors cursor-pointer"
                    title="Delete Staff"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150 print:hidden">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
            
            {/* Modal Header */}
            <div className="px-4 py-3 border-b border-indigo-800/30 flex items-center justify-between bg-gradient-to-r from-slate-900 via-indigo-950 to-violet-950 text-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-xs shrink-0">
                  <Briefcase className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold truncate">
                    {editingStaff ? 'Edit Staff Member' : 'Add Non-Teaching Staff'}
                  </h3>
                  <p className="text-[11px] text-indigo-200/80 truncate">
                    Guard, Accountant, Clerk, Receptionist, Technician, etc.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 rounded-lg bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form Body */}
            <form onSubmit={handleSaveStaff} className="flex-1 overflow-y-auto p-6 space-y-4">
              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Photo Upload & Direct Camera Capture */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between mb-2.5">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-amber-600" />
                    <span>Staff Member Photo (Direct Camera / Upload)</span>
                  </label>
                  {isCameraActive && (
                    <div className="flex items-center gap-1.5">
                      <button 
                        type="button" 
                        onClick={toggleCamera} 
                        className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer" 
                        title="Switch Front/Back Camera"
                      >
                        <RefreshCcw className="w-3 h-3 text-amber-600" /> Switch Lens
                      </button>
                      <button 
                        type="button" 
                        onClick={stopCamera} 
                        className="p-1 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg transition-colors cursor-pointer" 
                        title="Close Camera"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-4">
                  {/* Photo / Live Camera Viewport */}
                  <div className="relative w-32 h-36 rounded-2xl border-2 border-dashed border-slate-300 bg-white overflow-hidden shadow-inner shrink-0 flex items-center justify-center">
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
                          className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white px-3 py-1 rounded-full text-[11px] font-bold shadow-lg z-20 transition-transform active:scale-95 flex items-center gap-1 cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5" /> Snap
                        </button>
                      </>
                    ) : (
                      <>
                        <img
                          src={formData.avatar || 'https://api.dicebear.com/7.x/avataaars/svg?seed=new'}
                          alt="Staff Preview"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        {formData.avatar && (
                          <div className="absolute top-1.5 right-1.5 bg-emerald-500 text-white rounded-full p-0.5 shadow-xs">
                            <CheckCircle2 className="w-3 h-3" />
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* Actions & Buttons */}
                  <div className="flex-1 space-y-2 text-center sm:text-left w-full">
                    {!isCameraActive ? (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => startCamera()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white rounded-lg text-xs font-bold shadow-xs transition-all cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Camera Capture</span>
                        </button>

                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-sky-600 to-cyan-600 hover:from-sky-700 hover:to-cyan-700 text-white rounded-lg text-xs font-bold cursor-pointer shadow-xs transition-colors">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload Photo</span>
                          <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                        </label>
                      </div>
                    ) : (
                      <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                        <p className="font-bold">Live Camera Active</p>
                        <p className="text-[11px] text-amber-700 mt-0.5">
                          Position staff member in frame and click <strong>Snap</strong>.
                        </p>
                      </div>
                    )}
                    <p className="text-[11px] text-slate-400">
                      Webcam capture or passport photo for ID cards &amp; registers.
                    </p>
                  </div>
                </div>
              </div>

              {/* Name & ID */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.name || ''}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="e.g. RAMESHWAR BORA"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Staff ID</label>
                  <input
                    type="text"
                    value={formData.id || ''}
                    onChange={(e) => setFormData({ ...formData, id: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="STF-001"
                  />
                </div>
              </div>

              {/* Role & Department */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Designation / Role *</label>
                  <input
                    list="role-list"
                    type="text"
                    required
                    value={formData.role || ''}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="e.g. Security Guard, Accountant, Sweeper"
                  />
                  <datalist id="role-list">
                    {PRESET_ROLES.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Department</label>
                  <select
                    value={formData.department || 'Facilities'}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    {PRESET_DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>{dept}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Phone & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number *</label>
                  <input
                    type="text"
                    required
                    value={formData.phone || ''}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="+91 94351-XXXXX"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Email Address</label>
                  <input
                    type="email"
                    value={formData.email || ''}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="staff@school.edu"
                  />
                </div>
              </div>

              {/* Shift & Salary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Duty Shift / Hours</label>
                  <input
                    type="text"
                    value={formData.shift || ''}
                    onChange={(e) => setFormData({ ...formData, shift: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="e.g. Day Shift (07:00 AM - 03:00 PM)"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Salary / Compensation</label>
                  <input
                    type="text"
                    value={formData.salary || ''}
                    onChange={(e) => setFormData({ ...formData, salary: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="e.g. ₹15,000 / month"
                  />
                </div>
              </div>

              {/* Status, Gender, Joining Date */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Gender</label>
                  <select
                    value={formData.gender || 'Male'}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
                  <select
                    value={formData.status || 'Active'}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="Active">Active</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Joining Date</label>
                  <input
                    type="text"
                    value={formData.joiningDate || ''}
                    onChange={(e) => setFormData({ ...formData, joiningDate: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="DD/MM/YYYY"
                  />
                </div>
              </div>

              {/* Aadhaar & Address */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Residential Address</label>
                <input
                  type="text"
                  value={formData.address || ''}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:ring-2 focus:ring-amber-500"
                  placeholder="Village / Town, District, Ward Number"
                />
              </div>

              {/* Modal Footer */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-lg text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'Saving...' : editingStaff ? 'Save Changes' : 'Add Staff Member'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
}
