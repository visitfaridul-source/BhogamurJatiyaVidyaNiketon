import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSchool } from '../context/SchoolContext';
import { useWebsite } from '../context/WebsiteContext';
import PhotoEditor from '../components/PhotoEditor';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Printer,
  RefreshCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';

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

  // Student Photo Capture & Upload states
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isPhotoEditorOpen, setIsPhotoEditorOpen] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    return () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const startCamera = async (mode: 'user' | 'environment' = facingMode) => {
    setCameraError(null);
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

    try {
      const formData = new FormData(e.currentTarget);

      const newAdmission = {
        id: `REQ-${Date.now().toString().slice(-6)}`,
        submitDate: ensureDDMMYYYY(new Date()),
        name: (formData.get('fullName') as string).trim(),
        gender: (formData.get('gender') as string) || 'Male',
        class: formData.get('class') as string,
        dob: ensureDDMMYYYY(formData.get('dob') as string),
        parentName: (formData.get('fatherName') as string).trim(),
        motherName: (formData.get('motherName') as string).trim(),
        phone: (formData.get('mobile') as string).trim(),
        address: (formData.get('address') as string).trim(),
        aadhaar: ((formData.get('aadhaar') as string) || '').trim(),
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
                <div className="col-span-2">
                  <p className="text-[11px] text-slate-500 font-semibold uppercase">Residential Address</p>
                  <p className="text-slate-900 font-medium border-b border-slate-200 pb-1">
                    {submittedData.address}
                  </p>
                </div>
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
                    <input
                      type="text"
                      name="dob"
                      maxLength={10}
                      placeholder="DD/MM/YYYY"
                      onChange={handleDateInputChange}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none text-sm text-slate-900"
                      required
                    />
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
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Residential Address *
                  </label>
                  <textarea
                    name="address"
                    rows={2}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none resize-none text-sm text-slate-900"
                    placeholder="Village / Street, Post Office, District, PIN Code..."
                    required
                  />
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
                  <input
                    type="text"
                    name="aadhaar"
                    pattern="\d{12}"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none text-sm text-slate-900"
                    placeholder="12-digit number"
                  />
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
    </div>
  );
}
