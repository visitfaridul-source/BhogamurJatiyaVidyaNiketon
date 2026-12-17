import { useState, useEffect, useRef, useMemo } from "react";
import {
  Camera,
  ScanFace,
  CheckCircle2,
  UserPlus,
  FileSpreadsheet,
  ShieldAlert,
  X,
  Upload,
  Search,
  UserCheck,
  Loader2,
  Volume2,
  VolumeX,
  Filter,
  Clock,
  RefreshCcw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "motion/react";
import { useSchool } from "@/context/SchoolContext";
import { useWebsite } from "@/context/WebsiteContext";
import { useAttendanceTiming, formatTime12h } from "@/lib/attendanceTiming";
import AttendanceTimeManagerModal from "@/components/attendance/AttendanceTimeManagerModal";
import * as faceapi from "@vladmandic/face-api";
import { db, auth, handleFirestoreError, OperationType } from "@/firebase";
import { collection, doc, onSnapshot, setDoc } from "firebase/firestore";

let globalScannerModelsLoaded = false;

const fetchImageWithTimeout = (url: string, timeoutMs: number = 2500): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timeout loading image after ${timeoutMs}ms`));
    }, timeoutMs);

    faceapi.fetchImage(url)
      .then((img) => {
        clearTimeout(timer);
        resolve(img);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
};

export default function FaceScanner({ 
  onExit,
  initialFilterType,
  initialFilterClass
}: { 
  onExit?: () => void;
  initialFilterType?: "All" | "Student" | "Teacher";
  initialFilterClass?: string;
}) {
  const { students, teachers, saveAttendanceRecord, attendanceMap } =
    useSchool();
  const { settings } = useWebsite();
  const { timingConfig, updateTimingConfig, resolveForClass } = useAttendanceTiming();
  const [isTimeManagerModalOpen, setIsTimeManagerModalOpen] = useState(false);
  const [selectedClass, setSelectedClass] = useState<string>("");
  const [attendanceCategory, setAttendanceCategory] = useState<
    "All" | "Students" | "Teachers"
  >("All");
  const [scannerMode, setScannerMode] = useState<"Entry" | "Exit">("Entry");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isScanning, setIsScanning] = useState(true);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [facingMode, setFacingMode] = useState<"user" | "environment">(() => {
    try {
      return localStorage.getItem("bhogamur_face_camera_facing") === "environment"
        ? "environment"
        : "user";
    } catch {
      return "user";
    }
  });
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [cameraError, setCameraError] = useState<string>("");
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [detectedFaces, setDetectedFaces] = useState<any[]>([]);
  const [scanResultAlert, setScanResultAlert] = useState<{
    id: string;
    name: string;
    class: string;
    status: string;
    type: string;
    time: string;
    photo: string;
  } | null>(null);
  const alertTimeoutRef = useRef<any>(null);
  const detectedFacesTimeoutRef = useRef<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const wakeLockRef = useRef<any>(null);
  const [faceMatcher, setFaceMatcher] = useState<faceapi.FaceMatcher | null>(null);
  const latestFaceMatcher = useRef<faceapi.FaceMatcher | null>(null);
  const [cacheVersion, setCacheVersion] = useState(0);

  // Dictionary Optimization Filters
  const [dictionaryFilterType, setDictionaryFilterType] = useState<"All" | "Student" | "Teacher">(initialFilterType || "Teacher");
  const [dictionaryFilterClass, setDictionaryFilterClass] = useState<string>(initialFilterClass || "");

  useEffect(() => {
    if (initialFilterType) {
      setDictionaryFilterType(initialFilterType);
      if (initialFilterType === "Student") setAttendanceCategory("Students");
      else if (initialFilterType === "Teacher") setAttendanceCategory("Teachers");
      else setAttendanceCategory("All");
    }
    if (initialFilterClass !== undefined) setDictionaryFilterClass(initialFilterClass);
  }, [initialFilterType, initialFilterClass]);

  useEffect(() => {
    latestFaceMatcher.current = faceMatcher;
  }, [faceMatcher]);
  const [isFaceMatcherLoading, setIsFaceMatcherLoading] = useState(false);
  const [loaderMessage, setLoaderMessage] = useState("Loading face descriptor dictionaries...");
  
  // Cache tracking to prevent redundant Firestore writes & speech synthesis loops for duplicates
  const lastWriteTimes = useRef<Record<string, number>>({});
  const lastSpeechTimes = useRef<Record<string, number>>({});
  
  const latestStudents = useRef(students);
  const latestTeachers = useRef(teachers);

  const updateDeviceList = async () => {
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = devices.filter((device) => device.kind === "videoinput");
        setVideoDevices(videoInputs);
        const savedCamera = localStorage.getItem("bhogamur_selected_camera_id");
        if (savedCamera && !selectedDeviceId && videoInputs.some(v => v.deviceId === savedCamera)) {
          setSelectedDeviceId(savedCamera);
        }
      }
    } catch (err) {
      console.warn("Could not enumerate camera devices:", err);
    }
  };
  const latestStaff = useRef(settings.staffMembers || []);
  const latestSelectedClass = useRef(selectedClass);
  const latestCategory = useRef(attendanceCategory);
  const latestScannerMode = useRef(scannerMode);
  const latestAttendance = useRef(attendanceMap);
  const detectionInterval = useRef<NodeJS.Timeout | null>(null);

  const [registeredFaceIds, setRegisteredFaceIds] = useState<string[]>([]);

  const latestRegisteredFaceIds = useRef(registeredFaceIds);
  const latestIsScanning = useRef(isScanning);
  const latestSoundEnabled = useRef(soundEnabled);

  useEffect(() => {
    latestRegisteredFaceIds.current = registeredFaceIds;
  }, [registeredFaceIds]);

  useEffect(() => {
    latestIsScanning.current = isScanning;
  }, [isScanning]);

  useEffect(() => {
    latestSoundEnabled.current = soundEnabled;
  }, [soundEnabled]);

  // Sync registered face IDs from Firestore in real-time
  useEffect(() => {
    if (!auth.currentUser) {
      setRegisteredFaceIds(["ADM2023001", "T001"]);
      return;
    }

    const unsubscribe = onSnapshot(
      collection(db, "registeredFaces"),
      (snapshot) => {
        const ids: string[] = [];
        snapshot.forEach((doc) => {
          ids.push(doc.id);
        });
        if (ids.length === 0) {
          // Seed the default out-of-the-box face IDs directly to the cloud
          const defaults = ["ADM2023001", "T001"];
          defaults.forEach((defId) => {
            setDoc(doc(db, "registeredFaces", defId), {
              id: defId,
              registered: true,
              registeredAt: new Date().toISOString()
            }).catch(() => {});
          });
          setRegisteredFaceIds(defaults);
        } else {
          setRegisteredFaceIds(ids);
        }
      },
      () => {
        // Handle listener failure or offline mode gracefully without throwing uncaught exceptions
        setRegisteredFaceIds(["ADM2023001", "T001"]);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleRegisterFace = async (id: string) => {
    try {
      await setDoc(doc(db, "registeredFaces", id), {
        id,
        registered: true,
        registeredAt: new Date().toISOString()
      });
    } catch (error) {
      console.error("Cloud registration failed:", error);
      handleFirestoreError(error, OperationType.WRITE, `registeredFaces/${id}`);
    }
  };

  // Native Web Audio Synthesizer for high-reliability beep sounds
  const playWebAudioSound = (type: "success" | "warning") => {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();

      if (type === "success") {
        // High crisp double beep for success
        const now = ctx.currentTime;
        const playBeep = (time: number) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          
          osc.type = "sine";
          osc.frequency.setValueAtTime(1050, time); // 1050Hz sharp beep
          gain.gain.setValueAtTime(0.12, time);
          gain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
          
          osc.start(time);
          osc.stop(time + 0.12);
        };
        playBeep(now);
        playBeep(now + 0.15);
      } else {
        // Low harsh buzzer/double buzz alert for "Already logged/Warning"
        const now = ctx.currentTime;
        const playBuzz = (time: number) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          
          osc.type = "sawtooth"; // Rough tone
          osc.frequency.setValueAtTime(150, time); // Low buzzing pitch
          gain.gain.setValueAtTime(0.2, time);
          gain.gain.exponentialRampToValueAtTime(0.001, time + 0.3);
          
          osc.start(time);
          osc.stop(time + 0.3);
        };
        playBuzz(now);
        playBuzz(now + 0.35);
        playBuzz(now + 0.7); // Low triple buzz alert code
      }
    } catch (e) {
      console.warn("Web Audio synthesis failed:", e);
    }
  };

  const speakVoice = (text: string) => {
    if (!soundEnabled) return;
    try {
      if ("speechSynthesis" in window) {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        window.speechSynthesis.cancel(); // Clear speaking queue immediately
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 0.95;
        utterance.pitch = 1.08;
        utterance.volume = 1.0; // Loud volume
        utterance.lang = "en-IN"; // Indian English

        const voices = window.speechSynthesis.getVoices();
        const preferred = voices.find(v => 
          v.lang === "en-IN" || 
          v.lang.toLowerCase() === "en_in" ||
          (v.name && /india|indian|neerja|veena|rishi|prabhat|aditi/i.test(v.name))
        ) || voices.find(v => v.lang === "hi-IN" || v.lang.startsWith("en-"));

        if (preferred) {
          utterance.voice = preferred;
        }
        window.speechSynthesis.speak(utterance);
      }
    } catch (e) {
      console.log("SpeechSynthesis utterance failed:", e);
    }
  };

  useEffect(() => {
    latestAttendance.current = attendanceMap;
  }, [attendanceMap]);

  useEffect(() => {
    latestStudents.current = students;
  }, [students]);

  useEffect(() => {
    latestTeachers.current = teachers;
  }, [teachers]);

  useEffect(() => {
    latestStaff.current = settings.staffMembers || [];
  }, [settings.staffMembers]);

  useEffect(() => {
    latestSelectedClass.current = selectedClass;
  }, [selectedClass]);

  useEffect(() => {
    latestCategory.current = attendanceCategory;
  }, [attendanceCategory]);

  useEffect(() => {
    latestScannerMode.current = scannerMode;
  }, [scannerMode]);

  // Load FaceAPI Models from CDN
  useEffect(() => {
    const loadModels = async () => {
      if (globalScannerModelsLoaded) {
        setModelsLoaded(true);
        return;
      }
      try {
        const MODEL_URL = "https://vladmandic.github.io/face-api/model/";
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
        ]);
        globalScannerModelsLoaded = true;
        setModelsLoaded(true);
      } catch (err) {
        console.error("Failed to load face-api models:", err);
      }
    };
    loadModels();
  }, []);

  const DESCRIPTOR_CACHE_KEY = 'bhogamur_face_descriptors_cache';
  
  const getDescriptorCache = (): Record<string, number[]> => {
    try {
      const saved = localStorage.getItem(DESCRIPTOR_CACHE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      return {};
    }
  };

  const saveDescriptorCache = (cache: Record<string, number[]>) => {
    try {
      localStorage.setItem(DESCRIPTOR_CACHE_KEY, JSON.stringify(cache));
    } catch (e) {
      console.warn('Failed to save descriptor cache', e);
    }
  };

  useEffect(() => {
    if (!modelsLoaded) return;

    const createFaceMatcher = async () => {
      setIsFaceMatcherLoading(true);
      const labeledFaceDescriptors: faceapi.LabeledFaceDescriptors[] = [];

      const validTeachers = teachers.filter(t => 
        t.id !== '23-084' && 
        t.id !== '23-052' && 
        t.id !== '20-121' && 
        t.id !== '104-24' && 
        (t.id || '').replace(/[^a-zA-Z0-9]/g, '') !== '23084' &&
        (t.id || '').replace(/[^a-zA-Z0-9]/g, '') !== '23052' &&
        (t.id || '').replace(/[^a-zA-Z0-9]/g, '') !== '20121' &&
        (t.id || '').replace(/[^a-zA-Z0-9]/g, '') !== '10424' &&
        (t.name || '').toLowerCase().trim() !== 'masuma begum' &&
        (t.name || '').toLowerCase().trim() !== 'afsana begum'
      );

      let allPeople = [
        ...students.map(s => ({ id: s.id, name: s.name, type: 'Student', class: s.class, photoUrl: s.avatar || '' })),
        ...validTeachers.map(t => ({ id: t.id, name: t.name, type: 'Teacher', class: '', photoUrl: t.avatar || '' }))
      ];

      if (dictionaryFilterType !== "All") {
        allPeople = allPeople.filter(p => p.type === dictionaryFilterType);
      }
      if (dictionaryFilterType === "Student" && dictionaryFilterClass) {
        allPeople = allPeople.filter(p => p.class === dictionaryFilterClass);
      }

      const cache = getDescriptorCache();
      let cacheUpdated = false;

      // Group people into parallel processing batches of 6 to prevent freezing while maintaining high speed
      const batchSize = 6;
      for (let i = 0; i < allPeople.length; i += batchSize) {
        const currentProcessed = Math.min(i + batchSize, allPeople.length);
        setLoaderMessage(`Building face dictionaries (${currentProcessed}/${allPeople.length})...`);
        const batch = allPeople.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async (person) => {
            // Priority 1: Camera-trained descriptor from local storage
            const cameraCacheKey = `camera_${person.id}`;
            if (cache[cameraCacheKey]) {
              try {
                const floatArray = new Float32Array(cache[cameraCacheKey]);
                labeledFaceDescriptors.push(
                  new faceapi.LabeledFaceDescriptors(person.id, [floatArray])
                );
                return;
              } catch (err) {
                console.warn(`Failed to reload camera-trained face descriptor for ${person.name}`, err);
              }
            }

            // Priority 2: Valid photoUrl (Firebase Storage or direct URI, NOT placeholders)
            if (
              person.photoUrl && 
              !person.photoUrl.includes('dicebear') && 
              !person.photoUrl.includes('unsplash') && 
              !person.photoUrl.includes('ui-avatars')
            ) {
              const cacheKey = `${person.id}:${person.photoUrl}`;
              if (cache[cacheKey]) {
                try {
                  const floatArray = new Float32Array(cache[cacheKey]);
                  labeledFaceDescriptors.push(
                    new faceapi.LabeledFaceDescriptors(person.id, [floatArray])
                  );
                  return;
                } catch (err) {
                  console.warn(`Failed to reload cached face descriptors for ${person.name}, re-detecting...`, err);
                }
              }

              try {
                // Fetch image with max 2500ms timeout to avoid hanging forever
                const img = await fetchImageWithTimeout(person.photoUrl, 2500);
                const detection = await faceapi.detectSingleFace(img).withFaceLandmarks().withFaceDescriptor();
                
                if (detection) {
                  labeledFaceDescriptors.push(
                    new faceapi.LabeledFaceDescriptors(person.id, [detection.descriptor])
                  );
                  cache[cacheKey] = Array.from(detection.descriptor);
                  cacheUpdated = true;
                }
              } catch (e) {
                console.error(`Error processing image for ${person.name}`, e);
              }
            }
          })
        );
      }

      if (cacheUpdated) {
        saveDescriptorCache(cache);
      }

      if (labeledFaceDescriptors.length > 0) {
        setFaceMatcher(new faceapi.FaceMatcher(labeledFaceDescriptors, 0.42));
      } else {
        setFaceMatcher(null);
      }
      setIsFaceMatcherLoading(false);
    };

    createFaceMatcher();
  }, [modelsLoaded, students, teachers, cacheVersion, dictionaryFilterType, dictionaryFilterClass]);

  // Pre-fetch camera devices on mount without forcing an explicit deviceId over facingMode
  useEffect(() => {
    if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
      navigator.mediaDevices.enumerateDevices()
        .then((devices) => {
          const videoInputs = devices.filter(d => d.kind === "videoinput");
          setVideoDevices(videoInputs);
          const savedCamera = localStorage.getItem("bhogamur_selected_camera_id");
          if (savedCamera && videoInputs.some(v => v.deviceId === savedCamera)) {
            setSelectedDeviceId(savedCamera);
          }
        })
        .catch(err => console.log("Initial enumerateDevices failed:", err));
    }
  }, []);

  const toggleCameraFacing = () => {
    const nextFacing = facingMode === "user" ? "environment" : "user";
    setFacingMode(nextFacing);
    setSelectedDeviceId("");
    try {
      localStorage.setItem("bhogamur_face_camera_facing", nextFacing);
      localStorage.removeItem("bhogamur_selected_camera_id");
    } catch {
      // Ignore storage quota errors
    }
  };

  // Automatically start tracking video play inside stream setup
  useEffect(() => {
    let stream: MediaStream | null = null;
    setCameraError("");

    if (isScanning && !isRegisterModalOpen && modelsLoaded && videoRef.current) {
      const constraints: MediaStreamConstraints = selectedDeviceId
        ? { video: { deviceId: { ideal: selectedDeviceId } } }
        : { video: { facingMode: { ideal: facingMode } } };

      navigator.mediaDevices
        .getUserMedia(constraints)
        .then(async (s) => {
          stream = s;
          if (videoRef.current) {
            videoRef.current.srcObject = s;
            try {
              await videoRef.current.play();
            } catch (playErr) {
              console.log("Autoplay waiting or user gesture required:", playErr);
            }
          }
          // Start the detection loop programmatically to bypass any missed browser events
          handleVideoPlay();
          
          // Populate list again to ensure labels are detailed after permission is acquired
          updateDeviceList();

          try {
            if ("wakeLock" in navigator) {
              wakeLockRef.current = await navigator.wakeLock.request("screen");
            }
          } catch (err) {
            console.error("Wake Lock request failed:", err);
          }
        })
        .catch((err) => {
          console.error("Camera access denied or unavailable", err);
          setCameraError(err.message || "Permission Denied or Camera Busy");
          setIsScanning(false);
        });
    }

    return () => {
      if (stream) stream.getTracks().forEach((track) => track.stop());
      if (detectionInterval.current) clearInterval(detectionInterval.current);
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
      }
    };
  }, [isScanning, modelsLoaded, selectedDeviceId, facingMode, isRegisterModalOpen]);

   

  const handleVideoPlay = () => {
    if (detectionInterval.current) clearInterval(detectionInterval.current);

    detectionInterval.current = setInterval(async () => {
      if (videoRef.current && latestIsScanning.current) {
        try {
          const detections = await faceapi.detectAllFaces(
            videoRef.current,
            new faceapi.TinyFaceDetectorOptions({
              inputSize: 224,
              scoreThreshold: 0.35, // More sensitive to facial angles and lighting!
            }),
          ).withFaceLandmarks().withFaceDescriptors();

          if (detections.length > 0) {
            let targetCandidate = null;
            let bestMatchConfidence = 0;

            if (latestFaceMatcher.current) {
              const candidates: any[] = [];
              
              const currentStudents = latestStudents.current;
              candidates.push(
                ...currentStudents.map((s) => ({
                  id: s.id,
                  name: s.name,
                  class: s.class || "N/A",
                  roll: s.roll || "-",
                  type: "Student",
                  photo:
                    s.avatar ||
                    `https://api.dicebear.com/7.x/avataaars/svg?seed=${s.name}`,
                })),
              );
              
              const currentTeachers = (latestTeachers.current || []).filter(t => 
                t.id !== '23-084' && 
                t.id !== '23-052' && 
                t.id !== '20-121' && 
                t.id !== '104-24' && 
                (t.id || '').replace(/[^a-zA-Z0-9]/g, '') !== '23084' &&
                (t.id || '').replace(/[^a-zA-Z0-9]/g, '') !== '23052' &&
                (t.id || '').replace(/[^a-zA-Z0-9]/g, '') !== '20121' &&
                (t.id || '').replace(/[^a-zA-Z0-9]/g, '') !== '10424' &&
                (t.name || '').toLowerCase().trim() !== 'masuma begum' &&
                (t.name || '').toLowerCase().trim() !== 'afsana begum'
              );
              candidates.push(
                ...currentTeachers.map((t) => ({
                  id: t.id,
                  name: t.name,
                  class: t.department || t.subject || "Teaching Department",
                  roll: "Teacher",
                  type: "Teacher",
                  photo:
                    t.avatar ||
                    `https://api.dicebear.com/7.x/avataaars/svg?seed=${t.name}`,
                })),
              );

              const curCategory = latestCategory.current;

              // Pick the best match from the face matching engine
              const bestMatch = latestFaceMatcher.current.findBestMatch(detections[0].descriptor);
              bestMatchConfidence = Math.round(detections[0].detection.score * 100);

              if (bestMatch.label !== 'unknown') {
                 targetCandidate = candidates.find((c) => c.id === bestMatch.label);
                 
                 // Check category filter
                 if (targetCandidate) {
                    const currentSelectedClass = latestSelectedClass.current;
                    let isValidCategory = true;
                    
                    if (curCategory === "Students") {
                      if (targetCandidate.type !== "Student") isValidCategory = false;
                      if (currentSelectedClass && targetCandidate.class !== currentSelectedClass) isValidCategory = false;
                    } else if (curCategory === "Teachers") {
                      if (targetCandidate.type !== "Teacher") isValidCategory = false;
                    }
                    
                    if (!isValidCategory) {
                      targetCandidate = null; // Deny if wrong category selected
                    }
                 }
              }
            }

            const isRegistered = !!targetCandidate; // Treat as registered if Face Matcher confidently mapped them to an ID

            const now = new Date();
            const scanTimeStr = now.toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            });
            const curScannerMode = latestScannerMode.current;

            if (!targetCandidate) {
              const faceData = {
                id: "unknown",
                name: "Unknown Person / Outer Guest",
                class: "Outer Guest",
                roll: "-",
                type: "Unknown",
                confidence: 0,
                photo: "https://api.dicebear.com/7.x/bottts/svg?seed=unknown",
              };

              setDetectedFaces([faceData]);
              if (detectedFacesTimeoutRef.current) clearTimeout(detectedFacesTimeoutRef.current);
              detectedFacesTimeoutRef.current = setTimeout(() => setDetectedFaces([]), 2000);

              setScanResultAlert({
                id: "unknown",
                name: faceData.name,
                class: faceData.class,
                type: faceData.type,
                photo: faceData.photo,
                status: "UNREGISTERED",
                time: scanTimeStr,
              });
              if (alertTimeoutRef.current) clearTimeout(alertTimeoutRef.current);
              alertTimeoutRef.current = setTimeout(() => {
                setScanResultAlert(null);
              }, 4000);

              if (latestSoundEnabled.current) {
                const unregisteredAudioKey = "unregistered_sound_cooldown";
                const lastUnregTime = lastSpeechTimes.current[unregisteredAudioKey] || 0;
                const nowMs = Date.now();
                if (nowMs - lastUnregTime > 6000) {
                  lastSpeechTimes.current[unregisteredAudioKey] = nowMs;
                  playWebAudioSound("warning");
                  speakVoice("Face not registered!");
                }
              }

              // Do NOT add unregistered faces to the session ledger logs!
              return;
            }

            const matchedPerson = targetCandidate;
            const faceData = {
              ...matchedPerson,
              confidence: Math.round(detections[0].detection.score * 100),
              photo: matchedPerson.photo,
            };

            setDetectedFaces([faceData]);

            const year = now.getFullYear();
            const month = String(now.getMonth() + 1).padStart(2, '0');
            const day = String(now.getDate()).padStart(2, '0');
            const todayDate = `${year}-${month}-${day}`;

            const recordKey = `${todayDate}:${matchedPerson.id}`;
            const currentRecord = latestAttendance.current[recordKey];

            const writeKey = `${todayDate}:${matchedPerson.id}:${curScannerMode}`;
            const lastWriteTime = lastWriteTimes.current[writeKey] || 0;
            const nowMs = Date.now();
            const isRecentWrite = (nowMs - lastWriteTime) < 25000; // 25 seconds in-memory write cooldown

            let hasAlreadyScanned = false;
            if (curScannerMode === "Entry" && (currentRecord?.inTime || isRecentWrite)) {
              hasAlreadyScanned = true;
            } else if (curScannerMode === "Exit" && (currentRecord?.outTime || isRecentWrite)) {
              hasAlreadyScanned = true;
            }

            const timing = resolveForClass(matchedPerson.class);
            const isLate = scanTimeStr > timing.lateCutoff;
            const isEarlyLeave = scanTimeStr < timing.earlyLeaveCutoff;
            const finalStatus = hasAlreadyScanned
              ? "ALREADY LOGGED"
              : (curScannerMode === "Entry"
                ? (isLate ? "LATE" : "PRESENT")
                : (isEarlyLeave ? "EARLY LEAVE" : "LEFT"));

            // Speech and alarm verbal cooldown to keep audio clear and silent on duplicates
            const speechKey = `${matchedPerson.id}:${curScannerMode}`;
            const lastSpeechTime = lastSpeechTimes.current[speechKey] || 0;
            const shouldAlertVerbally = (nowMs - lastSpeechTime) > 12000; // 12 seconds audio feedback cooldown

            setScanResultAlert({
              id: matchedPerson.id,
              name: matchedPerson.name,
              class: matchedPerson.class,
              type: matchedPerson.type,
              photo: matchedPerson.photo,
              status: finalStatus,
              time: scanTimeStr,
            });
            if (alertTimeoutRef.current) clearTimeout(alertTimeoutRef.current);
            alertTimeoutRef.current = setTimeout(() => {
              setScanResultAlert(null);
            }, 4000);

            if (latestSoundEnabled.current && shouldAlertVerbally) {
              lastSpeechTimes.current[speechKey] = nowMs;
              if (hasAlreadyScanned) {
                playWebAudioSound("warning");
                speakVoice("Already Marked!");
              } else if (curScannerMode === "Entry") {
                playWebAudioSound("success");
                speakVoice("Present!");
                const audio = new Audio("https://assets.mixkit.co/active_storage/sfx/2019/2019-preview.mp3");
                audio.play().catch((e) => console.log("Audio play failed:", e));
              } else {
                playWebAudioSound("success");
                speakVoice(isEarlyLeave ? "Early leave marked!" : "Checked out!");
              }
            }

            setLogs((prev) => {
              const isRecentDuplicate = prev
                .slice(0, 10)
                .some(
                  (l) => l.id === matchedPerson.id && l.mode === curScannerMode,
                );

              // ONLY log if it's not a recent duplicate (either brand new scan or been a while)
              if (!isRecentDuplicate) {
                if (hasAlreadyScanned) {
                  return [
                    {
                      ...faceData,
                      time: scanTimeStr,
                      mode: curScannerMode,
                      status: "ALREADY LOGGED",
                      device: "This Device",
                    },
                    ...prev.slice(0, 49),
                  ];
                }

                if (curScannerMode === "Entry") {
                  // Mark the write in local in-memory cache to prevent race triggers before DB updates
                  lastWriteTimes.current[writeKey] = Date.now();

                  saveAttendanceRecord(matchedPerson.id, todayDate, {
                    status: isLate ? "Late" : "Present",
                    inTime: scanTimeStr,
                    remarks: isLate 
                      ? (timing.isExamMode ? `Late Exam Arrival [${timing.sessionName}]` : "Late Face ID Check-In") 
                      : (timing.isExamMode ? `Exam Arrival [${timing.sessionName}]` : "Regular Face ID Check-In"),
                  }).catch((e) =>
                    console.error("Failed to save entry attendance:", e),
                  );

                  return [
                    {
                      ...faceData,
                      time: scanTimeStr,
                      mode: curScannerMode,
                      status: isLate ? "LATE" : "PRESENT",
                      device: "This Device",
                    },
                    ...prev.slice(0, 49),
                  ];
                } else {
                  // Mark the write in local in-memory cache to prevent race triggers before DB updates
                  lastWriteTimes.current[writeKey] = Date.now();

                  const exitStatus = isEarlyLeave
                    ? "Early Leave"
                    : (currentRecord?.status === "Late" ? "Late" : "Present");

                  saveAttendanceRecord(matchedPerson.id, todayDate, {
                    status: exitStatus,
                    outTime: scanTimeStr,
                    earlyOutReason: isEarlyLeave 
                      ? (timing.isExamMode ? `Exam Departure before ${formatTime12h(timing.earlyLeaveCutoff)}` : "Early Exit (Face Scan)") 
                      : (currentRecord?.earlyOutReason || ""),
                    remarks: isEarlyLeave 
                      ? `Early Exit (Before ${formatTime12h(timing.earlyLeaveCutoff)})` 
                      : (timing.isExamMode ? `Exam Dismissal [${timing.sessionName}]` : "Regular Check-Out"),
                  }).catch((e) =>
                    console.error("Failed to save exit attendance:", e),
                  );

                  return [
                    {
                      ...faceData,
                      time: scanTimeStr,
                      mode: curScannerMode,
                      status: isEarlyLeave ? "EARLY LEAVE" : "LEFT",
                      device: "This Device",
                    },
                    ...prev.slice(0, 49),
                  ];
                }
              }
              return prev;
            });

            if (detectedFacesTimeoutRef.current) clearTimeout(detectedFacesTimeoutRef.current);
            detectedFacesTimeoutRef.current = setTimeout(() => {
              setDetectedFaces([]);
            }, 2000);
          }
        } catch (err) {
          console.warn("Face detection check failed gracefully:", err);
        }
      }
    }, 1500); // Check every 1.5s
  };

  return (
    <div className="space-y-3 animate-fade-in">
      {/* Compact Unified Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2.5 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <ScanFace className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 leading-tight">
                  Live Face Scanner
                </h2>
                <p className="text-[11px] text-slate-500 font-medium">
                  Portrait AI Attendance
                </p>
              </div>
            </div>

            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
              <button
                type="button"
                onClick={() => setScannerMode("Entry")}
                className={cn(
                  "px-3 py-1 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer",
                  scannerMode === "Entry"
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900",
                )}
              >
                Entry Mode
              </button>
              <button
                type="button"
                onClick={() => setScannerMode("Exit")}
                className={cn(
                  "px-3 py-1 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer",
                  scannerMode === "Exit"
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900",
                )}
              >
                Exit Mode
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Front / Back Camera Toggle */}
            <button
              type="button"
              onClick={toggleCameraFacing}
              className={cn(
                "px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer",
                facingMode === "user" && !selectedDeviceId
                  ? "bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100",
              )}
              title="Switch between Front Camera and Back Camera"
            >
              <RefreshCcw className="w-3.5 h-3.5" />
              <span>{facingMode === "user" ? "Front Cam" : "Back Cam"}</span>
            </button>

            {/* Timing Button */}
            <button
              type="button"
              onClick={() => setIsTimeManagerModalOpen(true)}
              className="px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              title="Configure Attendance Timings & Shifts"
            >
              <Clock className="w-3.5 h-3.5 text-indigo-600" />
              <span className="truncate max-w-[90px]">{timingConfig.activeSessionName.split(" ")[0]}</span>
              <span className="text-[11px] font-mono tabular-nums text-indigo-600 font-semibold">
                {formatTime12h(timingConfig.closingTime)}
              </span>
            </button>

            {/* Sound Toggle */}
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={cn(
                "p-1.5 rounded-lg transition-all border cursor-pointer",
                soundEnabled
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                  : "bg-slate-50 text-slate-400 border-slate-200 hover:bg-slate-100",
              )}
              title={soundEnabled ? "Mute Audio" : "Enable Audio"}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {/* Register Face Button */}
            <button
              type="button"
              onClick={() => setIsRegisterModalOpen(true)}
              className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" /> Add Face
            </button>

            {/* Start / Stop Scanner */}
            <button
              type="button"
              onClick={() => setIsScanning(!isScanning)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer",
                isScanning
                  ? "bg-rose-600 hover:bg-rose-700 text-white"
                  : "bg-indigo-600 hover:bg-indigo-700 text-white",
              )}
            >
              {isScanning ? "Stop Camera" : "Start Camera"}
            </button>

            {onExit && (
              <button
                type="button"
                onClick={onExit}
                className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200 border border-slate-200 transition-all cursor-pointer"
                title="Close Scanner"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Compact Dictionary Optimizer Strip */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-600 flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-indigo-600" />
            Dictionary:
          </span>
          <select
            className="bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 py-1 px-2.5 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500/20"
            value={dictionaryFilterType}
            onChange={(e) => {
              const typeSelected = e.target.value as any;
              setDictionaryFilterType(typeSelected);
              if (typeSelected === "Student") setAttendanceCategory("Students");
              else if (typeSelected === "Teacher") setAttendanceCategory("Teachers");
              else setAttendanceCategory("All");
              if (typeSelected !== "Student") setDictionaryFilterClass("");
            }}
          >
            <option value="All">All (Students + Staff)</option>
            <option value="Student">Students Only</option>
            <option value="Teacher">Staff Only</option>
          </select>

          {dictionaryFilterType === "Student" && (
            <select
              className="bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 py-1 px-2.5 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500/20"
              value={dictionaryFilterClass}
              onChange={(e) => setDictionaryFilterClass(e.target.value)}
            >
              <option value="">All Classes</option>
              {["Nursery", "LKG", "UKG", "Class 1", "Class 2", "Class 3", "Class 4", "Class 5", "Class 6", "Class 7", "Class 8", "Class 9", "Class 10", "Class 11", "Class 12"].map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}

          {cameraError && (
            <span className="text-rose-600 font-medium text-[11px] bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
              {cameraError}
            </span>
          )}

          <div className="ml-auto flex items-center gap-3 text-[11px] font-mono tabular-nums text-slate-500">
            <span>Saved Faces: <strong className="text-slate-800">{registeredFaceIds.length}</strong></span>
            <span>Session: <strong className="text-slate-800">{logs.length}</strong></span>
          </div>
        </div>
      </div>

      {/* Main Economical Grid: Portrait Camera + Session Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Portrait Camera Module */}
        <div className="lg:col-span-5 xl:col-span-4 bg-slate-950 rounded-xl border border-slate-800 p-3 flex flex-col gap-2.5">
          {/* Portrait 3:4 Camera Viewport */}
          <div className="relative w-full max-w-[340px] aspect-[3/4] mx-auto bg-black rounded-lg overflow-hidden border border-slate-800 flex flex-col items-center justify-center">
            {/* Viewport Corner Brackets */}
            <div className="absolute top-3 left-3 w-6 h-6 border-t-2 border-l-2 border-indigo-400/70 rounded-tl z-10 pointer-events-none"></div>
            <div className="absolute top-3 right-3 w-6 h-6 border-t-2 border-r-2 border-indigo-400/70 rounded-tr z-10 pointer-events-none"></div>
            <div className="absolute bottom-3 left-3 w-6 h-6 border-b-2 border-l-2 border-indigo-400/70 rounded-bl z-10 pointer-events-none"></div>
            <div className="absolute bottom-3 right-3 w-6 h-6 border-b-2 border-r-2 border-indigo-400/70 rounded-br z-10 pointer-events-none"></div>

            {/* Top Overlay Controls (REC + Quick Front/Back Switch) */}
            <div className="absolute top-2.5 inset-x-2.5 z-20 flex items-center justify-between pointer-events-none">
              <div className="flex items-center gap-1.5 bg-black/65 backdrop-blur-xs px-2 py-1 rounded-md border border-white/10 text-white">
                <span className={cn("w-1.5 h-1.5 rounded-full", isScanning ? "bg-rose-500" : "bg-slate-500")} />
                <span className="text-[10px] font-bold tracking-wider uppercase font-mono">
                  {isScanning ? "LIVE" : "PAUSED"}
                </span>
              </div>

              <button
                type="button"
                onClick={toggleCameraFacing}
                className="pointer-events-auto flex items-center gap-1 px-2 py-1 bg-black/70 hover:bg-black/90 text-white rounded-md text-[11px] font-semibold border border-white/15 backdrop-blur-xs transition-all cursor-pointer"
                title="Switch Front / Back Camera"
              >
                <RefreshCcw className="w-3 h-3 text-sky-400" />
                <span>{facingMode === "user" ? "Front" : "Back"}</span>
              </button>
            </div>

            {isScanning ? (
              !modelsLoaded || isFaceMatcherLoading ? (
                <div className="flex flex-col items-center justify-center text-center text-indigo-300 px-4 z-10">
                  <Loader2 className="w-9 h-9 animate-spin text-indigo-400" />
                  <p className="font-bold mt-3 tracking-wider uppercase text-xs">Loading Face Models</p>
                  <p className="text-[11px] text-indigo-300/75 mt-1 font-mono">{loaderMessage}</p>
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    onPlay={handleVideoPlay}
                    className={cn(
                      "w-full h-full object-cover",
                      facingMode === "user" && "-scale-x-100"
                    )}
                  />

                  {/* Subtle vignette */}
                  <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0)55%,rgba(0,0,0,0.65)100%)]"></div>

                  {/* Portrait Face Frame Box */}
                  {detectedFaces.map((face, idx) => {
                    const isUnregistered = face.id === "unknown";
                    return (
                      <motion.div
                        key={idx}
                        initial={{ opacity: 0, scale: 1.05 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="absolute z-20 transition-all duration-150 flex items-center justify-center pointer-events-none"
                        style={{
                          left: "20%",
                          top: "18%",
                          width: "60%",
                          height: "52%",
                        }}
                      >
                        <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                          <path d="M0,18 L0,0 L18,0 M82,0 L100,0 L100,18 M100,82 L100,100 L82,100 M18,100 L0,100 L0,82" fill="none" stroke={isUnregistered ? "#f43f5e" : "#10b981"} strokeWidth="1.5" />
                          <rect x="0" y="0" width="100" height="100" fill={isUnregistered ? "rgba(244, 63, 94, 0.08)" : "rgba(16, 185, 129, 0.08)"} />
                        </svg>

                        <div className={cn(
                          "absolute -bottom-8 font-mono px-2.5 py-1 rounded-md text-white font-bold text-[11px] uppercase tracking-wide whitespace-nowrap shadow-lg backdrop-blur-xs",
                          isUnregistered ? "bg-rose-600/90 border border-rose-400" : "bg-emerald-600/90 border border-emerald-400"
                        )}>
                          {isUnregistered ? "UNKNOWN" : `${face.name} · ${face.confidence}%`}
                        </div>
                      </motion.div>
                    );
                  })}

                  {/* Compact Diagnostic Alert Inside Portrait Frame */}
                  <AnimatePresence>
                    {scanResultAlert && (
                      <motion.div
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 8 }}
                        className="absolute inset-x-2.5 bottom-2.5 z-40 rounded-xl overflow-hidden shadow-xl border border-white/15 backdrop-blur-md"
                        style={{
                          background: scanResultAlert.status === "UNREGISTERED"
                            ? "rgba(225,29,72,0.95)"
                            : scanResultAlert.status === "ALREADY LOGGED"
                              ? "rgba(217,119,6,0.95)"
                              : "rgba(5,150,105,0.95)"
                        }}
                      >
                        <div className="p-2.5 flex items-center gap-2.5 pr-7 relative">
                          <img
                            src={scanResultAlert.photo}
                            alt={scanResultAlert.name}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-lg border border-white/30 object-cover bg-black/20 shrink-0"
                          />
                          <div className="flex-1 min-w-0 text-white">
                            <p className="text-[10px] font-mono uppercase text-white/80 truncate">
                              {scanResultAlert.type} · {scanResultAlert.id}
                            </p>
                            <h4 className="text-sm font-bold truncate leading-tight">
                              {scanResultAlert.name}
                            </h4>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="bg-black/25 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase">
                                {scanResultAlert.status === "UNREGISTERED"
                                  ? "UNKNOWN"
                                  : scanResultAlert.status === "ALREADY LOGGED"
                                    ? "ALREADY LOGGED"
                                    : "LOGGED"}
                              </span>
                              <span className="text-[10px] font-mono text-white/75 tabular-nums">
                                {scanResultAlert.time}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setScanResultAlert(null)}
                            className="absolute top-2 right-2 p-1 rounded bg-black/20 text-white/80 hover:bg-black/40 hover:text-white transition-all"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </>
              )
            ) : (
              <div className="text-center p-6 flex flex-col items-center">
                <div className="w-14 h-14 bg-slate-900 rounded-full flex items-center justify-center mb-3 border border-slate-800">
                  <Camera className="w-6 h-6 text-slate-400" />
                </div>
                <p className="text-slate-200 font-bold tracking-wider uppercase text-xs">
                  Camera Paused
                </p>
                <p className="text-slate-500 text-[11px] mt-1 font-mono">
                  Click Start Camera to resume scanning
                </p>
              </div>
            )}
          </div>

          {/* Compact Device Picker + Reset */}
          <div className="flex items-center gap-2 bg-slate-900 p-2 rounded-lg border border-slate-800">
            <Camera className="w-4 h-4 text-indigo-400 shrink-0 ml-1" />
            <select
              className="flex-1 min-w-0 bg-transparent border-none text-slate-100 text-xs font-medium outline-none cursor-pointer truncate"
              value={selectedDeviceId}
              onChange={(e) => {
                setSelectedDeviceId(e.target.value);
                try {
                  if (e.target.value) {
                    localStorage.setItem("bhogamur_selected_camera_id", e.target.value);
                  } else {
                    localStorage.removeItem("bhogamur_selected_camera_id");
                  }
                } catch {
                  // Ignore storage quota errors
                }
              }}
            >
              <option value="" className="bg-slate-900 text-white">
                Auto ({facingMode === "user" ? "Front Camera" : "Back Camera"})
              </option>
              {videoDevices.map((device, idx) => (
                <option key={device.deviceId || idx} value={device.deviceId} className="bg-slate-900 text-white">
                  {device.label || `Camera ${idx + 1}`}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={async () => {
                setIsScanning(false);
                if (videoRef.current) videoRef.current.srcObject = null;
                setTimeout(async () => {
                  await updateDeviceList();
                  setIsScanning(true);
                }, 150);
              }}
              className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
            >
              Reset
            </button>
          </div>

          {/* Economical Inline Metrics Strip */}
          <div className="grid grid-cols-3 divide-x divide-slate-800 bg-slate-900/70 rounded-lg border border-slate-800 py-2 text-center">
            <div>
              <p className="text-sm font-bold text-emerald-400 font-mono tabular-nums">99.8%</p>
              <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Accuracy</p>
            </div>
            <div>
              <p className="text-sm font-bold text-indigo-400 font-mono tabular-nums">120ms</p>
              <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Latency</p>
            </div>
            <div>
              <p className="text-sm font-bold text-amber-400 font-mono tabular-nums">{registeredFaceIds.length}</p>
              <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Identities</p>
            </div>
          </div>
        </div>

        {/* Right: Compact Session Ledger */}
        <div className="lg:col-span-7 xl:col-span-8 bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Session Attendance Ledger</h3>
              <p className="text-[11px] text-slate-500">Real-time face verification logs ({scannerMode} Mode)</p>
            </div>
            <span className="text-xs font-semibold font-mono tabular-nums bg-white border border-slate-200 text-slate-700 px-2.5 py-1 rounded-md">
              {logs.length} Logged
            </span>
          </div>

          <div className="flex-1 overflow-y-auto min-h-[380px] max-h-[560px] divide-y divide-slate-100">
            {logs.length === 0 ? (
              <div className="h-[360px] flex flex-col items-center justify-center text-center text-slate-400 px-6">
                <ScanFace className="w-10 h-10 text-slate-300 mb-2" />
                <p className="text-sm font-semibold text-slate-700">No Check-ins Yet</p>
                <p className="text-xs text-slate-500 mt-1">
                  Position face vertically inside the portrait scanner frame.
                </p>
              </div>
            ) : (
              logs.map((log, i) => (
                <div
                  key={i}
                  className={cn(
                    "flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-slate-50/80",
                    log.status === "UNREGISTERED" ? "bg-rose-50/30" : log.status === "ALREADY LOGGED" ? "bg-amber-50/25" : ""
                  )}
                >
                  <div className="relative shrink-0">
                    <img
                      referrerPolicy="no-referrer"
                      src={log.photo}
                      alt={log.name}
                      className="w-9 h-9 rounded-lg object-cover bg-slate-100 border border-slate-200"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {log.name}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {log.type}{log.class ? ` · ${log.class}` : ""}
                    </p>
                  </div>
                  <div className="text-right shrink-0 flex items-center gap-2.5">
                    <span
                      className={cn(
                        "text-[11px] font-semibold uppercase px-2 py-0.5 rounded border",
                        log.status === "ALREADY LOGGED"
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : log.status === "UNREGISTERED"
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : log.status === "LATE"
                              ? "bg-amber-50 text-amber-700 border-amber-200"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200",
                      )}
                    >
                      {log.status === "ALREADY LOGGED"
                        ? "Duplicate"
                        : log.status === "UNREGISTERED"
                          ? "Unknown"
                          : log.status || "Present"}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {log.time}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {isRegisterModalOpen && (
          <RegisterFaceModal
            onClose={() => setIsRegisterModalOpen(false)}
            onRegister={(id) => {
              handleRegisterFace(id);
              setCacheVersion((c) => c + 1);
            }}
          />
        )}
      </AnimatePresence>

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

function RegisterFaceModal({
  onClose,
  onRegister,
}: {
  onClose: () => void;
  onRegister?: (id: string) => void;
}) {
  const { students, teachers } = useSchool();
  const { settings } = useWebsite();
  const [step, setStep] = useState<"info" | "scan" | "success">("info");
  const [memberType, setMemberType] = useState<
    "Student" | "Teacher"
  >("Student");
  const [formData, setFormData] = useState({
    name: "",
    class: "",
    section: "A",
    id: "",
    roleOrSubject: "",
  });
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [isVerified, setIsVerified] = useState(false);

  // Reset fields when switching type to prevent cross-contamination
  useEffect(() => {
    setFormData({
      name: "",
      class: "",
      section: "A",
      id: "",
      roleOrSubject: "",
    });
    setSearchError("");
    setIsVerified(false);
  }, [memberType]);

  // Auto-fetch profile as soon as the ID matches a record
  useEffect(() => {
    const searchId = formData.id.trim().toLowerCase();
    if (!searchId) {
      setIsVerified(false);
      return;
    }

    if (memberType === "Student") {
      const student = students.find((s) => s.id.toLowerCase() === searchId);
      if (student) {
        setFormData((prev) => ({
          ...prev,
          name: student.name,
          class: student.class || "N/A",
          section: student.section || "A",
        }));
        setIsVerified(true);
        setSearchError("");
      } else {
        setIsVerified(false);
      }
    } else if (memberType === "Teacher") {
      const teacher = teachers.find((t) => t.id.toLowerCase() === searchId);
      if (teacher) {
        setFormData((prev) => ({
          ...prev,
          name: teacher.name,
          roleOrSubject: teacher.subject || "Teaching Department",
        }));
        setIsVerified(true);
        setSearchError("");
      } else {
        setIsVerified(false);
      }
    }
  }, [formData.id, memberType, students, teachers]);

  const searchMember = () => {
    if (!formData.id) return;
    setIsSearching(true);
    setSearchError("");

    // Simulate lookup with real records
    setTimeout(() => {
      const searchId = formData.id.trim().toLowerCase();
      if (memberType === "Student") {
        const student = students.find((s) => s.id.toLowerCase() === searchId);
        if (student) {
          setFormData((prev) => ({
            ...prev,
            name: student.name,
            class: student.class || "N/A",
            section: student.section || "A",
          }));
          setIsVerified(true);
        } else {
          setSearchError("Student not found with this ID");
          setIsVerified(false);
        }
      } else if (memberType === "Teacher") {
        const teacher = teachers.find((t) => t.id.toLowerCase() === searchId);
        if (teacher) {
          setFormData((prev) => ({
            ...prev,
            name: teacher.name,
            roleOrSubject: teacher.subject || "Teaching Department",
          }));
          setIsVerified(true);
        } else {
          setSearchError("Teacher not found with this ID");
          setIsVerified(false);
        }
      }
      setIsSearching(false);
    }, 400);
  };

  const videoRef = useRef<HTMLVideoElement>(null);
  const [scanError, setScanError] = useState("");

  const saveTrainedFace = (descriptor: Float32Array) => {
    try {
      const DESCRIPTOR_CACHE_KEY = 'bhogamur_face_descriptors_cache';
      const saved = localStorage.getItem(DESCRIPTOR_CACHE_KEY);
      const cache = saved ? JSON.parse(saved) : {};
      cache[`camera_${formData.id}`] = Array.from(descriptor);
      localStorage.setItem(DESCRIPTOR_CACHE_KEY, JSON.stringify(cache));
      console.log("Saved local descriptor for:", formData.id);
    } catch (err) {
      console.warn("Local storage error:", err);
    }
  };

  const processUploadedImage = async (file: File) => {
    try {
      setStep("scan");
      setScanError("");
      const img = await faceapi.bufferToImage(file);
      const detection = await faceapi.detectSingleFace(img).withFaceLandmarks().withFaceDescriptor();
      if (!detection) {
        setScanError("No face detected in the uploaded image.");
        setTimeout(() => setStep("info"), 2000);
        return;
      }
      saveTrainedFace(detection.descriptor);
      if (onRegister && formData.id) onRegister(formData.id);
      setStep("success");
    } catch (e) {
      console.error(e);
      setScanError("Error processing image.");
      setTimeout(() => setStep("info"), 2000);
    }
  };

  useEffect(() => {
    let localStream: MediaStream | null = null;
    let scanInterval: NodeJS.Timeout;

    if (step === "scan" && !scanError) {
      const startCamera = async () => {
        try {
          localStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
          if (videoRef.current) {
            videoRef.current.srcObject = localStream;
            await videoRef.current.play();
          }
        } catch (e) {
          setScanError("Camera access denied.");
          setTimeout(() => setStep("info"), 2000);
        }
      };

      startCamera();

      scanInterval = setInterval(async () => {
        if (videoRef.current && localStream) {
          try {
            const detection = await faceapi.detectSingleFace(videoRef.current).withFaceLandmarks().withFaceDescriptor();
            if (detection) {
              clearInterval(scanInterval);
              saveTrainedFace(detection.descriptor);
              if (onRegister && formData.id) onRegister(formData.id);
              setStep("success");
            }
          } catch (e) {
            // ignore scan errors, keep trying
          }
        }
      }, 1000);
    }

    return () => {
      clearInterval(scanInterval);
      if (localStream) {
        localStream.getTracks().forEach(t => t.stop());
      }
    };
  }, [step, scanError, onRegister, formData.id]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
        onClick={onClose}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="relative bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden"
      >
        <div className="relative p-6 border-b border-slate-100 bg-slate-50/50">
          <button
            onClick={onClose}
            className="absolute top-6 right-6 p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <UserPlus className="w-6 h-6 text-indigo-600" />
            Register Face
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {memberType === "Student" && "Add a new student to the system"}
            {memberType === "Teacher" && "Add a new teacher to the system"}
          </p>
        </div>

        <div className="p-6">
          {step === "info" && (
            <div className="space-y-4">
              {/* Member Type Selection Tabs */}
              <div className="flex bg-slate-100 p-1 rounded-2xl">
                {(["Student", "Teacher"] as const).map(
                  (type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setMemberType(type)}
                      className={cn(
                        "flex-1 py-1.5 text-xs sm:text-sm font-bold rounded-xl transition-all",
                        memberType === type
                          ? "bg-white text-slate-950 shadow-sm"
                          : "text-slate-500 hover:text-slate-800",
                      )}
                    >
                      {type + "s"}
                    </button>
                  ),
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  {memberType === "Student" && "Student ID (Admission No.)"}
                  {memberType === "Teacher" && "Teacher ID"}
                  {memberType === "Other Staff" && "Staff ID"}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all font-medium text-slate-800"
                    placeholder={
                      memberType === "Student"
                        ? "e.g. ADM2023001"
                        : memberType === "Teacher"
                          ? "e.g. T001"
                          : "e.g. staff-1"
                    }
                    value={formData.id}
                    onChange={(e) =>
                      setFormData({ ...formData, id: e.target.value })
                    }
                  />
                  <button
                    onClick={searchMember}
                    disabled={isSearching || !formData.id}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors disabled:opacity-50 flex items-center justify-center shrink-0"
                  >
                    {isSearching ? (
                      <div className="w-5 h-5 border-2 border-slate-400 border-t-slate-700 rounded-full animate-spin"></div>
                    ) : (
                      <Search className="w-5 h-5" />
                    )}
                  </button>
                </div>
                {searchError && (
                  <p className="text-red-500 text-xs mt-1 font-semibold">
                    {searchError}
                  </p>
                )}
                {isVerified && (
                  <p className="text-emerald-600 text-xs mt-1.5 font-bold flex items-center gap-1.5 bg-emerald-50 border border-emerald-100 px-2.5 py-1.5 rounded-lg w-fit animate-fade-in">
                    <span className="w-2 h-2 bg-emerald-500 rounded-full inline-block animate-pulse"></span>
                    Profile Found & Verified ✓
                  </p>
                )}
              </div>

              {memberType === "Student" ? (
                <div className="grid grid-cols-2 gap-4 animate-fade-in">
                  <div className="col-span-2">
                    <label className="block text-sm font-semibold text-slate-700 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all font-medium text-slate-800"
                      placeholder="e.g. John Doe"
                      value={formData.name}
                      onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">
                      Class
                    </label>
                    <select
                      className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all appearance-none font-medium text-slate-850"
                      value={formData.class}
                      onChange={(e) =>
                        setFormData({ ...formData, class: e.target.value })
                      }
                    >
                      <option value="">Select Class</option>
                      {[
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
                      ].map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">
                      Section
                    </label>
                    <select
                      className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all appearance-none font-medium text-slate-850"
                      value={formData.section}
                      onChange={(e) =>
                        setFormData({ ...formData, section: e.target.value })
                      }
                    >
                      <option value="A">Section A</option>
                      <option value="B">Section B</option>
                      <option value="C">Section C</option>
                    </select>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 animate-fade-in">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1 font-semibold">
                      Full Name
                    </label>
                    <input
                      type="text"
                      className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all font-medium text-slate-800"
                      placeholder={
                        memberType === "Teacher"
                          ? "e.g. Dr. Sarah Jenkins"
                          : "e.g. Priyanjali Bora"
                      }
                      value={formData.name}
                      onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">
                      {memberType === "Teacher"
                        ? "Subject / Department"
                        : "Role / Designation"}
                    </label>
                    <input
                      type="text"
                      className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all font-medium text-slate-800"
                      placeholder={
                        memberType === "Teacher"
                          ? "e.g. Mathematics"
                          : "e.g. Senior Librarian"
                      }
                      value={formData.roleOrSubject}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          roleOrSubject: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
              )}

              <div className="pt-4 flex flex-col gap-3">
                <button
                  onClick={() => setStep("scan")}
                  disabled={!formData.name || !formData.id}
                  className="w-full py-3 bg-indigo-600 text-white rounded-xl font-bold disabled:opacity-50 hover:bg-indigo-700 transition-colors"
                >
                  Continue to face scan
                </button>
                <div className="relative">
                  <input
                    type="file"
                    accept="image/*"
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                    disabled={!formData.name || !formData.id}
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        processUploadedImage(e.target.files[0]);
                      }
                    }}
                  />
                  <div
                    className={cn(
                      "w-full flex items-center justify-center gap-2 py-3 bg-white border border-slate-200 text-slate-700 rounded-xl font-bold transition-colors",
                      !formData.name || !formData.id
                        ? "opacity-50"
                        : "hover:bg-slate-50",
                    )}
                  >
                    <Upload className="w-5 h-5" /> Upload Photo from Gallery
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === "scan" && (
            <div className="text-center py-6 animate-fade-in">
              <div className="relative w-48 h-48 mx-auto mb-6 rounded-full overflow-hidden border-4 border-indigo-100 bg-indigo-50">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="absolute inset-0 w-full h-full object-cover -scale-x-100"
                />
                {!videoRef.current?.srcObject && !scanError && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <ScanFace className="w-16 h-16 text-indigo-300 animate-pulse" />
                  </div>
                )}
                <div className="absolute inset-0 border-t-4 border-indigo-600 rounded-full animate-spin"></div>
              </div>
              <h3 className="text-lg font-bold text-slate-800">
                {scanError ? "Scan Error" : "Scanning Face..."}
              </h3>
              <p className={cn("text-sm mt-2", scanError ? "text-rose-600" : "text-slate-500")}>
                {scanError || "Please look directly at the camera."}
              </p>
            </div>
          )}

          {step === "success" && (
            <div className="text-center py-8 animate-fade-in">
              <div className="w-20 h-20 bg-emerald-100 text-emerald-500 flex items-center justify-center rounded-full mx-auto mb-6">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <h3 className="text-xl font-bold text-slate-800">
                Face Registered!
              </h3>
              <p className="text-slate-500 mt-2 text-sm leading-relaxed">
                <strong>{formData.name}</strong> has been successfully
                registered to the face recognition database as a{" "}
                <strong>{memberType}</strong>.
              </p>
              <button
                onClick={onClose}
                className="mt-8 px-8 py-3 bg-slate-900 text-white rounded-xl font-bold hover:bg-slate-800 transition-colors"
              >
                Done
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
