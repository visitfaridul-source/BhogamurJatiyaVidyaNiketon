export interface StateListItem {
  name: string;
  slug: string;
}

export interface OfficialPostOffice {
  n: string; // OfficeName e.g. "Samaguri S.O"
  p: string; // 6-digit Pincode e.g. "782140"
}

export interface StateAddressData {
  state: string;
  districts: Record<string, Record<string, string[]>>;
  postOffices: Record<string, OfficialPostOffice[]>;
}

export const OTHER_OPTION = '__OTHER__';

// District aliases between Census administrative names and India Post division/district keys
const DISTRICT_PO_ALIASES: Record<string, string[]> = {
  ASSAM: ['ASSAM'],
  NAGAON: ['NAGAON', 'HOJAI'],
  HOJAI: ['HOJAI', 'NAGAON'],
  MORIGAON: ['MARIGAON', 'MORIGAON'],
  MARIGAON: ['MARIGAON', 'MORIGAON'],
  'KAMRUP METROPOLITAN': ['KAMRUP METRO', 'KAMRUP METROPOLITAN', 'KAMRUP'],
  'KAMRUP METRO': ['KAMRUP METRO', 'KAMRUP'],
  SONITPUR: ['SONITPUR', 'BISWANATH'],
  BISWANATH: ['BISWANATH', 'SONITPUR'],
  JORHAT: ['JORHAT', 'MAJULI'],
  MAJULI: ['MAJULI', 'JORHAT'],
  SIVASAGAR: ['SIVASAGAR', 'CHARAIDEO'],
  CHARAIDEO: ['CHARAIDEO', 'SIVASAGAR'],
  DHUBRI: ['DHUBRI', 'SOUTH SALMARA MANCACHAR'],
  'SOUTH SALMARA-MANKACHAR': ['SOUTH SALMARA MANCACHAR', 'DHUBRI'],
  'KARBI ANGLONG': ['KARBI ANGLONG', 'WEST KARBI ANGLONG'],
  'WEST KARBI ANGLONG': ['WEST KARBI ANGLONG', 'KARBI ANGLONG'],
  BAKSA: ['BAKSA', 'TAMULPUR'],
  TAMULPUR: ['TAMULPUR', 'BAKSA'],
  BARPETA: ['BARPETA', 'BAJALI'],
  BAJALI: ['BAJALI', 'BARPETA'],
};

