import { useState, useRef, useMemo, ChangeEvent, useEffect } from "react";
import {
  Users,
  FileDown,
  Printer,
  LayoutGrid,
  Palette,
  CheckCircle2,
  Search,
  Filter,
  PackageOpen,
  Briefcase,
  ShieldCheck,
  GraduationCap,
  CreditCard,
  RotateCcw,
  SlidersHorizontal,
  X
} from "lucide-react";
import { cn } from "@/lib/utils";
import * as htmlToImage from "html-to-image";
import jsPDF from "jspdf";
import JSZip from "jszip";
import { saveAs } from "file-saver";
import IdCardTemplate, {
  CardTheme,
  IdCardVisibleFields,
  DEFAULT_ID_CARD_FIELDS,
} from "@/components/id-card/IdCardTemplate";
import { useSchool } from "../../context/SchoolContext";
import { useWebsite } from "@/context/WebsiteContext";
import { db } from "@/firebase";
import { collection, onSnapshot } from "firebase/firestore";
import { OtherStaffMember, DEFAULT_STAFF_LIST } from "./OtherStaff";
import { AdministratorMember, DEFAULT_ADMINISTRATORS } from "./Administrators";

export type IdCardTargetGroup =
  | "students"
  | "teachers"
  | "other-staff"
  | "administrators"
  | "all-staff"
  | "staff";

