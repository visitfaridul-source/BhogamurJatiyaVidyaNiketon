import { 
  Users, 
  GraduationCap, 
  Wallet, 
  CalendarCheck, 
  TrendingUp, 
  TrendingDown, 
  IndianRupee, 
  Calendar, 
  MapPin, 
  Phone, 
  User, 
  Check, 
  X, 
  Eye, 
  Plus, 
  Trash2, 
  ShieldAlert, 
  Bookmark,
  Clock,
  UserX,
  UserMinus
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Legend } from 'recharts';
import { format } from 'date-fns';
import { useSchool } from '@/context/SchoolContext';
import { useWebsite } from '@/context/WebsiteContext';
import { loadAttendanceTimingConfig } from '@/lib/attendanceTiming';
import { buildAdmissionRequestNoMap } from '@/lib/utils';
import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import dashboardAbstractGraphic from '@/assets/images/dashboard_abstract_gradient_1798811290756.jpg';

const historicalRevenueData = [
  { name: 'Jan', total: 0 },
  { name: 'Feb', total: 0 },
  { name: 'Mar', total: 0 },
  { name: 'Apr', total: 0 },
  { name: 'May', total: 0 },
  { name: 'Jun', total: 0 },
  { name: 'Jul', total: 0 },
];

const Render3DBar = (props: any) => {
  const { fill, x, y, width, height } = props;
  if (!width || !height) return null;

  // Render a beautiful 3D isometric cuboid prism/column
  const depth = 5;
  const topPath = `M ${x} ${y} L ${x + depth} ${y - depth} L ${x + width + depth} ${y - depth} L ${x + width} ${y} Z`;
  const rightPath = `M ${x + width} ${y} L ${x + width + depth} ${y - depth} L ${x + width + depth} ${y + height - depth} L ${x + width} ${y + height} Z`;
  const frontPath = `M ${x} ${y} L ${x + width} ${y} L ${x + width} ${y + height} L ${x} ${y + height} Z`;

  // Shaded colors for isometric 3D illusion
  let frontColor = fill;
  let topColor = '#60a5fa';
  let rightColor = '#2563eb';

  if (fill === '#10b981') { // Present (Emerald)
    frontColor = '#10b981';
    topColor = '#34d399';
    rightColor = '#059669';
  } else if (fill === '#f43f5e') { // Absent (Rose)
    frontColor = '#f43f5e';
    topColor = '#fb7185';
    rightColor = '#e11d48';
  }

  return (
    <g>
      {/* Front Face */}
      <path d={frontPath} fill={frontColor} />
      {/* Top Face */}
      <path d={topPath} fill={topColor} />
      {/* Right Side Face */}
      <path d={rightPath} fill={rightColor} />
    </g>
  );
};

export const parseDateSafely = (dateStr: any): Date => {
  if (!dateStr) return new Date();
  if (dateStr instanceof Date) return dateStr;
  const str = String(dateStr).trim();
  
  // check if format is DD/MM/YYYY
  const parts = str.split('/');
  if (parts.length === 3) {
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1; // 0-based
    const year = parseInt(parts[2], 10);
    if (!isNaN(day) && !isNaN(month) && !isNaN(year)) {
      const d = new Date(year, month, day);
      if (!isNaN(d.getTime())) return d;
    }
  }

  // if format is YYYY-MM-DD
  const matchesYMD = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (matchesYMD) {
    const d = new Date(parseInt(matchesYMD[1], 10), parseInt(matchesYMD[2], 10) - 1, parseInt(matchesYMD[3], 10));
    if (!isNaN(d.getTime())) return d;
  }
  
  // Try fallback in native JS Date parser
  const dObj = new Date(str);
  if (!isNaN(dObj.getTime())) {
    return dObj;
  }
  return new Date();
};

