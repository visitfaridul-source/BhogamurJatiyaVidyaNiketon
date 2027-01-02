import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { db, auth } from '../firebase';
import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';

export interface WebsiteStaffMember {
  id: string;
  name: string;
  gender?: string;
  role: string;
  bio: string;
  imageUrl: string;
  email?: string;
  phone?: string;
  facebookUrl?: string;
  linkedinUrl?: string;
}

export interface PromoVideo {
  id: string;
  title: string;
  description: string;
  embedUrl: string;
}

export interface SchoolUpdate {
  id: string;
  title: string;
  date: string;
  description: string;
  imageUrl?: string;
  isImportant?: boolean;
}

export interface Topper {
  id: string;
  name: string;
  rank: string;
  percentage: string;
  stream: string;
  imageUrl?: string;
  year: string;
}

export interface TimetableSlot {
  id: string;
  classId: string;
  day: string;
  period?: string;
  time: string;
  subject: string;
  teacher: string;
  room: string;
  type: string;
}

export interface AnnouncementAudioItem {
  id: string;
  text: string;
  enabled: boolean;
  audioMode?: 'none' | 'custom';
  audioMimeType?: string;
  audioFileName?: string;
  audioChunks?: number;
  audioSizeBytes?: number;
  audioDurationSec?: number;
  audioUpdatedAt?: number;
  source?: 'upload' | 'recorded';
}

export const DEFAULT_MORNING_ASSEMBLY_TEXT =
  'সুপ্ৰভাত, সকলোকে। মৰমৰ ছাত্ৰ-ছাত্ৰীসকল, অনুগ্ৰহ কৰি অলপ মনোযোগ দিবা। পুৱাৰ প্ৰাৰ্থনা সভা আৰম্ভ কৰাৰ পূৰ্বে আমি সকলোৱে কথা-বতৰা বন্ধ কৰি নিজৰ মনটোক স্থিৰ কৰোঁ আহা। মই সকলো ছাত্ৰ-ছাত্ৰীক বিনম্ৰ অনুৰোধ জনাইছোঁ যে তোমালোকে পোন হৈ থিয় হোৱা, কান্ধ দুটা চিধা কৰা আৰু নিজৰ মাজৰ ব্যৱধানটো ঠিক কৰি প্ৰতিটো শাৰী সুন্দৰ, শৃংখলাবদ্ধ আৰু সমানকৈ সজাই লোৱা। সন্মুখৰ শাৰীৰ পৰা একেবাৰে শেষৰ শাৰীলৈকে গোটেই খেলপথাৰখনত এক শান্ত নিস্তব্ধতা বিৰাজ কৰক। শৃংখলা আৰু শ্ৰদ্ধাৰেহে উৎকৰ্ষতাৰ আৰম্ভণি হয়—গতিকে আহা, আমি সকলোৱে নিৰৱতা বজাই ৰাখি একাগ্র মন আৰু কৃতজ্ঞ হৃদয়েৰে আমাৰ পুৱাৰ প্ৰাৰ্থনা আৰম্ভ কৰোঁ।';

export const DEFAULT_LEISURE_ANNOUNCEMENT_TEXT =
  'সন্মানীয় শিক্ষক-শিক্ষয়ত্ৰীসকল আৰু মৰমৰ ছাত্ৰ-ছাত্ৰীসকল, অনুগ্ৰহ কৰি মনোযোগ দিব। জিৰণিৰ সময়ছোৱাত সকলো দায়িত্বশীল শিক্ষকক খেলপথাৰ, বাৰাণ্ডা আৰু ছাঁয়াযুক্ত ঠাইসমূহত দৃষ্টি ৰাখিবলৈ বিনম্ৰ অনুৰোধ জনালোঁ। ছাত্ৰ-ছাত্ৰীসকলে নিৰাপদভাৱে খেল-ধেমালি কৰক আৰু কোনো ধৰণৰ দুষ্টালি বা বিশৃংখলতাৰ পৰা আঁতৰি থাকক।';

export const DEFAULT_DISMISSAL_ANNOUNCEMENT_TEXT =
  'সন্মানীয় শিক্ষক-শিক্ষয়ত্ৰীসকল আৰু মৰমৰ ছাত্ৰ-ছাত্ৰীসকল, অনুগ্ৰহ কৰি মনোযোগ দিব। আজিৰ পাঠদান সমাপ্ত হৈছে। দায়িত্বশীল শিক্ষকসকলক মূল গেট, বাৰাণ্ডা, বাছ-ষ্টপ আৰু শ্ৰেণীকক্ষসমূহ খালী নোহোৱালৈকে তদাৰকী কৰিবলৈ বিনম্ৰ অনুৰোধ জনালোঁ। ছাত্ৰ-ছাত্ৰীসকলে শান্তভাৱে শাৰী পাতি ওলাই যাওক, ভিৰ বা দৌৰাদৌৰি নকৰিব আৰু নিৰাপদে ঘৰলৈ উভতি যাওক।';

export const DEFAULT_PERIOD_CHANGE_TEXT =
  'সন্মানীয় শিক্ষক-শিক্ষয়ত্ৰীসকল আৰু মৰমৰ ছাত্ৰ-ছাত্ৰীসকল, অনুগ্ৰহ কৰি মনোযোগ দিব। এইটো ঘণ্টা সমাপ্ত হৈছে। সকলোৱে শান্তভাৱে পৰৱৰ্তী পাঠদানৰ বাবে সাজু হওক আৰু দায়িত্বশীল শিক্ষকসকলক নিজৰ শ্ৰেণীকক্ষলৈ আগবাঢ়ি যাবলৈ বিনম্ৰ অনুৰোধ জনালোঁ।';

