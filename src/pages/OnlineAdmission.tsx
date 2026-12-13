import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSchool } from '../context/SchoolContext';
import { useWebsite } from '../context/WebsiteContext';
import PhotoEditor from '../components/PhotoEditor';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  MapPin,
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

interface VillageEntry {
  name: string;
  pin: string;
  po?: string;
}

type AddressDirectory = Record<string, Record<string, Record<string, VillageEntry[]>>>;

const OTHER_OPTION = '__OTHER__';

const ADDRESS_DIRECTORY: AddressDirectory = {
  Assam: {
    Nagaon: {
      Samaguri: [
        { name: 'Bhogamur', pin: '782140', po: 'Samaguri' },
        { name: 'Samaguri', pin: '782140', po: 'Samaguri' },
        { name: 'Ambagan', pin: '782120', po: 'Ambagan' },
        { name: 'Bajiagaon', pin: '782140', po: 'Bajiagaon' },
        { name: 'Barghat', pin: '782140', po: 'Samaguri' },
        { name: 'Bherbheri', pin: '782140', po: 'Samaguri' },
        { name: 'Bihdubi', pin: '782140', po: 'Samaguri' },
        { name: 'Chapanalla', pin: '782135', po: 'Chapanalla' },
        { name: 'Gendhali', pin: '782140', po: 'Samaguri' },
        { name: 'Hatipara', pin: '782140', po: 'Samaguri' },
        { name: 'Konwaritol', pin: '782140', po: 'Samaguri' },
        { name: 'Laokhowa', pin: '782120', po: 'Ambagan' },
        { name: 'Mowamari', pin: '782140', po: 'Samaguri' },
        { name: 'Niz-Bheleuguri', pin: '782140', po: 'Samaguri' },
        { name: 'Pub-Salpara', pin: '782140', po: 'Samaguri' },
        { name: 'Rangagarah', pin: '782140', po: 'Samaguri' },
        { name: 'Singia Potani', pin: '782140', po: 'Samaguri' },
        { name: 'Sonaibera', pin: '782140', po: 'Samaguri' },
        { name: 'Teliagaon', pin: '782140', po: 'Samaguri' },
        { name: 'Udmari', pin: '782140', po: 'Samaguri' },
      ],
      Rupahi: [
        { name: 'Rupahi', pin: '782125', po: 'Rupahi' },
        { name: 'Rupahihat', pin: '782125', po: 'Rupahi' },
        { name: 'Fakali', pin: '782125', po: 'Rupahi' },
        { name: 'Gereki', pin: '782125', po: 'Rupahi' },
        { name: 'Hatipukhuri', pin: '782125', po: 'Rupahi' },
        { name: 'Jaynagar', pin: '782125', po: 'Rupahi' },
        { name: 'Jewmari', pin: '782125', po: 'Rupahi' },
        { name: 'Kanchanpur', pin: '782125', po: 'Rupahi' },
        { name: 'Kawaimari', pin: '782125', po: 'Rupahi' },
        { name: 'Mairadhaj', pin: '782125', po: 'Rupahi' },
        { name: 'Pachim Singimari', pin: '782125', po: 'Rupahi' },
        { name: 'Putakhaiti', pin: '782125', po: 'Rupahi' },
        { name: 'Saidoria', pin: '782125', po: 'Rupahi' },
        { name: 'Tarabari', pin: '782125', po: 'Rupahi' },
      ],
      'Nagaon Sadar': [
        { name: 'Nagaon Town', pin: '782001', po: 'Nagaon' },
        { name: 'Haibargaon', pin: '782002', po: 'Haibargaon' },
        { name: 'Amolapatty', pin: '782001', po: 'Nagaon' },
        { name: 'Bebejia', pin: '782142', po: 'Bebejia' },
        { name: 'Chakalaghat', pin: '782142', po: 'Bebejia' },
        { name: 'Christianpatty', pin: '782001', po: 'Nagaon' },
        { name: 'Daccapatty', pin: '782001', po: 'Nagaon' },
        { name: 'Dimaruguri', pin: '782003', po: 'Itachali' },
        { name: 'Fauzdaripatty', pin: '782001', po: 'Nagaon' },
        { name: 'Itachali', pin: '782003', po: 'Itachali' },
        { name: 'Kachalukhowa', pin: '782002', po: 'Haibargaon' },
        { name: 'Khutikatia', pin: '782002', po: 'Haibargaon' },
        { name: 'Nonoi', pin: '782101', po: 'Nonoi' },
        { name: 'Panigaon', pin: '782001', po: 'Nagaon' },
        { name: 'Puranigudam', pin: '782141', po: 'Puranigudam' },
        { name: 'Senchowa', pin: '782002', po: 'Haibargaon' },
        { name: 'Uriagaon', pin: '782003', po: 'Itachali' },
      ],
      Dhing: [
        { name: 'Dhing', pin: '782123', po: 'Dhing' },
        { name: 'Ahotguri', pin: '782123', po: 'Dhing' },
        { name: 'Alitangani', pin: '782124', po: 'Juria' },
        { name: 'Balisatra', pin: '782122', po: 'Batadrava' },
        { name: 'Batadrava', pin: '782122', po: 'Batadrava' },
        { name: 'Bhurbandha', pin: '782123', po: 'Dhing' },
        { name: 'Bordowa', pin: '782122', po: 'Batadrava' },
        { name: 'Doomdoomia', pin: '782122', po: 'Batadrava' },
        { name: 'Juria', pin: '782124', po: 'Juria' },
        { name: 'Kadomoni', pin: '782122', po: 'Batadrava' },
        { name: 'Niz-Dhing', pin: '782123', po: 'Dhing' },
        { name: 'Rampur Satra', pin: '782122', po: 'Batadrava' },
        { name: 'Rowmari', pin: '782123', po: 'Dhing' },
        { name: 'Tukutuki', pin: '782124', po: 'Juria' },
      ],
      Kaliabor: [
        { name: 'Kaliabor', pin: '782137', po: 'Kaliabor' },
        { name: 'Borbali', pin: '782137', po: 'Kaliabor' },
        { name: 'Burhapahar', pin: '782136', po: 'Jakhalabandha' },
        { name: 'Deopani', pin: '782136', po: 'Jakhalabandha' },
        { name: 'Hatbor', pin: '782136', po: 'Hatbor' },
        { name: 'Jakhalabandha', pin: '782136', po: 'Jakhalabandha' },
        { name: 'Kuthari', pin: '782136', po: 'Kuthari' },
        { name: 'Kuwaritol', pin: '782137', po: 'Kuwaritol' },
        { name: 'Missamari', pin: '782138', po: 'Missamari' },
        { name: 'Salna', pin: '782139', po: 'Salna' },
        { name: 'Seconee', pin: '782136', po: 'Jakhalabandha' },
        { name: 'Silghat', pin: '782143', po: 'Silghat' },
        { name: 'Sonaigaon', pin: '782137', po: 'Kaliabor' },
        { name: 'Uluani', pin: '782137', po: 'Kaliabor' },
      ],
      Raha: [
        { name: 'Raha', pin: '782103', po: 'Raha' },
        { name: 'Amsoi', pin: '782103', po: 'Raha' },
        { name: 'Baghara', pin: '782103', po: 'Raha' },
        { name: 'Barapujia', pin: '782103', po: 'Barapujia' },
        { name: 'Bheleuguri', pin: '782103', po: 'Raha' },
        { name: 'Chaparmukh', pin: '782425', po: 'Chaparmukh' },
        { name: 'Dighaliati', pin: '782103', po: 'Raha' },
        { name: 'Jajari', pin: '782142', po: 'Jajari' },
        { name: 'Jongal Balahu', pin: '782103', po: 'Raha' },
        { name: 'Phulaguri', pin: '782103', po: 'Phulaguri' },
        { name: 'Saranigaon', pin: '782103', po: 'Raha' },
      ],
      Kampur: [
        { name: 'Kampur', pin: '782426', po: 'Kampur' },
        { name: 'Jamunamukh', pin: '782428', po: 'Jamunamukh' },
        { name: 'Kachua', pin: '782426', po: 'Kampur' },
        { name: 'Kathiatoli', pin: '782427', po: 'Kathiatoli' },
        { name: 'Lutumari', pin: '782426', po: 'Kampur' },
        { name: 'Madhavpara', pin: '782426', po: 'Kampur' },
        { name: 'Patiapam', pin: '782426', po: 'Kampur' },
        { name: 'Rengbeng', pin: '782427', po: 'Kathiatoli' },
        { name: 'Singimari', pin: '782426', po: 'Kampur' },
        { name: 'Tetelisara', pin: '782426', po: 'Kampur' },
      ],
    },
    Hojai: {
      Hojai: [
        { name: 'Hojai Town', pin: '782435', po: 'Hojai' },
        { name: 'Jugijan', pin: '782429', po: 'Jugijan' },
        { name: 'Nilbagan', pin: '782445', po: 'Nilbagan' },
        { name: 'Radhanagar', pin: '782435', po: 'Hojai' },
      ],
      Doboka: [
        { name: 'Doboka', pin: '782440', po: 'Doboka' },
        { name: 'Murajhar', pin: '782439', po: 'Murajhar' },
        { name: 'Changjurai', pin: '782440', po: 'Doboka' },
        { name: 'Dighaljar', pin: '782440', po: 'Doboka' },
      ],
      Lanka: [
        { name: 'Lanka', pin: '782446', po: 'Lanka' },
        { name: 'Lumding', pin: '782447', po: 'Lumding' },
        { name: 'Kaki', pin: '782446', po: 'Lanka' },
        { name: 'Udalbari', pin: '782446', po: 'Lanka' },
      ],
    },
    Morigaon: {
      Morigaon: [
        { name: 'Morigaon Town', pin: '782105' },
        { name: 'Jagiroad', pin: '782410' },
        { name: 'Dharamtul', pin: '782412' },
        { name: 'Niz-Mikirbheta', pin: '782106' },
      ],
      Mayong: [
        { name: 'Mayong', pin: '782411' },
        { name: 'Jhargaon', pin: '782411' },
        { name: 'Pobitora', pin: '782411' },
      ],
      Laharighat: [
        { name: 'Laharighat', pin: '782127' },
        { name: 'Bhuragaon', pin: '782121' },
        { name: 'Moirabari', pin: '782126' },
      ],
    },
    Sonitpur: {
      Tezpur: [
        { name: 'Tezpur Town', pin: '784001' },
        { name: 'Bihaguri', pin: '784153' },
        { name: 'Bindukuri', pin: '784502' },
        { name: 'Parbatia', pin: '784001' },
      ],
      Dhekiajuli: [
        { name: 'Dhekiajuli', pin: '784110' },
        { name: 'Borsola', pin: '784110' },
        { name: 'Rakhyasmari', pin: '784110' },
      ],
      Chariduar: [
        { name: 'Balipara', pin: '784101' },
        { name: 'Chariduar', pin: '784103' },
        { name: 'Rangapara', pin: '784505' },
      ],
      Naduar: [
        { name: 'Jamugurihat', pin: '784180' },
        { name: 'Sootea', pin: '784175' },
      ],
    },
    Biswanath: {
      Biswanath: [
        { name: 'Biswanath Chariali', pin: '784176' },
        { name: 'Behali', pin: '784166' },
        { name: 'Borgang', pin: '784167' },
      ],
      Gohpur: [
        { name: 'Gohpur', pin: '784168' },
        { name: 'Kalabari', pin: '784178' },
      ],
      Helem: [
        { name: 'Helem', pin: '784170' },
        { name: 'Bramajan', pin: '784170' },
      ],
    },
    'Kamrup Metropolitan': {
      Dispur: [
        { name: 'Dispur', pin: '781006' },
        { name: 'Beltola', pin: '781028' },
        { name: 'Ganeshguri', pin: '781005' },
        { name: 'Hatigaon', pin: '781038' },
        { name: 'Six Mile', pin: '781022' },
      ],
      Guwahati: [
        { name: 'Panbazar', pin: '781001' },
        { name: 'Paltan Bazar', pin: '781008' },
        { name: 'Chandmari', pin: '781003' },
        { name: 'Maligaon', pin: '781011' },
        { name: 'Noonmati', pin: '781020' },
      ],
      Sonapur: [
        { name: 'Sonapur', pin: '782402' },
        { name: 'Khetri', pin: '782403' },
        { name: 'Digaru', pin: '782402' },
      ],
      Azara: [
        { name: 'Azara', pin: '781017' },
        { name: 'Borjhar', pin: '781015' },
        { name: 'Mirza', pin: '781125' },
      ],
    },
    Kamrup: {
      Rangia: [
        { name: 'Rangia', pin: '781354' },
        { name: 'Baihata Chariali', pin: '781381' },
        { name: 'Kendukona', pin: '781380' },
      ],
      Hajo: [
        { name: 'Hajo', pin: '781102' },
        { name: 'Sualkuchi', pin: '781103' },
      ],
      Palasbari: [
        { name: 'Palasbari', pin: '781128' },
        { name: 'Chhaygaon', pin: '781124' },
        { name: 'Boko', pin: '781123' },
      ],
      Kamalpur: [
        { name: 'Kamalpur', pin: '781380' },
        { name: 'Changasari', pin: '781101' },
      ],
    },
    Baksa: {
      Goreswar: [
        { name: 'Goreswar', pin: '781366' },
        { name: 'Maharipara', pin: '781366' },
        { name: 'Naokata', pin: '781364' },
      ],
      Mushalpur: [
        { name: 'Mushalpur', pin: '781372' },
        { name: 'Nikashi', pin: '781372' },
      ],
      Barama: [
        { name: 'Barama', pin: '781346' },
        { name: 'Baganpara', pin: '781344' },
      ],
    },
    Tamulpur: {
      Tamulpur: [
        { name: 'Tamulpur', pin: '781367' },
        { name: 'Kumarikata', pin: '781360' },
        { name: 'Nagrijuli', pin: '781368' },
      ],
    },
    Darrang: {
      Mangaldoi: [
        { name: 'Mangaldoi', pin: '784125' },
        { name: 'Kharupetia', pin: '784115' },
      ],
      Sipajhar: [
        { name: 'Sipajhar', pin: '784145' },
        { name: 'Pathorighat', pin: '784144' },
      ],
      Dalgaon: [
        { name: 'Dalgaon', pin: '784116' },
        { name: 'Bechimari', pin: '784514' },
      ],
    },
    Barpeta: {
      Barpeta: [
        { name: 'Barpeta Town', pin: '781301' },
        { name: 'Howly', pin: '781316' },
      ],
      Sarthebari: [
        { name: 'Sarthebari', pin: '781307' },
        { name: 'Sarukhetri', pin: '781307' },
      ],
      Kalgachia: [
        { name: 'Kalgachia', pin: '781319' },
        { name: 'Baghbar', pin: '781308' },
      ],
    },
    Jorhat: {
      'Jorhat East': [
        { name: 'Jorhat Town', pin: '785001' },
        { name: 'Cinnamara', pin: '785008' },
      ],
      Titabor: [
        { name: 'Titabor', pin: '785630' },
        { name: 'Mariani', pin: '785634' },
      ],
      Teok: [
        { name: 'Teok', pin: '785112' },
        { name: 'Kaliapani', pin: '785112' },
      ],
    },
    Golaghat: {
      Golaghat: [
        { name: 'Golaghat Town', pin: '785621' },
        { name: 'Dergaon', pin: '785614' },
        { name: 'Furkating', pin: '785610' },
      ],
      Bokakhat: [
        { name: 'Bokakhat', pin: '785612' },
        { name: 'Kohora', pin: '785609' },
      ],
      Sarupathar: [
        { name: 'Sarupathar', pin: '785601' },
        { name: 'Barpathar', pin: '785602' },
      ],
    },
    Dibrugarh: {
      'Dibrugarh East': [
        { name: 'Dibrugarh Town', pin: '786001' },
        { name: 'Chabua', pin: '786184' },
      ],
      Naharkatiya: [
        { name: 'Naharkatiya', pin: '786610' },
        { name: 'Duliajan', pin: '786602' },
      ],
      Moran: [
        { name: 'Moranhat', pin: '785670' },
        { name: 'Khowang', pin: '785675' },
      ],
    },
    Sivasagar: {
      Sivasagar: [
        { name: 'Sivasagar Town', pin: '785640' },
        { name: 'Joysagar', pin: '785665' },
      ],
      Amguri: [
        { name: 'Amguri', pin: '785680' },
        { name: 'Gaurisagar', pin: '785664' },
      ],
      Nazira: [
        { name: 'Nazira', pin: '785685' },
        { name: 'Simaluguri', pin: '785686' },
      ],
    },
    Tinsukia: {
      Tinsukia: [
        { name: 'Tinsukia Town', pin: '786125' },
        { name: 'Makum', pin: '786170' },
      ],
      Margherita: [
        { name: 'Margherita', pin: '786181' },
        { name: 'Digboi', pin: '786171' },
      ],
      Doomdooma: [
        { name: 'Doomdooma', pin: '786151' },
        { name: 'Sadiya', pin: '786157' },
      ],
    },
    Lakhimpur: {
      'North Lakhimpur': [
        { name: 'North Lakhimpur', pin: '787001' },
        { name: 'Laluk', pin: '784160' },
      ],
      Bihpuria: [
        { name: 'Bihpuria', pin: '784161' },
        { name: 'Narayanpur', pin: '784164' },
      ],
      Dhakuakhana: [
        { name: 'Dhakuakhana', pin: '787055' },
        { name: 'Ghilamara', pin: '787053' },
      ],
    },
    Cachar: {
      Silchar: [
        { name: 'Silchar Town', pin: '788001' },
        { name: 'Meherpur', pin: '788015' },
      ],
      Sonai: [
        { name: 'Sonai', pin: '788119' },
        { name: 'Dholai', pin: '788114' },
      ],
      Lakhipur: [
        { name: 'Lakhipur', pin: '788103' },
        { name: 'Udharbond', pin: '788030' },
      ],
    },
    'Karbi Anglong': {
      Diphu: [
        { name: 'Diphu Town', pin: '782460' },
        { name: 'Manja', pin: '782461' },
      ],
      Bokajan: [
        { name: 'Bokajan', pin: '782480' },
        { name: 'Khatkhati', pin: '782480' },
      ],
      Howraghat: [
        { name: 'Howraghat', pin: '782481' },
        { name: 'Dokmoka', pin: '782441' },
      ],
    },
    Nalbari: {
      Nalbari: [
        { name: 'Nalbari Town', pin: '781335' },
        { name: 'Ghograpar', pin: '781369' },
      ],
      Tihu: [
        { name: 'Tihu', pin: '781371' },
        { name: 'Belsor', pin: '781304' },
      ],
    },
    Goalpara: {
      Balijana: [
        { name: 'Goalpara Town', pin: '783101' },
        { name: 'Agia', pin: '783120' },
      ],
      Dudhnai: [
        { name: 'Dudhnai', pin: '783124' },
        { name: 'Krishnai', pin: '783126' },
      ],
    },
    Dhubri: {
      Dhubri: [
        { name: 'Dhubri Town', pin: '783301' },
        { name: 'Gauripur', pin: '783331' },
      ],
      Bilasipara: [
        { name: 'Bilasipara', pin: '783348' },
        { name: 'Chapar', pin: '783371' },
      ],
    },
  },
  Meghalaya: {
    'East Khasi Hills': {
      Mylliem: [
        { name: 'Shillong', pin: '793001' },
        { name: 'Mawlai', pin: '793008' },
      ],
      Sohra: [{ name: 'Cherrapunji', pin: '793108' }],
    },
    'Ri Bhoi': {
      Nongpoh: [
        { name: 'Nongpoh', pin: '793102' },
        { name: 'Byrnihat', pin: '793101' },
      ],
    },
  },
  'Arunachal Pradesh': {
    'Papum Pare': {
      Itanagar: [
        { name: 'Itanagar', pin: '791111' },
        { name: 'Naharlagun', pin: '791110' },
      ],
    },
    'East Siang': {
      Pasighat: [{ name: 'Pasighat', pin: '791102' }],
    },
  },
  Nagaland: {
    Dimapur: {
      Dimapur: [
        { name: 'Dimapur', pin: '797112' },
        { name: 'Chumukedima', pin: '797103' },
      ],
    },
    Kohima: {
      Kohima: [{ name: 'Kohima', pin: '797001' }],
    },
  },
  Manipur: {
    'Imphal West': {
      Lamphelpat: [{ name: 'Imphal', pin: '795001' }],
    },
  },
  Mizoram: {
    Aizawl: {
      Tlangnuam: [{ name: 'Aizawl', pin: '796001' }],
    },
  },
  Tripura: {
    'West Tripura': {
      Sadar: [{ name: 'Agartala', pin: '799001' }],
    },
  },
  'West Bengal': {
    Kolkata: {
      Kolkata: [
        { name: 'Esplanade', pin: '700001' },
        { name: 'Salt Lake', pin: '700091' },
      ],
    },
    Darjeeling: {
      Siliguri: [{ name: 'Siliguri', pin: '734001' }],
      Darjeeling: [{ name: 'Darjeeling', pin: '734101' }],
    },
    'Cooch Behar': {
      'Cooch Behar': [{ name: 'Cooch Behar', pin: '736101' }],
    },
  },
  Bihar: {
    Patna: {
      'Patna Sadar': [{ name: 'Patna', pin: '800001' }],
    },
  },
  'Uttar Pradesh': {
    Lucknow: {
      Lucknow: [{ name: 'Lucknow', pin: '226001' }],
    },
  },
  Delhi: {
    'New Delhi': {
      Chanakyapuri: [{ name: 'New Delhi', pin: '110001' }],
    },
  },
  Maharashtra: {
    Mumbai: {
      Mumbai: [{ name: 'Mumbai', pin: '400001' }],
    },
    Pune: {
      'Pune City': [{ name: 'Pune', pin: '411001' }],
    },
  },
  Karnataka: {
    'Bengaluru Urban': {
      'Bengaluru North': [{ name: 'Bengaluru', pin: '560001' }],
    },
  },
  'Tamil Nadu': {
    Chennai: {
      Egmore: [{ name: 'Chennai', pin: '600008' }],
    },
  },
};

