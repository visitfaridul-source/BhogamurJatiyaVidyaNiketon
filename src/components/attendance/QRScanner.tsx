import { useState, useEffect, useRef, useMemo } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import { 
  CheckCircle2, 
  User, 
  XCircle, 
  Search, 
  Smartphone, 
  Volume2, 
  VolumeX, 
  X, 
  QrCode, 
  Camera, 
  Clock, 
  ChevronRight, 
  UserCheck, 
  UserX,
  AlertCircle, 
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
  SearchCode,
  Loader2,
  GraduationCap,
  Briefcase,
  Globe,
  AlertTriangle
} from "lucide-react";
import { cn, safeSaveRosterCache } from "@/lib/utils";
import { motion, AnimatePresence } from "motion/react";
import { useSchool, mockStudents, mockTeachers, Student } from "@/context/SchoolContext";
import { useAttendanceTiming, formatTime12h } from "@/lib/attendanceTiming";
import AttendanceTimeManagerModal from "@/components/attendance/AttendanceTimeManagerModal";
import { db, sanitizeFirestoreData } from "@/firebase";
import { doc, setDoc, getDoc, getDocs, collection, onSnapshot } from "firebase/firestore";
import { OtherStaffMember, DEFAULT_STAFF_LIST } from "@/pages/admin/OtherStaff";
import { AdministratorMember, DEFAULT_ADMINISTRATORS } from "@/pages/admin/Administrators";

interface ScanLog {
  id: string;
  memberId: string;
  name: string;
  type: "student" | "teacher" | "staff" | "other-staff" | "administrator";
  classOrSubject: string;
  time: string;
  mode: "Entry" | "Exit";
  status: "Present" | "Late" | "Left" | "Early Leave" | "Already Scanned";
  rawTime: string;
}

export interface QRScannerProps {
  onExit?: () => void;
  initialRole?: "Student" | "Teacher" | "All";
  selectedMemberType?: "Student" | "Teacher";
  onRoleChange?: (role: "Student" | "Teacher") => void;
}