export interface SubstituteDisplayConfig {
  autoAssignSubstitute: boolean;
  preferSameSubject: boolean;
  balanceWorkload: boolean;
  showLiveTeacherDisplay: boolean;
  showAbsentTeacherSlider: boolean;
  absentSlideIntervalSec: number;
  showFreeTeachersStrip: boolean;
  manualAbsentByDate: Record<string, string[]>;
  substituteOverrides: Record<string, string>;
  enforceWingExclusion: boolean;
  primaryMaxTeacherNames: string[];
  upperBlockedClasses: string[];
  teacherExcludedClasses: Record<string, string[]>;
  principalAnnouncementEnabled: boolean;
  principalAnnouncementAutoSound: boolean;
  principalAnnouncementTitle: string;
  principalAnnouncements: string[];
  announcementItems?: AnnouncementAudioItem[];
  principalAnnouncementIntervalSec: number;
  proxyPaEnabled?: boolean;
  proxyPaRepeatCount?: number;
  proxyPaChime?: 'airport' | 'bell' | 'announcement';
  proxyPaAccent?: 'en-us' | 'en';
  proxyPaShowPopup?: boolean;
  morningAssemblyEnabled?: boolean;
  morningAssemblyTime?: string;
  morningAssemblyChime?: 'airport' | 'bell' | 'announcement' | 'none';
  morningAssemblyText?: string;
  leisureAnnouncementEnabled?: boolean;
  leisureAnnouncementIntervalMin?: number;
  leisureAnnouncementChime?: 'airport' | 'bell' | 'announcement' | 'none';
  leisureAnnouncementText?: string;
  leisureStartTime?: string;
  leisureEndTime?: string;
  dismissalAnnouncementEnabled?: boolean;
  dismissalAnnouncementTime?: string;
  dismissalAnnouncementChime?: 'airport' | 'bell' | 'announcement' | 'none';
  dismissalAnnouncementText?: string;
  dismissalRepeatCount?: number;
  periodChangeAnnouncementEnabled?: boolean;
  periodChangeAnnouncementChime?: 'airport' | 'bell' | 'announcement' | 'none';
  periodChangeAnnouncementText?: string;
}

export const DEFAULT_UPPER_BLOCKED_CLASSES = [
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
];

export const DEFAULT_ANNOUNCEMENT_ITEMS: AnnouncementAudioItem[] = [
  {
    id: 'default-en-welcome',
    text: 'Welcome — wishing the students and teachers a disciplined and productive day.',
    enabled: true,
    audioMode: 'none',
  },
  {
    id: 'default-as-welcome',
    text: 'স্বাগতম — ছাত্ৰ-ছাত্ৰী আৰু শিক্ষক-শিক্ষয়িত্ৰীলৈ এটি শৃংখলাবদ্ধ আৰু ফলপ্ৰসূ দিনৰ শুভেচ্ছা জনালোঁ।',
    enabled: true,
    audioMode: 'none',
  },
];

export const DEFAULT_SUBSTITUTE_DISPLAY_CONFIG: SubstituteDisplayConfig = {
  autoAssignSubstitute: true,
  preferSameSubject: true,
  balanceWorkload: true,
  showLiveTeacherDisplay: true,
  showAbsentTeacherSlider: true,
  absentSlideIntervalSec: 5,
  showFreeTeachersStrip: true,
  manualAbsentByDate: {},
  substituteOverrides: {},
  enforceWingExclusion: true,
  primaryMaxTeacherNames: [],
  upperBlockedClasses: DEFAULT_UPPER_BLOCKED_CLASSES,
  teacherExcludedClasses: {},
  principalAnnouncementEnabled: true,
  principalAnnouncementAutoSound: true,
  principalAnnouncementTitle: 'Announcement',
  principalAnnouncements: DEFAULT_ANNOUNCEMENT_ITEMS.map((item) => item.text),
  announcementItems: DEFAULT_ANNOUNCEMENT_ITEMS,
  principalAnnouncementIntervalSec: 10,
  proxyPaEnabled: true,
  proxyPaRepeatCount: 2,
  proxyPaChime: 'airport',
  proxyPaAccent: 'en-us',
  proxyPaShowPopup: true,
  morningAssemblyEnabled: true,
  morningAssemblyTime: '08:45',
  morningAssemblyChime: 'airport',
  morningAssemblyText: DEFAULT_MORNING_ASSEMBLY_TEXT,
  leisureAnnouncementEnabled: true,
  leisureAnnouncementIntervalMin: 5,
  leisureAnnouncementChime: 'bell',
  leisureAnnouncementText: DEFAULT_LEISURE_ANNOUNCEMENT_TEXT,
  leisureStartTime: '',
  leisureEndTime: '',
  dismissalAnnouncementEnabled: true,
  dismissalAnnouncementTime: '',
  dismissalAnnouncementChime: 'bell',
  dismissalAnnouncementText: DEFAULT_DISMISSAL_ANNOUNCEMENT_TEXT,
  dismissalRepeatCount: 1,
  periodChangeAnnouncementEnabled: true,
  periodChangeAnnouncementChime: 'bell',
  periodChangeAnnouncementText: DEFAULT_PERIOD_CHANGE_TEXT,
};

export interface OnlineClassEvent {
  id: string;
  subject: string;
  class: string;
  teacher: string;
  time: string;
  students: number;
  meetLink: string;
}

export interface FeeStructureItem {
  id: string;
  class: string;
  admissionFee: string;
  tuitionFee: string;
  annualFee: string;
  totalAnnual: string;
}

export interface FeeStructureTier {
  id: string;
  tierName: string;
  tierSubtitle: string;
  items: FeeStructureItem[];
}

export interface WhatsAppNotificationConfig {
  defaultCountryCode: string;
  senderName: string;
  enableLiveChatSimulation: boolean;
  allowLiveWhatsAppChat: boolean;
  attendancePresentTemplate: string;
  attendanceAbsentTemplate: string;
  attendanceEarlyLeaveTemplate: string;
  attendanceLateTemplate: string;
  generalNoticeTemplate: string;
  feeReminderTemplate: string;
  holidayNoticeTemplate: string;
  examScheduleTemplate: string;
  // Bulk Dispatch Gateway Settings
  dispatchMode?: 'direct_batch' | 'meta_cloud_api' | 'webhook';
  metaPhoneNumberId?: string;
  metaAccessToken?: string;
  webhookUrl?: string;
  webhookAuthKey?: string;
}