export default function OnlineAdmission() {
  const navigate = useNavigate();
  const { setOnlineAdmissions } = useSchool();
  const { settings } = useWebsite();

  const [submitted, setSubmitted] = useState(false);
  const [submittedData, setSubmittedData] = useState<any>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Cascading Residential Address state
  const [selectedState, setSelectedState] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [customDistrict, setCustomDistrict] = useState('');
  const [selectedSubDistrict, setSelectedSubDistrict] = useState('');
  const [customSubDistrict, setCustomSubDistrict] = useState('');
  const [selectedVillage, setSelectedVillage] = useState('');
  const [customVillage, setCustomVillage] = useState('');
  const [postOffice, setPostOffice] = useState('');
  const [pinCode, setPinCode] = useState('');

  // Student Photo Capture & Upload states
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isPhotoEditorOpen, setIsPhotoEditorOpen] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const availableStates = Object.keys(ADDRESS_DIRECTORY);
  const availableDistricts = selectedState ? Object.keys(ADDRESS_DIRECTORY[selectedState] || {}) : [];
  const availableSubDistricts =
    selectedState && selectedDistrict && selectedDistrict !== OTHER_OPTION
      ? Object.keys(ADDRESS_DIRECTORY[selectedState]?.[selectedDistrict] || {})
      : [];
  const availableVillages: VillageEntry[] =
    selectedState &&
    selectedDistrict &&
    selectedDistrict !== OTHER_OPTION &&
    selectedSubDistrict &&
    selectedSubDistrict !== OTHER_OPTION
      ? ADDRESS_DIRECTORY[selectedState]?.[selectedDistrict]?.[selectedSubDistrict] || []
      : [];

  const isPinAutoFilled =
    Boolean(selectedVillage) && selectedVillage !== OTHER_OPTION && availableVillages.some((v) => v.name === selectedVillage);

  const resolvedDistrict = selectedDistrict === OTHER_OPTION ? customDistrict.trim() : selectedDistrict;
  const resolvedSubDistrict =
    selectedDistrict === OTHER_OPTION || selectedSubDistrict === OTHER_OPTION
      ? customSubDistrict.trim()
      : selectedSubDistrict;
  const resolvedVillage =
    selectedDistrict === OTHER_OPTION || selectedSubDistrict === OTHER_OPTION || selectedVillage === OTHER_OPTION
      ? customVillage.trim()
      : selectedVillage;

  const formattedAddress = [
    resolvedVillage,
    postOffice.trim() ? `P.O. ${postOffice.trim()}` : '',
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
    setPostOffice('');
    setPinCode('');
  };

  const handleDistrictChange = (value: string) => {
    setSelectedDistrict(value);
    setCustomDistrict('');
    setSelectedSubDistrict(value === OTHER_OPTION ? OTHER_OPTION : '');
    setCustomSubDistrict('');
    setSelectedVillage(value === OTHER_OPTION ? OTHER_OPTION : '');
    setCustomVillage('');
    setPostOffice('');
    setPinCode('');
  };

  const handleSubDistrictChange = (value: string) => {
    setSelectedSubDistrict(value);
    setCustomSubDistrict('');
    setSelectedVillage(value === OTHER_OPTION ? OTHER_OPTION : '');
    setCustomVillage('');
    setPostOffice('');
    setPinCode('');
  };

  const handleVillageChange = (value: string) => {
    setSelectedVillage(value);
    setCustomVillage('');
    if (!value || value === OTHER_OPTION) {
      setPostOffice('');
      setPinCode('');
      return;
    }
    const matched = availableVillages.find((v) => v.name === value);
    setPostOffice(matched ? matched.po || matched.name : '');
    setPinCode(matched ? matched.pin : '');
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
        createdAt: Date.now(),
        submitDate: ensureDDMMYYYY(new Date()),
        name: (formData.get('fullName') as string).trim(),
        gender: (formData.get('gender') as string) || 'Male',
        class: formData.get('class') as string,
        dob: ensureDDMMYYYY(formData.get('dob') as string),
        parentName: (formData.get('fatherName') as string).trim(),
        motherName: (formData.get('motherName') as string).trim(),
        phone: (formData.get('mobile') as string).trim(),
        address: formattedAddress || ((formData.get('address') as string) || '').trim(),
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
                      <label className="flex items-center gap-1.5 text-xs font-bold text-sky-900 mb-1.5">
                        <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-sky-600 text-white text-[10px]">
                          2
                        </span>
                        District *
                      </label>
                      <select
                        value={selectedDistrict}
                        onChange={(e) => handleDistrictChange(e.target.value)}
                        disabled={!selectedState}
                        className="w-full px-2.5 py-2 bg-white border border-sky-300 rounded-lg focus:ring-2 focus:ring-sky-500/25 focus:border-sky-600 outline-none text-sm font-medium text-sky-950 disabled:bg-sky-50 disabled:text-sky-700/60"
                        required
                      >
                        <option value="">
                          {selectedState ? 'Select District' : 'Select State first'}
                        </option>
                        {availableDistricts.map((dist) => (
                          <option key={dist} value={dist}>
                            {dist}
                          </option>
                        ))}
                        {selectedState && (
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

                    {/* 4. Village */}
                    <div
                      className={`rounded-lg border p-2.5 transition-colors ${
                        selectedSubDistrict
                          ? 'bg-emerald-100/75 border-emerald-300'
                          : 'bg-emerald-50/50 border-emerald-200/80 opacity-80'
                      }`}
                    >
                      <label className="flex items-center gap-1.5 text-xs font-bold text-emerald-900 mb-1.5">
                        <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px]">
                          4
                        </span>
                        Village / Town *
                      </label>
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
                          <select
                            value={selectedVillage}
                            onChange={(e) => handleVillageChange(e.target.value)}
                            disabled={!selectedSubDistrict}
                            className="w-full px-2.5 py-2 bg-white border border-emerald-300 rounded-lg focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 outline-none text-sm font-medium text-emerald-950 disabled:bg-emerald-50 disabled:text-emerald-700/60"
                            required
                          >
                            <option value="">
                              {selectedSubDistrict ? 'Select Village' : 'Select Sub-District first'}
                            </option>
                            {availableVillages.map((v) => (
                              <option key={`${v.name}-${v.pin}`} value={v.name}>
                                {v.name} ({v.pin})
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

                    {/* 5. Post Office (Auto-filled) */}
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
                            Auto-filled
                          </span>
                        )}
                      </div>
                      <input
                        type="text"
                        value={postOffice}
                        onChange={(e) => setPostOffice(e.target.value)}
                        placeholder={isPinAutoFilled ? '' : 'Auto-fills on Village'}
                        className={`w-full px-2.5 py-2 border rounded-lg outline-none text-sm font-semibold ${
                          isPinAutoFilled
                            ? 'bg-violet-50 border-violet-400 text-violet-950 focus:ring-2 focus:ring-violet-500/25 focus:border-violet-600'
                            : 'bg-white border-violet-300 text-violet-950 focus:ring-2 focus:ring-violet-500/25 focus:border-violet-600'
                        }`}
                        required
                      />
                    </div>

                    {/* 6. PIN Code (Auto-filled) */}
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
                        {isPinAutoFilled && (
                          <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-800 bg-emerald-200/80 px-1.5 py-0.5 rounded">
                            Auto-filled
                          </span>
                        )}
                      </div>
                      <input
                        type="text"
                        value={pinCode}
                        readOnly={isPinAutoFilled}
                        maxLength={6}
                        pattern="\d{6}"
                        onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder={isPinAutoFilled ? '' : 'Auto-fills on Village'}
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