export default function IdCardGenerator() {
  const { students: contextStudents, teachers: contextTeachers } = useSchool();
  const { settings } = useWebsite();

  const [targetGroup, setTargetGroup] = useState<IdCardTargetGroup>("students");
  const [theme, setTheme] = useState<CardTheme>("blue");
  const [activeTab, setActiveTab] = useState<"select" | "preview" | "batch">(
    "select",
  );
  const [previewSide, setPreviewSide] = useState<"front" | "back">("front");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isBulkDownloading, setIsBulkDownloading] = useState(false);

  // Selection state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [searchTerm, setSearchTerm] = useState("");
  const [classFilter, setClassFilter] = useState("Nursery");
  const [roleOrDeptFilter, setRoleOrDeptFilter] = useState("All");

  // Selective ID card text field visibility (persisted)
  const [visibleFields, setVisibleFields] = useState<IdCardVisibleFields>(() => {
    try {
      const saved = localStorage.getItem("id_card_visible_fields_v1");
      if (saved) {
        return { ...DEFAULT_ID_CARD_FIELDS, ...JSON.parse(saved) };
      }
    } catch {
      // Fallback to defaults
    }
    return DEFAULT_ID_CARD_FIELDS;
  });

  useEffect(() => {
    try {
      localStorage.setItem("id_card_visible_fields_v1", JSON.stringify(visibleFields));
    } catch {
      // Ignore storage quota errors
    }
  }, [visibleFields]);

  const toggleField = (key: keyof IdCardVisibleFields) => {
    setVisibleFields((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const applyFieldPreset = (preset: "minimal" | "standard" | "all") => {
    if (preset === "minimal") {
      setVisibleFields({
        schoolAddress: false,
        logo: true,
        idNo: true,
        classOrRole: true,
        roll: false,
        dob: false,
        fatherName: false,
        motherName: false,
        mobile: true,
        address: false,
        cardTypeLabel: true,
        principalSign: true,
        sessionBar: true,
        backSchoolName: true,
        backQrIdBadge: true,
        backReturnInfo: false,
        backPhone: true,
      });
    } else if (preset === "standard") {
      setVisibleFields({
        ...DEFAULT_ID_CARD_FIELDS,
        motherName: false,
        roll: false,
      });
    } else {
      setVisibleFields({
        ...DEFAULT_ID_CARD_FIELDS,
        roll: true,
      });
    }
  };

  const FRONT_FIELD_OPTIONS: { key: keyof IdCardVisibleFields; label: string }[] = [
    { key: "schoolAddress", label: "School Addr" },
    { key: "logo", label: "Logo" },
    { key: "idNo", label: "ID No." },
    { key: "classOrRole", label: "Class / Role" },
    { key: "roll", label: "Roll No." },
    { key: "dob", label: "D.O.B" },
    { key: "fatherName", label: "Father Name" },
    { key: "motherName", label: "Mother Name" },
    { key: "mobile", label: "Mobile No" },
    { key: "address", label: "Address" },
    { key: "cardTypeLabel", label: "Card Label" },
    { key: "principalSign", label: "Principal Sign" },
    { key: "sessionBar", label: "Session Bar" },
  ];

  const BACK_FIELD_OPTIONS: { key: keyof IdCardVisibleFields; label: string }[] = [
    { key: "backSchoolName", label: "School Name" },
    { key: "backQrIdBadge", label: "QR ID Badge" },
    { key: "backReturnInfo", label: "Return Addr" },
    { key: "backPhone", label: "Phone No." },
  ];

  const enabledFieldCount = Object.values(visibleFields).filter(Boolean).length;
  const totalFieldCount = Object.keys(visibleFields).length;

  // Other staff & Administrators list with real-time Firestore sync & LocalStorage fallback
  const [otherStaffList, setOtherStaffList] = useState<OtherStaffMember[]>(() => {
    try {
      const local = localStorage.getItem('school_other_staff_v1');
      if (local) return JSON.parse(local);
    } catch (e) {}
    return DEFAULT_STAFF_LIST;
  });

  const [adminList, setAdminList] = useState<AdministratorMember[]>(() => {
    try {
      const local = localStorage.getItem('school_administrators_v1');
      if (local) return JSON.parse(local);
    } catch (e) {}
    return [];
  });

  useEffect(() => {
    const unsubStaff = onSnapshot(collection(db, 'other_staff'), (snapshot) => {
      if (!snapshot.empty) {
        const list: OtherStaffMember[] = [];
        snapshot.forEach((docSnap) => list.push({ id: docSnap.id, ...(docSnap.data() as any) }));
        setOtherStaffList(list);
      }
    }, () => {
      // Silent fallback to local cache
    });

    const unsubAdmins = onSnapshot(collection(db, 'administrators'), (snapshot) => {
      const list: AdministratorMember[] = [];
      snapshot.forEach((docSnap) => list.push({ id: docSnap.id, ...(docSnap.data() as any) }));
      setAdminList(list);
    }, () => {
      // Silent fallback to local cache
    });

    return () => {
      unsubStaff();
      unsubAdmins();
    };
  }, []);

  const printGridRef = useRef<HTMLDivElement>(null);

  // Standard classes list
  const classes = useMemo(() => {
    return [
      "Nursery",
      "LKG",
      "UKG",
      "Class 1",
      "Class 2",
      "Class 3",
      "Class 4",
      "Class 5",
      "Class 6",
      "Class 7",
      "Class 8",
      "Class 9",
      "Class 10",
      "Class 11",
      "Class 12",
    ];
  }, []);

  const allFilteredMembers = useMemo(() => {
    let list: any[] = [];
    if (targetGroup === "students") {
      list = contextStudents.map((s) => ({
        ...s,
        type: "student",
        photoUrl: s.photoUrl || s.avatar,
        photo: s.photoUrl || s.avatar,
        avatar: s.avatar || s.photoUrl,
      }));
    } else if (targetGroup === "teachers") {
      list = contextTeachers.map((t) => ({
        ...t,
        type: "teacher",
        photoUrl: t.avatar || (t as any).photoUrl,
        photo: t.avatar || (t as any).photoUrl,
        avatar: t.avatar || (t as any).photoUrl,
        designation: `${t.subject} Faculty`,
        dob: t.dob || "01-Jan-1980",
        phone: t.phone || "N/A",
      }));
    } else if (targetGroup === "other-staff" || targetGroup === "staff") {
      list = otherStaffList.map((st) => ({
        id: st.id,
        name: st.name,
        type: "other-staff",
        role: st.role,
        designation: st.role, // Designation instead of subject
        department: st.department,
        phone: st.phone || "N/A",
        photoUrl: st.avatar || (st as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(st.name)}`,
        photo: st.avatar || (st as any).photoUrl,
        avatar: st.avatar || (st as any).photoUrl,
        dob: "01-Jan-1985",
        address: st.address || "Bhogamur Village, Ward 4",
        status: st.status || "Active",
      }));
    } else if (targetGroup === "administrators") {
      list = adminList.map((adm) => ({
        id: adm.id,
        name: adm.name,
        type: "administrator",
        role: adm.designation,
        designation: adm.designation, // Designation instead of subject
        qualification: adm.qualification,
        phone: adm.phone || "N/A",
        photoUrl: adm.avatar || (adm as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(adm.name)}`,
        photo: adm.avatar || (adm as any).photoUrl,
        avatar: adm.avatar || (adm as any).photoUrl,
        dob: "01-Jan-1975",
        address: adm.officeLocation || "Administrative Wing",
        status: adm.status || "Active",
      }));
    } else if (targetGroup === "all-staff") {
      // Unified All Staff list combining Teachers, Other Staff, and Administrators
      const faculty = contextTeachers.map((t) => ({
        ...t,
        type: "teacher",
        staffCategory: "Teacher",
        photoUrl: t.avatar || (t as any).photoUrl,
        photo: t.avatar || (t as any).photoUrl,
        avatar: t.avatar || (t as any).photoUrl,
        designation: `${t.subject} Faculty`,
        dob: t.dob || "01-Jan-1980",
        phone: t.phone || "N/A",
      }));

      const others = otherStaffList.map((st) => ({
        id: st.id,
        name: st.name,
        type: "other-staff",
        staffCategory: "Other Staff",
        role: st.role,
        designation: st.role,
        department: st.department,
        phone: st.phone || "N/A",
        photoUrl: st.avatar || (st as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(st.name)}`,
        photo: st.avatar || (st as any).photoUrl,
        avatar: st.avatar || (st as any).photoUrl,
        dob: "01-Jan-1985",
        address: st.address || "Bhogamur Village, Ward 4",
        status: st.status || "Active",
      }));

      const leadership = adminList.map((adm) => ({
        id: adm.id,
        name: adm.name,
        type: "administrator",
        staffCategory: "Administrator",
        role: adm.designation,
        designation: adm.designation,
        qualification: adm.qualification,
        phone: adm.phone || "N/A",
        photoUrl: adm.avatar || (adm as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(adm.name)}`,
        photo: adm.avatar || (adm as any).photoUrl,
        avatar: adm.avatar || (adm as any).photoUrl,
        dob: "01-Jan-1975",
        address: adm.officeLocation || "Administrative Wing",
        status: adm.status || "Active",
      }));

      list = [...leadership, ...faculty, ...others];
    }

    return list.filter((m) => {
      const matchSearch =
        m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        m.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (m.designation && m.designation.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (m.subject && m.subject.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (m.role && m.role.toLowerCase().includes(searchTerm.toLowerCase()));

      const matchClass =
        targetGroup === "students" && classFilter
          ? (m.class || "").toLowerCase().replace(/\s+/g, "") ===
            classFilter.toLowerCase().replace(/\s+/g, "")
          : true;

      const matchRoleOrDept =
        (targetGroup === "other-staff" || targetGroup === "staff") && roleOrDeptFilter !== "All"
          ? (m.department === roleOrDeptFilter || m.designation === roleOrDeptFilter || m.role === roleOrDeptFilter)
          : true;

      return matchSearch && matchClass && matchRoleOrDept;
    });
  }, [
    contextStudents,
    contextTeachers,
    otherStaffList,
    adminList,
    targetGroup,
    searchTerm,
    classFilter,
    roleOrDeptFilter,
  ]);

  const selectedStudents = allFilteredMembers.filter((m) =>
    selectedIds.has(m.id),
  );

  // Reset selected ids when target group changes
  useEffect(() => {
    setSelectedIds(new Set());
    setSearchTerm("");
    setClassFilter("Nursery");
    setRoleOrDeptFilter("All");
  }, [targetGroup]);

  const handleSelectAll = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      const newSelected = new Set(selectedIds);
      allFilteredMembers.forEach((s) => newSelected.add(s.id));
      setSelectedIds(newSelected);
    } else {
      const newSelected = new Set(selectedIds);
      allFilteredMembers.forEach((s) => newSelected.delete(s.id));
      setSelectedIds(newSelected);
    }
  };

  const handleSelectOne = (id: string) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const downloadSinglePDF = async (studentId: string) => {
    const cardElement = document.getElementById(`card-front-${studentId}`);
    if (!cardElement) return;

    setIsGenerating(true);
    try {
      const imgData = await htmlToImage.toPng(cardElement, {
        pixelRatio: 4,
        style: { transform: "none" },
      });
      // CR80 PVC card size is ~54mm x 86mm
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: [54, 86],
      });
      pdf.addImage(imgData, "PNG", 0, 0, 54, 86);
      pdf.save(`${studentId}_ID_Card.pdf`);
    } catch (err) {
      console.error(err);
    }
    setIsGenerating(false);
  };

  const downloadBulkA4PDF = async () => {
    setIsBulkDownloading(true);
    try {
      // Portrait A4
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });
      const pageCount = Math.ceil(selectedStudents.length / 9);

      let isFirstPage = true;
      for (let i = 0; i < pageCount; i++) {
        // Front image capture
        const frontEl = document.getElementById(`a4-page-front-${i}`);
        if (frontEl) {
          const frontImg = await htmlToImage.toPng(frontEl, {
            pixelRatio: 2,
            style: { transform: "none" },
          });
          if (!isFirstPage) pdf.addPage();
          pdf.addImage(frontImg, "PNG", 0, 0, 210, 297);
          isFirstPage = false;
        }

        // Back image capture
        const backEl = document.getElementById(`a4-page-back-${i}`);
        if (backEl) {
          const backImg = await htmlToImage.toPng(backEl, {
            pixelRatio: 2,
            style: { transform: "none" },
          });
          pdf.addPage();
          pdf.addImage(backImg, "PNG", 0, 0, 210, 297);
        }
      }

      pdf.save("Bulk_A4_ID_Cards.pdf");
    } catch (err) {
      console.error("Failed to generate bulk A4 PDF", err);
    }
    setIsBulkDownloading(false);
  };

  const handlePrintBatch = () => {
    window.print();
  };

  const templates: { id: CardTheme; name: string; color: string }[] = [
    { id: "blue", name: "Ocean Blue", color: "bg-blue-600" },
    { id: "green", name: "Emerald", color: "bg-emerald-600" },
    { id: "dark", name: "Premium Dark", color: "bg-slate-900" },
    { id: "minimal", name: "Minimal White", color: "bg-slate-200" },
    { id: "kids", name: "Playful Kids", color: "bg-pink-500" },
    { id: "gold", name: "Prestige Gold", color: "bg-amber-500" },
  ];

  return (
    <div className="space-y-6 animate-fade-in print:bg-white print:m-0 print:p-0">
      {/* --- Screen UI (Hidden during print) --- */}
      <div className="print:hidden space-y-2">
        {/* Band 1: Unified Dark Gradient Command Header + Workflow Tabs + Print Action */}
        <div className="rounded-xl bg-gradient-to-r from-slate-950 via-indigo-950 to-purple-950 shadow-md overflow-hidden border border-indigo-900/60">
          <div className="h-[2px] w-full bg-gradient-to-r from-cyan-400 via-fuchsia-500 to-amber-400" />
          <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 shrink-0">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-400 via-blue-500 to-indigo-600 flex items-center justify-center shadow-sm shrink-0">
                <CreditCard className="w-4 h-4 text-white" />
              </div>
              <h1 className="text-sm font-black text-white tracking-tight leading-none whitespace-nowrap">
                ID Card Studio
              </h1>
            </div>

            {/* Inline Colorized 3-Step Workflow Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
              <button
                onClick={() => setActiveTab("select")}
                className={cn(
                  "h-7 px-2.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5",
                  activeTab === "select"
                    ? "bg-gradient-to-r from-cyan-500 to-blue-600 text-white border-cyan-400/80 shadow-sm"
                    : "bg-white/10 text-indigo-100 border-white/15 hover:bg-white/15"
                )}
              >
                <Users className="w-3 h-3" />
                <span>1. Select</span>
              </button>
              <button
                disabled={selectedIds.size === 0}
                onClick={() => setActiveTab("preview")}
                className={cn(
                  "h-7 px-2.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed",
                  activeTab === "preview"
                    ? "bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white border-fuchsia-400/80 shadow-sm"
                    : "bg-white/10 text-indigo-100 border-white/15 hover:bg-white/15"
                )}
              >
                <Palette className="w-3 h-3" />
                <span>2. Preview</span>
              </button>
              <button
                disabled={selectedIds.size === 0}
                onClick={() => setActiveTab("batch")}
                className={cn(
                  "h-7 px-2.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed",
                  activeTab === "batch"
                    ? "bg-gradient-to-r from-emerald-500 to-teal-600 text-white border-emerald-400/80 shadow-sm"
                    : "bg-white/10 text-indigo-100 border-white/15 hover:bg-white/15"
                )}
              >
                <PackageOpen className="w-3 h-3" />
                <span>3. Batch</span>
              </button>
            </div>

            {/* Selection Counter & Print Button */}
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="px-2 py-1 rounded-lg bg-white/10 border border-white/15 whitespace-nowrap shrink-0 flex items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-200">Selected</span>
                <span className="text-xs font-black text-white font-mono tabular-nums">{selectedIds.size}</span>
              </div>
              {selectedIds.size > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="h-7 px-2 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/50 text-rose-100 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Clear
                  </button>
                  <button
                    onClick={handlePrintBatch}
                    className="h-7 flex items-center gap-1 bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-white px-2.5 rounded-lg text-[11px] font-bold transition-all shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print ({selectedIds.size})</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Tab 1: Select Members (Economical Colorized Toolbar + Excel-Style Table) */}
        {activeTab === "select" && (
          <div className="bg-white rounded-xl border border-indigo-200/80 shadow-sm overflow-hidden flex flex-col h-[calc(100vh-132px)]">
            {/* Band 2: Single-Row Unified Colorized Toolbar */}
            <div className="px-2 py-1.5 border-b border-indigo-200/80 flex flex-wrap items-center justify-between gap-1.5 bg-gradient-to-r from-slate-50 via-indigo-50/50 to-cyan-50/50">
              {/* Target Groups */}
              <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
                <button
                  type="button"
                  onClick={() => setTargetGroup("students")}
                  className={cn(
                    "h-7 flex items-center gap-1 px-2 text-[11px] font-bold rounded-lg border transition-all cursor-pointer whitespace-nowrap shrink-0",
                    targetGroup === "students"
                      ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white border-indigo-600 shadow-sm"
                      : "bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50"
                  )}
                >
                  <Users className="w-3 h-3" />
                  <span>Students</span>
                  <span className="text-[10px] font-mono tabular-nums opacity-85">{contextStudents.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTargetGroup("teachers")}
                  className={cn(
                    "h-7 flex items-center gap-1 px-2 text-[11px] font-bold rounded-lg border transition-all cursor-pointer whitespace-nowrap shrink-0",
                    targetGroup === "teachers"
                      ? "bg-gradient-to-r from-sky-600 to-blue-600 text-white border-sky-600 shadow-sm"
                      : "bg-white text-sky-700 border-sky-200 hover:bg-sky-50"
                  )}
                >
                  <GraduationCap className="w-3 h-3" />
                  <span>Teachers</span>
                  <span className="text-[10px] font-mono tabular-nums opacity-85">{contextTeachers.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTargetGroup("other-staff")}
                  className={cn(
                    "h-7 flex items-center gap-1 px-2 text-[11px] font-bold rounded-lg border transition-all cursor-pointer whitespace-nowrap shrink-0",
                    targetGroup === "other-staff" || targetGroup === "staff"
                      ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white border-amber-500 shadow-sm"
                      : "bg-white text-amber-800 border-amber-200 hover:bg-amber-50"
                  )}
                >
                  <Briefcase className="w-3 h-3" />
                  <span>Other Staff</span>
                  <span className="text-[10px] font-mono tabular-nums opacity-85">{otherStaffList.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTargetGroup("administrators")}
                  className={cn(
                    "h-7 flex items-center gap-1 px-2 text-[11px] font-bold rounded-lg border transition-all cursor-pointer whitespace-nowrap shrink-0",
                    targetGroup === "administrators"
                      ? "bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white border-purple-600 shadow-sm"
                      : "bg-white text-purple-700 border-purple-200 hover:bg-purple-50"
                  )}
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>Admin</span>
                  <span className="text-[10px] font-mono tabular-nums opacity-85">{adminList.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTargetGroup("all-staff")}
                  className={cn(
                    "h-7 flex items-center gap-1 px-2 text-[11px] font-bold rounded-lg border transition-all cursor-pointer whitespace-nowrap shrink-0",
                    targetGroup === "all-staff"
                      ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-emerald-600 shadow-sm"
                      : "bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                  )}
                >
                  <Users className="w-3 h-3" />
                  <span>All Staff</span>
                  <span className="text-[10px] font-mono tabular-nums opacity-85">
                    {contextTeachers.length + otherStaffList.length + adminList.length}
                  </span>
                </button>
              </div>

              {/* Search & Group Filter */}
              <div className="flex flex-wrap items-center gap-1.5 flex-1 sm:flex-initial justify-end">
                <div className="relative w-full sm:w-52">
                  <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-indigo-400" />
                  <input
                    type="text"
                    placeholder={
                      targetGroup === "students"
                        ? "Search name, roll, class..."
                        : targetGroup === "teachers"
                        ? "Search name or subject..."
                        : "Search name, role, dept..."
                    }
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full h-7 pl-7 pr-6 bg-white border border-indigo-200 rounded-lg focus:border-indigo-500 outline-none transition-colors text-[11px] font-medium"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm("")}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label="Clear search"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {targetGroup === "students" && (
                  <select
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    className="h-7 bg-white border border-indigo-200 rounded-lg px-2 text-[11px] font-bold text-indigo-800 focus:border-indigo-500 outline-none cursor-pointer"
                  >
                    <option value="">All Classes</option>
                    {classes.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                )}

                {(targetGroup === "other-staff" || targetGroup === "staff") && (
                  <select
                    value={roleOrDeptFilter}
                    onChange={(e) => setRoleOrDeptFilter(e.target.value)}
                    className="h-7 bg-white border border-amber-200 rounded-lg px-2 text-[11px] font-bold text-amber-800 focus:border-amber-500 outline-none cursor-pointer"
                  >
                    <option value="All">All Depts &amp; Roles</option>
                    <option value="Security">Security</option>
                    <option value="Accounts & Finance">Accounts &amp; Finance</option>
                    <option value="Admin Office">Admin Office</option>
                    <option value="Facilities">Facilities</option>
                    <option value="IT & Maintenance">IT &amp; Maintenance</option>
                    <option value="Security Guard">Security Guard</option>
                    <option value="Accountant">Accountant</option>
                    <option value="Head Clerk">Head Clerk</option>
                    <option value="Receptionist">Receptionist</option>
                    <option value="Caretaker">Caretaker</option>
                    <option value="Sweeper / Cleaning Staff">Sweeper / Cleaning</option>
                    <option value="Lab & IT Technician">Lab &amp; IT Technician</option>
                  </select>
                )}

                {(searchTerm || (targetGroup === "students" && classFilter !== "") || ((targetGroup === "other-staff" || targetGroup === "staff") && roleOrDeptFilter !== "All")) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm("");
                      if (targetGroup === "students") setClassFilter("");
                      if (targetGroup === "other-staff" || targetGroup === "staff") setRoleOrDeptFilter("All");
                    }}
                    className="h-7 px-2 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>

            {/* Excel-Style Full-Grid Member Table */}
            <div className="overflow-auto flex-1">
              <table className="w-full text-left text-[11px] border-collapse border border-slate-300 [&_th]:border [&_th]:border-slate-300/60 [&_td]:border [&_td]:border-slate-300">
                <thead className="bg-gradient-to-r from-indigo-900 via-blue-900 to-cyan-800 text-white sticky top-0 z-10">
                  <tr>
                    <th className="py-1.5 px-2 w-10 text-center">
                      <input
                        type="checkbox"
                        className="rounded border-white/40 text-cyan-500 focus:ring-0 cursor-pointer"
                        checked={
                          allFilteredMembers.length > 0 &&
                          allFilteredMembers.every((s) => selectedIds.has(s.id))
                        }
                        onChange={handleSelectAll}
                      />
                    </th>
                    <th className="py-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider">
                      Member
                    </th>
                    <th className="py-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider w-32">
                      ID Number
                    </th>
                    {targetGroup === "students" && (
                      <th className="py-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider w-32">
                        Class / Sec
                      </th>
                    )}
                    {targetGroup === "teachers" && (
                      <th className="py-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider">
                        Subject
                      </th>
                    )}
                    {(targetGroup === "other-staff" || targetGroup === "staff" || targetGroup === "administrators") && (
                      <th className="py-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider">
                        Designation
                      </th>
                    )}
                    {targetGroup === "all-staff" && (
                      <th className="py-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider">
                        Category &amp; Designation
                      </th>
                    )}
                    <th className="py-1.5 px-2 text-[10px] font-bold uppercase tracking-wider text-center w-24">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {allFilteredMembers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-10 text-center text-slate-500 bg-slate-50/40 font-medium"
                      >
                        No members found matching your criteria.
                      </td>
                    </tr>
                  ) : (
                    allFilteredMembers.map((member, idx) => {
                      const isSelected = selectedIds.has(member.id);
                      const isActive = member.status === "Active" || !member.status;
                      return (
                        <tr
                          key={member.id}
                          onClick={() => handleSelectOne(member.id)}
                          className={cn(
                            "transition-colors cursor-pointer",
                            isSelected
                              ? "bg-indigo-100/65 hover:bg-indigo-100/90"
                              : idx % 2 === 0
                                ? "bg-white hover:bg-indigo-50/60"
                                : "bg-slate-50/70 hover:bg-indigo-50/60"
                          )}
                        >
                          <td className="py-1 px-2 text-center" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500/20 cursor-pointer"
                              checked={isSelected}
                              onChange={() => handleSelectOne(member.id)}
                            />
                          </td>
                          <td className="py-1 px-2.5">
                            <div className="flex items-center gap-2">
                              <img
                                src={
                                  member.photoUrl ||
                                  member.photo ||
                                  `https://api.dicebear.com/7.x/avataaars/svg?seed=${member.name}`
                                }
                                alt={member.name}
                                referrerPolicy="no-referrer"
                                className="w-6 h-6 rounded-md border border-slate-300 object-cover shrink-0"
                              />
                              <span className="font-bold text-slate-900 truncate">
                                {member.name}
                              </span>
                            </div>
                          </td>
                          <td className="py-1 px-2.5 text-indigo-800 font-mono font-bold tabular-nums bg-indigo-50/35">
                            {member.id}
                          </td>
                          {targetGroup === "students" && (
                            <td className="py-1 px-2.5 font-semibold text-teal-800 bg-teal-50/35 whitespace-nowrap">
                              {member.class}{member.section ? ` - ${member.section}` : ''}
                            </td>
                          )}
                          {targetGroup === "teachers" && (
                            <td className="py-1 px-2.5 text-blue-800 font-semibold bg-blue-50/35">
                              {member.subject || '-'}
                            </td>
                          )}
                          {(targetGroup === "other-staff" || targetGroup === "staff" || targetGroup === "administrators") && (
                            <td className="py-1 px-2.5 text-slate-800 font-semibold">
                              {member.designation || member.role || '-'}
                            </td>
                          )}
                          {targetGroup === "all-staff" && (
                            <td className="py-1 px-2.5">
                              <div className="flex items-center gap-2">
                                <span
                                  className={cn(
                                    "text-[10px] font-black uppercase px-1.5 py-0.5 rounded shrink-0",
                                    member.type === "teacher"
                                      ? "bg-blue-100 text-blue-800"
                                      : member.type === "administrator"
                                        ? "bg-purple-100 text-purple-800"
                                        : "bg-amber-100 text-amber-800"
                                  )}
                                >
                                  {member.type === "teacher" ? "Teacher" : member.type === "administrator" ? "Admin" : "Other Staff"}
                                </span>
                                <span className="font-semibold text-slate-800 truncate">
                                  {member.designation || member.subject || member.role}
                                </span>
                              </div>
                            </td>
                          )}
                          <td
                            className={cn(
                              "py-1 px-2 text-center font-bold whitespace-nowrap",
                              isActive
                                ? "bg-emerald-50/85 text-emerald-700"
                                : "bg-rose-50/85 text-rose-700"
                            )}
                          >
                            {member.status || "Active"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Compact Summary Footer */}
            <div className="px-3 py-1.5 bg-gradient-to-r from-slate-50 via-indigo-50/40 to-cyan-50/40 border-t border-indigo-200/80 flex flex-wrap justify-between items-center gap-2 text-[11px] font-semibold text-slate-600 tabular-nums">
              <span>Showing <strong className="text-slate-900">{allFilteredMembers.length}</strong> members</span>
              <div className="flex items-center gap-2">
                <span className="text-indigo-700">
                  <strong>{selectedIds.size}</strong> selected for printing
                </span>
                {selectedIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("preview")}
                    className="h-6 px-2.5 rounded-md bg-gradient-to-r from-fuchsia-600 to-purple-600 hover:from-fuchsia-500 hover:to-purple-500 text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
                  >
                    Next: Preview
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Design & Preview */}
        {activeTab === "preview" && selectedStudents.length > 0 && (
          <div className="grid lg:grid-cols-12 gap-3">
            {/* Compact Sidebar Controls */}
            <div className="lg:col-span-3 space-y-2.5">
              <div className="bg-white rounded-xl border border-indigo-200/80 shadow-sm overflow-hidden">
                <div className="px-3 py-2 bg-gradient-to-r from-indigo-900 via-blue-900 to-cyan-800 text-white flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-cyan-300" />
                  <h3 className="font-bold text-xs uppercase tracking-wider">Card Theme</h3>
                </div>
                <div className="p-2.5 grid grid-cols-2 lg:grid-cols-1 gap-1.5">
                  {templates.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setTheme(t.id)}
                      className={cn(
                        "w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg border text-xs font-bold transition-all cursor-pointer",
                        theme === t.id
                          ? "border-indigo-500 bg-gradient-to-r from-indigo-50 to-cyan-50 text-indigo-900 shadow-xs"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      <div className={cn("w-4 h-4 rounded-md shadow-inner shrink-0", t.color)} />
                      <span className="truncate">{t.name}</span>
                      {theme === t.id && <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 ml-auto shrink-0" />}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-indigo-200/80 shadow-sm overflow-hidden">
                <div className="px-3 py-2 bg-gradient-to-r from-purple-900 via-fuchsia-900 to-indigo-900 text-white flex items-center gap-1.5">
                  <LayoutGrid className="w-3.5 h-3.5 text-fuchsia-300" />
                  <h3 className="font-bold text-xs uppercase tracking-wider">Face Preview</h3>
                </div>
                <div className="p-2.5">
                  <div className="grid grid-cols-2 gap-1 bg-indigo-50 p-1 rounded-lg border border-indigo-100">
                    <button
                      onClick={() => setPreviewSide("front")}
                      className={cn(
                        "h-8 text-xs font-bold rounded-md transition-all cursor-pointer",
                        previewSide === "front"
                          ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-xs"
                          : "text-indigo-700 hover:bg-white/70"
                      )}
                    >
                      Front
                    </button>
                    <button
                      onClick={() => setPreviewSide("back")}
                      className={cn(
                        "h-8 text-xs font-bold rounded-md transition-all cursor-pointer",
                        previewSide === "back"
                          ? "bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white shadow-xs"
                          : "text-purple-700 hover:bg-white/70"
                      )}
                    >
                      Back
                    </button>
                  </div>
                </div>
              </div>

              {/* Selective Card Text Fields */}
              <div className="bg-white rounded-xl border border-indigo-200/80 shadow-sm overflow-hidden">
                <div className="px-3 py-2 bg-gradient-to-r from-emerald-900 via-teal-800 to-cyan-800 text-white flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-300" />
                    <h3 className="font-bold text-xs uppercase tracking-wider">Card Texts</h3>
                  </div>
                  <span className="text-[10px] font-mono font-bold text-cyan-200 tabular-nums">
                    {enabledFieldCount}/{totalFieldCount}
                  </span>
                </div>
                <div className="p-2.5 space-y-2.5">
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() => applyFieldPreset("minimal")}
                      className="h-6 rounded-md bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-800 border border-slate-200 text-[10px] font-bold cursor-pointer transition-colors"
                    >
                      Minimal
                    </button>
                    <button
                      type="button"
                      onClick={() => applyFieldPreset("standard")}
                      className="h-6 rounded-md bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-800 border border-slate-200 text-[10px] font-bold cursor-pointer transition-colors"
                    >
                      Standard
                    </button>
                    <button
                      type="button"
                      onClick={() => applyFieldPreset("all")}
                      className="h-6 rounded-md bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-800 border border-slate-200 text-[10px] font-bold cursor-pointer transition-colors"
                    >
                      All
                    </button>
                  </div>

                  <div>
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">
                      Front Side
                    </div>
                    <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                      {FRONT_FIELD_OPTIONS.map((opt) => (
                        <label
                          key={opt.key}
                          className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer hover:text-indigo-700 py-0.5 select-none"
                        >
                          <input
                            type="checkbox"
                            checked={visibleFields[opt.key]}
                            onChange={() => toggleField(opt.key)}
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500/20 w-3.5 h-3.5 cursor-pointer shrink-0"
                          />
                          <span className="truncate">{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100">
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">
                      Back Side
                    </div>
                    <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                      {BACK_FIELD_OPTIONS.map((opt) => (
                        <label
                          key={opt.key}
                          className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer hover:text-indigo-700 py-0.5 select-none"
                        >
                          <input
                            type="checkbox"
                            checked={visibleFields[opt.key]}
                            onChange={() => toggleField(opt.key)}
                            className="rounded border-slate-300 text-teal-600 focus:ring-teal-500/20 w-3.5 h-3.5 cursor-pointer shrink-0"
                          />
                          <span className="truncate">{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Preview Stage */}
            <div className="lg:col-span-9 bg-gradient-to-br from-slate-100 via-indigo-50/40 to-cyan-50/40 rounded-xl border border-indigo-200/80 shadow-sm overflow-hidden flex flex-col">
              <div className="px-3 py-2 bg-white/85 border-b border-indigo-200/70 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xs font-black text-slate-900">
                    Live Card Preview · <span className="text-indigo-700">{selectedStudents[0].name}</span>
                  </h2>
                  <p className="text-[10px] text-slate-500 font-semibold tabular-nums">
                    Showing 1 of {selectedStudents.length} selected ({previewSide.toUpperCase()})
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => downloadSinglePDF(selectedStudents[0].id)}
                    disabled={isGenerating}
                    className="h-7 flex items-center gap-1 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 px-3 rounded-lg text-[11px] font-bold text-white disabled:opacity-50 transition-all shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>{isGenerating ? "Generating..." : "Download PDF"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("batch")}
                    className="h-7 flex items-center gap-1 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 px-3 rounded-lg text-[11px] font-bold text-white transition-all shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <PackageOpen className="w-3.5 h-3.5" />
                    <span>Batch Output</span>
                  </button>
                </div>
              </div>

              <div className="p-6 flex-1 flex items-center justify-center min-h-[420px]">
                <div className="shadow-2xl rounded-[10px] overflow-hidden ring-4 ring-white/90">
                  <div id={`card-front-${selectedStudents[0].id}`}>
                    <IdCardTemplate
                      member={selectedStudents[0]}
                      theme={theme}
                      side={previewSide}
                      visibleFields={visibleFields}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Batch Output */}
        {activeTab === "batch" && selectedStudents.length > 0 && (
          <div className="bg-white rounded-xl border border-indigo-200/80 shadow-sm overflow-hidden">
            <div className="px-4 py-2.5 bg-gradient-to-r from-indigo-900 via-blue-900 to-cyan-800 text-white flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-black text-sm">Batch Processing Ready</h3>
                <p className="text-[11px] text-cyan-200 tabular-nums">
                  {selectedStudents.length} card(s) queued · 9 cards per A4 page (3×3 double-sided grid)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("select")}
                className="h-7 px-2.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
              >
                Edit Selection
              </button>
            </div>
            <div className="p-4 grid sm:grid-cols-2 gap-3">
              <div className="border border-blue-200 rounded-xl p-4 bg-gradient-to-br from-blue-50/70 via-white to-indigo-50/60 flex items-start gap-3.5 hover:border-blue-400 transition-all">
                <div className="w-11 h-11 bg-gradient-to-br from-blue-600 to-indigo-600 text-white rounded-xl flex items-center justify-center shrink-0 shadow-sm">
                  <Printer className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="font-black text-sm text-slate-900">Print A4 Layouts</h4>
                  <p className="text-xs text-slate-600 mt-0.5 mb-3">
                    Direct A4 portrait print with 3×3 aligned front &amp; back sheets.
                  </p>
                  <button
                    onClick={handlePrintBatch}
                    className="h-8 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-lg text-xs font-bold transition-all w-full shadow-sm cursor-pointer"
                  >
                    Print Layout ({selectedStudents.length})
                  </button>
                </div>
              </div>

              <div className="border border-emerald-200 rounded-xl p-4 bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/60 flex items-start gap-3.5 hover:border-emerald-400 transition-all">
                <div className="w-11 h-11 bg-gradient-to-br from-emerald-600 to-teal-600 text-white rounded-xl flex items-center justify-center shrink-0 shadow-sm">
                  <PackageOpen className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="font-black text-sm text-slate-900">Download Bulk PDF</h4>
                  <p className="text-xs text-slate-600 mt-0.5 mb-3">
                    Export a ready-to-print A4 portrait PDF with front &amp; back pages.
                  </p>
                  <button
                    onClick={downloadBulkA4PDF}
                    disabled={isBulkDownloading}
                    className="h-8 px-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-lg text-xs font-bold transition-all w-full shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isBulkDownloading ? "Generating PDF..." : `Download Bulk PDF (${selectedStudents.length})`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* --- Print Environment UI (Visible only during print for window.print(), but also used by html-to-image for bulk download) --- */}
      <div
        id="preview-print-zone-container"
        className="fixed -top-[20000px] left-0 print:static preview-print-zone bg-white pointer-events-none print:pointer-events-auto print:flex flex-col gap-8 w-fit shrink-0 opacity-100"
      >
        <style>{`
           @media print {
             @page { size: A4 portrait; margin: 0; }
             body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: white; margin: 0; padding: 0; }
             /* Hide everything else */
             body > div:not(#root) { display: none !important; }
             .print\\:hidden { display: none !important; }
             #preview-print-zone-container { position: absolute !important; top: 0 !important; left: 0 !important; width: 100% !important; display: flex !important; margin: 0 !important; box-shadow: none !important;}
             .page-break { page-break-after: always; break-after: page; }
           }
           .card-grid { display: grid; grid-template-columns: repeat(3, 54mm); gap: 6mm 10mm; justify-content: center; align-content: start; margin: 0 auto; }
         `}</style>

        {/* Render Front and Back Pages */}
        <div className="print-content" ref={printGridRef}>
          {Array.from({ length: Math.ceil(selectedStudents.length / 9) }).map(
            (_, pageIndex) => {
              const pageStudents = selectedStudents.slice(
                pageIndex * 9,
                (pageIndex + 1) * 9,
              );
              return (
                <div key={`page-${pageIndex}`}>
                  {/* Print Fronts */}
                  <div
                    id={`a4-page-front-${pageIndex}`}
                    className="page-break bg-white flex flex-col items-center justify-start relative overflow-hidden"
                    style={{
                      width: "210mm",
                      height: "297mm",
                      padding: "10mm",
                      boxSizing: "border-box",
                    }}
                  >
                    <div className="card-grid">
                      {pageStudents.map((s) => (
                        <div
                          key={`front-${s.id}`}
                          id={`card-front-${s.id}-print`}
                          className="relative p-0 bg-white inline-block"
                        >
                          <div className="absolute -inset-[1mm] border-[0.5mm] border-dashed border-gray-300 pointer-events-none" />
                          <IdCardTemplate
                            member={s}
                            theme={theme}
                            side="front"
                            visibleFields={visibleFields}
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Print Backs (Mirrored mapping for double-sided alignment) */}
                  <div
                    id={`a4-page-back-${pageIndex}`}
                    className="page-break bg-white flex flex-col items-center justify-start relative overflow-hidden mt-4 print:mt-0"
                    style={{
                      width: "210mm",
                      height: "297mm",
                      padding: "10mm",
                      boxSizing: "border-box",
                    }}
                  >
                    <div className="card-grid">
                      {Array.from({ length: 9 }).map((_, i) => {
                        const rowIndex = Math.floor(i / 3);
                        const colIndex = i % 3;
                        const mirroredColIndex = 2 - colIndex;
                        const targetIndex = rowIndex * 3 + mirroredColIndex;
                        const targetStudent = pageStudents[targetIndex];

                        return (
                          <div
                            key={`back-${targetStudent?.id || i}`}
                            id={
                              targetStudent
                                ? `card-back-${targetStudent.id}-print`
                                : undefined
                            }
                            className="relative bg-white inline-block"
                          >
                            {targetStudent ? (
                              <>
                                <div className="absolute -inset-[1mm] border-[0.5mm] border-dashed border-gray-300 pointer-events-none" />
                                <IdCardTemplate
                                  member={targetStudent}
                                  theme={theme}
                                  side="back"
                                  visibleFields={visibleFields}
                                />
                              </>
                            ) : (
                              <div className="w-[54mm] h-[86mm]" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            },
          )}
        </div>
      </div>
    </div>
  );
}