export const defaultWhatsAppConfig: WhatsAppNotificationConfig = {
  defaultCountryCode: '91',
  senderName: 'Principal, Bhogamur Jatiya Vidya Niketon',
  enableLiveChatSimulation: true,
  allowLiveWhatsAppChat: true,
  dispatchMode: 'direct_batch',
  metaPhoneNumberId: '',
  metaAccessToken: '',
  webhookUrl: '',
  webhookAuthKey: '',
  attendancePresentTemplate: 'Dear Parent, this is to inform you that your ward {student_name} (Class: {class}, Roll: {roll}) is PRESENT today ({date}) at {school_name}. In-Time: {in_time}. - {sender_name}',
  attendanceAbsentTemplate: 'Dear Parent, this is an important notification that your ward {student_name} (Class: {class}, Roll: {roll}) is marked ABSENT today ({date}) at {school_name}. If this is unplanned, please contact the school office. - {sender_name}',
  attendanceEarlyLeaveTemplate: 'Dear Parent, your ward {student_name} (Class: {class}, Roll: {roll}) has LEFT SCHOOL EARLY today ({date}) at {out_time}. Reason: {early_out_reason}. - {sender_name}',
  attendanceLateTemplate: 'Dear Parent, your ward {student_name} (Class: {class}, Roll: {roll}) arrived LATE to school today ({date}) at {in_time}. Please ensure regular and timely attendance. - {sender_name}',
  generalNoticeTemplate: 'Notice from {school_name}:\n\nDear Parents & Students of {class},\n\n{message_body}\n\nDate: {date}\nRegards,\n{sender_name}',
  feeReminderTemplate: 'Dear Parent, this is a gentle reminder regarding school fees for {student_name} (Class: {class}, Roll: {roll}). Kindly clear the pending dues at the school fee counter. Thank you. - {school_name}',
  holidayNoticeTemplate: 'Dear Parents, please note that {school_name} will remain closed on {holiday_date} on account of {holiday_reason}. Regular classes will resume on {reopening_date}. - {sender_name}',
  examScheduleTemplate: 'Dear Parents & Students of {class}, the upcoming examination will commence from {exam_date}. Please ensure regular revision. - {school_name}'
};

export interface ResultGradingRules {
  passPercentage: number;
  distinctionPercentage: number;
  requireSubjectPass: boolean;
  subjectPassPercentage: number;
}

export const DEFAULT_RESULT_GRADING_RULES: ResultGradingRules = {
  passPercentage: 40,
  distinctionPercentage: 75,
  requireSubjectPass: false,
  subjectPassPercentage: 33
};

export interface WebsiteSettings {
  // Core
  schoolName: string;
  idCardSchoolName?: string;
  logoUrl: string | null;
  
  // Our Staff Setup
  staffMembers: WebsiteStaffMember[];

  // Landing Page Hero
  heroHeadline: string;
  heroSubtitle: string;
  heroGalleryImages: string[];
  heroOverlayImageUrl?: string;
  
  // Landing Page Features Section
  featuresTitle: string;
  featuresSubtitle: string;
  featuresDescription: string;
  
  // Landing Page Updates/Notifications Section
  updatesTitle: string;
  updatesSubtitle: string;
  updatesList: SchoolUpdate[];

  // Landing Page Toppers Section
  toppersTitle: string;
  toppersSubtitle: string;
  toppersList: Topper[];
  
  // Prospectus & Video
  prospectusUrl?: string;
  promoVideos: PromoVideo[];
  
  // Landing Page Gallery Section
  galleryTitle: string;
  gallerySubtitle: string;
  galleryDescription: string;
  
  // Gallery Page
  galleryPageTitle: string;
  galleryPageSubtitle: string;
  galleryPageItems: { id: string | number; src: string; category: string; title: string }[];
  
  // Staff Page
  staffPageTitle: string;
  staffPageTitleHighlight: string;
  staffPageSubtitle: string;
  
  // Result Page
  resultPageTitle: string;
  resultPageSubtitle: string;
  
  // Admission Page
  admissionPageTitle: string;
  admissionPageSubtitle: string;
  
  // Video Page
  videoPageTitle: string;
  videoPageSubtitle: string;
  
  // Contact Page
  contactPageHeadlineLeft: string;
  contactPageHeadlineRight: string;
  contactPageSubtitle: string;
  
  // Login Page texts
  loginBoxTitle: string;
  loginBoxSubtitle: string;
  
  // Contact & Social
  phone: string;
  email: string;
  address: string;
  aboutText: string;
  
  // Gallery Images
  galleryImages: string[];
  
  // Principal Area
  principalImageUrl?: string;
  principalName?: string;
  principalTitle?: string;
  principalSignatureUrl?: string;
  principalMessageTitle?: string;
  principalMessageQuote?: string;
  principalMessageBody?: string;
  
  // Hero Profiles
  principalHeroImage?: string;
  principalHeroName?: string;
  vicePrincipalHeroImage?: string;
  vicePrincipalHeroName?: string;
  idCardBackBackgroundUrl?: string;
  idCardSchoolPhoto?: string;
  
  // Login Sidebar
  watermarkUrl?: string;
  
  // Login Sidebar
  loginSidebarHeading: string;
  loginSidebarLogoUrl?: string;
  loginSidebarQuoteAuthor: string;
  loginSidebarQuoteRole: string;
  loginSidebarQuoteAvatarUrl?: string;
  
  // Custom Pages
  timetableSlots: TimetableSlot[];
  timetableClasses: string[];
  timetableDays: string[];
  substituteConfig?: SubstituteDisplayConfig;
  
