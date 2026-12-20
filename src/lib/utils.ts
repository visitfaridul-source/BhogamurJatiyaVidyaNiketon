import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Normalizes any roll number string/number into clean serial integer format (1, 2, 3... 55, 56)
 * Removes non-digits, prefixes like 'Roll', and leading zeros.
 */
export function formatSerialRoll(rawRoll?: string | number | null): string {
  if (rawRoll === undefined || rawRoll === null) return '';
  const str = String(rawRoll).trim();
  if (!str || str === '-') return '';
  const digits = str.replace(/\D/g, '');
  const num = parseInt(digits, 10);
  if (!isNaN(num) && num > 0) {
    return String(num);
  }
  return str;
}

/**
 * Matches a student from a list using admission ID (case-insensitive & trimmed),
 * or fallbacks to Name + Class, or Name.
 */
export function findMatchingStudent<T extends { id: string; name: string; class?: string; roll?: string; [key: string]: any }>(
  students: T[],
  studentId?: string,
  studentName?: string,
  className?: string
): T | undefined {
  if (!students || students.length === 0) return undefined;
  const normId = (studentId || '').trim().toLowerCase();
  const normName = (studentName || '').trim().toLowerCase();
  const normClass = (className || '').trim().toLowerCase();

  // 1. Direct ID match (case-insensitive & trimmed)
  if (normId) {
    const byId = students.find(s => (s.id || '').trim().toLowerCase() === normId);
    if (byId) return byId;
  }

  // 2. Exact Name + Class match
  if (normName && normClass) {
    const byNameAndClass = students.find(s =>
      (s.name || '').trim().toLowerCase() === normName &&
      (s.class || '').trim().toLowerCase().includes(normClass.split('-')[0].trim())
    );
    if (byNameAndClass) return byNameAndClass;
  }

  // 3. Name match
  if (normName) {
    const byName = students.find(s => (s.name || '').trim().toLowerCase() === normName);
    if (byName) return byName;
  }

  return undefined;
}

/**
 * Resolves the roll number for a student result.
 * - If student is found in register and has a defined roll in register: returns that roll (1, 2, 3...).
 * - If student is found in register but has NO roll defined in register:
 *     does NOT auto-assign any roll! Only returns a roll if explicitly manually set. Otherwise empty string ''.
 * - If student is not in register:
 *     returns the result roll if present, else ''.
 */
export function resolveResultRoll(
  matchedStudent?: { roll?: string | null } | null,
  result?: { roll?: string | null; isManualRoll?: boolean } | null
): string {
  const registerRoll = formatSerialRoll(matchedStudent?.roll);
  if (registerRoll) return registerRoll;

  // Student exists in student admission register, but roll is NOT defined in register
  if (matchedStudent) {
    if (result?.isManualRoll && result.roll) {
      return formatSerialRoll(result.roll);
    }
    return '';
  }

  // Fallback for results where student profile is not in students table
  return formatSerialRoll(result?.roll);
}

/**
 * Normalizes a class string to its base class token (e.g. "Class 10 - A" -> "class 10").
 */
export function normalizeResultClassBase(className?: string | null): string {
  return String(className || '')
    .split('-')[0]
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * Normalizes a student ID / Admission number for strict duplicate checks.
 */
export function normalizeStudentIdKey(studentId?: string | null): string {
  return String(studentId || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
}

/**
 * Builds the strict uniqueness key for a result record: same class + same student ID / Admission No.
 * Falls back to class + student name only when studentId is empty.
 */
export function getResultUniqueKey(
  className?: string | null,
  studentId?: string | null,
  studentName?: string | null
): string {
  const cls = normalizeResultClassBase(className) || 'unknown';
  const idKey = normalizeStudentIdKey(studentId);
  if (idKey) return `${cls}::${idKey}`;
  const nameKey = String(studentName || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return `${cls}::name::${nameKey || 'unknown'}`;
}

/**
 * Generates a deterministic Firestore-safe document ID so the same class + student/adm ID
 * maps to one unique record and cannot be duplicated across repeated imports.
 */
export function buildUniqueResultDocId(className: string, studentId: string): string {
  const clsSlug = normalizeResultClassBase(className).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'cls';
  const idSlug = normalizeStudentIdKey(studentId).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'adm';
  return `RESU_${clsSlug}_${idSlug}`.slice(0, 120);
}

/**
 * Deduplicates result records by (classBase + studentId/admNo).
 * Keeps the last/latest record for any collision and returns removed duplicate IDs.
 */
export function deduplicateStudentResults<
  T extends { id: string; className?: string; studentId?: string; studentName?: string }
>(items: T[]): { unique: T[]; duplicateIds: string[] } {
  const keyToIndex = new Map<string, number>();
  const unique: T[] = [];
  const duplicateIds: string[] = [];

  for (const item of items) {
    const key = getResultUniqueKey(item.className, item.studentId, item.studentName);
    const existingIdx = keyToIndex.get(key);
    if (existingIdx !== undefined) {
      duplicateIds.push(unique[existingIdx].id);
      unique[existingIdx] = item;
    } else {
      keyToIndex.set(key, unique.length);
      unique.push(item);
    }
  }

  return { unique, duplicateIds };
}

export function compressImage(base64Str: string, maxWidth = 800, maxHeight = 800, quality = 0.7): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.src = base64Str;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;

      if (width > height) {
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
      } else {
        if (height > maxHeight) {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // preserve transparency for PNGs by using webp or png. Webp supports both compression and transparency.
        const outputType = base64Str.startsWith('data:image/png') ? 'image/png' : 'image/jpeg';
        
        // If it's a JPEG, we can use quality. For PNG, quality is ignored but that's fine.
        // Even better, just use webp if supported, but let's stick to matching input type for safety.
        if (outputType === 'image/jpeg') {
           ctx.fillStyle = '#FFFFFF';
           ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, 0, 0, width, height);
        
        resolve(canvas.toDataURL(outputType, quality));
      } else {
        resolve(base64Str);
      }
    };
    img.onerror = () => {
      resolve(base64Str);
    };
  });
}