export default function Dashboard() {
  const navigate = useNavigate();
  const { 
    students, setStudents, teachers, onlineAdmissions, setOnlineAdmissions,
    feesTransactions: transactions,
    schoolEvents: events,
    attendanceMap,
    saveSchoolEvent,
    deleteSchoolEvent,
    sessions
  } = useSchool();
  const { settings } = useWebsite();

  // Selected Session for Dashboard filtering
  const defaultSession = sessions?.find(s => s.isActive) || sessions?.[0];
  const [selectedSessionId, setSelectedSessionId] = React.useState<string>('all');
  
  // Update selected session to default initially if it's set to 'all' and we want to enforce session view
  React.useEffect(() => {
    if (selectedSessionId === 'all' && defaultSession) {
       setSelectedSessionId(defaultSession.id);
    }
  }, [sessions]);

  // Derived session limits (memoized timestamps avoid reparsing per-student date strings on every render)
  const activeSession = sessions?.find(s => s.id === selectedSessionId) || defaultSession;

  const activeSessionBounds = useMemo(() => {
    if (!activeSession) return null;
    return {
      startMs: parseDateSafely(activeSession.startDate).getTime(),
      endMs: parseDateSafely(activeSession.endDate).getTime(),
    };
  }, [activeSession]);

  const isDateInActiveSession = (dateStr: any) => {
    if (!activeSessionBounds) return true;
    const ms = parseDateSafely(dateStr).getTime();
    return ms >= activeSessionBounds.startMs && ms <= activeSessionBounds.endMs;
  };

  // Filter lists based on selected session
  const filteredStudents = useMemo(() => {
    if (!activeSessionBounds) return students;
    return students.filter(s => {
      if (!s.admissionDate) return true;
      return parseDateSafely(s.admissionDate).getTime() <= activeSessionBounds.endMs;
    });
  }, [students, activeSessionBounds]);

  const filteredTeachers = useMemo(() => {
    if (!activeSessionBounds) return teachers;
    return teachers.filter(t => {
      if (!t.joinDate) return true;
      return parseDateSafely(t.joinDate).getTime() <= activeSessionBounds.endMs;
    });
  }, [teachers, activeSessionBounds]);

  const filteredTransactions = useMemo(() => {
    if (!activeSessionBounds) return transactions;
    return transactions.filter(t => isDateInActiveSession(t.date));
  }, [transactions, activeSessionBounds]);

  const filteredOnlineAdmissions = useMemo(() => {
    if (!activeSessionBounds) return onlineAdmissions;
    return onlineAdmissions.filter(a => isDateInActiveSession(a.submitDate || new Date()));
  }, [onlineAdmissions, activeSessionBounds]);

  const filteredEvents = useMemo(() => {
    if (!activeSessionBounds) return events;
    return events.filter(e => isDateInActiveSession(e.date));
  }, [events, activeSessionBounds]);

  // Selected Year for Chart Filter
  const [selectedChartPeriod, setSelectedChartPeriod] = useState<'This Year' | 'Last Year'>('This Year');

  // Interactive 3D Class-Wise Attendance View States
  const [attendancePeriod, setAttendancePeriod] = useState<'Daily' | 'Monthly' | 'Yearly'>('Daily');
  const [attendanceDate, setAttendanceDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  // Modals/Overlays triggers
  const [selectedAdmission, setSelectedAdmission] = useState<any | null>(null);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [isAttendanceChoiceOpen, setIsAttendanceChoiceOpen] = useState(false);

  // Dynamic Attendance week indicator chart calculation
  const dynamicAttendanceData = useMemo(() => {
    const registry = attendanceMap || {};

    const weekdayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    const current = new Date();
    const dayOfWeek = current.getDay(); // 0 is Sun, 1 is Mon...
    const monday = new Date(current);
    monday.setDate(current.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));

    return weekdayNames.map((name, index) => {
      const targetDate = new Date(monday);
      targetDate.setDate(monday.getDate() + index);
      const dateStr = format(targetDate, 'yyyy-MM-dd');

      let presentCount = 0;
      let absentCount = 0;

      Object.keys(registry).forEach(key => {
        if (key.startsWith(dateStr + ':')) {
          const record = registry[key];
          if (record.status === 'Present' || record.status === 'Late') {
            presentCount++;
          } else if (record.status === 'Absent') {
            absentCount++;
          }
        }
      });

      return {
        name,
        present: presentCount,
        absent: absentCount
      };
    });
  }, [attendanceMap]);


  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDate, setNewEventDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [newEventType, setNewEventType] = useState('Academic');

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEventTitle.trim()) return;
    const item = {
      id: Math.random().toString(),
      title: newEventTitle.trim(),
      date: newEventDate,
      type: newEventType
    };
    saveSchoolEvent(item);
    setNewEventTitle('');
  };

  const handleDeleteEvent = (id: string) => {
    deleteSchoolEvent(id);
  };

  // Calculate dynamic fees totals
  const totalPaidSum = useMemo(() => {
    return filteredTransactions
      .filter(tx => tx.status === 'Paid')
      .reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
  }, [filteredTransactions]);

  const totalOutstandingSum = useMemo(() => {
    return filteredTransactions
      .filter(tx => tx.status === 'Pending' || tx.status === 'Overdue')
      .reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
  }, [filteredTransactions]);

  // Today's date string formatted as yyyy-MM-dd
  const todayDateStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);

  // Today's absent students count
  const absentStudentsCount = useMemo(() => {
    let count = 0;
    const today = format(new Date(), 'yyyy-MM-dd');
    filteredStudents.forEach(student => {
      const record = attendanceMap[`${today}:${student.id}`];
      if (record && record.status === 'Absent') {
        count++;
      }
    });
    return count;
  }, [filteredStudents, attendanceMap]);

  // Today's absent teachers count
  const absentTeachersCount = useMemo(() => {
    let count = 0;
    const today = format(new Date(), 'yyyy-MM-dd');
    filteredTeachers.forEach(teacher => {
      const record = attendanceMap[`${today}:${teacher.id}`];
      if (record && record.status === 'Absent') {
        count++;
      }
    });
    return count;
  }, [filteredTeachers, attendanceMap]);

  // Today's live teacher attendance stats breakdown
  const todayTeacherStats = useMemo(() => {
    let present = 0;
    let late = 0;
    let earlyOut = 0;
    const today = format(new Date(), 'yyyy-MM-dd');
    const timingConfig = loadAttendanceTimingConfig();
    filteredTeachers.forEach(teacher => {
      const record = attendanceMap[`${today}:${teacher.id}`];
      if (record) {
        if (record.status === 'Present' || record.status === 'LEFT' || record.status === 'EARLY LEAVE') {
          present++;
        }
        if (record.status === 'Late') {
          late++;
        }
        if (record.status === 'EARLY LEAVE' || !!record.earlyOutReason || (record.outTime && record.outTime < timingConfig.earlyLeaveCutoff)) {
          earlyOut++;
        }
      }
    });
    return { present, late, earlyOut };
  }, [filteredTeachers, attendanceMap]);

  // Dynamic Revenue Selector Chart Data
  const dynamicRevenueData = useMemo(() => {
    if (selectedChartPeriod === 'Last Year') {
      return historicalRevenueData;
    }

    const monthMap: { [key: string]: number } = {
      'Jan': 45000,
      'Feb': 52000,
      'Mar': 48000,
      'Apr': 61000,
      'May': 55000,
      'Jun': 67000,
      'Jul': 72000,
    };

    filteredTransactions.forEach(tx => {
      if (tx.status === 'Paid') {
        try {
          const monthName = format(new Date(tx.date), 'MMM');
          if (monthName in monthMap) {
            monthMap[monthName] += Number(tx.amount) || 0;
          } else {
            monthMap[monthName] = Number(tx.amount) || 0;
          }
        } catch (e) {
          // ignore parsing error
        }
      }
    });

    return Object.keys(monthMap).map(name => ({
      name,
      total: monthMap[name]
    }));
  }, [transactions, selectedChartPeriod]);

  // Normalize Roman/Arabic class names so Class I and Class 1 never duplicate on the chart
  const normalizeClassLabel = (raw?: string): string => {
    const cleaned = String(raw || 'Class 1').trim().replace(/\s+/g, ' ');
    const romanMap: Record<string, string> = {
      i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6',
      vii: '7', viii: '8', ix: '9', x: '10', xi: '11', xii: '12'
    };
    const match = cleaned.match(/^(?:class|cls|std\.?|grade)\s*([ivx]+|\d+)$/i);
    if (match) {
      const token = match[1].toLowerCase();
      const num = romanMap[token] || token;
      return `Class ${num}`;
    }
    const lower = cleaned.toLowerCase();
    if (lower === 'nursery' || lower === 'nur') return 'Nursery';
    if (lower === 'lkg') return 'LKG';
    if (lower === 'ukg') return 'UKG';
    return cleaned;
  };

  // Dynamic 3D Class-Wise Attendance calculation (Daily, Monthly, Yearly)
  const classWiseAttendanceData = useMemo(() => {
    const baseClasses = [
      'Nursery', 'LKG', 'UKG',
      'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5',
      'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10',
      'Class 11', 'Class 12'
    ];

    const normalizedStudentMap = new Map<string, string>();
    const foundClassesSet = new Set<string>();
    filteredStudents.forEach(s => {
      const norm = normalizeClassLabel(s.class);
      normalizedStudentMap.set(s.id, norm);
      foundClassesSet.add(norm);
    });

    const extraClasses = Array.from(foundClassesSet)
      .filter(c => !baseClasses.includes(c))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

    // Keep standard classes that either belong to Nursery..Class 10 or actually have students
    const classes = [
      ...baseClasses.filter(c => c !== 'Class 11' && c !== 'Class 12' || foundClassesSet.has(c)),
      ...extraClasses
    ];

    const counts: Record<string, { present: number; absent: number }> = {};
    classes.forEach(c => {
      counts[c] = { present: 0, absent: 0 };
    });

    if (attendancePeriod === 'Daily') {
      filteredStudents.forEach(student => {
        const clsName = normalizedStudentMap.get(student.id) || normalizeClassLabel(student.class);
        const bucket = counts[clsName];
        if (!bucket) return;
        const record = attendanceMap[`${attendanceDate}:${student.id}`];
        if (record) {
          if (record.status === 'Present' || record.status === 'Late') {
            bucket.present++;
          } else if (record.status === 'Absent') {
            bucket.absent++;
          }
        }
      });
    } else {
      const prefix = attendancePeriod === 'Monthly'
        ? attendanceDate.substring(0, 7)
        : attendanceDate.substring(0, 4);
      Object.keys(attendanceMap).forEach(key => {
        if (!key.startsWith(prefix)) return;
        const parts = key.split(':');
        if (parts.length < 2) return;
        const clsName = normalizedStudentMap.get(parts[1]);
        if (!clsName || !counts[clsName]) return;
        const record = attendanceMap[key];
        if (record.status === 'Present' || record.status === 'Late') {
          counts[clsName].present++;
        } else if (record.status === 'Absent') {
          counts[clsName].absent++;
        }
      });
    }

    return classes.map(clsName => ({
      name: clsName.replace(/^Class\s+/i, 'C'),
      fullLabel: clsName,
      Present: counts[clsName]?.present || 0,
      Absent: counts[clsName]?.absent || 0,
    }));
  }, [filteredStudents, attendanceMap, attendancePeriod, attendanceDate]);

  const classWiseSummary = useMemo(() => {
    const present = classWiseAttendanceData.reduce((sum, item) => sum + item.Present, 0);
    const absent = classWiseAttendanceData.reduce((sum, item) => sum + item.Absent, 0);
    const total = present + absent;
    const rate = total > 0 ? Math.round((present / total) * 100) : 0;
    return { present, absent, total, rate };
  }, [classWiseAttendanceData]);

  const weeklyRatioSummary = useMemo(() => {
    const present = dynamicAttendanceData.reduce((sum, item) => sum + item.present, 0);
    const absent = dynamicAttendanceData.reduce((sum, item) => sum + item.absent, 0);
    return { present, absent };
  }, [dynamicAttendanceData]);

  const admissionRequestNoMap = useMemo(
    () => buildAdmissionRequestNoMap(onlineAdmissions),
    [onlineAdmissions]
  );

  // Match live online admissions from database/state context
  const recentAdmissionsToShow = useMemo(() => {
    if (filteredOnlineAdmissions && filteredOnlineAdmissions.length > 0) {
      return filteredOnlineAdmissions.slice(0, 5).map((adm) => ({
        id: adm.id,
        requestNo: admissionRequestNoMap.get(adm.id) || adm.requestNo || adm.id,
        name: adm.name,
        class: adm.class,
        date: adm.submitDate || new Date().toISOString(),
        status: adm.status,
        parentName: adm.parentName,
        motherName: adm.motherName,
        phone: adm.phone,
        dob: adm.dob,
        address: adm.address,
        aadhaar: adm.aadhaar,
        pen: adm.pen,
        apaar: adm.apaar,
        avatar: adm.photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(adm.name)}`
      }));
    }
    return [];
  }, [filteredOnlineAdmissions, admissionRequestNoMap]);

  // Action methods: Approve & auto-enroll
  const handleProcessAdmissionOnDashboard = async (admId: string, finalStatus: 'Approved' | 'Rejected') => {
    // 1. Fetch form info
    const target = onlineAdmissions.find(x => x.id === admId);
    if (!target) {
      // Handle fallback list item update
      alert(`Updated mock application status to ${finalStatus}`);
      setSelectedAdmission(null);
      return;
    }

    // 2. Update status in onlineAdmissions list
    const updatedAdmissions = onlineAdmissions.map(adm => {
      if (adm.id === admId) {
        return { ...adm, status: finalStatus };
      }
      return adm;
    });
    
    await setOnlineAdmissions(updatedAdmissions);

    // 3. If approved, add student to students list
    if (finalStatus === 'Approved') {
      const alreadyRegistered = students.some(s => s.name.toLowerCase() === target.name.toLowerCase() && s.phone === target.phone);
      if (!alreadyRegistered) {
        const nextIdNumber = students.length + 1;
        const newStudent = {
          id: `ADM2026${String(nextIdNumber).padStart(3, '0')}`,
          name: target.name.toUpperCase(),
          class: target.class,
          section: 'A',
          roll: String(students.filter(s => s.class === target.class).length + 1),
          parentName: target.parentName.toUpperCase(),
          phone: target.phone,
          status: 'Active',
          avatar: target.photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(target.name)}`,
          dob: target.dob,
          motherName: target.motherName.toUpperCase(),
          address: target.address,
          aadhaar: target.aadhaar,
          pen: target.pen || '',
          apaar: target.apaar || '',
          admissionDate: format(new Date(), 'yyyy-MM-dd')
        };
        await setStudents(prev => [...prev, newStudent]);
      }
    }
    
    // Close the review overlay sheet
    setSelectedAdmission(null);
  };

  // Format helper
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
  };

  return (
    <div className="flex flex-col gap-3 sm:gap-4 max-w-7xl mx-auto animate-fade-in relative pb-6 sm:pb-10">
      
      {/* Top Command Header — Compact Futuristic Cyber-Prism Banner */}
      <div className="order-1 relative overflow-hidden rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-slate-950 via-indigo-950 to-violet-950 p-3.5 sm:p-5 text-white shadow-lg shadow-indigo-950/20">
        {/* Futuristic Ambient Glow Mesh */}
        <div className="pointer-events-none absolute -top-16 -right-12 h-40 w-40 rounded-full bg-cyan-500/20 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-36 w-36 rounded-full bg-fuchsia-500/20 blur-2xl" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-indigo-400 to-fuchsia-500" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight flex items-center gap-2 text-white">
              <span className="w-1.5 h-5 sm:h-6 rounded-full bg-gradient-to-b from-cyan-400 to-fuchsia-500 shrink-0" />
              <span className="truncate bg-gradient-to-r from-white via-cyan-100 to-indigo-200 bg-clip-text text-transparent">
                Dashboard Overview
              </span>
            </h1>
            <p className="text-indigo-200/85 text-[11px] sm:text-sm font-medium mt-0.5 truncate">
              Bhogamur Jatiya Vidya Niketon · Live Status Update Panel
            </p>
          </div>
          
          <div className="grid grid-cols-2 sm:flex sm:flex-row items-center gap-2 w-full lg:w-auto">
            {sessions && sessions.length > 0 && (
              <div className="bg-white/10 backdrop-blur-md px-2.5 sm:px-3 min-h-[40px] rounded-xl border border-white/15 flex items-center gap-1.5 sm:gap-2 min-w-0">
                <span className="text-[10px] sm:text-xs text-cyan-300 font-bold uppercase tracking-wider shrink-0">Session</span>
                <select 
                  value={selectedSessionId}
                  onChange={(e) => setSelectedSessionId(e.target.value)}
                  className="w-full min-w-0 truncate text-xs sm:text-sm font-bold text-white bg-transparent outline-none border-none cursor-pointer"
                >
                  <option value="all" className="bg-slate-900 text-white">All Time (Cross Session)</option>
                  {sessions.map(s => (
                    <option key={s.id} value={s.id} className="bg-slate-900 text-white">
                      {s.name} {s.isActive ? '(Active)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
            
            <div className={`bg-white/10 backdrop-blur-md px-2.5 sm:px-3.5 min-h-[40px] rounded-xl border border-white/15 flex items-center gap-1.5 sm:gap-2 min-w-0 ${!(sessions && sessions.length > 0) ? 'col-span-2' : ''}`}>
              <CalendarCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-300 shrink-0" />
              <span className="font-bold text-white text-[11px] sm:text-sm truncate sm:hidden tabular-nums">
                {format(new Date(), 'EEE, MMM d, yy')}
              </span>
              <span className="font-bold text-white text-xs sm:text-sm hidden sm:inline whitespace-nowrap tabular-nums">
                {format(new Date(), 'EEEE, MMMM d, yyyy')}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Metrics Row — Economical 2x2 Mobile Matrix with Colorful Futuristic Prism Gradients */}
      <div className="order-2 grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        <StatCard 
          title="Total Students" 
          value={filteredStudents.length.toLocaleString()} 
          icon={GraduationCap} 
          trend="Registered Students"
          trendUp={true}
          cardGradient="from-blue-700 via-indigo-700 to-cyan-600 border-cyan-400/40 shadow-indigo-500/20"
          iconBg="bg-white/15 border-white/25 text-cyan-200"
        />
        <StatCard 
          title="Total Teachers" 
          value={filteredTeachers.length.toLocaleString()} 
          icon={Users} 
          trend="Active Faculty"
          trendUp={true}
          cardGradient="from-violet-700 via-purple-700 to-fuchsia-600 border-fuchsia-400/40 shadow-purple-500/20"
          iconBg="bg-white/15 border-white/25 text-fuchsia-200"
          onClick={() => navigate('/admin/attendance', { state: { activeTab: 'absent-manager', monitorCategoryFilter: 'Teacher' } })}
        >
          <div className="mt-2 pt-2 border-t border-white/20 grid grid-cols-3 gap-1 text-center">
            <span className="px-1 py-1 rounded-lg bg-emerald-500/25 border border-emerald-300/30 text-[9px] sm:text-[10px] font-bold text-emerald-100 tabular-nums truncate">
              P: {todayTeacherStats.present}
            </span>
            <span className="px-1 py-1 rounded-lg bg-amber-500/25 border border-amber-300/30 text-[9px] sm:text-[10px] font-bold text-amber-100 tabular-nums truncate">
              L: {todayTeacherStats.late}
            </span>
            <span className="px-1 py-1 rounded-lg bg-rose-500/25 border border-rose-300/30 text-[9px] sm:text-[10px] font-bold text-rose-100 tabular-nums truncate">
              E: {todayTeacherStats.earlyOut}
            </span>
          </div>
          <div className="text-[9px] text-white/75 text-center mt-1.5 font-medium">
            (Click to view detailed list)
          </div>
        </StatCard>
        <StatCard 
          title="Students Absent Today" 
          value={absentStudentsCount.toLocaleString()} 
          icon={UserX} 
          trend={absentStudentsCount > 0 ? `${absentStudentsCount} absent today` : "100% Present"}
          trendUp={absentStudentsCount === 0}
          cardGradient={absentStudentsCount > 0 
            ? "from-rose-700 via-pink-600 to-orange-500 border-rose-300/40 shadow-rose-500/20" 
            : "from-emerald-700 via-teal-600 to-cyan-600 border-emerald-300/40 shadow-emerald-500/20"}
          iconBg="bg-white/15 border-white/25 text-white"
          onClick={() => navigate('/admin/attendance', { state: { activeTab: 'absent-manager', monitorCategoryFilter: 'Student', monitorStatusFilter: 'Absent' } })}
        />
        <StatCard 
          title="Teachers Absent Today" 
          value={absentTeachersCount.toLocaleString()} 
          icon={UserMinus} 
          trend={absentTeachersCount > 0 ? `${absentTeachersCount} absent today` : "All Faculty Present"}
          trendUp={absentTeachersCount === 0}
          cardGradient={absentTeachersCount > 0 
            ? "from-amber-600 via-orange-600 to-rose-600 border-amber-300/40 shadow-orange-500/20" 
            : "from-sky-700 via-blue-700 to-indigo-700 border-sky-300/40 shadow-sky-500/20"}
          iconBg="bg-white/15 border-white/25 text-white"
          onClick={() => navigate('/admin/attendance', { state: { activeTab: 'absent-manager', monitorCategoryFilter: 'Teacher', monitorStatusFilter: 'Absent' } })}
        />
      </div>

      {/* Redesigned Attendance Analytics Stage + Abstract Gradient Graphic Underneath */}
      <div className="order-4 lg:order-3 relative overflow-hidden rounded-2xl border border-indigo-500/35 bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-950 shadow-xl shadow-indigo-950/25">
        {/* Ambient Abstract Gradient Background Layer */}
        <img
          src={dashboardAbstractGraphic}
          alt=""
          aria-hidden="true"
          loading="lazy"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover object-bottom opacity-35 select-none"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/90 via-indigo-950/75 to-slate-950/50" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-indigo-400 to-fuchsia-500" />

        {/* Charts Grid */}
        <div className="relative z-10 p-3 sm:p-4 lg:p-5 grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4">
          {/* Left: Class-Wise Student Attendance 3D Chart */}
          <div className="lg:col-span-8 relative overflow-hidden rounded-xl border border-white/12 bg-slate-950/65 backdrop-blur-md p-3.5 sm:p-4 flex flex-col">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-500" />

            {/* Structured Header Row */}
            <div className="flex flex-col gap-2.5 mb-3 pt-0.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2 tracking-tight">
                    <span className="w-1.5 h-5 rounded-full bg-gradient-to-b from-cyan-400 to-indigo-500 shrink-0" />
                    <span className="truncate">Class-wise Attendance Analysis</span>
                  </h2>
                  <p className="text-[11px] font-medium text-indigo-200/80 mt-0.5 pl-3.5">
                    3D View · {attendancePeriod} breakdown across classes
                  </p>
                </div>

                {/* Live Compact Summary Numbers */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/35 text-[11px] font-bold text-emerald-200 tabular-nums whitespace-nowrap">
                    P: <span className="text-white">{classWiseSummary.present}</span>
                  </div>
                  <div className="px-2 py-1 rounded-lg bg-rose-500/20 border border-rose-400/35 text-[11px] font-bold text-rose-200 tabular-nums whitespace-nowrap">
                    A: <span className="text-white">{classWiseSummary.absent}</span>
                  </div>
                  <div className="px-2 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/35 text-[11px] font-bold text-cyan-200 tabular-nums whitespace-nowrap">
                    {classWiseSummary.rate}%
                  </div>
                </div>
              </div>

              {/* Clean Controls Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                <div className="flex items-center gap-1 rounded-lg bg-slate-900/90 p-1 border border-white/15">
                  {(['Daily', 'Monthly', 'Yearly'] as const).map((period) => (
                    <button
                      key={period}
                      type="button"
                      onClick={() => setAttendancePeriod(period)}
                      className={`h-7 px-2.5 sm:px-3 text-[11px] sm:text-xs font-bold rounded-md transition-all whitespace-nowrap cursor-pointer ${
                        attendancePeriod === period
                          ? 'bg-gradient-to-r from-cyan-500 to-indigo-600 text-white shadow-sm'
                          : 'text-slate-200 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      {period}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <span className="sm:hidden text-[10px] font-bold text-cyan-300 whitespace-nowrap">Swipe →</span>
                  <input
                    type="date"
                    aria-label="Attendance analysis date"
                    value={attendanceDate}
                    onChange={(e) => setAttendanceDate(e.target.value)}
                    className="h-8 bg-white text-slate-900 border border-cyan-300/70 text-[11px] sm:text-xs rounded-lg px-2.5 outline-none font-bold cursor-pointer shadow-xs focus:ring-2 focus:ring-cyan-400 tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="w-full overflow-x-auto pb-1 scrollbar-thin scrollbar-thumb-indigo-400/40 scrollbar-track-transparent flex-1">
              <div className="h-[210px] sm:h-[235px] min-w-[640px] pr-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={classWiseAttendanceData} margin={{ top: 14, right: 10, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148, 163, 184, 0.16)" />
                    <XAxis dataKey="name" stroke="#cbd5e1" fontSize={11} fontWeight={700} tickLine={false} axisLine={false} />
                    <YAxis stroke="#cbd5e1" fontSize={11} fontWeight={600} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip
                      cursor={{ fill: 'rgba(99, 102, 241, 0.14)' }}
                      labelFormatter={(_label, payload) => payload?.[0]?.payload?.fullLabel || _label}
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        color: '#ffffff',
                        borderRadius: '12px',
                        border: '1px solid rgba(56, 189, 248, 0.45)',
                        boxShadow: '0 12px 28px -6px rgb(2 6 23 / 0.7)'
                      }}
                      itemStyle={{ fontWeight: 700, color: '#f8fafc', fontSize: '12px' }}
                      labelStyle={{ fontWeight: 800, color: '#38bdf8', fontSize: '12px', marginBottom: '2px' }}
                    />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', color: '#e2e8f0', paddingTop: '6px' }} />
                    <Bar
                      dataKey="Present"
                      name="Present"
                      fill="#10b981"
                      shape={<Render3DBar />}
                      barSize={16}
                    />
                    <Bar
                      dataKey="Absent"
                      name="Absent"
                      fill="#f43f5e"
                      shape={<Render3DBar />}
                      barSize={16}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Right: Weekly Attendance Ratio Chart */}
          <div className="lg:col-span-4 relative overflow-hidden rounded-xl border border-white/12 bg-slate-950/65 backdrop-blur-md p-3.5 sm:p-4 flex flex-col">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-violet-400 via-fuchsia-500 to-pink-500" />

            <div className="flex items-start justify-between gap-2 mb-3 pt-0.5">
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2 tracking-tight">
                  <span className="w-1.5 h-5 rounded-full bg-gradient-to-b from-violet-400 to-fuchsia-500 shrink-0" />
                  <span className="truncate">Attendance Ratio</span>
                </h2>
                <p className="text-[11px] font-medium text-indigo-200/80 mt-0.5 pl-3.5">
                  Mon – Fri weekly trend
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span className="px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/35 text-[11px] font-bold text-emerald-200 tabular-nums">
                  {weeklyRatioSummary.present}
                </span>
                <span className="px-2 py-1 rounded-lg bg-rose-500/20 border border-rose-400/35 text-[11px] font-bold text-rose-200 tabular-nums">
                  {weeklyRatioSummary.absent}
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 flex-1 flex flex-col justify-end">
              <div className="h-[210px] sm:h-[235px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dynamicAttendanceData} margin={{ top: 14, right: 6, left: -24, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148, 163, 184, 0.16)" />
                    <XAxis dataKey="name" stroke="#cbd5e1" fontSize={11} fontWeight={700} tickLine={false} axisLine={false} />
                    <YAxis stroke="#cbd5e1" fontSize={11} fontWeight={600} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip
                      cursor={{ fill: 'rgba(168, 85, 247, 0.14)' }}
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        color: '#ffffff',
                        borderRadius: '12px',
                        border: '1px solid rgba(232, 121, 249, 0.45)',
                        boxShadow: '0 12px 28px -6px rgb(2 6 23 / 0.7)'
                      }}
                      itemStyle={{ fontWeight: 700, color: '#f8fafc', fontSize: '12px' }}
                      labelStyle={{ fontWeight: 800, color: '#e879f9', fontSize: '12px', marginBottom: '2px' }}
                    />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', color: '#e2e8f0', paddingTop: '6px' }} />
                    <Bar dataKey="present" name="Present" fill="#10b981" radius={[6, 6, 0, 0]} barSize={18} />
                    <Bar dataKey="absent" name="Absent" fill="#f43f5e" radius={[6, 6, 0, 0]} barSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>

        {/* Abstract Gradient Graphic Strip directly beneath the Charts */}
        <div
          aria-hidden="true"
          className="relative z-10 h-16 sm:h-20 md:h-24 overflow-hidden border-t border-white/10 select-none"
        >
          <img
            src={dashboardAbstractGraphic}
            alt=""
            loading="lazy"
            className="w-full h-full object-cover object-center opacity-95"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/30 via-transparent to-indigo-950/30" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/40 via-transparent to-slate-950/35" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-fuchsia-500 via-indigo-400 to-cyan-400 opacity-85" />
        </div>
      </div>

      {/* Two Columns Grid — Quick Actions placed Ergonomically high on Mobile, Right Column on Desktop */}
      <div className="order-3 lg:order-4 grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
        
        {/* Recent Admissions with interactive click features */}
        <div className="order-2 lg:order-1 relative overflow-hidden rounded-2xl border border-emerald-200/80 bg-white p-3.5 sm:p-4 shadow-sm">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-teal-500 to-cyan-500" />
          <div className="flex justify-between items-center mb-2 pt-1">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
              <span className="w-1.5 h-5 rounded-full bg-gradient-to-b from-emerald-400 to-teal-600 shrink-0"></span>
              Recent Admissions
            </h2>
            <button 
              onClick={() => navigate('/admin/admission-data')}
              className="text-white text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 px-3 min-h-[34px] rounded-xl transition-all shadow-xs active:scale-95 whitespace-nowrap cursor-pointer"
            >
              View All
            </button>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-500 mb-3 font-medium">
            Tap any application to open approval or rejection review panel.
          </p>
          
          <div className="space-y-2 max-h-[280px] sm:max-h-[290px] overflow-y-auto pr-0.5 custom-scrollbar">
            {recentAdmissionsToShow.length === 0 ? (
              <div className="py-8 text-center text-xs font-medium text-slate-400 bg-slate-50/80 rounded-xl border border-dashed border-slate-200">
                No recent online admissions yet.
              </div>
            ) : (
              recentAdmissionsToShow.map((student) => (
                <div 
                  key={student.id + student.name} 
                  onClick={() => setSelectedAdmission(student)}
                  className="flex items-center justify-between p-2.5 sm:p-3 min-h-[56px] bg-gradient-to-r from-slate-50 to-indigo-50/40 hover:from-indigo-50/80 hover:to-cyan-50/60 rounded-xl transition-all border border-slate-200/80 hover:border-indigo-300 cursor-pointer group active:scale-[0.99]"
                >
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-cyan-400 via-indigo-500 to-fuchsia-500 p-[2px] shrink-0 group-hover:scale-105 transition-transform">
                      <img src={student.avatar} alt={student.name} className="w-full h-full rounded-full object-cover bg-white" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-slate-900 leading-tight truncate group-hover:text-indigo-700 transition-colors">
                        {student.name}
                      </p>
                      <p className="text-[11px] font-medium text-slate-500 mt-0.5 truncate tabular-nums">
                        {student.class} · {format(parseDateSafely(student.date), 'MMM d, yyyy')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span className={`text-[11px] font-bold tabular-nums ${
                      student.status === 'Approved' ? 'text-emerald-600' : 
                      student.status === 'Rejected' ? 'text-rose-600' :
                      'text-amber-600'
                    }`}>
                      {student.status}
                    </span>
                    <div className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-400 group-hover:text-indigo-600 group-hover:border-indigo-200 transition-colors">
                      <Eye className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Quick Actions Panel & Interactive Calendar Trigger */}
        <div className="order-1 lg:order-2 space-y-3 sm:space-y-4">
          <div className="relative overflow-hidden rounded-2xl border border-indigo-200/80 bg-white p-3.5 sm:p-4 shadow-sm">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 via-fuchsia-500 to-indigo-600" />
            <h2 className="text-sm sm:text-base font-bold text-slate-900 mb-3 pt-1 flex items-center gap-2">
              <span className="w-1.5 h-5 rounded-full bg-gradient-to-b from-amber-400 to-fuchsia-500 shrink-0"></span>
              Quick Navigation Actions
            </h2>
            <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
              <QuickActionButton 
                icon={GraduationCap} 
                label="Admit Student" 
                subtext="Review database requests"
                color="bg-gradient-to-br from-indigo-50 via-white to-cyan-50 border-indigo-200/80 hover:border-indigo-400" 
                iconColor="bg-gradient-to-br from-indigo-600 to-cyan-500 text-white shadow-indigo-500/25"
                onClick={() => navigate('/admin/admission-data')}
              />
              <QuickActionButton 
                icon={Wallet} 
                label="Collect Fees" 
                subtext="Settle bills & UPI receipt"
                color="bg-gradient-to-br from-emerald-50 via-white to-teal-50 border-emerald-200/80 hover:border-emerald-400" 
                iconColor="bg-gradient-to-br from-emerald-600 to-teal-500 text-white shadow-emerald-500/25"
                onClick={() => navigate('/admin/fees')}
              />
              <QuickActionButton 
                icon={CalendarCheck} 
                label="Mark Attendance" 
                subtext="Log manually / scanner"
                color="bg-gradient-to-br from-fuchsia-50 via-white to-violet-50 border-fuchsia-200/80 hover:border-fuchsia-400" 
                iconColor="bg-gradient-to-br from-violet-600 to-fuchsia-500 text-white shadow-fuchsia-500/25"
                onClick={() => setIsAttendanceChoiceOpen(true)}
              />
              <QuickActionButton 
                icon={Users} 
                label="Manage Staff" 
                subtext="Register teachers & workers"
                color="bg-gradient-to-br from-amber-50 via-white to-orange-50 border-amber-200/80 hover:border-amber-400" 
                iconColor="bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-orange-500/25"
                onClick={() => navigate('/admin/staffs')}
              />
            </div>
          </div>
          
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-indigo-950 to-purple-950 text-white border border-indigo-500/30 shadow-lg p-3.5 sm:p-4 flex flex-col justify-between">
            <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-fuchsia-500/20 blur-2xl" />
            <div className="pointer-events-none absolute -left-8 -bottom-10 h-24 w-24 rounded-full bg-cyan-500/20 blur-2xl" />

            <div className="relative z-10 flex items-start gap-3">
              <div className="bg-gradient-to-br from-cyan-500 to-indigo-600 w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-md shadow-cyan-500/25">
                <Calendar className="w-5 h-5 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-center gap-2">
                  <h3 className="font-bold text-sm text-white tracking-tight truncate">Active Event Agenda</h3>
                  <span className="text-cyan-300 text-[11px] font-bold whitespace-nowrap tabular-nums">
                    {filteredEvents.length} Scheduler Entries
                  </span>
                </div>
                <p className="text-indigo-200/80 text-[11px] mt-1 leading-relaxed">
                  View school planner. Schedule staff council events, terminal exams & official student holidays.
                </p>
              </div>
            </div>
            
            <div className="relative z-10 mt-3.5 flex gap-2">
              <button 
                onClick={() => setIsCalendarOpen(true)}
                className="bg-gradient-to-r from-cyan-500 via-indigo-500 to-fuchsia-600 hover:from-cyan-400 hover:via-indigo-400 hover:to-fuchsia-500 text-white border-transparent px-4 min-h-[44px] rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 w-full justify-center shadow-lg shadow-indigo-900/50 active:scale-[0.98] cursor-pointer"
              >
                <Calendar className="w-4 h-4 shrink-0" />
                <span>View & Manage Event Calendar →</span>
              </button>
            </div>
          </div>
        </div>

      </div>

      {/* MODAL 1: Admission Quick Review & Status Changer Overlay */}
      {selectedAdmission && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center z-[100] p-0 sm:p-4 transition-all">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl border border-indigo-200 max-w-lg w-full max-h-[92vh] overflow-y-auto shadow-2xl animate-scale-up">
            
            {/* Header */}
            <div className="bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 text-white p-4 flex justify-between items-center sticky top-0 z-10">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-cyan-400" />
                <h3 className="font-bold text-base tracking-tight">Student Admission Review Form</h3>
              </div>
              <button 
                onClick={() => setSelectedAdmission(null)}
                className="p-2 hover:bg-white/10 rounded-xl text-slate-300 hover:text-white transition-all min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Profile Brief */}
            <div className="p-4 sm:p-5 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-indigo-50/40 flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-cyan-400 via-indigo-500 to-fuchsia-500 p-0.5 shrink-0">
                <img 
                  src={selectedAdmission.avatar} 
                  alt={selectedAdmission.name} 
                  className="w-full h-full rounded-full bg-white object-cover"
                />
              </div>
              <div className="min-w-0">
                <h4 className="font-extrabold text-slate-900 text-base sm:text-lg uppercase tracking-tight truncate">{selectedAdmission.name}</h4>
                <p className="text-indigo-700 font-bold text-xs mt-0.5">
                  Proposed Enrollment: {selectedAdmission.class}
                </p>
                <p className="text-slate-500 text-[11px] mt-0.5 font-medium tabular-nums">Request No: {selectedAdmission.requestNo || selectedAdmission.id}</p>
              </div>
            </div>

            {/* Vital parameters */}
            <div className="p-4 sm:p-5 grid grid-cols-2 gap-3.5 text-xs">
              <div>
                <span className="text-slate-400 font-bold uppercase tracking-wider block text-[9px] mb-0.5">Parent / Guardian:</span>
                <p className="text-slate-800 font-bold flex items-center gap-1"><User className="w-3.5 h-3.5 text-indigo-500 shrink-0" /> {selectedAdmission.parentName || 'N/A'}</p>
              </div>
              <div>
                <span className="text-slate-400 font-bold uppercase tracking-wider block text-[9px] mb-0.5">Mother Name:</span>
                <p className="text-slate-800 font-semibold">{selectedAdmission.motherName || 'N/A'}</p>
              </div>
              <div>
                <span className="text-slate-400 font-bold uppercase tracking-wider block text-[9px] mb-0.5">Mobile Phone:</span>
                <p className="text-slate-800 font-bold flex items-center gap-1 tabular-nums"><Phone className="w-3.5 h-3.5 text-indigo-500 shrink-0" /> {selectedAdmission.phone || 'N/A'}</p>
              </div>
              <div>
                <span className="text-slate-400 font-bold uppercase tracking-wider block text-[9px] mb-0.5">Birth Date (DOB):</span>
                <p className="text-slate-800 font-bold tabular-nums">{selectedAdmission.dob || 'N/A'}</p>
              </div>
              <div className="col-span-2">
                <span className="text-slate-400 font-bold uppercase tracking-wider block text-[9px] mb-0.5">Residential Address:</span>
                <p className="text-slate-800 font-semibold flex items-start gap-1"><MapPin className="w-3.5 h-3.5 text-indigo-500 mt-0.5 shrink-0" /> {selectedAdmission.address || 'N/A'}</p>
              </div>
              <div>
                <span className="text-slate-400 font-bold uppercase tracking-wider block text-[9px] mb-0.5">Aadhaar ID Number:</span>
                <p className="text-slate-800 font-mono font-medium tabular-nums">{selectedAdmission.aadhaar || 'N/A'}</p>
              </div>
              <div>
                <span className="text-slate-400 font-bold uppercase tracking-wider block text-[9px] mb-0.5">Assam Board Identifier (PEN):</span>
                <p className="text-slate-800 font-mono font-medium tabular-nums">{selectedAdmission.pen || 'N/A'}</p>
              </div>
            </div>

            {/* Action Footer */}
            <div className="px-4 sm:px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
              <span className="text-xs font-semibold text-slate-500">
                Current Status:{' '}
                <span className={`font-bold ${
                  selectedAdmission.status === 'Approved' ? 'text-emerald-600' : 
                  selectedAdmission.status === 'Rejected' ? 'text-rose-600' :
                  'text-amber-600'
                }`}>
                  {selectedAdmission.status}
                </span>
              </span>

              <div className="flex gap-2">
                {selectedAdmission.status === 'Pending' ? (
                  <>
                    <button 
                      onClick={() => handleProcessAdmissionOnDashboard(selectedAdmission.id, 'Rejected')}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 text-xs font-bold px-3 min-h-[42px] rounded-xl transition-all cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Reject Form
                    </button>
                    <button 
                      onClick={() => handleProcessAdmissionOnDashboard(selectedAdmission.id, 'Approved')}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:from-emerald-500 hover:to-teal-500 text-xs font-bold px-4 min-h-[42px] rounded-xl shadow-sm transition-all cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve & Enroll Direct
                    </button>
                  </>
                ) : (
                  <button 
                    onClick={() => setSelectedAdmission(null)}
                    className="w-full sm:w-auto bg-slate-900 text-white hover:bg-slate-800 text-xs font-bold px-4 min-h-[42px] rounded-xl cursor-pointer"
                  >
                    Close Sheet
                  </button>
                )}
              </div>
            </div>

          </div>
        </div>
      )}


      {/* MODAL 2: Full CRUD Events School Calendar Planner */}
      {isCalendarOpen && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center z-[100] p-0 sm:p-4 transition-all overflow-y-auto">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl border border-indigo-200 max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl sm:my-8 animate-scale-up">
            
            {/* Header */}
            <div className="bg-gradient-to-r from-slate-950 via-indigo-950 to-purple-950 text-white p-4 flex justify-between items-center sticky top-0 z-10">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-cyan-400" />
                <h3 className="font-extrabold text-sm sm:text-base tracking-tight">Active Academic Event Agenda Planner</h3>
              </div>
              <button 
                onClick={() => setIsCalendarOpen(false)}
                className="p-2 hover:bg-white/10 rounded-xl text-slate-300 hover:text-white transition-all min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content divided in two columns: Left (Add Event), Right (List current month events) */}
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-100">
              
              {/* Left Column: Register New Schedule Event */}
              <form onSubmit={handleAddEvent} className="p-4 sm:p-5 space-y-3.5">
                <h4 className="font-bold text-xs uppercase tracking-wider text-indigo-600 flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5" /> Schedule General Event
                </h4>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Event Name / Objective</label>
                  <input 
                    type="text" 
                    required
                    placeholder="e.g. Teachers General Meet, Sports final"
                    value={newEventTitle}
                    onChange={(e) => setNewEventTitle(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-3 min-h-[42px] text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Official Date</label>
                    <input 
                      type="date" 
                      required
                      value={newEventDate}
                      onChange={(e) => setNewEventDate(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl px-3 min-h-[40px] text-xs focus:ring-2 focus:ring-indigo-500 outline-none tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Classification</label>
                    <select 
                      value={newEventType}
                      onChange={(e) => setNewEventType(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl px-3 min-h-[40px] text-xs bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                    >
                      <option value="Academic">Academic</option>
                      <option value="Holiday">School Holiday</option>
                      <option value="Meeting">Admin Meeting</option>
                      <option value="Exam">Terminal Exam</option>
                      <option value="Event">Festive Event</option>
                    </select>
                  </div>
                </div>

                <button 
                  type="submit"
                  className="w-full bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 hover:from-indigo-500 hover:to-fuchsia-500 border-none text-white text-xs font-bold min-h-[44px] rounded-xl transition-all shadow-md active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Save To School Calendar
                </button>

                <div className="flex items-start gap-2 bg-amber-50/70 p-2.5 rounded-xl border border-amber-200/80">
                  <Bookmark className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-[10px] text-amber-800 leading-relaxed">Saving an event will directly publish the update live, allowing teachers and pupils to monitor scheduling alerts.</p>
                </div>
              </form>

              {/* Right Column: Event List agenda */}
              <div className="p-4 sm:p-5 flex flex-col justify-between">
                <div>
                  <h4 className="font-bold text-xs uppercase tracking-wider text-slate-500 mb-3 flex items-center justify-between">
                    <span>Scheduled Agenda</span>
                    <span className="text-[11px] text-indigo-600 normal-case font-bold tabular-nums">{filteredEvents.length} saved events</span>
                  </h4>

                  <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1 custom-scrollbar">
                    {filteredEvents.length === 0 ? (
                      <div className="p-8 text-center text-slate-400 text-xs">
                        No events logged. Try adding one on the left schema!
                      </div>
                    ) : (
                      filteredEvents.map(ev => (
                        <div key={ev.id} className="flex justify-between items-center p-2.5 bg-slate-50 hover:bg-indigo-50/50 border border-slate-200/80 rounded-xl text-xs transition-colors group">
                          <div className="min-w-0 pr-2">
                            <p className="font-bold text-slate-800 leading-tight truncate">{ev.title}</p>
                            <p className="text-[10px] text-slate-500 mt-0.5 font-medium tabular-nums">
                              {format(parseDateSafely(ev.date), 'MMM dd, yyyy')} ·{' '}
                              <span className={`font-bold ${
                                ev.type === 'Holiday' ? 'text-rose-600' :
                                ev.type === 'Exam' ? 'text-amber-600' :
                                ev.type === 'Meeting' ? 'text-blue-600' :
                                'text-emerald-600'
                              }`}>{ev.type}</span>
                            </p>
                          </div>
                          <button 
                            onClick={() => handleDeleteEvent(ev.id)}
                            className="text-slate-400 hover:text-red-500 hover:bg-red-50 p-2 rounded-lg transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center cursor-pointer shrink-0"
                            title="Remove Event"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="text-right pt-4 border-t border-slate-100 mt-4">
                  <button 
                    onClick={() => setIsCalendarOpen(false)}
                    className="w-full sm:w-auto bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold px-4 min-h-[40px] rounded-xl cursor-pointer"
                  >
                    Done Reviewing
                  </button>
                </div>
              </div>

            </div>

          </div>
        </div>
      )}


      {/* MODAL 3: Mark Attendance Manual Register vs Face Recognition select Dialog */}
      {isAttendanceChoiceOpen && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center z-[100] p-0 sm:p-4 transition-all">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl border border-fuchsia-200 max-w-sm w-full overflow-hidden shadow-2xl animate-scale-up">
            
            {/* Header */}
            <div className="bg-gradient-to-r from-indigo-950 via-purple-950 to-fuchsia-950 text-white p-4 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <CalendarCheck className="w-5 h-5 text-cyan-300" />
                <h3 className="font-bold text-base tracking-tight select-none">Attendance Log Mode</h3>
              </div>
              <button 
                onClick={() => setIsAttendanceChoiceOpen(false)}
                className="p-2 hover:bg-white/10 rounded-xl text-slate-300 hover:text-white transition-all min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3">
              <p className="text-xs text-slate-500 leading-relaxed">Choose whether you want to log daily entries manually using standard class registers, or boot the AI Camera Face Scanner of students/faculty members.</p>
              
              <button 
                onClick={() => {
                  setIsAttendanceChoiceOpen(false);
                  navigate('/admin/attendance');
                }}
                className="w-full flex items-center justify-between p-3.5 min-h-[56px] bg-gradient-to-r from-indigo-50 to-cyan-50 border border-indigo-200 hover:border-indigo-400 rounded-xl transition-all text-left active:scale-[0.98] cursor-pointer"
              >
                <div>
                  <p className="text-xs font-bold text-indigo-950">1. Manual Class Register Mode</p>
                  <p className="text-[10px] text-indigo-600 mt-0.5">Toggle Present / Absent lists manually by section</p>
                </div>
                <Users className="w-4 h-4 text-indigo-600 shrink-0" />
              </button>

              <button 
                onClick={() => {
                  setIsAttendanceChoiceOpen(false);
                  navigate('/admin/face-recognition');
                }}
                className="w-full flex items-center justify-between p-3.5 min-h-[56px] bg-gradient-to-r from-purple-50 to-fuchsia-50 border border-purple-200 hover:border-fuchsia-400 rounded-xl transition-all text-left active:scale-[0.98] cursor-pointer"
              >
                <div>
                  <p className="text-xs font-bold text-purple-950">2. Realtime Face Scanner Mode</p>
                  <p className="text-[10px] text-purple-600 mt-0.5">Automulate face recognitions on digital camera scan</p>
                </div>
                <Clock className="w-4 h-4 text-fuchsia-600 shrink-0" />
              </button>
            </div>

            <div className="p-3.5 bg-slate-50 border-t border-slate-100 text-center">
              <button 
                onClick={() => setIsAttendanceChoiceOpen(false)}
                className="text-slate-600 hover:text-slate-900 text-xs font-semibold min-h-[36px] px-4 cursor-pointer"
              >
                Cancel navigation
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}

// Futuristic colorful compact stat card layout design
function StatCard({ title, value, icon: Icon, trend, trendUp, cardGradient, iconBg, onClick, children }: any) {
  return (
    <div 
      onClick={onClick}
      className={`relative overflow-hidden rounded-2xl border bg-gradient-to-br p-3 sm:p-4 text-white group hover:-translate-y-0.5 transition-all duration-200 shadow-md select-none ${cardGradient} ${onClick ? 'cursor-pointer active:scale-[0.98]' : ''}`}
    >
      {/* Subtle futuristic light flare */}
      <div className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-white/15 blur-xl" />
      <div className="relative z-10 flex flex-col justify-between h-full">
        <div className="flex justify-between items-start gap-1.5 mb-2.5">
          <div className={`p-2 rounded-xl border backdrop-blur-xs shrink-0 ${iconBg}`}>
            <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <span className={`text-[10px] sm:text-xs font-bold text-right leading-tight ${
            trendUp ? 'text-cyan-100' : 'text-amber-100'
          }`}>
            {trend}
          </span>
        </div>
        <div>
          <h3 className="text-white/85 text-[9.5px] sm:text-xs font-bold uppercase tracking-wide mb-0.5 leading-snug">{title}</h3>
          <p className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-none tabular-nums">{value}</p>
        </div>
        {children}
      </div>
    </div>
  );
}

// Ergonomic Quick Nav items — compact horizontal touch-first tiles on mobile, full subtext on desktop
function QuickActionButton({ icon: Icon, label, subtext, color, iconColor, onClick }: any) {
  return (
    <button 
      onClick={onClick}
      className={`flex flex-row sm:flex-col items-center sm:justify-center gap-2.5 sm:gap-1.5 p-2.5 sm:p-3.5 min-h-[52px] rounded-xl transition-all duration-200 border hover:-translate-y-0.5 text-left sm:text-center active:scale-[0.97] cursor-pointer group ${color}`}
    >
      <div className={`p-2 rounded-xl shadow-md shrink-0 group-hover:scale-105 transition-transform ${iconColor}`}>
        <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
      </div>
      <div className="min-w-0">
        <span className="text-[11px] sm:text-xs font-extrabold tracking-tight text-slate-900 block leading-tight">{label}</span>
        <span className="text-[10px] text-slate-500 font-medium hidden sm:inline-block mt-0.5 leading-tight">{subtext}</span>
      </div>
    </button>
  );
}