  onlineClasses: OnlineClassEvent[];
  
  feeStructures: FeeStructureTier[];
  restrictedResultClasses?: string[];
  resultGradingRules?: ResultGradingRules;
  enableFaceAttendance?: boolean;
  enableQrAttendance?: boolean;
  whatsappConfig?: WhatsAppNotificationConfig;
}

const defaultSettings: WebsiteSettings = {
  schoolName: "Bhogamur Jatiya Vidya Niketon",
  logoUrl: null,
  staffMembers: [
    {
      id: "edu-1",
      name: "Mubarak Hussain",
      role: "Director",
      bio: "An outstanding educator with over 20 years of experience in leading and organizing educational systems to cultivate academic and moral success.",
      imageUrl: "",
      email: "principal@bjvn.edu",
      phone: "+91 94350-00101"
    },
    {
      id: "edu-2",
      name: "Pranjal Dutta",
      role: "Senior Assamese Language Educator",
      bio: "Dedicated to nurturing love for Assamese literature and language, encouraging creative writing, and fostering cultural pride among students.",
      imageUrl: "",
      email: "pranjal@bjvn.edu",
      phone: "+91 94350-00102"
    },
    {
      id: "edu-3",
      name: "Nabanita Baruah",
      role: "Senior Science & Physics Teacher",
      bio: "Passionate about making scientific concepts digestible and engaging through interactive lab sessions and practical examples.",
      imageUrl: "",
      email: "nabanita@bjvn.edu",
      phone: "+91 94350-00103"
    },
    {
      id: "edu-4",
      name: "Mridupavan Gogoi",
      role: "Mathematics & Analytical Logic Faculty",
      bio: "Committed to building computational reasoning, arithmetic brilliance, and problem-solving skills in high-school students.",
      imageUrl: "",
      email: "mridupavan@bjvn.edu",
      phone: "+91 94350-00104"
    }
  ],
  heroHeadline: "ভগামুৰ জাতীয় বিদ্যা নিকেতন",
  heroSubtitle: "A premium, colorful, and fully responsive platform for administration, teachers, students, and parents. Simplify attendance, fees, exams, and more in one unified dashboard.",
  heroGalleryImages: [],
  
  featuresTitle: "Capabilities",
  featuresSubtitle: "Everything you need to run your school",
  featuresDescription: "From admissions to alumni, we provide a unified workflow that saves hours of administrative work.",
  
  updatesTitle: "Updates & Notifications",
  updatesSubtitle: "Stay informed about the latest news and announcements",
  updatesList: [
    {
      id: "u-1",
      title: "Admission Open for 2026-2027",
      date: "May 01, 2026",
      description: "Admissions are now open for all classes. Please visit the online admission portal to apply.",
      isImportant: true
    },
    {
      id: "u-2",
      title: "Annual Sports Week",
      date: "April 15, 2026",
      description: "The annual sports week will commence from the 2nd week of May. Students are encouraged to register their names.",
      isImportant: false
    },
    {
      id: "u-3",
      title: "Holiday Announcement",
      date: "April 10, 2026",
      description: "The school will remain closed on account of Bihu holidays from 13th to 16th April.",
      isImportant: true
    }
  ],
  
  toppersTitle: "Excellence",
  toppersSubtitle: "HSLC & HS Toppers",
  toppersList: [
    {
      id: "t1",
      name: "Ravi Kumar",
      rank: "State Rank 1",
      percentage: "99.2%",
      stream: "HSLC",
      year: "2025"
    },
    {
      id: "t2",
      name: "Priya Sharma",
      rank: "State Rank 3",
      percentage: "98.5%",
      stream: "Science (HS)",
      year: "2025"
    },
    {
      id: "t3",
      name: "Amit Das",
      rank: "State Rank 5",
      percentage: "97.8%",
      stream: "Arts (HS)",
      year: "2025"
    },
    {
      id: "t4",
      name: "Sneha Roy",
      rank: "District Topper",
      percentage: "96.5%",
      stream: "HSLC",
      year: "2024"
    },
    {
      id: "t5",
      name: "Rahul Verma",
      rank: "State Rank 8",
      percentage: "97.1%",
      stream: "Commerce (HS)",
      year: "2025"
    },
    {
      id: "t6",
      name: "Kavita Singh",
      rank: "District Rank 2",
      percentage: "95.9%",
      stream: "Science (HS)",
      year: "2024"
    }
  ],

  prospectusUrl: "",
  promoVideos: [
    {
      id: "v-1",
      title: "Campus Tour",
      description: "Discover what makes our school the perfect place for your child's education and growth.",
      embedUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ"
    }
  ],
  
  galleryTitle: "Campus Life",
  gallerySubtitle: "A glimpse into our vibrant school",
  galleryDescription: "Explore the world-class facilities and joyful moments at our campus.",
  
  galleryPageTitle: "School Gallery",
  galleryPageSubtitle: "Explore the vibrant life, extraordinary facilities, and memorable moments captured at our campus.",
  galleryPageItems: [],
  
  staffPageTitle: "Meet Our",
  staffPageTitleHighlight: "Educators",
  staffPageSubtitle: "The passionate individuals dedicated to shaping the future of our students.",
  
  resultPageTitle: "Check Student Result",
  resultPageSubtitle: "Enter credentials below to view the official marksheet.",
  
  admissionPageTitle: "Online Admission Form",
  admissionPageSubtitle: "Please fill out this form carefully. All provided information will be used for the admission process.",
  
  videoPageTitle: "Video Tours & Highlights",
  videoPageSubtitle: "Explore different aspects of our campus, facilities, and student life through these videos.",
  
  contactPageHeadlineLeft: "LET'S",
  contactPageHeadlineRight: "CONNECT.",
  contactPageSubtitle: "Whether you have a question about admissions, fee structures, or just want to say hello—we're ready to listen.",
  
  loginBoxTitle: "Welcome Back",
  loginBoxSubtitle: "Please select your role to continue securely.",

  phone: "+91 94350-00101",
  email: "bjvnhs@gmail.com",
  address: "Bhogamur, Nagaon, Assam, 782140",
  aboutText: "য’ত সপোনৰ আৰম্ভণি হয় আৰু ভৱিষ্যত উজলি উঠে।",
  galleryImages: [],
  principalImageUrl: undefined,
  principalName: "Mubarak Hussain",
  principalHeroImage: undefined,
  principalHeroName: "Mubarak Hussain",
  vicePrincipalHeroImage: undefined,
  vicePrincipalHeroName: "Pranjal Dutta",
  principalTitle: "Director",
  principalMessageTitle: "From the Director's Desk",
  principalMessageQuote: "Education is not just about academic excellence, but about nurturing character, creativity, and compassion in every child.",
  principalMessageBody: "Dear Parents, Students, and Well-wishers,\n\nIt gives me immense pleasure to welcome you to our distinguished institution. We have consistently strived to create an environment that encourages curiosity, critical thinking, and innovation. We believe that every child is unique and possesses extraordinary potential waiting to be discovered.\n\nOur dedicated faculty focuses on delivering a holistic educational experience. Beyond the rigorous academic curriculum, we emphasize the importance of sports, arts, and moral values. We aim to equip our students not just with knowledge, but with the wisdom to use it for the betterment of society.\n\nAs we navigate the challenges and opportunities of the 21st century, our focus remains steadfast on preparing our youth to be responsible global citizens. We value the partnership of our parents in this deeply rewarding journey and look forward to building a brighter future together.\n\nLet us work hand in hand to help our students soar to new heights.",
  principalSignatureUrl: undefined,
  watermarkUrl: undefined,
  idCardBackBackgroundUrl: undefined,
  idCardSchoolPhoto: undefined,
  loginSidebarHeading: "Empowering education through technology.",
  loginSidebarLogoUrl: undefined,
  loginSidebarQuoteAuthor: "Dr. Sarah Jenkins",
  loginSidebarQuoteRole: "Principal, Oakbridge Academy",
  loginSidebarQuoteAvatarUrl: undefined,
  timetableSlots: [
    { id: '1', classId: 'Grade 10', day: 'Monday', time: '08:00 AM - 08:45 AM', subject: 'Mathematics', teacher: 'Mr. Sharma', room: 'Room 101', type: 'Theory' },
    { id: '2', classId: 'Grade 10', day: 'Monday', time: '08:50 AM - 09:35 AM', subject: 'Physics', teacher: 'Mrs. Gupta', room: 'Lab 2', type: 'Practical' },
    { id: '3', classId: 'Grade 10', day: 'Monday', time: '09:40 AM - 10:25 AM', subject: 'English Lib', teacher: 'Ms. Davis', room: 'Room 105', type: 'Theory' },
    { id: '4', classId: 'Grade 10', day: 'Monday', time: '10:25 AM - 10:45 AM', subject: 'Break', teacher: '-', room: '-', type: 'Break' },
    { id: '5', classId: 'Grade 10', day: 'Monday', time: '10:45 AM - 11:30 AM', subject: 'Chemistry', teacher: 'Dr. Singh', room: 'Lab 1', type: 'Practical' },
    { id: '6', classId: 'Grade 10', day: 'Monday', time: '11:35 AM - 12:20 PM', subject: 'Computer Science', teacher: 'Mr. Kumar', room: 'Computer Lab', type: 'Theory' },
  ],
  timetableClasses: ['Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'],
  timetableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  onlineClasses: [
    { id: '1', subject: 'Mathematics (Algebra)', class: 'Grade 10', teacher: 'Mr. Sharma', time: '10:00 AM - 11:30 AM', students: 45, meetLink: 'https://meet.google.com' },
    { id: '2', subject: 'Physics (Mechanics)', class: 'Grade 11', teacher: 'Mrs. Gupta', time: '11:45 AM - 01:00 PM', students: 38, meetLink: 'https://meet.google.com' },
    { id: '3', subject: 'English (Literature)', class: 'Grade 9', teacher: 'Ms. Davis', time: '02:00 PM - 03:00 PM', students: 42, meetLink: 'https://meet.google.com' },
  ],
  feeStructures: [
    {
      id: "fs-1",
      tierName: 'Primary & Middle School',
      tierSubtitle: 'Fee details for Kindergarten through Grade 8',
      items: [
        { id: "fs-1-1", class: 'Kindergarten', admissionFee: '₹15,000', tuitionFee: '₹2,500/month', annualFee: '₹1,500/yr', totalAnnual: '₹46,500' },
        { id: "fs-1-2", class: 'Grade 1 to 5', admissionFee: '₹18,000', tuitionFee: '₹3,000/month', annualFee: '₹2,000/yr', totalAnnual: '₹56,000' },
        { id: "fs-1-3", class: 'Grade 6 to 8', admissionFee: '₹20,000', tuitionFee: '₹3,500/month', annualFee: '₹2,500/yr', totalAnnual: '₹64,500' },
      ]
    },
    {
      id: "fs-2",
      tierName: 'High School & Secondary',
      tierSubtitle: 'Fee details for Grade 9 through 12',
      items: [
        { id: "fs-2-1", class: 'Grade 9 to 10', admissionFee: '₹25,000', tuitionFee: '₹4,500/month', annualFee: '₹3,500/yr', totalAnnual: '₹82,500' },
        { id: "fs-2-2", class: 'Grade 11 to 12 (Science)', admissionFee: '₹30,000', tuitionFee: '₹5,500/month', annualFee: '₹4,000/yr', totalAnnual: '₹100,000' },
        { id: "fs-2-3", class: 'Grade 11 to 12 (Arts/Commerce)', admissionFee: '₹30,000', tuitionFee: '₹5,000/month', annualFee: '₹2,000/yr', totalAnnual: '₹92,000' },
      ]
    }
  ],
  restrictedResultClasses: [],
  resultGradingRules: DEFAULT_RESULT_GRADING_RULES,
  substituteConfig: DEFAULT_SUBSTITUTE_DISPLAY_CONFIG,
  enableFaceAttendance: true,
  enableQrAttendance: true,
  whatsappConfig: defaultWhatsAppConfig
};