/**
 * Optimizes uploaded/captured documents (Admit Card, Pass Certificate, DOB Proof, Aadhaar)
 * so text and seals stay crisp and readable while capping payload size cleanly for Firestore (~145 KB).
 */
export function optimizeDocumentSource(
  source: HTMLImageElement | HTMLVideoElement,
  maxEdge = 1280,
  maxDataUrlChars = 195_000
): string | null {
  const srcWidth = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const srcHeight = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  if (!srcWidth || !srcHeight) return null;

  const renderAtScale = (edgeCap: number, qualities: number[]): string | null => {
    let width = srcWidth;
    let height = srcHeight;
    if (width > edgeCap || height > edgeCap) {
      const ratio = Math.min(edgeCap / width, edgeCap / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, width, height);

    let result = '';
    for (const q of qualities) {
      result = canvas.toDataURL('image/jpeg', q);
      if (result.length <= maxDataUrlChars) {
        return result;
      }
    }
    return result;
  };

  const primary = renderAtScale(maxEdge, [0.84, 0.78, 0.72, 0.65, 0.58]);
  if (!primary) return null;
  if (primary.length <= maxDataUrlChars) return primary;

  const fallbackEdge = Math.max(840, Math.round(maxEdge * 0.75));
  return renderAtScale(fallbackEdge, [0.72, 0.64, 0.56, 0.48]) || primary;
}

export function optimizeDocumentDataUrl(
  base64Str: string,
  maxEdge = 1280,
  maxDataUrlChars = 195_000
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const optimized = optimizeDocumentSource(img, maxEdge, maxDataUrlChars);
      resolve(optimized || base64Str);
    };
    img.onerror = () => resolve(base64Str);
    img.src = base64Str;
  });
}

export function parseAdmissionDateTimestamp(dateVal?: string): number {
  if (!dateVal) return 0;
  const trimmed = dateVal.trim();
  const ddmmyyyy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (ddmmyyyy) {
    return new Date(Number(ddmmyyyy[3]), Number(ddmmyyyy[2]) - 1, Number(ddmmyyyy[1])).getTime();
  }
  const t = new Date(trimmed).getTime();
  return isNaN(t) ? 0 : t;
}

export function buildAdmissionRequestNoMap<T extends { id: string; submitDate?: string; createdAt?: number }>(
  admissions: T[]
): Map<string, string> {
  const sorted = [...admissions].sort((a, b) => {
    const dateDiff = parseAdmissionDateTimestamp(a.submitDate) - parseAdmissionDateTimestamp(b.submitDate);
    if (dateDiff !== 0) return dateDiff;
    const createdDiff = (a.createdAt || 0) - (b.createdAt || 0);
    if (createdDiff !== 0) return createdDiff;
    return a.id.localeCompare(b.id);
  });

  const map = new Map<string, string>();
  sorted.forEach((item, index) => {
    map.set(item.id, String(index + 1).padStart(2, '0'));
  });
  return map;
}

export function safeSaveRosterCache<T extends Record<string, any>>(key: string, items: T[]): void {
  try {
    const serialized = JSON.stringify(items);
    // Keep localStorage lightweight (~800 KB max per roster) so base64 photos never exhaust browser quota
    if (serialized.length <= 800_000) {
      localStorage.setItem(key, serialized);
      return;
    }
  } catch {
    // Fall through to lightweight metadata cache
  }

  try {
    const compact = items.map((item) => {
      const copy: Record<string, any> = {};
      for (const [k, v] of Object.entries(item)) {
        if (typeof v === 'string' && v.startsWith('data:') && v.length > 2048) {
          continue;
        }
        copy[k] = v;
      }
      return copy;
    });
    const compactSerialized = JSON.stringify(compact);
    if (compactSerialized.length <= 900_000) {
      localStorage.setItem(key, compactSerialized);
      return;
    }

    // Ultra-compact essential roster fields so large rosters stay cached for instant boot
    const minimal = items.map((item) => ({
      id: item.id,
      name: item.name,
      class: item.class,
      section: item.section,
      roll: item.roll,
      gender: item.gender,
      parentName: item.parentName,
      phone: item.phone,
      status: item.status,
      admissionDate: item.admissionDate,
      dob: item.dob,
      subject: item.subject,
      joinDate: item.joinDate,
    }));
    const minimalSerialized = JSON.stringify(minimal);
    if (minimalSerialized.length <= 900_000) {
      localStorage.setItem(key, minimalSerialized);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage errors silently
    }
  }
}

