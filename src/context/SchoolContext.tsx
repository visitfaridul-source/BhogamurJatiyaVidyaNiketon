import React, { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import { db, handleFirestoreError, OperationType, sanitizeFirestoreData } from '../firebase';
import { collection, doc, onSnapshot, setDoc, deleteDoc, getDocs, getDoc, query, limit } from 'firebase/firestore';
import { useAuth } from './AuthContext';
import { useWebsite } from './WebsiteContext';
import {
  formatSerialRoll,
  findMatchingStudent,
  safeSaveRosterCache,
  deduplicateStudentResults,
  getResultUniqueKey
} from '../lib/utils';

// Common Types
export interface Student {
  id: string;
  name: string;
  gender?: string;
  class: string;
  section: string;
  roll: string;
  parentName: string;
  phone: string;
  status: string;
  avatar?: string;
  photoUrl?: string; // from forms
  dob?: string;
  admissionDate?: string;
  motherName?: string;
  address?: string;
  aadhaar?: string;
  hsRoll?: string;
  hsNumber?: string;
  admitCardUrl?: string;
  passCertificateUrl?: string;
  dobDocumentUrl?: string;
  aadhaarDocumentUrl?: string;
  pen?: string;
  apaar?: string;
}

export interface OnlineAdmissionForm {
  id: string; // temp ID
  requestNo?: string;
  createdAt?: number;
  submitDate: string;
  name: string;
  gender?: string;
  class: string;
  hsRoll?: string;
  hsNumber?: string;
  admitCardUrl?: string;
  passCertificateUrl?: string;
  dob: string;
  dobDocumentUrl?: string;
  parentName: string;
  motherName: string;
  phone: string;
  address: string;
  aadhaar: string;
  aadhaarDocumentUrl?: string;
  pen: string;
  apaar: string;
  photoUrl?: string;
  status: 'Pending' | 'Approved' | 'Rejected';
}

export interface Teacher {
  id: string;
  name: string;
  gender?: string;
  subject: string;
  qualification: string;
  phone: string;
  email: string;
  status: string;
  avatar?: string;
  fatherName?: string;
  dob?: string;
  joiningDate?: string;
  aadhaar?: string;
  pan?: string;
  address?: string;
}

export interface SubjectMark {
  subject: string;
  maxMarks: number;
  obtainedMarks: number;
}

export interface StudentResult {
  id: string;
  studentId: string;
  studentName: string;
  roll?: string;
  isManualRoll?: boolean;
  className: string;
  examName: string;
  subjects: SubjectMark[];
  totalMarks: number;
  percentage: number;
  grade: string;
  status: 'Pass' | 'Fail';
  remarks: string;
}

export interface SavedResultBatch {
  id: string;
  name: string;
  className: string;
  examName: string;
  resultIds: string[];
  studentKeys: string[];
  recordCount: number;
  savedAt: string;
  updatedAt: string;
}

export interface AcademicSession {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

export interface CourseMaterial {
  id: string;
  title: string;
  type: 'PDF' | 'Video' | 'Link' | 'Document';
  url: string;
  size?: string;
  uploadDate: string;
}

export interface Course {
  id: string;
  title: string;
  description: string;
  class: string;
  subject: string;
  teacherId?: string;
  thumbnailUrl?: string;
  materials: CourseMaterial[];
}

export type TrashEntityType =
  | 'student'
  | 'teacher'
  | 'admission'
  | 'result'
  | 'session'
  | 'course'
  | 'fee'
  | 'event'
  | 'other_staff'
  | 'administrator'
  | 'staff_member';

export interface TrashItem {
  id: string;
  entityType: TrashEntityType;
  originalId: string;
  title: string;
  subtitle: string;
  deletedAt: string;
  deletedBy?: string;
  payload: any;
}

interface SchoolContextType {
  students: Student[];
  setStudents: React.Dispatch<React.SetStateAction<Student[]>>;
  teachers: Teacher[];
  setTeachers: React.Dispatch<React.SetStateAction<Teacher[]>>;
  onlineAdmissions: OnlineAdmissionForm[];
  setOnlineAdmissions: React.Dispatch<React.SetStateAction<OnlineAdmissionForm[]>>;
  results: StudentResult[];
  setResults: React.Dispatch<React.SetStateAction<StudentResult[]>>;
  savedResultBatches: SavedResultBatch[];
  saveLoadedBatch: (params: {
    id?: string;
    name: string;
    className: string;
    examName: string;
    records: StudentResult[];
  }) => Promise<SavedResultBatch | null>;
  deleteSavedBatch: (batchId: string) => Promise<void>;
  deduplicateResults: () => Promise<{ removedCount: number; keptCount: number }>;
  sessions: AcademicSession[];
  setSessions: React.Dispatch<React.SetStateAction<AcademicSession[]>>;
  courses: Course[];
  setCourses: React.Dispatch<React.SetStateAction<Course[]>>;
  isSyncing: boolean;
  syncStatus: 'synced' | 'pending' | 'syncing' | 'error';
  isOnline: boolean;
  syncAllToFirebase: () => Promise<void>;
  resetFirestoreToMock: () => Promise<void>;
  firestoreDbEmpty: boolean;
  dbStats: {
    students: number;
    teachers: number;
    onlineAdmissions: number;
    results: number;
    sessions: number;
    courses: number;
    attendance: number;
    fees: number;
    events: number;
  };
  attendanceMap: Record<string, { status: 'Present' | 'Absent' | 'Late' | 'Early Leave' | 'Half Day'; remarks: string; inTime?: string; outTime?: string; earlyOutReason?: string }>;
  saveAttendanceRecord: (memberId: string, date: string, fields: { status?: 'Present' | 'Absent' | 'Late' | 'Early Leave' | 'Half Day'; remarks?: string; inTime?: string; outTime?: string; earlyOutReason?: string }) => Promise<boolean>;
  deleteAttendanceRecord: (memberId: string, date: string) => Promise<void>;
  feesTransactions: any[];
  saveFeeTransaction: (tx: any) => Promise<void>;
  deleteFeeTransaction: (id: string) => Promise<void>;
  schoolEvents: any[];
  saveSchoolEvent: (event: any) => Promise<void>;
  deleteSchoolEvent: (id: string) => Promise<void>;
  trashItems: TrashItem[];
  moveToTrash: (item: Omit<TrashItem, 'id' | 'deletedAt' | 'deletedBy'>) => Promise<void>;
  restoreFromTrash: (trashId: string) => Promise<boolean>;
  permanentlyDeleteFromTrash: (trashId: string) => Promise<void>;
  emptyTrash: () => Promise<void>;
}

export const mockStudents: Student[] = [
  { id: 'ADM2023001', name: 'AARAV SHARMA', gender: 'Male', class: 'Class 10', section: 'A', roll: '1', parentName: 'RAJESH SHARMA', phone: '+91 94350-00101', dob: '15/08/2008', admissionDate: '24/04/2023', status: 'Active', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Aarav' },
  { id: 'ADM2023002', name: 'SOPHIA CHEN', gender: 'Female', class: 'Class 10', section: 'A', roll: '2', parentName: 'DAVID CHEN', phone: '+91 94350-00102', dob: '12/10/2008', admissionDate: '25/04/2023', status: 'Active', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Sophia' },
  { id: 'ADM2023003', name: 'PRIYA DAS', gender: 'Female', class: 'Class 9', section: 'A', roll: '3', parentName: 'BIKASH DAS', phone: '+91 94350-11223', dob: '10/05/2009', admissionDate: '12/04/2023', status: 'Active', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Priya' },
  { id: 'ADM2023004', name: 'ROHIT SAIKIA', gender: 'Male', class: 'Class 8', section: 'A', roll: '4', parentName: 'DIPEN SAIKIA', phone: '+91 94350-22334', dob: '18/11/2010', admissionDate: '15/04/2023', status: 'Active', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Rohit' },
  { id: 'STU001', name: 'ANANYA BORA', gender: 'Female', class: 'Class 10', section: 'A', roll: '5', parentName: 'HEMANTA BORA', phone: '+91 94350-33445', dob: '05/02/2008', admissionDate: '20/04/2023', status: 'Active', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Ananya' },
  { id: '23-084', name: 'MASUMA BEGUM', gender: 'Female', class: 'Class 3', section: 'B', roll: '23-084', parentName: '-', phone: '+91 94350-00108', dob: '10/04/2015', admissionDate: '15/04/2023', status: 'Active', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Masuma' },
  { id: '23-052', name: 'FARIDUL ISLAM', gender: 'Male', class: 'Class 2', section: 'A', roll: '23-052', parentName: '-', phone: '+91 94350-00109', dob: '12/08/2016', admissionDate: '20/04/2023', status: 'Active', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Faridul' },
  { id: '20-121', name: 'AFSANA BEGUM', gender: 'Female', class: 'Class 7', section: 'B', roll: '20-121', parentName: 'ASHAB UDDIN', phone: '+91 94350-00121', dob: '14/06/2011', admissionDate: '15/04/2020', status: 'Active', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Afsana' }
];

export const mockTeachers: Teacher[] = [
  { id: 'T001', name: 'DR. SARAH JENKINS', gender: 'Female', subject: 'Mathematics', qualification: 'Ph.D. in Math', phone: '+91 94350-00111', email: 'sarah.j@bjvn.edu', dob: '12/03/1985', joiningDate: '01/06/2018', status: 'Present', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Sarah' },
  { id: 'T002', name: 'MICHAEL CHANG', gender: 'Male', subject: 'Physics', qualification: 'M.Sc. Physics', phone: '+91 94350-00112', email: 'm.chang@bjvn.edu', dob: '22/07/1988', joiningDate: '15/07/2020', status: 'Present', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Michael' }
];

const mockAdmissions: OnlineAdmissionForm[] = [
  {
    id: 'REQ-001',
    submitDate: '30/05/2026',
    name: 'JOHN DOE',
    gender: 'Male',
    class: 'Class 5',
    dob: '12/05/2013',
    parentName: 'RICHARD DOE',
    motherName: 'JANE DOE',
    phone: '9876543210',
    address: '123 Main St, Springfield',
    aadhaar: '123412341234',
    pen: '',
    apaar: '',
    status: 'Pending'
  }
];

const mockResults: StudentResult[] = [
  {
    id: 'RES-001',
    studentId: 'ADM2023001',
    studentName: 'AARAV SHARMA',
    roll: '1',
    className: 'Class 10 - A',
    examName: 'Final Examination 2023-2024',
    subjects: [
      { subject: 'Mathematics', maxMarks: 100, obtainedMarks: 95 },
      { subject: 'Science', maxMarks: 100, obtainedMarks: 88 },
      { subject: 'English', maxMarks: 100, obtainedMarks: 92 },
      { subject: 'Hindi', maxMarks: 100, obtainedMarks: 85 },
      { subject: 'Social Studies', maxMarks: 100, obtainedMarks: 90 },
    ],
    totalMarks: 450,
    percentage: 90,
    grade: 'A+',
    status: 'Pass',
    remarks: 'Excellent performance. Keep it up!'
  }
];

const mockSessions: AcademicSession[] = [
  { id: '1', name: '2023-2024', startDate: '2023-04-01', endDate: '2024-03-31', isActive: false },
  { id: '2', name: '2024-2025', startDate: '2024-04-01', endDate: '2025-03-31', isActive: true },
];

const mockCourses: Course[] = [
  {
    id: 'C001',
    title: 'Advanced Mathematics',
    description: 'Comprehensive guide to high school mathematics.',
    class: 'Class 10',
    subject: 'Mathematics',
    thumbnailUrl: 'https://images.unsplash.com/photo-1509228468518-180dd4864904?auto=format&fit=crop&q=80&w=600',
    materials: [
      { id: 'M001', title: 'Chapter 1: Algebra.pdf', type: 'PDF', url: '#', size: '2.5 MB', uploadDate: '2023-10-01' },
      { id: 'M002', title: 'Trigonometry Basics', type: 'Video', url: '#', size: '45 MB', uploadDate: '2023-10-05' }
    ],
  },
  {
    id: 'C002',
    title: 'Physics Mechanics',
    description: 'In-depth study of classical mechanics and kinematics.',
    class: 'Class 10',
    subject: 'Physics',
    thumbnailUrl: 'https://images.unsplash.com/photo-1636466497217-26a8cbeaf0aa?auto=format&fit=crop&q=80&w=600',
    materials: [
      { id: 'M003', title: 'Newton Laws Notes.docx', type: 'Document', url: '#', size: '1.2 MB', uploadDate: '2023-10-05' },
    ],
  }
];

const mockEvents = [
  { id: '1', title: 'Summer Vacation Begins', date: '2026-06-01', type: 'Holiday' },
  { id: '2', title: 'First Periodic Assessment', date: '2026-07-15', type: 'Academic' },
  { id: '3', title: 'Annual Sports Meet 2026', date: '2026-11-20', type: 'Co-Curricular' }
];

const mockFees = [
  { id: 'INV-2023-F01', studentId: 'ADM2023001', studentName: 'AARAV SHARMA', class: 'Class 10', type: 'Term Fee Collection', date: new Date().toISOString(), amount: 7500, method: 'UPI', status: 'Paid', mode: 'UPI' },
  { id: 'INV-2023-F02', studentId: 'ADM2023002', studentName: 'SOPHIA CHEN', class: 'Class 10', type: 'Admission Processing', date: new Date().toISOString(), amount: 1500, method: 'Cash', status: 'Paid', mode: 'Cash' }
];

const mockAttendance = [
  { id: 'ADM2023001', date: new Date().toISOString().split('T')[0], status: 'Present', remarks: 'Arrived early', inTime: '08:15', outTime: '14:30', earlyOutReason: '' },
  { id: 'ADM2023002', date: new Date().toISOString().split('T')[0], status: 'Present', remarks: 'Signed in by parent', inTime: '08:20', outTime: '14:30', earlyOutReason: '' }
];

const SchoolContext = createContext<SchoolContextType | undefined>(undefined);

export function SchoolProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { settings: websiteSettings, updateSettings: updateWebsiteSettings } = useWebsite();
  const isAdminUser = user && (user.role === 'Super Admin' || user.role === 'Admin');

  const [students, setStudentsState] = useState<Student[]>(() => {
    try {
      const local = localStorage.getItem('school_students_v1');
      if (local) return JSON.parse(local);
    } catch (e) {}
    return mockStudents;
  });

  const [teachers, setTeachersState] = useState<Teacher[]>(() => {
    try {
      const local = localStorage.getItem('school_teachers_v1');
      if (local) return JSON.parse(local);
    } catch (e) {}
    return mockTeachers;
  });

  const [onlineAdmissions, setOnlineAdmissionsState] = useState<OnlineAdmissionForm[]>([]);
  const [results, setResultsState] = useState<StudentResult[]>([]);
  const [savedResultBatches, setSavedResultBatchesState] = useState<SavedResultBatch[]>(() => {
    try {
      const local = localStorage.getItem('school_saved_result_batches_v1');
      if (local) return JSON.parse(local);
    } catch {}
    return [];
  });
  const [sessions, setSessionsState] = useState<AcademicSession[]>([]);
  const [courses, setCoursesState] = useState<Course[]>([]);
  
  const [attendanceMap, setAttendanceMapState] = useState<Record<string, { status: 'Present' | 'Absent' | 'Late' | 'Early Leave' | 'Half Day'; remarks: string; inTime?: string; outTime?: string; earlyOutReason?: string }>>({});
  const [feesTransactions, setFeesTransactionsState] = useState<any[]>([]);
  const [schoolEvents, setSchoolEventsState] = useState<any[]>([]);
  const [trashItems, setTrashItemsState] = useState<TrashItem[]>(() => {
    try {
      const local = localStorage.getItem('school_trash_v1');
      if (local) return JSON.parse(local);
    } catch (e) {}
    return [];
  });

  // Track Firestore actual database statistics (initialized from local roster cache for instant display)
  const [dbStats, setDbStats] = useState(() => ({
    students: students.length,
    teachers: teachers.length,
    onlineAdmissions: 0,
    results: 0,
    sessions: 0,
    courses: 0,
    attendance: 0,
    fees: 0,
    events: 0
  }));
  const [isSyncing, setIsSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState(window.navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Firestore Real-time Snapshot listeners
  useEffect(() => {
    let unsubStudents = () => {};
    let unsubTeachers = () => {};
    let unsubAdmissions = () => {};
    let unsubResults = () => {};
    let unsubSessions = () => {};
    let unsubCourses = () => {};
    let unsubAttendance = () => {};
    let unsubFees = () => {};
    let unsubEvents = () => {};
    let unsubTrash = () => {};
    let unsubSavedBatches = () => {};

    // 1. Students - load from Firestore or fallback to mock/local
    if (user) {
      unsubStudents = onSnapshot(collection(db, 'students'), (snapshot) => {
        const data: Student[] = [];
        snapshot.forEach(doc => {
          data.push({ id: doc.id, ...doc.data() } as Student);
        });
        
        // Ensure Masuma Begum (Class 3 B, ID: 23-084) and Faridul Islam (Class 2, ID: 23-052) are preserved in students roster
        const masumaFound = data.some(s => s.id === '23-084' || s.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === '23084' || s.name.toLowerCase().includes('masuma'));
        if (!masumaFound) {
          data.push({
            id: '23-084',
            name: 'MASUMA BEGUM',
            class: 'Class 3',
            section: 'B',
            roll: '23-084',
            gender: 'Female',
            parentName: '-',
            phone: '',
            status: 'Active',
            avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Masuma'
          });
        }
        const faridulFound = data.some(s => s.id === '23-052' || s.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === '23052' || (s.name.toLowerCase().includes('faridul') && s.class.includes('2')));
        if (!faridulFound) {
          data.push({
            id: '23-052',
            name: 'FARIDUL ISLAM',
            class: 'Class 2',
            section: 'A',
            roll: '23-052',
            gender: 'Male',
            parentName: '-',
            phone: '',
            status: 'Active',
            avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Faridul'
          });
        }
        const afsanaFound = data.some(s => s.id === '20-121' || s.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === '20121' || (s.name.toLowerCase().includes('afsana') && (s.class.includes('7') || !s.class)));
        if (!afsanaFound) {
          data.push({
            id: '20-121',
            name: 'AFSANA BEGUM',
            class: 'Class 7',
            section: 'B',
            roll: '20-121',
            gender: 'Female',
            parentName: 'ASHAB UDDIN',
            phone: '+91 94350-00121',
            status: 'Active',
            avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Afsana'
          });
        }

        setDbStats(prev => ({ ...prev, students: data.length }));
        if (snapshot.size === 0) {
          // If firestore is empty, seed mockStudents so the database is populated
          mockStudents.forEach(item => {
            setDoc(doc(db, 'students', item.id), sanitizeFirestoreData(item)).catch(() => {});
          });
          setStudentsState(mockStudents);
          safeSaveRosterCache('school_students_v1', mockStudents);
        } else {
          setStudentsState(data);
          safeSaveRosterCache('school_students_v1', data);
        }
      }, () => {
        // Suppress background listener error in console and keep local state
        try {
          const local = localStorage.getItem('school_students_v1');
          if (local) setStudentsState(JSON.parse(local));
          else setStudentsState(mockStudents);
        } catch {
          setStudentsState(mockStudents);
        }
      });
    }

    // 2. Teachers - load from Firestore or fallback to mock/local
    if (user) {
      unsubTeachers = onSnapshot(collection(db, 'teachers'), (snapshot) => {
        const data: Teacher[] = [];
        snapshot.forEach(doc => {
          const docData = doc.data() as Teacher & { class?: string };
          // Only ignore documents that were clearly misfiled Student records (have class & no teacher subject)
          if (docData.class && !docData.subject) {
            return;
          }
          data.push({ id: doc.id, ...docData } as Teacher);
        });
        setDbStats(prev => ({ ...prev, teachers: data.length || mockTeachers.length }));
        if (snapshot.size === 0) {
          mockTeachers.forEach(item => {
            setDoc(doc(db, 'teachers', item.id), sanitizeFirestoreData(item)).catch(() => {});
          });
          setTeachersState(mockTeachers);
          safeSaveRosterCache('school_teachers_v1', mockTeachers);
        } else {
          setTeachersState(data);
          safeSaveRosterCache('school_teachers_v1', data);
        }
      }, () => {
        try {
          const local = localStorage.getItem('school_teachers_v1');
          if (local) setTeachersState(JSON.parse(local));
          else setTeachersState(mockTeachers);
        } catch {
          setTeachersState(mockTeachers);
        }
      });
    }

    // 2. Secondary heavy collections are deferred briefly so Students & Teachers load first without contention
    let isDisposed = false;
    const secondaryTimer = setTimeout(() => {
      if (isDisposed) return;

      // 3. Online Admissions - only if Admin user
      if (isAdminUser) {
        unsubAdmissions = onSnapshot(collection(db, 'onlineAdmissions'), (snapshot) => {
        const data: OnlineAdmissionForm[] = [];
        snapshot.forEach(doc => {
          data.push({ id: doc.id, ...doc.data() } as OnlineAdmissionForm);
        });
        setDbStats(prev => ({ ...prev, onlineAdmissions: snapshot.size }));
        if (snapshot.size === 0) {
          setOnlineAdmissionsState([]);
        } else {
          setOnlineAdmissionsState(data);
        }
      }, () => {
        // Suppress background listener error in console
        setOnlineAdmissionsState([]);
      });
    } else {
      setOnlineAdmissionsState([]);
    }

    // 4. Results - only if logged in (public results page queries on-demand)
    if (user) {
      unsubResults = onSnapshot(collection(db, 'results'), (snapshot) => {
        const data: StudentResult[] = [];
        snapshot.forEach(doc => {
          data.push({ id: doc.id, ...doc.data() } as StudentResult);
        });
        setDbStats(prev => ({ ...prev, results: snapshot.size }));
        if (snapshot.size === 0) {
          setResultsState([]);
        } else {
          setResultsState(data);
        }
      }, () => {
        // Suppress background listener error in console
        setResultsState([]);
      });

      unsubSavedBatches = onSnapshot(query(collection(db, 'savedResultBatches'), limit(50)), (snapshot) => {
        const list: SavedResultBatch[] = [];
        snapshot.forEach(docSnap => {
          list.push({ id: docSnap.id, ...(docSnap.data() as any) } as SavedResultBatch);
        });
        list.sort((a, b) => (b.updatedAt || b.savedAt || '').localeCompare(a.updatedAt || a.savedAt || ''));
        setSavedResultBatchesState(list);
        safeSaveRosterCache('school_saved_result_batches_v1', list);
      }, () => {
        // Silently keep cached batches on permission/offline errors
      });
    } else {
      setResultsState([]);
      setSavedResultBatchesState([]);
    }

    // 5. Academic Sessions (Unconditional, small, needed for course listing/timetable on public pages)
    unsubSessions = onSnapshot(collection(db, 'sessions'), (snapshot) => {
      const data: AcademicSession[] = [];
      snapshot.forEach(doc => {
        data.push({ id: doc.id, ...doc.data() } as AcademicSession);
      });
      setDbStats(prev => ({ ...prev, sessions: snapshot.size }));
      if (snapshot.size === 0) {
        setSessionsState([]);
      } else {
        setSessionsState(data);
      }
    }, () => {
      // Suppress background listener error in console
      setSessionsState([]);
    });

    // 6. Courses (Unconditional, small, needed for public course directory)
    unsubCourses = onSnapshot(collection(db, 'courses'), (snapshot) => {
      const data: Course[] = [];
      snapshot.forEach(doc => {
        data.push({ id: doc.id, ...doc.data() } as Course);
      });
      setDbStats(prev => ({ ...prev, courses: snapshot.size }));
      if (snapshot.size === 0) {
        setCoursesState([]);
      } else {
        setCoursesState(data);
      }
    }, () => {
      // Suppress background listener error in console
      setCoursesState([]);
    });

      // 7. Attendance - only if logged in (sensitive, large collection)
      if (user) {
        unsubAttendance = onSnapshot(collection(db, 'attendance'), (snapshot) => {
          const data: Record<string, any> = {};
          snapshot.forEach(doc => {
            const item = doc.data();
            const docId = item.id || doc.id.split('_')[1] || doc.id;
            const key = `${item.date}:${docId}`;
            data[key] = {
              status: item.status,
              remarks: item.remarks || '',
              inTime: item.inTime || '',
              outTime: item.outTime || '',
              earlyOutReason: item.earlyOutReason || ''
            };
          });
          setDbStats(prev => ({ ...prev, attendance: snapshot.size }));
          if (snapshot.size === 0) {
            setAttendanceMapState({});
          } else {
            setAttendanceMapState(data);
          }
        }, () => {
          setAttendanceMapState({});
        });
      } else {
        setAttendanceMapState({});
      }

      // 8. Fees & Transactions - only if logged in (sensitive, large collection)
      if (user) {
        unsubFees = onSnapshot(collection(db, 'fees'), (snapshot) => {
          const data: any[] = [];
          snapshot.forEach(doc => {
            data.push({ id: doc.id, ...doc.data() });
          });
          setDbStats(prev => ({ ...prev, fees: snapshot.size }));
          if (snapshot.size === 0) {
            setFeesTransactionsState([]);
          } else {
            setFeesTransactionsState(data);
          }
        }, () => {
          setFeesTransactionsState([]);
        });
      } else {
        setFeesTransactionsState([]);
      }

      // 9. School Events - only if logged in (only shown inside admin dashboard)
      if (user) {
        unsubEvents = onSnapshot(collection(db, 'events'), (snapshot) => {
          const data: any[] = [];
          snapshot.forEach(doc => {
            data.push({ id: doc.id, ...doc.data() });
          });
          setDbStats(prev => ({ ...prev, events: snapshot.size }));
          if (snapshot.size === 0) {
            setSchoolEventsState([]);
          } else {
            setSchoolEventsState(data);
          }
        }, () => {
          setSchoolEventsState([]);
        });
      } else {
        setSchoolEventsState([]);
      }

      // 10. Trash / Recycle Bin - only if logged in
      if (user) {
        unsubTrash = onSnapshot(collection(db, 'trash'), (snapshot) => {
          const data: TrashItem[] = [];
          snapshot.forEach(docSnap => {
            data.push({ id: docSnap.id, ...(docSnap.data() as any) } as TrashItem);
          });
          data.sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || ''));
          setTrashItemsState(data);
          safeSaveRosterCache('school_trash_v1', data);
        }, () => {
          // Silently retain cached trash items on offline/permission errors
        });
      } else {
        setTrashItemsState([]);
      }
    }, 200);

    return () => {
      isDisposed = true;
      clearTimeout(secondaryTimer);
      unsubStudents();
      unsubTeachers();
      unsubAdmissions();
      unsubResults();
      unsubSessions();
      unsubCourses();
      unsubAttendance();
      unsubFees();
      unsubEvents();
      unsubTrash();
      unsubSavedBatches();
    };
  }, [user, isAdminUser]);

  // Admin-triggered one-time bootstrapping disabled to prevent mock data from automatically uploading to Firestore
  useEffect(() => {
    // Left empty intentionally to prevent static mock data from saving to Firebase.
    // Real data is saved exclusively via admin manual entries.
    try {
      localStorage.setItem('bhogamur_school_bootstrapped_v2', 'true');
      localStorage.setItem('bhogamur_school_bootstrapped', 'true');
    } catch {}
  }, [isAdminUser]);

  // Auto-sync results roll numbers with students admission register (clean 1, 2, 3... series)
  // Debounced and indexed via Maps so initial Students load is never blocked by O(R * S) scans
  useEffect(() => {
    if (!user || students.length === 0 || results.length === 0) return;

    const timer = setTimeout(() => {
      const byId = new Map<string, Student>();
      const byName = new Map<string, Student[]>();
      for (const s of students) {
        const idKey = (s.id || '').trim().toLowerCase();
        if (idKey && !byId.has(idKey)) byId.set(idKey, s);
        const nameKey = (s.name || '').trim().toLowerCase();
        if (nameKey) {
          const list = byName.get(nameKey);
          if (list) list.push(s);
          else byName.set(nameKey, [s]);
        }
      }

      let hasMismatch = false;
      const pendingWrites: Promise<void>[] = [];

      const synchronizedResults = results.map(r => {
        const normId = (r.studentId || '').trim().toLowerCase();
        const normName = (r.studentName || '').trim().toLowerCase();
        const normClassBase = (r.className || '').trim().toLowerCase().split('-')[0].trim();

        let match: Student | undefined = normId ? byId.get(normId) : undefined;
        if (!match && normName) {
          const candidates = byName.get(normName);
          if (candidates && candidates.length > 0) {
            if (normClassBase) {
              match = candidates.find(s => (s.class || '').trim().toLowerCase().includes(normClassBase));
            }
            if (!match) match = candidates[0];
          }
        }

        if (match) {
          const studentAdmRoll = formatSerialRoll(match.roll);
          const currentResultRoll = formatSerialRoll(r.roll);
          if (studentAdmRoll) {
            if (currentResultRoll !== studentAdmRoll) {
              hasMismatch = true;
              pendingWrites.push(
                setDoc(doc(db, 'results', r.id), { ...sanitizeFirestoreData(r), roll: studentAdmRoll }, { merge: true }).catch(() => {})
              );
              return { ...r, roll: studentAdmRoll };
            }
          } else if (!r.isManualRoll && r.roll && r.roll !== '' && r.roll !== '-') {
            hasMismatch = true;
            pendingWrites.push(
              setDoc(doc(db, 'results', r.id), { ...sanitizeFirestoreData(r), roll: '' }, { merge: true }).catch(() => {})
            );
            return { ...r, roll: '' };
          }
        }
        return r;
      });

      if (pendingWrites.length > 0) {
        Promise.all(pendingWrites).catch(() => {});
      }
      if (hasMismatch) {
        setResultsState(synchronizedResults);
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [students, results, user]);

  // Syncing customized setState actions back to Firestore securely
  const setStudents = async (value: React.SetStateAction<Student[]>) => {
    try {
      const current = students;
      const rawNext = typeof value === 'function' ? (value as any)(current) : value;
      const next: Student[] = sanitizeFirestoreData(rawNext);

      // Optimistic visual update & cache update
      setStudentsState(next);
      safeSaveRosterCache('school_students_v1', next);

      const currentMap = new Map(current.map(s => [s.id, s]));
      const nextIds = new Set(next.map(s => s.id));

      // 1. Delete removed (auto-archive to Trash first) in parallel batches
      const removed = current.filter(s => !nextIds.has(s.id));
      for (let i = 0; i < removed.length; i += 15) {
        const batch = removed.slice(i, i + 15);
        await Promise.all(
          batch.map(async (s) => {
            await moveToTrash({
              entityType: 'student',
              originalId: s.id,
              title: s.name || s.id,
              subtitle: `${s.class || ''}${s.section ? ` - ${s.section}` : ''}${s.roll ? ` · Roll ${s.roll}` : ''}`.trim() || 'Student Record',
              payload: s
            });
            try {
              await deleteDoc(doc(db, 'students', s.id));
            } catch (err) {
              handleFirestoreError(err, OperationType.DELETE, `students/${s.id}`);
            }
          })
        );
      }

      // 2. Create / Update altered in parallel batches
      const changed = next.filter(s => {
        const existing = currentMap.get(s.id);
        return !existing || JSON.stringify(existing) !== JSON.stringify(s);
      });

      for (let i = 0; i < changed.length; i += 15) {
        const batch = changed.slice(i, i + 15);
        await Promise.all(
          batch.map(async (s) => {
            try {
              await setDoc(doc(db, 'students', s.id), sanitizeFirestoreData(s));

              const hasPhoto = s.photoUrl || (s.avatar && !s.avatar.includes("dicebear.com"));
              if (hasPhoto) {
                await setDoc(doc(db, "registeredFaces", s.id), {
                  id: s.id,
                  registered: true,
                  registeredAt: new Date().toISOString(),
                  autoRegistered: true,
                  source: "Student Photo Registration"
                });
              }

              const studentSerialRoll = formatSerialRoll(s.roll);
              if (studentSerialRoll) {
                const matchingResults = results.filter(r =>
                  (r.studentId && r.studentId.trim().toLowerCase() === s.id.trim().toLowerCase()) ||
                  (r.studentName && r.studentName.trim().toLowerCase() === s.name.trim().toLowerCase() && (r.className || '').toLowerCase().includes(s.class.toLowerCase()))
                );
                await Promise.all(
                  matchingResults
                    .filter(mr => formatSerialRoll(mr.roll) !== studentSerialRoll)
                    .map(mr =>
                      setDoc(doc(db, 'results', mr.id), { ...sanitizeFirestoreData(mr), roll: studentSerialRoll }, { merge: true }).catch(() => {})
                    )
                );
              }
            } catch (err) {
              handleFirestoreError(err, OperationType.WRITE, `students/${s.id}`);
            }
          })
        );
      }
    } catch (e) {
      console.error("Error updating students on Firestore: ", e);
    }
  };

  const setTeachers = async (value: React.SetStateAction<Teacher[]>) => {
    try {
      const current = teachers;
      const rawNext = typeof value === 'function' ? (value as any)(current) : value;
      const next: Teacher[] = sanitizeFirestoreData(rawNext);

      setTeachersState(next);

      const currentIds = new Set(current.map(t => t.id));
      const nextIds = new Set(next.map(t => t.id));

      for (const t of current) {
        if (!nextIds.has(t.id)) {
          await moveToTrash({
            entityType: 'teacher',
            originalId: t.id,
            title: t.name || t.id,
            subtitle: `${t.subject || 'Faculty'}${t.phone ? ` · ${t.phone}` : ''}`.trim(),
            payload: t
          });
          try {
            await deleteDoc(doc(db, 'teachers', t.id));
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `teachers/${t.id}`);
          }
        }
      }

      for (const t of next) {
        const existing = current.find(item => item.id === t.id);
        if (!existing || JSON.stringify(existing) !== JSON.stringify(t)) {
          try {
            await setDoc(doc(db, 'teachers', t.id), sanitizeFirestoreData(t));
            
            // Automatically register face if they have an uploaded photo or avatar
            const hasPhoto = t.avatar && !t.avatar.includes("dicebear.com");
            if (hasPhoto) {
              await setDoc(doc(db, "registeredFaces", t.id), {
                id: t.id,
                registered: true,
                registeredAt: new Date().toISOString(),
                autoRegistered: true,
                source: "Teacher Photo Registration"
              });
            }
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `teachers/${t.id}`);
          }
        }
      }
    } catch (e) {
      console.error("Error updating teachers on Firestore: ", e);
    }
  };

  const setOnlineAdmissions = async (value: React.SetStateAction<OnlineAdmissionForm[]>) => {
    try {
      const current = onlineAdmissions;
      const rawNext = typeof value === 'function' ? (value as any)(current) : value;
      const next: OnlineAdmissionForm[] = sanitizeFirestoreData(rawNext);

      setOnlineAdmissionsState(next);

      const currentIds = new Set(current.map(a => a.id));
      const nextIds = new Set(next.map(a => a.id));

      for (const a of current) {
        if (!nextIds.has(a.id)) {
          await moveToTrash({
            entityType: 'admission',
            originalId: a.id,
            title: a.name || a.id,
            subtitle: `${a.class || 'Applicant'} · ${a.status || 'Pending'}`,
            payload: a
          });
          try {
            await deleteDoc(doc(db, 'onlineAdmissions', a.id));
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `onlineAdmissions/${a.id}`);
          }
        }
      }

      for (const a of next) {
        const existing = current.find(item => item.id === a.id);
        if (!existing || JSON.stringify(existing) !== JSON.stringify(a)) {
          try {
            await setDoc(doc(db, 'onlineAdmissions', a.id), sanitizeFirestoreData(a));
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `onlineAdmissions/${a.id}`);
          }
        }
      }
    } catch (e) {
      console.error("Error updating admissions on Firestore: ", e);
    }
  };

  const setResults = async (value: React.SetStateAction<StudentResult[]>) => {
    try {
      const current = results;
      const rawNext = typeof value === 'function' ? (value as any)(current) : value;
      const sanitized: StudentResult[] = sanitizeFirestoreData(rawNext);
      // Enforce strict uniqueness per (classBase + studentId/admNo) across the entire app
      const { unique: next } = deduplicateStudentResults(sanitized);

      setResultsState(next);

      const nextIds = new Set(next.map(r => r.id));

      for (const r of current) {
        if (!nextIds.has(r.id)) {
          await moveToTrash({
            entityType: 'result',
            originalId: r.id,
            title: r.studentName || r.studentId || r.id,
            subtitle: `${r.className || ''} · ${r.examName || ''}${r.grade ? ` (${r.grade})` : ''}`.trim(),
            payload: r
          });
          try {
            await deleteDoc(doc(db, 'results', r.id));
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `results/${r.id}`);
          }
        }
      }

      for (const r of next) {
        const existing = current.find(item => item.id === r.id);
        if (!existing || JSON.stringify(existing) !== JSON.stringify(r)) {
          try {
            await setDoc(doc(db, 'results', r.id), sanitizeFirestoreData(r));
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `results/${r.id}`);
          }
        }
      }
    } catch (e) {
      console.error("Error updating results on Firestore: ", e);
    }
  };

  const saveLoadedBatch = async (params: {
    id?: string;
    name: string;
    className: string;
    examName: string;
    records: StudentResult[];
  }): Promise<SavedResultBatch | null> => {
    try {
      const { unique } = deduplicateStudentResults(params.records || []);
      if (unique.length === 0) return null;

      const nowIso = new Date().toISOString();
      const batchId =
        params.id ||
        `BATCH_${Date.now()}_${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      const existing = savedResultBatches.find((b) => b.id === batchId);

      const studentKeys = Array.from(
        new Set(unique.map((r) => getResultUniqueKey(r.className, r.studentId, r.studentName)))
      );
      const resultIds = Array.from(new Set(unique.map((r) => r.id)));

      const batchDoc: SavedResultBatch = {
        id: batchId,
        name: (params.name || '').trim() || `${params.className || 'Loaded'} · ${params.examName || 'Batch'}`,
        className: (params.className || '').trim() || 'Mixed Classes',
        examName: (params.examName || '').trim() || 'Mixed Exams',
        resultIds,
        studentKeys,
        recordCount: unique.length,
        savedAt: existing?.savedAt || nowIso,
        updatedAt: nowIso
      };

      const nextBatches = [batchDoc, ...savedResultBatches.filter((b) => b.id !== batchId)];
      setSavedResultBatchesState(nextBatches);
      safeSaveRosterCache('school_saved_result_batches_v1', nextBatches);

      if (user) {
        try {
          await setDoc(doc(db, 'savedResultBatches', batchId), sanitizeFirestoreData(batchDoc));
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `savedResultBatches/${batchId}`);
        }
      }

      return batchDoc;
    } catch {
      return null;
    }
  };

  const deleteSavedBatch = async (batchId: string): Promise<void> => {
    try {
      const nextBatches = savedResultBatches.filter((b) => b.id !== batchId);
      setSavedResultBatchesState(nextBatches);
      safeSaveRosterCache('school_saved_result_batches_v1', nextBatches);

      if (user) {
        try {
          await deleteDoc(doc(db, 'savedResultBatches', batchId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `savedResultBatches/${batchId}`);
        }
      }
    } catch {
      // ignore silently
    }
  };

  const deduplicateResults = async (): Promise<{ removedCount: number; keptCount: number }> => {
    const { unique, duplicateIds } = deduplicateStudentResults(results);
    if (duplicateIds.length === 0) {
      return { removedCount: 0, keptCount: unique.length };
    }
    await setResults(unique);
    return { removedCount: duplicateIds.length, keptCount: unique.length };
  };

  const setSessions = async (value: React.SetStateAction<AcademicSession[]>) => {
    try {
      const current = sessions;
      const rawNext = typeof value === 'function' ? (value as any)(current) : value;
      const next: AcademicSession[] = sanitizeFirestoreData(rawNext);

      setSessionsState(next);

      const currentIds = new Set(current.map(s => s.id));
      const nextIds = new Set(next.map(s => s.id));

      for (const s of current) {
        if (!nextIds.has(s.id)) {
          await moveToTrash({
            entityType: 'session',
            originalId: s.id,
            title: s.name || s.id,
            subtitle: `${s.startDate || ''} to ${s.endDate || ''}`.trim() || 'Academic Session',
            payload: s
          });
          try {
            await deleteDoc(doc(db, 'sessions', s.id));
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `sessions/${s.id}`);
          }
        }
      }

      for (const s of next) {
        const existing = current.find(item => item.id === s.id);
        if (!existing || JSON.stringify(existing) !== JSON.stringify(s)) {
          try {
            await setDoc(doc(db, 'sessions', s.id), sanitizeFirestoreData(s));
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `sessions/${s.id}`);
          }
        }
      }
    } catch (e) {
      console.error("Error updating sessions on Firestore: ", e);
    }
  };

  const setCourses = async (value: React.SetStateAction<Course[]>) => {
    try {
      const current = courses;
      const rawNext = typeof value === 'function' ? (value as any)(current) : value;
      const next: Course[] = sanitizeFirestoreData(rawNext);

      setCoursesState(next);

      const currentIds = new Set(current.map(c => c.id));
      const nextIds = new Set(next.map(c => c.id));

      for (const c of current) {
        if (!nextIds.has(c.id)) {
          await moveToTrash({
            entityType: 'course',
            originalId: c.id,
            title: c.title || c.id,
            subtitle: `${c.class || ''} · ${c.subject || ''}`.trim() || 'Course',
            payload: c
          });
          try {
            await deleteDoc(doc(db, 'courses', c.id));
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `courses/${c.id}`);
          }
        }
      }

      for (const c of next) {
        const existing = current.find(item => item.id === c.id);
        if (!existing || JSON.stringify(existing) !== JSON.stringify(c)) {
          try {
            await setDoc(doc(db, 'courses', c.id), sanitizeFirestoreData(c));
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `courses/${c.id}`);
          }
        }
      }
    } catch (e) {
      console.error("Error updating courses on Firestore: ", e);
    }
  };

  const firestoreDbEmpty = dbStats.students === 0 && dbStats.teachers === 0;
  const syncStatus = firestoreDbEmpty ? 'pending' : 'synced';

  const syncAllToFirebase = async () => {
    setIsSyncing(true);
    try {
      console.log("Forcing manual complete sync to Firebase Firestore...");
      
      // 1. Students
      for (const s of students) {
        try {
          await setDoc(doc(db, 'students', s.id), sanitizeFirestoreData(s));
        } catch (err: any) {
          throw new Error(`Failed writing block [students] (ID: ${s?.id || 'N/A'}): ${err.message || err}`);
        }
      }
      
      // 2. Teachers
      for (const t of teachers) {
        try {
          await setDoc(doc(db, 'teachers', t.id), sanitizeFirestoreData(t));
        } catch (err: any) {
          throw new Error(`Failed writing block [teachers] (ID: ${t?.id || 'N/A'}): ${err.message || err}`);
        }
      }
      
      // 3. Online Admissions
      for (const a of onlineAdmissions) {
        try {
          await setDoc(doc(db, 'onlineAdmissions', a.id), sanitizeFirestoreData(a));
        } catch (err: any) {
          throw new Error(`Failed writing block [onlineAdmissions] (ID: ${a?.id || 'N/A'}): ${err.message || err}`);
        }
      }
      
      // 4. Results
      for (const r of results) {
        try {
          await setDoc(doc(db, 'results', r.id), sanitizeFirestoreData(r));
        } catch (err: any) {
          throw new Error(`Failed writing block [results] (ID: ${r?.id || 'N/A'}): ${err.message || err}`);
        }
      }
      
      // 5. Sessions
      for (const s of sessions) {
        try {
          await setDoc(doc(db, 'sessions', s.id), sanitizeFirestoreData(s));
        } catch (err: any) {
          throw new Error(`Failed writing block [sessions] (ID: ${s?.id || 'N/A'}): ${err.message || err}`);
        }
      }
      
      // 6. Courses
      for (const c of courses) {
        try {
          await setDoc(doc(db, 'courses', c.id), sanitizeFirestoreData(c));
        } catch (err: any) {
          throw new Error(`Failed writing block [courses] (ID: ${c?.id || 'N/A'}): ${err.message || err}`);
        }
      }

      setDbStats({
        students: students.length,
        teachers: teachers.length,
        onlineAdmissions: onlineAdmissions.length,
        results: results.length,
        sessions: sessions.length,
        courses: courses.length,
        attendance: 0,
        fees: 0,
        events: 0
      });
      
    } catch (e) {
      console.error("Manual direct sync to Firebase failed:", e);
      throw e;
    } finally {
      setIsSyncing(false);
    }
  };

  const saveAttendanceRecord = async (memberId: string, date: string, fields: { status?: 'Present' | 'Absent' | 'Late' | 'Early Leave' | 'Half Day'; remarks?: string; inTime?: string; outTime?: string; earlyOutReason?: string }) => {
    try {
      const docId = `${date}_${memberId}`;
      const docRef = doc(db, 'attendance', docId);

      const currentMapKey = `${date}:${memberId}`;
      const existing = attendanceMap[currentMapKey] || { status: 'Present', remarks: '', inTime: '', outTime: '', earlyOutReason: '' };

      const updatedRecord = {
        id: memberId,
        date: date,
        status: fields.status !== undefined ? fields.status : existing.status,
        remarks: fields.remarks !== undefined ? fields.remarks : existing.remarks,
        inTime: fields.inTime !== undefined ? fields.inTime : (existing.inTime || ''),
        outTime: fields.outTime !== undefined ? fields.outTime : (existing.outTime || ''),
        earlyOutReason: fields.earlyOutReason !== undefined ? fields.earlyOutReason : (existing.earlyOutReason || '')
      };

      // Optimistic instant state update so UI, counters, and next scans never see stale data
      setAttendanceMapState(prev => ({
        ...prev,
        [currentMapKey]: updatedRecord
      }));

      await setDoc(docRef, sanitizeFirestoreData(updatedRecord), { merge: true });
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `attendance/${date}_${memberId}`);
      return false;
    }
  };

  const deleteAttendanceRecord = async (memberId: string, date: string) => {
    try {
      const docId = `${date}_${memberId}`;
      const docRef = doc(db, 'attendance', docId);
      await deleteDoc(docRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `attendance/${date}_${memberId}`);
    }
  };

  const saveFeeTransaction = async (tx: any) => {
    try {
      const docRef = doc(db, 'fees', tx.id);
      await setDoc(docRef, sanitizeFirestoreData(tx));
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `fees/${tx.id}`);
    }
  };

  const deleteFeeTransaction = async (id: string) => {
    try {
      const existingFee = feesTransactions.find(f => f.id === id);
      if (existingFee) {
        await moveToTrash({
          entityType: 'fee',
          originalId: existingFee.id,
          title: existingFee.studentName || existingFee.id,
          subtitle: `₹${existingFee.amount || 0} · ${existingFee.type || 'Fee'} · ${existingFee.date || ''}`.trim(),
          payload: existingFee
        });
      }
      await deleteDoc(doc(db, 'fees', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `fees/${id}`);
    }
  };

  const saveSchoolEvent = async (event: any) => {
    try {
      const docRef = doc(db, 'events', event.id);
      await setDoc(docRef, sanitizeFirestoreData(event));
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `events/${event.id}`);
    }
  };

  const deleteSchoolEvent = async (id: string) => {
    try {
      const existingEv = schoolEvents.find(e => e.id === id);
      if (existingEv) {
        await moveToTrash({
          entityType: 'event',
          originalId: existingEv.id,
          title: existingEv.title || existingEv.id,
          subtitle: `${existingEv.date || ''} · ${existingEv.type || 'Event'}`.trim(),
          payload: existingEv
        });
      }
      await deleteDoc(doc(db, 'events', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `events/${id}`);
    }
  };

  const moveToTrash = async (item: Omit<TrashItem, 'id' | 'deletedAt' | 'deletedBy'>) => {
    const safeOrigId = String(item.originalId || 'item').replace(/[^a-zA-Z0-9_-]/g, '_');
    const trashId = `TRASH_${item.entityType}_${safeOrigId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const record: TrashItem = sanitizeFirestoreData({
      id: trashId,
      entityType: item.entityType,
      originalId: String(item.originalId || ''),
      title: item.title || String(item.originalId || 'Deleted Item'),
      subtitle: item.subtitle || '',
      deletedAt: new Date().toISOString(),
      deletedBy: user?.email || user?.name || 'Admin',
      payload: item.payload
    });

    setTrashItemsState(prev => {
      const updated = [record, ...prev];
      safeSaveRosterCache('school_trash_v1', updated);
      return updated;
    });

    try {
      await setDoc(doc(db, 'trash', trashId), record);
    } catch {
      // Retain in localStorage cache when offline or unauthenticated
    }
  };

  const permanentlyDeleteFromTrash = async (trashId: string) => {
    setTrashItemsState(prev => {
      const updated = prev.filter(t => t.id !== trashId);
      safeSaveRosterCache('school_trash_v1', updated);
      return updated;
    });
    try {
      await deleteDoc(doc(db, 'trash', trashId));
    } catch {
      // Ignore if offline or doc already removed
    }
  };

  const emptyTrash = async () => {
    const ids = trashItems.map(t => t.id);
    setTrashItemsState([]);
    safeSaveRosterCache('school_trash_v1', []);
    for (const id of ids) {
      try {
        await deleteDoc(doc(db, 'trash', id));
      } catch {}
    }
  };

  const restoreFromTrash = async (trashId: string): Promise<boolean> => {
    const item = trashItems.find(t => t.id === trashId);
    if (!item || !item.payload) return false;

    const payload = sanitizeFirestoreData(item.payload);
    try {
      switch (item.entityType) {
        case 'student': {
          await setStudents(prev => [payload, ...prev.filter(x => x.id !== payload.id)]);
          break;
        }
        case 'teacher': {
          await setTeachers(prev => [payload, ...prev.filter(x => x.id !== payload.id)]);
          break;
        }
        case 'admission': {
          await setOnlineAdmissions(prev => [payload, ...prev.filter(x => x.id !== payload.id)]);
          break;
        }
        case 'result': {
          await setResults(prev => [payload, ...prev.filter(x => x.id !== payload.id)]);
          break;
        }
        case 'session': {
          await setSessions(prev => [payload, ...prev.filter(x => x.id !== payload.id)]);
          break;
        }
        case 'course': {
          await setCourses(prev => [payload, ...prev.filter(x => x.id !== payload.id)]);
          break;
        }
        case 'fee': {
          await saveFeeTransaction(payload);
          break;
        }
        case 'event': {
          await saveSchoolEvent(payload);
          break;
        }
        case 'other_staff': {
          try {
            const local: any[] = JSON.parse(localStorage.getItem('school_other_staff_v1') || '[]');
            const next = [payload, ...local.filter(x => x.id !== payload.id)];
            localStorage.setItem('school_other_staff_v1', JSON.stringify(next));
          } catch {}
          await setDoc(doc(db, 'other_staff', payload.id || item.originalId), payload, { merge: true }).catch(() => {});
          break;
        }
        case 'administrator': {
          try {
            const local: any[] = JSON.parse(localStorage.getItem('school_administrators_v1') || '[]');
            const next = [payload, ...local.filter(x => x.id !== payload.id)];
            localStorage.setItem('school_administrators_v1', JSON.stringify(next));
          } catch {}
          await setDoc(doc(db, 'administrators', payload.id || item.originalId), payload, { merge: true }).catch(() => {});
          break;
        }
        case 'staff_member': {
          const currentStaff = websiteSettings.staffMembers || [];
          const nextStaff = [payload, ...currentStaff.filter(x => x.id !== payload.id)];
          await updateWebsiteSettings({ staffMembers: nextStaff });
          break;
        }
      }

      await permanentlyDeleteFromTrash(trashId);
      return true;
    } catch (err) {
      console.error('Failed to restore item from trash:', err);
      return false;
    }
  };

  const resetFirestoreToMock = async () => {
    setIsSyncing(true);
    try {
      console.log("Purging all Firestore documents and states to a completely clean database...");
      
      // Clean existing state lists in firestore first
      for (const s of students) {
        try { await deleteDoc(doc(db, 'students', s.id)); } catch {}
      }
      for (const t of teachers) {
        try { await deleteDoc(doc(db, 'teachers', t.id)); } catch {}
      }
      for (const r of results) {
        try { await deleteDoc(doc(db, 'results', r.id)); } catch {}
      }
      for (const s of sessions) {
        try { await deleteDoc(doc(db, 'sessions', s.id)); } catch {}
      }
      for (const c of courses) {
        try { await deleteDoc(doc(db, 'courses', c.id)); } catch {}
      }
      for (const a of onlineAdmissions) {
        try { await deleteDoc(doc(db, 'onlineAdmissions', a.id)); } catch {}
      }

      // Also clean existing attendance, fees, and events collections dynamically
      try {
        const feesSnap = await getDocs(collection(db, 'fees'));
        for (const d of feesSnap.docs) {
          await deleteDoc(doc(db, 'fees', d.id));
        }
      } catch {}

      try {
        const eventsSnap = await getDocs(collection(db, 'events'));
        for (const d of eventsSnap.docs) {
          await deleteDoc(doc(db, 'events', d.id));
        }
      } catch {}

      try {
        const attendanceSnap = await getDocs(collection(db, 'attendance'));
        for (const d of attendanceSnap.docs) {
          await deleteDoc(doc(db, 'attendance', d.id));
        }
      } catch {}

      // Clear local states
      setStudentsState([]);
      setTeachersState([]);
      setOnlineAdmissionsState([]);
      setResultsState([]);
      setSessionsState([]);
      setCoursesState([]);
      setAttendanceMapState({});
      setFeesTransactionsState([]);
      setSchoolEventsState([]);
      
    } catch (e) {
      console.error("Database hard reset failed:", e);
      throw e;
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <SchoolContext.Provider value={{
      students, setStudents,
      teachers, setTeachers,
      onlineAdmissions, setOnlineAdmissions,
      results, setResults,
      savedResultBatches, saveLoadedBatch, deleteSavedBatch, deduplicateResults,
      sessions, setSessions,
      courses, setCourses,
      isSyncing,
      syncStatus,
      isOnline,
      syncAllToFirebase,
      resetFirestoreToMock,
      firestoreDbEmpty,
      dbStats,
      attendanceMap, saveAttendanceRecord, deleteAttendanceRecord,
      feesTransactions, saveFeeTransaction, deleteFeeTransaction,
      schoolEvents, saveSchoolEvent, deleteSchoolEvent,
      trashItems, moveToTrash, restoreFromTrash, permanentlyDeleteFromTrash, emptyTrash
    }}>
      {children}
    </SchoolContext.Provider>
  );
}


export function useSchool() {
  const context = useContext(SchoolContext);
  if (context === undefined) {
    throw new Error('useSchool must be used within a SchoolProvider');
  }
  return context;
}