interface WebsiteContextType {
  settings: WebsiteSettings;
  updateSettings: (newSettings: Partial<WebsiteSettings>) => Promise<void>;
}

const WebsiteContext = createContext<WebsiteContextType | undefined>(undefined);

const MEDIA_DOC_SENTINEL = '__MEDIA_DOC__';
const LOCAL_CLEARED_SENTINEL = '__CLEARED__';
const LOCAL_SETTINGS_KEY = 'bjvn_website_settings';
const LOCAL_MEDIA_VAULT_KEY = 'bjvn_website_media_vault';
const LOCAL_MEDIA_PREFIX = 'bjvn_media_';
const UNPUSHED_KEYS_STORAGE = 'bjvn_website_unpushed_keys';

const DEDICATED_MEDIA_KEYS: (keyof WebsiteSettings)[] = [
  'logoUrl',
  'heroOverlayImageUrl',
  'idCardBackBackgroundUrl',
  'idCardSchoolPhoto',
  'watermarkUrl',
  'principalSignatureUrl',
  'principalImageUrl',
  'principalHeroImage',
  'vicePrincipalHeroImage',
  'loginSidebarLogoUrl',
  'loginSidebarQuoteAvatarUrl',
];

const readLegacyMediaVault = (): Partial<Record<keyof WebsiteSettings, string | null>> => {
  try {
    const raw = localStorage.getItem(LOCAL_MEDIA_VAULT_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // Ignore storage read error
  }
  return {};
};

const readUnpushedKeys = (): Set<keyof WebsiteSettings> => {
  try {
    const raw = localStorage.getItem(UNPUSHED_KEYS_STORAGE);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        return new Set(arr as (keyof WebsiteSettings)[]);
      }
    }
  } catch {
    // Ignore storage read error
  }
  return new Set();
};