// Verified sub-district + village -> exact India Post Office & PIN overrides
// Key format: `${subDistrict.toLowerCase()}::${normalizeName(village)}`
const VERIFIED_VILLAGE_PO_OVERRIDES: Record<string, OfficialPostOffice> = {
  // Samaguri Circle (Nagaon, Assam)
  'samaguri::bhogamur': { n: 'Samaguri S.O', p: '782140' },
  'samaguri::bhagamur': { n: 'Samaguri S.O', p: '782140' },
  'samaguri::samagurigrant': { n: 'Samaguri S.O', p: '782140' },
  'samaguri::samaguri': { n: 'Samaguri S.O', p: '782140' },
  'samaguri::bajiagaon': { n: 'Bajiagaon B.O', p: '782140' },
  'samaguri::nizbheleoguri': { n: 'Bheleoguri B.O', p: '782140' },
  'samaguri::chokitup': { n: 'Chakitop B.O', p: '782140' },
  'samaguri::geruaati': { n: 'Geruaati Bazar B.O', p: '782140' },
  'samaguri::geruagaon': { n: 'Geruaati Bazar B.O', p: '782140' },
  'samaguri::geruamukh': { n: 'Geruaati Bazar B.O', p: '782140' },
  'samaguri::kawaimari': { n: 'Kawaimari B.O', p: '782140' },
  'samaguri::magurmati': { n: 'Magurmari B.O', p: '782140' },
  'samaguri::mowamari': { n: 'Mowamari B.O', p: '782140' },
  'samaguri::padumani': { n: 'Padumoni B.O', p: '782140' },
  'samaguri::rangagorah': { n: 'Rangagarah B.O', p: '782140' },
  'samaguri::singiabebejia': { n: 'Singia B.O', p: '782140' },
  'samaguri::singiapotani': { n: 'Singia B.O', p: '782140' },
  'samaguri::udmarigaon': { n: 'Udmari B.O', p: '782140' },
  'samaguri::udmarigrant': { n: 'Udmari B.O', p: '782140' },
  'samaguri::bherbheri': { n: 'Samaguri S.O', p: '782140' },
  'samaguri::bihdubi': { n: 'Samaguri S.O', p: '782140' },
  'samaguri::gendhalibebejia': { n: 'Samaguri S.O', p: '782140' },
  'samaguri::gendhalikacharigaon': { n: 'Samaguri S.O', p: '782140' },
  'samaguri::konwaritol': { n: 'Samaguri S.O', p: '782140' },
  'samaguri::bebejia': { n: 'Samaguri S.O', p: '782140' },
  'samaguri::bamunigaon': { n: 'Samaguri S.O', p: '782140' },
  'samaguri::sonaibera': { n: 'Samaguri S.O', p: '782140' },
  'samaguri::sonaribali': { n: 'Samaguri S.O', p: '782140' },
  'samaguri::lailuri': { n: 'Lailuri B.O', p: '782120' },
  'samaguri::nizlawkhowa': { n: 'Hatlaokhowa B.O', p: '782120' },
  'samaguri::laokhowa': { n: 'Hatlaokhowa B.O', p: '782120' },
  'samaguri::kathpara': { n: 'Kathpara Bazar B.O', p: '782120' },
  'samaguri::dakhinbelguri': { n: 'Dakhin Beloguri B.O', p: '782120' },
  'samaguri::bogamukhno1': { n: 'Bagamukh B.O', p: '782120' },
  'samaguri::bogamukhno2': { n: 'Bagamukh B.O', p: '782120' },
  'samaguri::bogamukhno3': { n: 'Bagamukh B.O', p: '782120' },
  'samaguri::bogamukhno4': { n: 'Bagamukh B.O', p: '782120' },
  'samaguri::bogamukhno5': { n: 'Bagamukh B.O', p: '782120' },
  'samaguri::bogamukhno6': { n: 'Bagamukh B.O', p: '782120' },
  'samaguri::bogamukhno7': { n: 'Bagamukh B.O', p: '782120' },
  'samaguri::ambagan': { n: 'Ambagan S.O', p: '782120' },
  'samaguri::nizchapanala': { n: 'Chapanalla S.O', p: '782135' },
  'samaguri::chapanalagrant': { n: 'Chapanalla S.O', p: '782135' },
  'samaguri::kathalguri': { n: 'Kathalguri B.O', p: '782135' },
  'samaguri::amoni': { n: 'Amoni B.O', p: '782138' },
  'samaguri::missa': { n: 'Missa S.O', p: '782138' },
  'samaguri::puranasalanagrant': { n: 'Salana S.O', p: '782139' },
  'samaguri::puranigudamgaon': { n: 'Puranigudam S.O', p: '782141' },
  'samaguri::puranigudamtown': { n: 'Puranigudam S.O', p: '782141' },
  'samaguri::halowagaon': { n: 'Halowagaon B.O', p: '782141' },
  'samaguri::nizchalchali': { n: 'Chalchali B.O', p: '782141' },
  'samaguri::borangatoli': { n: 'Barangatoli B.O', p: '782141' },
  'samaguri::borghat': { n: 'Barghat B.O', p: '782125' },
  'samaguri::uttarbarghat': { n: 'Barghat B.O', p: '782125' },
  'samaguri::pubsalpara': { n: 'Pubsalpara B.O', p: '782125' },
  'samaguri::gatanga': { n: 'Gatonga B.O', p: '782125' },
  'samaguri::gotonga': { n: 'Gatonga B.O', p: '782125' },
  'samaguri::rupahitown': { n: 'Rupahi S.O', p: '782125' },
  'samaguri::rupahibhakatgaon': { n: 'Rupahi S.O', p: '782125' },
  'samaguri::pachimsingimari': { n: 'Singimari B.O', p: '782125' },
  'samaguri::pubsingimari': { n: 'Singimari B.O', p: '782125' },
  'samaguri::bhomoraguri': { n: 'Bhomoraguri B.O', p: '782143' },
  'samaguri::dakhinbhomoraguri': { n: 'Bhomoraguri B.O', p: '782143' },
  'samaguri::uttarbhomoraguri': { n: 'Bhomoraguri B.O', p: '782143' },

  // Rupahi Circle (Nagaon, Assam)
  'rupahi::fakali': { n: 'Fakali Pathar B.O', p: '782124' },
  'rupahi::fakalipathar': { n: 'Fakali Pathar B.O', p: '782124' },
  'rupahi::chitalmaribill': { n: 'Chitalmari Beel B.O', p: '782124' },
  'rupahi::nizjuria': { n: 'Juria S.O', p: '782124' },
  'rupahi::teliabebejia': { n: 'Teliabebejia B.O', p: '782124' },
  'rupahi::teliabebejiapathar': { n: 'Teliabebejia B.O', p: '782124' },
  'rupahi::sutirpar': { n: 'Sutirpar B.O', p: '782124' },
  'rupahi::tinsukia': { n: 'Tinsukia Juria B.O', p: '782124' },
  'rupahi::hathipukhuri': { n: 'Hatipukhuri B.O', p: '782125' },
  'rupahi::kanchanpur': { n: 'Kanchanpur B.O', p: '782125' },
  'rupahi::dighali': { n: 'Dighali B.O', p: '782125' },
  'rupahi::nizsaidaria': { n: 'Saidoria B.O', p: '782125' },
  'rupahi::pubamrakanda': { n: 'Pub Amarakanda B.O', p: '782125' },
  'rupahi::puthikhaity': { n: 'Puthikhaiti B.O', p: '782125' },
  'rupahi::rawmari': { n: 'Rowmari B.O', p: '782125' },
  'rupahi::teliachaporitoop': { n: 'Teliachapari B.O', p: '782125' },
  'rupahi::gorajan': { n: 'Garajan Bazar S.O', p: '782128' },
  'rupahi::gehuachalchali': { n: 'Ghehua Chalchali B.O', p: '782128' },
  'rupahi::kaliadinga': { n: 'Kaliadinga B.O', p: '782128' },
  'rupahi::pubphotaljar': { n: 'Pub Futaljar B.O', p: '782128' },
  'rupahi::uttarkhatowal': { n: 'Uttar Khatowal B.O', p: '782128' },
  'rupahi::kadamonitown': { n: 'Kadomoni B.O', p: '782122' },
  'rupahi::kadamonipathar': { n: 'Kadomoni B.O', p: '782122' },
};

