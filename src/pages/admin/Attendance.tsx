import { useState, lazy, Suspense, useMemo, useRef, useEffect } from "react";
import { useLocation, Link } from "react-router-dom";
import {
  Search,
  Calendar as CalendarIcon,
  CheckCircle,
  XCircle,
  Clock,
  Filter,
  FileSpreadsheet,
  QrCode,
  ScanFace,
  ListOrdered,
  Save,
  Edit2,
  X,
  Loader2,
  Download,
  Printer,
  UserX,
  AlertCircle,
  Users,
  GraduationCap,
  Briefcase,
  Sparkles,
  ChevronRight,
  ChevronDown,
  MessageSquare,
  FileText,
  SlidersHorizontal,
} from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { useSchool } from "@/context/SchoolContext";
import { useWebsite } from "@/context/WebsiteContext";
import { useAuth } from "@/context/AuthContext";
import { useAttendanceTiming, formatTime12h } from "@/lib/attendanceTiming";
import AttendanceTimeManagerModal from "@/components/attendance/AttendanceTimeManagerModal";

const QRScanner = lazy(() => import("@/components/attendance/QRScanner"));
const FaceScanner = lazy(() => import("@/components/attendance/FaceScanner"));

const isRealPhotoSrc = (src?: string) =>
  typeof src === "string" &&
  src.trim().length > 0 &&
  !src.includes("dicebear.com") &&
  !src.includes("ui-avatars.com");