const writeUnpushedKeys = (keys: Set<keyof WebsiteSettings>) => {
  try {
    if (keys.size === 0) {
      localStorage.removeItem(UNPUSHED_KEYS_STORAGE);
    } else {
      localStorage.setItem(UNPUSHED_KEYS_STORAGE, JSON.stringify(Array.from(keys)));
    }
  } catch {
    // Ignore storage write error
  }
};

const writeLocalSettingsAndMedia = (settingsObj: WebsiteSettings) => {
  const settingsCopy: Record<string, any> = { ...settingsObj };

  // Store each dedicated media slot in its own independent localStorage key so
  // we avoid 2x JSON duplication and keep the main settings blob compact.
  for (const key of DEDICATED_MEDIA_KEYS) {
    const k = String(key);
    const val = settingsObj[key];
    try {
      if (val === null || val === undefined || val === '') {
        localStorage.setItem(`${LOCAL_MEDIA_PREFIX}${k}`, LOCAL_CLEARED_SENTINEL);
        settingsCopy[k] = null;
      } else if (typeof val === 'string' && val !== MEDIA_DOC_SENTINEL) {
        localStorage.setItem(`${LOCAL_MEDIA_PREFIX}${k}`, val);
        const isLarge = val.startsWith('data:') || val.length > 500;
        settingsCopy[k] = isLarge ? MEDIA_DOC_SENTINEL : val;
      }
    } catch {
      // Ignore individual media quota error; keep inline if small
    }
  }

  try {
    localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(settingsCopy));
  } catch {
    // Fallback: strip any large inline arrays if quota is tight
    try {
      const compactCopy = { ...settingsCopy };
      localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(compactCopy));
    } catch {
      // Ignore final quota error
    }
  }
};

const loadInitialSettings = (): WebsiteSettings => {
  try {
    const localRaw = localStorage.getItem(LOCAL_SETTINGS_KEY);
    const legacyVault = readLegacyMediaVault();
    const parsedLocal: Partial<WebsiteSettings> = localRaw ? JSON.parse(localRaw) : {};
    const hydrated: WebsiteSettings = { ...defaultSettings, ...parsedLocal };

    for (const key of DEDICATED_MEDIA_KEYS) {
      const k = String(key);
      let perKeyVal: string | null = null;
      try {
        perKeyVal = localStorage.getItem(`${LOCAL_MEDIA_PREFIX}${k}`);
      } catch {
        perKeyVal = null;
      }

      if (perKeyVal === LOCAL_CLEARED_SENTINEL) {
        (hydrated as any)[key] = key === 'logoUrl' ? null : undefined;
      } else if (perKeyVal && perKeyVal !== MEDIA_DOC_SENTINEL) {
        (hydrated as any)[key] = perKeyVal;
      } else {
        const localVal = parsedLocal[key];
        const legacyVal = legacyVault[key];
        if ((localVal === MEDIA_DOC_SENTINEL || localVal === undefined) && legacyVal !== undefined) {
          (hydrated as any)[key] = legacyVal === null ? (key === 'logoUrl' ? null : undefined) : legacyVal;
        } else if (localVal === null && key !== 'logoUrl') {
          (hydrated as any)[key] = undefined;
        } else if (localVal === MEDIA_DOC_SENTINEL) {
          (hydrated as any)[key] = key === 'logoUrl' ? null : undefined;
        }
      }
    }

    if (!hydrated.principalName || hydrated.principalName.trim().toLowerCase() === 'dr. s. k. sharma') {
      hydrated.principalName = 'Mubarak Hussain';
    }
    if (!hydrated.principalHeroName || hydrated.principalHeroName.trim().toLowerCase() === 'dr. s. k. sharma') {
      hydrated.principalHeroName = 'Mubarak Hussain';
    }
    if (!hydrated.principalTitle || hydrated.principalTitle.trim().toLowerCase() === 'principal') {
      hydrated.principalTitle = 'Director';
    }
    if (!hydrated.principalMessageTitle || hydrated.principalMessageTitle.trim().toLowerCase() === "from the principal's desk") {
      hydrated.principalMessageTitle = "From the Director's Desk";
    }

    return hydrated;
  } catch (e) {
    console.error("Failed to load local storage settings fallback:", e);
  }
  return defaultSettings;
};