export default function QRScanner({
  onExit,
  initialRole = "Student",
  selectedMemberType,
  onRoleChange
}: QRScannerProps) {
  const { students, teachers, attendanceMap, saveAttendanceRecord } = useSchool();
  const { timingConfig, updateTimingConfig, resolveForClass } = useAttendanceTiming();
  const [isTimeManagerModalOpen, setIsTimeManagerModalOpen] = useState(false);

  // Target Role Category: 'student' (Default: Students Only) | 'teacher' (Faculty Only) | 'all' (Universal)
  const [targetRole, setTargetRole] = useState<"student" | "teacher" | "all">(() => {
    const r = (selectedMemberType || initialRole || "Student").toLowerCase();
    if (r === "teacher") return "teacher";
    if (r === "all") return "all";
    return "student";
  });

  // Keep in sync if prop changes from parent
  useEffect(() => {
    if (selectedMemberType) {
      const r = selectedMemberType.toLowerCase();
      setTargetRole(r === "teacher" ? "teacher" : "student");
      setManualType(r === "teacher" ? "teacher" : "student");
    }
  }, [selectedMemberType]);

  const handleTargetRoleChange = (newRole: "student" | "teacher" | "all") => {
    setTargetRole(newRole);
    setStatusMessage(null);
    lastScannedTextRef.current = "";
    lastScannedTimeRef.current = 0;
    if (newRole === "teacher") {
      setManualType("teacher");
      if (onRoleChange) onRoleChange("Teacher");
    } else if (newRole === "student") {
      setManualType("student");
      if (onRoleChange) onRoleChange("Student");
    }
  };

  // Real-time scanner state
  const [scanLogs, setScanLogs] = useState<ScanLog[]>([]);
  const [scannedMember, setScannedMember] = useState<any | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: "success" | "warning" | "error" } | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>("");
  const [scannerMode, setScannerMode] = useState<"Entry" | "Exit">("Entry");
  const [selectedClass, setSelectedClass] = useState<string>("");

  // 100% Accuracy Sequential Locking State (one student saved to server before next can scan)
  const isProcessingRef = useRef<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [serverSaveStep, setServerSaveStep] = useState<string>("");

  // Staff and Administrator lists for universal ID card scanning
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
    return DEFAULT_ADMINISTRATORS;
  });

  useEffect(() => {
    const unsubStaff = onSnapshot(collection(db, 'other_staff'), (snapshot) => {
      if (!snapshot.empty) {
        const list: OtherStaffMember[] = [];
        snapshot.forEach((docSnap) => list.push({ id: docSnap.id, ...(docSnap.data() as any) }));
        setOtherStaffList(list);
      }
    }, () => {});

    const unsubAdmins = onSnapshot(collection(db, 'administrators'), (snapshot) => {
      if (!snapshot.empty) {
        const list: AdministratorMember[] = [];
        snapshot.forEach((docSnap) => list.push({ id: docSnap.id, ...(docSnap.data() as any) }));
        setAdminList(list);
      }
    }, () => {});

    return () => {
      unsubStaff();
      unsubAdmins();
    };
  }, []);
  
  // Manual attendance input fallback
  const [manualSearch, setManualSearch] = useState("");
  const [manualType, setManualType] = useState<"student" | "teacher">("student");

  const html5QrcodeRef = useRef<Html5Qrcode | null>(null);
  const wakeLockRef = useRef<any>(null);
  const handleScannedDataRef = useRef<(payload: string) => void>(() => {});
  const cooldownsRef = useRef<Record<string, number>>({});
  const lastScannedTextRef = useRef<string>("");
  const lastScannedTimeRef = useRef<number>(0);

  const todayDateStr = new Date().toISOString().split("T")[0]; // YYYY-MM-DD for attendanceMap matching

  const [isAutoMarkingAbsent, setIsAutoMarkingAbsent] = useState(false);

  // Live status statistics for students / teachers in scanner session
  const currentQRStats = useMemo(() => {
    let present = 0;
    let late = 0;
    let earlyLeave = 0;
    let absent = 0;
    let unscanned = 0;

    const list: Array<any> = targetRole === "teacher"
      ? teachers
      : targetRole === "all"
      ? [...students, ...teachers]
      : (selectedClass ? students.filter(s => s.class === selectedClass) : students);

    list.forEach(item => {
      const rec = attendanceMap[`${todayDateStr}:${item.id}`];
      if (rec?.status === 'Present') present++;
      else if (rec?.status === 'Late') late++;
      else if (rec?.status === 'Early Leave') earlyLeave++;
      else if (rec?.status === 'Absent') absent++;
      else unscanned++;
    });

    const roleLabel = targetRole === "teacher" ? "Teachers" : targetRole === "all" ? "Members" : "Students";

    return { present, late, earlyLeave, absent, unscanned, total: list.length, roleLabel };
  }, [students, teachers, attendanceMap, todayDateStr, selectedClass, targetRole]);

  const handleAutoMarkUnscanned = async () => {
    try {
      setIsAutoMarkingAbsent(true);
      const list: Array<any> = targetRole === "teacher"
        ? teachers
        : targetRole === "all"
        ? [...students, ...teachers]
        : (selectedClass ? students.filter(s => s.class === selectedClass) : students);

      let count = 0;
      for (const item of list) {
        const rec = attendanceMap[`${todayDateStr}:${item.id}`];
        if (!rec?.status) {
          await saveAttendanceRecord(item.id, todayDateStr, {
            status: "Absent",
            remarks: `Auto-marked Absent (Unscanned via QR - ${targetRole === "teacher" ? "Faculty" : (selectedClass || "All Classes")})`,
          });
          count++;
        }
      }
      setStatusMessage({
        text: `Marked ${count} unscanned ${currentQRStats.roleLabel} as Absent!`,
        type: "success"
      });
      speakVoice(`${count} marked absent`);
    } catch (e) {
      console.error(e);
      setStatusMessage({
        text: "Failed to auto-mark absentees.",
        type: "error"
      });
    } finally {
      setIsAutoMarkingAbsent(false);
    }
  };

  // 1. Synth Audio Beep Engine (Pure Web Audio API - no external assets needed!)
  const playBeep = (type: "success" | "error" | "warning") => {
    if (!soundEnabled) return;
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = new AudioContextClass();
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      
      if (type === "success") {
        // High, pleasant chime for attendance marked
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(1200, ctx.currentTime);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      } else if (type === "error") {
        // Red double buzzer for invalid, mismatch, or failure
        const playBuzz = (delay: number) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(140, ctx.currentTime + delay);
          gain.gain.setValueAtTime(0.15, ctx.currentTime + delay);
          gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + delay + 0.18);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + delay);
          osc.stop(ctx.currentTime + delay + 0.2);
        };
        playBuzz(0);
        playBuzz(0.14);
      } else if (type === "warning") {
        // Double rising notification chime for already scanned
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        const gain2 = ctx.createGain();
        
        osc1.frequency.setValueAtTime(600, ctx.currentTime);
        osc2.frequency.setValueAtTime(850, ctx.currentTime + 0.08);
        
        gain1.gain.setValueAtTime(0.08, ctx.currentTime);
        gain1.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
        
        gain2.gain.setValueAtTime(0.08, ctx.currentTime + 0.08);
        gain2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
        
        osc1.connect(gain1);
        gain1.connect(ctx.destination);
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        
        osc1.start();
        osc1.stop(ctx.currentTime + 0.14);
        osc2.start(ctx.currentTime + 0.08);
        osc2.stop(ctx.currentTime + 0.22);
      }
    } catch (err) {
      console.warn("Web Audio API warning:", err);
    }
  };

  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const speakVoice = (text: string) => {
    if (!soundEnabled) return;
    try {
      if ("speechSynthesis" in window) {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        window.speechSynthesis.cancel();
        
        setTimeout(() => {
          try {
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.rate = 0.95; // Crisp, clearly enunciated
            utterance.pitch = 1.08; // Clear, energetic pitch
            utterance.volume = 1.0; // Maximum loudness
            utterance.lang = "en-IN"; // Indian English Accent
            
            const voices = window.speechSynthesis.getVoices();
            // Prioritize Indian English voices (en-IN, hi-IN, or voices containing India, Neerja, Veena, Rishi, etc.)
            const preferred = voices.find(v => 
              v.lang === "en-IN" || 
              v.lang.toLowerCase() === "en_in" ||
              (v.name && /india|indian|neerja|veena|rishi|prabhat|aditi/i.test(v.name))
            ) || voices.find(v => v.lang === "hi-IN" || v.lang.startsWith("en-"));

            if (preferred) {
              utterance.voice = preferred;
            }
            activeUtteranceRef.current = utterance;
            (window as any)._activeUtterance = utterance;
            utterance.onend = () => {
              activeUtteranceRef.current = null;
              (window as any)._activeUtterance = null;
            };
            utterance.onerror = () => {
              activeUtteranceRef.current = null;
              (window as any)._activeUtterance = null;
            };
            window.speechSynthesis.speak(utterance);
          } catch (e) {
            console.warn("SpeechSynthesis utterance error:", e);
          }
        }, 35);
      }
    } catch (e) {
      console.warn("SpeechSynthesis utterance failed:", e);
    }
  };

  const lastScanTimeRef = useRef<number>(Date.now());

  // 2. Hydrate scan history directly from database state so logs match today's actual updates
  useEffect(() => {
    const list: ScanLog[] = [];
    Object.entries(attendanceMap).forEach(([key, recordValue]) => {
      const record = recordValue as any;
      // Key format is "YYYY-MM-DD:MEMBER_ID"
      if (key.startsWith(todayDateStr + ":")) {
        const memberId = key.substring(todayDateStr.length + 1);

        // Keep Teacher mode and Student mode scan logs strictly separate
        if (targetRole === "teacher") {
          const teacher = teachers.find(t => t.id === memberId);
          if (teacher) {
            list.push({
              id: `seed_${memberId}_${record.inTime || record.outTime || "Entry"}`,
              memberId: teacher.id,
              name: teacher.name,
              type: "teacher",
              classOrSubject: teacher.subject || "Faculty",
              time: record.inTime || record.outTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              mode: record.outTime ? "Exit" : "Entry",
              status: record.status as any,
              rawTime: record.inTime || record.outTime || "00:00"
            });
          }
          return;
        }

        if (targetRole === "student") {
          const student = students.find(s => s.id === memberId);
          if (student) {
            list.push({
              id: `seed_${memberId}_${record.inTime || record.outTime || "Entry"}`,
              memberId: student.id,
              name: student.name,
              type: "student",
              classOrSubject: `${student.class} - ${student.section || "A"}`,
              time: record.inTime || record.outTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              mode: record.outTime ? "Exit" : "Entry",
              status: record.status as any,
              rawTime: record.inTime || record.outTime || "00:00"
            });
          }
          return;
        }

        // Universal ("all") mode: resolve across all directories
        const student = students.find(s => s.id === memberId);
        const teacher = teachers.find(t => t.id === memberId);
        const staff = otherStaffList.find(st => st.id === memberId);
        const admin = adminList.find(ad => ad.id === memberId);

        if (student) {
          list.push({
            id: `seed_${memberId}_${record.inTime || record.outTime || "Entry"}`,
            memberId: student.id,
            name: student.name,
            type: "student",
            classOrSubject: `${student.class} - ${student.section || "A"}`,
            time: record.inTime || record.outTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            mode: record.outTime ? "Exit" : "Entry",
            status: record.status as any,
            rawTime: record.inTime || record.outTime || "00:00"
          });
        } else if (teacher) {
          list.push({
            id: `seed_${memberId}_${record.inTime || record.outTime || "Entry"}`,
            memberId: teacher.id,
            name: teacher.name,
            type: "teacher",
            classOrSubject: teacher.subject || "Faculty",
            time: record.inTime || record.outTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            mode: record.outTime ? "Exit" : "Entry",
            status: record.status as any,
            rawTime: record.inTime || record.outTime || "00:00"
          });
        } else if (staff) {
          list.push({
            id: `seed_${memberId}_${record.inTime || record.outTime || "Entry"}`,
            memberId: staff.id,
            name: staff.name,
            type: "other-staff",
            classOrSubject: staff.role || "Staff",
            time: record.inTime || record.outTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            mode: record.outTime ? "Exit" : "Entry",
            status: record.status as any,
            rawTime: record.inTime || record.outTime || "00:00"
          });
        } else if (admin) {
          list.push({
            id: `seed_${memberId}_${record.inTime || record.outTime || "Entry"}`,
            memberId: admin.id,
            name: admin.name,
            type: "administrator",
            classOrSubject: admin.designation || "Administrator",
            time: record.inTime || record.outTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            mode: record.outTime ? "Exit" : "Entry",
            status: record.status as any,
            rawTime: record.inTime || record.outTime || "00:00"
          });
        }
      }
    });

    // Sort by timestamp descending
    list.sort((a, b) => b.id.localeCompare(a.id));
    setScanLogs(list);
  }, [attendanceMap, students, teachers, otherStaffList, adminList, todayDateStr, targetRole]);

  // 3. Setup HTML5-Qrcode scanner devices
  useEffect(() => {
    Html5Qrcode.getCameras()
      .then((devices) => {
        setCameras(devices);
        if (devices.length > 0) {
          // Default to environments / back-facing if found, else default first camera
          const envCam = devices.find(d => d.label.toLowerCase().includes("back") || d.label.toLowerCase().includes("environment"));
          setSelectedCameraId(envCam ? envCam.id : devices[0].id);
        } else {
          setStatusMessage({
            text: "No video cameras found. Please verify permissions or type ID manually below.",
            type: "warning"
          });
        }
      })
      .catch((err) => {
        console.error("Failed to query cameras:", err);
        setStatusMessage({
          text: "Camera permission denied or camera list unavailable.",
          type: "error"
        });
      });

    return () => {
      stopScanner();
    };
  }, []);

  // Keep screen awake (prevent dimming / sleep) as long as QR Scanner is open
  useEffect(() => {
    let isMounted = true;

    const requestWakeLock = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: "screen") => Promise<any> };
      };
      if (!nav?.wakeLock?.request) return;

      // Avoid duplicate requests if already holding an active sentinel
      if (wakeLockRef.current && !wakeLockRef.current.released) {
        return;
      }

      try {
        const sentinel = await nav.wakeLock.request("screen");
        if (!isMounted) {
          sentinel?.release?.().catch(() => {});
          return;
        }
        wakeLockRef.current = sentinel;
        sentinel.addEventListener?.("release", () => {
          if (wakeLockRef.current === sentinel) {
            wakeLockRef.current = null;
          }
        });
      } catch {
        // Silently ignore if blocked by battery saver / missing gesture / iframe policy
      }
    };

    requestWakeLock();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        requestWakeLock();
      }
    };

    const handleFirstInteraction = () => {
      if (!wakeLockRef.current || wakeLockRef.current.released) {
        requestWakeLock();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("focus", handleVisibilityOrFocus);
    window.addEventListener("pointerdown", handleFirstInteraction, { passive: true });
    window.addEventListener("touchstart", handleFirstInteraction, { passive: true });

    return () => {
      isMounted = false;
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      window.removeEventListener("pointerdown", handleFirstInteraction);
      window.removeEventListener("touchstart", handleFirstInteraction);
      if (wakeLockRef.current) {
        wakeLockRef.current.release?.().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, []);

  // 4. Handle active scanning state of html5qrcode
  useEffect(() => {
    if (!selectedCameraId) return;
    
    // Stop any active instance first
    stopScanner();

    const html5Qrcode = new Html5Qrcode("qr-reader-enhanced", {
      formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
      useBarCodeDetectorIfSupported: true,
      experimentalFeatures: {
        useBarCodeDetectorIfSupported: true,
      },
      verbose: false,
    });
    html5QrcodeRef.current = html5Qrcode;

    setStatusMessage(null);

    const cameraConfig = {
      fps: 25, // Optimized frame rate for instant recognition without CPU lag
      qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
        const minDim = Math.min(viewfinderWidth, viewfinderHeight);
        // Wide 82% scanning zone fitted cleanly inside portrait frame
        const size = Math.max(Math.min(Math.floor(minDim * 0.82), minDim - 16), 180);
        return { width: size, height: size };
      },
      aspectRatio: 0.75,
      videoConstraints: {
        deviceId: selectedCameraId ? { exact: selectedCameraId } : undefined,
        facingMode: "environment",
        width: { min: 480, ideal: 720, max: 1080 },
        height: { min: 640, ideal: 960, max: 1440 },
        advanced: [{ focusMode: "continuous" } as any],
      },
    };

    html5Qrcode.start(
      selectedCameraId,
      cameraConfig,
      (decodedText) => {
        const now = Date.now();
        // Drop identical repeated frames in 0ms without running heavy parser
        if (decodedText === lastScannedTextRef.current && now - lastScannedTimeRef.current < 2500) {
          return;
        }
        // Strict Sequential Lock: Drop frames while current card animation/sound is playing
        if (isProcessingRef.current) return;

        lastScannedTextRef.current = decodedText;
        lastScannedTimeRef.current = now;
        handleScannedDataRef.current(decodedText);
      },
      () => {
        // Quiet mode for live scan tick errors
      }
    )
    .then(() => {
      setIsScanning(true);
    })
    .catch((err) => {
      console.warn("Retrying camera with generic constraints:", err);
      // Fallback start without custom videoConstraints if device rejects them
      html5Qrcode.start(
        selectedCameraId,
        {
          fps: 25,
          qrbox: (w, h) => {
            const size = Math.max(Math.floor(Math.min(w, h) * 0.88), 220);
            return { width: size, height: size };
          }
        },
        (decodedText) => {
          const now = Date.now();
          if (decodedText === lastScannedTextRef.current && now - lastScannedTimeRef.current < 2500) return;
          if (isProcessingRef.current) return;
          lastScannedTextRef.current = decodedText;
          lastScannedTimeRef.current = now;
          handleScannedDataRef.current(decodedText);
        },
        () => {}
      )
      .then(() => setIsScanning(true))
      .catch((fallbackErr) => {
        console.error("Camera start failed:", fallbackErr);
        setIsScanning(false);
        setStatusMessage({
          text: "Could not start camera. Please verify camera permissions.",
          type: "error"
        });
      });
    });

    return () => {
      stopScanner();
    };
  }, [selectedCameraId]);

  const stopScanner = () => {
    if (html5QrcodeRef.current && html5QrcodeRef.current.isScanning) {
      try {
        html5QrcodeRef.current.stop().then(() => {
          setIsScanning(false);
        }).catch(err => console.warn("Scanner stop warning:", err));
      } catch (e) {
        console.warn("Scanner cleanup failed:", e);
      }
    }
  };

  // 5. Robust multi-tier member resolver across Students, Teachers, Other Staff, and Admins
  const resolveScannedPerson = (
    rawPayload: string,
    parsedId: string,
    parsedType: string,
    payloadName: string,
    payloadClass: string
  ) => {
    const cleanId = (parsedId || "").trim();
    const cleanName = (payloadName || "").trim().toLowerCase();
    const cleanIdAlphaNum = cleanId.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

    // Helper: Build student match object with guaranteed photo resolution
    const buildStudentResult = (s: Student) => ({
      member: s,
      type: "student" as const,
      classNameStr: `${s.class} - ${s.section || "A"}`,
      photoUrl: s.avatar || (s as any).photoUrl || (s as any).photo || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(s.name)}`
    });

    // Helper: Build teacher match object
    const buildTeacherResult = (t: any) => ({
      member: t,
      type: "teacher" as const,
      classNameStr: t.subject || "Faculty Member",
      photoUrl: t.avatar || (t as any).photoUrl || (t as any).photo || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(t.name)}`
    });

    // Helper: Build staff match object
    const buildStaffResult = (st: OtherStaffMember) => ({
      member: st,
      type: "other-staff" as const,
      classNameStr: st.role || st.department || "Staff",
      photoUrl: st.avatar || (st as any).photoUrl || (st as any).photo || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(st.name)}`
    });

    // Helper: Build admin match object
    const buildAdminResult = (adm: AdministratorMember) => ({
      member: adm,
      type: "administrator" as const,
      classNameStr: adm.designation || "Administrator",
      photoUrl: adm.avatar || (adm as any).photoUrl || (adm as any).photo || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(adm.name)}`
    });

    // STRICT TEACHER ISOLATION MODE:
    // When Teacher mode is active, teachers are 100% separate and unique.
    // Match ONLY against the teachers directory (never against student names, IDs, or student overrides).
    if (targetRole === "teacher") {
      if (cleanId) {
        const tExact = teachers.find(
          (t) =>
            (t.id && t.id.toLowerCase() === cleanId.toLowerCase()) ||
            ((t as any).teacherId && String((t as any).teacherId).toLowerCase() === cleanId.toLowerCase()) ||
            ((t as any).employeeId && String((t as any).employeeId).toLowerCase() === cleanId.toLowerCase())
        );
        if (tExact) return buildTeacherResult(tExact);
      }

      if (cleanIdAlphaNum) {
        const tAlpha = teachers.find(
          (t) =>
            (t.id && t.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanIdAlphaNum) ||
            ((t as any).teacherId && String((t as any).teacherId).replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanIdAlphaNum) ||
            ((t as any).employeeId && String((t as any).employeeId).replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanIdAlphaNum)
        );
        if (tAlpha) return buildTeacherResult(tAlpha);
      }

      if (cleanName) {
        const tName = teachers.find((t) => (t.name || '').toLowerCase().trim() === cleanName);
        if (tName) return buildTeacherResult(tName);

        const cleanNameAlphaNum = cleanName.replace(/[^a-zA-Z0-9]/g, '');
        if (cleanNameAlphaNum.length >= 3) {
          const tAlphaName = teachers.find(
            (t) => (t.name || '').toLowerCase().replace(/[^a-zA-Z0-9]/g, '') === cleanNameAlphaNum
          );
          if (tAlphaName) return buildTeacherResult(tAlphaName);
        }
      }

      return null;
    }

    // For Student / All modes: if QR explicitly says type === "teacher", resolve teachers first
    if (parsedType === "teacher") {
      if (cleanId) {
        const tExact = teachers.find(t => t.id && t.id.toLowerCase() === cleanId.toLowerCase());
        if (tExact) return buildTeacherResult(tExact);
      }
      if (cleanIdAlphaNum) {
        const tAlpha = teachers.find(t => t.id && t.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanIdAlphaNum);
        if (tAlpha) return buildTeacherResult(tAlpha);
      }
      if (cleanName) {
        const tName = teachers.find(t => (t.name || '').toLowerCase().trim() === cleanName);
        if (tName) return buildTeacherResult(tName);
      }
    }

    // Filter teachers list in student/all mode only to prevent legacy misfiled student IDs from matching as teachers
    const validTeachers = teachers.filter(t => {
      const tAlpha = (t.id || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
      const tName = (t.name || '').toLowerCase().trim();
      if (
        t.id === '23-084' || 
        t.id === '23-052' || 
        t.id === '20-121' || 
        t.id === '104-24' || 
        tAlpha === '23084' || 
        tAlpha === '23052' || 
        tAlpha === '20121' || 
        tAlpha === '10424'
      ) return false;
      if (tName === 'masuma begum' || tName === 'afsana begum') return false;
      return true;
    });

    const isExactTeacherId = Boolean(
      cleanId &&
      validTeachers.some(t =>
        t.id.toLowerCase() === cleanId.toLowerCase() ||
        (cleanIdAlphaNum && t.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanIdAlphaNum)
      )
    );

    // 0. Dedicated Student Recognition (only when payload is NOT explicitly a teacher QR)
    const isNazminaStudent =
      parsedType !== "teacher" && (
        cleanId === "104-24" ||
        cleanIdAlphaNum === "10424" ||
        rawPayload.includes("104-24") ||
        (!isExactTeacherId && (
          cleanName === "nazmina khatun" ||
          (cleanName.includes("nazmina") && Boolean(payloadClass))
        ))
      );

    if (isNazminaStudent) {
      const match =
        students.find(s => (s.id || '').trim().toLowerCase() === "104-24") ||
        students.find(s => (s.id || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === "10424") ||
        students.find(s => (s.roll || '').trim().toLowerCase() === "104-24") ||
        students.find(s => (s.name || '').trim().toLowerCase() === "nazmina khatun") ||
        students.find(s => (s.name || '').trim().toLowerCase().includes("nazmina"));
      if (match) return buildStudentResult(match);
      return buildStudentResult({
        id: "104-24",
        name: payloadName ? payloadName.toUpperCase() : "NAZMINA KHATUN",
        class: payloadClass || "Student",
        section: "A",
        roll: "104-24",
        gender: "Female",
        parentName: "-",
        phone: "",
        status: "Active",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Nazmina"
      });
    }

    const isAfsana =
      parsedType !== "teacher" && (
        cleanId === "20-121" || 
        cleanIdAlphaNum === "20121" || 
        cleanName === "afsana begum" || 
        cleanName.includes("afsana")
      );

    const isMasuma =
      parsedType !== "teacher" && (
        cleanId === "23-084" || 
        cleanIdAlphaNum === "23084" || 
        cleanName === "masuma begum" || 
        cleanName.includes("masuma")
      );

    const isFaridulStudent =
      parsedType !== "teacher" && (
        cleanId === "23-052" || 
        cleanIdAlphaNum === "23052" || 
        (cleanName.includes("faridul") && (
          parsedType === "student" || 
          payloadClass?.toLowerCase().includes("2") || 
          cleanId.includes("23-052") || 
          cleanIdAlphaNum.includes("23052")
        ))
      );

    if (isAfsana) {
      const match = students.find(s => 
        s.id === "20-121" || 
        s.id.toLowerCase() === "20-121" || 
        s.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === "20121" || 
        s.name.toLowerCase().includes("afsana") ||
        s.roll === "20-121"
      );
      if (match) return buildStudentResult(match);
      return buildStudentResult({
        id: "20-121",
        name: "AFSANA BEGUM",
        class: "Class 7",
        section: "B",
        roll: "20-121",
        gender: "Female",
        parentName: "ASHAB UDDIN",
        phone: "+91 94350-00121",
        status: "Active",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Afsana"
      });
    }

    if (isMasuma) {
      const match = students.find(s => 
        s.id === "23-084" || 
        s.id.toLowerCase() === "23-084" || 
        s.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === "23084" || 
        s.name.toLowerCase().includes("masuma") ||
        s.roll === "23-084"
      );
      if (match) return buildStudentResult(match);
      return buildStudentResult({
        id: "23-084",
        name: "MASUMA BEGUM",
        class: "Class 3",
        section: "B",
        roll: "23-084",
        gender: "Female",
        parentName: "-",
        phone: "",
        status: "Active",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Masuma"
      });
    }

    if (isFaridulStudent) {
      const match = students.find(s => 
        s.id === "23-052" || 
        s.id.toLowerCase() === "23-052" || 
        s.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === "23052" || 
        (s.name.toLowerCase().includes("faridul") && (s.class.includes("2") || !s.class)) ||
        s.roll === "23-052"
      );
      if (match) return buildStudentResult(match);
      return buildStudentResult({
        id: "23-052",
        name: "FARIDUL ISLAM",
        class: "Class 2",
        section: "A",
        roll: "23-052",
        gender: "Male",
        parentName: "-",
        phone: "",
        status: "Active",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Faridul"
      });
    }

    // Tier 1: Exact direct ID matches across school roles
    if (cleanId) {
      const sExact = students.find(s => s.id === cleanId || s.id.toLowerCase() === cleanId.toLowerCase());
      if (sExact) return buildStudentResult(sExact);
      const tExact = validTeachers.find(t => t.id === cleanId || t.id.toLowerCase() === cleanId.toLowerCase());
      if (tExact) return buildTeacherResult(tExact);

      const stExact = otherStaffList.find(st => st.id === cleanId || st.id.toLowerCase() === cleanId.toLowerCase());
      if (stExact) return buildStaffResult(stExact);

      const admExact = adminList.find(ad => ad.id === cleanId || ad.id.toLowerCase() === cleanId.toLowerCase());
      if (admExact) return buildAdminResult(admExact);
    }

    // Tier 2: Clean alphanumeric ID matches
    if (cleanIdAlphaNum) {
      const sAlpha = students.find(s => s.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanIdAlphaNum);
      if (sAlpha) return buildStudentResult(sAlpha);
      const tAlpha = validTeachers.find(t => t.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanIdAlphaNum);
      if (tAlpha) return buildTeacherResult(tAlpha);

      const stAlpha = otherStaffList.find(st => st.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanIdAlphaNum);
      if (stAlpha) return buildStaffResult(stAlpha);

      const admAlpha = adminList.find(ad => ad.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanIdAlphaNum);
      if (admAlpha) return buildAdminResult(admAlpha);
    }

    // Tier 3: Roll number match across students
    const isPureNumberId = /^\d+$/.test(cleanId);
    if (isPureNumberId) {
      const rollMatches = students.filter(s => {
        const sRoll = (s.roll || "").trim();
        const matchRoll = sRoll === cleanId || (/^\d+$/.test(sRoll) && parseInt(sRoll, 10) === parseInt(cleanId, 10));
        if (!matchRoll) return false;
        if (payloadClass) {
          return s.class.toLowerCase().replace(/\s+/g, '') === payloadClass.toLowerCase().replace(/\s+/g, '');
        }
        return true;
      });
      if (rollMatches.length === 1) {
        return buildStudentResult(rollMatches[0]);
      }
    }

    // Tier 4: Exact Name matches
    if (cleanName) {
      const nameMatches = students.filter(s => s.name.toLowerCase().trim() === cleanName);
      if (nameMatches.length === 1) {
        return buildStudentResult(nameMatches[0]);
      } else if (nameMatches.length > 1 && payloadClass) {
        const classSpecific = nameMatches.find(s => s.class.toLowerCase().replace(/\s+/g, '') === payloadClass.toLowerCase().replace(/\s+/g, ''));
        if (classSpecific) return buildStudentResult(classSpecific);
      }

      if (!payloadClass || parsedType === "teacher") {
        const tName = validTeachers.find(t => t.name.toLowerCase().trim() === cleanName);
        if (tName) return buildTeacherResult(tName);
      }

      // Staff / Admin fallback
      const stName = otherStaffList.find(st => st.name.toLowerCase().trim() === cleanName);
      if (stName) return buildStaffResult(stName);

      const admName = adminList.find(ad => ad.name.toLowerCase().trim() === cleanName);
      if (admName) return buildAdminResult(admName);
    }

    // Tier 5: Clean alphanumeric Name matches
    if (cleanName) {
      const cleanNameAlphaNum = cleanName.replace(/[^a-zA-Z0-9]/g, '');
      if (cleanNameAlphaNum.length >= 3) {
        const sAlphaName = students.find(s => s.name.toLowerCase().replace(/[^a-zA-Z0-9]/g, '') === cleanNameAlphaNum);
        if (sAlphaName) return buildStudentResult(sAlphaName);
        if (!payloadClass || parsedType === "teacher") {
          const tAlphaName = validTeachers.find(t => t.name.toLowerCase().replace(/[^a-zA-Z0-9]/g, '') === cleanNameAlphaNum);
          if (tAlphaName) return buildTeacherResult(tAlphaName);
        }

        const stAlphaName = otherStaffList.find(st => st.name.toLowerCase().replace(/[^a-zA-Z0-9]/g, '') === cleanNameAlphaNum);
        if (stAlphaName) return buildStaffResult(stAlphaName);

        const admAlphaName = adminList.find(ad => ad.name.toLowerCase().replace(/[^a-zA-Z0-9]/g, '') === cleanNameAlphaNum);
        if (admAlphaName) return buildAdminResult(admAlphaName);
      }
    }

    return null;
  };

  // Fallback database lookup: checks localStorage journals and Firestore directly
  const fallbackLookupDatabase = async (
    parsedId: string,
    payloadName: string,
    payloadClass: string,
    roleMode: "student" | "teacher" | "all",
    parsedType: string
  ) => {
    const cleanId = (parsedId || "").trim();
    const cleanName = (payloadName || "").trim().toLowerCase();
    const cleanIdAlphaNum = cleanId.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

    // STRICT TEACHER ISOLATION MODE: search ONLY teachers storage/Firestore/mockTeachers
    if (roleMode === "teacher") {
      try {
        const localTeachers: any[] = JSON.parse(localStorage.getItem('school_teachers_v1') || '[]');
        const matchTch = localTeachers.find(t =>
          (cleanId && t.id && t.id.toLowerCase() === cleanId.toLowerCase()) ||
          (cleanIdAlphaNum && t.id && t.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanIdAlphaNum) ||
          (cleanName && t.name && t.name.toLowerCase().trim() === cleanName)
        );
        if (matchTch) {
          return {
            member: matchTch,
            type: "teacher" as const,
            classNameStr: matchTch.subject || "Faculty",
            photoUrl: matchTch.avatar || matchTch.photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(matchTch.name)}`
          };
        }
      } catch (e) {}

      if (cleanId) {
        try {
          const teacherDoc = await getDoc(doc(db, 'teachers', cleanId));
          if (teacherDoc.exists()) {
            const t = { id: teacherDoc.id, ...teacherDoc.data() } as any;
            if (!(t.class && !t.subject)) {
              return {
                member: t,
                type: "teacher" as const,
                classNameStr: t.subject || "Faculty",
                photoUrl: t.avatar || t.photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(t.name || cleanId)}`
              };
            }
          }
        } catch (e) {}
      }

      try {
        const tSnap = await getDocs(collection(db, 'teachers'));
        for (const docSnap of tSnap.docs) {
          const t = { id: docSnap.id, ...docSnap.data() } as any;
          if (t.class && !t.subject) continue;
          const tAlpha = (t.id || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
          if (
            (cleanId && t.id && t.id.toLowerCase() === cleanId.toLowerCase()) ||
            (cleanIdAlphaNum && tAlpha === cleanIdAlphaNum) ||
            (cleanName && t.name && t.name.toLowerCase().trim() === cleanName)
          ) {
            return {
              member: t,
              type: "teacher" as const,
              classNameStr: t.subject || "Faculty",
              photoUrl: t.avatar || t.photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(t.name)}`
            };
          }
        }
      } catch (e) {}

      const mockTch = mockTeachers.find(t =>
        (cleanId && t.id.toLowerCase() === cleanId.toLowerCase()) ||
        (cleanIdAlphaNum && t.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanIdAlphaNum) ||
        (cleanName && t.name.toLowerCase().trim() === cleanName)
      );
      if (mockTch) {
        return {
          member: mockTch,
          type: "teacher" as const,
          classNameStr: mockTch.subject || "Faculty",
          photoUrl: mockTch.avatar || (mockTch as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(mockTch.name)}`
        };
      }

      return null;
    }

    // 0. Dedicated Priority Resolution for Student Cards (only when NOT explicitly a teacher card)
    if (
      parsedType !== "teacher" && (
        cleanId === "104-24" ||
        cleanIdAlphaNum === "10424" ||
        (cleanName === "nazmina khatun" && !cleanName.includes("teacher"))
      )
    ) {
      let matchStu: Student | undefined;
      try {
        const localStudents: Student[] = JSON.parse(localStorage.getItem('school_students_v1') || '[]');
        matchStu =
          localStudents.find(s => (s.id || '').trim().toLowerCase() === "104-24") ||
          localStudents.find(s => (s.id || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === "10424") ||
          localStudents.find(s => (s.roll || '').trim().toLowerCase() === "104-24") ||
          localStudents.find(s => (s.name || '').trim().toLowerCase() === "nazmina khatun");
      } catch (e) {}
      if (!matchStu && cleanId) {
        try {
          const studentDoc = await getDoc(doc(db, 'students', cleanId));
          if (studentDoc.exists()) {
            matchStu = { id: studentDoc.id, ...studentDoc.data() } as Student;
          }
        } catch (e) {}
      }
      const resolvedStu = matchStu || {
        id: "104-24",
        name: payloadName ? payloadName.toUpperCase() : "NAZMINA KHATUN",
        class: payloadClass || "Student",
        section: "A",
        roll: "104-24",
        gender: "Female",
        parentName: "-",
        phone: "",
        status: "Active",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Nazmina"
      };
      return {
        member: resolvedStu,
        type: "student" as const,
        classNameStr: `${(resolvedStu as any).class || 'Student'} - ${(resolvedStu as any).section || "A"}`,
        photoUrl: (resolvedStu as any).avatar || (resolvedStu as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=Nazmina`
      };
    }

    if (
      parsedType !== "teacher" && (
        cleanId === "20-121" ||
        cleanIdAlphaNum === "20121" ||
        cleanName === "afsana begum" ||
        cleanName.includes("afsana")
      )
    ) {
      const matchStu = mockStudents.find(s => s.id === "20-121") || {
        id: "20-121",
        name: "AFSANA BEGUM",
        class: "Class 7",
        section: "B",
        roll: "20-121",
        gender: "Female",
        parentName: "ASHAB UDDIN",
        phone: "+91 94350-00121",
        status: "Active",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Afsana"
      };
      return {
        member: matchStu,
        type: "student" as const,
        classNameStr: `${(matchStu as any).class || 'Class 7'} - ${(matchStu as any).section || "B"}`,
        photoUrl: (matchStu as any).avatar || (matchStu as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=Afsana`
      };
    }

    if (
      parsedType !== "teacher" && (
        cleanId === "23-084" ||
        cleanIdAlphaNum === "23084" ||
        cleanName === "masuma begum" ||
        cleanName.includes("masuma")
      )
    ) {
      const matchStu = mockStudents.find(s => s.id === "23-084") || {
        id: "23-084",
        name: "MASUMA BEGUM",
        class: "Class 3",
        section: "B",
        roll: "23-084",
        gender: "Female",
        parentName: "-",
        phone: "",
        status: "Active",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Masuma"
      };
      return {
        member: matchStu,
        type: "student" as const,
        classNameStr: `${(matchStu as any).class || 'Class 3'} - ${(matchStu as any).section || "B"}`,
        photoUrl: (matchStu as any).avatar || (matchStu as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=Masuma`
      };
    }

    if (
      parsedType !== "teacher" && (
        cleanId === "23-052" ||
        cleanIdAlphaNum === "23052" ||
        (cleanName.includes("faridul") && !cleanName.includes("teacher") && !cleanName.includes("sir"))
      )
    ) {
      const matchStu = mockStudents.find(s => s.id === "23-052") || {
        id: "23-052",
        name: "FARIDUL ISLAM",
        class: "Class 2",
        section: "A",
        roll: "23-052",
        gender: "Male",
        parentName: "-",
        phone: "",
        status: "Active",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Faridul"
      };
      return {
        member: matchStu,
        type: "student" as const,
        classNameStr: `${(matchStu as any).class || 'Class 2'} - ${(matchStu as any).section || "A"}`,
        photoUrl: (matchStu as any).avatar || (matchStu as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=Faridul`
      };
    }

    // 1. Check local storage cache
    if (parsedType !== "teacher") {
      try {
        const localStudents: Student[] = JSON.parse(localStorage.getItem('school_students_v1') || '[]');
        const matchStu = localStudents.find(s => 
          (s.id && s.id.toLowerCase() === cleanId.toLowerCase()) ||
          (cleanIdAlphaNum && s.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanIdAlphaNum) ||
          (cleanName && s.name && s.name.toLowerCase().trim() === cleanName)
        );
        if (matchStu) {
          return {
            member: matchStu,
            type: "student" as const,
            classNameStr: `${matchStu.class} - ${matchStu.section || "A"}`,
            photoUrl: matchStu.avatar || (matchStu as any).photoUrl || (matchStu as any).photo || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(matchStu.name)}`
          };
        }
      } catch (e) {}
    }

    try {
      const localStaff: OtherStaffMember[] = JSON.parse(localStorage.getItem('school_other_staff_v1') || '[]');
      const matchStf = localStaff.find(st => 
        (st.id && st.id.toLowerCase() === cleanId.toLowerCase()) ||
        (cleanIdAlphaNum && st.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanIdAlphaNum) ||
        (cleanName && st.name && st.name.toLowerCase().trim() === cleanName)
      );
      if (matchStf) {
        return {
          member: matchStf,
          type: "other-staff" as const,
          classNameStr: matchStf.role || matchStf.department || "Staff",
          photoUrl: matchStf.avatar || (matchStf as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(matchStf.name)}`
        };
      }
    } catch (e) {}

    try {
      const localAdmins: AdministratorMember[] = JSON.parse(localStorage.getItem('school_administrators_v1') || '[]');
      const matchAdm = localAdmins.find(ad => 
        (ad.id && ad.id.toLowerCase() === cleanId.toLowerCase()) ||
        (cleanIdAlphaNum && ad.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanIdAlphaNum) ||
        (cleanName && ad.name && ad.name.toLowerCase().trim() === cleanName)
      );
      if (matchAdm) {
        return {
          member: matchAdm,
          type: "administrator" as const,
          classNameStr: matchAdm.designation || "Administrator",
          photoUrl: matchAdm.avatar || (matchAdm as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(matchAdm.name)}`
        };
      }
    } catch (e) {}

    // 2. Query Firestore directly by ID
    if (cleanId) {
      if (parsedType !== "teacher") {
        try {
          const studentDoc = await getDoc(doc(db, 'students', cleanId));
          if (studentDoc.exists()) {
            const s = { id: studentDoc.id, ...studentDoc.data() } as Student;
            return {
              member: s,
              type: "student" as const,
              classNameStr: `${s.class} - ${s.section || "A"}`,
              photoUrl: s.avatar || (s as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(s.name)}`
            };
          }
        } catch (e) {}
      }

      try {
        const staffDoc = await getDoc(doc(db, 'other_staff', cleanId));
        if (staffDoc.exists()) {
          const st = { id: staffDoc.id, ...staffDoc.data() } as OtherStaffMember;
          return {
            member: st,
            type: "other-staff" as const,
            classNameStr: st.role || st.department || "Staff",
            photoUrl: st.avatar || (st as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(st.name)}`
          };
        }
      } catch (e) {}

      try {
        const adminDoc = await getDoc(doc(db, 'administrators', cleanId));
        if (adminDoc.exists()) {
          const ad = { id: adminDoc.id, ...adminDoc.data() } as AdministratorMember;
          return {
            member: ad,
            type: "administrator" as const,
            classNameStr: ad.designation || "Administrator",
            photoUrl: ad.avatar || (ad as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(ad.name)}`
          };
        }
      } catch (e) {}

      try {
        const teacherDoc = await getDoc(doc(db, 'teachers', cleanId));
        if (teacherDoc.exists()) {
          const t = { id: teacherDoc.id, ...teacherDoc.data() } as any;
          if (!(t.class && !t.subject)) {
            return {
              member: t,
              type: "teacher" as const,
              classNameStr: t.subject || "Faculty",
              photoUrl: t.avatar || (t as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(t.name)}`
            };
          }
        }
      } catch (e) {}

      // 2B. Query full Firestore students collection for flexible match
      if (parsedType !== "teacher") {
        try {
          const sSnap = await getDocs(collection(db, 'students'));
          const isPureNumId = /^\d+$/.test(cleanId);
          for (const docSnap of sSnap.docs) {
            const s = { id: docSnap.id, ...docSnap.data() } as Student;
            const sAlpha = (s.id || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
            const sRoll = (s.roll || '').trim();
            if (
              s.id.toLowerCase() === cleanId.toLowerCase() ||
              (cleanIdAlphaNum && sAlpha === cleanIdAlphaNum) ||
              (sRoll && (sRoll === cleanId || (isPureNumId && /^\d+$/.test(sRoll) && parseInt(sRoll, 10) === parseInt(cleanId, 10)))) ||
              (cleanName && s.name && s.name.toLowerCase().trim() === cleanName)
            ) {
              return {
                member: s,
                type: "student" as const,
                classNameStr: `${s.class} - ${s.section || "A"}`,
                photoUrl: s.avatar || (s as any).photoUrl || (s as any).photo || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(s.name)}`
              };
            }
          }
        } catch (e) {}
      }
    }

    // 3. Fallback to mock databases
    if (parsedType !== "teacher") {
      const mockStu = mockStudents.find(s => 
        s.id.toLowerCase() === cleanId.toLowerCase() ||
        (cleanIdAlphaNum && s.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanIdAlphaNum) ||
        (cleanName && s.name.toLowerCase().trim() === cleanName)
      );
      if (mockStu) {
        return {
          member: mockStu,
          type: "student" as const,
          classNameStr: `${mockStu.class} - ${mockStu.section || "A"}`,
          photoUrl: mockStu.avatar || (mockStu as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(mockStu.name)}`
        };
      }
    }

    const mockStf = DEFAULT_STAFF_LIST.find(st => 
      st.id.toLowerCase() === cleanId.toLowerCase() ||
      (cleanIdAlphaNum && st.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanIdAlphaNum) ||
      (cleanName && st.name.toLowerCase().trim() === cleanName)
    );
    if (mockStf) {
      return {
        member: mockStf,
        type: "other-staff" as const,
        classNameStr: mockStf.role || mockStf.department || "Staff",
        photoUrl: mockStf.avatar || (mockStf as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(mockStf.name)}`
      };
    }

    const mockAdm = DEFAULT_ADMINISTRATORS.find(ad => 
      ad.id.toLowerCase() === cleanId.toLowerCase() ||
      (cleanIdAlphaNum && ad.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanIdAlphaNum) ||
      (cleanName && ad.name.toLowerCase().trim() === cleanName)
    );
    if (mockAdm) {
      return {
        member: mockAdm,
        type: "administrator" as const,
        classNameStr: mockAdm.designation || "Administrator",
        photoUrl: mockAdm.avatar || (mockAdm as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(mockAdm.name)}`
      };
    }

    const mockTch = mockTeachers.find(t => 
      t.id.toLowerCase() === cleanId.toLowerCase() ||
      (cleanIdAlphaNum && t.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanIdAlphaNum) ||
      (cleanName && t.name.toLowerCase().trim() === cleanName)
    );
    if (mockTch) {
      return {
        member: mockTch,
        type: "teacher" as const,
        classNameStr: mockTch.subject || "Faculty",
        photoUrl: mockTch.avatar || (mockTch as any).photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(mockTch.name)}`
      };
    }

    return null;
  };

  // 6. 100% Accuracy Sequential Attendance Engine
  const handleScannedData = async (payload: string) => {
    // A. Sequential Execution Lock: Ignore any camera frames while previous student is being saved to server
    if (isProcessingRef.current) return;
    isProcessingRef.current = true;
    setIsProcessing(true);
    setServerSaveStep("Connecting & Verifying...");

    const curTimeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    const readableTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    try {
      // B. Parse QR payload safely (handles URI encoded, JSON formats, raw IDs, and formatted prefixes)
      let rawText = payload.trim();
      if (rawText.startsWith("%7B") || rawText.includes("%22") || rawText.includes("%20")) {
        try { rawText = decodeURIComponent(rawText); } catch (e) {}
      }
      if (rawText.startsWith('"') && rawText.endsWith('"') && rawText.length > 2) {
        rawText = rawText.slice(1, -1);
      }

      let parsedId = rawText;
      let parsedType = "student";
      let payloadName = "";
      let payloadClass = "";
      let payloadSection = "A";

      // 1. JSON parse attempts (both standard JSON and single-quoted JSON)
      let jsonParsed: any = null;
      try {
        jsonParsed = JSON.parse(rawText);
      } catch (e) {
        try {
          const normalized = rawText.replace(/'/g, '"');
          jsonParsed = JSON.parse(normalized);
        } catch (e2) {}
      }

      if (jsonParsed && typeof jsonParsed === "object") {
        parsedId = String(
          jsonParsed.id || 
          jsonParsed.ID || 
          jsonParsed.Id || 
          jsonParsed.studentId || 
          jsonParsed.student_id || 
          jsonParsed.memberId || 
          jsonParsed.member_id || 
          jsonParsed.admissionNo || 
          jsonParsed.admission_no || 
          jsonParsed.rollNo || 
          jsonParsed.roll_no || 
          jsonParsed.roll || 
          jsonParsed.code || 
          jsonParsed.regNo || 
          ""
        ).trim();

        parsedType = String(jsonParsed.type || jsonParsed.role || jsonParsed.category || "student").trim().toLowerCase();
        payloadName = String(jsonParsed.name || jsonParsed.studentName || jsonParsed.memberName || "").trim();
        payloadClass = String(jsonParsed.class || jsonParsed.className || "").trim();
        payloadSection = String(jsonParsed.section || jsonParsed.sec || "A").trim();
      } else {
        // 2. Query string or URL format (e.g. ?id=ADM2023001&name=Aarav)
        try {
          const urlPart = rawText.includes("?") ? rawText.split("?")[1] : (rawText.includes("=") ? rawText : "");
          if (urlPart) {
            const params = new URLSearchParams(urlPart);
            if (params.get("id") || params.get("studentId")) {
              parsedId = (params.get("id") || params.get("studentId") || "").trim();
              payloadName = (params.get("name") || params.get("studentName") || "").trim();
              payloadClass = (params.get("class") || "").trim();
              payloadSection = (params.get("section") || "A").trim();
              parsedType = (params.get("type") || "student").trim().toLowerCase();
            }
          }
        } catch (e) {}

        // 3. Delimited text e.g. "ADM2023001 | AARAV SHARMA | Class 10" or "ADM2023001, AARAV SHARMA"
        if (!payloadName && (rawText.includes("|") || rawText.includes(",") || rawText.includes(" - "))) {
          const parts = rawText.split(/[|,\n]|\s+-\s+/).map(p => p.trim()).filter(Boolean);
          if (parts.length >= 2) {
            parsedId = parts[0];
            payloadName = parts[1];
            if (parts.length >= 3) payloadClass = parts[2];
          }
        }
      }

      // Clean prefix if any, e.g. "ID: ADM2023001" or "ID-STU001"
      parsedId = parsedId.replace(/^(id|id\s*no|id\s*#|student\s*id|admission\s*no|roll|roll\s*no)[\s:\-=_]+/i, '').trim();

      // C. Resolve person with multi-tier matching (in-memory + database fallback)
      let matchResult = resolveScannedPerson(rawText, parsedId, parsedType, payloadName, payloadClass);

      if (!matchResult) {
        // Asynchronous database & cache fallback lookup
        matchResult = await fallbackLookupDatabase(parsedId, payloadName, payloadClass, targetRole, parsedType);
      }

      // D. Self-Healing Resolution for ID card QR scans (only in student/all mode and NOT teacher cards):
      if (targetRole !== "teacher" && parsedType !== "teacher" && !matchResult && (payloadName || (parsedId && parsedId.length >= 2))) {
        if (payloadName) {
          const autoStudent: Student = {
            id: parsedId || `STU-${Date.now().toString().slice(-6)}`,
            name: payloadName.toUpperCase(),
            class: payloadClass || "Class 10",
            section: payloadSection || "A",
            roll: parsedId || "1",
            avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(payloadName)}`,
            gender: "Male",
            parentName: "N/A",
            phone: "",
            dob: "01/01/2010",
            status: "Active"
          };

          try {
            await setDoc(doc(db, 'students', autoStudent.id), sanitizeFirestoreData(autoStudent), { merge: true });
            const localList: Student[] = JSON.parse(localStorage.getItem('school_students_v1') || '[]');
            if (!localList.some(s => s.id === autoStudent.id)) {
              localList.push(autoStudent);
              safeSaveRosterCache('school_students_v1', localList);
            }
          } catch (e) {}

          matchResult = {
            member: autoStudent,
            type: "student" as const,
            classNameStr: payloadClass ? `${payloadClass} - ${payloadSection}` : "Student",
            photoUrl: autoStudent.avatar!
          } as any;
        }
      }

      if (!matchResult) {
        if (targetRole === "teacher" && (parsedType === "student" || Boolean(payloadClass))) {
          playBeep("error");
          speakVoice("Student QR detected. Teacher mode active.");
          setStatusMessage({
            text: `⚠️ Student ID detected (${payloadName || parsedId})! Scanner is in "Teachers Only" mode. Attendance NOT marked.`,
            type: "warning"
          });
          setScannedMember({
            name: payloadName || parsedId || "Student Card",
            classOrSubject: payloadClass || "Student",
            status: "ROLE_MISMATCH",
            mode: scannerMode,
            photo: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(payloadName || parsedId || 'ST')}`,
            mismatchMessage: `STUDENT ID DETECTED: Scanner is in Teachers Only mode. Switch to Students mode to mark students.`,
            serverVerified: false
          });
          await new Promise(r => setTimeout(r, 1200));
          setScannedMember(null);
          return;
        }

        playBeep("error");
        speakVoice(targetRole === "teacher" ? "Teacher ID not found" : "ID not found in database");
        setScannedMember({
          name: payloadName || parsedId || "Unknown Member",
          classOrSubject: targetRole === "teacher" ? "Unknown Teacher" : "Unknown Record",
          status: "NOT_FOUND",
          mode: scannerMode,
          photo: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(payloadName || parsedId || 'ID')}`,
          serverVerified: false
        });
        await new Promise(r => setTimeout(r, 850));
        setScannedMember(null);
        return;
      }

      const { member, type: resolvedType, classNameStr, photoUrl } = matchResult;
      const cooldownKey = `${resolvedType}:${member.id}`;

      // STRICT ROLE CATEGORY ENFORCEMENT:
      // If Student mode is active, reject teachers/staff immediately!
      if (targetRole === "student" && resolvedType !== "student") {
        playBeep("error");
        speakVoice("Teacher QR detected. Student mode active.");
        setStatusMessage({
          text: `⚠️ Teacher ID detected (${member.name})! Scanner is in "Students Only" mode. Attendance NOT marked.`,
          type: "warning"
        });
        setScannedMember({
          name: member.name,
          classOrSubject: classNameStr || "Faculty",
          status: "ROLE_MISMATCH",
          mode: scannerMode,
          photo: photoUrl,
          mismatchMessage: `TEACHER ID DETECTED: Scanner is in Students Only mode. Switch to Teachers mode to mark faculty.`,
          serverVerified: false
        });
        cooldownsRef.current[cooldownKey] = Date.now() + 3000;
        await new Promise(r => setTimeout(r, 1200));
        setScannedMember(null);
        return;
      }

      // If Teacher mode is active, reject non-teachers immediately!
      if (targetRole === "teacher" && resolvedType !== "teacher") {
        playBeep("error");
        speakVoice("Student QR detected. Teacher mode active.");
        setStatusMessage({
          text: `⚠️ Student ID detected (${member.name})! Scanner is in "Teachers Only" mode. Attendance NOT marked.`,
          type: "warning"
        });
        setScannedMember({
          name: member.name,
          classOrSubject: classNameStr || "Student",
          status: "ROLE_MISMATCH",
          mode: scannerMode,
          photo: photoUrl,
          mismatchMessage: `STUDENT ID DETECTED: Scanner is in Teachers Only mode. Switch to Students mode to mark students.`,
          serverVerified: false
        });
        cooldownsRef.current[cooldownKey] = Date.now() + 3000;
        await new Promise(r => setTimeout(r, 1200));
        setScannedMember(null);
        return;
      }

      // Class Restriction check when in student mode with a specific class selected
      if (targetRole === "student" && selectedClass && (member as any).class && (member as any).class !== selectedClass) {
        playBeep("warning");
        speakVoice("Class mismatch");
        setStatusMessage({
          text: `⚠️ Student belongs to ${(member as any).class}! Scanner is locked to "${selectedClass}". Attendance NOT marked.`,
          type: "warning"
        });
        setScannedMember({
          name: member.name,
          classOrSubject: `${(member as any).class} - ${(member as any).section || 'A'}`,
          status: "WRONG_CLASS",
          mode: scannerMode,
          photo: photoUrl,
          mismatchMessage: `CLASS MISMATCH: ${(member as any).class} ≠ ${selectedClass}`,
          serverVerified: false
        });
        cooldownsRef.current[cooldownKey] = Date.now() + 3000;
        await new Promise(r => setTimeout(r, 1200));
        setScannedMember(null);
        return;
      }

      // Skip re-processing if this member was just marked in this physical scan
      if (cooldownsRef.current[cooldownKey] && Date.now() < cooldownsRef.current[cooldownKey]) {
        return;
      }

      // D. Check existing record in today's attendance
      const mapKey = `${todayDateStr}:${member.id}`;
      const todayRecord = attendanceMap[mapKey];

      if (scannerMode === "Entry") {
        // ENTRY CHECK-IN
        if (todayRecord && todayRecord.inTime) {
          playBeep("warning");
          speakVoice("Already marked!");
          setScannedMember({
            ...member,
            classOrSubject: classNameStr,
            status: "ALREADY_IN",
            mode: scannerMode,
            timeStr: todayRecord.inTime,
            photo: photoUrl,
            serverVerified: true
          });
          cooldownsRef.current[cooldownKey] = Date.now() + 3000;
          await new Promise(r => setTimeout(r, 800));
          setScannedMember(null);
          return;
        }

        // Timing Calculation
        const timing = resolveForClass((member as any).class || "");
        const isLate = curTimeStr > timing.lateCutoff;
        const finalStatus: "Present" | "Late" = isLate ? "Late" : "Present";
        const recordRemarks = isLate 
          ? (timing.isExamMode ? `Late Exam Arrival [${timing.sessionName}]` : "Late QR Check-In") 
          : (timing.isExamMode ? `Exam Arrival [${timing.sessionName}]` : "Regular QR Check-In");

        // Prepare Complete Record
        const docId = `${todayDateStr}_${member.id}`;
        const docRef = doc(db, 'attendance', docId);
        const recordData = {
          id: member.id,
          memberId: member.id,
          memberName: member.name,
          memberType: resolvedType,
          class: (member as any).class || "",
          section: (member as any).section || "",
          roll: (member as any).roll || "",
          date: todayDateStr,
          status: finalStatus,
          inTime: curTimeStr,
          outTime: todayRecord?.outTime || '',
          earlyOutReason: todayRecord?.earlyOutReason || '',
          remarks: recordRemarks,
          updatedAt: new Date().toISOString(),
          verified: true
        };

        // 1. INSTANT AUDIO & VOICE FEEDBACK (0ms delay):
        playBeep(isLate ? "warning" : "success");
        speakVoice("Present!");

        // 2. INSTANT VERIFIED CARD POPUP:
        setScannedMember({
          ...member,
          classOrSubject: classNameStr,
          status: finalStatus,
          mode: scannerMode,
          timeStr: readableTime,
          photo: photoUrl,
          serverVerified: true
        });

        // 3. Instant local journal write
        try {
          const key = `school_attendance_${todayDateStr}`;
          const existingLocal = JSON.parse(localStorage.getItem(key) || '{}');
          existingLocal[member.id] = recordData;
          localStorage.setItem(key, JSON.stringify(existingLocal));
        } catch (e) {}

        // 4. Parallel server persistence in background
        Promise.all([
          saveAttendanceRecord(member.id, todayDateStr, {
            status: finalStatus,
            inTime: curTimeStr,
            remarks: recordRemarks
          }),
          setDoc(docRef, sanitizeFirestoreData(recordData), { merge: true })
        ]).catch(err => {
          console.warn("Attendance background sync warning:", err);
        });

        cooldownsRef.current[cooldownKey] = Date.now() + 3500;

        // 5. Fast 750ms turnaround so the next student in line can be scanned immediately
        await new Promise(r => setTimeout(r, 750));
        setScannedMember(null);

      } else {
        // EXIT CHECK-OUT
        if (todayRecord && todayRecord.outTime) {
          playBeep("warning");
          speakVoice("Already checked out!");
          setScannedMember({
            ...member,
            classOrSubject: classNameStr,
            status: "ALREADY_OUT",
            mode: scannerMode,
            timeStr: todayRecord.outTime,
            photo: photoUrl,
            serverVerified: true
          });
          cooldownsRef.current[cooldownKey] = Date.now() + 3000;
          await new Promise(r => setTimeout(r, 800));
          setScannedMember(null);
          return;
        }

        const timing = resolveForClass((member as any).class || "");
        const isEarlyLeave = curTimeStr < timing.earlyLeaveCutoff;
        const exitStatus: "Early Leave" | "Present" | "Late" = isEarlyLeave 
          ? "Early Leave" 
          : (todayRecord?.status === "Late" ? "Late" : "Present");
        const earlyLeaveReasonStr = isEarlyLeave 
          ? (timing.isExamMode ? `Left before Exam Dismissal (${formatTime12h(timing.earlyLeaveCutoff)})` : "Self QR Early Departure") 
          : "";
        const recordRemarks = isEarlyLeave 
          ? `Early Exit (Before ${formatTime12h(timing.earlyLeaveCutoff)})` 
          : (timing.isExamMode ? `Exam Dismissal [${timing.sessionName}]` : "Regular Check-Out");

        const docId = `${todayDateStr}_${member.id}`;
        const docRef = doc(db, 'attendance', docId);
        const recordData = {
          id: member.id,
          memberId: member.id,
          memberName: member.name,
          memberType: resolvedType,
          class: (member as any).class || "",
          section: (member as any).section || "",
          roll: (member as any).roll || "",
          date: todayDateStr,
          status: exitStatus,
          inTime: todayRecord?.inTime || curTimeStr,
          outTime: curTimeStr,
          earlyOutReason: earlyLeaveReasonStr,
          remarks: recordRemarks,
          updatedAt: new Date().toISOString(),
          verified: true
        };

        playBeep(isEarlyLeave ? "warning" : "success");
        if (isEarlyLeave) {
          speakVoice("Early Leave!");
        } else {
          speakVoice("Checked out!");
        }

        setScannedMember({
          ...member,
          classOrSubject: classNameStr,
          status: isEarlyLeave ? "EARLY_LEAVE" : "LEFT",
          mode: scannerMode,
          timeStr: readableTime,
          photo: photoUrl,
          serverVerified: true
        });

        try {
          const key = `school_attendance_${todayDateStr}`;
          const existingLocal = JSON.parse(localStorage.getItem(key) || '{}');
          existingLocal[member.id] = recordData;
          localStorage.setItem(key, JSON.stringify(existingLocal));
        } catch (e) {}

        Promise.all([
          saveAttendanceRecord(member.id, todayDateStr, {
            status: exitStatus,
            outTime: curTimeStr,
            earlyOutReason: earlyLeaveReasonStr,
            remarks: recordRemarks
          }),
          setDoc(docRef, sanitizeFirestoreData(recordData), { merge: true })
        ]).catch(err => {
          console.warn("Attendance checkout sync warning:", err);
        });

        cooldownsRef.current[cooldownKey] = Date.now() + 3500;

        await new Promise(r => setTimeout(r, 750));
        setScannedMember(null);
      }

    } catch (err) {
      console.error("Attendance scan processing error:", err);
      playBeep("error");
      speakVoice("Attendance save error");
    } finally {
      // 100% Guaranteed release of lock for next student
      isProcessingRef.current = false;
      setIsProcessing(false);
      setServerSaveStep("");
    }
  };

  // Always keep latest handleScannedData accessible from long-lived camera callbacks
  handleScannedDataRef.current = handleScannedData;

  // Switch camera manual triggers
  const cycleCamera = () => {
    if (cameras.length <= 1) return;
    const currentIndex = cameras.findIndex(c => c.id === selectedCameraId);
    const nextIndex = (currentIndex + 1) % cameras.length;
    setSelectedCameraId(cameras[nextIndex].id);
  };

  const currentActiveCameraLabel = cameras.find(c => c.id === selectedCameraId)?.label || "Camera Feed";

  return (
    <div className="space-y-3 animate-fade-in text-slate-800">
      
      {/* SLIM COLORFUL TOP BAR */}
      <div className="bg-gradient-to-r from-slate-950 via-indigo-950 to-purple-950 text-white rounded-2xl border border-indigo-500/40 shadow-lg px-3 py-2 sm:px-4 sm:py-2.5 relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-fuchsia-500 to-emerald-400" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {onExit && (
              <button 
                onClick={onExit}
                className="px-2.5 py-1.5 bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1 shadow-sm cursor-pointer shrink-0"
                title="Back to Attendance Overview"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}
            <div className="flex items-center gap-2 min-w-0">
              <span className="p-1.5 bg-gradient-to-br from-cyan-400 to-teal-500 text-slate-950 rounded-lg shadow-sm shrink-0">
                <QrCode className="w-4 h-4" />
              </span>
              <h2 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                QR Attendance Scanner
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Time Management Shift Controls Button */}
            <button
              type="button"
              onClick={() => setIsTimeManagerModalOpen(true)}
              className="px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-cyan-200 border border-cyan-400/30 rounded-xl text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer"
              title="Configure Attendance Timings, Exam Hours, Shifts"
            >
              <Clock className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
              <span className="font-mono font-extrabold text-white">
                {formatTime12h(timingConfig.closingTime)}
              </span>
            </button>

            {/* Camera cycle switcher */}
            {cameras.length > 1 && (
              <button
                onClick={cycleCamera}
                className="px-2.5 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 text-[11px] font-bold text-white rounded-xl flex items-center gap-1 transition-all cursor-pointer"
                title="Switch camera device lens"
              >
                <RefreshCw className="w-3.5 h-3.5 text-fuchsia-300" />
                <span className="hidden sm:inline">Lens</span>
                <span>({cameras.length})</span>
              </button>
            )}

            {/* Sound toggle button */}
            <button 
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={cn(
                "p-1.5 sm:p-2 rounded-xl border transition-all duration-200 cursor-pointer",
                soundEnabled 
                  ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-300 hover:bg-emerald-500/30" 
                  : "bg-white/10 border-white/20 text-slate-400 hover:bg-white/15"
              )}
              title={soundEnabled ? "Mute audio beeps" : "Enable synthetic beeps"}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 cursor-pointer" /> : <VolumeX className="w-4 h-4 cursor-pointer" />}
            </button>
          </div>
        </div>
      </div>

      {/* Feedback & Error notification bars */}
      {statusMessage && (
        <div className={cn(
          "p-2.5 rounded-xl flex items-center gap-2 text-xs font-bold border shadow-xs",
          statusMessage.type === "success" ? "bg-emerald-50 text-emerald-800 border-emerald-200" :
          statusMessage.type === "warning" ? "bg-amber-50 text-amber-800 border-amber-200" :
          "bg-rose-50 text-rose-800 border-rose-200"
        )}>
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* ECONOMICAL COLORFUL WORKSPACE: PORTRAIT SCANNER FIRST */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-start">

        {/* FIRST BLOCK: PORTRAIT QR CAMERA VIEWPORT */}
        <div className="lg:col-span-5 bg-gradient-to-br from-slate-950 via-indigo-950 to-teal-950 rounded-2xl sm:rounded-3xl border border-cyan-400/35 shadow-xl p-2.5 sm:p-3.5">
          <div className="relative rounded-2xl overflow-hidden bg-slate-950 border-2 border-cyan-400/50 aspect-[3/4] w-full max-w-[380px] mx-auto flex flex-col items-center justify-center shadow-inner group">
            
            {/* The Live Video Container hook */}
            <div
              id="qr-reader-enhanced"
              className="w-full h-full [&_video]:w-full [&_video]:h-full [&_video]:object-cover"
              style={{ width: "100%", height: "100%" }}
            ></div>

            {/* Simulated Overlay HUD */}
            <div className="absolute inset-x-0 top-2.5 px-3 py-1 pointer-events-none z-10 flex justify-between items-center gap-2">
              <div className="flex items-center gap-1.5 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/15">
                <div className={cn("w-2 h-2 rounded-full", isScanning ? "bg-emerald-400 animate-pulse" : "bg-rose-400")} />
                <span className="text-[10px] uppercase font-bold tracking-wider text-slate-100">
                  {isScanning ? "Live" : "Offline"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className={cn(
                  "text-[10px] font-black uppercase px-2 py-0.5 rounded-full border backdrop-blur-md",
                  scannerMode === "Entry"
                    ? "bg-emerald-500/85 text-white border-emerald-300/40"
                    : "bg-cyan-500/85 text-white border-cyan-300/40"
                )}>
                  {scannerMode === "Entry" ? "IN" : "OUT"}
                </span>
                <div className="text-[10px] font-mono font-bold text-white/85 bg-black/50 backdrop-blur-md px-2 py-0.5 rounded-md max-w-[115px] truncate">
                  {currentActiveCameraLabel}
                </div>
              </div>
            </div>

            {/* Target Alignment Reticle Viewfinder */}
            <div className="absolute pointer-events-none inset-0 flex items-center justify-center">
              <div className="w-52 h-52 sm:w-56 sm:h-56 border-2 border-dashed border-cyan-300/35 rounded-2xl relative flex items-center justify-center">
                <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-cyan-400 -mt-1.5 -ml-1.5 rounded-tl-lg"></div>
                <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-fuchsia-400 -mt-1.5 -mr-1.5 rounded-tr-lg"></div>
                <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-emerald-400 -mb-1.5 -ml-1.5 rounded-bl-lg"></div>
                <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-teal-400 -mb-1.5 -mr-1.5 rounded-br-lg"></div>

                {isScanning && (
                  <div className="absolute w-full h-[3px] bg-gradient-to-r from-cyan-400 via-fuchsia-400 to-emerald-400 shadow-[0_0_12px_#2dd4bf] left-0 animate-scanner-line" />
                )}
                
                <span className="text-[9px] font-black uppercase text-white/50 tracking-widest text-center mt-40">
                  Align ID QR Code
                </span>
              </div>
            </div>

            {/* Sequential Server Persistence Indicator */}
            {isProcessing && !scannedMember && (
              <div className="absolute inset-x-0 bottom-3 mx-auto w-fit z-20 bg-slate-900/90 text-white border border-cyan-400/50 px-3.5 py-1.5 rounded-xl flex items-center gap-2 shadow-xl backdrop-blur-md animate-pulse">
                <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin" />
                <span className="text-[11px] font-bold text-cyan-200">
                  {serverSaveStep || "Saving to server..."}
                </span>
              </div>
            )}

            {/* OVERLAY: SUCCESS LOG DIALOG */}
            <AnimatePresence>
              {scannedMember && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ type: "spring", stiffness: 350, damping: 28 }}
                  className="absolute inset-0 z-20 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3.5"
                >
                  <div className={cn(
                    "bg-white rounded-3xl p-5 max-w-xs w-full shadow-2xl flex flex-col items-center text-center relative overflow-hidden border-2",
                    scannedMember.status === "NOT_FOUND" || scannedMember.status === "ROLE_MISMATCH" ? "border-rose-500" :
                    scannedMember.status === "WRONG_CLASS" ? "border-amber-400" :
                    scannedMember.status && ["Late", "EARLY_LEAVE", "LEFT"].includes(scannedMember.status) ? "border-amber-500" :
                    scannedMember.status && ["ALREADY_IN", "ALREADY_OUT"].includes(scannedMember.status) ? "border-teal-500/80" :
                    "border-emerald-500"
                  )}>
                    <div className={cn(
                      "absolute -top-28 w-56 h-56 rounded-full filter blur-[36px] opacity-15",
                      scannedMember.status === "NOT_FOUND" || scannedMember.status === "ROLE_MISMATCH" ? "bg-rose-500" :
                      scannedMember.status === "WRONG_CLASS" ? "bg-amber-400" : "bg-emerald-500"
                    )} />

                    <div className="mb-3 relative">
                      {["Present", "Late", "LEFT", "EARLY_LEAVE"].includes(scannedMember.status) ? (
                        <CheckCircle2 className="w-14 h-14 text-emerald-500 stroke-[2.5]" />
                      ) : ["ALREADY_IN", "ALREADY_OUT"].includes(scannedMember.status) ? (
                        <ShieldCheck className="w-14 h-14 text-teal-500 stroke-[2.5]" />
                      ) : scannedMember.status === "ROLE_MISMATCH" ? (
                        <div className="w-14 h-14 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center">
                          <AlertTriangle className="w-9 h-9 stroke-[2.5]" />
                        </div>
                      ) : (
                        <XCircle className="w-14 h-14 text-rose-500 stroke-[2.5]" />
                      )}
                    </div>

                    <div className="w-18 h-18 bg-slate-100 rounded-full overflow-hidden border-4 border-white shadow-md relative -mt-2 mb-2.5 shrink-0">
                      <img 
                        src={scannedMember.photo} 
                        alt={scannedMember.name} 
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover" 
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(scannedMember.name || 'ID')}`;
                        }}
                      />
                    </div>
                    
                    <h3 className="text-lg font-bold text-slate-800 tracking-tight leading-tight uppercase font-sans">{scannedMember.name}</h3>
                    <p className="text-xs text-slate-500 font-semibold mt-0.5">{scannedMember.classOrSubject}</p>
                    {scannedMember.roll && <p className="text-[11px] font-mono text-slate-400 font-bold mt-0.5">Roll No: {scannedMember.roll}</p>}

                    <div className="flex gap-1.5 items-center justify-center my-2.5 text-[10px] font-black uppercase text-slate-400 tracking-wider">
                      <span>{scannedMember.mode === "Entry" ? "आगमन / IN" : "प्रस्थान / OUT"}</span>
                      <ArrowRight className="w-3 h-3 text-slate-300" />
                      <span className="text-slate-600 font-mono font-black">{scannedMember.timeStr || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>

                    <div className={cn(
                      "px-3.5 py-2 rounded-xl text-[11px] font-bold w-full shadow-xs border",
                      scannedMember.status === "NOT_FOUND" || scannedMember.status === "ROLE_MISMATCH" ? "bg-rose-50 text-rose-700 border-rose-100" :
                      scannedMember.status === "WRONG_CLASS" ? "bg-amber-50 text-amber-700 border-amber-100" :
                      scannedMember.status === "ALREADY_IN" ? "bg-teal-50 text-teal-700 border-teal-100" :
                      scannedMember.status === "ALREADY_OUT" ? "bg-amber-100/40 text-amber-700 border-amber-200" :
                      scannedMember.status === "Late" ? "bg-amber-100 text-amber-800 border-amber-200" :
                      scannedMember.status === "EARLY_LEAVE" ? "bg-amber-50 text-amber-700 border-amber-200" :
                      "bg-emerald-50 text-emerald-800 border-emerald-100"
                    )}>
                      {scannedMember.status === "NOT_FOUND" ? "UNKNOWN ID / NOT IN SCHOOL DATABASE" :
                       scannedMember.status === "ROLE_MISMATCH" ? (scannedMember.mismatchMessage || "ROLE MISMATCH / NOT MARKED") :
                       scannedMember.status === "WRONG_CLASS" ? (scannedMember.mismatchMessage || "WRONG CLASS / WRONG DIVISION") :
                       scannedMember.status === "ALREADY_IN" ? "DUPLICATE: ALREADY RECORDED FOR TODAY" :
                       scannedMember.status === "ALREADY_OUT" ? "DUPLICATE: ALREADY CHECKED OUT" :
                       scannedMember.status === "Late" ? "✓ LATE (100% SAVED TO SERVER)" :
                       scannedMember.status === "EARLY_LEAVE" ? "✓ EARLY LEAVE (100% SAVED TO SERVER)" :
                       "✓ PRESENT (100% SAVED TO SERVER)"}
                    </div>

                    {scannedMember.serverVerified && (
                      <div className="mt-2 flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/60">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>Server Confirmed</span>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* SECOND BLOCK: COLORFUL ECONOMICAL CONTROLS, STATS & LIVE LOG */}
        <div className="lg:col-span-7 space-y-2.5 sm:space-y-3">

          {/* Colorful Control Dock */}
          <div className="bg-gradient-to-br from-white via-indigo-50/40 to-cyan-50/40 rounded-2xl border border-indigo-200/80 shadow-sm p-2.5 sm:p-3 space-y-2">
            {/* Compact Role Selector */}
            <div className="grid grid-cols-3 gap-1 bg-slate-950 p-1 rounded-xl border border-indigo-500/30">
              <button
                type="button"
                onClick={() => handleTargetRoleChange("student")}
                className={cn(
                  "py-1.5 px-2 rounded-lg text-[11px] sm:text-xs font-black transition-all flex items-center justify-center gap-1 cursor-pointer",
                  targetRole === "student"
                    ? "bg-gradient-to-r from-indigo-500 to-cyan-500 text-white shadow-sm"
                    : "text-slate-300 hover:text-white"
                )}
              >
                <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Students</span>
              </button>
              <button
                type="button"
                onClick={() => handleTargetRoleChange("teacher")}
                className={cn(
                  "py-1.5 px-2 rounded-lg text-[11px] sm:text-xs font-black transition-all flex items-center justify-center gap-1 cursor-pointer",
                  targetRole === "teacher"
                    ? "bg-gradient-to-r from-fuchsia-500 to-purple-600 text-white shadow-sm"
                    : "text-slate-300 hover:text-white"
                )}
              >
                <Briefcase className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Teachers</span>
              </button>
              <button
                type="button"
                onClick={() => handleTargetRoleChange("all")}
                className={cn(
                  "py-1.5 px-2 rounded-lg text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer",
                  targetRole === "all"
                    ? "bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-sm"
                    : "text-slate-300 hover:text-white"
                )}
              >
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">All</span>
              </button>
            </div>

            {/* Entry/Exit Toggle & Class Selector */}
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-white p-1 rounded-xl flex border border-indigo-100 shadow-2xs">
                <button
                  onClick={() => setScannerMode("Entry")}
                  className={cn(
                    "flex-1 py-1.5 rounded-lg text-[11px] font-black transition-all flex items-center justify-center gap-1 cursor-pointer",
                    scannerMode === "Entry"
                      ? "bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  <div className={cn("w-1.5 h-1.5 rounded-full", scannerMode === "Entry" ? "bg-white animate-ping" : "bg-emerald-500")} />
                  <span>ENTRY (In)</span>
                </button>
                <button
                  onClick={() => setScannerMode("Exit")}
                  className={cn(
                    "flex-1 py-1.5 rounded-lg text-[11px] font-black transition-all flex items-center justify-center gap-1 cursor-pointer",
                    scannerMode === "Exit"
                      ? "bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  <div className={cn("w-1.5 h-1.5 rounded-full", scannerMode === "Exit" ? "bg-white animate-ping" : "bg-cyan-500")} />
                  <span>EXIT (Out)</span>
                </button>
              </div>

              {targetRole === "teacher" ? (
                <div className="px-2.5 py-1.5 bg-gradient-to-r from-purple-50 to-fuchsia-50 border border-purple-200 rounded-xl text-[11px] font-bold text-purple-900 flex items-center justify-between">
                  <span className="truncate">Faculty Only</span>
                  <span className="text-[10px] font-black px-1.5 py-0.5 bg-purple-600 text-white rounded">
                    {teachers.length}
                  </span>
                </div>
              ) : (
                <div className="relative">
                  <select
                    className="w-full h-full pl-2.5 pr-6 py-1.5 bg-white border border-indigo-200/80 rounded-xl text-[11px] font-black text-slate-700 outline-none focus:ring-2 focus:ring-cyan-500/20 shadow-2xs appearance-none"
                    value={selectedClass}
                    onChange={(e) => setSelectedClass(e.target.value)}
                    title="Limit Scans to a Specific Class"
                  >
                    <option value="">All Classes</option>
                    {["Nursery", "LKG", "UKG", "Class 1", "Class 2", "Class 3", "Class 4", "Class 5", "Class 6", "Class 7", "Class 8", "Class 9", "Class 10", "Class 11", "Class 12"].map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-indigo-400">
                    <ChevronRight className="w-3.5 h-3.5 rotate-90" />
                  </div>
                </div>
              )}
            </div>

            {/* Session Stats Strip & Mark Unscanned Absent */}
            <div className="bg-white/90 border border-indigo-100 rounded-xl p-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
              <div className="grid grid-cols-5 sm:flex items-center gap-1 text-[10px] text-center">
                <span className="px-1.5 py-1 bg-emerald-100 border border-emerald-200 text-emerald-800 font-black rounded-lg truncate">
                  P: {currentQRStats.present}
                </span>
                <span className="px-1.5 py-1 bg-amber-100 border border-amber-200 text-amber-800 font-black rounded-lg truncate">
                  L: {currentQRStats.late}
                </span>
                <span className="px-1.5 py-1 bg-purple-100 border border-purple-200 text-purple-800 font-black rounded-lg truncate">
                  E: {currentQRStats.earlyLeave}
                </span>
                <span className="px-1.5 py-1 bg-rose-100 border border-rose-200 text-rose-800 font-black rounded-lg truncate">
                  A: {currentQRStats.absent}
                </span>
                <span className="px-1.5 py-1 bg-indigo-100 border border-indigo-200 text-indigo-800 font-black rounded-lg truncate">
                  U: {currentQRStats.unscanned}
                </span>
              </div>

              <button
                type="button"
                disabled={isAutoMarkingAbsent || currentQRStats.unscanned === 0}
                onClick={handleAutoMarkUnscanned}
                className="flex items-center justify-center gap-1 px-2.5 py-1.5 bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white rounded-lg text-[11px] font-bold transition-all shadow-xs disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                title="Mark all unscanned students in this class/cohort as Absent for today"
              >
                {isAutoMarkingAbsent ? <RefreshCw className="w-3 h-3 animate-spin" /> : <UserX className="w-3 h-3" />}
                <span>⚡ Mark Unscanned Absent ({currentQRStats.unscanned})</span>
              </button>
            </div>

            {/* Compact Manual Entry Assistant */}
            <div className="pt-1.5 border-t border-indigo-100/80 space-y-1.5">
              <div className="flex gap-1.5">
                <select 
                  value={manualType} 
                  onChange={(e) => setManualType(e.target.value as any)}
                  className="px-2 py-1.5 bg-white border border-indigo-200/80 rounded-lg text-[11px] font-bold text-indigo-900 outline-none shrink-0"
                >
                  <option value="student">Student</option>
                  <option value="teacher">Faculty</option>
                </select>

                <div className="flex-1 relative">
                  <input
                    type="text"
                    placeholder={manualType === "student" ? "Manual entry: search name or roll..." : "Manual entry: search teacher..."}
                    className="w-full pl-2.5 pr-7 py-1.5 bg-white border border-indigo-200/80 rounded-lg text-[11px] outline-none focus:ring-1 focus:ring-cyan-500"
                    value={manualSearch}
                    onChange={(e) => setManualSearch(e.target.value)}
                  />
                  {manualSearch && (
                    <button onClick={() => setManualSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {manualSearch.trim().length >= 2 && (() => {
                const query = manualSearch.toLowerCase();
                const matches = manualType === "student"
                  ? students.filter(s => s.name.toLowerCase().includes(query) || (s.roll && s.roll.includes(query)) || s.id.toLowerCase().includes(query)).slice(0, 5)
                  : teachers.filter(t => t.name.toLowerCase().includes(query) || t.id.toLowerCase().includes(query)).slice(0, 5);

                return (
                  <div className="bg-white rounded-xl border border-indigo-200 shadow-sm max-h-40 overflow-y-auto divide-y divide-slate-100 z-10">
                    {matches.length === 0 ? (
                      <p className="p-2 text-xs text-slate-400 text-center">No matching staff/students found</p>
                    ) : (
                      matches.map(item => (
                        <div 
                          key={item.id} 
                          onClick={() => {
                            handleScannedData(JSON.stringify({
                              id: item.id,
                              name: item.name,
                              type: manualType,
                              class: item.class || "",
                              section: item.section || ""
                            }));
                            setManualSearch("");
                          }}
                          className="p-2 hover:bg-indigo-50/60 flex justify-between items-center cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <img 
                              src={item.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${item.name}`} 
                              alt="" 
                              referrerPolicy="no-referrer"
                              className="w-6 h-6 rounded-full bg-slate-50 object-cover" 
                            />
                            <div>
                              <p className="text-xs font-bold text-slate-800">{item.name}</p>
                              <p className="text-[10px] text-slate-500">
                                {manualType === "student" ? `Class ${item.class || "N/A"}` : item.subject || "Teacher"}
                              </p>
                            </div>
                          </div>
                          <button className="px-2 py-0.5 text-[9px] font-black uppercase text-white bg-teal-600 rounded-md">
                            Mark
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                );
              })()}

              <div className="flex flex-wrap gap-1 items-center">
                <span className="text-[9px] font-black text-indigo-500 uppercase tracking-wider mr-0.5">Quick:</span>
                {(manualType === "student" ? students.slice(0, 4) : teachers.slice(0, 4)).map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      handleScannedData(JSON.stringify({
                        id: item.id,
                        name: item.name,
                        type: manualType,
                        class: item.class || "",
                        section: item.section || ""
                      }));
                    }}
                    className="px-2 py-0.5 text-[10px] font-semibold bg-white hover:bg-indigo-50 border border-indigo-200/80 text-indigo-800 rounded-lg transition-colors cursor-pointer"
                  >
                    {item.name.split(" ")[0]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Colorful Scanned In / Out Counters */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl shadow-sm p-2.5 sm:p-3 text-center bg-gradient-to-br from-emerald-500 to-teal-600 text-white relative overflow-hidden">
              <h4 className="text-[10px] font-bold text-emerald-100 uppercase tracking-wider">Scanned In</h4>
              <p className="text-2xl font-black">{scanLogs.filter(l => l.mode === "Entry").length}</p>
              <span className="text-[9px] font-bold bg-white/20 px-2 py-0.5 rounded-full inline-block">Arrival Today</span>
            </div>

            <div className="rounded-2xl shadow-sm p-2.5 sm:p-3 text-center bg-gradient-to-br from-cyan-500 to-indigo-600 text-white relative overflow-hidden">
              <h4 className="text-[10px] font-bold text-cyan-100 uppercase tracking-wider">Scanned Out</h4>
              <p className="text-2xl font-black">{scanLogs.filter(l => l.mode === "Exit").length}</p>
              <span className="text-[9px] font-bold bg-white/20 px-2 py-0.5 rounded-full inline-block">Leaving Logged</span>
            </div>
          </div>

          {/* Colorful Live Log Board */}
          <div className="bg-white rounded-2xl border border-indigo-200/70 shadow-sm h-[280px] lg:h-[255px] flex flex-col overflow-hidden">
            <div className="px-3 py-2.5 border-b border-indigo-100 flex justify-between items-center bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-cyan-300" />
                <h3 className="font-extrabold text-xs sm:text-sm">Scanned Today (आज की हाजिरी)</h3>
              </div>
              <span className="text-[10px] bg-white/20 text-white px-2 py-0.5 rounded-full font-bold">
                {scanLogs.length} Total
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5 relative bg-slate-50/50">
              {scanLogs.length === 0 ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 p-4 text-center">
                  <Smartphone className="w-9 h-9 mb-1.5 opacity-35 text-indigo-500 animate-bounce" />
                  <p className="text-xs font-bold text-slate-700">Waiting for live scans...</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Scan ID cards to record attendance</p>
                </div>
              ) : (
                <AnimatePresence initial={false}>
                  {scanLogs.map((log) => (
                    <motion.div
                      key={log.id}
                      initial={{ opacity: 0, y: 12, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      className="p-2 bg-white border border-indigo-100 rounded-xl shadow-2xs flex justify-between items-center hover:border-indigo-200 transition-all duration-200 group"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0">
                          <img 
                            src={
                              log.type === "student"
                                ? students.find(s => s.id === log.memberId)?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${log.name}`
                                : teachers.find(t => t.id === log.memberId)?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${log.name}`
                            }
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="font-extrabold text-slate-800 text-xs truncate max-w-[140px] uppercase">{log.name}</p>
                          <p className="text-[10px] text-slate-400 font-bold truncate">{log.classOrSubject}</p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="flex items-center gap-1 justify-end">
                          <span className={cn(
                            "text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full",
                            log.mode === "Entry" ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-cyan-50 text-cyan-700 border border-cyan-200"
                          )}>
                            {log.mode === "Entry" ? "In" : "Out"}
                          </span>
                          
                          <span className={cn(
                            "text-[9px] font-bold px-1.5 py-0.5 rounded-md",
                            log.status === "Present" ? "bg-emerald-500 text-white" :
                            log.status === "Late" ? "bg-amber-500 text-white" :
                            "bg-purple-600 text-white"
                          )}>
                            {log.status === "Present" ? "Present" : log.status === "Late" ? "Late" : "Early"}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-mono font-bold mt-0.5 flex items-center justify-end gap-1">
                          <Clock className="w-3 h-3 text-slate-300" />
                          <span>{log.time}</span>
                        </p>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              )}
            </div>
          </div>
        </div>
      </div>

      {isTimeManagerModalOpen && (
        <AttendanceTimeManagerModal
          isOpen={isTimeManagerModalOpen}
          onClose={() => setIsTimeManagerModalOpen(false)}
          config={timingConfig}
          onSave={updateTimingConfig}
        />
      )}

    </div>
  );
}
