import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSchool } from '../context/SchoolContext';
import { useWebsite } from '../context/WebsiteContext';
import PhotoEditor from '../components/PhotoEditor';
import { optimizeDocumentSource } from '../lib/utils';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Eye,
  FileCheck2,
  FolderOpen,
  MapPin,
  Printer,
  RefreshCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import {
  OTHER_OPTION,
  StateListItem,
  StateAddressData,
  OfficialPostOffice,
  fetchStatesList,
  fetchStateAddressData,
  getDistrictPostOffices,
  resolvePostOfficeForVillage,
  lookupPinCodeOnline,
} from '../lib/addressLookup';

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

  const matchesYMD = dateStr.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (matchesYMD) {
    return `${matchesYMD[3].padStart(2, '0')}/${matchesYMD[2].padStart(2, '0')}/${matchesYMD[1]}`;
  }

  const parts = dateStr.split('/');
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[0]}`;
  }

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

const handleDateInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
  let value = e.target.value.replace(/\D/g, '');
  if (value.length > 8) value = value.slice(0, 8);

  let formatted = '';
  if (value.length > 0) {
    formatted += value.slice(0, 2);
  }
  if (value.length > 2) {
    formatted += '/' + value.slice(2, 4);
  }
  if (value.length > 4) {
    formatted += '/' + value.slice(4, 8);
  }
  e.target.value = formatted;
};

const compressImageDataUrl = (source: HTMLImageElement | HTMLVideoElement, mirror = false): string | null => {
  const srcWidth = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const srcHeight = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  if (!srcWidth || !srcHeight) return null;

  const MAX_WIDTH = 320;
  let targetWidth = srcWidth;
  let targetHeight = srcHeight;

  if (targetWidth > MAX_WIDTH) {
    const ratio = targetHeight / targetWidth;
    targetWidth = MAX_WIDTH;
    targetHeight = Math.round(targetWidth * ratio);
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (mirror) {
    ctx.translate(targetWidth, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, targetWidth, targetHeight);
  return canvas.toDataURL('image/jpeg', 0.65);
};

export default function OnlineAdmission() {
  const navigate = useNavigate();
  const { setOnlineAdmissions } = useSchool();
  const { settings } = useWebsite();

  const [submitted, setSubmitted] = useState(false);
  const [submittedData, setSubmittedData] = useState<any>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Dynamic full India address directory state
  const [statesList, setStatesList] = useState<StateListItem[]>([{ name: 'Assam', slug: 'assam' }]);
  const [stateData, setStateData] = useState<StateAddressData | null>(null);
  const [isLoadingStateData, setIsLoadingStateData] = useState(false);

  // Cascading Residential Address state
  const [selectedState, setSelectedState] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [customDistrict, setCustomDistrict] = useState('');
  const [selectedSubDistrict, setSelectedSubDistrict] = useState('');
  const [customSubDistrict, setCustomSubDistrict] = useState('');
  const [selectedVillage, setSelectedVillage] = useState('');
  const [customVillage, setCustomVillage] = useState('');
  const [villageFilter, setVillageFilter] = useState('');
  const [selectedPostOfficeOption, setSelectedPostOfficeOption] = useState('');
  const [customPostOffice, setCustomPostOffice] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [isPinAutoFilled, setIsPinAutoFilled] = useState(false);
  const [pinLookupOffices, setPinLookupOffices] = useState<OfficialPostOffice[]>([]);

  // Student Photo Capture & Upload states
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isPhotoEditorOpen, setIsPhotoEditorOpen] = useState(false);

  // Academic Class & HS Examination Details
  const [selectedClass, setSelectedClass] = useState('');
  const [hsRoll, setHsRoll] = useState('');
  const [hsNumber, setHsNumber] = useState('');
  const isHSClass = selectedClass === 'HS 1st Year' || selectedClass === 'HS 2nd Year';

  // Proof Document Upload & Camera states (DOB, Aadhaar, Admit Card, Pass Certificate)
  const [dobDocUrl, setDobDocUrl] = useState<string | null>(null);
  const [aadhaarDocUrl, setAadhaarDocUrl] = useState<string | null>(null);
  const [admitCardUrl, setAdmitCardUrl] = useState<string | null>(null);
  const [passCertificateUrl, setPassCertificateUrl] = useState<string | null>(null);
  const [docUploadError, setDocUploadError] = useState<string | null>(null);
  const [activeDocCameraTarget, setActiveDocCameraTarget] = useState<
    'dob' | 'aadhaar' | 'admitCard' | 'passCertificate' | null
  >(null);
  const [docCameraFacingMode, setDocCameraFacingMode] = useState<'environment' | 'user'>('environment');
  const [docCameraError, setDocCameraError] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{ title: string; url: string } | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dobDocInputRef = useRef<HTMLInputElement>(null);
  const aadhaarDocInputRef = useRef<HTMLInputElement>(null);
  const admitCardInputRef = useRef<HTMLInputElement>(null);
  const passCertInputRef = useRef<HTMLInputElement>(null);
  const docVideoRef = useRef<HTMLVideoElement>(null);
  const docStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    let active = true;
    fetchStatesList()
      .then((list) => {
        if (active && list.length > 0) setStatesList(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedState) {
      setStateData(null);
      return;
    }
    const match = statesList.find((s) => s.name === selectedState);
    if (!match) return;
    let active = true;
    setIsLoadingStateData(true);
    fetchStateAddressData(match.slug)
      .then((data) => {
        if (active) setStateData(data);
      })
      .catch(() => {
        if (active) setStateData(null);
      })
      .finally(() => {
        if (active) setIsLoadingStateData(false);
      });
    return () => {
      active = false;
    };
  }, [selectedState, statesList]);

  const availableStates = statesList.map((s) => s.name);
  const availableDistricts = selectedState && stateData ? Object.keys(stateData.districts || {}) : [];
  const availableSubDistricts =
    selectedState && stateData && selectedDistrict && selectedDistrict !== OTHER_OPTION
      ? Object.keys(stateData.districts[selectedDistrict] || {})
      : [];
  const availableVillages: string[] =
    selectedState &&
    stateData &&
    selectedDistrict &&
    selectedDistrict !== OTHER_OPTION &&
    selectedSubDistrict &&
    selectedSubDistrict !== OTHER_OPTION
      ? stateData.districts[selectedDistrict]?.[selectedSubDistrict] || []
      : [];

  const filteredVillages = villageFilter.trim()
    ? availableVillages.filter((v) => v.toLowerCase().includes(villageFilter.trim().toLowerCase()))
    : availableVillages;

  const districtPOGroups = getDistrictPostOffices(stateData, selectedDistrict, selectedSubDistrict);

  const resolvedDistrict = selectedDistrict === OTHER_OPTION ? customDistrict.trim() : selectedDistrict;
  const resolvedSubDistrict =
    selectedDistrict === OTHER_OPTION || selectedSubDistrict === OTHER_OPTION
      ? customSubDistrict.trim()
      : selectedSubDistrict;
  const resolvedVillage =
    selectedDistrict === OTHER_OPTION || selectedSubDistrict === OTHER_OPTION || selectedVillage === OTHER_OPTION
      ? customVillage.trim()
      : selectedVillage;

  const postOffice =
    selectedPostOfficeOption === OTHER_OPTION
      ? customPostOffice.trim()
      : selectedPostOfficeOption
        ? selectedPostOfficeOption.split('|')[0]
        : '';

  const formattedAddress = [
    resolvedVillage,
    postOffice ? `P.O. ${postOffice}` : '',
    resolvedSubDistrict,
    resolvedDistrict,
    selectedState,
  ]
    .filter(Boolean)
    .join(', ') + (pinCode.trim() ? ` - ${pinCode.trim()}` : '');

  const handleStateChange = (value: string) => {
    setSelectedState(value);
    setSelectedDistrict('');
    setCustomDistrict('');
    setSelectedSubDistrict('');
    setCustomSubDistrict('');
    setSelectedVillage('');
    setCustomVillage('');
    setVillageFilter('');
    setSelectedPostOfficeOption('');
    setCustomPostOffice('');
    setPinCode('');
    setIsPinAutoFilled(false);
    setPinLookupOffices([]);
  };

  const handleDistrictChange = (value: string) => {
    setSelectedDistrict(value);
    setCustomDistrict('');
    setSelectedSubDistrict(value === OTHER_OPTION ? OTHER_OPTION : '');
    setCustomSubDistrict('');
    setSelectedVillage(value === OTHER_OPTION ? OTHER_OPTION : '');
    setCustomVillage('');
    setVillageFilter('');
    setSelectedPostOfficeOption(value === OTHER_OPTION ? OTHER_OPTION : '');
    setCustomPostOffice('');
    setPinCode('');
    setIsPinAutoFilled(false);
    setPinLookupOffices([]);
  };

  const handleSubDistrictChange = (value: string) => {
    setSelectedSubDistrict(value);
    setCustomSubDistrict('');
    setSelectedVillage(value === OTHER_OPTION ? OTHER_OPTION : '');
    setCustomVillage('');
    setVillageFilter('');
    setSelectedPostOfficeOption('');
    setCustomPostOffice('');
    setPinCode('');
    setIsPinAutoFilled(false);
    setPinLookupOffices([]);
  };

  const handleVillageChange = (value: string) => {
    setSelectedVillage(value);
    setCustomVillage('');
    setPinLookupOffices([]);
    if (!value || value === OTHER_OPTION) {
      setSelectedPostOfficeOption('');
      setCustomPostOffice('');
      setPinCode('');
      setIsPinAutoFilled(false);
      return;
    }

    const matchedPO = resolvePostOfficeForVillage(stateData, selectedDistrict, selectedSubDistrict, value);
    if (matchedPO) {
      setSelectedPostOfficeOption(`${matchedPO.n}|${matchedPO.p}`);
      setCustomPostOffice('');
      setPinCode(matchedPO.p);
      setIsPinAutoFilled(true);
    } else {
      setSelectedPostOfficeOption('');
      setCustomPostOffice('');
      setPinCode('');
      setIsPinAutoFilled(false);
    }
  };

  const handlePostOfficeOptionChange = (value: string) => {
    setSelectedPostOfficeOption(value);
    setCustomPostOffice('');
    if (!value || value === OTHER_OPTION) {
      setPinCode('');
      setIsPinAutoFilled(false);
      return;
    }
    const [, poPin] = value.split('|');
    if (poPin && /^\d{6}$/.test(poPin)) {
      setPinCode(poPin);
      setIsPinAutoFilled(true);
    }
  };

  const handlePinCodeInput = async (raw: string) => {
    const cleaned = raw.replace(/\D/g, '').slice(0, 6);
    setPinCode(cleaned);
    setIsPinAutoFilled(false);

    if (cleaned.length !== 6) {
      setPinLookupOffices([]);
      return;
    }

    // 1. Check local official India Post directory for this district first, then state
    let matches = districtPOGroups.all.filter((po) => po.p === cleaned);
    if (matches.length === 0 && stateData) {
      const stateMatches = new Map<string, OfficialPostOffice>();
      for (const list of Object.values(stateData.postOffices) as OfficialPostOffice[][]) {
        for (const po of list) {
          if (po.p === cleaned) stateMatches.set(`${po.n}__${po.p}`, po);
        }
      }
      matches = [...stateMatches.values()];
    }

    // 2. Fallback to live India Post PIN API if not found locally
    if (matches.length === 0) {
      matches = await lookupPinCodeOnline(cleaned);
    }

    setPinLookupOffices(matches);
    if (matches.length === 1) {
      setSelectedPostOfficeOption(`${matches[0].n}|${matches[0].p}`);
      setCustomPostOffice('');
      setIsPinAutoFilled(true);
    } else if (matches.length > 1) {
      // Let user choose from matching Post Offices (prefer S.O/H.O if not yet selected)
      const preferred = matches.find((m) => /\b(S\.O|H\.O)\b/i.test(m.n)) || matches[0];
      setSelectedPostOfficeOption(`${preferred.n}|${preferred.p}`);
      setCustomPostOffice('');
      setIsPinAutoFilled(true);
    }
  };

  const stopCamera = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  };

  useEffect(() => {
    if (isCameraActive && videoRef.current && mediaStreamRef.current) {
      videoRef.current.srcObject = mediaStreamRef.current;
    }
  }, [isCameraActive, facingMode]);

  useEffect(() => {
    if (activeDocCameraTarget && docVideoRef.current && docStreamRef.current) {
      docVideoRef.current.srcObject = docStreamRef.current;
    }
  }, [activeDocCameraTarget, docCameraFacingMode]);

  useEffect(() => {
    return () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (docStreamRef.current) {
        docStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const stopDocCamera = () => {
    if (docStreamRef.current) {
      docStreamRef.current.getTracks().forEach((track) => track.stop());
      docStreamRef.current = null;
    }
    if (docVideoRef.current) {
      docVideoRef.current.srcObject = null;
    }
    setActiveDocCameraTarget(null);
  };

  const openDocCamera = async (
    target: 'dob' | 'aadhaar' | 'admitCard' | 'passCertificate',
    mode: 'environment' | 'user' = docCameraFacingMode
  ) => {
    setDocCameraError(null);
    setDocUploadError(null);
    stopCamera();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setDocCameraError('Camera is not supported in this browser. Please browse a file instead.');
      return;
    }

    try {
      if (docStreamRef.current) {
        docStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: mode,
          width: { ideal: 1920 },
          height: { ideal: 1440 },
        },
        audio: false,
      });
      docStreamRef.current = stream;
      setActiveDocCameraTarget(target);
      if (docVideoRef.current) {
        docVideoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error('Document camera access error:', err);
      stopDocCamera();
      setDocCameraError('Camera permission denied or unavailable. Please upload via Browse icon.');
    }
  };

  const toggleDocCamera = () => {
    if (!activeDocCameraTarget) return;
    const nextMode = docCameraFacingMode === 'environment' ? 'user' : 'environment';
    setDocCameraFacingMode(nextMode);
    openDocCamera(activeDocCameraTarget, nextMode);
  };

  const setDocumentByTarget = (
    target: 'dob' | 'aadhaar' | 'admitCard' | 'passCertificate',
    val: string
  ) => {
    if (target === 'dob') setDobDocUrl(val);
    else if (target === 'aadhaar') setAadhaarDocUrl(val);
    else if (target === 'admitCard') setAdmitCardUrl(val);
    else setPassCertificateUrl(val);
  };

  const captureDocCamera = () => {
    if (!docVideoRef.current || !activeDocCameraTarget) return;
    const dataUrl = optimizeDocumentSource(docVideoRef.current, 1280, 195_000);
    if (dataUrl) {
      setDocumentByTarget(activeDocCameraTarget, dataUrl);
      stopDocCamera();
    }
  };

  const handleDocFileUpload = (
    target: 'dob' | 'aadhaar' | 'admitCard' | 'passCertificate',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setDocUploadError(null);
    setDocCameraError(null);

    if (file.type === 'application/pdf') {
      if (file.size > 220 * 1024) {
        setDocUploadError('PDF must be under 220 KB so all documents save reliably. Please upload an image/photo or a smaller PDF.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setDocumentByTarget(target, reader.result);
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const img = new Image();
      img.onload = () => {
        const optimized = optimizeDocumentSource(img, 1280, 195_000);
        if (optimized) {
          setDocumentByTarget(target, optimized);
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  const startCamera = async (mode: 'user' | 'environment' = facingMode) => {
    setCameraError(null);
    stopDocCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera is not supported in this browser. Please upload a photo instead.');
      return;
    }

    try {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode },
        audio: false,
      });
      mediaStreamRef.current = stream;
      setIsCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error('Camera access error:', err);
      stopCamera();
      setCameraError('Camera access denied or unavailable. Please upload a photo from your device.');
    }
  };

  const toggleCamera = () => {
    const nextMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextMode);
    startCamera(nextMode);
  };

  const capturePhoto = () => {
    if (!videoRef.current) return;
    const dataUrl = compressImageDataUrl(videoRef.current, facingMode === 'user');
    if (dataUrl) {
      setPhotoPreview(dataUrl);
      stopCamera();
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError(null);

    const reader = new FileReader();
    reader.onloadend = () => {
      const img = new Image();
      img.onload = () => {
        const compressed = compressImageDataUrl(img, false);
        if (compressed) {
          setPhotoPreview(compressed);
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    stopCamera();
    stopDocCamera();

    try {
      const formData = new FormData(e.currentTarget);

      const cleanHsRoll = isHSClass ? hsRoll.trim() : '';
      const cleanHsNumber = isHSClass ? hsNumber.trim() : '';

      const newAdmission = {
        id: `REQ-${Date.now().toString().slice(-6)}`,
        createdAt: Date.now(),
        submitDate: ensureDDMMYYYY(new Date()),
        name: (formData.get('fullName') as string).trim(),
        gender: (formData.get('gender') as string) || 'Male',
        class: (formData.get('class') as string) || selectedClass,
        ...(cleanHsRoll ? { hsRoll: cleanHsRoll } : {}),
        ...(cleanHsNumber ? { hsNumber: cleanHsNumber } : {}),
        ...(isHSClass && admitCardUrl ? { admitCardUrl } : {}),
        ...(isHSClass && passCertificateUrl ? { passCertificateUrl } : {}),
        dob: ensureDDMMYYYY(formData.get('dob') as string),
        ...(dobDocUrl ? { dobDocumentUrl: dobDocUrl } : {}),
        parentName: (formData.get('fatherName') as string).trim(),
        motherName: (formData.get('motherName') as string).trim(),
        phone: (formData.get('mobile') as string).trim(),
        address: formattedAddress || ((formData.get('address') as string) || '').trim(),
        aadhaar: ((formData.get('aadhaar') as string) || '').trim(),
        ...(aadhaarDocUrl ? { aadhaarDocumentUrl: aadhaarDocUrl } : {}),
        pen: ((formData.get('pen') as string) || '').trim(),
        apaar: ((formData.get('apaar') as string) || '').trim(),
        ...(photoPreview ? { photoUrl: photoPreview } : {}),
        status: 'Pending' as const,
      };

      await setOnlineAdmissions((prev) => [newAdmission, ...prev]);
      setSubmittedData(newAdmission);
      setSubmitted(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrint = async () => {
    try {
      const element = document.getElementById('print-area');
      if (element) {
        const html2pdf = (await import('html2pdf.js')).default;
        const opt = {
          margin: 8,
          filename: `Admission_Form_${submittedData?.id || 'Form'}.pdf`,
          image: { type: 'jpeg' as const, quality: 0.98 },
          html2canvas: { scale: 2 },
          jsPDF: { unit: 'mm' as const, format: 'a4' as const, orientation: 'portrait' as const },
        };
        html2pdf().set(opt).from(element).save();
      } else {
        window.print();
      }
    } catch (e) {
      console.error(e);
      window.print();
    }
  };

  if (submitted && submittedData) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 print:bg-white print:p-0">
        <div className="bg-white p-5 sm:p-8 rounded-2xl shadow-sm border border-slate-200 max-w-2xl w-full print:border-0 print:shadow-none print:max-w-none print:rounded-none">
          <div id="print-area" className="print-content bg-white p-4 sm:p-6">
            {/* Compact Official Receipt Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-300 pb-4 mb-5">
              <div className="flex items-center gap-3">
                {settings.logoUrl && (
                  <img
                    src={settings.logoUrl}
                    alt={settings.schoolName}
                    className="w-12 h-12 object-contain shrink-0"
                  />
                )}
                <div>
                  <div className="flex items-center gap-2 print:hidden mb-0.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-xs font-semibold text-emerald-700">Application Submitted</span>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight">
                    {settings.schoolName}
                  </h1>
                  <p className="text-xs sm:text-sm font-medium text-slate-600">
                    Admission Application Slip
                  </p>
                </div>
              </div>

              <div className="text-right text-xs text-slate-600 shrink-0">
                <p>
                  App No: <span className="font-semibold text-slate-900">{submittedData.id}</span>
                </p>
                <p>Date: {submittedData.submitDate}</p>
              </div>
            </div>

            {/* Details + Photo Row */}
            <div className="flex flex-col-reverse sm:flex-row gap-5">
              <div className="flex-1 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div className="col-span-2 sm:col-span-1">
                  <p className="text-[11px] text-slate-500 font-semibold uppercase">Student Name</p>
                  <p className="text-slate-900 font-medium border-b border-slate-200 pb-1 uppercase">
                    {submittedData.name}
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <p className="text-[11px] text-slate-500 font-semibold uppercase">Admission Class</p>
                  <p className="text-slate-900 font-medium border-b border-slate-200 pb-1">
                    {submittedData.class}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 font-semibold uppercase">Gender</p>
                  <p className="text-slate-900 font-medium border-b border-slate-200 pb-1">
                    {submittedData.gender || 'Male'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 font-semibold uppercase">Date of Birth</p>
                  <p className="text-slate-900 font-medium border-b border-slate-200 pb-1">
                    {submittedData.dob}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 font-semibold uppercase">Mobile Number</p>
                  <p className="text-slate-900 font-medium border-b border-slate-200 pb-1">
                    {submittedData.phone}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 font-semibold uppercase">Father's Name</p>
                  <p className="text-slate-900 font-medium border-b border-slate-200 pb-1 uppercase">
                    {submittedData.parentName}
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <p className="text-[11px] text-slate-500 font-semibold uppercase">Mother's Name</p>
                  <p className="text-slate-900 font-medium border-b border-slate-200 pb-1 uppercase">
                    {submittedData.motherName}
                  </p>
                </div>
                {submittedData.aadhaar && (
                  <div className="col-span-2 sm:col-span-1">
                    <p className="text-[11px] text-slate-500 font-semibold uppercase">Aadhaar No.</p>
                    <p className="text-slate-900 font-medium border-b border-slate-200 pb-1">
                      {submittedData.aadhaar}
                    </p>
                  </div>
                )}
                {(submittedData.hsRoll || submittedData.hsNumber) && (
                  <>
                    <div>
                      <p className="text-[11px] text-slate-500 font-semibold uppercase">Roll</p>
                      <p className="text-slate-900 font-medium border-b border-slate-200 pb-1 uppercase">
                        {submittedData.hsRoll || '-'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 font-semibold uppercase">Number</p>
                      <p className="text-slate-900 font-medium border-b border-slate-200 pb-1 uppercase">
                        {submittedData.hsNumber || '-'}
                      </p>
                    </div>
                  </>
                )}
                <div className="col-span-2">
                  <p className="text-[11px] text-slate-500 font-semibold uppercase">Residential Address</p>
                  <p className="text-slate-900 font-medium border-b border-slate-200 pb-1">
                    {submittedData.address}
                  </p>
                </div>
                {(submittedData.dobDocumentUrl ||
                  submittedData.aadhaarDocumentUrl ||
                  submittedData.admitCardUrl ||
                  submittedData.passCertificateUrl) && (
                  <div className="col-span-2">
                    <p className="text-[11px] text-slate-500 font-semibold uppercase">Documents Uploaded</p>
                    <p className="text-slate-900 font-medium border-b border-slate-200 pb-1 text-xs">
                      {[
                        submittedData.dobDocumentUrl ? 'D.O.B Proof Attached' : '',
                        submittedData.aadhaarDocumentUrl ? 'Aadhaar Card Attached' : '',
                        submittedData.admitCardUrl ? 'Admit Card Attached' : '',
                        submittedData.passCertificateUrl ? 'Pass Certificate Attached' : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                )}
              </div>

              {/* Passport Photo Box on Slip */}
              <div className="w-28 h-36 border border-slate-300 rounded-lg overflow-hidden bg-slate-50 flex items-center justify-center shrink-0 self-start mx-auto sm:mx-0">
                {submittedData.photoUrl ? (
                  <img
                    src={submittedData.photoUrl}
                    alt={submittedData.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[10px] text-slate-400 text-center px-2">Passport Photo</span>
                )}
              </div>
            </div>

            <div className="pt-10 flex justify-between items-end text-xs text-slate-600">
              <div className="text-center">
                <div className="w-32 border-b border-slate-400 mb-1.5"></div>
                <p>Parent's Signature</p>
              </div>
              <div className="text-center">
                <div className="w-32 border-b border-slate-400 mb-1.5"></div>
                <p>Principal's Signature</p>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex flex-col sm:flex-row gap-3 print:hidden">
            <button
              type="button"
              onClick={handlePrint}
              className="flex-1 flex items-center justify-center gap-2 bg-blue-600 text-white text-sm font-semibold py-2.5 px-4 rounded-lg hover:bg-blue-700 transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Print / Save PDF
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex-1 bg-slate-900 text-white text-sm font-semibold py-2.5 px-4 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Return to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-6 px-3 sm:px-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              stopDocCamera();
              navigate('/');
            }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Home
          </button>
          <span className="text-xs font-medium text-slate-500">
            Fields marked * are required
          </span>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          {/* Compact Institutional Header */}
          <div className="bg-slate-900 text-white px-5 py-4 sm:px-7 sm:py-5 border-b border-slate-800 flex items-center gap-3.5">
            {settings.logoUrl && (
              <img
                src={settings.logoUrl}
                alt={settings.schoolName}
                className="w-11 h-11 rounded-lg bg-white p-1 object-contain shrink-0"
              />
            )}
            <div className="min-w-0">
              <p className="text-xs font-medium text-blue-300 truncate">{settings.schoolName}</p>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight leading-snug">
                {settings.admissionPageTitle}
              </h1>
              <p className="text-xs text-slate-300 mt-0.5 line-clamp-1">
                {settings.admissionPageSubtitle}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-5">
            {/* Top Row: Student & Academic Details + Passport Photo Capture */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Column: Academic & Student Basic Info */}
              <div className="lg:col-span-8 space-y-4">
                <div className="border-b border-slate-200 pb-1.5 flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    1. Student & Academic Information
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Admission for Class *
                    </label>
                    <select
                      name="class"
                      value={selectedClass}
                      onChange={(e) => setSelectedClass(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none text-sm text-slate-900"
                      required
                    >
                      <option value="">Select Class</option>
                      {[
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
                      ].map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      name="fullName"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none text-sm text-slate-900"
                      placeholder="Student's Legal Name"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Gender *
                    </label>
                    <select
                      name="gender"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none text-sm text-slate-900"
                      required
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Date of Birth (D.O.B) *
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        name="dob"
                        maxLength={10}
                        placeholder="DD/MM/YYYY"
                        onChange={handleDateInputChange}
                        className="flex-1 min-w-0 px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none text-sm text-slate-900"
                        required
                      />
                      <input
                        ref={dobDocInputRef}
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={(e) => handleDocFileUpload('dob', e)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => dobDocInputRef.current?.click()}
                        title="Browse DOB Document (Image / PDF)"
                        aria-label="Browse DOB Document"
                        className={`h-[38px] w-[38px] shrink-0 flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                          dobDocUrl
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-slate-50 border-slate-300 text-slate-600 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-300'
                        }`}
                      >
                        <FolderOpen className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openDocCamera('dob')}
                        title="Capture DOB Document via Camera"
                        aria-label="Capture DOB Document via Camera"
                        className="h-[38px] w-[38px] shrink-0 flex items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50/80 text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer"
                      >
                        <Camera className="w-4 h-4" />
                      </button>
                    </div>
                    {dobDocUrl && (
                      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-emerald-700 font-medium">
                        <span className="inline-flex items-center gap-1 truncate">
                          <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                          DOB proof attached
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc({ title: 'Date of Birth Document', url: dobDocUrl })}
                            className="inline-flex items-center gap-0.5 text-blue-600 hover:underline font-semibold cursor-pointer"
                          >
                            <Eye className="w-3 h-3" /> View
                          </button>
                          <button
                            type="button"
                            onClick={() => setDobDocUrl(null)}
                            className="text-rose-600 hover:text-rose-700 cursor-pointer"
                            title="Remove DOB document"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mobile Number *
                    </label>
                    <input
                      type="tel"
                      name="mobile"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none text-sm text-slate-900"
                      placeholder="e.g. 9876543210"
                      required
                    />
                  </div>
                </div>

                {isHSClass && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-indigo-200/70 pb-1.5">
                      <span className="text-xs font-bold uppercase tracking-wider text-indigo-900">
                        {selectedClass} Roll, Number &amp; Documents
                      </span>
                      <span className="text-[11px] font-medium text-indigo-700">
                        High-clarity auto-optimized upload &amp; capture
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Roll *
                        </label>
                        <input
                          type="text"
                          name="hsRoll"
                          value={hsRoll}
                          onChange={(e) => setHsRoll(e.target.value)}
                          placeholder="e.g. 1204 or B24-001"
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 outline-none text-sm text-slate-900 uppercase"
                          required={isHSClass}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Number *
                        </label>
                        <input
                          type="text"
                          name="hsNumber"
                          value={hsNumber}
                          onChange={(e) => setHsNumber(e.target.value)}
                          placeholder="e.g. 045812"
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 outline-none text-sm text-slate-900 uppercase"
                          required={isHSClass}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Admit Card (Upload / Capture)
                        </label>
                        <input
                          ref={admitCardInputRef}
                          type="file"
                          accept="image/*,application/pdf"
                          onChange={(e) => handleDocFileUpload('admitCard', e)}
                          className="hidden"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => admitCardInputRef.current?.click()}
                            className={`flex-1 h-[38px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                              admitCardUrl
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-white border-slate-300 text-slate-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300'
                            }`}
                          >
                            <FolderOpen className="w-4 h-4 shrink-0" />
                            <span>{admitCardUrl ? 'Replace File' : 'Upload Admit Card'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openDocCamera('admitCard')}
                            title="Capture Admit Card via Camera"
                            aria-label="Capture Admit Card via Camera"
                            className="h-[38px] px-3 shrink-0 inline-flex items-center justify-center gap-1 rounded-lg border border-indigo-200 bg-indigo-100/80 text-indigo-800 hover:bg-indigo-200/80 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Camera className="w-4 h-4 shrink-0" />
                            <span>Capture</span>
                          </button>
                        </div>
                        {admitCardUrl && (
                          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-emerald-700 font-medium">
                            <span className="inline-flex items-center gap-1 truncate">
                              <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                              Admit Card attached
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setPreviewDoc({ title: 'Admit Card', url: admitCardUrl })}
                                className="inline-flex items-center gap-0.5 text-blue-600 hover:underline font-semibold cursor-pointer"
                              >
                                <Eye className="w-3 h-3" /> View
                              </button>
                              <button
                                type="button"
                                onClick={() => setAdmitCardUrl(null)}
                                className="text-rose-600 hover:text-rose-700 cursor-pointer"
                                title="Remove Admit Card"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Pass Certificate (Upload / Capture)
                        </label>
                        <input
                          ref={passCertInputRef}
                          type="file"
                          accept="image/*,application/pdf"
                          onChange={(e) => handleDocFileUpload('passCertificate', e)}
                          className="hidden"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => passCertInputRef.current?.click()}
                            className={`flex-1 h-[38px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                              passCertificateUrl
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-white border-slate-300 text-slate-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300'
                            }`}
                          >
                            <FolderOpen className="w-4 h-4 shrink-0" />
                            <span>{passCertificateUrl ? 'Replace File' : 'Upload Certificate'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openDocCamera('passCertificate')}
                            title="Capture Pass Certificate via Camera"
                            aria-label="Capture Pass Certificate via Camera"
                            className="h-[38px] px-3 shrink-0 inline-flex items-center justify-center gap-1 rounded-lg border border-indigo-200 bg-indigo-100/80 text-indigo-800 hover:bg-indigo-200/80 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Camera className="w-4 h-4 shrink-0" />
                            <span>Capture</span>
                          </button>
                        </div>
                        {passCertificateUrl && (
                          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-emerald-700 font-medium">
                            <span className="inline-flex items-center gap-1 truncate">
                              <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                              Pass Certificate attached
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setPreviewDoc({ title: 'Pass Certificate', url: passCertificateUrl })}
                                className="inline-flex items-center gap-0.5 text-blue-600 hover:underline font-semibold cursor-pointer"
                              >
                                <Eye className="w-3 h-3" /> View
                              </button>
                              <button
                                type="button"
                                onClick={() => setPassCertificateUrl(null)}
                                className="text-rose-600 hover:text-rose-700 cursor-pointer"
                                title="Remove Pass Certificate"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Compact Passport Photo Capture & Upload */}
              <div className="lg:col-span-4 bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col items-center">
                <div className="w-full flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Student Photo
                  </span>
                  {photoPreview && !isCameraActive && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setIsPhotoEditorOpen(true)}
                        className="p-1 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                        title="Crop & Adjust Photo"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhotoPreview(null)}
                        className="p-1 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                        title="Remove Photo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Passport Frame */}
                <div className="relative w-32 h-40 rounded-lg border-2 border-dashed border-slate-300 bg-white overflow-hidden flex items-center justify-center">
                  {isCameraActive ? (
                    <>
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
                      />
                      <div className="absolute top-1.5 right-1.5 flex gap-1">
                        <button
                          type="button"
                          onClick={toggleCamera}
                          className="p-1.5 bg-slate-900/75 text-white rounded-full hover:bg-slate-900 transition-colors cursor-pointer"
                          title="Switch Camera"
                        >
                          <RefreshCcw className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="p-1.5 bg-rose-600/90 text-white rounded-full hover:bg-rose-700 transition-colors cursor-pointer"
                          title="Close Camera"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={capturePhoto}
                        className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-blue-600 text-white px-3 py-1 rounded-full text-xs font-semibold shadow-md hover:bg-blue-700 transition-colors flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" /> Capture
                      </button>
                    </>
                  ) : photoPreview ? (
                    <img
                      src={photoPreview}
                      alt="Student preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center text-center px-2 text-slate-400">
                      <User className="w-9 h-9 mb-1 opacity-60" />
                      <span className="text-[11px] font-medium leading-tight">
                        Passport Size Photo
                      </span>
                    </div>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />

                {!isCameraActive && (
                  <div className="mt-2.5 grid grid-cols-2 gap-2 w-full">
                    <button
                      type="button"
                      onClick={() => startCamera()}
                      className="flex items-center justify-center gap-1.5 px-2.5 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" /> Camera
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center justify-center gap-1.5 px-2.5 py-2 bg-white text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" /> Upload
                    </button>
                  </div>
                )}

                {cameraError && (
                  <p className="mt-2 text-[11px] text-rose-600 text-center leading-snug">
                    {cameraError}
                  </p>
                )}
              </div>
            </div>

            {/* Section 2: Family & Address */}
            <div className="space-y-3.5">
              <div className="border-b border-slate-200 pb-1.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  2. Family & Residential Address
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Father's Name *
                  </label>
                  <input
                    type="text"
                    name="fatherName"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none text-sm text-slate-900"
                    placeholder="Father's Full Name"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mother's Name *
                  </label>
                  <input
                    type="text"
                    name="motherName"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none text-sm text-slate-900"
                    placeholder="Mother's Full Name"
                    required
                  />
                </div>
                <div className="sm:col-span-2 rounded-xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50 via-sky-50 to-emerald-50 p-4 space-y-3.5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200/80 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-600 to-blue-600 text-white shadow-xs">
                        <MapPin className="w-4 h-4" />
                      </span>
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-indigo-950">
                          Residential Address *
                        </label>
                        <p className="text-[11px] font-medium text-indigo-700">
                          Select State → District → Sub-District → Village (Post Office & PIN fill automatically)
                        </p>
                      </div>
                    </div>
                  </div>

                  <input type="hidden" name="address" value={formattedAddress} />

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {/* 1. State */}
                    <div className="rounded-lg bg-indigo-100/70 border border-indigo-300 p-2.5">
                      <label className="flex items-center gap-1.5 text-xs font-bold text-indigo-900 mb-1.5">
                        <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px]">
                          1
                        </span>
                        State *
                      </label>
                      <select
                        value={selectedState}
                        onChange={(e) => handleStateChange(e.target.value)}
                        className="w-full px-2.5 py-2 bg-white border border-indigo-300 rounded-lg focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-600 outline-none text-sm font-medium text-indigo-950"
                        required
                      >
                        <option value="">Select State</option>
                        {availableStates.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* 2. District */}
                    <div
                      className={`rounded-lg border p-2.5 transition-colors ${
                        selectedState
                          ? 'bg-sky-100/75 border-sky-300'
                          : 'bg-sky-50/50 border-sky-200/80 opacity-80'
                      }`}
                    >
                      <label className="flex items-center justify-between text-xs font-bold text-sky-900 mb-1.5">
                        <span className="flex items-center gap-1.5">
                          <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-sky-600 text-white text-[10px]">
                            2
                          </span>
                          District *
                        </span>
                        {isLoadingStateData && (
                          <span className="text-[10px] font-semibold text-sky-700">Loading...</span>
                        )}
                      </label>
                      <select
                        value={selectedDistrict}
                        onChange={(e) => handleDistrictChange(e.target.value)}
                        disabled={!selectedState || isLoadingStateData}
                        className="w-full px-2.5 py-2 bg-white border border-sky-300 rounded-lg focus:ring-2 focus:ring-sky-500/25 focus:border-sky-600 outline-none text-sm font-medium text-sky-950 disabled:bg-sky-50 disabled:text-sky-700/60"
                        required
                      >
                        <option value="">
                          {!selectedState
                            ? 'Select State first'
                            : isLoadingStateData
                              ? 'Loading districts...'
                              : 'Select District'}
                        </option>
                        {availableDistricts.map((dist) => (
                          <option key={dist} value={dist}>
                            {dist}
                          </option>
                        ))}
                        {selectedState && !isLoadingStateData && (
                          <option value={OTHER_OPTION}>Other District (Enter Manually)</option>
                        )}
                      </select>
                      {selectedDistrict === OTHER_OPTION && (
                        <input
                          type="text"
                          value={customDistrict}
                          onChange={(e) => setCustomDistrict(e.target.value)}
                          placeholder="Enter District name"
                          className="mt-2 w-full px-2.5 py-1.5 bg-white border border-sky-300 rounded-lg focus:ring-2 focus:ring-sky-500/25 focus:border-sky-600 outline-none text-sm text-sky-950"
                          required
                        />
                      )}
                    </div>

                    {/* 3. Sub-District */}
                    <div
                      className={`rounded-lg border p-2.5 transition-colors ${
                        selectedDistrict
                          ? 'bg-teal-100/75 border-teal-300'
                          : 'bg-teal-50/50 border-teal-200/80 opacity-80'
                      }`}
                    >
                      <label className="flex items-center gap-1.5 text-xs font-bold text-teal-900 mb-1.5">
                        <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-teal-600 text-white text-[10px]">
                          3
                        </span>
                        Sub-District *
                      </label>
                      {selectedDistrict === OTHER_OPTION ? (
                        <input
                          type="text"
                          value={customSubDistrict}
                          onChange={(e) => setCustomSubDistrict(e.target.value)}
                          placeholder="Enter Sub-District / Circle"
                          className="w-full px-2.5 py-2 bg-white border border-teal-300 rounded-lg focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600 outline-none text-sm font-medium text-teal-950"
                          required
                        />
                      ) : (
                        <>
                          <select
                            value={selectedSubDistrict}
                            onChange={(e) => handleSubDistrictChange(e.target.value)}
                            disabled={!selectedDistrict}
                            className="w-full px-2.5 py-2 bg-white border border-teal-300 rounded-lg focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600 outline-none text-sm font-medium text-teal-950 disabled:bg-teal-50 disabled:text-teal-700/60"
                            required
                          >
                            <option value="">
                              {selectedDistrict ? 'Select Sub-District' : 'Select District first'}
                            </option>
                            {availableSubDistricts.map((sub) => (
                              <option key={sub} value={sub}>
                                {sub}
                              </option>
                            ))}
                            {selectedDistrict && (
                              <option value={OTHER_OPTION}>Other Sub-District (Enter Manually)</option>
                            )}
                          </select>
                          {selectedSubDistrict === OTHER_OPTION && (
                            <input
                              type="text"
                              value={customSubDistrict}
                              onChange={(e) => setCustomSubDistrict(e.target.value)}
                              placeholder="Enter Sub-District / Circle"
                              className="mt-2 w-full px-2.5 py-1.5 bg-white border border-teal-300 rounded-lg focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600 outline-none text-sm text-teal-950"
                              required
                            />
                          )}
                        </>
                      )}
                    </div>

                    {/* 4. Village / Town (Complete Sub-District List) */}
                    <div
                      className={`rounded-lg border p-2.5 transition-colors ${
                        selectedSubDistrict
                          ? 'bg-emerald-100/75 border-emerald-300'
                          : 'bg-emerald-50/50 border-emerald-200/80 opacity-80'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                          <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px]">
                            4
                          </span>
                          Village / Town *
                        </label>
                        {availableVillages.length > 0 && (
                          <span className="text-[10px] font-bold text-emerald-800 bg-emerald-200/70 px-1.5 py-0.5 rounded">
                            {availableVillages.length} villages
                          </span>
                        )}
                      </div>
                      {selectedDistrict === OTHER_OPTION || selectedSubDistrict === OTHER_OPTION ? (
                        <input
                          type="text"
                          value={customVillage}
                          onChange={(e) => setCustomVillage(e.target.value)}
                          placeholder="Enter Village / Town name"
                          className="w-full px-2.5 py-2 bg-white border border-emerald-300 rounded-lg focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 outline-none text-sm font-medium text-emerald-950"
                          required
                        />
                      ) : (
                        <>
                          {availableVillages.length > 20 && (
                            <input
                              type="text"
                              value={villageFilter}
                              onChange={(e) => setVillageFilter(e.target.value)}
                              placeholder="Quick filter village name..."
                              className="mb-1.5 w-full px-2.5 py-1 bg-white/95 border border-emerald-300 rounded-md focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 outline-none text-xs text-emerald-950"
                            />
                          )}
                          <select
                            value={selectedVillage}
                            onChange={(e) => handleVillageChange(e.target.value)}
                            disabled={!selectedSubDistrict}
                            className="w-full px-2.5 py-2 bg-white border border-emerald-300 rounded-lg focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 outline-none text-sm font-medium text-emerald-950 disabled:bg-emerald-50 disabled:text-emerald-700/60"
                            required
                          >
                            <option value="">
                              {selectedSubDistrict
                                ? `Select Village (${filteredVillages.length})`
                                : 'Select Sub-District first'}
                            </option>
                            {filteredVillages.map((vName) => (
                              <option key={vName} value={vName}>
                                {vName}
                              </option>
                            ))}
                            {selectedSubDistrict && (
                              <option value={OTHER_OPTION}>Other Village (Enter Manually)</option>
                            )}
                          </select>
                          {selectedVillage === OTHER_OPTION && (
                            <input
                              type="text"
                              value={customVillage}
                              onChange={(e) => setCustomVillage(e.target.value)}
                              placeholder="Enter Village / Town name"
                              className="mt-2 w-full px-2.5 py-1.5 bg-white border border-emerald-300 rounded-lg focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 outline-none text-sm text-emerald-950"
                              required
                            />
                          )}
                        </>
                      )}
                    </div>

                    {/* 5. Post Office (Official India Post Dropdown + Auto-fill) */}
                    <div
                      className={`rounded-lg border p-2.5 transition-colors ${
                        postOffice
                          ? 'bg-violet-100/80 border-violet-400'
                          : 'bg-violet-50/70 border-violet-200'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="flex items-center gap-1.5 text-xs font-bold text-violet-900">
                          <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-violet-600 text-white text-[10px]">
                            5
                          </span>
                          Post Office *
                        </label>
                        {isPinAutoFilled && postOffice && (
                          <span className="text-[10px] font-bold uppercase tracking-wide text-violet-900 bg-violet-200/80 px-1.5 py-0.5 rounded">
                            Verified PO
                          </span>
                        )}
                      </div>
                      {districtPOGroups.all.length > 0 || pinLookupOffices.length > 0 ? (
                        <>
                          <select
                            value={selectedPostOfficeOption}
                            onChange={(e) => handlePostOfficeOptionChange(e.target.value)}
                            disabled={!selectedDistrict}
                            className="w-full px-2.5 py-2 bg-white border border-violet-300 rounded-lg focus:ring-2 focus:ring-violet-500/25 focus:border-violet-600 outline-none text-sm font-medium text-violet-950 disabled:bg-violet-50 disabled:text-violet-700/60"
                            required
                          >
                            <option value="">
                              {selectedDistrict ? 'Select Official Post Office' : 'Select District first'}
                            </option>
                            {pinLookupOffices.length > 0 && (
                              <optgroup label={`PIN ${pinCode} Post Offices`}>
                                {pinLookupOffices.map((po) => (
                                  <option key={`pin-${po.n}-${po.p}`} value={`${po.n}|${po.p}`}>
                                    {po.n} ({po.p})
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {districtPOGroups.suggested.length > 0 && (
                              <optgroup label={`${selectedSubDistrict || 'Area'} Post Offices`}>
                                {districtPOGroups.suggested.map((po) => (
                                  <option key={`sug-${po.n}-${po.p}`} value={`${po.n}|${po.p}`}>
                                    {po.n} ({po.p})
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {districtPOGroups.all.length > 0 && (
                              <optgroup label={`All ${selectedDistrict} Post Offices`}>
                                {districtPOGroups.all.map((po) => (
                                  <option key={`all-${po.n}-${po.p}`} value={`${po.n}|${po.p}`}>
                                    {po.n} ({po.p})
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            <option value={OTHER_OPTION}>Other Post Office (Enter Manually)</option>
                          </select>
                          {selectedPostOfficeOption === OTHER_OPTION && (
                            <input
                              type="text"
                              value={customPostOffice}
                              onChange={(e) => setCustomPostOffice(e.target.value)}
                              placeholder="Enter Post Office name"
                              className="mt-2 w-full px-2.5 py-1.5 bg-white border border-violet-300 rounded-lg focus:ring-2 focus:ring-violet-500/25 focus:border-violet-600 outline-none text-sm text-violet-950"
                              required
                            />
                          )}
                        </>
                      ) : (
                        <input
                          type="text"
                          value={customPostOffice}
                          onChange={(e) => {
                            setSelectedPostOfficeOption(OTHER_OPTION);
                            setCustomPostOffice(e.target.value);
                          }}
                          placeholder="Enter Post Office name"
                          className="w-full px-2.5 py-2 bg-white border border-violet-300 rounded-lg focus:ring-2 focus:ring-violet-500/25 focus:border-violet-600 outline-none text-sm font-semibold text-violet-950"
                          required
                        />
                      )}
                    </div>

                    {/* 6. PIN Code (Auto-filled from Official India Post / Editable lookup) */}
                    <div
                      className={`rounded-lg border p-2.5 transition-colors ${
                        pinCode
                          ? 'bg-amber-100/85 border-amber-400'
                          : 'bg-amber-50/70 border-amber-200'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                          <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-amber-600 text-white text-[10px]">
                            6
                          </span>
                          PIN Code *
                        </label>
                        {isPinAutoFilled && pinCode ? (
                          <button
                            type="button"
                            onClick={() => {
                              setIsPinAutoFilled(false);
                              setSelectedPostOfficeOption('');
                              setPinCode('');
                            }}
                            className="text-[10px] font-bold uppercase tracking-wide text-emerald-800 bg-emerald-200/80 hover:bg-emerald-300/80 px-1.5 py-0.5 rounded cursor-pointer"
                            title="Click to enter a different PIN code"
                          >
                            Auto-filled • Edit
                          </button>
                        ) : null}
                      </div>
                      <input
                        type="text"
                        value={pinCode}
                        readOnly={isPinAutoFilled}
                        maxLength={6}
                        pattern="\d{6}"
                        onChange={(e) => handlePinCodeInput(e.target.value)}
                        placeholder={isPinAutoFilled ? '' : 'Auto-fills on PO or enter 6-digit PIN'}
                        className={`w-full px-2.5 py-2 border rounded-lg outline-none text-sm font-bold tracking-wider ${
                          isPinAutoFilled
                            ? 'bg-amber-50 border-amber-400 text-amber-950 cursor-default'
                            : 'bg-white border-amber-300 text-amber-950 focus:ring-2 focus:ring-amber-500/25 focus:border-amber-600'
                        }`}
                        required
                      />
                    </div>
                  </div>

                  {formattedAddress && (
                    <div className="rounded-lg bg-gradient-to-r from-indigo-600 via-teal-600 to-emerald-600 px-3.5 py-2 text-xs text-white flex items-center gap-2 shadow-xs">
                      <MapPin className="w-3.5 h-3.5 shrink-0 text-amber-200" />
                      <span className="font-semibold text-indigo-100 shrink-0">Selected Address:</span>
                      <span className="font-bold truncate">{formattedAddress}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Section 3: National Identification (Optional) */}
            <div className="space-y-3.5">
              <div className="border-b border-slate-200 pb-1.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  3. Identification Details (Optional)
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Aadhaar No. (12 Digits)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      name="aadhaar"
                      pattern="\d{12}"
                      className="flex-1 min-w-0 px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none text-sm text-slate-900"
                      placeholder="12-digit number"
                    />
                    <input
                      ref={aadhaarDocInputRef}
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={(e) => handleDocFileUpload('aadhaar', e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => aadhaarDocInputRef.current?.click()}
                      title="Browse Aadhaar Document (Image / PDF)"
                      aria-label="Browse Aadhaar Document"
                      className={`h-[38px] w-[38px] shrink-0 flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                        aadhaarDocUrl
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-slate-50 border-slate-300 text-slate-600 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-300'
                      }`}
                    >
                      <FolderOpen className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openDocCamera('aadhaar')}
                      title="Capture Aadhaar via Camera"
                      aria-label="Capture Aadhaar via Camera"
                      className="h-[38px] w-[38px] shrink-0 flex items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50/80 text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                    </button>
                  </div>
                  {aadhaarDocUrl && (
                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-emerald-700 font-medium">
                      <span className="inline-flex items-center gap-1 truncate">
                        <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                        Aadhaar attached
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc({ title: 'Aadhaar Document', url: aadhaarDocUrl })}
                          className="inline-flex items-center gap-0.5 text-blue-600 hover:underline font-semibold cursor-pointer"
                        >
                          <Eye className="w-3 h-3" /> View
                        </button>
                        <button
                          type="button"
                          onClick={() => setAadhaarDocUrl(null)}
                          className="text-rose-600 hover:text-rose-700 cursor-pointer"
                          title="Remove Aadhaar document"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    PEN No.
                  </label>
                  <input
                    type="text"
                    name="pen"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none text-sm text-slate-900"
                    placeholder="Enter PEN"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    APAAR ID
                  </label>
                  <input
                    type="text"
                    name="apaar"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none text-sm text-slate-900"
                    placeholder="Enter APAAR ID"
                  />
                </div>
              </div>
              {(docUploadError || docCameraError) && (
                <p className="text-xs text-rose-600 font-medium">
                  {docUploadError || docCameraError}
                </p>
              )}
            </div>

            {/* Compact Submit Bar */}
            <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                I confirm that all details provided above are accurate and true.
              </p>
              <button
                type="submit"
                disabled={isSubmitting}
                className="sm:w-auto w-full px-7 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-lg shadow-sm hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer shrink-0"
              >
                {isSubmitting ? 'Submitting...' : 'Submit Application'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {isPhotoEditorOpen && photoPreview && (
        <PhotoEditor
          photoUrl={photoPreview}
          onClose={() => setIsPhotoEditorOpen(false)}
          onSave={(editedPhotoUrl) => {
            setPhotoPreview(editedPhotoUrl);
            setIsPhotoEditorOpen(false);
          }}
        />
      )}

      {activeDocCameraTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={stopDocCamera}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
              <span className="text-sm font-bold">
                {activeDocCameraTarget === 'dob'
                  ? 'Capture Birth Proof (D.O.B Document)'
                  : activeDocCameraTarget === 'admitCard'
                    ? 'Capture Admit Card'
                    : activeDocCameraTarget === 'passCertificate'
                      ? 'Capture Pass Certificate'
                      : 'Capture Aadhaar Document'}
              </span>
              <button
                type="button"
                onClick={stopDocCamera}
                className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
                aria-label="Close camera"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div className="relative aspect-[4/3] w-full rounded-xl bg-slate-950 overflow-hidden">
                <video
                  ref={docVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${
                    docCameraFacingMode === 'user' ? 'scale-x-[-1]' : ''
                  }`}
                />
                <button
                  type="button"
                  onClick={toggleDocCamera}
                  className="absolute top-2.5 right-2.5 p-2 rounded-full bg-slate-900/75 text-white hover:bg-slate-900 transition-colors cursor-pointer"
                  title="Switch Camera"
                >
                  <RefreshCcw className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={stopDocCamera}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={captureDocCamera}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" /> Capture Document
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {previewDoc && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-lg max-h-[85vh] overflow-hidden shadow-xl border border-slate-200 flex flex-col"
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
        </div>
      )}
    </div>
  );
}