// Helper to normalize undefined fields cleanly while preserving explicit nulls on dedicated media keys
const removeUndefined = (obj: any): any => {
  if (Array.isArray(obj)) {
    return obj.map(item => removeUndefined(item));
  } else if (obj !== null && typeof obj === 'object') {
    return Object.keys(obj).reduce((acc: any, key) => {
      const val = obj[key];
      if (val !== undefined) {
        acc[key] = removeUndefined(val);
      }
      return acc;
    }, {});
  }
  return obj;
};

export const WebsiteProvider = ({ children }: { children: ReactNode }) => {
  const saveTimeoutRef = useRef<any>(null);
  const pendingWriteRef = useRef<number>(0);
  const latestSettingsRef = useRef<WebsiteSettings>(defaultSettings);
  const unpushedKeysRef = useRef<Set<keyof WebsiteSettings>>(readUnpushedKeys());
  const syncedInlineMigrationRef = useRef<Set<keyof WebsiteSettings>>(new Set());

  const [settings, setSettings] = useState<WebsiteSettings>(() => {
    const initial = loadInitialSettings();
    latestSettingsRef.current = initial;
    return initial;
  });

  const persistToFirestore = async (
    targetSettings: WebsiteSettings,
    changedKeys?: Set<keyof WebsiteSettings>
  ) => {
    // Combine any previously unpushed keys with current changedKeys
    const keysToMark = new Set<keyof WebsiteSettings>(unpushedKeysRef.current);
    if (changedKeys) {
      changedKeys.forEach((k) => keysToMark.add(k));
    }

    if (!auth.currentUser) {
      // User is not Firebase-authenticated (e.g., local preview / fallback session).
      // Keep local storage authoritative and flush automatically once authenticated.
      if (keysToMark.size > 0) {
        unpushedKeysRef.current = keysToMark;
        writeUnpushedKeys(keysToMark);
      }
      return;
    }

    pendingWriteRef.current += 1;
    try {
      const websitePayload: Record<string, any> = { ...targetSettings };

      // Shard dedicated media keys into individual `settings/media_<key>` docs so
      // `settings/website` never exceeds Firestore's 1MB limit and cleared keys stay null.
      for (const key of DEDICATED_MEDIA_KEYS) {
        const rawVal = targetSettings[key];
        const normalizedVal = rawVal === undefined || rawVal === '' ? null : rawVal;
        const isLargeMedia = typeof normalizedVal === 'string' && (normalizedVal.startsWith('data:') || normalizedVal.length > 500);
        const isChanged = !changedKeys || keysToMark.has(key);
        const needsInlineMigration = isLargeMedia && !syncedInlineMigrationRef.current.has(key);

        if ((isChanged || needsInlineMigration) && normalizedVal !== MEDIA_DOC_SENTINEL) {
          await setDoc(
            doc(db, 'settings', `media_${String(key)}`),
            { value: normalizedVal, updatedAt: Date.now() },
            { merge: true }
          );
          if (isLargeMedia) {
            syncedInlineMigrationRef.current.add(key);
          }
        }

        if (isLargeMedia) {
          websitePayload[key as string] = MEDIA_DOC_SENTINEL;
        } else {
          websitePayload[key as string] = normalizedVal;
        }
      }

      const sanitizedSettings = removeUndefined(websitePayload);
      await setDoc(doc(db, 'settings', 'website'), sanitizedSettings, { merge: true });

      // Clear unpushed marker once Firestore write succeeds
      unpushedKeysRef.current = new Set<keyof WebsiteSettings>();
      writeUnpushedKeys(unpushedKeysRef.current);
    } catch (err: any) {
      unpushedKeysRef.current = keysToMark;
      writeUnpushedKeys(keysToMark);
      console.warn(
        "Firestore write did not sync, but settings are saved successfully in your local browser storage: ",
        err.message || String(err)
      );
    } finally {
      pendingWriteRef.current = Math.max(0, pendingWriteRef.current - 1);
    }
  };

  // Flush any unpushed local edits automatically when Firebase Auth signs in
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser && unpushedKeysRef.current.size > 0) {
        const keysToFlush = new Set<keyof WebsiteSettings>(Array.from(unpushedKeysRef.current));
        void persistToFirestore(latestSettingsRef.current, keysToFlush);
      }
    });
    return () => unsubAuth();
  }, []);

  // Firestore Snapshot listener for live website settings + sharded media docs
  useEffect(() => {
    const colRef = collection(db, 'settings');
    const unsub = onSnapshot(colRef, (querySnapshot) => {
      // Never overwrite local unsaved/in-flight media edits with stale server snapshots
      if (pendingWriteRef.current > 0) {
        return;
      }

      let websiteDocExists = false;
      let websiteData: Partial<WebsiteSettings> = {};
      const mediaDocValues: Record<string, string | null | undefined> = {};

      querySnapshot.forEach((docSnap) => {
        if (docSnap.id === 'website') {
          websiteDocExists = true;
          websiteData = docSnap.data() as Partial<WebsiteSettings>;
        } else if (docSnap.id.startsWith('media_')) {
          const mediaKey = docSnap.id.slice('media_'.length);
          const data = docSnap.data() as { value?: string | null };
          mediaDocValues[mediaKey] = data?.value ?? null;
        }
      });

      if (websiteDocExists) {
        const parsed: any = { ...websiteData };

        // Hydrate dedicated media fields from `settings/media_<key>` if available
        for (const key of DEDICATED_MEDIA_KEYS) {
          const k = key as string;
          if (Object.prototype.hasOwnProperty.call(mediaDocValues, k)) {
            const mediaVal = mediaDocValues[k];
            syncedInlineMigrationRef.current.add(key);
            parsed[k] = mediaVal === null ? undefined : mediaVal;
            if (key === 'logoUrl' && mediaVal === null) {
              parsed[k] = null;
            }
          } else if (parsed[k] === MEDIA_DOC_SENTINEL) {
            // Preserve local backup if sentinel exists without its media doc yet
            const localFallback = latestSettingsRef.current[key];
            parsed[k] = localFallback !== MEDIA_DOC_SENTINEL ? localFallback : undefined;
          } else if (parsed[k] === null && key !== 'logoUrl') {
            parsed[k] = undefined;
          }
        }

        // Preserve any locally edited keys that haven't synced to Firestore yet
        for (const unpushedKey of unpushedKeysRef.current) {
          parsed[unpushedKey as string] = latestSettingsRef.current[unpushedKey];
        }

        // Filter out mock staff members
        if (parsed.staffMembers) {
          const mockStaffIds = ["staff-1", "staff-2", "staff-3"];
          parsed.staffMembers = parsed.staffMembers.filter((member: WebsiteStaffMember) => !mockStaffIds.includes(member.id));
        }

        // Migration for old default text values only (never touch uploaded images/logo/backgrounds)
        if (
            parsed.heroHeadline === "Manage your school with complete ease." ||
            parsed.heroHeadline === "Bhogamur Jatiya Vidya Niketon" ||
            parsed.heroHeadline === "Bhogamur Jatiya Viyda Niketon" ||
            parsed.heroHeadline === "Bhogamur Jatiya Viyda Niketon ভগামুৰ জাতীয় বিদ্যা নিকেতন" ||
            parsed.heroHeadline === ""
        ) {
            parsed.heroHeadline = "ভগামুৰ জাতীয় বিদ্যা নিকেতন";
        }

        if (
            !parsed.aboutText ||
            parsed.aboutText === "The most comprehensive and beautifully designed Bhogamur Jatiya Vidya Niketon available." ||
            parsed.aboutText.includes("comprehensive and beautifully designed")
        ) {
            parsed.aboutText = "য’ত সপোনৰ আৰম্ভণি হয় আৰু ভৱিষ্যত উজলি উঠে।";
        }

        if (
            parsed.schoolName === "School Management System" ||
            parsed.schoolName === "Smart School" ||
            parsed.schoolName === "My App" ||
            !parsed.schoolName
        ) {
            parsed.schoolName = "Bhogamur Jatiya Vidya Niketon";
        }

        if (!parsed.principalName || String(parsed.principalName).trim().toLowerCase() === 'dr. s. k. sharma') {
            parsed.principalName = "Mubarak Hussain";
        }
        if (!parsed.principalHeroName || String(parsed.principalHeroName).trim().toLowerCase() === 'dr. s. k. sharma') {
            parsed.principalHeroName = "Mubarak Hussain";
        }
        if (!parsed.principalTitle || String(parsed.principalTitle).trim().toLowerCase() === 'principal') {
            parsed.principalTitle = "Director";
        }
        if (!parsed.principalMessageTitle || String(parsed.principalMessageTitle).trim().toLowerCase() === "from the principal's desk") {
            parsed.principalMessageTitle = "From the Director's Desk";
        }

        const mergedSettings: WebsiteSettings = { ...defaultSettings, ...parsed };
        latestSettingsRef.current = mergedSettings;
        setSettings(mergedSettings);
        writeLocalSettingsAndMedia(mergedSettings);
      } else if (!querySnapshot.metadata.fromCache) {
        // Bootstrap Firestore from existing local user settings (never inject sample images)
        const userEmail = auth.currentUser?.email?.toLowerCase();
        const allowedAdminEmails = ['visitfaridul@gmail.com', 'bjvnhs@gmail.com'];
        if (userEmail && allowedAdminEmails.includes(userEmail)) {
          const initialToSync = loadInitialSettings();
          void persistToFirestore(initialToSync);
        }
      }
    }, () => {
      // Suppress background listener error in console and keep local fallback silently
    });

    return () => unsub();
  }, []);

  const updateSettings = async (newSettings: Partial<WebsiteSettings>) => {
    const changedKeys = new Set(Object.keys(newSettings) as (keyof WebsiteSettings)[]);
    changedKeys.forEach((k) => unpushedKeysRef.current.add(k));
    writeUnpushedKeys(unpushedKeysRef.current);

    const hasMediaChange =
      DEDICATED_MEDIA_KEYS.some((k) => changedKeys.has(k)) ||
      changedKeys.has('heroGalleryImages') ||
      changedKeys.has('galleryImages') ||
      changedKeys.has('galleryPageItems') ||
      changedKeys.has('staffMembers');

    const nextSettings: WebsiteSettings = { ...latestSettingsRef.current, ...newSettings };
    latestSettingsRef.current = nextSettings;
    setSettings(nextSettings);

    // Save to local storage immediately
    writeLocalSettingsAndMedia(nextSettings);

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }

    // Flush immediately whenever uploaded images/logo/background change so reloads never drop them
    if (hasMediaChange) {
      await persistToFirestore(nextSettings, changedKeys);
      return;
    }

    await new Promise<void>((resolve) => {
      saveTimeoutRef.current = setTimeout(async () => {
        saveTimeoutRef.current = null;
        await persistToFirestore(latestSettingsRef.current, changedKeys);
        resolve();
      }, 600);
    });
  };

  return (
    <WebsiteContext.Provider value={{ settings, updateSettings }}>
      {children}
    </WebsiteContext.Provider>
  );
};


export const useWebsite = () => {
  const context = useContext(WebsiteContext);
  if (context === undefined) {
    throw new Error('useWebsite must be used within a WebsiteProvider');
  }
  return context;
};