// Sub-district primary postal PIN prefixes/codes for prioritizing nearby Post Offices in dropdowns
const SUBDISTRICT_PIN_HINTS: Record<string, string[]> = {
  'samaguri': ['782140', '782120', '782135', '782139', '782138', '782141', '782125'],
  'rupahi': ['782125', '782124', '782128', '782122', '782123'],
  'nagaon': ['782001', '782002', '782003', '782101', '782102', '782141', '782142', '782144'],
  'dhing': ['782123', '782122', '782124'],
  'kaliabor': ['782137', '782136', '782138', '782139', '782143'],
  'raha': ['782103', '782425', '782142'],
  'kampur': ['782426', '782427', '782428'],
  'hojai': ['782435', '782429', '782445', '782428'],
  'doboka': ['782440', '782439', '782445'],
  'lanka': ['782446', '782447', '782442'],
};

const stateCache = new Map<string, StateAddressData>();
let statesListCache: StateListItem[] | null = null;

export function normalizePlaceToken(value: string): string {
  return (value || '')
    .toLowerCase()
    .replace(/\b(b\.?o|s\.?o|h\.?o|g\.?p\.?o|mdg)\b/gi, '')
    .replace(/[^a-z0-9]/g, '');
}

export function normalizeStrictVillage(value: string): string {
  return (value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export async function fetchStatesList(): Promise<StateListItem[]> {
  if (statesListCache) return statesListCache;
  const res = await fetch('/data/address/states.json');
  if (!res.ok) throw new Error('Failed to load states directory');
  const data = (await res.json()) as StateListItem[];
  statesListCache = data;
  return data;
}

export async function fetchStateAddressData(slug: string): Promise<StateAddressData> {
  if (stateCache.has(slug)) {
    return stateCache.get(slug)!;
  }
  const res = await fetch(`/data/address/${slug}.json`);
  if (!res.ok) throw new Error(`Failed to load address directory for ${slug}`);
  const data = (await res.json()) as StateAddressData;
  stateCache.set(slug, data);
  return data;
}

export function getDistrictPostOffices(
  stateData: StateAddressData | null,
  district: string,
  subDistrict?: string
): { suggested: OfficialPostOffice[]; all: OfficialPostOffice[] } {
  if (!stateData || !district || district === OTHER_OPTION) {
    return { suggested: [], all: [] };
  }

  const upperDist = district.trim().toUpperCase();
  const keysToCheck = DISTRICT_PO_ALIASES[upperDist] || [upperDist];
  const merged = new Map<string, OfficialPostOffice>();

  for (const key of keysToCheck) {
    const list = stateData.postOffices[key] || [];
    for (const po of list) {
      const uid = `${po.n}__${po.p}`;
      if (!merged.has(uid)) {
        merged.set(uid, po);
      }
    }
  }

  // Fallback fuzzy district key match if exact alias not found
  if (merged.size === 0) {
    const normDist = normalizePlaceToken(district);
    for (const [key, list] of Object.entries(stateData.postOffices)) {
      if (normalizePlaceToken(key) === normDist) {
        for (const po of list) {
          const uid = `${po.n}__${po.p}`;
          if (!merged.has(uid)) merged.set(uid, po);
        }
      }
    }
  }

  const all = [...merged.values()].sort((a, b) => a.n.localeCompare(b.n));
  if (!subDistrict || subDistrict === OTHER_OPTION) {
    return { suggested: [], all };
  }

  const subKey = subDistrict.trim().toLowerCase();
  const subNorm = normalizePlaceToken(subDistrict);
  const pinHints = SUBDISTRICT_PIN_HINTS[subKey] || [];

  // Find PINs matching the subDistrict name directly (e.g. "Samaguri" -> 782140, "Dhing" -> 782123)
  const matchedPins = new Set<string>(pinHints);
  for (const po of all) {
    if (normalizePlaceToken(po.n).includes(subNorm) && subNorm.length >= 4) {
      matchedPins.add(po.p);
    }
  }

  const suggested = all
    .filter((po) => matchedPins.has(po.p) || normalizePlaceToken(po.n) === subNorm)
    .sort((a, b) => {
      const pinRankA = pinHints.indexOf(a.p);
      const pinRankB = pinHints.indexOf(b.p);
      if (pinRankA !== -1 && pinRankB !== -1 && pinRankA !== pinRankB) return pinRankA - pinRankB;
      if (pinRankA !== -1 && pinRankB === -1) return -1;
      if (pinRankB !== -1 && pinRankA === -1) return 1;
      // Prefer S.O / H.O before B.O
      const isSoA = /\b(S\.O|H\.O)\b/i.test(a.n) ? 0 : 1;
      const isSoB = /\b(S\.O|H\.O)\b/i.test(b.n) ? 0 : 1;
      if (isSoA !== isSoB) return isSoA - isSoB;
      return a.n.localeCompare(b.n);
    });

  return { suggested, all };
}

export function resolvePostOfficeForVillage(
  stateData: StateAddressData | null,
  district: string,
  subDistrict: string,
  village: string
): OfficialPostOffice | null {
  if (!village || village === OTHER_OPTION) return null;

  const subKey = (subDistrict || '').trim().toLowerCase();
  const strictVillage = normalizeStrictVillage(village);

  // 1. Check verified sub-district + village overrides first (100% accurate)
  const overrideKey = `${subKey}::${strictVillage}`;
  if (VERIFIED_VILLAGE_PO_OVERRIDES[overrideKey]) {
    return VERIFIED_VILLAGE_PO_OVERRIDES[overrideKey];
  }

  // 2. Match strictly against official India Post offices in the District
  const { suggested, all } = getDistrictPostOffices(stateData, district, subDistrict);
  const villageNorm = normalizePlaceToken(village);
  if (!villageNorm) return null;

  // Prefer matching within sub-district's suggested Post Offices first to avoid cross-circle collisions
  const exactInSuggested = suggested.filter((po) => normalizePlaceToken(po.n) === villageNorm);
  if (exactInSuggested.length === 1) {
    return exactInSuggested[0];
  }
  if (exactInSuggested.length > 1) {
    return exactInSuggested.find((po) => /\b(S\.O|H\.O)\b/i.test(po.n)) || exactInSuggested[0];
  }

  // Next check all District Post Offices ONLY if there is an unambiguous match
  const exactInDistrict = all.filter((po) => normalizePlaceToken(po.n) === villageNorm);
  if (exactInDistrict.length === 1) {
    return exactInDistrict[0];
  }
  if (exactInDistrict.length > 1) {
    // If all share the same PIN, return the main S.O / H.O
    const uniquePins = new Set(exactInDistrict.map((p) => p.p));
    if (uniquePins.size === 1) {
      return exactInDistrict.find((po) => /\b(S\.O|H\.O)\b/i.test(po.n)) || exactInDistrict[0];
    }
  }

  return null;
}

export async function lookupPinCodeOnline(pin: string): Promise<OfficialPostOffice[]> {
  if (!/^\d{6}$/.test(pin)) return [];
  try {
    const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`);
    if (!res.ok) return [];
    const json = await res.json();
    const entry = Array.isArray(json) ? json[0] : null;
    if (entry?.Status !== 'Success' || !Array.isArray(entry.PostOffice)) return [];
    return entry.PostOffice.map((po: any) => {
      const suffix =
        po.BranchType === 'Sub Post Office'
          ? 'S.O'
          : po.BranchType === 'Head Post Office'
            ? 'H.O'
            : 'B.O';
      return {
        n: `${po.Name} ${suffix}`,
        p: String(po.Pincode || pin),
      };
    });
  } catch {
    return [];
  }
}