const getMemberPhotoUrl = (member: any): string => {
  const candidates = [member?.photoUrl, member?.photo, member?.avatar];
  const realPhoto = candidates.find(isRealPhotoSrc);
  if (realPhoto) return realPhoto;
  const fallback = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(member?.name || "Student")}`;
  return member?.photoUrl || member?.avatar || fallback;
};

const initialMockAttendance = [
  {
    id: "1",
    date: new Date().toISOString(),
    class: "Class 10",
    section: "A",
    present: 42,
    absent: 3,
    late: 0,
    status: "Completed",
    markedBy: "Face ID System",
  },
  {
    id: "2",
    date: new Date().toISOString(),
    class: "Class 8",
    section: "B",
    present: 38,
    absent: 1,
    late: 2,
    status: "Completed",
    markedBy: "QR Scanner",
  },
  {
    id: "3",
    date: new Date().toISOString(),
    class: "Class 12",
    section: "A",
    present: 30,
    absent: 5,
    late: 0,
    status: "Completed",
    markedBy: "Mrs. Emily Brown",
  },
];

type ActiveTab = "overview" | "qr" | "face" | "absent-manager" | "monthly-ledger";

export default function Attendance() {
  const { students, teachers, attendanceMap, saveAttendanceRecord } =
    useSchool();
  const { settings } = useWebsite();
  const { user } = useAuth();
  const [memberType, setMemberType] = useState<
    "Student" | "Teacher"
  >("Student");

  useEffect(() => {
    if (user?.attendanceScope) {
      if (user.attendanceScope === "Only Students") {
        setMemberType("Student");
      } else if (user.attendanceScope === "Teachers" || user.attendanceScope === "Staff") {
        setMemberType("Teacher");
      }
    }
  }, [user]);
  const location = useLocation();
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [selectedClass, setSelectedClass] = useState<string>("Nursery");
  const [selectedSection, setSelectedSection] = useState<string>("");
  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");
  const [faceScannerFilterType, setFaceScannerFilterType] = useState<"All" | "Student" | "Teacher">("Teacher");
  const [faceScannerFilterClass, setFaceScannerFilterClass] = useState<string>("Nursery");
  const [viewMode, setViewMode] = useState<"detailed" | "summary" | "class-overview">("detailed");
  const [searchQuery, setSearchQuery] = useState("");
  const [showAbsenteesOnly, setShowAbsenteesOnly] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"All" | "Present" | "Absent" | "Late" | "Early Leave" | "Not Recorded">("All");
  const [isAutoMarking, setIsAutoMarking] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [monitorStatusFilter, setMonitorStatusFilter] = useState<"All" | "Present" | "Absent" | "Late" | "Early Leave">("All");
  const [isSeparateListsModalOpen, setIsSeparateListsModalOpen] = useState(false);
  const [isTimeManagerModalOpen, setIsTimeManagerModalOpen] = useState(false);
  const { timingConfig, updateTimingConfig, resolveForClass } = useAttendanceTiming();
  const [monitorCategoryFilter, setMonitorCategoryFilter] = useState<"All" | "Student" | "Teacher">("Teacher");
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [isToolsMenuOpen, setIsToolsMenuOpen] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement>(null);
  const [isCategoryMenuOpen, setIsCategoryMenuOpen] = useState(false);
  const categoryMenuRef = useRef<HTMLDivElement>(null);
  const [isTimingMenuOpen, setIsTimingMenuOpen] = useState(false);
  const timingMenuRef = useRef<HTMLDivElement>(null);
  const [isBatchActionsOpen, setIsBatchActionsOpen] = useState(false);
  const batchActionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isToolsMenuOpen && !isCategoryMenuOpen && !isTimingMenuOpen && !isBatchActionsOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        isToolsMenuOpen &&
        toolsMenuRef.current &&
        !toolsMenuRef.current.contains(event.target as Node)
      ) {
        setIsToolsMenuOpen(false);
      }
      if (
        isCategoryMenuOpen &&
        categoryMenuRef.current &&
        !categoryMenuRef.current.contains(event.target as Node)
      ) {
        setIsCategoryMenuOpen(false);
      }
      if (
        isTimingMenuOpen &&
        timingMenuRef.current &&
        !timingMenuRef.current.contains(event.target as Node)
      ) {
        setIsTimingMenuOpen(false);
      }
      if (
        isBatchActionsOpen &&
        batchActionsRef.current &&
        !batchActionsRef.current.contains(event.target as Node)
      ) {
        setIsBatchActionsOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsToolsMenuOpen(false);
        setIsCategoryMenuOpen(false);
        setIsTimingMenuOpen(false);
        setIsBatchActionsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isToolsMenuOpen, isCategoryMenuOpen, isTimingMenuOpen, isBatchActionsOpen]);

  useEffect(() => {
    if (location.state) {
      const stateObj = location.state as any;
      if (stateObj.activeTab) {
        setActiveTab(stateObj.activeTab);
      }
      if (stateObj.monitorCategoryFilter) {
        setMonitorCategoryFilter(stateObj.monitorCategoryFilter);
      }
      if (stateObj.monitorStatusFilter) {
        setMonitorStatusFilter(stateObj.monitorStatusFilter);
      }
    }
  }, [location.state]);
  const [monitorClassFilter, setMonitorClassFilter] = useState<string>("Nursery");
  const [monitorTeacherFilter, setMonitorTeacherFilter] = useState<string>("");

  const [attendanceData, setAttendanceData] = useState(initialMockAttendance);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editRecord, setEditRecord] = useState<any>(null);

  const [isMonthlyModalOpen, setIsMonthlyModalOpen] = useState(false);
  const [registerMonth, setRegisterMonth] = useState<number>(new Date().getMonth());
  const [registerYear, setRegisterYear] = useState<number>(new Date().getFullYear());
  const [registerTeacher, setRegisterTeacher] = useState<string>("");
  const [registerClass, setRegisterClass] = useState<string>(selectedClass || "Nursery");
  const [registerSection, setRegisterSection] = useState<string>("");
  const [registerTargetType, setRegisterTargetType] = useState<"Student" | "Teacher">("Student");

  const availableRegisterSections = useMemo(() => {
    if (!registerClass) return [];
    const sections = new Set<string>();
    students.forEach((s) => {
      if (
        s.class.toLowerCase().trim() === registerClass.toLowerCase().trim() &&
        s.section
      ) {
        sections.add(s.section.toUpperCase().trim());
      }
    });
    return Array.from(sections).sort();
  }, [students, registerClass]);

  const handleUpdateAttendanceStatus = (
    id: string,
    newStatus: "Present" | "Absent" | "Late" | "Early Leave",
    earlyReason?: string,
  ) => {
    saveAttendanceRecord(id, date, {
      status: newStatus,
      ...(newStatus === "Early Leave"
        ? {
            earlyOutReason: earlyReason || "Early Departure",
            outTime: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }),
            remarks: `Early Exit (${earlyReason || "Early Leave"})`,
          }
        : {}),
      ...(newStatus === "Present" || newStatus === "Late"
        ? {
            inTime: newStatus === "Late" ? "09:30" : "08:30",
            remarks: newStatus === "Late" ? "Late Arrival" : "On-Time Present",
          }
        : {}),
      ...(newStatus === "Absent"
        ? {
            remarks: "Marked Absent",
          }
        : {}),
    });
  };

  const handleUpdateRemarks = (id: string, text: string) => {
    saveAttendanceRecord(id, date, { remarks: text });
  };

  const handleUpdateInTime = (id: string, text: string) => {
    saveAttendanceRecord(id, date, { inTime: text });
  };

  const handleUpdateOutTime = (id: string, text: string) => {
    saveAttendanceRecord(id, date, { outTime: text });
  };

  const handleUpdateEarlyOutReason = (id: string, text: string) => {
    saveAttendanceRecord(id, date, { earlyOutReason: text });
  };

  // Dynamic logic to automatically calculate missing attendances
  const getCalculatedStatus = (record: any, queryDate: string) => {
    if (record?.status) return record.status;
    return "Not Recorded";
  };

  const currentLevelStats = useMemo(() => {
    let presentCount = 0;
    let absentCount = 0;
    let lateCount = 0;
    let earlyLeaveCount = 0;
    let notRecordedCount = 0;

    if (memberType === "Student") {
      const isAllClasses = !selectedClass || selectedClass === "All" || selectedClass === "All Classes";
      const activeList = !isAllClasses
        ? students.filter(
            (s) =>
              (s.class || "").toLowerCase().trim() === selectedClass.toLowerCase().trim() &&
              (!selectedSection || (s.section || "").toUpperCase().trim() === selectedSection.toUpperCase().trim())
          )
        : students;
      activeList.forEach((student) => {
        const record = attendanceMap[`${date}:${student.id}`];
        const status = getCalculatedStatus(record, date);
        if (status === "Present") presentCount++;
        else if (status === "Absent") absentCount++;
        else if (status === "Late") lateCount++;
        else if (status === "Early Leave") earlyLeaveCount++;
        else notRecordedCount++;
      });
      return {
        present: presentCount,
        absent: absentCount,
        late: lateCount,
        earlyLeave: earlyLeaveCount,
        notRecorded: notRecordedCount,
        total: activeList.length,
      };
    } else if (memberType === "Teacher") {
      teachers.forEach((teacher) => {
        const record = attendanceMap[`${date}:${teacher.id}`];
        const status = getCalculatedStatus(record, date);
        if (status === "Present") presentCount++;
        else if (status === "Absent") absentCount++;
        else if (status === "Late") lateCount++;
        else if (status === "Early Leave") earlyLeaveCount++;
        else notRecordedCount++;
      });
      return {
        present: presentCount,
        absent: absentCount,
        late: lateCount,
        earlyLeave: earlyLeaveCount,
        notRecorded: notRecordedCount,
        total: teachers.length,
      };
    } else {
      const staffList = settings.staffMembers || [];
      staffList.forEach((staff: any) => {
        const record = attendanceMap[`${date}:${staff.id}`];
        const status = getCalculatedStatus(record, date);
        if (status === "Present") presentCount++;
        else if (status === "Absent") absentCount++;
        else if (status === "Late") lateCount++;
        else if (status === "Early Leave") earlyLeaveCount++;
        else notRecordedCount++;
      });
      return {
        present: presentCount,
        absent: absentCount,
        late: lateCount,
        earlyLeave: earlyLeaveCount,
        notRecorded: notRecordedCount,
        total: staffList.length,
      };
    }
  }, [
    students,
    teachers,
    settings.staffMembers,
    memberType,
    selectedClass,
    selectedSection,
    date,
    attendanceMap,
  ]);

  // Bulk action to auto-mark all students without QR / Face scan record as Absent
  const handleAutoMarkUnrecordedAbsent = async () => {
    try {
      setIsAutoMarking(true);
      const isAllClasses = !selectedClass || selectedClass === "All" || selectedClass === "All Classes";
      const targetStudents = !isAllClasses
        ? students.filter(
            (s) =>
              (s.class || "").toLowerCase().trim() === selectedClass.toLowerCase().trim() &&
              (!selectedSection || (s.section || "").toUpperCase().trim() === selectedSection.toUpperCase().trim())
          )
        : students;

      let unmarkedCount = 0;
      for (const student of targetStudents) {
        const record = attendanceMap[`${date}:${student.id}`];
        const status = getCalculatedStatus(record, date);
        if (status === "Not Recorded") {
          await saveAttendanceRecord(student.id, date, {
            status: "Absent",
            remarks: "Auto-marked Absent (Unscanned via QR/Face)",
          });
          unmarkedCount++;
        }
      }

      setActionNotice(`Auto-marked ${unmarkedCount} unscanned students as Absent for ${selectedClass ? `Class ${selectedClass}` : "All Classes"}!`);
      setTimeout(() => setActionNotice(null), 5000);
    } catch (err) {
      console.error("Error auto-marking absentees:", err);
      setActionNotice("Failed to auto-mark absentees. Please try again.");
      setTimeout(() => setActionNotice(null), 4000);
    } finally {
      setIsAutoMarking(false);
    }
  };

  const handleMarkAllPresent = async () => {
    const isAllClasses = !selectedClass || selectedClass === "All" || selectedClass === "All Classes";
    const targetStudents = !isAllClasses
      ? students.filter(
          (s) =>
            (s.class || "").toLowerCase().trim() === selectedClass.toLowerCase().trim() &&
            (!selectedSection || (s.section || "").toUpperCase().trim() === selectedSection.toUpperCase().trim())
        )
      : students;

    if (!window.confirm(`Mark all ${targetStudents.length} students as Present for ${selectedClass ? `Class ${selectedClass}` : "All Classes"} on ${date}?`)) return;

    try {
      setIsAutoMarking(true);
      let count = 0;
      for (const student of targetStudents) {
        await saveAttendanceRecord(student.id, date, {
          status: "Present",
          inTime: "08:30",
          remarks: "Manual Bulk Present",
        });
        count++;
      }
      setActionNotice(`Marked ${count} students as Present!`);
      setTimeout(() => setActionNotice(null), 5000);
    } catch (err) {
      console.error("Bulk present error:", err);
      setActionNotice("Failed to bulk mark. Please try again.");
      setTimeout(() => setActionNotice(null), 4000);
    } finally {
      setIsAutoMarking(false);
    }
  };

  const classes = [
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

  const classWiseStats = useMemo(() => {
    const stats: Record<
      string,
      { total: number; present: number; absent: number; late: number; earlyLeave: number; notRecorded: number; sections: string[] }
    > = {};

    classes.forEach((c) => {
      stats[c] = { total: 0, present: 0, absent: 0, late: 0, earlyLeave: 0, notRecorded: 0, sections: [] };
    });

    students.forEach((s) => {
      const classKey = s.class;
      if (!stats[classKey]) {
        stats[classKey] = { total: 0, present: 0, absent: 0, late: 0, earlyLeave: 0, notRecorded: 0, sections: [] };
      }

      const secVal = (s.section || "A").toUpperCase().trim();
      if (!stats[classKey].sections.includes(secVal)) {
        stats[classKey].sections.push(secVal);
      }

      stats[classKey].total += 1;

      const record = attendanceMap[`${date}:${s.id}`];
      const status = getCalculatedStatus(record, date);
      if (status === "Present") {
        stats[classKey].present += 1;
      } else if (status === "Absent") {
        stats[classKey].absent += 1;
      } else if (status === "Late") {
        stats[classKey].late += 1;
      } else if (status === "Early Leave") {
        stats[classKey].earlyLeave += 1;
      } else {
        stats[classKey].notRecorded += 1;
      }
    });

    return stats;
  }, [students, classes, date, attendanceMap]);

  const filteredOverviewClasses = useMemo(() => {
    if (!searchQuery) return classes;
    return classes.filter(c => c.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [classes, searchQuery]);

  const availableSections = useMemo(() => {
    const isAllClasses = !selectedClass || selectedClass === "All" || selectedClass === "All Classes";
    if (isAllClasses) return [];
    const sections = new Set<string>();
    students.forEach((s) => {
      if (
        (s.class || "").toLowerCase().trim() === selectedClass.toLowerCase().trim() &&
        s.section
      ) {
        sections.add(s.section.toUpperCase().trim());
      }
    });
    return Array.from(sections).sort();
  }, [students, selectedClass]);

  const filteredStudents = useMemo(() => {
    const isAllClasses = !selectedClass || selectedClass === "All" || selectedClass === "All Classes";
    return students.filter((s) => {
      const matchesClass = isAllClasses
        ? true
        : (s.class || "").toLowerCase().trim() === selectedClass.toLowerCase().trim();
      const matchesSection = selectedSection
        ? (s.section || "").toUpperCase().trim() === selectedSection.toUpperCase().trim()
        : true;
      const matchesSearch = searchQuery
        ? s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          s.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (s.class &&
            s.class.toLowerCase().includes(searchQuery.toLowerCase())) ||
          (s.roll && s.roll.toLowerCase().includes(searchQuery.toLowerCase()))
        : true;
      const record = attendanceMap[`${date}:${s.id}`];
      const status = getCalculatedStatus(record, date);
      let matchesStatus = true;
      if (statusFilter !== "All") {
        matchesStatus = status === statusFilter;
      } else if (showAbsenteesOnly) {
        matchesStatus = status === "Absent";
      }
      return matchesClass && matchesSection && matchesSearch && matchesStatus;
    });
  }, [students, selectedClass, selectedSection, searchQuery, statusFilter, showAbsenteesOnly, attendanceMap, date]);

  const filteredTeachers = useMemo(() => {
    return teachers.filter((t) => {
      const matchesSearch = searchQuery
        ? t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          t.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (t.subject &&
            t.subject.toLowerCase().includes(searchQuery.toLowerCase()))
        : true;
      const record = attendanceMap[`${date}:${t.id}`];
      const status = getCalculatedStatus(record, date);
      let matchesStatus = true;
      if (statusFilter !== "All") {
        matchesStatus = status === statusFilter;
      } else if (showAbsenteesOnly) {
        matchesStatus = status === "Absent";
      }
      return matchesSearch && matchesStatus;
    });
  }, [teachers, searchQuery, statusFilter, showAbsenteesOnly, attendanceMap, date]);

  const filteredAttendanceData = useMemo(() => {
    return attendanceData.filter((record) => {
      if (!searchQuery) return true;
      const query = searchQuery.toLowerCase();
      return (
        record.class.toLowerCase().includes(query) ||
        record.markedBy.toLowerCase().includes(query) ||
        record.status.toLowerCase().includes(query)
      );
    });
  }, [attendanceData, searchQuery]);

  const currentMonitorData = useMemo(() => {
    // 1. Students
    const studentData = students
      .filter((s) => {
        if (monitorCategoryFilter !== "All" && monitorCategoryFilter !== "Student") return false;
        // If a teacher filter is active, we hide students when showing "All" category
        if (monitorTeacherFilter && monitorCategoryFilter === "All") return false;
        const matchesClass = monitorClassFilter ? s.class === monitorClassFilter : true;
        const matchesSearch = searchQuery
          ? s.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
            s.id.toLowerCase().includes(searchQuery.toLowerCase())
          : true;
        if (!matchesClass || !matchesSearch) return false;
        
        const record = attendanceMap[`${date}:${s.id}`];
        const status = getCalculatedStatus(record, date);
        if (monitorStatusFilter !== "All" && status !== monitorStatusFilter) return false;
        
        return true;
      })
      .map(s => {
        const record = attendanceMap[`${date}:${s.id}`];
        return {
          id: s.id,
          name: s.name,
          type: "Student" as const,
          details: `${s.class} - Sec ${s.section || 'A'}`,
          groupByKey: s.class, // For grouping students by class
          photoUrl: getMemberPhotoUrl(s),
          roll: s.roll || "",
          record
        };
      });

    // 2. Teachers
    const teacherData = teachers
      .filter((t) => {
        if (monitorCategoryFilter !== "All" && monitorCategoryFilter !== "Teacher") return false;
        const matchesTeacher = monitorTeacherFilter ? t.id === monitorTeacherFilter : true;
        if (!matchesTeacher) return false;
        const matchesSearch = searchQuery
          ? t.name.toLowerCase().includes(searchQuery.toLowerCase())
          : true;
        if (!matchesSearch) return false;

        const record = attendanceMap[`${date}:${t.id}`];
        const status = getCalculatedStatus(record, date);
        if (monitorStatusFilter !== "All" && status !== monitorStatusFilter) return false;
        
        return true;
      })
      .map(t => {
        const record = attendanceMap[`${date}:${t.id}`];
        return {
          id: t.id,
          name: t.name,
          type: "Teacher" as const,
          details: t.subject || "Educator",
          groupByKey: "Teachers",
          photoUrl: getMemberPhotoUrl(t),
          roll: "",
          record
        };
      });

    return [...studentData, ...teacherData];
  }, [students, teachers, monitorClassFilter, monitorTeacherFilter, searchQuery, attendanceMap, date, monitorStatusFilter, monitorCategoryFilter]);

  const exportAttendanceDetails = () => {
    let csvHeader = "";
    let csvRows = [];

    if (selectedClass) {
      csvHeader =
        "Roll No,Student Name,Class,Section,Status,In Time,Out Time\n";
      const classStudents = students.filter((s) => s.class === selectedClass);
      classStudents.forEach((student) => {
        const record = attendanceMap[`${date}:${student.id}`];
        const status = getCalculatedStatus(record, date);
        const inTime =
          record?.inTime ||
          (status !== "Absent" && status !== "Not Recorded" ? "09:00" : "");
        const outTime =
          record?.outTime ||
          (status !== "Absent" && status !== "Not Recorded" ? "15:00" : "");
        csvRows.push(
          `${student.roll || ""},"${student.name}","${student.class}","${student.section || "A"}",${status},"${inTime}","${outTime}"`,
        );
      });
    } else {
      csvHeader = "Class,Section,Total Students,Present,Absent,Late\n";
      classes.forEach((c) => {
        const classStudents = students.filter((s) => s.class === c);
        let present = 0;
        let absent = 0;
        let late = 0;
        classStudents.forEach((st) => {
          const record = attendanceMap[`${date}:${st.id}`];
          const status = getCalculatedStatus(record, date);
          if (status === "Present") present++;
          else if (status === "Absent") absent++;
          else if (status === "Late") late++;
        });
        csvRows.push(
          `"${c}",A,${classStudents.length},${present},${absent},${late}`,
        );
      });
    }

    const csvContent =
      "data:text/csv;charset=utf-8," + csvHeader + csvRows.join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `Attendance_${selectedClass ? selectedClass : "Overview"}_${date}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportSpecificList = (
    targetStatus: "Absent" | "Late" | "Early Leave" | "Present" | "Not Recorded" | "Current",
  ) => {
    const effectiveStatus = targetStatus === "Current" ? statusFilter : targetStatus;

    let membersToFilter: any[] = [];
    if (memberType === "Student") {
      const isAllClasses = !selectedClass || selectedClass === "All" || selectedClass === "All Classes";
      membersToFilter = !isAllClasses
        ? students.filter(
            (s) =>
              (s.class || "").toLowerCase().trim() === selectedClass.toLowerCase().trim() &&
              (!selectedSection || (s.section || "").toUpperCase().trim() === selectedSection.toUpperCase().trim()),
          )
        : students;
    } else if (memberType === "Teacher") {
      membersToFilter = teachers;
    } else {
      membersToFilter = settings.staffMembers || [];
    }

    const filtered = membersToFilter.filter((member) => {
      const record = attendanceMap[`${date}:${member.id}`];
      const status = getCalculatedStatus(record, date);
      if (effectiveStatus === "All") return true;
      return status === effectiveStatus;
    });

    if (filtered.length === 0) {
      alert(`No records found for status: "${effectiveStatus}" on ${date}.`);
      return;
    }

    let csvHeader = "Roll No/ID,Student/Teacher Name,Class/Subject,Section,Status,In Time,Out Time,Reason/Remarks,Phone\n";
    let csvRows: string[] = [];

    filtered.forEach((member) => {
      const displayId = memberType === "Student" ? (member.roll || member.id || "") : (member.id || "");
      const typeLabel = memberType === "Student" ? member.class : (memberType === "Teacher" ? (member.subject || "Teacher") : (member.role || "Staff"));
      const record = attendanceMap[`${date}:${member.id}`];
      const status = getCalculatedStatus(record, date);
      const inTime = record?.inTime || "";
      const outTime = record?.outTime || "";
      const remarks = record?.earlyOutReason || record?.remarks || "";
      const phone = (member as any).phone || (member as any).fatherPhone || (member as any).guardianPhone || (member as any).parentPhone || "";

      csvRows.push(
        `"${displayId}","${member.name}","${typeLabel}","${member.section || "A"}","${status}","${inTime}","${outTime}","${remarks}","${phone}"`,
      );
    });

    const csvContent = "data:text/csv;charset=utf-8," + csvHeader + csvRows.join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    const filenameLabel = String(effectiveStatus).replace(/\s+/g, "_");
    link.setAttribute(
      "download",
      `${filenameLabel}_List_${memberType}_${selectedClass ? selectedClass : "All"}_${date}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const printSpecificList = (
    targetStatus: "Absent" | "Late" | "Early Leave" | "Present" | "Not Recorded" | "Current",
  ) => {
    const effectiveStatus = targetStatus === "Current" ? statusFilter : targetStatus;

    let membersToFilter: any[] = [];
    if (memberType === "Student") {
      const isAllClasses = !selectedClass || selectedClass === "All" || selectedClass === "All Classes";
      membersToFilter = !isAllClasses
        ? students.filter(
            (s) =>
              (s.class || "").toLowerCase().trim() === selectedClass.toLowerCase().trim() &&
              (!selectedSection || (s.section || "").toUpperCase().trim() === selectedSection.toUpperCase().trim()),
          )
        : students;
    } else if (memberType === "Teacher") {
      membersToFilter = teachers;
    } else {
      membersToFilter = settings.staffMembers || [];
    }

    const filtered = membersToFilter.filter((member) => {
      const record = attendanceMap[`${date}:${member.id}`];
      const status = getCalculatedStatus(record, date);
      if (effectiveStatus === "All") return true;
      return status === effectiveStatus;
    });

    if (filtered.length === 0) {
      alert(`No records found for status: "${effectiveStatus}" on ${date}.`);
      return;
    }

    const titleMap: Record<string, string> = {
      Absent: "STUDENTS ABSENTEE LIST (अनुपस्थित सूची)",
      Late: "LATE ARRIVALS REGISTER (विलंब आगमन सूची)",
      "Early Leave": "EARLY DEPARTURE LIST (समय पूर्व प्रस्थान सूची)",
      Present: "ATTENDANCE PRESENT REGISTER (उपस्थित छात्र सूची)",
      "Not Recorded": "UNSCANNED / PENDING LIST (अदर्ज सूची)",
      All: "COMPLETE ATTENDANCE RECORD (समग्र हाजिरी सूची)",
    };

    const sheetTitle = titleMap[effectiveStatus] || `${effectiveStatus} Attendance List`;
    const themeColor =
      effectiveStatus === "Absent"
        ? "#dc2626"
        : effectiveStatus === "Late"
          ? "#d97706"
          : effectiveStatus === "Early Leave"
            ? "#7c3aed"
            : effectiveStatus === "Present"
              ? "#16a34a"
              : "#4f46e5";

    let rowsHtml = filtered
      .map((member, index) => {
        const displayId =
          memberType === "Student" ? (member.roll || member.id || "-") : (member.id || "-");
        const record = attendanceMap[`${date}:${member.id}`];
        const status = getCalculatedStatus(record, date);
        const inTime = record?.inTime || "-";
        const outTime = record?.outTime || "-";
        const remarks = record?.earlyOutReason || record?.remarks || "-";
        const phone =
          (member as any).phone ||
          (member as any).fatherPhone ||
          (member as any).guardianPhone ||
          (member as any).parentPhone ||
          "-";

        return `
        <tr>
          <td style="text-align:center;font-weight:bold;">${index + 1}</td>
          <td style="text-align:center;font-weight:bold;">${displayId}</td>
          <td style="font-weight:600;">${member.name}</td>
          <td style="text-align:center;">${member.class || member.subject || "-"} - ${member.section || "A"}</td>
          <td style="text-align:center;"><span style="display:inline-block;padding:2px 8px;border-radius:6px;font-size:10px;font-weight:bold;background:${themeColor}15;color:${themeColor};border:1px solid ${themeColor}40;">${status}</span></td>
          <td style="text-align:center;font-family:monospace;font-size:10px;">${inTime}</td>
          <td style="text-align:center;font-family:monospace;font-size:10px;">${outTime}</td>
          <td style="font-size:10px;">${remarks}</td>
          <td style="text-align:center;font-family:monospace;font-size:10px;">${phone}</td>
        </tr>
      `;
      })
      .join("");

    const printHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>${sheetTitle} - ${date}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
            @media print {
              @page { size: landscape A4; margin: 8mm; }
              body { -webkit-print-color-adjust: exact; print-color-adjust: exact; margin: 0; }
            }
            body { font-family: 'Inter', sans-serif; color: #1e293b; padding: 15px; margin: 0; }
            .header-box { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid ${themeColor}; padding-bottom: 10px; margin-bottom: 12px; }
            .school-name { font-size: 19px; font-weight: 800; color: #0f172a; margin: 0; }
            .school-meta { font-size: 11px; color: #64748b; margin: 3px 0 0 0; }
            .title-badge { background: ${themeColor}; color: #ffffff; padding: 6px 14px; border-radius: 8px; font-size: 13px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; }
            .info-bar { display: flex; gap: 18px; background: #f8fafc; padding: 8px 12px; border-radius: 8px; font-size: 11px; font-weight: 600; color: #475569; margin-bottom: 12px; border: 1px solid #e2e8f0; }
            table { width: 100%; border-collapse: collapse; font-size: 11px; }
            th { background: #f1f5f9; color: #334155; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; padding: 7px 6px; border: 1px solid #cbd5e1; font-size: 10px; }
            td { padding: 6px 6px; border: 1px solid #e2e8f0; }
            tr:nth-child(even) { background-color: #fafbfc; }
            .signatures { display: flex; justify-content: space-between; margin-top: 30px; padding-top: 15px; font-size: 11px; font-weight: 700; color: #475569; }
            .sig-line { width: 180px; border-top: 1px solid #94a3b8; text-align: center; padding-top: 5px; }
          </style>
        </head>
        <body>
          <div class="header-box">
            <div>
              <h1 class="school-name">${settings.schoolName || "Institutional School"}</h1>
              <p class="school-meta">Affiliated & Recognized • Daily Attendance Verification System</p>
            </div>
            <div class="title-badge">${sheetTitle}</div>
          </div>
          <div class="info-bar">
            <span><strong>Date:</strong> ${date}</span>
            <span><strong>Class:</strong> ${selectedClass || "All Classes"}</span>
            ${selectedSection ? `<span><strong>Section:</strong> ${selectedSection}</span>` : ""}
            <span><strong>Category:</strong> ${memberType}</span>
            <span><strong>Count:</strong> ${filtered.length} Records</span>
            <span><strong>Status Filter:</strong> ${effectiveStatus}</span>
          </div>
          <table>
            <thead>
              <tr>
                <th style="width:25px;">#</th>
                <th style="width:65px;">Roll No</th>
                <th>Student Name</th>
                <th style="width:110px;">Class/Section</th>
                <th style="width:90px;">Status</th>
                <th style="width:75px;">In Time</th>
                <th style="width:75px;">Out Time</th>
                <th>Reason / Remarks</th>
                <th style="width:105px;">Guardian Phone</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
          <div class="signatures">
            <div class="sig-line">Class Teacher Signature</div>
            <div class="sig-line">Attendance In-Charge</div>
            <div class="sig-line">Principal / Headmaster</div>
          </div>
        </body>
      </html>
    `;

    const printWin = window.open("", "_blank");
    if (printWin) {
      printWin.document.write(printHtml);
      printWin.document.close();
      printWin.focus();
      setTimeout(() => {
        printWin.print();
      }, 350);
    }
  };

  const exportSpecificListPDF = async (
    targetStatus: "Absent" | "Late" | "Early Leave" | "Present" | "Not Recorded" | "Current",
  ) => {
    const effectiveStatus = targetStatus === "Current" ? statusFilter : targetStatus;

    let membersToFilter: any[] = [];
    if (memberType === "Student") {
      const isAllClasses = !selectedClass || selectedClass === "All" || selectedClass === "All Classes";
      membersToFilter = !isAllClasses
        ? students.filter(
            (s) =>
              (s.class || "").toLowerCase().trim() === selectedClass.toLowerCase().trim() &&
              (!selectedSection || (s.section || "").toUpperCase().trim() === selectedSection.toUpperCase().trim()),
          )
        : students;
    } else if (memberType === "Teacher") {
      membersToFilter = teachers;
    } else {
      membersToFilter = settings.staffMembers || [];
    }

    const filtered = membersToFilter.filter((member) => {
      const record = attendanceMap[`${date}:${member.id}`];
      const status = getCalculatedStatus(record, date);
      if (effectiveStatus === "All") return true;
      return status === effectiveStatus;
    });

    if (filtered.length === 0) {
      alert(`No records found for status: "${effectiveStatus}" on ${date}.`);
      return;
    }

    setIsGeneratingPdf(true);

    try {
      const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
      });

      const schoolName = settings.schoolName || "Bhogamur Jatiya Vidya Niketon";
      const titleMap: Record<string, string> = {
        Absent: "STUDENTS ABSENTEE LIST (अनुपस्थित सूची)",
        Late: "LATE ARRIVALS REGISTER (विलंब आगमन सूची)",
        "Early Leave": "EARLY DEPARTURE LIST (समय पूर्व प्रस्थान सूची)",
        Present: "ATTENDANCE PRESENT REGISTER (उपस्थित छात्र सूची)",
        "Not Recorded": "UNSCANNED / PENDING LIST (अदर्ज सूची)",
        All: "COMPLETE ATTENDANCE RECORD (समग्र हाजिरी सूची)",
      };

      const sheetTitle = titleMap[effectiveStatus] || `${effectiveStatus} Attendance List`;
      const themeColor: [number, number, number] =
        effectiveStatus === "Absent"
          ? [220, 38, 38] // red #dc2626
          : effectiveStatus === "Late"
            ? [217, 119, 6] // amber #d97706
            : effectiveStatus === "Early Leave"
              ? [124, 58, 237] // purple #7c3aed
              : effectiveStatus === "Present"
                ? [22, 163, 74] // green #16a34a
                : [79, 70, 229]; // indigo #4f46e5

      // Top colored banner accent line
      doc.setFillColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.rect(14, 10, 269, 1.5, "F");

      // School Name
      doc.setFont("helvetica", "bold");
      doc.setFontSize(15);
      doc.setTextColor(15, 23, 42);
      doc.text(schoolName.toUpperCase(), 14, 18);

      // Subtitle
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text("Affiliated & Recognized • Daily Attendance Verification System", 14, 23);

      // Status pill badge on top right
      doc.setFillColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.roundedRect(185, 12.5, 98, 10, 2, 2, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(255, 255, 255);
      doc.text(sheetTitle, 234, 19, { align: "center" });

      // Metadata information bar
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.roundedRect(14, 26, 269, 7.5, 1.5, 1.5, "FD");

      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      const metaText = `Date: ${date}   |   Class: ${selectedClass || "All Classes"}   |   Section: ${selectedSection || "All"}   |   Category: ${memberType}   |   Total Count: ${filtered.length} Records   |   Status: ${effectiveStatus}`;
      doc.text(metaText, 17, 31);

      const tableRows = filtered.map((member, index) => {
        const displayId =
          memberType === "Student" ? (member.roll || member.id || "-") : (member.id || "-");
        const record = attendanceMap[`${date}:${member.id}`];
        const status = getCalculatedStatus(record, date);
        const inTime = record?.inTime || "-";
        const outTime = record?.outTime || "-";
        const remarks = record?.earlyOutReason || record?.remarks || "-";
        const phone =
          (member as any).phone ||
          (member as any).fatherPhone ||
          (member as any).guardianPhone ||
          (member as any).parentPhone ||
          "-";

        return [
          String(index + 1),
          String(displayId),
          String(member.name || "-"),
          String(`${member.class || member.subject || "-"} - ${member.section || "A"}`),
          String(status),
          String(inTime),
          String(outTime),
          String(remarks),
          String(phone),
        ];
      });

      autoTable(doc, {
        startY: 36,
        margin: { left: 14, right: 14 },
        head: [
          [
            "#",
            memberType === "Student" ? "Roll No" : "ID",
            "Name",
            "Class / Section",
            "Status",
            "In Time",
            "Out Time",
            "Reason / Remarks",
            "Guardian Phone",
          ],
        ],
        body: tableRows,
        theme: "grid",
        headStyles: {
          fillColor: themeColor,
          textColor: [255, 255, 255],
          fontStyle: "bold",
          fontSize: 8.5,
          halign: "center",
          valign: "middle",
          cellPadding: 2,
        },
        styles: {
          fontSize: 8,
          cellPadding: 2,
          lineColor: [203, 213, 225],
          lineWidth: 0.2,
          valign: "middle",
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },
        columnStyles: {
          0: { halign: "center", cellWidth: 10 },
          1: { halign: "center", fontStyle: "bold", cellWidth: 22 },
          2: { halign: "left", fontStyle: "bold", cellWidth: 50 },
          3: { halign: "center", cellWidth: 32 },
          4: { halign: "center", fontStyle: "bold", cellWidth: 26 },
          5: { halign: "center", cellWidth: 22 },
          6: { halign: "center", cellWidth: 22 },
          7: { halign: "left", cellWidth: 55 },
          8: { halign: "center", cellWidth: 30 },
        },
        didDrawPage: (data) => {
          const pageCount = (doc.internal as any).getNumberOfPages();
          doc.setFontSize(7.5);
          doc.setFont("helvetica", "normal");
          doc.setTextColor(148, 163, 184);
          doc.text(
            `Page ${data.pageNumber} of ${pageCount} • Official Record • ${schoolName} • Printed: ${new Date().toLocaleDateString()}`,
            14,
            doc.internal.pageSize.getHeight() - 6,
          );
        },
      });

      // Signature section on the last page
      const lastY = (doc as any).lastAutoTable?.finalY || 160;
      const pageHeight = doc.internal.pageSize.getHeight();

      let signY = lastY + 22;
      if (signY > pageHeight - 16) {
        doc.addPage();
        signY = 30;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.3);

      // 3 signature lines
      doc.line(20, signY, 75, signY);
      doc.text("Class Teacher / In-Charge", 47.5, signY + 4.5, { align: "center" });

      doc.line(120, signY, 175, signY);
      doc.text("Attendance Supervisor", 147.5, signY + 4.5, { align: "center" });

      doc.line(220, signY, 275, signY);
      doc.text("Principal / Headmaster", 247.5, signY + 4.5, { align: "center" });

      const filenameLabel = String(effectiveStatus).replace(/\s+/g, "_");
      const pdfFilename = `${filenameLabel}_List_${memberType}_${selectedClass ? selectedClass : "All"}_${date}.pdf`;
      doc.save(pdfFilename);
    } catch (err) {
      console.error("PDF export error:", err);
      alert("Failed to export PDF. Printing list instead.");
      printSpecificList(targetStatus);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const exportAbsentList = () => {
    exportSpecificList("Absent");
  };

  const exportMonitorList = () => {
    let csvHeader = "ID/Roll,Name,Type,Group/Class,Status,In Time,Out Time,Remarks\n";
    let csvRows: string[] = [];

    if (currentMonitorData.length === 0) {
      alert("No data available to export for the current filters.");
      return;
    }

    currentMonitorData.forEach((member) => {
      const record = attendanceMap[`${date}:${member.id}`];
      const status = getCalculatedStatus(record, date);
      const inTime = record?.inTime || "";
      const outTime = record?.outTime || "";
      const remarks = record?.remarks || "";

      csvRows.push(
        `"${member.roll || member.id}","${member.name}","${member.type}","${member.details}","${status}","${inTime}","${outTime}","${remarks}"`
      );
    });

    const csvContent = "data:text/csv;charset=utf-8," + csvHeader + csvRows.join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `Live_Monitor_List_${monitorStatusFilter}_${date}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const printMonitorList = () => {
    if (currentMonitorData.length === 0) {
      alert("No data available to print for the current filters.");
      return;
    }

    let htmlContent = `
      <html>
        <head>
          <title>Live Monitor Report - ${date}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
            @media print {
              @page {
                size: landscape A4;
                margin: 10mm;
              }
              body {
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
                margin: 0;
              }
              .no-print {
                display: none !important;
              }
              .page-break {
                page-break-before: always;
              }
            }
            body {
              font-family: 'Inter', sans-serif;
              color: #0f172a;
              padding: 20px;
              background: #fff;
            }
            .header {
              text-align: center;
              margin-bottom: 25px;
              border-bottom: 2px solid #e2e8f0;
              padding-bottom: 15px;
            }
            .header h1 {
              margin: 0 0 5px 0;
              font-size: 24px;
              font-weight: 800;
              color: #1e293b;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            .header p {
              margin: 0;
              color: #64748b;
              font-size: 14px;
              font-weight: 500;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 20px;
            }
            th {
              background: #f8fafc;
              color: #334155;
              font-weight: 700;
              text-transform: uppercase;
              font-size: 12px;
              letter-spacing: 0.5px;
              padding: 12px 15px;
              border: 1px solid #cbd5e1;
              text-align: left;
            }
            td {
              padding: 10px 15px;
              border: 1px solid #e2e8f0;
              font-size: 13px;
              color: #1e293b;
              font-weight: 500;
            }
            tr:nth-child(even) {
              background-color: #f8fafc;
            }
            .status-present { color: #059669; font-weight: 700; }
            .status-absent { color: #e11d48; font-weight: 700; }
            .status-late { color: #d97706; font-weight: 700; }
            
            .print-btn-bar {
              background: #f1f5f9;
              padding: 12px 20px;
              border-radius: 8px;
              display: flex;
              justify-content: flex-end;
              gap: 12px;
              margin-bottom: 20px;
              border: 1px solid #e2e8f0;
            }
            .action-btn {
              padding: 8px 16px;
              border: none;
              border-radius: 6px;
              font-size: 13px;
              font-weight: 600;
              cursor: pointer;
              background: #1e293b;
              color: white;
            }
            .close-btn {
              background: #fff;
              color: #334155;
              border: 1px solid #cbd5e1;
            }
          </style>
        </head>
        <body>
          <div class="print-btn-bar no-print">
            <span style="font-size: 13px; color: #1e40af; margin-right: auto; font-weight: 700;">
              Live Monitor Report (A4 Landscape)
            </span>
            <button class="action-btn close-btn" onclick="window.close()">Close</button>
            <button class="action-btn" onclick="window.print()">Print / Save PDF</button>
          </div>
          
          <div class="header">
            <h1>Live Attendance Monitor</h1>
            <p>Report Date: ${date} | Status Filter: ${monitorStatusFilter}</p>
          </div>

          <table>
            <thead>
              <tr>
                <th>ID/Roll</th>
                <th>Name</th>
                <th>Category</th>
                <th>Class/Role</th>
                <th>Status</th>
                <th>In Time</th>
                <th>Out Time</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
    `;

    currentMonitorData.forEach((member) => {
      const record = attendanceMap[`${date}:${member.id}`];
      const status = getCalculatedStatus(record, date);
      const inTime = record?.inTime || "";
      const outTime = record?.outTime || "";
      const remarks = record?.remarks || "";

      let statusClass = "";
      if (status === "Present") statusClass = "status-present";
      if (status === "Absent") statusClass = "status-absent";
      if (status === "Late") statusClass = "status-late";

      htmlContent += `
        <tr>
          <td>${member.roll || member.id || "-"}</td>
          <td style="font-weight: 700;">${member.name}</td>
          <td>${member.type}</td>
          <td>${member.details || "-"}</td>
          <td class="${statusClass}">${status || "-"}</td>
          <td>${inTime || "-"}</td>
          <td>${outTime || "-"}</td>
          <td>${remarks || "-"}</td>
        </tr>
      `;
    });

    htmlContent += `
            </tbody>
          </table>
          <div style="margin-top: 30px; font-size: 12px; color: #64748b; text-align: center;">
            <p>End of Report</p>
          </div>
        </body>
      </html>
    `;

    const win = window.open("", "", "width=1200,height=800");
    if (win) {
      win.document.write(htmlContent);
      win.document.close();
      setTimeout(() => {
        win.print();
      }, 500);
    }
  };

  const printClassList = () => {
    let htmlContent = `
      <html>
        <head>
          <title>Class List</title>
          <style>
            body { font-family: sans-serif; padding: 20px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ccc; padding: 10px; text-align: left; }
            th { background-color: #f8fafc; font-weight: bold; }
            .header { text-align: center; margin-bottom: 20px; }
          </style>
        </head>
        <body>
          <div class="header">
            <h2>${selectedClass ? selectedClass + " - " : "All Classes "}Attendance Sheet</h2>
            <p>Date: ${format(new Date(date), "MMMM dd, yyyy")}</p>
          </div>
          <table>
            <thead>
              <tr>
                <th style="width: 10%">Roll No</th>
                <th style="width: 40%">Student Name</th>
                <th style="width: 20%">Class / Section</th>
                <th style="width: 30%">Attendance / Signature</th>
              </tr>
            </thead>
            <tbody>
    `;

    const studentsToPrint = selectedClass
      ? students.filter((s) => s.class === selectedClass)
      : students;

    studentsToPrint.forEach((student) => {
      htmlContent += `
        <tr>
          <td>${student.roll || "-"}</td>
          <td><b>${student.name}</b></td>
          <td>${student.class}${student.section ? " - " + student.section : ""}</td>
          <td></td>
        </tr>
      `;
    });

    htmlContent += `
            </tbody>
          </table>
        </body>
      </html>
    `;

    const win = window.open("", "_blank");
    if (win) {
      win.document.write(htmlContent);
      win.document.close();
      win.print();
    }
  };

  const printMonthlyRegister = (monthVal: number, yearVal: number, teacherName: string, classVal: string, sectionVal: string, targetType: "Student" | "Teacher") => {
    const totalDays = new Date(yearVal, monthVal + 1, 0).getDate();
    const weekdayShorts = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
    
    const daysArray = [];
    for (let d = 1; d <= totalDays; d++) {
      const curDate = new Date(yearVal, monthVal, d);
      const dayName = weekdayShorts[curDate.getDay()];
      const dateStr = `${yearVal}-${String(monthVal + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      daysArray.push({
        dayNum: d,
        dayName: dayName,
        dateStr: dateStr
      });
    }

    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    const monthName = monthNames[monthVal];

    let membersList: any[] = [];
    let titleSubject = "";
    if (targetType === "Student") {
      membersList = students.filter((s) => s.class === classVal && (!sectionVal || s.section === sectionVal));
      membersList.sort((a, b) => {
        const rA = parseInt(a.roll) || 999;
        const rB = parseInt(b.roll) || 999;
        if (rA !== rB) return rA - rB;
        return a.name.localeCompare(b.name);
      });
      titleSubject = `Class: ${classVal}${sectionVal ? ' - Section ' + sectionVal : ''}`;
    } else {
      membersList = [...teachers].sort((a, b) => a.name.localeCompare(b.name));
      titleSubject = "Faculty / Teachers";
    }

    let tableRowsHtml = "";

    membersList.forEach((member, index) => {
      let presentCount = 0;
      let absentCount = 0;
      let lateCount = 0;
      let dailyStatusCells = "";
      
      daysArray.forEach((day) => {
        const record = attendanceMap[`${day.dateStr}:${member.id}`];
        let statusSymbol = "";
        let cellClass = "";
        
        if (record && record.status) {
          if (record.status === "Present") {
            statusSymbol = "P";
            presentCount++;
            cellClass = "p-cell";
          } else if (record.status === "Absent") {
            statusSymbol = "A";
            absentCount++;
            cellClass = "a-cell";
          } else if (record.status === "Late") {
            statusSymbol = "L";
            lateCount++;
            cellClass = "l-cell";
          }
        } else {
          const isSunday = day.dayName === "Su";
          if (isSunday) {
            statusSymbol = "Su";
            cellClass = "sunday-col";
          } else {
            statusSymbol = "";
            cellClass = "";
          }
        }

        dailyStatusCells += `<td class="${cellClass}">${statusSymbol}</td>`;
      });

      const displayRollOrId = targetType === "Student" ? (member.roll || index + 1) : (member.id || index + 1);

      tableRowsHtml += `
        <tr>
          <td class="roll-col">${displayRollOrId}</td>
          <td class="name-col">${member.name}</td>
          ${dailyStatusCells}
          <td class="total-col p-total">${presentCount}</td>
          <td class="total-col a-total">${absentCount}</td>
          <td class="total-col l-total">${lateCount}</td>
        </tr>
      `;
    });

    const displaySchoolName = settings.schoolName || "Bhogamur Jatiya Vidya Niketon";
    const logoImgUrl = settings.logoUrl || "";

    let htmlContent = `
      <html>
        <head>
          <title>Monthly Attendance Register - ${monthName} ${yearVal}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
            @media print {
              @page {
                size: landscape;
                margin: 5mm 8mm 5mm 8mm;
              }
              body {
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
                color: #000;
              }
              .no-print {
                display: none !important;
              }
            }
            body {
              font-family: 'Inter', -apple-system, sans-serif;
              font-size: 10px;
              margin: 0;
              padding: 15px;
              color: #1e293b;
              background-color: #fff;
            }
            .header-container {
              display: flex;
              justify-content: space-between;
              align-items: center;
              margin-bottom: 20px;
              border-bottom: 2px solid #cbd5e1;
              padding-bottom: 12px;
            }
            .school-title {
              font-size: 22px;
              font-weight: 800;
              text-transform: uppercase;
              letter-spacing: 0.5px;
              margin: 0;
              color: #0f172a;
            }
            .register-subtitle {
              font-size: 14px;
              font-weight: 600;
              margin: 4px 0 0 0;
              color: #475569;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            .meta-info {
              font-size: 11px;
              font-weight: 700;
              display: flex;
              gap: 15px;
              margin-top: 10px;
            }
            .meta-info-item {
              padding: 4px 10px;
              border-radius: 4px;
              border: 1px solid #e2e8f0;
              background-color: #f8fafc;
              color: #334155;
            }
            .meta-info-item span {
              color: #64748b;
              font-weight: 600;
              margin-right: 6px;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 15px;
              border: 1px solid #cbd5e1;
            }
            th, td {
              border: 1px solid #cbd5e1;
              padding: 4px 2px;
              text-align: center;
              font-size: 8.5px;
              line-height: 1.2;
            }
            th {
              background-color: #f1f5f9;
              font-weight: 700;
              color: #1e293b;
              text-transform: uppercase;
              font-size: 8px;
            }
            .main-head {
              font-size: 9px;
              padding: 6px 3px;
              background-color: #e2e8f0;
            }
            .name-col {
              text-align: left;
              padding-left: 8px;
              font-weight: 600;
              white-space: nowrap;
              min-width: 150px;
              color: #0f172a;
              border-right: 2px solid #cbd5e1 !important;
            }
            .roll-col {
              font-weight: 700;
              min-width: 40px;
              background-color: #f8fafc;
              border-right: 1.5px solid #e2e8f0;
            }
            /* Colors highlighting style for symbols */
            .p-cell {
              color: #15803d !important;
              font-weight: 800;
              font-size: 10px;
            }
            .a-cell {
              color: #b91c1c !important;
              font-weight: 800;
              font-size: 10px;
              background-color: #fef2f2 !important;
            }
            .l-cell {
              color: #b45309 !important;
              font-weight: 800;
              font-size: 10px;
            }
            .sunday-col {
              background-color: #f8fafc !important; 
              color: #64748b !important;
              font-size: 9px;
            }
            .sunday-header {
              background-color: #e2e8f0 !important;
              color: #475569 !important;
            }
            .total-col {
              font-weight: 800;
              min-width: 38px;
              font-size: 9.5px;
              border-left: 1.5px solid #cbd5e1;
            }
            .p-total {
              color: #15803d !important;
              background-color: #f0fdf4 !important;
            }
            .a-total {
              color: #b91c1c !important;
              background-color: #fef2f2 !important;
            }
            .l-total {
              color: #b45309 !important;
              background-color: #fffbeb !important;
            }
            .footer-sign {
              display: flex;
              justify-content: space-between;
              margin-top: 50px;
              padding: 0 40px;
            }
            .signature-box {
              border-top: 1px solid #475569;
              width: 180px;
              text-align: center;
              padding-top: 6px;
              font-size: 11px;
              font-weight: 600;
              color: #334155;
            }
            .print-btn-bar {
              background: #f1f5f9;
              padding: 12px 20px;
              border-bottom: 2px solid #cbd5e1;
              display: flex;
              gap: 12px;
              justify-content: flex-end;
              align-items: center;
              font-family: sans-serif;
              border-radius: 8px;
              margin-bottom: 15px;
            }
            .action-btn {
              background: #2563eb;
              color: white;
              border: none;
              padding: 8px 16px;
              border-radius: 8px;
              font-size: 12.5px;
              font-weight: bold;
              cursor: pointer;
              box-shadow: 0 2px 4px rgba(37, 99, 235, 0.2);
              transition: all 0.2s;
            }
            .action-btn:hover {
              background: #1d4ed8;
              transform: translateY(-1px);
            }
            .close-btn {
              background: white;
              color: #475569;
              border: 1px solid #cbd5e1;
              box-shadow: none;
            }
            .close-btn:hover {
              background: #e2e8f0;
              color: #0f172a;
            }
            /* Row zebra coloring */
            tr:nth-child(even) {
              background-color: #f8fafc;
            }
            tr:hover {
              background-color: #f1f5f9;
            }
          </style>
        </head>
        <body>
          <div class="print-btn-bar no-print">
            <span style="font-size: 13px; color: #1e40af; margin-right: auto; font-weight: 700; display: flex; align-items: center; gap: 6px;">
              🌈 Printable Landscape Attendance Ledger Sheet
            </span>
            <button class="action-btn close-btn" onclick="window.close()">Close</button>
            <button class="action-btn" onclick="window.print()">Print Ledger / Save as PDF</button>
          </div>
          
          <div class="header-container">
            <div>
              <h1 class="school-title">${displaySchoolName}</h1>
              <h2 class="register-subtitle">Monthly Attendance Register Ledger</h2>
              
              <div class="meta-info">
                <div class="meta-info-item"><span>Month:</span>${monthName} ${yearVal}</div>
                ${targetType === "Teacher" ? "" : `<div class="meta-info-item"><span>T. Name:</span>${teacherName || "N/A"}</div>`}
                <div class="meta-info-item"><span>Category / Section:</span>${titleSubject}</div>
              </div>
            </div>
            ${logoImgUrl ? `<img src="${logoImgUrl}" alt="School Logo" style="height: 48px; object-fit: contain; filter: drop-shadow(0px 2px 4px rgba(0,0,0,0.1));" onerror="this.style.display='none'" />` : ''}
          </div>

          <table>
            <thead>
              <tr>
                <th rowspan="2" class="main-head roll-col">${targetType === "Student" ? "Roll No" : "ID"}</th>
                <th rowspan="2" class="main-head name-col">${targetType === "Student" ? "Student Name" : "Name"}</th>
                ${daysArray.map(day => `<th class="main-head ${day.dayName === 'Su' ? 'sunday-header' : ''}">${day.dayNum}</th>`).join('')}
                <th rowspan="2" class="main-head total-col p-total" title="Total Present">P</th>
                <th rowspan="2" class="main-head total-col a-total" title="Total Absent">A</th>
                <th rowspan="2" class="main-head total-col l-total" title="Total Late">L</th>
              </tr>
              <tr>
                ${daysArray.map(day => `<th class="${day.dayName === 'Su' ? 'sunday-header' : ''}" style="font-size: 7px; padding: 2px 1px;">${day.dayName}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${tableRowsHtml}
            </tbody>
          </table>

          <div class="footer-sign">
            <div class="signature-box">Verified By Signature</div>
            <div class="signature-box">Principal / Auth. Signature</div>
          </div>
        </body>
      </html>
    `;

    const win = window.open("", "_blank");
    if (win) {
      win.document.write(htmlContent);
      win.document.close();
      setTimeout(() => {
        win.print();
      }, 500);
    }
  };

  const printMonthlyEarlyOutRegister = (monthVal: number, yearVal: number, teacherName: string, classVal: string, sectionVal: string, targetType: "Student" | "Teacher") => {
    const totalDays = new Date(yearVal, monthVal + 1, 0).getDate();
    const weekdayShorts = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
    
    const daysArray = [];
    for (let d = 1; d <= totalDays; d++) {
      const curDate = new Date(yearVal, monthVal, d);
      daysArray.push({
        dayNum: d,
        dayName: weekdayShorts[curDate.getDay()],
        dateStr: `${yearVal}-${String(monthVal + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      });
    }

    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    const monthName = monthNames[monthVal];

    let membersList: any[] = [];
    let titleSubject = "";
    if (targetType === "Student") {
      membersList = students.filter((s) => s.class === classVal && (!sectionVal || s.section === sectionVal));
      membersList.sort((a, b) => {
        const rA = parseInt(a.roll) || 999;
        const rB = parseInt(b.roll) || 999;
        if (rA !== rB) return rA - rB;
        return a.name.localeCompare(b.name);
      });
      titleSubject = `Class: ${classVal}${sectionVal ? ' - Section ' + sectionVal : ''}`;
    } else {
      membersList = [...teachers].sort((a, b) => a.name.localeCompare(b.name));
      titleSubject = "Faculty / Teachers";
    }

    const earlyOutEvents: {
      date: string;
      id: string;
      name: string;
      rollOrId: string | number;
      outTime: string;
      reason: string;
    }[] = [];

    membersList.forEach((member, index) => {
      const displayRollOrId = targetType === "Student" ? (member.roll || index + 1) : (member.id || index + 1);
      
      daysArray.forEach((day) => {
        const record = attendanceMap[`${day.dateStr}:${member.id}`];
        if (record) {
          const timing = resolveForClass(member.class);
          const isEarly = record.status === "EARLY LEAVE" || !!record.earlyOutReason || (record.outTime && record.outTime < timing.earlyLeaveCutoff);
          if (isEarly) {
            earlyOutEvents.push({
              date: day.dateStr,
              id: member.id,
              name: member.name,
              rollOrId: displayRollOrId,
              outTime: record.outTime || `Before ${formatTime12h(timing.earlyLeaveCutoff)}`,
              reason: record.earlyOutReason || record.remarks || "Early Departure"
            });
          }
        }
      });
    });

    let tableRowsHtml = "";
    if (earlyOutEvents.length === 0) {
      tableRowsHtml = `
        <tr>
          <td colspan="5" style="padding: 30px; text-align: center; color: #64748b; font-size: 13px; font-weight: bold;">
            🎉 No Early Out records registered for this month!
          </td>
        </tr>
      `;
    } else {
      earlyOutEvents.sort((a, b) => a.date.localeCompare(b.date));
      earlyOutEvents.forEach((ev) => {
        tableRowsHtml += `
          <tr>
            <td style="font-weight: 700; color: #0f172a; padding: 10px 8px;">${ev.date}</td>
            <td style="font-weight: 700; background-color: #f8fafc; padding: 10px 8px;">${ev.rollOrId}</td>
            <td style="text-align: left; font-weight: 600; padding: 10px 8px; color: #1e293b;">${ev.name}</td>
            <td style="font-weight: bold; color: #0f766e; padding: 10px 8px;">${ev.outTime}</td>
            <td style="text-align: left; padding: 10px 8px; color: #475569; font-style: italic;">${ev.reason}</td>
          </tr>
        `;
      });
    }

    const displaySchoolName = settings.schoolName || "Bhogamur Jatiya Vidya Niketon";
    const logoImgUrl = settings.logoUrl || "";

    let htmlContent = `
      <html>
        <head>
          <title>Monthly Early Out Report - ${monthName} ${yearVal}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
            @media print {
              @page {
                size: portrait;
                margin: 10mm 15mm 10mm 15mm;
              }
              body {
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
                color: #000;
              }
              .no-print {
                display: none !important;
              }
            }
            body {
              font-family: 'Inter', -apple-system, sans-serif;
              font-size: 11px;
              margin: 0;
              padding: 20px;
              color: #1e293b;
              background-color: #fff;
            }
            .header-container {
              display: flex;
              justify-content: space-between;
              align-items: center;
              margin-bottom: 25px;
              border-bottom: 3px solid #0f766e;
              padding-bottom: 15px;
            }
            .school-title {
              font-size: 24px;
              font-weight: 800;
              text-transform: uppercase;
              letter-spacing: 0.5px;
              margin: 0;
              color: #0f172a;
            }
            .register-subtitle {
              font-size: 15px;
              font-weight: 700;
              margin: 4px 0 0 0;
              color: #0f766e;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            .meta-info {
              font-size: 11px;
              font-weight: 700;
              display: flex;
              gap: 15px;
              margin-top: 10px;
            }
            .meta-info-item {
              padding: 5px 12px;
              border-radius: 6px;
              border: 1px solid #ccfbf1;
              background-color: #f0fdfa;
              color: #115e59;
            }
            .meta-info-item span {
              color: #0d9488;
              font-weight: 600;
              margin-right: 6px;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 15px;
              border: 1px solid #cbd5e1;
            }
            th, td {
              border: 1px solid #cbd5e1;
              padding: 8px 10px;
              text-align: center;
              font-size: 11px;
              line-height: 1.4;
            }
            th {
              background-color: #f1f5f9;
              font-weight: 700;
              color: #334155;
              text-transform: uppercase;
              font-size: 10px;
              border-bottom: 2px solid #cbd5e1;
            }
            .footer-sign {
              display: flex;
              justify-content: space-between;
              margin-top: 60px;
              padding: 0 40px;
            }
            .signature-box {
              border-top: 1px solid #475569;
              width: 200px;
              text-align: center;
              padding-top: 8px;
              font-size: 11px;
              font-weight: 600;
              color: #334155;
            }
            .print-btn-bar {
              background: #f1f5f9;
              padding: 12px 20px;
              border-bottom: 2px solid #cbd5e1;
              display: flex;
              gap: 12px;
              justify-content: flex-end;
              align-items: center;
              font-family: sans-serif;
              border-radius: 8px;
              margin-bottom: 20px;
            }
            .action-btn {
              background: #0d9488;
              color: white;
              border: none;
              padding: 8px 16px;
              border-radius: 8px;
              font-size: 12.5px;
              font-weight: bold;
              cursor: pointer;
              box-shadow: 0 2px 4px rgba(13, 148, 136, 0.2);
              transition: all 0.2s;
            }
            .action-btn:hover {
              background: #0f766e;
              transform: translateY(-1px);
            }
            .close-btn {
              background: white;
              color: #475569;
              border: 1px solid #cbd5e1;
              box-shadow: none;
            }
            .close-btn:hover {
              background: #e2e8f0;
              color: #0f172a;
            }
            tr:nth-child(even) {
              background-color: #fcfdfd;
            }
            tr:hover {
              background-color: #f0fdfa;
            }
          </style>
        </head>
        <body>
          <div class="print-btn-bar no-print">
            <span style="font-size: 13px; color: #0d9488; margin-right: auto; font-weight: 700; display: flex; align-items: center; gap: 6px;">
              🚪 Monthly Early Out (शीघ्र प्रस्थान/छुट्टी) Report 
            </span>
            <button class="action-btn close-btn" onclick="window.close()">Close</button>
            <button class="action-btn" onclick="window.print()">Print Report / Save as PDF</button>
          </div>
          
          <div class="header-container">
            <div>
              <h1 class="school-title">${displaySchoolName}</h1>
              <h2 class="register-subtitle">Monthly Early Out Register Report</h2>
              
              <div class="meta-info">
                <div class="meta-info-item"><span>Month:</span>${monthName} ${yearVal}</div>
                ${targetType === "Teacher" ? "" : `<div class="meta-info-item"><span>T. Name:</span>${teacherName || "N/A"}</div>`}
                <div class="meta-info-item"><span>Category / Section:</span>${titleSubject}</div>
              </div>
            </div>
            ${logoImgUrl ? `<img src="${logoImgUrl}" alt="School Logo" style="height: 52px; object-fit: contain; filter: drop-shadow(0px 2px 4px rgba(0,0,0,0.1));" onerror="this.style.display='none'" />` : ''}
          </div>

          <table>
            <thead>
              <tr>
                <th style="width: 15%">Date (दिनांक)</th>
                <th style="width: 12%">${targetType === "Student" ? "Roll No" : "ID"}</th>
                <th style="width: 25%">Name (नाम)</th>
                <th style="width: 15%">Out Time (जाने का समय)</th>
                <th>Reason / Remarks (कारण / टिप्पणी)</th>
              </tr>
            </thead>
            <tbody>
              ${tableRowsHtml}
            </tbody>
          </table>

          <div class="footer-sign">
            <div class="signature-box">Verified By Signature</div>
            <div class="signature-box">Principal / Auth. Signature</div>
          </div>
        </body>
      </html>
    `;

    const win = window.open("", "_blank");
    if (win) {
      win.document.write(htmlContent);
      win.document.close();
      setTimeout(() => {
        win.print();
      }, 500);
    }
  };

  const exportMonthlyEarlyOutCSV = (monthVal: number, yearVal: number, teacherName: string, classVal: string, sectionVal: string, targetType: "Student" | "Teacher") => {
    const totalDays = new Date(yearVal, monthVal + 1, 0).getDate();
    const weekdayShorts = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
    
    const daysArray = [];
    for (let d = 1; d <= totalDays; d++) {
      const curDate = new Date(yearVal, monthVal, d);
      daysArray.push({
        num: d,
        day: weekdayShorts[curDate.getDay()],
        dateStr: `${yearVal}-${String(monthVal + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      });
    }

    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    const monthName = monthNames[monthVal];

    let csvContent = `MONTHLY EARLY OUT REPORT (शीघ्र प्रस्थान सूची) - ${monthName.toUpperCase()} ${yearVal}\n`;
    csvContent += `School Name,${settings.schoolName || "Bhogamur Jatiya Vidya Niketon"}\n`;
    csvContent += `T. Name,${teacherName || "N/A"}\n`;
    if (targetType === "Student") {
        csvContent += `Category / Subject,Class ${classVal}${sectionVal ? ' - Section ' + sectionVal : ''}\n\n`;
    } else {
        csvContent += `Category / Subject,Faculty & Teachers\n\n`;
    }

    csvContent += `"Date (दिनांक)","${targetType === "Student" ? "Roll No" : "ID"}","Name (नाम)","Out Time (जाने का समय)","Reason / Remarks (कारण)"\n`;

    let membersList: any[] = [];
    if (targetType === "Student") {
      membersList = students.filter((s) => s.class === classVal && (!sectionVal || s.section === sectionVal));
      membersList.sort((a, b) => (parseInt(a.roll) || 999) - (parseInt(b.roll) || 999));
    } else {
      membersList = [...teachers].sort((a,b) => a.name.localeCompare(b.name));
    }

    const earlyOutEvents: {
      date: string;
      rollOrId: string | number;
      name: string;
      outTime: string;
      reason: string;
    }[] = [];

    membersList.forEach((member, index) => {
      const displayRollOrId = targetType === "Student" ? (member.roll || index + 1) : (member.id || index + 1);
      
      daysArray.forEach((day) => {
        const record = attendanceMap[`${day.dateStr}:${member.id}`];
        if (record) {
          const timing = resolveForClass(member.class);
          const isEarly = record.status === "EARLY LEAVE" || !!record.earlyOutReason || (record.outTime && record.outTime < timing.earlyLeaveCutoff);
          if (isEarly) {
            earlyOutEvents.push({
              date: day.dateStr,
              rollOrId: displayRollOrId,
              name: member.name,
              outTime: record.outTime || `Before ${formatTime12h(timing.earlyLeaveCutoff)}`,
              reason: record.earlyOutReason || record.remarks || "Early Departure"
            });
          }
        }
      });
    });

    if (earlyOutEvents.length === 0) {
      csvContent += `"No early leave records found for this period"\n`;
    } else {
      earlyOutEvents.sort((a, b) => a.date.localeCompare(b.date));
      earlyOutEvents.forEach((ev) => {
        csvContent += `"${ev.date}","${ev.rollOrId}","${ev.name}","${ev.outTime}","${ev.reason}"\n`;
      });
    }

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const encodedUri = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `Monthly_EarlyOuts_${monthName}_${yearVal}_${targetType === "Student" ? classVal : targetType}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportMonthlyRegisterCSV = (monthVal: number, yearVal: number, teacherName: string, classVal: string, sectionVal: string, targetType: "Student" | "Teacher") => {
    const totalDays = new Date(yearVal, monthVal + 1, 0).getDate();
    const weekdayShorts = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
    
    const daysArray = [];
    for (let d = 1; d <= totalDays; d++) {
      const curDate = new Date(yearVal, monthVal, d);
      daysArray.push({
        num: d,
        day: weekdayShorts[curDate.getDay()],
        dateStr: `${yearVal}-${String(monthVal + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      });
    }

    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    const monthName = monthNames[monthVal];

    let csvContent = `MONTHLY ATTENDANCE REGISTER - ${monthName.toUpperCase()} ${yearVal}\n`;
    csvContent += `School Name,${settings.schoolName || "Bhogamur Jatiya Vidya Niketon"}\n`;
    csvContent += `T. Name,${teacherName || "N/A"}\n`;
    if (targetType === "Student") {
        csvContent += `Category / Subject,Class ${classVal}${sectionVal ? ' - Section ' + sectionVal : ''}\n\n`;
    } else {
        csvContent += `Category / Subject,Faculty & Teachers\n\n`;
    }

    const row1 = [targetType === "Student" ? "Roll No" : "ID", targetType === "Student" ? "Student Name" : "Teacher Name"];
    daysArray.forEach(d => row1.push(String(d.num)));
    row1.push("Total Present", "Total Absent", "Total Late");
    csvContent += row1.map(cell => `"${cell}"`).join(",") + "\n";

    const row2 = ["", ""];
    daysArray.forEach(d => row2.push(d.day));
    row2.push("", "", "");
    csvContent += row2.map(cell => `"${cell}"`).join(",") + "\n";

    let membersList: any[] = [];
    if (targetType === "Student") {
      membersList = students.filter((s) => s.class === classVal && (!sectionVal || s.section === sectionVal));
      membersList.sort((a, b) => (parseInt(a.roll) || 999) - (parseInt(b.roll) || 999));
    } else {
      membersList = [...teachers].sort((a,b) => a.name.localeCompare(b.name));
    }

    membersList.forEach((member, index) => {
      const rowData = [targetType === "Student" ? (member.roll || index + 1) : (member.id || index + 1), member.name];
      let presentCount = 0;
      let absentCount = 0;
      let lateCount = 0;

      daysArray.forEach((day) => {
        const record = attendanceMap[`${day.dateStr}:${member.id}`];
        let symbol = "";
        if (record && record.status) {
          if (record.status === "Present") {
            symbol = "P";
            presentCount++;
          } else if (record.status === "Absent") {
            symbol = "A";
            absentCount++;
          } else if (record.status === "Late") {
            symbol = "L";
            lateCount++;
          }
        } else if (day.day === "Su") {
          symbol = "Su";
        }
        rowData.push(symbol);
      });

      rowData.push(String(presentCount), String(absentCount), String(lateCount));
      csvContent += rowData.map(cell => `"${cell}"`).join(",") + "\n";
    });

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const encodedUri = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `Monthly_Register_${monthName}_${yearVal}_${targetType === "Student" ? classVal : targetType}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const openEditModal = (record: any) => {
    setEditRecord({ ...record });
    setIsEditModalOpen(true);
  };

  const handleModalChange = (field: string, value: string) => {
    setEditRecord((prev: any) => ({ ...prev, [field]: value }));
  };

  const saveEditModal = () => {
    setAttendanceData((prev) =>
      prev.map((record) => {
        if (record.id === editRecord.id) {
          return {
            ...editRecord,
            present: parseInt(editRecord.present) || 0,
            absent: parseInt(editRecord.absent) || 0,
            late: parseInt(editRecord.late) || 0,
          };
        }
        return record;
      }),
    );
    setIsEditModalOpen(false);
    setEditRecord(null);
  };

  return (
    <div className="flex flex-col gap-3 sm:gap-5 animate-fade-in">
      {activeTab !== "qr" && (
      <div className="order-2 flex flex-wrap items-center justify-end gap-2">
        {activeTab === "overview" && (
          <div ref={timingMenuRef} className="relative w-full sm:w-auto">
            <button
              type="button"
              onClick={() => {
                setIsToolsMenuOpen(false);
                setIsTimingMenuOpen((prev) => !prev);
              }}
              aria-expanded={isTimingMenuOpen}
              className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-between sm:justify-center gap-2.5 px-4 py-2 rounded-xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 hover:from-slate-800 hover:to-indigo-900 text-white text-xs sm:text-sm font-bold shadow-sm border border-indigo-700/60 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="inline-flex items-center gap-2">
                <Clock className="w-4 h-4 text-cyan-300 shrink-0" />
                <span>Timing</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-md bg-indigo-900/70 border border-indigo-500/40 text-[10px] font-semibold tabular-nums text-cyan-200">
                  {timingConfig.isExamMode
                    ? "Exam Mode"
                    : `${formatTime12h(timingConfig.schoolStartTime)} – ${formatTime12h(timingConfig.closingTime)}`}
                </span>
                <ChevronDown
                  className={cn(
                    "w-4 h-4 text-cyan-300 transition-transform duration-200",
                    isTimingMenuOpen ? "rotate-180" : ""
                  )}
                />
              </span>
            </button>

            {isTimingMenuOpen && (
              <div className="absolute right-0 mt-2 w-full sm:w-[370px] rounded-2xl bg-slate-950 text-white border border-indigo-500/40 shadow-2xl z-50 overflow-hidden animate-fade-in">
                <div className="px-4 py-3 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border-b border-indigo-800/60 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase font-black tracking-wider text-cyan-300">
                      Timing
                    </div>
                    <div className="text-xs font-bold text-white truncate">
                      {timingConfig.activeSessionName}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {timingConfig.isExamMode && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-400/20 text-amber-300 border border-amber-400/30 inline-flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-amber-300" />
                        Exam
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsTimingMenuOpen(false)}
                      className="p-1 rounded-lg hover:bg-white/10 text-indigo-200 cursor-pointer"
                      aria-label="Close timing schedule"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-3.5 space-y-3">
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl bg-slate-900/90 border border-indigo-900/60 px-3 py-2">
                      <div className="text-[10px] uppercase font-bold tracking-wide text-indigo-300/80">
                        Entry Starts
                      </div>
                      <div className="text-sm font-bold font-mono tabular-nums text-white mt-0.5">
                        {formatTime12h(timingConfig.schoolStartTime)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-900/90 border border-indigo-900/60 px-3 py-2">
                      <div className="text-[10px] uppercase font-bold tracking-wide text-indigo-300/80">
                        Late After
                      </div>
                      <div className="text-sm font-bold font-mono tabular-nums text-amber-300 mt-0.5">
                        {formatTime12h(timingConfig.lateCutoff)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-900/90 border border-indigo-900/60 px-3 py-2">
                      <div className="text-[10px] uppercase font-bold tracking-wide text-indigo-300/80">
                        Early Leave Cutoff
                      </div>
                      <div className="text-sm font-bold font-mono tabular-nums text-purple-300 mt-0.5">
                        {formatTime12h(timingConfig.earlyLeaveCutoff)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-900/90 border border-indigo-900/60 px-3 py-2">
                      <div className="text-[10px] uppercase font-bold tracking-wide text-indigo-300/80">
                        Official Dismissal
                      </div>
                      <div className="text-sm font-bold font-mono tabular-nums text-white mt-0.5">
                        {formatTime12h(timingConfig.closingTime)}
                      </div>
                    </div>
                  </div>

                  {timingConfig.classOverrides.length > 0 && (
                    <div className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] font-bold text-emerald-300">
                      {timingConfig.classOverrides.length} Class Shifts Active
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsTimingMenuOpen(false);
                      setIsTimeManagerModalOpen(true);
                    }}
                    className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white text-xs font-bold transition-all cursor-pointer border border-cyan-400/40 shadow-sm"
                  >
                    <Clock className="w-4 h-4" />
                    <span>Adjust Timings</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div ref={toolsMenuRef} className="relative w-full sm:w-auto">
          <button
            type="button"
            onClick={() => {
              setIsTimingMenuOpen(false);
              setIsToolsMenuOpen((prev) => !prev);
            }}
            aria-expanded={isToolsMenuOpen}
            className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-between sm:justify-center gap-2.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 hover:from-indigo-700 hover:to-fuchsia-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-cyan-200 shrink-0" />
              <span>Tools, Lists &amp; Exports</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-md bg-white/15 border border-white/25 text-[10px] font-semibold tabular-nums text-indigo-50">
                {timingConfig.isExamMode ? "Exam 4:30 PM" : formatTime12h(timingConfig.closingTime)}
              </span>
              <ChevronDown
                className={cn(
                  "w-4 h-4 transition-transform duration-200",
                  isToolsMenuOpen ? "rotate-180" : ""
                )}
              />
            </span>
          </button>

          {isToolsMenuOpen && (
            <div className="absolute right-0 mt-2 w-full sm:w-[410px] rounded-2xl bg-white border border-slate-200 shadow-2xl z-50 overflow-hidden animate-fade-in">
              {/* Compact Header Strip */}
              <div className="px-4 py-2.5 bg-gradient-to-r from-slate-900 via-indigo-950 to-violet-950 text-white flex items-center justify-between gap-2">
                <span className="text-xs font-bold tracking-wide">
                  Attendance Tools &amp; Quick Exports
                </span>
                <button
                  type="button"
                  onClick={() => setIsToolsMenuOpen(false)}
                  className="p-1 rounded-lg hover:bg-white/15 text-slate-300 hover:text-white transition-colors cursor-pointer"
                  aria-label="Close menu"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Economical 2-Col Quick Actions Grid */}
              <div className="p-3 bg-slate-50/70 grid grid-cols-2 gap-2">
                <Link
                  to="/admin/whatsapp-messages"
                  onClick={() => setIsToolsMenuOpen(false)}
                  className="min-h-[40px] flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs transition-colors"
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">WhatsApp SMS</span>
                </Link>

                <button
                  type="button"
                  onClick={() => {
                    if (selectedClass) {
                      setRegisterClass(selectedClass);
                    }
                    if (teachers.length > 0 && !registerTeacher) {
                      setRegisterTeacher(teachers[0].name);
                    }
                    setRegisterTargetType(memberType === "Teacher" ? "Teacher" : "Student");
                    setIsMonthlyModalOpen(true);
                    setIsToolsMenuOpen(false);
                  }}
                  className="min-h-[40px] flex items-center gap-2 px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer text-left"
                >
                  <CalendarIcon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Monthly Register</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsTimeManagerModalOpen(true);
                    setIsToolsMenuOpen(false);
                  }}
                  className="min-h-[40px] flex items-center justify-between gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-bold transition-colors cursor-pointer text-left"
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <Clock className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span className="truncate">Time Mgmt</span>
                  </span>
                  <span className="text-[10px] font-bold text-indigo-600 tabular-nums shrink-0">
                    {timingConfig.isExamMode ? "4:30 PM" : formatTime12h(timingConfig.closingTime)}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsSeparateListsModalOpen(true);
                    setIsToolsMenuOpen(false);
                  }}
                  className="min-h-[40px] flex items-center gap-2 px-3 py-2 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-800 text-xs font-bold transition-colors cursor-pointer text-left"
                >
                  <ListOrdered className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                  <span className="truncate">Separate Lists</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    printClassList();
                    setIsToolsMenuOpen(false);
                  }}
                  className="min-h-[40px] flex items-center gap-2 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer text-left"
                >
                  <Printer className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span className="truncate">Print Blank List</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    exportAttendanceDetails();
                    setIsToolsMenuOpen(false);
                  }}
                  className="min-h-[40px] flex items-center gap-2 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer text-left"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="truncate">Export Report</span>
                </button>
              </div>

              {/* Compact Status PDF / CSV Quick Downloads */}
              <div className="border-t border-slate-200 divide-y divide-slate-100 bg-white">
                {/* Absent */}
                <div className="px-3.5 py-2 flex items-center justify-between gap-2 hover:bg-rose-50/40 transition-colors">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserX className="w-4 h-4 text-rose-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-800 tabular-nums">
                      Absent ({currentLevelStats.absent})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isGeneratingPdf}
                      onClick={() => {
                        exportSpecificListPDF("Absent");
                        setIsToolsMenuOpen(false);
                      }}
                      className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <FileText className="w-3 h-3" /> PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportSpecificList("Absent");
                        setIsToolsMenuOpen(false);
                      }}
                      className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3 h-3" /> CSV
                    </button>
                  </div>
                </div>

                {/* Late */}
                <div className="px-3.5 py-2 flex items-center justify-between gap-2 hover:bg-amber-50/40 transition-colors">
                  <div className="flex items-center gap-2 min-w-0">
                    <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-800 tabular-nums">
                      Late ({currentLevelStats.late})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isGeneratingPdf}
                      onClick={() => {
                        exportSpecificListPDF("Late");
                        setIsToolsMenuOpen(false);
                      }}
                      className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <FileText className="w-3 h-3" /> PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportSpecificList("Late");
                        setIsToolsMenuOpen(false);
                      }}
                      className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3 h-3" /> CSV
                    </button>
                  </div>
                </div>

                {/* Early Leave */}
                <div className="px-3.5 py-2 flex items-center justify-between gap-2 hover:bg-purple-50/40 transition-colors">
                  <div className="flex items-center gap-2 min-w-0">
                    <Clock className="w-4 h-4 text-purple-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-800 tabular-nums">
                      Early Leave ({currentLevelStats.earlyLeave})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isGeneratingPdf}
                      onClick={() => {
                        exportSpecificListPDF("Early Leave");
                        setIsToolsMenuOpen(false);
                      }}
                      className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <FileText className="w-3 h-3" /> PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportSpecificList("Early Leave");
                        setIsToolsMenuOpen(false);
                      }}
                      className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 text-[11px] font-bold cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3 h-3" /> CSV
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      )}

      {activeTab !== "qr" && (
      <div className="order-1 grid grid-cols-2 sm:inline-flex sm:flex-wrap lg:flex-nowrap items-center gap-1.5 bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 p-1.5 rounded-2xl border border-indigo-400/35 w-full sm:w-fit shadow-lg shadow-indigo-950/20 relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-fuchsia-500 to-emerald-400" />
        <TabButton
          active={activeTab === "overview"}
          onClick={() => setActiveTab("overview")}
          icon={ListOrdered}
          label="Overview"
          activeGradient="from-cyan-500 to-blue-600 shadow-cyan-500/30"
          inactiveClass="bg-cyan-500/12 text-cyan-100 border-cyan-400/25 hover:bg-cyan-500/25"
          iconClass="text-cyan-300"
        />
        <div className={cn(
          "flex items-stretch rounded-xl",
          activeTab === "qr" && settings.enableQrAttendance !== false
            ? "col-span-2 sm:col-span-1 flex-wrap sm:flex-nowrap gap-1 bg-white/10 p-1 sm:p-0"
            : ""
        )}>
          <TabButton
            active={activeTab === "qr"}
            onClick={() => setActiveTab("qr")}
            icon={QrCode}
            label="QR Scanner"
            disabled={settings.enableQrAttendance === false}
            activeGradient="from-indigo-500 to-violet-600 shadow-indigo-500/30"
            inactiveClass="bg-indigo-500/15 text-indigo-100 border-indigo-400/25 hover:bg-indigo-500/25"
            iconClass="text-indigo-300"
            className={activeTab === "qr" && settings.enableQrAttendance !== false ? "flex-1 sm:flex-none" : "w-full sm:w-auto"}
          />
          {activeTab === "qr" && settings.enableQrAttendance !== false && (
            <div className="flex items-center gap-1 border-l border-white/15 pl-1 py-0.5 mr-1">
              <div className="relative">
                <select 
                  className="bg-slate-900 border border-indigo-400/40 hover:bg-slate-800 text-[11px] font-bold tracking-tight text-white py-1.5 pl-2.5 pr-6 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer appearance-none transition-colors"
                  value={memberType}
                  onChange={(e) => setMemberType(e.target.value as any)}
                  title="QR Scanner Role Target"
                >
                  <option value="Student" className="bg-slate-900 text-white">Students (छात्र)</option>
                  <option value="Teacher" className="bg-slate-900 text-white">Teachers (शिक्षक)</option>
                </select>
                <ChevronDown className="w-3 h-3 text-cyan-300 absolute right-1.5 top-2 pointer-events-none" />
              </div>
            </div>
          )}
        </div>
        <div className={cn(
          "flex items-stretch rounded-xl",
          activeTab === "face" && settings.enableFaceAttendance !== false
            ? "col-span-2 sm:col-span-1 flex-wrap sm:flex-nowrap gap-1 bg-white/10 p-1 sm:p-0"
            : ""
        )}>
          <TabButton
            active={activeTab === "face"}
            onClick={() => setActiveTab("face")}
            icon={ScanFace}
            label="Face Recognition"
            disabled={settings.enableFaceAttendance === false}
            activeGradient="from-fuchsia-500 to-purple-600 shadow-fuchsia-500/30"
            inactiveClass="bg-fuchsia-500/15 text-fuchsia-100 border-fuchsia-400/25 hover:bg-fuchsia-500/25"
            iconClass="text-fuchsia-300"
            className={activeTab === "face" && settings.enableFaceAttendance !== false ? "flex-1 sm:flex-none" : "w-full sm:w-auto"}
          />
          {activeTab === "face" && settings.enableFaceAttendance !== false && (
            <div className="flex items-center gap-1 border-l border-white/15 pl-1 py-0.5 mr-1">
              <div className="relative">
                <select 
                  className="bg-slate-900 border border-fuchsia-400/40 hover:bg-slate-800 text-[11px] font-bold tracking-tight text-white py-1.5 pl-2.5 pr-6 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer appearance-none transition-colors"
                  value={faceScannerFilterType}
                  onChange={(e) => {
                    setFaceScannerFilterType(e.target.value as any);
                    if (e.target.value !== "Student") setFaceScannerFilterClass("");
                  }}
                  title="Dictionary Filter Type"
                >
                  <option value="All" className="bg-slate-900 text-white">All Profiles</option>
                  <option value="Student" className="bg-slate-900 text-white">Students Only</option>
                  <option value="Teacher" className="bg-slate-900 text-white">Staff Only</option>
                </select>
                <ChevronDown className="w-3 h-3 text-fuchsia-300 absolute right-1.5 top-2 pointer-events-none" />
              </div>
              {faceScannerFilterType === "Student" && (
                <div className="relative">
                  <select 
                    className="bg-slate-900 border border-fuchsia-400/40 hover:bg-slate-800 text-[11px] font-bold tracking-tight text-white py-1.5 pl-2.5 pr-6 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer max-w-[100px] appearance-none transition-colors"
                    value={faceScannerFilterClass}
                    onChange={(e) => setFaceScannerFilterClass(e.target.value)}
                    title="Dictionary Class Filter"
                  >
                    {classes.map(c => <option key={c} value={c} className="bg-slate-900 text-white">{c}</option>)}
                  </select>
                  <ChevronDown className="w-3 h-3 text-fuchsia-300 absolute right-1.5 top-2 pointer-events-none" />
                </div>
              )}
            </div>
          )}
        </div>
        <TabButton
          active={activeTab === "absent-manager"}
          onClick={() => setActiveTab("absent-manager")}
          icon={UserX}
          label="Live Monitor"
          activeGradient="from-rose-500 to-orange-500 shadow-rose-500/30"
          inactiveClass="bg-rose-500/15 text-rose-100 border-rose-400/25 hover:bg-rose-500/25"
          iconClass="text-amber-300"
        />
        <TabButton
          active={activeTab === "monthly-ledger"}
          onClick={() => setActiveTab("monthly-ledger")}
          icon={CalendarIcon}
          label="Monthly Register Ledger"
          mobileSpanFull={true}
          activeGradient="from-emerald-500 to-teal-600 shadow-emerald-500/30"
          inactiveClass="bg-emerald-500/15 text-emerald-100 border-emerald-400/25 hover:bg-emerald-500/25"
          iconClass="text-emerald-300"
        />
      </div>
      )}

      {/* Tab Content */}
      <div className={activeTab === "qr" ? "order-1 mt-0" : "order-3 mt-1 sm:mt-2"}>
        {activeTab === "overview" && (
          <div className="space-y-4 sm:space-y-8 animate-fade-in">
            {/* Action Notification Banner */}
            {actionNotice && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 sm:p-4 rounded-2xl flex items-center justify-between gap-3 shadow-xs animate-fade-in">
                <div className="flex items-center gap-2.5">
                  <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span className="text-xs font-bold">{actionNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActionNotice(null)}
                  className="p-1 hover:bg-emerald-100 rounded-lg text-emerald-700 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* KPI Cards: Colorized Present, Absent, Late, Early Leave, Pending Section */}
            <div className="rounded-2xl sm:rounded-3xl p-2.5 sm:p-4 bg-gradient-to-r from-emerald-500/15 via-indigo-500/15 to-fuchsia-500/15 border border-indigo-200/80 shadow-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
                {/* Total Present */}
                <div
                  onClick={() => {
                    setStatusFilter(statusFilter === "Present" ? "All" : "Present");
                    setShowAbsenteesOnly(false);
                  }}
                  className={cn(
                    "rounded-2xl p-3.5 sm:p-4 border shadow-sm relative overflow-hidden group hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 cursor-pointer bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-700 text-white",
                    statusFilter === "Present"
                      ? "border-white ring-2 ring-emerald-500 shadow-md"
                      : "border-emerald-300/40"
                  )}
                >
                  <div className="pointer-events-none absolute -right-5 -top-5 w-20 h-20 bg-white/15 rounded-full blur-xl group-hover:bg-white/25 transition-colors" />
                  <div className="flex items-center justify-between gap-2 relative z-10">
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <div className="w-9 h-9 sm:w-10 sm:h-10 bg-white/20 rounded-xl flex items-center justify-center text-white border border-white/30 shadow-xs shrink-0">
                        <CheckCircle className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] sm:text-[11px] font-bold text-emerald-50 tracking-wide truncate">
                          Total Present
                        </p>
                        <h3 className="text-xl sm:text-2xl font-extrabold text-white mt-0.5 tabular-nums leading-none">
                          {currentLevelStats.present}
                        </h3>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 whitespace-nowrap",
                        statusFilter === "Present"
                          ? "bg-white text-emerald-800 border-white"
                          : "bg-white/15 text-white border-white/25"
                      )}
                    >
                      {statusFilter === "Present" ? "Active" : "On-Time"}
                    </span>
                  </div>
                </div>

                {/* Total Absent */}
                <div
                  onClick={() => {
                    const nextVal = statusFilter === "Absent" ? "All" : "Absent";
                    setStatusFilter(nextVal);
                    setShowAbsenteesOnly(nextVal === "Absent");
                  }}
                  className={cn(
                    "rounded-2xl p-3.5 sm:p-4 border shadow-sm relative overflow-hidden group hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 cursor-pointer bg-gradient-to-br from-rose-600 via-pink-600 to-red-600 text-white",
                    statusFilter === "Absent" || showAbsenteesOnly
                      ? "border-white ring-2 ring-rose-500 shadow-md"
                      : "border-rose-300/40"
                  )}
                >
                  <div className="pointer-events-none absolute -right-5 -top-5 w-20 h-20 bg-white/15 rounded-full blur-xl group-hover:bg-white/25 transition-colors" />
                  <div className="flex items-center justify-between gap-2 relative z-10">
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <div className="w-9 h-9 sm:w-10 sm:h-10 bg-white/20 rounded-xl flex items-center justify-center text-white border border-white/30 shadow-xs shrink-0">
                        <XCircle className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] sm:text-[11px] font-bold text-rose-50 tracking-wide truncate">
                          Total Absent
                        </p>
                        <h3 className="text-xl sm:text-2xl font-extrabold text-white mt-0.5 tabular-nums leading-none">
                          {currentLevelStats.absent}
                        </h3>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 whitespace-nowrap",
                        statusFilter === "Absent" || showAbsenteesOnly
                          ? "bg-white text-rose-800 border-white"
                          : "bg-white/15 text-white border-white/25"
                      )}
                    >
                      {statusFilter === "Absent" ? "Active" : "Absent"}
                    </span>
                  </div>
                </div>

                {/* Late Arrivals */}
                <div
                  onClick={() => {
                    setStatusFilter(statusFilter === "Late" ? "All" : "Late");
                    setShowAbsenteesOnly(false);
                  }}
                  className={cn(
                    "rounded-2xl p-3.5 sm:p-4 border shadow-sm relative overflow-hidden group hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 cursor-pointer bg-gradient-to-br from-amber-600 via-orange-600 to-rose-600 text-white",
                    statusFilter === "Late"
                      ? "border-white ring-2 ring-amber-500 shadow-md"
                      : "border-amber-200/40"
                  )}
                >
                  <div className="pointer-events-none absolute -right-5 -top-5 w-20 h-20 bg-white/15 rounded-full blur-xl group-hover:bg-white/25 transition-colors" />
                  <div className="flex items-center justify-between gap-2 relative z-10">
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <div className="w-9 h-9 sm:w-10 sm:h-10 bg-white/20 rounded-xl flex items-center justify-center text-white border border-white/30 shadow-xs shrink-0">
                        <Clock className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] sm:text-[11px] font-bold text-amber-50 tracking-wide truncate">
                          Late Arrivals
                        </p>
                        <h3 className="text-xl sm:text-2xl font-extrabold text-white mt-0.5 tabular-nums leading-none">
                          {currentLevelStats.late}
                        </h3>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 whitespace-nowrap",
                        statusFilter === "Late"
                          ? "bg-white text-orange-800 border-white"
                          : "bg-white/15 text-white border-white/25"
                      )}
                    >
                      {statusFilter === "Late" ? "Active" : "Delayed"}
                    </span>
                  </div>
                </div>

                {/* Early Leave */}
                <div
                  onClick={() => {
                    setStatusFilter(statusFilter === "Early Leave" ? "All" : "Early Leave");
                    setShowAbsenteesOnly(false);
                  }}
                  className={cn(
                    "rounded-2xl p-3.5 sm:p-4 border shadow-sm relative overflow-hidden group hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 cursor-pointer bg-gradient-to-br from-purple-700 via-violet-600 to-fuchsia-600 text-white",
                    statusFilter === "Early Leave"
                      ? "border-white ring-2 ring-purple-500 shadow-md"
                      : "border-fuchsia-300/40"
                  )}
                >
                  <div className="pointer-events-none absolute -right-5 -top-5 w-20 h-20 bg-white/15 rounded-full blur-xl group-hover:bg-white/25 transition-colors" />
                  <div className="flex items-center justify-between gap-2 relative z-10">
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <div className="w-9 h-9 sm:w-10 sm:h-10 bg-white/20 rounded-xl flex items-center justify-center text-white border border-white/30 shadow-xs shrink-0">
                        <Clock className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] sm:text-[11px] font-bold text-purple-50 tracking-wide truncate">
                          Early Leave
                        </p>
                        <h3 className="text-xl sm:text-2xl font-extrabold text-white mt-0.5 tabular-nums leading-none">
                          {currentLevelStats.earlyLeave}
                        </h3>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 whitespace-nowrap",
                        statusFilter === "Early Leave"
                          ? "bg-white text-purple-800 border-white"
                          : "bg-white/15 text-white border-white/25"
                      )}
                    >
                      {statusFilter === "Early Leave" ? "Active" : "Departed"}
                    </span>
                  </div>
                </div>

                {/* Unscanned / Presence Rate */}
                <div
                  onClick={() => {
                    setStatusFilter(statusFilter === "Not Recorded" ? "All" : "Not Recorded");
                    setShowAbsenteesOnly(false);
                  }}
                  className={cn(
                    "col-span-2 sm:col-span-1 rounded-2xl p-3.5 sm:p-4 border shadow-sm relative overflow-hidden group hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 cursor-pointer bg-gradient-to-br from-indigo-700 via-blue-600 to-cyan-600 text-white",
                    statusFilter === "Not Recorded"
                      ? "border-white ring-2 ring-cyan-400 shadow-md"
                      : "border-cyan-300/40"
                  )}
                >
                  <div className="pointer-events-none absolute -right-5 -top-5 w-20 h-20 bg-white/15 rounded-full blur-xl group-hover:bg-white/25 transition-colors" />
                  <div className="flex items-center justify-between gap-2 relative z-10">
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <div className="w-9 h-9 sm:w-10 sm:h-10 bg-white/20 rounded-xl flex items-center justify-center text-white border border-white/30 shadow-xs shrink-0">
                        <Users className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] sm:text-[11px] font-bold text-cyan-50 tracking-wide truncate">
                          Unscanned / Pen.
                        </p>
                        <h3 className="text-xl sm:text-2xl font-extrabold text-white mt-0.5 tabular-nums leading-none">
                          {currentLevelStats.notRecorded}
                        </h3>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 tabular-nums whitespace-nowrap",
                        statusFilter === "Not Recorded"
                          ? "bg-white text-indigo-800 border-white"
                          : "bg-white/15 text-white border-white/25"
                      )}
                    >
                      {currentLevelStats.total > 0
                        ? `${Math.round(((currentLevelStats.present + currentLevelStats.late) / currentLevelStats.total) * 100)}%`
                        : "100%"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Table Block with Economical Single-Button Category Switcher */}
            <div className="bg-white rounded-2xl sm:rounded-[2rem] border border-indigo-200/70 sm:border-slate-200 shadow-sm sm:shadow-xs">
              <div className="h-1 bg-gradient-to-r from-cyan-500 via-indigo-500 to-fuchsia-500 rounded-t-2xl sm:hidden" />
              {/* Context Header with Compact Category Button */}
              <div className={cn(
                "p-3 sm:px-5 sm:py-3.5 border-b border-slate-200 flex flex-col gap-2.5 rounded-t-2xl sm:rounded-t-[2rem]",
                memberType === "Student" ? "bg-indigo-50/15" : "bg-purple-50/15"
              )}>
                 <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                    <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                       {(() => {
                         const canShowStudents = !user?.attendanceScope || user.attendanceScope === "All" || user.attendanceScope === "Only Students";
                         const canShowTeachers = !user?.attendanceScope || user.attendanceScope === "All" || user.attendanceScope === "Teachers";
                         const canSwitch = canShowStudents && canShowTeachers;

                         return (
                           <div ref={categoryMenuRef} className="relative">
                             <button
                               type="button"
                               onClick={() => {
                                 if (canSwitch) setIsCategoryMenuOpen((prev) => !prev);
                               }}
                               aria-expanded={canSwitch ? isCategoryMenuOpen : undefined}
                               className={cn(
                                 "min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border shadow-2xs transition-all whitespace-nowrap shrink-0",
                                 canSwitch ? "cursor-pointer" : "cursor-default",
                                 memberType === "Student"
                                   ? "bg-gradient-to-r from-indigo-600 to-cyan-600 text-white border-indigo-500/60 hover:from-indigo-700 hover:to-cyan-700"
                                   : "bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white border-purple-500/60 hover:from-purple-700 hover:to-fuchsia-700"
                               )}
                             >
                               {memberType === "Student" ? (
                                 <Users className="w-3.5 h-3.5 shrink-0" />
                               ) : (
                                 <Briefcase className="w-3.5 h-3.5 shrink-0" />
                               )}
                               <span>
                                 {memberType === "Student"
                                   ? "Academic Cohort (छात्र)"
                                   : "Teacher Faculty (शिक्षक)"}
                               </span>
                               <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-[10px] font-bold tabular-nums">
                                 {memberType === "Student" ? students.length : teachers.length}
                               </span>
                               {canSwitch && (
                                 <ChevronDown
                                   className={cn(
                                     "w-3.5 h-3.5 transition-transform duration-150",
                                     isCategoryMenuOpen ? "rotate-180" : ""
                                   )}
                                 />
                               )}
                             </button>

                             {canSwitch && isCategoryMenuOpen && (
                               <div className="absolute left-0 mt-1.5 w-72 rounded-xl bg-white border border-slate-200 shadow-xl z-40 overflow-hidden animate-fade-in divide-y divide-slate-100">
                                 <button
                                   type="button"
                                   onClick={() => {
                                     setMemberType("Student");
                                     setViewMode("detailed");
                                     setIsCategoryMenuOpen(false);
                                   }}
                                   className={cn(
                                     "w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer",
                                     memberType === "Student"
                                       ? "bg-indigo-50/80 text-indigo-900"
                                       : "hover:bg-slate-50 text-slate-700"
                                   )}
                                 >
                                   <div className="flex items-center gap-2.5 min-w-0">
                                     <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                                       <Users className="w-4 h-4" />
                                     </div>
                                     <div className="min-w-0">
                                       <p className="text-xs font-bold truncate">
                                         Academic Cohort (छात्र प्रभाग)
                                       </p>
                                       <p className="text-[11px] text-slate-500 tabular-nums">
                                         {students.length} Pupils
                                       </p>
                                     </div>
                                   </div>
                                   {memberType === "Student" && (
                                     <CheckCircle className="w-4 h-4 text-indigo-600 shrink-0" />
                                   )}
                                 </button>

                                 <button
                                   type="button"
                                   onClick={() => {
                                     setMemberType("Teacher");
                                     setViewMode("detailed");
                                     setSelectedClass("");
                                     setIsCategoryMenuOpen(false);
                                   }}
                                   className={cn(
                                     "w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer",
                                     memberType === "Teacher"
                                       ? "bg-purple-50/80 text-purple-900"
                                       : "hover:bg-slate-50 text-slate-700"
                                   )}
                                 >
                                   <div className="flex items-center gap-2.5 min-w-0">
                                     <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                                       <Briefcase className="w-4 h-4" />
                                     </div>
                                     <div className="min-w-0">
                                       <p className="text-xs font-bold truncate">
                                         Teacher Faculty (शिक्षक प्रभाग)
                                       </p>
                                       <p className="text-[11px] text-slate-500 tabular-nums">
                                         {teachers.length} Members
                                       </p>
                                     </div>
                                   </div>
                                   {memberType === "Teacher" && (
                                     <CheckCircle className="w-4 h-4 text-purple-600 shrink-0" />
                                   )}
                                 </button>
                               </div>
                             )}
                           </div>
                         );
                       })()}
                       {memberType === "Teacher" && (
                         <h3 className="text-sm sm:text-base font-extrabold text-slate-800 tracking-tight">
                           Teacher Records (शिक्षक उपस्थिति विवरण)
                         </h3>
                       )}
                    </div>
                    {memberType === "Teacher" && (
                       <div className="flex bg-slate-100 p-1 rounded-xl whitespace-nowrap self-start sm:self-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewMode("detailed")}
                            className={cn(
                              "px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5",
                              viewMode === "detailed"
                                ? "bg-purple-600 text-white shadow-xs"
                                : "text-slate-500 hover:text-slate-800",
                            )}
                          >
                            👥 Teacher Register ({teachers.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewMode("class-overview")}
                            className={cn(
                              "px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5",
                              viewMode === "class-overview"
                                ? "bg-amber-600 text-white shadow-xs"
                                : "text-slate-500 hover:text-slate-800",
                            )}
                          >
                            🏫 Class-wise Overview (Students)
                          </button>
                       </div>
                    )}
                    {memberType === "Student" && !selectedClass && (
                       <div className="flex bg-slate-100 p-1 rounded-xl whitespace-nowrap self-start sm:self-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewMode("detailed")}
                            className={cn(
                              "px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1",
                              viewMode === "detailed"
                                ? "bg-white text-slate-800 shadow-xs border border-slate-200/50"
                                : "text-slate-500 hover:text-slate-800",
                            )}
                          >
                            👥 Student-wise ({filteredStudents.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewMode("class-overview")}
                            className={cn(
                              "px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1",
                              viewMode === "class-overview"
                                ? "bg-white text-slate-800 shadow-xs border border-slate-200/50"
                                : "text-slate-500 hover:text-slate-800",
                            )}
                          >
                            🏫 Class-wise Overview
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewMode("summary")}
                            className={cn(
                              "px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1",
                              viewMode === "summary"
                                ? "bg-white text-slate-800 shadow-xs border border-slate-200/50"
                                : "text-slate-500 hover:text-slate-800",
                            )}
                          >
                            📊 Summaries ({filteredAttendanceData.length})
                          </button>
                       </div>
                    )}
                 </div>

                 {/* Economical Categorized Filter Inputs */}
                 <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 items-center">
                    {memberType === "Student" && (
                      <div className="relative sm:min-w-[155px]">
                        <select
                          className="w-full px-3 min-h-[36px] py-1.5 bg-indigo-50/60 sm:bg-white border border-indigo-200/80 sm:border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
                          value={selectedClass}
                          onChange={(e) => {
                            setSelectedClass(e.target.value);
                            setSelectedSection("");
                            setViewMode("detailed");
                          }}
                        >
                          <option value="">All Classes ({students.length})</option>
                          {classes.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {memberType === "Student" && selectedClass && availableSections.length > 0 && (
                      <div className="relative sm:min-w-[116px]">
                        <select
                          className="w-full px-3 min-h-[36px] py-1.5 bg-indigo-50/60 sm:bg-white border border-indigo-200/80 sm:border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
                          value={selectedSection}
                          onChange={(e) => setSelectedSection(e.target.value)}
                        >
                          <option value="">All Sections</option>
                          {availableSections.map((sec) => (
                            <option key={sec} value={sec}>
                              Sec {sec}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="relative sm:min-w-[150px] col-span-2 sm:col-span-1 w-full sm:w-auto">
                      <input
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full px-3 min-h-[36px] py-1.5 bg-indigo-50/60 sm:bg-white border border-indigo-200/80 sm:border-slate-200 rounded-xl text-xs text-slate-700 font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer tabular-nums"
                      />
                    </div>

                    <div className="relative sm:min-w-[200px] flex-1 col-span-2 sm:col-span-1">
                      <Search className="w-3.5 h-3.5 text-indigo-400 sm:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder={
                          memberType === "Student"
                            ? "Search students or summaries..."
                            : "Search teachers register..."
                        }
                        className="w-full pl-8.5 pr-3 min-h-[36px] py-1.5 bg-white border border-indigo-200/80 sm:border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 sm:focus:border-slate-400 transition-all font-medium placeholder:text-slate-400"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                      />
                    </div>
                 </div>
              </div>

              {memberType === "Student" && viewMode === "class-overview" && !selectedClass ? (
                <div className="p-2.5 sm:p-6 bg-slate-50/50 border-t border-slate-100">
                  <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-6">
                    {filteredOverviewClasses.map((className) => {
                      const stats = classWiseStats[className] || { total: 0, present: 0, absent: 0, late: 0, sections: [] };
                      const presenceRate = stats.total > 0
                        ? Math.round(((stats.present + stats.late) / stats.total) * 100)
                        : 0;

                      return (
                        <div
                          key={className}
                          className="bg-gradient-to-br from-white via-indigo-50/35 to-cyan-50/40 sm:bg-none sm:bg-white rounded-2xl sm:rounded-[2rem] p-3 sm:p-6 border border-indigo-200/70 sm:border-slate-200/80 shadow-xs hover:border-indigo-300 hover:shadow-md transition-all duration-300 group flex flex-col justify-between relative overflow-hidden"
                        >
                          <div className="h-1 inset-x-0 top-0 absolute bg-gradient-to-r from-indigo-500 via-cyan-500 to-emerald-400 sm:hidden" />
                          <div>
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="flex flex-col min-w-0">
                                <span className="text-[8px] sm:text-[9px] font-black text-indigo-500 sm:text-slate-400 tracking-widest uppercase mb-0.5 sm:mb-1 truncate">
                                  COHORT REGISTRY
                                </span>
                                <h4 className="text-sm sm:text-lg font-black text-slate-800 tracking-tight group-hover:text-indigo-650 transition-colors truncate">
                                  {className}
                                </h4>
                              </div>
                              <span className={cn(
                                "text-[9px] sm:text-[10px] font-black px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-full border shadow-2xs transition-all shrink-0",
                                presenceRate >= 85 ? "bg-emerald-50 text-emerald-700 border-emerald-100" :
                                presenceRate >= 65 ? "bg-amber-50 text-amber-700 border-amber-100" :
                                stats.total === 0 ? "bg-slate-50 text-slate-400 border-slate-100" :
                                "bg-rose-50 text-rose-700 border-rose-100"
                              )}>
                                {stats.total === 0 ? "0" : `${presenceRate}%`}
                                <span className="hidden sm:inline">{stats.total === 0 ? " Students" : " Present"}</span>
                              </span>
                            </div>

                            <div className="mt-2.5 sm:mt-5 space-y-2.5 sm:space-y-4">
                              {/* Horizontal progress bar */}
                              <div className="space-y-1">
                                <div className="flex justify-between text-[10px] sm:text-[11px] font-bold text-slate-500">
                                  <span>Ratio</span>
                                  <span>{stats.present + stats.late} / {stats.total}</span>
                                </div>
                                <div className="w-full bg-slate-100 h-1.5 sm:h-2 rounded-full overflow-hidden">
                                  <div
                                    className={cn(
                                      "h-full rounded-full transition-all duration-550 ease-out",
                                      presenceRate >= 85 ? "bg-emerald-500 animate-pulse" :
                                      presenceRate >= 65 ? "bg-amber-500" :
                                      "bg-rose-500"
                                    )}
                                    style={{ width: `${presenceRate}%` }}
                                  ></div>
                                </div>
                              </div>

                              {/* Stats breakdown badge */}
                              <div className="grid grid-cols-3 gap-1 sm:gap-2 text-center text-xs">
                                <div className="bg-emerald-50 text-emerald-850 p-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl border border-emerald-100/50">
                                  <p className="text-[8px] sm:text-[9px] font-black text-emerald-600 uppercase tracking-wide font-mono">Pres</p>
                                  <p className="font-extrabold text-xs sm:text-sm mt-0.5 text-emerald-950">{stats.present}</p>
                                </div>
                                <div className="bg-rose-50 text-rose-850 p-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl border border-rose-100/50">
                                  <p className="text-[8px] sm:text-[9px] font-black text-rose-600 uppercase tracking-wide font-mono">Abs</p>
                                  <p className="font-extrabold text-xs sm:text-sm mt-0.5 text-rose-955">{stats.absent}</p>
                                </div>
                                <div className="bg-amber-50 text-amber-850 p-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl border border-amber-100/50">
                                  <p className="text-[8px] sm:text-[9px] font-black text-amber-600 uppercase tracking-wide font-mono">Late</p>
                                  <p className="font-extrabold text-xs sm:text-sm mt-0.5 text-amber-955">{stats.late}</p>
                                </div>
                              </div>

                              {/* Sections tags */}
                              {stats.sections.length > 0 && (
                                <div className="flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-[11px] font-bold text-slate-400">
                                  <span className="hidden sm:inline">Sections:</span>
                                  <div className="flex flex-wrap gap-1">
                                    {stats.sections.map((sec, idx) => (
                                      <span key={idx} className="bg-indigo-50 sm:bg-slate-100 text-indigo-700 sm:text-slate-700 px-1.5 sm:px-2 py-0.5 rounded-md font-extrabold text-[9px] sm:text-[10px]">
                                        {sec}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="mt-3 sm:mt-6 pt-2.5 sm:pt-4 border-t border-slate-100 flex items-center justify-between gap-1.5 sm:gap-3">
                            <button
                              onClick={() => {
                                setSelectedClass(className);
                                setViewMode("detailed");
                              }}
                              className="flex-1 flex items-center justify-center gap-1 sm:gap-1.5 bg-gradient-to-r from-indigo-600 to-cyan-600 text-white sm:bg-none sm:bg-indigo-50/75 sm:hover:bg-indigo-100 sm:text-indigo-700 text-[11px] sm:text-xs font-black py-2 sm:py-2.5 px-2 sm:px-3 rounded-xl transition-all shadow-xs sm:shadow-2xs cursor-pointer"
                            >
                              <Users className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                              <span className="truncate">Roster ({stats.total})</span>
                            </button>
                            <button
                              onClick={() => {
                                setSelectedClass(className);
                                setViewMode("detailed");
                              }}
                              className="hidden sm:block p-2.5 hover:bg-slate-50 border border-slate-200 hover:border-slate-350 text-slate-500 hover:text-slate-800 rounded-xl transition-all shadow-2xs"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div>
                  {/* Economical Status Filter + Consolidated Batch Actions Bar */}
                  <div className="px-2.5 py-2 sm:px-4 sm:py-2.5 bg-slate-50/90 border-t border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0 scrollbar-none">
                      {[
                        { id: 'All', label: 'All', count: currentLevelStats.total, icon: Users, activeCls: 'bg-slate-900 text-white border-slate-900 shadow-xs' },
                        { id: 'Present', label: 'Present', count: currentLevelStats.present, icon: CheckCircle, activeCls: 'bg-emerald-600 text-white border-emerald-600 shadow-xs' },
                        { id: 'Absent', label: 'Absent', count: currentLevelStats.absent, icon: XCircle, activeCls: 'bg-rose-600 text-white border-rose-600 shadow-xs' },
                        { id: 'Late', label: 'Late', count: currentLevelStats.late, icon: Clock, activeCls: 'bg-amber-500 text-white border-amber-500 shadow-xs' },
                        { id: 'Early Leave', label: 'Early Leave', count: currentLevelStats.earlyLeave, icon: Clock, activeCls: 'bg-purple-600 text-white border-purple-600 shadow-xs' },
                        { id: 'Not Recorded', label: 'Pending', count: currentLevelStats.notRecorded, icon: AlertCircle, activeCls: 'bg-indigo-600 text-white border-indigo-600 shadow-xs' },
                      ].map((tab) => {
                        const isActive = statusFilter === tab.id;
                        const Icon = tab.icon;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => {
                              setStatusFilter(tab.id as any);
                              setShowAbsenteesOnly(tab.id === 'Absent');
                            }}
                            className={cn(
                              "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all whitespace-nowrap border cursor-pointer shrink-0",
                              isActive
                                ? tab.activeCls
                                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                            )}
                          >
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span>{tab.label}</span>
                            <span className={cn(
                              "px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums",
                              isActive ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700"
                            )}>
                              {tab.count}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Single Consolidated Batch Actions Button */}
                    <div ref={batchActionsRef} className="relative self-stretch sm:self-end lg:self-center shrink-0">
                      <button
                        type="button"
                        onClick={() => setIsBatchActionsOpen((prev) => !prev)}
                        aria-expanded={isBatchActionsOpen}
                        className="w-full sm:w-auto min-h-[36px] inline-flex items-center justify-between sm:justify-center gap-2 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-700 hover:to-cyan-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer whitespace-nowrap"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-200 shrink-0" />
                          <span>List &amp; Batch Actions</span>
                        </span>
                        <ChevronDown
                          className={cn(
                            "w-3.5 h-3.5 transition-transform duration-150",
                            isBatchActionsOpen ? "rotate-180" : ""
                          )}
                        />
                      </button>

                      {isBatchActionsOpen && (
                        <div className="absolute right-0 mt-1.5 w-full sm:w-64 rounded-2xl bg-white border border-slate-200 shadow-2xl z-40 overflow-hidden animate-fade-in">
                          <div className="px-3.5 py-2 bg-slate-900 text-white flex items-center justify-between">
                            <span className="text-[11px] font-bold tracking-wide">
                              List &amp; Batch Actions
                            </span>
                            <button
                              type="button"
                              onClick={() => setIsBatchActionsOpen(false)}
                              className="p-0.5 rounded hover:bg-white/15 text-slate-300 cursor-pointer"
                              aria-label="Close actions"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="p-2 space-y-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                printSpecificList("Current");
                                setIsBatchActionsOpen(false);
                              }}
                              className="w-full min-h-[36px] flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-bold transition-colors cursor-pointer text-left"
                            >
                              <Printer className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                              <span>Print {statusFilter === "All" ? "List" : statusFilter}</span>
                            </button>

                            <button
                              type="button"
                              disabled={isGeneratingPdf}
                              onClick={() => {
                                exportSpecificListPDF("Current");
                                setIsBatchActionsOpen(false);
                              }}
                              className="w-full min-h-[36px] flex items-center gap-2 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 text-left"
                            >
                              <FileText className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                              <span>Download PDF</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                exportSpecificList("Current");
                                setIsBatchActionsOpen(false);
                              }}
                              className="w-full min-h-[36px] flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer text-left"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>Export {statusFilter === "All" ? "CSV" : `${statusFilter} CSV`}</span>
                            </button>

                            <div className="border-t border-slate-100 my-1" />

                            <button
                              type="button"
                              disabled={isAutoMarking}
                              onClick={() => {
                                setIsBatchActionsOpen(false);
                                handleAutoMarkUnrecordedAbsent();
                              }}
                              className="w-full min-h-[36px] flex items-center gap-2 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 text-left"
                            >
                              {isAutoMarking ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                              ) : (
                                <UserX className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>⚡ Auto-Mark Absent</span>
                            </button>

                            <button
                              type="button"
                              disabled={isAutoMarking}
                              onClick={() => {
                                setIsBatchActionsOpen(false);
                                handleMarkAllPresent();
                              }}
                              className="w-full min-h-[36px] flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 text-left shadow-2xs"
                            >
                              <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>Mark All Present</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Mobile Economical Card List View */}
                  <div className="sm:hidden p-2.5 space-y-2.5 bg-slate-50/70">
                    {selectedClass || viewMode === "detailed" ? (
                      memberType === "Student" ? (
                        filteredStudents.length === 0 ? (
                          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs font-semibold text-slate-400">
                            No students found in this category.
                          </div>
                        ) : (
                          filteredStudents.map((student) => {
                            const record = attendanceMap[`${date}:${student.id}`];
                            const status = getCalculatedStatus(record, date);
                            const cardTone =
                              status === "Present"
                                ? "border-emerald-200 bg-gradient-to-br from-white to-emerald-50/40"
                                : status === "Absent"
                                ? "border-rose-200 bg-gradient-to-br from-white to-rose-50/40"
                                : status === "Late"
                                ? "border-amber-200 bg-gradient-to-br from-white to-amber-50/40"
                                : status === "Early Leave"
                                ? "border-purple-200 bg-gradient-to-br from-white to-purple-50/40"
                                : "border-indigo-100 bg-white";

                            return (
                              <div
                                key={student.id}
                                className={cn("rounded-2xl border p-3 shadow-xs space-y-2.5", cardTone)}
                              >
                                <div className="flex items-center justify-between gap-2.5">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <img
                                      src={getMemberPhotoUrl(student)}
                                      alt={student.name}
                                      onError={(e) => {
                                        const fallback = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(student.name)}`;
                                        if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                                      }}
                                      className="w-10 h-10 rounded-xl border border-slate-200 bg-white object-cover shrink-0 shadow-2xs"
                                      referrerPolicy="no-referrer"
                                    />
                                    <div className="min-w-0">
                                      <h4 className="font-extrabold text-xs text-slate-900 truncate">
                                        {student.name}
                                      </h4>
                                      <div className="flex items-center gap-1.5 mt-0.5 text-[10px] font-bold text-slate-500">
                                        <span className="bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded-md border border-indigo-100">
                                          Roll {student.roll || "-"}
                                        </span>
                                        <span className="truncate">
                                          {student.class} - {student.section || "A"}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                  <span
                                    className={cn(
                                      "text-[10px] font-black px-2 py-0.5 rounded-lg border shrink-0",
                                      status === "Present"
                                        ? "bg-emerald-600 text-white border-emerald-600"
                                        : status === "Absent"
                                        ? "bg-rose-600 text-white border-rose-600"
                                        : status === "Late"
                                        ? "bg-amber-500 text-white border-amber-500"
                                        : status === "Early Leave"
                                        ? "bg-purple-600 text-white border-purple-600"
                                        : "bg-slate-100 text-slate-500 border-slate-200"
                                    )}
                                  >
                                    {status === "Not Recorded" ? "Pending" : status}
                                  </span>
                                </div>

                                <div className="grid grid-cols-4 gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateAttendanceStatus(student.id, "Present")}
                                    className={cn(
                                      "py-1.5 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer",
                                      status === "Present"
                                        ? "bg-emerald-600 border-emerald-600 text-white shadow-xs"
                                        : "bg-white text-emerald-700 border-emerald-200/80"
                                    )}
                                  >
                                    Present
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateAttendanceStatus(student.id, "Absent")}
                                    className={cn(
                                      "py-1.5 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer",
                                      status === "Absent"
                                        ? "bg-rose-600 border-rose-600 text-white shadow-xs"
                                        : "bg-white text-rose-700 border-rose-200/80"
                                    )}
                                  >
                                    Absent
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateAttendanceStatus(student.id, "Late")}
                                    className={cn(
                                      "py-1.5 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer",
                                      status === "Late"
                                        ? "bg-amber-500 border-amber-500 text-white shadow-xs"
                                        : "bg-white text-amber-700 border-amber-200/80"
                                    )}
                                  >
                                    Late
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const reason = prompt("Enter Early Leave Reason:", record?.earlyOutReason || "Early Departure");
                                      if (reason !== null) {
                                        handleUpdateAttendanceStatus(student.id, "Early Leave", reason);
                                      }
                                    }}
                                    className={cn(
                                      "py-1.5 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer",
                                      status === "Early Leave"
                                        ? "bg-purple-600 border-purple-600 text-white shadow-xs"
                                        : "bg-white text-purple-700 border-purple-200/80"
                                    )}
                                  >
                                    Early
                                  </button>
                                </div>

                                <div className="grid grid-cols-2 gap-1.5">
                                  <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2 py-1">
                                    <span className="text-[9px] font-black uppercase text-emerald-600 shrink-0">In</span>
                                    <input
                                      type="time"
                                      value={
                                        record?.inTime ||
                                        (status !== "Absent" && status !== "Not Recorded" ? "08:30" : "")
                                      }
                                      disabled={status === "Absent" || status === "Not Recorded"}
                                      onChange={(e) => handleUpdateInTime(student.id, e.target.value)}
                                      className="w-full text-[11px] font-bold text-slate-700 bg-transparent outline-none disabled:opacity-40"
                                    />
                                  </div>
                                  <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2 py-1">
                                    <span className="text-[9px] font-black uppercase text-rose-600 shrink-0">Out</span>
                                    <input
                                      type="time"
                                      value={
                                        record?.outTime ||
                                        (status !== "Absent" && status !== "Not Recorded"
                                          ? resolveForClass(student.class).closingTime
                                          : "")
                                      }
                                      disabled={status === "Absent" || status === "Not Recorded"}
                                      onChange={(e) => handleUpdateOutTime(student.id, e.target.value)}
                                      className="w-full text-[11px] font-bold text-slate-700 bg-transparent outline-none disabled:opacity-40"
                                    />
                                  </div>
                                </div>

                                {status === "Early Leave" ? (
                                  <input
                                    type="text"
                                    placeholder="Early exit reason..."
                                    value={record?.earlyOutReason || ""}
                                    onChange={(e) => handleUpdateEarlyOutReason(student.id, e.target.value)}
                                    className="w-full px-2.5 py-1.5 text-[11px] text-purple-900 bg-purple-50 border border-purple-200 rounded-xl outline-none font-semibold"
                                  />
                                ) : (
                                  <input
                                    type="text"
                                    placeholder="Remarks..."
                                    value={record?.remarks || ""}
                                    onChange={(e) => handleUpdateRemarks(student.id, e.target.value)}
                                    className="w-full px-2.5 py-1.5 text-[11px] text-slate-700 bg-white/90 border border-slate-200 rounded-xl outline-none font-medium"
                                  />
                                )}
                              </div>
                            );
                          })
                        )
                      ) : memberType === "Teacher" ? (
                        filteredTeachers.length === 0 ? (
                          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs font-semibold text-slate-400">
                            No teachers found matching your criteria.
                          </div>
                        ) : (
                          filteredTeachers.map((teacher) => {
                            const record = attendanceMap[`${date}:${teacher.id}`];
                            const status = getCalculatedStatus(record, date);
                            const cardTone =
                              status === "Present"
                                ? "border-emerald-200 bg-gradient-to-br from-white to-emerald-50/40"
                                : status === "Absent"
                                ? "border-rose-200 bg-gradient-to-br from-white to-rose-50/40"
                                : status === "Late"
                                ? "border-amber-200 bg-gradient-to-br from-white to-amber-50/40"
                                : status === "Early Leave"
                                ? "border-purple-200 bg-gradient-to-br from-white to-purple-50/40"
                                : "border-indigo-100 bg-white";

                            return (
                              <div
                                key={teacher.id}
                                className={cn("rounded-2xl border p-3 shadow-xs space-y-2.5", cardTone)}
                              >
                                <div className="flex items-center justify-between gap-2.5">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <img
                                      src={getMemberPhotoUrl(teacher)}
                                      alt={teacher.name}
                                      onError={(e) => {
                                        const fallback = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(teacher.name)}`;
                                        if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                                      }}
                                      className="w-10 h-10 rounded-xl border border-slate-200 bg-white object-cover shrink-0 shadow-2xs"
                                      referrerPolicy="no-referrer"
                                    />
                                    <div className="min-w-0">
                                      <h4 className="font-extrabold text-xs text-slate-900 truncate">
                                        {teacher.name}
                                      </h4>
                                      <div className="flex items-center gap-1.5 mt-0.5 text-[10px] font-bold text-slate-500">
                                        <span className="bg-fuchsia-50 text-fuchsia-700 px-1.5 py-0.5 rounded-md border border-fuchsia-100">
                                          {teacher.id || "-"}
                                        </span>
                                        <span className="truncate">{teacher.subject || "Educator"}</span>
                                      </div>
                                    </div>
                                  </div>
                                  <span
                                    className={cn(
                                      "text-[10px] font-black px-2 py-0.5 rounded-lg border shrink-0",
                                      status === "Present"
                                        ? "bg-emerald-600 text-white border-emerald-600"
                                        : status === "Absent"
                                        ? "bg-rose-600 text-white border-rose-600"
                                        : status === "Late"
                                        ? "bg-amber-500 text-white border-amber-500"
                                        : status === "Early Leave"
                                        ? "bg-purple-600 text-white border-purple-600"
                                        : "bg-slate-100 text-slate-500 border-slate-200"
                                    )}
                                  >
                                    {status === "Not Recorded" ? "Pending" : status}
                                  </span>
                                </div>

                                <div className="grid grid-cols-4 gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateAttendanceStatus(teacher.id, "Present")}
                                    className={cn(
                                      "py-1.5 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer",
                                      status === "Present"
                                        ? "bg-emerald-600 border-emerald-600 text-white shadow-xs"
                                        : "bg-white text-emerald-700 border-emerald-200/80"
                                    )}
                                  >
                                    Present
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateAttendanceStatus(teacher.id, "Absent")}
                                    className={cn(
                                      "py-1.5 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer",
                                      status === "Absent"
                                        ? "bg-rose-600 border-rose-600 text-white shadow-xs"
                                        : "bg-white text-rose-700 border-rose-200/80"
                                    )}
                                  >
                                    Absent
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateAttendanceStatus(teacher.id, "Late")}
                                    className={cn(
                                      "py-1.5 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer",
                                      status === "Late"
                                        ? "bg-amber-500 border-amber-500 text-white shadow-xs"
                                        : "bg-white text-amber-700 border-amber-200/80"
                                    )}
                                  >
                                    Late
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const reason = prompt("Enter Early Leave Reason:", record?.earlyOutReason || "Early Departure");
                                      if (reason !== null) {
                                        handleUpdateAttendanceStatus(teacher.id, "Early Leave", reason);
                                      }
                                    }}
                                    className={cn(
                                      "py-1.5 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer",
                                      status === "Early Leave"
                                        ? "bg-purple-600 border-purple-600 text-white shadow-xs"
                                        : "bg-white text-purple-700 border-purple-200/80"
                                    )}
                                  >
                                    Early
                                  </button>
                                </div>

                                <div className="grid grid-cols-2 gap-1.5">
                                  <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2 py-1">
                                    <span className="text-[9px] font-black uppercase text-emerald-600 shrink-0">In</span>
                                    <input
                                      type="time"
                                      value={
                                        record?.inTime ||
                                        (status !== "Absent" && status !== "Not Recorded" ? "09:00" : "")
                                      }
                                      disabled={status === "Absent" || status === "Not Recorded"}
                                      onChange={(e) => handleUpdateInTime(teacher.id, e.target.value)}
                                      className="w-full text-[11px] font-bold text-slate-700 bg-transparent outline-none disabled:opacity-40"
                                    />
                                  </div>
                                  <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2 py-1">
                                    <span className="text-[9px] font-black uppercase text-rose-600 shrink-0">Out</span>
                                    <input
                                      type="time"
                                      value={
                                        record?.outTime ||
                                        (status !== "Absent" && status !== "Not Recorded" ? "15:00" : "")
                                      }
                                      disabled={status === "Absent" || status === "Not Recorded"}
                                      onChange={(e) => handleUpdateOutTime(teacher.id, e.target.value)}
                                      className="w-full text-[11px] font-bold text-slate-700 bg-transparent outline-none disabled:opacity-40"
                                    />
                                  </div>
                                </div>

                                {status === "Early Leave" ? (
                                  <input
                                    type="text"
                                    placeholder="Early exit reason..."
                                    value={record?.earlyOutReason || ""}
                                    onChange={(e) => handleUpdateEarlyOutReason(teacher.id, e.target.value)}
                                    className="w-full px-2.5 py-1.5 text-[11px] text-purple-900 bg-purple-50 border border-purple-200 rounded-xl outline-none font-semibold"
                                  />
                                ) : (
                                  <input
                                    type="text"
                                    placeholder="Remarks..."
                                    value={record?.remarks || ""}
                                    onChange={(e) => handleUpdateRemarks(teacher.id, e.target.value)}
                                    className="w-full px-2.5 py-1.5 text-[11px] text-slate-700 bg-white/90 border border-slate-200 rounded-xl outline-none font-medium"
                                  />
                                )}
                              </div>
                            );
                          })
                        )
                      ) : null
                    ) : (
                      filteredAttendanceData.map((record) => (
                        <div
                          key={record.id}
                          className="bg-white rounded-2xl border border-indigo-100 p-3 shadow-xs space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <h4 className="font-extrabold text-sm text-slate-900">{record.class}</h4>
                              <p className="text-[11px] font-bold text-slate-500">
                                {format(new Date(record.date), "MMM dd, yyyy")} • {record.markedBy}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="px-2 py-0.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-full text-[10px] font-bold">
                                {record.status}
                              </span>
                              <button
                                onClick={() => openEditModal(record)}
                                className="p-1.5 text-blue-600 bg-blue-50 border border-blue-100 rounded-lg"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5 text-center">
                            <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-1.5">
                              <p className="text-[9px] font-black text-emerald-600 uppercase">Present</p>
                              <p className="text-sm font-black text-emerald-800">{record.present}</p>
                            </div>
                            <div className="bg-rose-50 border border-rose-100 rounded-xl p-1.5">
                              <p className="text-[9px] font-black text-rose-600 uppercase">Absent</p>
                              <p className="text-sm font-black text-rose-800">{record.absent}</p>
                            </div>
                            <div className="bg-amber-50 border border-amber-100 rounded-xl p-1.5">
                              <p className="text-[9px] font-black text-amber-600 uppercase">Late</p>
                              <p className="text-sm font-black text-amber-800">{record.late}</p>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="hidden sm:block overflow-x-auto p-1">
                    <table className="w-full text-left text-sm whitespace-nowrap border-collapse border border-slate-300 [&_th]:border [&_th]:border-indigo-300/50 [&_td]:border [&_td]:border-slate-300">
                    <thead className="bg-gradient-to-r from-indigo-700 via-violet-700 to-cyan-700 text-white shadow-xs">
                      {selectedClass || viewMode === "detailed" ? (
                        <tr>
                          <th className="px-6 py-4 font-bold uppercase tracking-wider text-xs text-white">
                            {memberType === "Student" ? "Roll No" : "ID"}
                          </th>
                          <th className="px-6 py-4 font-bold uppercase tracking-wider text-xs text-white">
                            {memberType === "Student" ? "Student Name" : "Teacher Name"}
                          </th>
                          <th className="px-6 py-4 font-bold uppercase tracking-wider text-xs text-white">
                            {memberType === "Student" ? "Class / Section" : "Role / Subject"}
                          </th>
                          <th className="px-6 py-4 font-bold uppercase tracking-wider text-xs text-white">
                            Status
                          </th>
                          <th className="px-6 py-4 font-bold uppercase tracking-wider text-xs text-white">
                            In Time
                          </th>
                          <th className="px-6 py-4 font-bold uppercase tracking-wider text-xs text-white">
                            Out Time
                          </th>
                          <th className="px-6 py-4 font-bold uppercase tracking-wider text-xs text-white">
                            Early Out Reason / Remarks
                          </th>
                        </tr>
                      ) : (
                        <tr>
                          <th className="px-6 py-4 font-bold uppercase tracking-wider text-xs text-white">
                            Class / Section
                          </th>
                          <th className="px-6 py-4 font-bold uppercase tracking-wider text-xs text-white">
                            Date
                          </th>
                          <th className="px-6 py-4 font-bold uppercase tracking-wider text-xs text-white">
                            Present
                          </th>
                          <th className="px-6 py-4 font-bold uppercase tracking-wider text-xs text-white">
                            Absent
                          </th>
                          <th className="px-6 py-4 font-bold uppercase tracking-wider text-xs text-white">
                            Late
                          </th>
                          <th className="px-6 py-4 font-bold uppercase tracking-wider text-xs text-white">
                            Marked By
                          </th>
                          <th className="px-6 py-4 font-bold uppercase tracking-wider text-xs text-white text-right">
                            Status / Action
                          </th>
                        </tr>
                      )}
                    </thead>
                    <tbody className="divide-y divide-indigo-100/70 bg-white">
                      {selectedClass || viewMode === "detailed" ? (
                        memberType === "Student" ? (
                          filteredStudents.length === 0 ? (
                            <tr>
                              <td
                                colSpan={7}
                                className="px-6 py-10 text-center font-medium text-slate-400"
                              >
                                No students found in this category.
                              </td>
                            </tr>
                          ) : (
                            filteredStudents.map((student) => {
                              const record =
                                attendanceMap[`${date}:${student.id}`];
                              const status = getCalculatedStatus(record, date);
                              const remarks = record?.remarks || "";
                              return (
                                <tr
                                  key={student.id}
                                  className={cn(
                                    "transition-colors group",
                                    status === "Present"
                                      ? "bg-emerald-50/30 hover:bg-emerald-50/70"
                                      : status === "Absent"
                                        ? "bg-rose-50/30 hover:bg-rose-50/70"
                                        : status === "Late"
                                          ? "bg-amber-50/30 hover:bg-amber-50/70"
                                          : status === "Early Leave"
                                            ? "bg-purple-50/30 hover:bg-purple-50/70"
                                            : "bg-indigo-50/15 even:bg-cyan-50/20 hover:bg-indigo-50/55"
                                  )}
                                >
                                  <td className="px-6 py-4 font-bold text-slate-900">
                                    {student.roll || "-"}
                                  </td>
                                  <td className="px-6 py-4 font-bold text-slate-800">
                                    <div className="flex items-center gap-3">
                                      <img
                                        src={getMemberPhotoUrl(student)}
                                        alt={student.name}
                                        onError={(e) => {
                                          const fallback = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(student.name)}`;
                                          if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                                        }}
                                        className="w-9 h-9 rounded-full border border-slate-200 bg-white object-cover shrink-0 shadow-2xs"
                                        referrerPolicy="no-referrer"
                                      />
                                      <span>{student.name}</span>
                                    </div>
                                  </td>
                                  <td className="px-6 py-4 font-bold text-slate-600">
                                    {student.class} - {student.section || "A"}
                                  </td>
                                  <td className="px-6 py-4">
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateAttendanceStatus(
                                            student.id,
                                            "Present",
                                          )
                                        }
                                        className={cn(
                                          "px-2.5 py-1 rounded-lg text-xs font-bold transition-all border cursor-pointer",
                                          status === "Present"
                                            ? "bg-emerald-600 border-emerald-600 text-white shadow-sm"
                                            : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100",
                                        )}
                                      >
                                        Present
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateAttendanceStatus(
                                            student.id,
                                            "Absent",
                                          )
                                        }
                                        className={cn(
                                          "px-2.5 py-1 rounded-lg text-xs font-bold transition-all border cursor-pointer",
                                          status === "Absent"
                                            ? "bg-rose-600 border-rose-600 text-white shadow-sm"
                                            : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-rose-50 hover:text-rose-600",
                                        )}
                                      >
                                        Absent
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateAttendanceStatus(
                                            student.id,
                                            "Late",
                                          )
                                        }
                                        className={cn(
                                          "px-2.5 py-1 rounded-lg text-xs font-bold transition-all border cursor-pointer",
                                          status === "Late"
                                            ? "bg-amber-500 border-amber-500 text-white shadow-sm"
                                            : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-amber-50 hover:text-amber-600",
                                        )}
                                      >
                                        Late
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const reason = prompt("Enter Early Leave Reason:", record?.earlyOutReason || "Early Departure");
                                          if (reason !== null) {
                                            handleUpdateAttendanceStatus(student.id, "Early Leave", reason);
                                          }
                                        }}
                                        className={cn(
                                          "px-2.5 py-1 rounded-lg text-xs font-bold transition-all border cursor-pointer",
                                          status === "Early Leave"
                                            ? "bg-purple-600 border-purple-600 text-white shadow-sm"
                                            : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-purple-50 hover:text-purple-600",
                                        )}
                                      >
                                        Early Leave
                                      </button>
                                      {status === "Not Recorded" && (
                                        <span className="ml-1 text-[10px] font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-full whitespace-nowrap">
                                          Unscanned
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-6 py-4">
                                    <input
                                      type="time"
                                      value={
                                        record?.inTime ||
                                        (status !== "Absent" &&
                                        status !== "Not Recorded"
                                          ? "08:30"
                                          : "")
                                      }
                                      disabled={
                                        status === "Absent" ||
                                        status === "Not Recorded"
                                      }
                                      onChange={(e) =>
                                        handleUpdateInTime(
                                          student.id,
                                          e.target.value,
                                        )
                                      }
                                      className="px-2 py-1 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                                    />
                                  </td>
                                  <td className="px-6 py-4">
                                    <input
                                      type="time"
                                      value={
                                        record?.outTime ||
                                        (status !== "Absent" &&
                                        status !== "Not Recorded"
                                          ? resolveForClass(student.class).closingTime
                                          : "")
                                      }
                                      disabled={
                                        status === "Absent" ||
                                        status === "Not Recorded"
                                      }
                                      onChange={(e) =>
                                        handleUpdateOutTime(
                                          student.id,
                                          e.target.value,
                                        )
                                      }
                                      className="px-2 py-1 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                                    />
                                  </td>
                                  <td className="px-6 py-4">
                                    {status === "Early Leave" ? (
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-[10px] font-bold text-purple-700 bg-purple-100 border border-purple-200 px-2 py-0.5 rounded-md whitespace-nowrap">
                                          🚪 Early Exit
                                        </span>
                                        <input
                                          type="text"
                                          placeholder="Reason..."
                                          value={record?.earlyOutReason || ""}
                                          onChange={(e) => handleUpdateEarlyOutReason(student.id, e.target.value)}
                                          className="px-2.5 py-1 text-xs text-purple-900 bg-purple-50/70 border border-purple-200 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-purple-400 font-semibold w-40"
                                        />
                                      </div>
                                    ) : (
                                      <input
                                        type="text"
                                        placeholder="Remarks..."
                                        value={record?.remarks || ""}
                                        onChange={(e) => handleUpdateRemarks(student.id, e.target.value)}
                                        className="px-2.5 py-1 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-slate-300 font-medium w-36"
                                      />
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )
                        ) : memberType === "Teacher" ? (
                        filteredTeachers.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="px-6 py-10 text-center font-medium text-slate-400"
                            >
                              No teachers found matching your criteria.
                            </td>
                          </tr>
                        ) : (
                          filteredTeachers.map((teacher) => {
                            const record =
                              attendanceMap[`${date}:${teacher.id}`];
                            const status = getCalculatedStatus(record, date);
                            const remarks = record?.remarks || "";
                            return (
                              <tr
                                key={teacher.id}
                                className={cn(
                                  "transition-colors group",
                                  status === "Present"
                                    ? "bg-emerald-50/30 hover:bg-emerald-50/70"
                                    : status === "Absent"
                                      ? "bg-rose-50/30 hover:bg-rose-50/70"
                                      : status === "Late"
                                        ? "bg-amber-50/30 hover:bg-amber-50/70"
                                        : status === "Early Leave"
                                          ? "bg-purple-50/30 hover:bg-purple-50/70"
                                          : "bg-purple-50/15 even:bg-indigo-50/20 hover:bg-purple-50/50"
                                )}
                              >
                                <td className="px-6 py-4 font-bold text-slate-900">
                                  {teacher.id || "-"}
                                </td>
                                <td className="px-6 py-4 font-bold text-slate-800">
                                  <div className="flex items-center gap-3">
                                    <img
                                      src={getMemberPhotoUrl(teacher)}
                                      alt={teacher.name}
                                      onError={(e) => {
                                        const fallback = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(teacher.name)}`;
                                        if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                                      }}
                                      className="w-9 h-9 rounded-full border border-slate-200 bg-white object-cover shrink-0 shadow-2xs"
                                      referrerPolicy="no-referrer"
                                    />
                                    <span>
                                      {teacher.name}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-6 py-4 font-bold text-slate-600">
                                  {teacher.subject || "Educator"}
                                </td>
                                <td className="px-6 py-4">
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateAttendanceStatus(
                                          teacher.id,
                                          "Present",
                                        )
                                      }
                                      className={cn(
                                        "px-2.5 py-1 rounded-lg text-xs font-bold transition-all border cursor-pointer",
                                        status === "Present"
                                          ? "bg-emerald-600 border-emerald-600 text-white shadow-sm"
                                          : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100",
                                      )}
                                    >
                                      Present
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateAttendanceStatus(
                                          teacher.id,
                                          "Absent",
                                        )
                                      }
                                      className={cn(
                                        "px-2.5 py-1 rounded-lg text-xs font-bold transition-all border cursor-pointer",
                                        status === "Absent"
                                          ? "bg-rose-600 border-rose-600 text-white shadow-sm"
                                          : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-rose-50 hover:text-rose-600",
                                      )}
                                    >
                                      Absent
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateAttendanceStatus(
                                          teacher.id,
                                          "Late",
                                        )
                                      }
                                      className={cn(
                                        "px-2.5 py-1 rounded-lg text-xs font-bold transition-all border cursor-pointer",
                                        status === "Late"
                                          ? "bg-amber-500 border-amber-500 text-white shadow-sm"
                                          : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-amber-50 hover:text-amber-600",
                                      )}
                                    >
                                      Late
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const reason = prompt("Enter Early Leave Reason:", record?.earlyOutReason || "Early Departure");
                                        if (reason !== null) {
                                          handleUpdateAttendanceStatus(teacher.id, "Early Leave", reason);
                                        }
                                      }}
                                      className={cn(
                                        "px-2.5 py-1 rounded-lg text-xs font-bold transition-all border cursor-pointer",
                                        status === "Early Leave"
                                          ? "bg-purple-600 border-purple-600 text-white shadow-sm"
                                          : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-purple-50 hover:text-purple-600",
                                      )}
                                    >
                                      Early Leave
                                    </button>
                                    {status === "Not Recorded" && (
                                      <span className="ml-1 text-[10px] font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-full whitespace-nowrap">
                                        Not Recorded
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-6 py-4">
                                  <input
                                    type="time"
                                    value={
                                      record?.inTime ||
                                      (status !== "Absent" &&
                                      status !== "Not Recorded"
                                        ? "09:00"
                                        : "")
                                    }
                                    disabled={
                                      status === "Absent" ||
                                      status === "Not Recorded"
                                    }
                                    onChange={(e) =>
                                      handleUpdateInTime(
                                        teacher.id,
                                        e.target.value,
                                      )
                                    }
                                    className="px-2 py-1 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                                  />
                                </td>
                                <td className="px-6 py-4">
                                  <input
                                    type="time"
                                    value={
                                      record?.outTime ||
                                      (status !== "Absent" &&
                                      status !== "Not Recorded"
                                        ? "15:00"
                                        : "")
                                    }
                                    disabled={
                                      status === "Absent" ||
                                      status === "Not Recorded"
                                    }
                                    onChange={(e) =>
                                      handleUpdateOutTime(
                                        teacher.id,
                                        e.target.value,
                                      )
                                    }
                                    className="px-2 py-1 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                                  />
                                </td>
                                <td className="px-6 py-4">
                                  {status === "Early Leave" ? (
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[10px] font-bold text-purple-700 bg-purple-100 border border-purple-200 px-2 py-0.5 rounded-md whitespace-nowrap">
                                        🚪 Early Exit
                                      </span>
                                      <input
                                        type="text"
                                        placeholder="Reason..."
                                        value={record?.earlyOutReason || ""}
                                        onChange={(e) => handleUpdateEarlyOutReason(teacher.id, e.target.value)}
                                        className="px-2.5 py-1 text-xs text-purple-900 bg-purple-50/70 border border-purple-200 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-purple-400 font-semibold w-40"
                                      />
                                    </div>
                                  ) : (
                                    <input
                                      type="text"
                                      placeholder="Remarks..."
                                      value={record?.remarks || ""}
                                      onChange={(e) => handleUpdateRemarks(teacher.id, e.target.value)}
                                      className="px-2.5 py-1 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-slate-300 font-medium w-36"
                                    />
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )
                      ) : null
                    ) : (
                      filteredAttendanceData.map((record) => (
                        <tr
                          key={record.id}
                          className="hover:bg-slate-50 transition-colors group"
                        >
                          <td className="px-6 py-4 font-bold text-slate-900">
                            {record.class}
                          </td>
                          <td className="px-6 py-4 font-bold text-slate-800">
                            {format(new Date(record.date), "MMM dd, yyyy")}
                          </td>
                          <td className="px-6 py-4 text-emerald-600 font-black text-base">
                            {record.present}
                          </td>
                          <td className="px-6 py-4 text-rose-600 font-black text-base">
                            {record.absent}
                          </td>
                          <td className="px-6 py-4 text-amber-600 font-black text-base">
                            {record.late}
                          </td>
                          <td className="px-6 py-4 text-slate-700 font-medium">
                            <div className="flex items-center gap-2">
                              {record.markedBy === "Face ID System" ? (
                                <span className="flex items-center gap-1.5 text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-1 rounded-md font-bold text-xs">
                                  <ScanFace className="w-3.5 h-3.5" /> AI Verified
                                </span>
                              ) : record.markedBy === "QR Scanner" ? (
                                <span className="flex items-center gap-1.5 text-blue-700 bg-blue-50 border border-blue-100 px-2 py-1 rounded-md font-bold text-xs">
                                  <QrCode className="w-3.5 h-3.5" /> QR Scanned
                                </span>
                              ) : (
                                <span className="block font-bold text-slate-700">
                                  {record.markedBy}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <div className="flex items-center justify-end gap-3">
                              <span className="px-3 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-full text-xs font-bold">
                                {record.status}
                              </span>
                              <button
                                onClick={() => openEditModal(record)}
                                className="p-1.5 text-blue-500 hover:text-blue-700 hover:bg-blue-50 border border-transparent hover:border-blue-100 rounded-xl transition-colors opacity-0 group-hover:opacity-100"
                              >
                                <Edit2 className="w-4 h-4" />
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
          )}
            </div>
          </div>
        )}

        {activeTab === "qr" && (
          settings.enableQrAttendance !== false ? (
            <Suspense
              fallback={
                <div className="p-12 text-center text-slate-500 flex flex-col items-center justify-center">
                  <Loader2 className="w-8 h-8 animate-spin mb-4" />
                  Loading Scanner...
                </div>
              }
            >
              <QRScanner
                onExit={() => setActiveTab("overview")}
                initialRole={memberType}
                selectedMemberType={memberType}
                onRoleChange={(role) => setMemberType(role === "Student" || role === "Teacher" ? role : "Student")}
              />
            </Suspense>
          ) : (
            <div className="bg-white rounded-[2rem] border border-slate-200 p-8 text-center max-w-2xl mx-auto my-12 shadow-sm space-y-6">
              <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center mx-auto border border-rose-100">
                <QrCode className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-bold text-slate-800">QR Scanner Attendance is Disabled</h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
                  The Super Admin has turned off QR-based attendance scanning for the school directory. You can manually check-in or enable this feature in Settings.
                </p>
              </div>
              <div className="flex justify-center gap-4">
                <button
                  onClick={() => setActiveTab("overview")}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition-colors text-sm cursor-pointer"
                >
                  Back to Overview
                </button>
                <a
                  href="/admin/settings?category=other_pages"
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold hover:bg-indigo-700 transition-all text-sm flex items-center gap-1 shadow-md shadow-indigo-600/10"
                >
                  Configure Channels
                </a>
              </div>
            </div>
          )
        )}
        {activeTab === "face" && (
          settings.enableFaceAttendance !== false ? (
            <FaceScanner 
              onExit={() => setActiveTab("overview")} 
              initialFilterType={faceScannerFilterType}
              initialFilterClass={faceScannerFilterClass}
            />
          ) : (
            <div className="bg-white rounded-[2rem] border border-slate-200 p-8 text-center max-w-2xl mx-auto my-12 shadow-sm space-y-6">
              <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center mx-auto border border-rose-100">
                <ScanFace className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-bold text-slate-800">Face Recognition Attendance is Disabled</h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
                  The Super Admin has turned off camera-based Face Recognition attendance tracking. Standard manual grid registers remain fully active.
                </p>
              </div>
              <div className="flex justify-center gap-4">
                <button
                  onClick={() => setActiveTab("overview")}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition-colors text-sm cursor-pointer"
                >
                  Back to Overview
                </button>
                <a
                  href="/admin/settings?category=other_pages"
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold hover:bg-indigo-700 transition-all text-sm flex items-center gap-1 shadow-md shadow-indigo-600/10"
                >
                  Configure Channels
                </a>
              </div>
            </div>
          )
        )}
        {activeTab === "absent-manager" && (
          <div className="space-y-4 sm:space-y-6 animate-fade-in bg-gradient-to-b from-indigo-50/60 via-slate-50 to-slate-50 sm:bg-none sm:bg-slate-50 p-3 sm:p-6 rounded-2xl sm:rounded-3xl border border-indigo-100 sm:border-slate-100 shadow-inner">
             {/* Header */}
             <div className="flex flex-col lg:flex-row lg:justify-between lg:items-start gap-3 sm:gap-4 bg-white p-3.5 sm:p-6 rounded-2xl border border-slate-200">
                <div className="space-y-3 sm:space-y-4 flex-1">
                   <div>
                      <h3 className="text-base sm:text-xl font-bold text-slate-800 flex items-center gap-2">
                         <ScanFace className="w-5 h-5 sm:w-6 sm:h-6 text-indigo-500 shrink-0" />
                         <span>Live Attendance Monitor</span>
                         <span className="hidden sm:inline">(रीयल-टाइम मॉनिटर)</span>
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-500 mt-0.5 sm:mt-1">
                         View date-wise, class-wise, and teacher-wise attendance history and records. Watch results filter instantly.
                      </p>
                   </div>
                   
                   {/* Category & Class/Teacher Filters */}
                   <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
                      <div className="flex bg-slate-100 p-1 rounded-xl">
                         {(["All", "Student", "Teacher"] as const).map((cat) => (
                            <button
                               key={cat}
                               onClick={() => {
                                  setMonitorCategoryFilter(cat);
                                  if (cat !== "Student" && cat !== "All") setMonitorClassFilter("");
                                  if (cat !== "Teacher" && cat !== "All") setMonitorTeacherFilter("");
                               }}
                               className={cn(
                                  "px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-bold rounded-lg transition-colors",
                                  monitorCategoryFilter === cat
                                     ? "bg-white text-slate-800 shadow-sm border border-slate-200"
                                     : "text-slate-500 hover:text-slate-700"
                               )}
                            >
                               {cat}
                            </button>
                         ))}
                      </div>

                      {(monitorCategoryFilter === "All" || monitorCategoryFilter === "Student") && (
                         <select
                            value={monitorClassFilter}
                            onChange={(e) => setMonitorClassFilter(e.target.value)}
                            className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl px-2.5 sm:px-3 py-1.5 outline-none focus:border-indigo-300"
                         >

                            {classes.map((cls) => (
                               <option key={cls} value={cls}>{cls}</option>
                            ))}
                         </select>
                      )}

                      {(monitorCategoryFilter === "All" || monitorCategoryFilter === "Teacher") && (
                         <select
                            value={monitorTeacherFilter}
                            onChange={(e) => setMonitorTeacherFilter(e.target.value)}
                            className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl px-2.5 sm:px-3 py-1.5 outline-none focus:border-indigo-300 max-w-[160px] sm:max-w-[180px]"
                         >
                            <option value="">All Teachers</option>
                            {teachers.map((t) => (
                               <option key={t.id} value={t.id}>{t.name}</option>
                            ))}
                         </select>
                      )}
                   </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 lg:self-end flex-wrap w-full lg:w-auto">
                   {/* Status Filter */}
                   <div className="flex bg-slate-100 p-1 rounded-xl overflow-x-auto scrollbar-none">
                      {(["All", "Present", "Absent", "Late", "Early Leave"] as const).map((status) => (
                         <button
                            key={status}
                            onClick={() => setMonitorStatusFilter(status)}
                            className={cn(
                               "px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0",
                               monitorStatusFilter === status
                                  ? status === "Absent" ? "bg-rose-500 text-white shadow-sm"
                                  : status === "Present" ? "bg-emerald-500 text-white shadow-sm"
                                  : status === "Late" ? "bg-amber-500 text-white shadow-sm"
                                  : status === "Early Leave" ? "bg-purple-600 text-white shadow-sm"
                                  : "bg-indigo-600 text-white shadow-sm"
                                  : "text-slate-500 hover:text-slate-700 hover:bg-slate-200"
                            )}
                         >
                            {status}
                         </button>
                      ))}
                   </div>

                   {/* Date picker for history lookup */}
                   <div className="flex items-center justify-between sm:justify-start gap-1.5 bg-indigo-50/70 p-1.5 px-3 rounded-xl border border-indigo-100 text-indigo-700 text-xs font-extrabold shadow-xs">
                      <span className="flex items-center gap-1.5">
                        <CalendarIcon className="w-4 h-4 text-indigo-500 shrink-0" />
                        <span>Date:</span>
                      </span>
                      <input
                         type="date"
                         value={date}
                         onChange={(e) => setDate(e.target.value)}
                         className="bg-transparent border-none text-indigo-900 font-extrabold outline-none cursor-pointer focus:ring-0 p-0 text-xs w-28 font-mono"
                      />
                   </div>

                   <div className="grid grid-cols-2 sm:flex gap-1.5">
                     <button
                       onClick={printMonitorList}
                       className="flex items-center justify-center gap-1.5 bg-indigo-50 border border-indigo-200 text-indigo-700 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-bold hover:bg-indigo-100 transition-colors shadow-sm cursor-pointer"
                     >
                       <Printer className="w-3.5 h-3.5 shrink-0" />
                       <span>Print List</span>
                     </button>
                     <button
                       onClick={exportMonitorList}
                       className="flex items-center justify-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-bold hover:bg-emerald-100 transition-colors shadow-sm cursor-pointer"
                     >
                       <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                       <span>Download Excel</span>
                     </button>
                   </div>
                </div>
             </div>

             {/* Monitor List (Grouped) */}
             {(() => {
                // Group the data by groupByKey
                const groupedData = currentMonitorData.reduce<Record<string, typeof currentMonitorData>>((acc, member) => {
                   const key = member.groupByKey || "Other";
                   if (!acc[key]) acc[key] = [];
                   acc[key].push(member);
                   return acc;
                }, {});

                const groupKeys = Object.keys(groupedData).sort();

                if (groupKeys.length === 0) {
                   return (
                      <div className="text-center py-16 bg-white p-8 rounded-3xl border border-slate-200 shadow-sm space-y-3">
                         <div className="mx-auto w-16 h-16 bg-slate-50 text-slate-500 rounded-full flex items-center justify-center border border-slate-200">
                            <UserX className="w-8 h-8" />
                         </div>
                         <h4 className="font-bold text-lg text-slate-800">No Members Match the Filter</h4>
                         <p className="text-sm text-slate-500 max-w-sm mx-auto">
                            No profiles found matching current filters. Try changing your class selection, search query, or status flag above.
                         </p>
                      </div>
                   );
                }

                return (
                   <div className="space-y-8">
                      {groupKeys.map((group) => (
                         <div key={group} className="space-y-4">
                            <div className="flex items-center gap-3">
                               <h4 className="text-lg font-black text-slate-800 bg-white px-4 py-1.5 rounded-xl border border-slate-200 shadow-sm">
                                  {group}
                               </h4>
                               <div className="h-px bg-slate-200 flex-1"></div>
                               <span className="text-xs font-bold text-slate-400 bg-slate-50 px-2 py-1 rounded-lg border">
                                  {groupedData[group].length} Members
                               </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
                               {groupedData[group].map((member) => {
                                  const fallbackAvatar = `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(member.name)}`;
                                  const avatar = member.photoUrl && !member.photoUrl.includes("dicebear") && !member.photoUrl.includes("unsplash") ? member.photoUrl : fallbackAvatar;
                                  
                                  const currentStatus = getCalculatedStatus(member.record, date);
                                  const statusColors = {
                                     "Present": "bg-emerald-50 text-emerald-700 border-emerald-200",
                                     "Late": "bg-amber-50 text-amber-700 border-amber-200",
                                     "Absent": "bg-rose-50 text-rose-700 border-rose-200",
                                     "Early Leave": "bg-purple-50 text-purple-700 border-purple-200",
                                     "Holiday": "bg-blue-50 text-blue-700 border-blue-200",
                                  } as any;

                                  const typeColors = {
                                     "Student": "bg-slate-100 text-slate-600 border-slate-200",
                                     "Teacher": "bg-indigo-50 text-indigo-700 border-indigo-100",
                                     "Other Staff": "bg-violet-50 text-violet-700 border-violet-100"
                                  } as any;

                                  const mobileAccent =
                                     currentStatus === "Present" ? "border-l-4 border-l-emerald-500 sm:border-l sm:border-l-slate-200"
                                     : currentStatus === "Absent" ? "border-l-4 border-l-rose-500 sm:border-l sm:border-l-slate-200"
                                     : currentStatus === "Late" ? "border-l-4 border-l-amber-500 sm:border-l sm:border-l-slate-200"
                                     : currentStatus === "Early Leave" ? "border-l-4 border-l-purple-500 sm:border-l sm:border-l-slate-200"
                                     : "";

                                  return (
                                     <div key={member.id} className={cn("bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-5 shadow-sm hover:shadow-md hover:border-slate-300 transition-all flex flex-col justify-between group", mobileAccent)}>
                                        <div className="flex items-start justify-between gap-4 mb-3">
                                           <div className="flex items-start gap-4 flex-1">
                                              <img 
                                                 src={avatar} 
                                                 referrerPolicy="no-referrer"
                                                 onError={(e) => { (e.target as HTMLImageElement).src = fallbackAvatar; }}
                                                 alt={member.name} 
                                                 className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-100 object-cover shrink-0"
                                              />
                                              <div className="min-w-0">
                                                 <div className="flex items-center gap-2 flex-wrap mb-1">
                                                    <span className={`text-[9px] font-bold tracking-widest uppercase px-1.5 py-0.5 rounded-md border ${typeColors[member.type]}`}>
                                                       {member.type}
                                                    </span>
                                                    {member.roll && (
                                                       <span className="text-[9px] font-mono text-slate-500 font-bold bg-slate-50 border px-1.5 py-0.5 rounded-md">
                                                          R: {member.roll}
                                                       </span>
                                                    )}
                                                 </div>
                                                 <h4 className="font-bold text-slate-800 text-sm truncate group-hover:text-indigo-600 transition-colors">
                                                    {member.name}
                                                 </h4>
                                                 <p className="text-[11px] text-slate-500 font-medium truncate">
                                                    {member.details}
                                                 </p>
                                              </div>
                                           </div>
                                           <div className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg border shrink-0 ${statusColors[currentStatus] || "bg-slate-50 text-slate-600 border-slate-200"}`}>
                                              {currentStatus || "UNKNOWN"}
                                           </div>
                                        </div>

                                        {/* Status Details */}
                                        {(member.record?.inTime || member.record?.outTime || member.record?.remarks || member.record?.earlyOutReason) && (
                                           <div className="mb-4 bg-slate-50 rounded-xl p-2.5 border border-slate-100 flex flex-wrap gap-x-4 gap-y-1 mt-2">
                                              {member.record?.inTime && (
                                                 <span className="text-[10px] text-slate-600 flex items-center gap-1 font-mono">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> In: {member.record.inTime}
                                                 </span>
                                              )}
                                              {member.record?.outTime && (
                                                 <span className="text-[10px] text-slate-600 flex items-center gap-1 font-mono">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-400"></span> Out: {member.record.outTime}
                                                 </span>
                                              )}
                                              {(member.record?.earlyOutReason || member.record?.remarks) && (
                                                 <span className="text-[10px] text-slate-500 truncate max-w-full">
                                                    💬 {member.record.earlyOutReason || member.record.remarks}
                                                 </span>
                                              )}
                                           </div>
                                        )}
                                        {!member.record?.inTime && !member.record?.outTime && !member.record?.remarks && !member.record?.earlyOutReason && (
                                            <div className="mb-4 h-[1px]"></div>
                                        )}

                                        {/* Manual Adjustment Actions */}
                                        <div className="pt-3 border-t border-slate-100">
                                           <div className="text-[10px] text-slate-400 font-bold mb-2 uppercase tracking-wider flex justify-between">
                                              Quick Shift
                                              <span className="text-[8px] bg-indigo-50 text-indigo-500 px-1.5 py-0.5 rounded tracking-normal">Manual</span>
                                           </div>
                                           <div className="grid grid-cols-5 gap-1.5">
                                              <button
                                                 onClick={() => {
                                                    saveAttendanceRecord(member.id, date, {
                                                       status: "Present",
                                                       inTime: "08:30",
                                                       remarks: "Marked Present via Live Monitor"
                                                    }).catch(console.error);
                                                 }}
                                                 className="py-1.5 px-0.5 bg-emerald-50 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100 hover:border-emerald-300 rounded-lg border border-emerald-100 transition-colors flex flex-col items-center gap-0.5 cursor-pointer"
                                                 title="Mark Present"
                                              >
                                                 <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                                                 <span className="truncate">Present</span>
                                              </button>
                                              <button
                                                 onClick={() => {
                                                    saveAttendanceRecord(member.id, date, {
                                                       status: "Absent",
                                                       remarks: "Marked Absent via Live Monitor"
                                                    }).catch(console.error);
                                                 }}
                                                 className="py-1.5 px-0.5 bg-rose-50 text-[10px] font-bold text-rose-700 hover:bg-rose-100 hover:border-rose-300 rounded-lg border border-rose-100 transition-colors flex flex-col items-center gap-0.5 cursor-pointer"
                                                 title="Mark Absent"
                                              >
                                                 <XCircle className="w-3.5 h-3.5 text-rose-600" />
                                                 <span className="truncate">Absent</span>
                                              </button>
                                              <button
                                                 onClick={() => {
                                                    saveAttendanceRecord(member.id, date, {
                                                       status: "Late",
                                                       inTime: "09:30",
                                                       remarks: "Marked Late via Live Monitor"
                                                    }).catch(console.error);
                                                 }}
                                                 className="py-1.5 px-0.5 bg-amber-50 text-[10px] font-bold text-amber-700 hover:bg-amber-100 hover:border-amber-300 rounded-lg border border-amber-100 transition-colors flex flex-col items-center gap-0.5 cursor-pointer"
                                                 title="Mark Late"
                                              >
                                                 <Clock className="w-3.5 h-3.5 text-amber-600" />
                                                 <span className="truncate">Late</span>
                                              </button>
                                              <button
                                                 onClick={() => {
                                                    const reason = prompt("Enter Early Leave Reason:", "Early Departure");
                                                    if (reason !== null) {
                                                       saveAttendanceRecord(member.id, date, {
                                                          status: "Early Leave",
                                                          outTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
                                                          earlyOutReason: reason || "Early Departure",
                                                          remarks: `Early Leave (${reason || "Departure"})`
                                                       }).catch(console.error);
                                                    }
                                                 }}
                                                 className="py-1.5 px-0.5 bg-purple-50 text-[10px] font-bold text-purple-700 hover:bg-purple-100 hover:border-purple-300 rounded-lg border border-purple-100 transition-colors flex flex-col items-center gap-0.5 cursor-pointer"
                                                 title="Mark Early Leave"
                                              >
                                                 <Clock className="w-3.5 h-3.5 text-purple-600" />
                                                 <span className="truncate">Early</span>
                                              </button>
                                              <button
                                                 onClick={() => {
                                                    const record = attendanceMap[`${date}:${member.id}`];
                                                    openEditModal(record || {
                                                       id: `${date}:${member.id}`,
                                                       date,
                                                       memberId: member.id,
                                                       status: "Absent",
                                                       remarks: "",
                                                       class: member.type === "Student" ? (member as any).class : "",
                                                       section: member.type === "Student" ? (member as any).section : ""
                                                    });
                                                 }}
                                                 className="py-1.5 px-0.5 bg-slate-50 text-[10px] font-bold text-slate-700 hover:bg-slate-150 hover:border-slate-300 rounded-lg border border-slate-200/60 transition-colors flex flex-col items-center gap-0.5 cursor-pointer"
                                                 title="Edit Details"
                                              >
                                                 <Edit2 className="w-3.5 h-3.5 text-slate-500" />
                                                 <span className="truncate">Edit</span>
                                              </button>
                                           </div>
                                        </div>
                                     </div>
                                  );
                               })}
                            </div>
                         </div>
                      ))}
                   </div>
                );
             })()}
          </div>
        )}

        {activeTab === "monthly-ledger" && (() => {
          const totalDays = new Date(registerYear, registerMonth + 1, 0).getDate();
          const weekdayShorts = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
          
          const daysArray = [];
          for (let d = 1; d <= totalDays; d++) {
            const curDate = new Date(registerYear, registerMonth, d);
            daysArray.push({
              dayNum: d,
              dayName: weekdayShorts[curDate.getDay()],
              dateStr: `${registerYear}-${String(registerMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
            });
          }

          let membersList: any[] = [];
          if (registerTargetType === "Student") {
            membersList = students.filter((s) => s.class === registerClass && (!registerSection || s.section === registerSection));
            membersList.sort((a, b) => {
              const rA = parseInt(a.roll) || 999;
              const rB = parseInt(b.roll) || 999;
              if (rA !== rB) return rA - rB;
              return a.name.localeCompare(b.name);
            });
          } else {
            membersList = [...teachers].sort((a, b) => a.name.localeCompare(b.name));
          }

          return (
            <div className="space-y-4 sm:space-y-6 animate-fade-in">
              {/* Interactive Filters Panel */}
              <div className="bg-gradient-to-br from-white via-emerald-50/35 to-cyan-50/35 sm:bg-none sm:bg-white p-3.5 sm:p-6 rounded-2xl sm:rounded-3xl border border-emerald-200/70 sm:border-slate-200/80 shadow-xs space-y-3 sm:space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
                  <div>
                    <h3 className="font-bold text-base sm:text-lg text-slate-800 flex items-center gap-2">
                      <CalendarIcon className="w-5 h-5 text-emerald-600 sm:text-indigo-500 shrink-0" />
                      <span>Monthly Register Ledger</span>
                      <span className="hidden sm:inline">(मासिक उपस्थिति रजिस्टर)</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      View, filter, edit custom class/staff lists, and export official printable ledgers.
                    </p>
                  </div>
                  
                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-3">
                    <button
                      onClick={() => {
                        exportMonthlyRegisterCSV(
                          registerMonth,
                          registerYear,
                          registerTeacher,
                          registerClass,
                          registerSection,
                          registerTargetType
                        );
                      }}
                      className="flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 bg-white border border-emerald-200 sm:border-slate-200 rounded-xl text-[11px] sm:text-xs font-bold text-emerald-700 sm:text-slate-700 hover:bg-slate-50 transition-colors shadow-xs cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 shrink-0" />
                      <span className="truncate">Download CSV</span>
                    </button>
                    <button
                      onClick={() => {
                        printMonthlyRegister(
                          registerMonth,
                          registerYear,
                          registerTeacher,
                          registerClass,
                          registerSection,
                          registerTargetType
                        );
                      }}
                      className="flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 bg-indigo-600 hover:bg-indigo-700 rounded-xl text-[11px] sm:text-xs font-bold text-white transition-colors shadow-sm cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      <span className="truncate">Print PDF</span>
                    </button>
                    <button
                      onClick={() => {
                        exportMonthlyEarlyOutCSV(
                          registerMonth,
                          registerYear,
                          registerTeacher,
                          registerClass,
                          registerSection,
                          registerTargetType
                        );
                      }}
                      className="flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 bg-white border border-teal-200 hover:bg-teal-50 rounded-xl text-[11px] sm:text-xs font-bold text-teal-700 transition-colors shadow-xs cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-600 shrink-0" />
                      <span className="truncate">Early Out CSV</span>
                    </button>
                    <button
                      onClick={() => {
                        printMonthlyEarlyOutRegister(
                          registerMonth,
                          registerYear,
                          registerTeacher,
                          registerClass,
                          registerSection,
                          registerTargetType
                        );
                      }}
                      className="flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 bg-teal-600 hover:bg-teal-700 rounded-xl text-[11px] sm:text-xs font-bold text-white transition-colors shadow-sm cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white shrink-0" />
                      <span className="truncate">Early Out Report</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-4 pt-2 border-t border-slate-100">
                  {/* Target Selector */}
                  <div>
                    <label className="block text-[10px] uppercase font-black text-slate-400 tracking-wider mb-1">
                      Type
                    </label>
                    <select
                      value={registerTargetType}
                      onChange={(e) => setRegisterTargetType(e.target.value as "Student" | "Teacher")}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="Student">Students</option>
                      <option value="Teacher">Teachers / Faculty</option>
                    </select>
                  </div>

                  {/* Month Selector */}
                  <div>
                    <label className="block text-[10px] uppercase font-black text-slate-400 tracking-wider mb-1">
                      Month
                    </label>
                    <select
                      value={registerMonth}
                      onChange={(e) => setRegisterMonth(parseInt(e.target.value, 10))}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                    >
                      {[
                        "January", "February", "March", "April", "May", "June",
                        "July", "August", "September", "October", "November", "December"
                      ].map((m, idx) => (
                        <option key={idx} value={idx}>{m}</option>
                      ))}
                    </select>
                  </div>

                  {/* Year Selector */}
                  <div>
                    <label className="block text-[10px] uppercase font-black text-slate-400 tracking-wider mb-1">
                      Year
                    </label>
                    <select
                      value={registerYear}
                      onChange={(e) => setRegisterYear(parseInt(e.target.value, 10))}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                    >
                      {[2024, 2025, 2026, 2027, 2028, 2029, 2030].map((y) => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>

                  {/* Class (Only if student) */}
                  {registerTargetType === "Student" ? (
                    <>
                      <div>
                        <label className="block text-[10px] uppercase font-black text-slate-400 tracking-wider mb-1">
                          Class
                        </label>
                        <select
                          value={registerClass}
                          onChange={(e) => {
                            setRegisterClass(e.target.value);
                            setRegisterSection("");
                          }}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                        >
                          {classes.map((cls) => (
                            <option key={cls} value={cls}>{cls}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase font-black text-slate-400 tracking-wider mb-1">
                          Section
                        </label>
                        <select
                          value={registerSection}
                          onChange={(e) => setRegisterSection(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                        >
                          <option value="">All Sections</option>
                          {availableRegisterSections.map((sec) => (
                            <option key={sec} value={sec}>{sec}</option>
                          ))}
                        </select>
                      </div>
                    </>
                  ) : (
                    <div className="col-span-2 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-xl p-2.5 self-end text-center">
                      📊 Showing All Registered Faculty & Staff Members
                    </div>
                  )}

                  {/* Custom Teacher Name */}
                  <div>
                    <label className="block text-[10px] uppercase font-black text-slate-400 tracking-wider mb-1">
                      Teacher Name / Header
                    </label>
                    <input
                      type="text"
                      value={registerTeacher}
                      onChange={(e) => setRegisterTeacher(e.target.value)}
                      placeholder="Teacher Name"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>

              {/* Ledger Grid Card */}
              <div className="bg-white rounded-[2rem] border border-slate-200 overflow-hidden shadow-xs">
                {membersList.length === 0 ? (
                  <div className="p-12 text-center text-slate-500 space-y-2">
                    <Users className="w-10 h-10 text-slate-300 mx-auto" />
                    <p className="font-bold text-sm">No members found for the selected criteria.</p>
                    <p className="text-xs text-slate-400">Please choose another class, section or category.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto max-w-full">
                    <table className="w-full table-auto border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200">
                          <th className="px-4 py-3 text-left text-[11px] font-black text-slate-400 uppercase tracking-wider sticky left-0 bg-slate-50 z-10 border-r border-slate-200 min-w-[190px]">
                            {registerTargetType === "Student" ? "Student Name" : "Teacher Name"}
                          </th>
                          <th className="px-3 py-3 text-center text-[11px] font-black text-slate-400 uppercase tracking-wider border-r border-slate-200 min-w-[60px]">
                            {registerTargetType === "Student" ? "Roll" : "ID"}
                          </th>
                          {daysArray.map((day) => (
                            <th
                              key={day.dayNum}
                              className={cn(
                                "px-2 py-3 text-center text-[10px] font-bold border-r border-slate-150 min-w-[34px]",
                                day.dayName === "Su" ? "bg-rose-50/70 text-rose-600" : "text-slate-600"
                              )}
                            >
                              <span className="block font-extrabold">{day.dayNum}</span>
                              <span className="block text-[8px] uppercase font-black text-slate-400 tracking-tight mt-0.5">{day.dayName}</span>
                            </th>
                          ))}
                          <th className="px-3 py-3 text-center text-[10px] font-black text-emerald-600 uppercase tracking-wider bg-emerald-50/50 border-l border-slate-200 min-w-[40px]">P</th>
                          <th className="px-3 py-3 text-center text-[10px] font-black text-rose-600 uppercase tracking-wider bg-rose-50/50 border-l border-slate-150 min-w-[40px]">A</th>
                          <th className="px-3 py-3 text-center text-[10px] font-black text-amber-600 uppercase tracking-wider bg-amber-50/50 border-l border-slate-150 min-w-[40px]">L</th>
                          <th className="px-3 py-3 text-center text-[10px] font-black text-teal-600 uppercase tracking-wider bg-teal-50/50 border-l border-slate-150 min-w-[40px]">EO</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {membersList.map((member, index) => {
                          let presentCount = 0;
                          let absentCount = 0;
                          let lateCount = 0;
                          let earlyOutCount = 0;

                          return (
                            <tr key={member.id} className="hover:bg-slate-50/50 transition-colors">
                              {/* Name Column */}
                              <td className="px-4 py-2.5 text-xs font-bold text-slate-800 bg-white sticky left-0 z-10 border-r border-slate-150 shadow-[1px_0_0_rgba(226,232,240,0.8)]">
                                <div className="flex items-center gap-2.5">
                                  <img
                                    src={getMemberPhotoUrl(member)}
                                    alt={member.name}
                                    onError={(e) => {
                                      const fallback = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(member.name)}`;
                                      if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                                    }}
                                    className="w-7 h-7 rounded-full border border-slate-200 bg-white object-cover shrink-0"
                                    referrerPolicy="no-referrer"
                                  />
                                  <div className="min-w-0">
                                    <p className="line-clamp-1">{member.name}</p>
                                    {registerTargetType === "Student" && member.section && (
                                      <p className="text-[9px] text-slate-400 font-extrabold uppercase mt-0.5">Sec {member.section}</p>
                                    )}
                                    {registerTargetType === "Teacher" && member.subject && (
                                      <p className="text-[9px] text-indigo-500 font-extrabold uppercase mt-0.5">{member.subject}</p>
                                    )}
                                  </div>
                                </div>
                              </td>
                              {/* Roll/ID Column */}
                              <td className="px-3 py-2.5 text-center text-xs font-semibold text-slate-500 border-r border-slate-150">
                                {registerTargetType === "Student" ? (member.roll || index + 1) : member.id}
                              </td>
                              {/* Days Columns */}
                              {daysArray.map((day) => {
                                const record = attendanceMap[`${day.dateStr}:${member.id}`];
                                let symbol = "";
                                let cellColorClass = "text-slate-300";

                                if (record && record.status) {
                                  const timing = resolveForClass(member.class);
                                  const isEarlyOut = record.status === "EARLY LEAVE" || !!record.earlyOutReason || (record.outTime && record.outTime < timing.earlyLeaveCutoff);
                                  if (isEarlyOut) {
                                    symbol = "E";
                                    earlyOutCount++;
                                    presentCount++;
                                    cellColorClass = "bg-teal-50 text-teal-700 font-extrabold border border-teal-100 rounded-md";
                                  } else if (record.status === "Present" || record.status === "PRESENT" || record.status === "LEFT") {
                                    symbol = "P";
                                    presentCount++;
                                    cellColorClass = "bg-emerald-50 text-emerald-700 font-black border border-emerald-100 rounded-md";
                                  } else if (record.status === "Absent" || record.status === "ABSENT") {
                                    symbol = "A";
                                    absentCount++;
                                    cellColorClass = "bg-rose-50 text-rose-700 font-black border border-rose-100 rounded-md";
                                  } else if (record.status === "Late" || record.status === "LATE") {
                                    symbol = "L";
                                    lateCount++;
                                    cellColorClass = "bg-amber-50 text-amber-700 font-black border border-amber-100 rounded-md";
                                  }
                                } else if (day.dayName === "Su") {
                                  symbol = "Su";
                                  cellColorClass = "bg-slate-50 text-slate-400/70 border border-slate-100 rounded-md";
                                }

                                return (
                                  <td
                                    key={day.dayNum}
                                    className={cn(
                                      "p-1 text-center text-[10px] border-r border-slate-100",
                                      day.dayName === "Su" && !symbol ? "bg-rose-50/20" : ""
                                    )}
                                  >
                                    {symbol ? (
                                      <span className={cn("inline-flex w-7 h-7 items-center justify-center text-center text-[10px] leading-none transition-all", cellColorClass)}>
                                        {symbol}
                                      </span>
                                    ) : (
                                      <span className="inline-block w-1.5 h-1.5 bg-slate-200 rounded-full"></span>
                                    )}
                                  </td>
                                );
                              })}
                              {/* Present Total */}
                              <td className="px-3 py-2.5 text-center text-xs font-black text-emerald-700 bg-emerald-50/40 border-l border-slate-200">
                                {presentCount}
                              </td>
                              {/* Absent Total */}
                              <td className="px-3 py-2.5 text-center text-xs font-black text-rose-700 bg-rose-50/40 border-l border-slate-150">
                                {absentCount}
                              </td>
                              {/* Late Total */}
                              <td className="px-3 py-2.5 text-center text-xs font-black text-amber-700 bg-amber-50/40 border-l border-slate-150">
                                {lateCount}
                              </td>
                              {/* Early Out Total */}
                              <td className="px-3 py-2.5 text-center text-xs font-black text-teal-700 bg-teal-50/40 border-l border-slate-150 animate-fade-in">
                                {earlyOutCount}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {isEditModalOpen && editRecord && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <h3 className="font-bold text-xl text-slate-800">
                Edit Attendance Record
              </h3>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="p-2 bg-white border border-slate-200 text-slate-400 hover:text-rose-500 rounded-full hover:bg-rose-50 transition-colors shadow-sm"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">
                  Class / Section
                </label>
                <input
                  type="text"
                  value={editRecord.class}
                  disabled
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-600 font-medium"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">
                  Present
                </label>
                <input
                  type="number"
                  value={editRecord.present}
                  onChange={(e) => handleModalChange("present", e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-800 font-bold focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">
                  Absent
                </label>
                <input
                  type="number"
                  value={editRecord.absent}
                  onChange={(e) => handleModalChange("absent", e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-800 font-bold focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">
                  Late
                </label>
                <input
                  type="number"
                  value={editRecord.late}
                  onChange={(e) => handleModalChange("late", e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-800 font-bold focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>
            <div className="p-6 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-3 mt-auto">
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="px-6 py-2.5 bg-white border border-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={saveEditModal}
                className="px-6 py-2.5 bg-indigo-600 text-white font-bold rounded-xl shadow-lg shadow-indigo-600/30 hover:bg-indigo-700 transition-all"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {isMonthlyModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <div>
                <h3 className="font-bold text-xl text-slate-800">
                  {registerTargetType === "Teacher" ? "Teacher Monthly Register (Payroll/Salary)" : "Generate Monthly Register"}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {registerTargetType === "Teacher" ? "Custom landscape sheet to calculate present days & view teaching hours" : "Design & print school-standard landscape sheets"}
                </p>
              </div>
              <button
                onClick={() => setIsMonthlyModalOpen(false)}
                className="p-2 bg-white border border-slate-200 text-slate-400 hover:text-rose-500 rounded-full hover:bg-rose-50 transition-colors shadow-sm cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4">
              {/* Target Selector Dropdown */}
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-wider mb-1.5">
                  Register For
                </label>
                <select
                  value={registerTargetType}
                  onChange={(e) => setRegisterTargetType(e.target.value as "Student" | "Teacher")}
                  className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold text-slate-800 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="Student">Students (Class-wise Register)</option>
                  <option value="Teacher">Teachers & Faculty (Staff Register)</option>
                </select>
              </div>

              {/* Category Picker Info */}
              <div className="p-3 bg-indigo-50 border border-indigo-100 rounded-2xl flex items-start gap-2.5 text-xs text-indigo-800 font-semibold leading-relaxed">
                <CheckCircle className="w-4 h-4 shrink-0 text-indigo-600 mt-0.5" />
                <div>
                  Currently generating for:{" "}
                  <span className="underline decoration-indigo-300 decoration-2 underline-offset-2">
                    {registerTargetType === "Student"
                      ? `Students of ${registerClass}${registerSection ? " Section " + registerSection : " (All Sections)"}`
                      : "All School Faculty & Teachers"}
                  </span>
                </div>
              </div>

              {/* Month & Year selection */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    Select Month
                  </label>
                  <select
                    value={registerMonth}
                    onChange={(e) => setRegisterMonth(parseInt(e.target.value, 10))}
                    className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 font-bold focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  >
                    {[
                      "January", "February", "March", "April", "May", "June",
                      "July", "August", "September", "October", "November", "December"
                    ].map((m, idx) => (
                      <option key={idx} value={idx}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    Select Year
                  </label>
                  <select
                    value={registerYear}
                    onChange={(e) => setRegisterYear(parseInt(e.target.value, 10))}
                    className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 font-bold focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  >
                    {[2024, 2025, 2026, 2027, 2028, 2029, 2030].map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Class and Section selection (only if registerTargetType is Student) */}
              {registerTargetType === "Student" && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                      Target Class
                    </label>
                    <select
                      value={registerClass}
                      onChange={(e) => {
                        setRegisterClass(e.target.value);
                        setRegisterSection("");
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 font-bold focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                    >
                      {classes.map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                      Target Section
                    </label>
                    <select
                      value={registerSection}
                      onChange={(e) => setRegisterSection(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 font-bold focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                    >
                      <option value="">All Sections</option>
                      {availableRegisterSections.map((sec) => (
                        <option key={sec} value={sec}>
                          {sec}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Teacher Name */}
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                  Class Teacher / T. Name
                </label>
                <div className="space-y-2">
                  <select
                    onChange={(e) => {
                      if (e.target.value) {
                        setRegisterTeacher(e.target.value);
                      }
                    }}
                    value={teachers.some(t => t.name === registerTeacher) ? registerTeacher : ""}
                    className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="">-- Quick Select from Teacher List --</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.name}>
                        {t.name} ({t.id})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Enter Custom Teacher Name (T. Name)"
                    value={registerTeacher}
                    onChange={(e) => setRegisterTeacher(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 font-semibold focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 placeholder:text-slate-400"
                  />
                </div>
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="p-6 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 mt-auto">
              <button
                onClick={() => setIsMonthlyModalOpen(false)}
                className="px-5 py-2.5 bg-white border border-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-50 transition-colors cursor-pointer text-xs sm:text-sm text-center"
              >
                Close
              </button>
              <button
                onClick={() => {
                  setIsMonthlyModalOpen(false);
                  setActiveTab("monthly-ledger");
                }}
                className="px-5 py-2.5 bg-white border border-orange-200 text-orange-700 font-bold rounded-xl hover:bg-orange-100 transition-colors shadow-sm cursor-pointer text-xs sm:text-sm text-center flex items-center justify-center gap-1.5"
              >
                <Users className="w-4 h-4 text-orange-600" />
                <span>View Interactive Ledger</span>
              </button>
              <button
                onClick={() => {
                  exportMonthlyRegisterCSV(
                    registerMonth,
                    registerYear,
                    registerTeacher,
                    registerClass,
                    registerSection,
                    registerTargetType
                  );
                }}
                className="px-5 py-2.5 bg-white border border-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-50 transition-all flex items-center justify-center gap-1.5 cursor-pointer text-xs sm:text-sm"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>CSV Download</span>
              </button>
              <button
                onClick={() => {
                  exportMonthlyEarlyOutCSV(
                    registerMonth,
                    registerYear,
                    registerTeacher,
                    registerClass,
                    registerSection,
                    registerTargetType
                  );
                }}
                className="px-5 py-2.5 bg-white border border-teal-200 text-teal-700 font-bold rounded-xl hover:bg-teal-50 transition-all flex items-center justify-center gap-1.5 cursor-pointer text-xs sm:text-sm"
              >
                <Download className="w-4 h-4 text-teal-600" />
                <span>Early Out CSV</span>
              </button>
              <button
                onClick={() => {
                  printMonthlyEarlyOutRegister(
                    registerMonth,
                    registerYear,
                    registerTeacher,
                    registerClass,
                    registerSection,
                    registerTargetType
                  );
                }}
                className="px-5 py-2.5 bg-teal-50 border border-teal-400 text-teal-700 font-bold rounded-xl hover:bg-teal-100 transition-all flex items-center justify-center gap-1.5 cursor-pointer text-xs sm:text-sm text-center"
              >
                <Printer className="w-4 h-4 text-teal-600" />
                <span>Early Out Print</span>
              </button>
              <button
                onClick={() => {
                  printMonthlyRegister(
                    registerMonth,
                    registerYear,
                    registerTeacher,
                    registerClass,
                    registerSection,
                    registerTargetType
                  );
                }}
                className="px-6 py-2.5 bg-emerald-600 text-white font-bold rounded-xl shadow-lg shadow-emerald-600/20 hover:bg-emerald-700 transition-all flex items-center justify-center gap-1.5 cursor-pointer text-xs sm:text-sm text-center"
              >
                <Printer className="w-4 h-4" />
                <span>Print Ledger</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {isSeparateListsModalOpen && (
        <SeparateListsModal
          onClose={() => setIsSeparateListsModalOpen(false)}
          date={date}
          setDate={setDate}
          selectedClass={selectedClass}
          setSelectedClass={setSelectedClass}
          selectedSection={selectedSection}
          setSelectedSection={setSelectedSection}
          classes={classes}
          students={students}
          teachers={teachers}
          attendanceMap={attendanceMap}
          saveAttendanceRecord={saveAttendanceRecord}
          getCalculatedStatus={getCalculatedStatus}
          memberType={memberType}
          setMemberType={setMemberType}
          exportSpecificList={exportSpecificList}
          exportSpecificListPDF={exportSpecificListPDF}
          printSpecificList={printSpecificList}
          handleAutoMarkUnrecordedAbsent={handleAutoMarkUnrecordedAbsent}
          isAutoMarking={isAutoMarking}
          isGeneratingPdf={isGeneratingPdf}
        />
      )}

      {isTimeManagerModalOpen && (
        <AttendanceTimeManagerModal
          isOpen={isTimeManagerModalOpen}
          onClose={() => setIsTimeManagerModalOpen(false)}
          config={timingConfig}
          onSave={updateTimingConfig}
        />
      )}

      {isGeneratingPdf && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 bg-slate-900/95 text-white px-4 py-3 rounded-2xl shadow-2xl border border-slate-700 animate-fade-in text-sm font-semibold">
          <Loader2 className="w-4 h-4 animate-spin text-rose-400" />
          <span>Generating attendance PDF...</span>
        </div>
      )}
    </div>
  );
}

function SeparateListsModal({
  onClose,
  date,
  setDate,
  selectedClass,
  setSelectedClass,
  selectedSection,
  setSelectedSection,
  classes,
  students,
  teachers,
  attendanceMap,
  saveAttendanceRecord,
  getCalculatedStatus,
  memberType,
  setMemberType,
  exportSpecificList,
  exportSpecificListPDF,
  printSpecificList,
  handleAutoMarkUnrecordedAbsent,
  isAutoMarking,
  isGeneratingPdf,
}: {
  onClose: () => void;
  date: string;
  setDate: (d: string) => void;
  selectedClass: string;
  setSelectedClass: (c: string) => void;
  selectedSection: string;
  setSelectedSection: (s: string) => void;
  classes: string[];
  students: any[];
  teachers: any[];
  attendanceMap: any;
  saveAttendanceRecord: any;
  getCalculatedStatus: any;
  memberType: "Student" | "Teacher";
  setMemberType: (m: "Student" | "Teacher") => void;
  exportSpecificList: (cat: any) => void;
  exportSpecificListPDF: (cat: any) => void;
  printSpecificList: (cat: any) => void;
  handleAutoMarkUnrecordedAbsent: () => void;
  isAutoMarking: boolean;
  isGeneratingPdf: boolean;
}) {
  const [activeCategory, setActiveCategory] = useState<
    "Absent" | "Late" | "Early Leave" | "Present" | "Not Recorded"
  >("Absent");
  const [modalSearch, setModalSearch] = useState("");

  const membersToFilter = useMemo(() => {
    if (memberType === "Student") {
      const isAllClasses = !selectedClass || selectedClass === "All" || selectedClass === "All Classes";
      return !isAllClasses
        ? students.filter(
            (s) =>
              (s.class || "").toLowerCase().trim() === selectedClass.toLowerCase().trim() &&
              (!selectedSection || (s.section || "").toUpperCase().trim() === selectedSection.toUpperCase().trim()),
          )
        : students;
    } else {
      return teachers;
    }
  }, [memberType, selectedClass, selectedSection, students, teachers]);

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let earlyLeave = 0;
    let notRecorded = 0;

    membersToFilter.forEach((m) => {
      const rec = attendanceMap[`${date}:${m.id}`];
      const status = getCalculatedStatus(rec, date);
      if (status === "Present") present++;
      else if (status === "Absent") absent++;
      else if (status === "Late") late++;
      else if (status === "Early Leave") earlyLeave++;
      else notRecorded++;
    });

    return { total: membersToFilter.length, present, absent, late, earlyLeave, notRecorded };
  }, [membersToFilter, attendanceMap, date, getCalculatedStatus]);

  const displayedMembers = useMemo(() => {
    return membersToFilter.filter((m) => {
      const rec = attendanceMap[`${date}:${m.id}`];
      const status = getCalculatedStatus(rec, date);
      if (status !== activeCategory) return false;

      if (modalSearch) {
        const q = modalSearch.toLowerCase();
        const matchesName = m.name?.toLowerCase().includes(q);
        const matchesId = (m.roll || m.id || "").toLowerCase().includes(q);
        const matchesClass = (m.class || m.subject || "").toLowerCase().includes(q);
        if (!matchesName && !matchesId && !matchesClass) return false;
      }

      return true;
    });
  }, [membersToFilter, attendanceMap, date, activeCategory, modalSearch, getCalculatedStatus]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/60 backdrop-blur-xs animate-fade-in">
      <div className="bg-white rounded-[2rem] border border-slate-200 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden animate-scale-up">
        {/* Modal Header */}
        <div className="p-6 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
                Institutional Roster Control
              </span>
              <span className="text-xs text-slate-400 font-mono">{date}</span>
            </div>
            <h2 className="text-xl font-black tracking-tight text-white flex items-center gap-2">
              <ListOrdered className="w-5 h-5 text-indigo-400" />
              <span>Separate Attendance Lists (कैटिगरीवार अलग उपस्थिति सूचियाँ)</span>
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              Dedicated records for Absent, Late arrivals, Early departures, and Present members.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start md:self-center">
            <button
              type="button"
              onClick={() => printSpecificList(activeCategory)}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print {activeCategory} List</span>
            </button>
            <button
              type="button"
              onClick={() => exportSpecificListPDF(activeCategory)}
              disabled={isGeneratingPdf}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer disabled:opacity-50"
            >
              <FileText className="w-4 h-4 text-white" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={() => exportSpecificList(activeCategory)}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-xl transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filter Controls Bar */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Category Toggle: Students vs Teachers */}
            <div className="flex bg-slate-200/80 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setMemberType("Student")}
                className={cn(
                  "px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer",
                  memberType === "Student" ? "bg-white text-indigo-900 shadow-xs" : "text-slate-600 hover:text-slate-900",
                )}
              >
                Students
              </button>
              <button
                type="button"
                onClick={() => setMemberType("Teacher")}
                className={cn(
                  "px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer",
                  memberType === "Teacher" ? "bg-white text-purple-900 shadow-xs" : "text-slate-600 hover:text-slate-900",
                )}
              >
                Teachers
              </button>
            </div>

            {/* Class Filter if Students */}
            {memberType === "Student" && (
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none cursor-pointer"
              >
                <option value="">All Classes ({students.length})</option>
                {classes.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            )}

            {/* Date Picker */}
            <div className="flex items-center gap-1.5 bg-white px-3 py-1.5 border border-slate-200 rounded-xl">
              <CalendarIcon className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="bg-transparent border-none text-xs font-bold text-slate-700 outline-none cursor-pointer p-0"
              />
            </div>
          </div>

          {/* Search Box */}
          <div className="relative min-w-[220px] flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by name, roll, or class..."
              value={modalSearch}
              onChange={(e) => setModalSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {/* Separate Lists Navigation Tabs */}
        <div className="px-6 pt-4 pb-2 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {[
              {
                id: "Absent" as const,
                label: "Absent Students",
                count: counts.absent,
                icon: XCircle,
                badgeBg: "bg-rose-50 border-rose-200 text-rose-700",
                activeBg: "bg-rose-600 text-white shadow-xs",
              },
              {
                id: "Late" as const,
                label: "Late Arrivals",
                count: counts.late,
                icon: Clock,
                badgeBg: "bg-amber-50 border-amber-200 text-amber-700",
                activeBg: "bg-amber-500 text-white shadow-xs",
              },
              {
                id: "Early Leave" as const,
                label: "Early Leave",
                count: counts.earlyLeave,
                icon: Clock,
                badgeBg: "bg-purple-50 border-purple-200 text-purple-700",
                activeBg: "bg-purple-600 text-white shadow-xs",
              },
              {
                id: "Present" as const,
                label: "Present on Time",
                count: counts.present,
                icon: CheckCircle,
                badgeBg: "bg-emerald-50 border-emerald-200 text-emerald-700",
                activeBg: "bg-emerald-600 text-white shadow-xs",
              },
              {
                id: "Not Recorded" as const,
                label: "Unscanned / Pending",
                count: counts.notRecorded,
                icon: AlertCircle,
                badgeBg: "bg-indigo-50 border-indigo-200 text-indigo-700",
                activeBg: "bg-indigo-600 text-white shadow-xs",
              },
            ].map((tab) => {
              const isActive = activeCategory === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
                  className={cn(
                    "flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer",
                    isActive ? tab.activeBg : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100",
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded-md text-[10px] font-black",
                      isActive ? "bg-white/20 text-white" : tab.badgeBg,
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {activeCategory === "Not Recorded" && counts.notRecorded > 0 && (
            <button
              type="button"
              disabled={isAutoMarking}
              onClick={handleAutoMarkUnrecordedAbsent}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
            >
              {isAutoMarking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserX className="w-3.5 h-3.5" />}
              <span>Auto-Mark Unscanned ({counts.notRecorded}) as Absent</span>
            </button>
          )}
        </div>

        {/* Table Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50/50">
          {displayedMembers.length === 0 ? (
            <div className="py-16 text-center bg-white rounded-2xl border border-slate-200 shadow-xs">
              <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400 mb-3">
                <Users className="w-6 h-6" />
              </div>
              <h4 className="font-bold text-slate-700 text-base">No {activeCategory} records found</h4>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                There are currently no members marked as {activeCategory} under the chosen class and date filter.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="bg-slate-100 text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="px-5 py-3.5">#</th>
                      <th className="px-5 py-3.5">{memberType === "Student" ? "Roll No" : "ID"}</th>
                      <th className="px-5 py-3.5">Name</th>
                      <th className="px-5 py-3.5">{memberType === "Student" ? "Class & Section" : "Department"}</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5">In Time</th>
                      <th className="px-5 py-3.5">Out Time</th>
                      <th className="px-5 py-3.5">Departure Reason / Remarks</th>
                      <th className="px-5 py-3.5">Guardian Phone</th>
                      <th className="px-5 py-3.5 text-right">Quick Status Shift</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {displayedMembers.map((member, idx) => {
                      const record = attendanceMap[`${date}:${member.id}`];
                      const status = getCalculatedStatus(record, date);
                      const displayId = memberType === "Student" ? (member.roll || member.id || "-") : (member.id || "-");
                      const phone =
                        (member as any).phone ||
                        (member as any).fatherPhone ||
                        (member as any).guardianPhone ||
                        (member as any).parentPhone ||
                        "-";

                      return (
                        <tr key={member.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-5 py-3.5 text-slate-400 font-bold">{idx + 1}</td>
                          <td className="px-5 py-3.5 font-bold text-slate-800">{displayId}</td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <img
                                src={getMemberPhotoUrl(member)}
                                alt={member.name}
                                onError={(e) => {
                                  const fallback = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(member.name)}`;
                                  if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                                }}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 object-cover shrink-0"
                              />
                              <span className="font-extrabold text-slate-900">{member.name}</span>
                            </div>
                          </td>
                          <td className="px-5 py-3.5 font-bold text-slate-600">
                            {memberType === "Student" ? `${member.class} - ${member.section || "A"}` : member.subject || "Faculty"}
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={cn(
                                "px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider border inline-block",
                                status === "Present"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : status === "Absent"
                                    ? "bg-rose-50 text-rose-700 border-rose-200"
                                    : status === "Late"
                                      ? "bg-amber-50 text-amber-700 border-amber-200"
                                      : status === "Early Leave"
                                        ? "bg-purple-50 text-purple-700 border-purple-200"
                                        : "bg-slate-100 text-slate-600 border-slate-200",
                              )}
                            >
                              {status}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 font-mono text-slate-700">
                            {record?.inTime || "-"}
                          </td>
                          <td className="px-5 py-3.5 font-mono text-slate-700">
                            {record?.outTime || "-"}
                          </td>
                          <td className="px-5 py-3.5 text-slate-600 font-semibold max-w-xs truncate">
                            {record?.earlyOutReason || record?.remarks || "-"}
                          </td>
                          <td className="px-5 py-3.5 font-mono text-slate-600">{phone}</td>
                          <td className="px-5 py-3.5 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  saveAttendanceRecord(member.id, date, {
                                    status: "Present",
                                    inTime: "08:30",
                                    remarks: "Marked Present via Separate Lists",
                                  })
                                }
                                className={cn(
                                  "px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer",
                                  status === "Present" ? "bg-emerald-600 text-white border-emerald-600" : "bg-white text-slate-600 border-slate-200 hover:bg-emerald-50",
                                )}
                              >
                                Present
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  saveAttendanceRecord(member.id, date, {
                                    status: "Absent",
                                    remarks: "Marked Absent via Separate Lists",
                                  })
                                }
                                className={cn(
                                  "px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer",
                                  status === "Absent" ? "bg-rose-600 text-white border-rose-600" : "bg-white text-slate-600 border-slate-200 hover:bg-rose-50",
                                )}
                              >
                                Absent
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  saveAttendanceRecord(member.id, date, {
                                    status: "Late",
                                    inTime: "09:30",
                                    remarks: "Marked Late via Separate Lists",
                                  })
                                }
                                className={cn(
                                  "px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer",
                                  status === "Late" ? "bg-amber-500 text-white border-amber-500" : "bg-white text-slate-600 border-slate-200 hover:bg-amber-50",
                                )}
                              >
                                Late
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const reason = prompt("Enter Early Leave Reason:", "Early Departure");
                                  if (reason !== null) {
                                    saveAttendanceRecord(member.id, date, {
                                      status: "Early Leave",
                                      outTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
                                      earlyOutReason: reason || "Early Departure",
                                      remarks: `Early Leave (${reason || "Departure"})`,
                                    });
                                  }
                                }}
                                className={cn(
                                  "px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer",
                                  status === "Early Leave" ? "bg-purple-600 text-white border-purple-600" : "bg-white text-slate-600 border-slate-200 hover:bg-purple-50",
                                )}
                              >
                                Early Exit
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  label,
  disabled,
  mobileSpanFull,
  activeGradient,
  inactiveClass,
  iconClass,
  className,
}: {
  active: boolean;
  onClick: () => void;
  icon: any;
  label: string;
  disabled?: boolean;
  mobileSpanFull?: boolean;
  activeGradient?: string;
  inactiveClass?: string;
  iconClass?: string;
  className?: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-2 min-h-[36px] rounded-xl text-[11px] sm:text-xs font-bold transition-all shrink-0 whitespace-nowrap cursor-pointer border",
        mobileSpanFull && "col-span-2 sm:col-span-1 justify-center sm:justify-start",
        active
          ? cn(
              "bg-gradient-to-r text-white shadow-md border-white/30",
              activeGradient || "from-cyan-500 to-indigo-600"
            )
          : cn(
              "bg-white/10 text-slate-100 border-white/15 hover:bg-white/20",
              inactiveClass
            ),
        disabled && "border-amber-300/60",
        className
      )}
    >
      <Icon
        className={cn(
          "w-3.5 h-3.5 shrink-0",
          active ? "text-white" : iconClass || "text-cyan-300"
        )}
      />
      <span className="truncate">{label}</span>
      {disabled && (
        <span className="ml-1 px-1.5 py-0.5 text-[8px] font-extrabold tracking-wider bg-rose-500/25 text-rose-200 uppercase rounded-md border border-rose-400/35">
          OFF
        </span>
      )}
    </button>
  );
}
