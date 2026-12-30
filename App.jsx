import React, { useState, useEffect, useRef } from 'react';
import { 
  Home, Settings, Database, AlertCircle, Wrench, FileText, 
  Menu, X, Moon, Sun, Plus, Search, MapPin, Camera, Save, 
  Trash2, Edit, CheckCircle, Clock, Download, Printer, Users, Building, LogOut, UploadCloud,
  Eye, EyeOff, ChevronRight, ChevronDown, Loader2, User, Lock, LogIn, ShieldCheck
} from 'lucide-react';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer } from 'recharts';

// --- PERMANENT DATABASE CONFIGURATION ---
const SUPABASE_API_URL = 'https://arxgvczikhndgetkfdrv.supabase.co/rest/v1/';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_FvZweQRCtcfMzLF1wX0wvA_VSywcHGs';

// --- API SUPABASE FETCH HELPER (PERMANENT DATABASE) ---
const fetchSupabase = async (endpoint, method = 'GET', data = null) => {
  const url = `${SUPABASE_API_URL}${endpoint}`;
  const isLegacyJwt = SUPABASE_PUBLISHABLE_KEY.startsWith('eyJ');

  const buildHeaders = (withBearer = isLegacyJwt) => {
    const h = {
      'apikey': SUPABASE_PUBLISHABLE_KEY,
      'Accept': 'application/json'
    };
    // Kunci baru sb_publishable_* bukan JWT sehingga dikirim melalui header apikey saja
    if (withBearer) {
      h['Authorization'] = `Bearer ${SUPABASE_PUBLISHABLE_KEY}`;
    }
    if (method === 'POST' || method === 'PATCH') {
      h['Content-Type'] = 'application/json';
      h['Prefer'] = 'return=representation';
    }
    return h;
  };

  let payload = data && typeof data === 'object' && !Array.isArray(data) ? { ...data } : data;
  let useBearer = isLegacyJwt;
  let retriedAuth = false;
  const maxRetries = (method === 'POST' || method === 'PATCH') && payload ? 8 : 2;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const config = {
      method,
      headers: buildHeaders(useBearer),
      cache: 'no-store'
    };
    if ((method === 'POST' || method === 'PATCH') && payload !== null && payload !== undefined) {
      config.body = JSON.stringify(payload);
    }

    const response = await fetch(url, config);

    // Fallback otomatis jika gateway mengharapkan mode header Authorization sebaliknya
    if (response.status === 401 && !retriedAuth) {
      retriedAuth = true;
      useBearer = !useBearer;
      continue;
    }

    const text = await response.text();
    let parsedData = null;
    if (text) {
      try { parsedData = JSON.parse(text); } catch (e) { parsedData = text; }
    }

    if (response.ok) {
      if (response.status === 204) return null;
      return parsedData;
    }

    const errMsg = parsedData?.message || parsedData?.error || (typeof parsedData === 'string' ? parsedData : '') || response.statusText || 'Gagal terhubung ke database Supabase';

    // Jika ada kolom payload yang tidak ada di skema tabel Supabase (PGRST204), hapus kolom tsb dan kirim ulang agar data tetap tersimpan permanen
    if ((method === 'POST' || method === 'PATCH') && payload && typeof payload === 'object') {
      const missingColMatch = errMsg.match(/Could not find the '([^']+)' column/i)
        || errMsg.match(/column "([^"]+)" of relation "[^"]+" does not exist/i);
      if (missingColMatch && missingColMatch[1] && Object.prototype.hasOwnProperty.call(payload, missingColMatch[1])) {
        console.warn(`Kolom '${missingColMatch[1]}' tidak ada di tabel Supabase, menyesuaikan payload dan mencoba ulang...`);
        delete payload[missingColMatch[1]];
        continue;
      }

      // Tangani error tipe data date jika nilai '-' dikirim ke kolom bertipe date
      if (parsedData?.code === '22P02' && payload.action_date === '-') {
        payload.action_date = null;
        continue;
      }
    }

    throw new Error(errMsg);
  }

  throw new Error('Gagal menyimpan data ke database Supabase.');
};

// --- MOCK DATA & INITIAL STATE ---
const INITIAL_DATA = { inspectors: [], projects: [], buildings: [], defects: [], actions: [] };

// --- DICTIONARY KATEGORI DEFECT ---
const DEFECT_DICTIONARY = {
  'Struktur': [
    'Posisi titik pancang meleset', 'Kedalaman tidak sesuai spesifikasi', 'Daya dukung tidak tercapai', 'Retak / pecah pada tiang pancang saat pemancangan',
    'Sambungan tiang pancang tidak presisi', 'Las tidak full penetration', 'Kepala tiang pecah saat cut-off', 'Dimensi pondasi tidak sesuai gambar',
    'Elevasi pondasi tidak rata', 'Mutu beton kurang (keropos / honeycomb)', 'Tulangan kurang', 'Tidak ada lantai kerja', 'lantai kerja tipis',
    'Penurunan tanah (settlement)', 'Beton keropos (honeycomb)', 'Retak struktural (structural crack)', 'Retak rambut (hairline crack)',
    'Tulangan terlihat / selimut beton kurang', 'Pembesian tidak sesuai detail (kurang sengkang / salah jarak)', 'Slab melendut', 'Level lantai tidak rata',
    'Cold joint karena pengecoran terputus', 'Anak tangga beda tinggi', 'Kemiringan tangga tidak sesuai', 'Retak di bordes'
  ],
  'Arsitektur': [
    'Dinding retak diagonal', 'Dinding bergelombang (tidak rata)', 'Plesteran kopong', 'Sudut dinding tidak siku', 'Perbedaan ketebalan plester',
    'Keramik popping / meledak', 'Nat retak', 'Keramik tidak rata (lipping)', 'Pola lantai tidak simetris', 'Hollow tile (kopong saat diketuk)',
    'Pintu Tidak presisi / tidak siku', 'Jendela Tidak presisi / tidak siku', 'Pintu seret / tidak menutup rapat', 'Engsel berkarat',
    'Air masuk dari celah kusen', 'Sealant retak', 'Plafon retak di joint', 'Plafon melendut', 'Bekas sambungan plafond terlihat', 'Bocor dari atap',
    'Warna cat belang', 'Cat mengelupas', 'Permukaan bergelombang', 'Alkali attack', 'Atap Bocor di flashing', 'Genteng bergeser',
    'Rangka atap tidak lurus', 'Sekrup atap kurang', 'Sekrup atap salah posisi'
  ],
  'MEP': [
    'Kebocoran pipa air bersih', 'Tekanan air kecil', 'Sambungan pipa rembes', 'Pipa air kotor tersumbat', 'Backflow', 'Floor drain tidak turun (air menggenang)',
    'Closet goyang', 'Sealant wastafel bocor', 'Bau dari floor drain', 'Stop kontak tidak berfungsi', 'MCB sering trip', 'Jalur kabel tidak sesuai SLD',
    'Grounding tidak ada', 'Panel box tidak rapi', 'Saklar tidak sejajar', 'Pipa AC bocor', 'Drain AC menetes', 'Outdoor unit berisik', 'Insulasi pipa tidak rapi'
  ],
  'Landscape': [
    'Tanaman mati', 'Rumput tidak tumbuh merata', 'Sistem irigasi bocor', 'Genangan air di taman', 'Batu sikat / paving turun', 'Pohon miring',
    'Tanah ambles', 'Pemadatan kurang'
  ],
  'Infrastructure': [
    'Retak pada rigid pavement', 'Aspal bergelombang', 'Paving block turun', 'Drainase tidak mengalir', 'Saluran mampet', 'Kemiringan tidak cukup',
    'Tutup U-ditch pecah', 'Tekanan air tidak merata', 'Manhole bocor', 'Septic tank rembes', 'Kabel ducting amblas', 'Street light tidak berfungsi',
    'Box panel outdoor kemasukan air'
  ],
  'Interior': [ 'Lain-lain' ], 
  'General': [ 'Lain-lain' ]
};

// --- UTILS: Compressing Image to Base64 & Format to JPEG ---
const compressImage = (file) => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 800; 
        let scaleSize = 1;
        if (img.width > MAX_WIDTH) scaleSize = MAX_WIDTH / img.width;
        canvas.width = img.width * scaleSize;
        canvas.height = img.height * scaleSize;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.6));
      }
    }
  });
};

const generateMarkedImage = (imageUrl, xPercent, yPercent, color = 'red') => {
  return new Promise((resolve) => {
    if (!imageUrl) return resolve(null);
    const img = new Image(); img.crossOrigin = "Anonymous";
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width; canvas.height = img.height;
      const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0);
      const x = (xPercent / 100) * canvas.width; const y = (yPercent / 100) * canvas.height;
      const radiusOuter = Math.max(canvas.width * 0.015, 12); const radiusInner = Math.max(canvas.width * 0.010, 8);
      ctx.beginPath(); ctx.arc(x, y, radiusOuter, 0, 2 * Math.PI); ctx.fillStyle = 'white'; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, radiusInner, 0, 2 * Math.PI); ctx.fillStyle = color; ctx.fill();
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => resolve(imageUrl);
    img.src = imageUrl;
  });
};

const calculateSlaStatus = (defect_date, sla_days, action_date) => {
  if (sla_days === undefined || sla_days === null || sla_days === '' || !defect_date) return { isLate: false, text: '-', style: '' };
  const start = new Date(defect_date); start.setHours(0,0,0,0);
  const end = new Date(action_date && action_date !== '-' ? action_date : new Date()); end.setHours(0,0,0,0);
  const diffTime = end - start;
  const durasiPerbaikan = Math.round(diffTime / (1000 * 60 * 60 * 24));
  const slaRemaining = parseInt(sla_days) - durasiPerbaikan;
  if (slaRemaining < 0) return { isLate: true, text: `${slaRemaining} Hari`, style: 'text-rose-600 font-bold bg-rose-50 px-2 py-0.5 rounded border border-rose-200 inline-block' };
  return { isLate: false, text: `+${slaRemaining} Hari`, style: 'text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 inline-block' };
};

// --- MAIN APP COMPONENT ---
export default function App() {
  const [db, setDb] = useState(INITIAL_DATA);
  const [isLoading, setIsLoading] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('PQCS_theme') === 'dark');
  const [activeMenu, setActiveMenu] = useState('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  useEffect(() => {
    const loadDB = async () => {
      setIsLoading(true);
      try {
        const [inspectors, projects, buildings, defects, actions] = await Promise.all([
          fetchSupabase('inspectors?select=*&order=id.asc'),
          fetchSupabase('projects?select=*&order=id.asc'),
          fetchSupabase('buildings?select=*&order=id.asc'),
          fetchSupabase('defects?select=*&order=id.asc'),
          fetchSupabase('actions?select=*&order=id.asc')
        ]);
        setDb({
          inspectors: inspectors || [],
          projects: projects || [],
          buildings: buildings || [],
          defects: defects || [],
          actions: actions || []
        });
      } catch (error) {
        console.error('Gagal memuat data dari Supabase:', error);
      } finally { setIsLoading(false); }
    };
    if (currentUser) loadDB();
  }, [currentUser]);

  useEffect(() => {
    localStorage.setItem('PQCS_theme', darkMode ? 'dark' : 'light');
    if (darkMode) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  }, [darkMode]);

  useEffect(() => {
    if (!currentUser) return;
    const role = currentUser.role || 'Guest';
    const isRestricted =
      role === 'Admin'
        ? false
        : role === 'Guest'
        ? !['dashboard', 'report'].includes(activeMenu)
        : ['data_awal', 'settings'].includes(activeMenu);
    if (isRestricted) {
      setActiveMenu('dashboard');
    }
  }, [currentUser, activeMenu]);

  const toggleTheme = () => setDarkMode(!darkMode);
  const handleLogin = (name, role, userId) => setCurrentUser({ name: name || 'Administrator', role: role || 'Admin', id: userId || 99 });
  const handleLogout = () => { setCurrentUser(null); localStorage.removeItem('HQCS_SavedUser'); sessionStorage.removeItem('HQCS_TempAuth'); };

  if (!currentUser) return <LoginView onLogin={handleLogin} darkMode={darkMode} toggleTheme={toggleTheme} />;
  const primaryColor = "bg-gradient-to-r from-[#0F4C81] to-[#1a5b96]";
  const primaryText = "text-[#0F4C81]";

  return (
    <div className={`min-h-screen font-sans ${darkMode ? 'bg-slate-900 text-slate-100' : 'bg-slate-50 text-slate-800'} flex transition-colors duration-300 selection:bg-blue-200 selection:text-blue-900`}>
      <Sidebar isOpen={isSidebarOpen} setIsOpen={setIsSidebarOpen} activeMenu={activeMenu} setActiveMenu={setActiveMenu} primaryColor={primaryColor} darkMode={darkMode} currentUser={currentUser} />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className={`${darkMode ? 'bg-slate-800/80 border-slate-700' : 'bg-white/80 border-slate-200'} backdrop-blur-md border-b p-4 flex justify-between items-center z-10 print:hidden shadow-sm transition-all duration-300`}>
          <div className="flex items-center gap-3">
            <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 md:hidden transition-colors focus:ring-2 focus:ring-[#0F4C81] outline-none"><Menu size={22} className="text-slate-600 dark:text-slate-300"/></button>
            <div className="hidden sm:flex items-center gap-2">
               <div className="w-8 h-8 rounded-lg bg-[#0F4C81] flex items-center justify-center text-white shadow-inner"><Building size={16} /></div>
               <h1 className="text-xl font-bold tracking-tight text-slate-800 dark:text-slate-100">PQCS <span className="text-xs font-medium text-slate-400 align-top ml-1 px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700">v1.1</span></h1>
            </div>
            {isLoading && <span className="ml-4 text-xs font-bold text-amber-600 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-full flex items-center gap-1.5 shadow-sm animate-pulse"><Clock size={12}/> Sinkronisasi Cloud...</span>}
          </div>
          <div className="flex items-center gap-4">
            <button onClick={toggleTheme} className="p-2.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors focus:ring-2 focus:ring-[#0F4C81] outline-none text-slate-600 dark:text-slate-300">{darkMode ? <Sun size={18} /> : <Moon size={18} />}</button>
            <div className="flex items-center gap-3 pl-4 border-l border-slate-200 dark:border-slate-700">
              <div className="text-right hidden sm:block">
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100 leading-tight">{currentUser.name}</p>
                <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">{currentUser.role}</p>
              </div>
              <div className="h-9 w-9 rounded-full bg-blue-100 dark:bg-blue-900/50 border border-blue-200 dark:border-blue-800 flex items-center justify-center text-[#0F4C81] dark:text-blue-300 font-bold shadow-sm hidden sm:flex">{currentUser.name.charAt(0).toUpperCase()}</div>
              <button onClick={handleLogout} className="p-2.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-full transition-colors focus:ring-2 focus:ring-rose-500 outline-none group" title="Logout"><LogOut size={18} className="group-hover:scale-110 transition-transform"/></button>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8 print:p-0 relative scroll-smooth">
          <div className="max-w-7xl mx-auto space-y-6 print:max-w-full animate-in fade-in duration-500">
            {activeMenu === 'dashboard' && <DashboardView db={db} primaryColor={primaryText} darkMode={darkMode} />}
            {activeMenu === 'data_awal' && <DataMasterView db={db} setDb={setDb} darkMode={darkMode} currentUser={currentUser} />}
            {activeMenu === 'input_defect' && <InputDefectView db={db} setDb={setDb} currentUser={currentUser} darkMode={darkMode} primaryColor={primaryColor} />}
            {activeMenu === 'action' && <ActionView db={db} setDb={setDb} currentUser={currentUser} darkMode={darkMode} />}
            {activeMenu === 'report' && <ReportView db={db} darkMode={darkMode} />}
            {activeMenu === 'settings' && <SettingsView setDb={setDb} darkMode={darkMode} db={db} currentUser={currentUser} setCurrentUser={setCurrentUser} />}
          </div>
        </main>
      </div>
    </div>
  );
}

// --- LOGIN COMPONENT ---
function LoginView({ onLogin, darkMode, toggleTheme }) {
  const [inspectorsList, setInspectorsList] = useState([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [loginError, setLoginError] = useState('');

  useEffect(() => {
    const fetchInspectors = async () => {
      try {
        const result = await fetchSupabase('inspectors?select=id,name&order=id.asc');
        if (result && Array.isArray(result)) setInspectorsList(result);
      } catch (err) {
        console.error('Gagal memuat daftar inspector dari Supabase:', err);
        setLoginError('Gagal terhubung ke database Supabase: ' + err.message);
      }
    };
    fetchInspectors();
  }, []);

  useEffect(() => {
    const tempAuth = sessionStorage.getItem('HQCS_TempAuth');
    const savedUser = localStorage.getItem('HQCS_SavedUser');
    let credentials = null;
    if (tempAuth) { try { credentials = JSON.parse(tempAuth); } catch(e) {} } 
    else if (savedUser) { try { credentials = JSON.parse(savedUser); setRememberMe(true); } catch(e) {} }

    if (credentials && credentials.username && credentials.password) {
      setUsername(credentials.username); setPassword(credentials.password);
      const autoLogin = async () => {
        setIsAuthenticating(true);
        try {
          const queryUrl = `inspectors?select=*&name=eq.${encodeURIComponent(credentials.username)}&password=eq.${encodeURIComponent(credentials.password)}`;
          const result = await fetchSupabase(queryUrl);
          if (result && result.length > 0) {
            const user = result[0];
            sessionStorage.setItem('HQCS_TempAuth', JSON.stringify({ username: credentials.username, password: credentials.password }));
            onLogin(user.name, user.authority || 'Admin', user.id);
          } else {
            localStorage.removeItem('HQCS_SavedUser');
            sessionStorage.removeItem('HQCS_TempAuth');
          }
        } catch(err) { console.error(err); } finally { setIsAuthenticating(false); }
      };
      autoLogin();
    }
  }, [onLogin]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoginError('');
    if (!username.trim() || !password.trim()) {
      setLoginError('Nama User dan Password wajib diisi!');
      return;
    }
    setIsAuthenticating(true);
    try {
      const queryUrl = `inspectors?select=*&name=eq.${encodeURIComponent(username)}&password=eq.${encodeURIComponent(password)}`;
      const result = await fetchSupabase(queryUrl);
      if (result && result.length > 0) {
        const user = result[0];
        if (rememberMe) localStorage.setItem('HQCS_SavedUser', JSON.stringify({ username, password }));
        else localStorage.removeItem('HQCS_SavedUser');
        sessionStorage.setItem('HQCS_TempAuth', JSON.stringify({ username, password }));
        onLogin(user.name, user.authority || 'Admin', user.id);
      } else {
        setLoginError('Gagal Login: Nama User atau Password tidak cocok pada database!');
      }
    } catch(err) {
      setLoginError('Gagal menghubungi database!');
    } finally {
      setIsAuthenticating(false);
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-4 sm:p-6 overflow-hidden bg-gradient-to-br from-[#3b82d6] via-[#8bb9ef] to-[#d9e9fc]">
      {/* Latar Belakang Atmosfer Konstruksi & Langit Biru */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#0a46a8]/40 blur-3xl" />
        <div className="absolute top-1/4 -right-24 w-[28rem] h-[28rem] rounded-full bg-[#1e5cb3]/30 blur-3xl" />
        <div className="absolute -bottom-24 left-1/3 w-96 h-96 rounded-full bg-white/40 blur-3xl" />
        <svg className="absolute inset-0 w-full h-full opacity-20" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="bgSkyline" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0f3d85" stopOpacity="0.5" />
              <stop offset="100%" stopColor="#0a2759" stopOpacity="0.1" />
            </linearGradient>
          </defs>
          {/* Garis diagonal biru dekoratif kiri atas */}
          <polygon points="0,0 440,0 160,520 0,520" fill="#0b46a3" opacity="0.35" />
          <polygon points="220,0 320,0 80,460 0,460" fill="#2575e8" opacity="0.28" />
          {/* Siluet gedung & crane samar di belakang */}
          <g fill="url(#bgSkyline)">
            <rect x="60" y="340" width="90" height="560" />
            <rect x="170" y="280" width="110" height="620" />
            <rect x="1080" y="240" width="180" height="660" />
            <rect x="1280" y="320" width="120" height="580" />
          </g>
          <g stroke="#0f3d85" strokeWidth="5" opacity="0.35" fill="none">
            <line x1="1220" y1="110" x2="1220" y2="450" />
            <line x1="940" y1="150" x2="1360" y2="125" />
            <line x1="1220" y1="110" x2="1000" y2="148" />
            <line x1="1220" y1="110" x2="1340" y2="126" />
          </g>
        </svg>
      </div>

      {/* Tombol Tema di Pojok Kanan Atas */}
      <div className="absolute top-5 right-5 z-20">
        <button
          type="button"
          onClick={toggleTheme}
          title={darkMode ? 'Mode Terang' : 'Mode Gelap'}
          className="p-2.5 rounded-full bg-white/30 hover:bg-white/50 text-white backdrop-blur-md border border-white/40 transition-all shadow-sm"
        >
          {darkMode ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>

      {/* Kartu Utama Login PQCS */}
      <div className={`relative z-10 w-full max-w-[440px] rounded-[2rem] overflow-hidden shadow-[0_24px_70px_rgba(8,42,107,0.35)] border-2 border-white/80 ${darkMode ? 'bg-slate-900' : 'bg-white'} animate-in zoom-in-95 duration-500`}>
        {/* HERO HEADER BANNER */}
        <div className="relative h-[270px] overflow-hidden bg-gradient-to-br from-[#073688] via-[#1262d4] to-[#2e85ef] flex flex-col items-center justify-center px-6 pt-6 pb-10">
          {/* Dekorasi Diagonal, Siluet Gedung, Crane & Helm Putih */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 440 270" preserveAspectRatio="xMidYMid slice">
            <defs>
              <linearGradient id="heroSky" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#083b96" />
                <stop offset="55%" stopColor="#1b74e4" />
                <stop offset="100%" stopColor="#6eb4f7" />
              </linearGradient>
              <linearGradient id="craneGold" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f8c146" />
                <stop offset="100%" stopColor="#c48216" />
              </linearGradient>
              <linearGradient id="whiteHelmet" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="65%" stopColor="#e2eaf6" />
                <stop offset="100%" stopColor="#9fb7d8" />
              </linearGradient>
              <linearGradient id="heroBottomFade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#062c70" stopOpacity="0" />
                <stop offset="100%" stopColor="#052a6e" stopOpacity="0.85" />
              </linearGradient>
            </defs>

            <rect width="440" height="270" fill="url(#heroSky)" />

            {/* Pita Diagonal Biru Tua di Kiri Atas */}
            <polygon points="0,0 135,0 45,155 0,155" fill="#063487" opacity="0.85" />
            <polygon points="105,0 160,0 60,175 20,175" fill="#237bf0" opacity="0.45" />

            {/* Siluet Skyline Kota di Kejauhan */}
            <g fill="#0c449e" opacity="0.32">
              <rect x="65" y="135" width="22" height="100" />
              <rect x="92" y="115" width="28" height="120" />
              <rect x="125" y="140" width="20" height="95" />
              <rect x="150" y="128" width="24" height="107" />
              <rect x="275" y="120" width="32" height="115" />
              <rect x="312" y="102" width="44" height="133" />
            </g>

            {/* Gedung Konstruksi & Tower Crane di Sisi Kanan */}
            <g opacity="0.65">
              {/* Tower Crane */}
              <g stroke="url(#craneGold)" strokeWidth="2.2" fill="none">
                <line x1="395" y1="18" x2="395" y2="195" strokeWidth="4" />
                <line x1="388" y1="22" x2="402" y2="22" />
                <line x1="280" y1="54" x2="435" y2="30" strokeWidth="3.5" />
                <line x1="395" y1="18" x2="295" y2="51" strokeWidth="1.5" />
                <line x1="395" y1="18" x2="432" y2="30" strokeWidth="1.5" />
                <line x1="305" y1="50" x2="305" y2="95" strokeWidth="1.2" stroke="#dce9fa" />
              </g>
              {/* Rangka Gedung Bertingkat */}
              <rect x="310" y="118" width="130" height="120" fill="#2b456b" opacity="0.55" />
              <g stroke="#dce8f8" strokeWidth="2" opacity="0.55">
                <line x1="310" y1="142" x2="440" y2="142" />
                <line x1="310" y1="166" x2="440" y2="166" />
                <line x1="310" y1="190" x2="440" y2="190" />
                <line x1="335" y1="118" x2="335" y2="230" />
                <line x1="365" y1="118" x2="365" y2="230" />
                <line x1="395" y1="118" x2="395" y2="230" />
              </g>
            </g>

            {/* Helm Proyek Putih di Sisi Kiri */}
            <g transform="translate(-26, 98)">
              <ellipse cx="64" cy="112" rx="74" ry="14" fill="#062255" opacity="0.45" />
              <path d="M12,96 C12,34 45,10 80,12 C112,14 130,45 130,96 Z" fill="url(#whiteHelmet)" />
              <path d="M46,16 C64,12 86,28 96,94" stroke="#ffffff" strokeWidth="6" fill="none" opacity="0.7" />
              <path d="M2,94 Q74,88 144,104 Q146,112 134,113 Q68,108 6,105 Z" fill="#f1f6fc" stroke="#b9cce6" strokeWidth="1.5" />
            </g>

            {/* Gradasi Gelap Bawah agar Teks PQCS & Subtitle Kontras */}
            <rect y="140" width="440" height="130" fill="url(#heroBottomFade)" />
          </svg>

          {/* Logo App Badge PQCS */}
          <div className="relative z-10 flex flex-col items-center">
            <div className="w-[82px] h-[82px] rounded-[1.35rem] bg-gradient-to-br from-[#2d89ff] via-[#1259d4] to-[#083086] p-1.5 shadow-[0_12px_28px_rgba(4,24,74,0.55)] border-2 border-white/75 flex items-center justify-center mb-3">
              <svg viewBox="0 0 80 80" className="w-full h-full drop-shadow-md">
                <defs>
                  <linearGradient id="logoBuilding" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="100%" stopColor="#cbdcf7" />
                  </linearGradient>
                  <linearGradient id="logoHat" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#ffe066" />
                    <stop offset="55%" stopColor="#ffb703" />
                    <stop offset="100%" stopColor="#d97706" />
                  </linearGradient>
                  <linearGradient id="logoSwoosh" x1="0" y1="1" x2="1" y2="0">
                    <stop offset="0%" stopColor="#e2e8f0" />
                    <stop offset="50%" stopColor="#ffffff" />
                    <stop offset="100%" stopColor="#94a3b8" />
                  </linearGradient>
                </defs>
                {/* Gedung Kiri */}
                <path d="M18,52 L18,28 L30,22 L30,52 Z" fill="url(#logoBuilding)" />
                <rect x="21" y="31" width="5" height="3.5" rx="0.8" fill="#1259d4" />
                <rect x="21" y="38" width="5" height="3.5" rx="0.8" fill="#1259d4" />
                {/* Gedung Tengah Tinggi */}
                <path d="M32,50 L32,16 L44,12 L44,50 Z" fill="url(#logoBuilding)" />
                <path d="M44,12 L52,18 L52,48 L44,50 Z" fill="#dbeafe" />
                <rect x="46" y="21" width="3.5" height="4" rx="0.6" fill="#1259d4" />
                <rect x="46" y="28" width="3.5" height="4" rx="0.6" fill="#1259d4" />
                {/* Swoosh Metalik Melengkung */}
                <path d="M10,64 Q36,36 72,32 Q42,42 15,67 Z" fill="url(#logoSwoosh)" />
                {/* Helm Proyek Kuning */}
                <g transform="translate(33, 34)">
                  <path d="M5,23 C5,10 14,3 23,3 C32,3 39,10 39,23 Z" fill="url(#logoHat)" stroke="#b45309" strokeWidth="1" />
                  <path d="M19,4 L24,4 L26,20 L18,20 Z" fill="#fef08a" opacity="0.65" />
                  <path d="M2,23 Q22,20 43,24 Q43,28 38,28 Q20,27 3,26 Z" fill="#f59e0b" stroke="#92400e" strokeWidth="0.9" />
                </g>
              </svg>
            </div>

            {/* Teks Besar PQCS */}
            <h1
              className="text-[40px] leading-none font-black tracking-[0.06em] text-transparent bg-clip-text bg-gradient-to-b from-white via-[#eef5ff] to-[#bfd4f2]"
              style={{ filter: 'drop-shadow(0 3px 6px rgba(5,25,68,0.65))' }}
            >
              PQCS
            </h1>

            {/* Subtitle dengan garis kiri kanan */}
            <div className="flex items-center gap-3 mt-2 w-full justify-center">
              <span className="h-[1px] w-9 bg-gradient-to-r from-transparent to-white/75" />
              <p className="text-[13.5px] font-semibold tracking-wide text-white drop-shadow">
                Project Quality Control System
              </p>
              <span className="h-[1px] w-9 bg-gradient-to-l from-transparent to-white/75" />
            </div>
          </div>

          {/* Gelombang Pemisah Halus ke Form Putih */}
          <svg
            className="absolute bottom-0 left-0 w-full h-11 pointer-events-none"
            viewBox="0 0 440 48"
            preserveAspectRatio="none"
          >
            <path d="M0,26 C110,2 240,44 440,12 L440,48 L0,48 Z" fill={darkMode ? '#1e293b' : '#dceaff'} opacity="0.65" />
            <path d="M0,34 C135,6 280,46 440,22 L440,48 L0,48 Z" fill={darkMode ? '#0f172a' : '#ffffff'} />
          </svg>
        </div>

        {/* FORM LOGIN */}
        <div className={`relative z-10 px-7 sm:px-9 pt-5 pb-6 ${darkMode ? 'bg-slate-900' : 'bg-white'}`}>
          {loginError && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Nama User */}
            <div className="space-y-2">
              <label className={`flex items-center gap-2 text-sm font-extrabold ${darkMode ? 'text-slate-200' : 'text-[#1e293b]'}`}>
                <User size={16} className="text-[#0e52c4] fill-[#0e52c4]" />
                <span>Nama User</span>
              </label>
              <div className="relative">
                <User size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <select
                  className={`w-full pl-10 pr-10 py-3.5 rounded-xl border focus:ring-4 focus:ring-[#0e52c4]/20 focus:border-[#0e52c4] outline-none transition-all cursor-pointer text-sm font-medium appearance-none shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] ${
                    darkMode
                      ? 'bg-slate-800 border-slate-700 text-white'
                      : 'bg-[#f4f8ff] border-[#c7dbf6] text-slate-700'
                  }`}
                  value={username}
                  onChange={(e) => { setUsername(e.target.value); setLoginError(''); }}
                >
                  <option value="" disabled>-- Pilih Akun Inspector --</option>
                  {inspectorsList.map(ins => (
                    <option key={ins.id} value={ins.name}>{ins.name}</option>
                  ))}
                </select>
                <ChevronDown size={18} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
              </div>
            </div>

            {/* Password */}
            <div className="space-y-2">
              <label className={`flex items-center gap-2 text-sm font-extrabold ${darkMode ? 'text-slate-200' : 'text-[#1e293b]'}`}>
                <Lock size={15} className="text-[#0e52c4] fill-[#0e52c4]" />
                <span>Password</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  className={`w-full pl-4 pr-11 py-3.5 rounded-xl border focus:ring-4 focus:ring-[#0e52c4]/20 focus:border-[#0e52c4] outline-none transition-all text-sm font-medium shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] ${
                    darkMode
                      ? 'bg-slate-800 border-slate-700 text-white placeholder-slate-500'
                      : 'bg-[#f4f8ff] border-[#c7dbf6] text-slate-800 placeholder-slate-400'
                  }`}
                  placeholder="Masukkan sandi..."
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setLoginError(''); }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-[#0e52c4] transition-colors outline-none"
                >
                  {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>
            </div>

            {/* Remember Me */}
            <div className="flex items-center gap-2.5 pt-0.5">
              <input
                type="checkbox"
                id="rememberMe"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded accent-[#0e52c4] border-slate-300 cursor-pointer"
              />
              <label htmlFor="rememberMe" className={`text-sm font-medium cursor-pointer select-none ${darkMode ? 'text-slate-300' : 'text-slate-700'}`}>
                Ingat saya di perangkat ini
              </label>
            </div>

            {/* Tombol Masuk ke Sistem */}
            <button
              type="submit"
              disabled={isAuthenticating}
              className="relative w-full py-3.5 px-5 mt-1 bg-gradient-to-b from-[#1764e0] via-[#0c4bc0] to-[#06328a] hover:from-[#1b6ef2] hover:to-[#083ba0] text-white rounded-xl transition-all shadow-[0_10px_22px_rgba(12,75,192,0.42)] font-bold text-[15px] disabled:opacity-70 disabled:cursor-not-allowed transform active:scale-[0.98] flex items-center justify-center"
            >
              {isAuthenticating ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 className="animate-spin" size={18} /> Authenticating...
                </span>
              ) : (
                <span className="flex items-center justify-center w-full">
                  <span className="flex items-center justify-center gap-2.5">
                    <LogIn size={18} />
                    <span>Masuk ke Sistem</span>
                  </span>
                  <ChevronRight size={18} className="absolute right-4 opacity-90" />
                </span>
              )}
            </button>
          </form>
        </div>

        {/* FOOTER TAGLINE & DEKORASI SKYLINE BAWAH */}
        <div className={`relative pt-1 pb-11 text-center overflow-hidden ${darkMode ? 'bg-slate-900' : 'bg-white'}`}>
          <div className="relative z-10 flex items-center justify-center gap-3 px-10 mb-1.5">
            <span className={`h-[1px] flex-1 ${darkMode ? 'bg-slate-700' : 'bg-slate-200'}`} />
            <ShieldCheck size={17} className="text-[#0c4bc0] fill-[#0c4bc0]/15 shrink-0" />
            <span className={`h-[1px] flex-1 ${darkMode ? 'bg-slate-700' : 'bg-slate-200'}`} />
          </div>
          <p className={`relative z-10 text-xs font-semibold tracking-wide ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
            Quality Today, Better Tomorrow
          </p>

          {/* Siluet Skyline & Pita Biru-Kuning di Dasar Kartu */}
          <svg
            className="absolute bottom-0 left-0 w-full h-16 pointer-events-none"
            viewBox="0 0 440 64"
            preserveAspectRatio="none"
          >
            {/* Gelombang biru muda halus */}
            <path d="M0,36 Q150,52 310,36 T440,12 L440,64 L0,64 Z" fill={darkMode ? '#1e3a5f' : '#dbeafe'} opacity="0.7" />
            {/* Siluet gedung & crane samar */}
            <g fill={darkMode ? '#334155' : '#93b7e8'} opacity="0.55">
              <rect x="195" y="42" width="10" height="22" />
              <rect x="210" y="34" width="14" height="30" />
              <rect x="232" y="44" width="12" height="20" />
              <rect x="280" y="28" width="14" height="36" />
              <rect x="300" y="36" width="18" height="28" />
              <rect x="345" y="30" width="16" height="34" />
              <rect x="366" y="22" width="14" height="42" />
            </g>
            {/* Crane mini */}
            <g stroke={darkMode ? '#64748b' : '#6b9be0'} strokeWidth="1.4" opacity="0.7">
              <line x1="316" y1="16" x2="316" y2="52" />
              <line x1="292" y1="20" x2="338" y2="18" />
            </g>
            {/* Pita Kuning-Oranye Kiri Bawah */}
            <path d="M0,38 Q85,56 195,64 L0,64 Z" fill="#f5b027" />
            {/* Pita Biru Tua Kiri & Kanan Bawah */}
            <path d="M0,45 Q75,60 170,64 L0,64 Z" fill="#063487" />
            <path d="M275,64 Q365,58 440,30 L440,64 Z" fill="#063487" />
          </svg>
        </div>
      </div>
    </div>
  );
}

// --- SIDEBAR NAVIGATION COMPONENT ---
function Sidebar({ isOpen, setIsOpen, activeMenu, setActiveMenu, primaryColor, darkMode, currentUser }) {
  const role = currentUser?.role || 'Guest';

  const isMenuDisabled = (menuId) => {
    if (role === 'Admin') return false;
    if (role === 'Guest') return !['dashboard', 'report'].includes(menuId);
    // Role User
    return ['data_awal', 'settings'].includes(menuId);
  };

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: Home },
    { id: 'data_awal', label: 'Project & Buildings', icon: Database },
    { id: 'input_defect', label: 'Input Defect Baru', icon: AlertCircle },
    { id: 'action', label: 'Action & Perbaikan', icon: Wrench },
    { id: 'report', label: 'Report', icon: FileText },
    { id: 'settings', label: 'Pengaturan Sistem', icon: Settings }
  ];

  return (
    <>
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-20 md:hidden print:hidden"
        />
      )}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-30 w-64 shrink-0 flex flex-col border-r transition-transform duration-300 print:hidden ${
          isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        } ${darkMode ? 'bg-slate-800 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'}`}
      >
        <div className={`p-5 ${primaryColor} text-white flex items-center justify-between shadow-sm`}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shadow-inner">
              <Building size={20} />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-wide leading-none">PQCS</h2>
              <p className="text-[10px] font-medium text-blue-100 mt-1">Quality Control System</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="p-1.5 rounded-lg hover:bg-white/15 md:hidden"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto">
          {menuItems.map((item) => {
            const IconComp = item.icon;
            const disabled = isMenuDisabled(item.id);
            const active = activeMenu === item.id;

            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => {
                  if (!disabled) {
                    setActiveMenu(item.id);
                    if (window.innerWidth < 768) setIsOpen(false);
                  }
                }}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-bold transition-all ${
                  disabled
                    ? 'opacity-40 cursor-not-allowed text-slate-400 dark:text-slate-500'
                    : active
                    ? `${primaryColor} text-white shadow-md`
                    : darkMode
                    ? 'text-slate-300 hover:bg-slate-700/70'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <IconComp size={18} />
                  <span>{item.label}</span>
                </span>
                {disabled && <Lock size={14} className="opacity-70" />}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-700 text-center">
          <p className="text-[11px] font-semibold text-slate-400">Quality Today, Better Tomorrow</p>
        </div>
      </aside>
    </>
  );
}

// --- DASHBOARD VIEW COMPONENT ---
function DashboardView({ db, primaryColor, darkMode }) {
  const [selectedProject, setSelectedProject] = useState('ALL');

  const enrichedDefects = (db.defects || []).map((d) => {
    const bldg = (db.buildings || []).find((b) => String(b.id) === String(d.building_id));
    const proj = bldg ? (db.projects || []).find((p) => String(p.id) === String(bldg.project_id)) : null;
    const acts = (db.actions || []).filter((a) => String(a.defect_id) === String(d.id));
    const lastAct = acts.length > 0 ? acts[acts.length - 1] : null;
    return {
      ...d,
      project_id: proj?.id || null,
      project_name: proj?.project_name || '-',
      building_name: bldg?.building_name || '-',
      current_status: lastAct ? lastAct.status : 'Open'
    };
  });

  const filtered = enrichedDefects.filter((item) =>
    selectedProject === 'ALL' ? true : String(item.project_id) === String(selectedProject)
  );

  const totalCount = filtered.length;
  const openCount = filtered.filter((d) => d.current_status === 'Open').length;
  const prosesCount = filtered.filter((d) => d.current_status === 'Proses Perbaikan').length;
  const closeCount = filtered.filter((d) => d.current_status === 'Close').length;
  const ncrCount = filtered.filter((d) => d.defect_category === 'Hard (NCR)').length;

  const statusChartData = [
    { name: 'Open', value: openCount, color: '#EF4444' },
    { name: 'Proses Perbaikan', value: prosesCount, color: '#F59E0B' },
    { name: 'Close', value: closeCount, color: '#10B981' }
  ].filter((item) => item.value > 0);

  const disciplineCounts = {};
  filtered.forEach((d) => {
    const key = d.discipline || 'Lainnya';
    if (!disciplineCounts[key]) {
      disciplineCounts[key] = { name: key, Open: 0, Proses: 0, Close: 0 };
    }
    if (d.current_status === 'Close') disciplineCounts[key].Close += 1;
    else if (d.current_status === 'Proses Perbaikan') disciplineCounts[key].Proses += 1;
    else disciplineCounts[key].Open += 1;
  });
  const disciplineChartData = Object.values(disciplineCounts);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className={`text-2xl font-black ${primaryColor} dark:text-blue-400`}>Dashboard Quality Control</h2>
          <p className="text-xs font-medium text-slate-500 mt-1">Ringkasan status temuan defect, perbaikan, dan NCR proyek secara real-time.</p>
        </div>
        <select
          value={selectedProject}
          onChange={(e) => setSelectedProject(e.target.value)}
          className={`px-4 py-2.5 rounded-xl border-2 text-xs font-bold outline-none cursor-pointer ${
            darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          <option value="ALL">Semua Proyek</option>
          {(db.projects || []).map((p) => (
            <option key={p.id} value={p.id}>{p.project_name}</option>
          ))}
        </select>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Total Defect</p>
            <p className="text-3xl font-black text-[#0F4C81] dark:text-blue-400 mt-1">{totalCount}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-[#0F4C81] dark:text-blue-400 flex items-center justify-center">
            <FileText size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Open</p>
            <p className="text-3xl font-black text-rose-500 mt-1">{openCount}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-rose-50 dark:bg-rose-900/30 text-rose-500 flex items-center justify-center">
            <AlertCircle size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Proses</p>
            <p className="text-3xl font-black text-amber-500 mt-1">{prosesCount}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-amber-500 flex items-center justify-center">
            <Clock size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Close</p>
            <p className="text-3xl font-black text-emerald-500 mt-1">{closeCount}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-500 flex items-center justify-center">
            <CheckCircle size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-rose-200 dark:border-rose-900/60 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-rose-500">Hard (NCR)</p>
            <p className="text-3xl font-black text-rose-600 mt-1">{ncrCount}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-rose-100 dark:bg-rose-900/50 text-rose-600 flex items-center justify-center">
            <Wrench size={20} />
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm">
          <h3 className="text-base font-black text-slate-800 dark:text-white mb-4">Distribusi Status Temuan</h3>
          <div className="h-72 w-full">
            {statusChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={95}
                    paddingAngle={4}
                  >
                    {statusChartData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <RechartsTooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs font-bold text-slate-400">
                Belum ada data temuan.
              </div>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm">
          <h3 className="text-base font-black text-slate-800 dark:text-white mb-4">Temuan per Disiplin Pekerjaan</h3>
          <div className="h-72 w-full">
            {disciplineChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={disciplineChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? '#334155' : '#e2e8f0'} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <RechartsTooltip />
                  <Legend />
                  <Bar dataKey="Open" fill="#EF4444" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Proses" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Close" fill="#10B981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs font-bold text-slate-400">
                Belum ada data disiplin.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// --- SHARED PRINT PREVIEW MODAL (NCR FORM & DEFECT FORM) ---
function DocumentFormPreviewModal({ data, db, onClose }) {
  const [isExporting, setIsExporting] = useState(false);
  const [enlargedFloorplanImage, setEnlargedFloorplanImage] = useState(null);

  useEffect(() => {
    setEnlargedFloorplanImage(null);
    if (!data) return;

    const bldg = (db.buildings || []).find(b => String(b.id) === String(data.building_id));
    const fp = bldg && bldg.floorplans ? bldg.floorplans.find(f => String(f.id) === String(data.floorplan_id)) : null;
    const baseImgSrc = fp?.image || null;
    const markedImgSrc = data.floorplan_image || data.marked_floorplan_image || baseImgSrc;
    if (!markedImgSrc) return;

    const drawEnlargedDot = (sourceImg, xPercent, yPercent) => {
      const canvas = document.createElement('canvas');
      canvas.width = sourceImg.width;
      canvas.height = sourceImg.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(sourceImg, 0, 0);
      const x = (xPercent / 100) * canvas.width;
      const y = (yPercent / 100) * canvas.height;
      // Perbesar radius titik lokasi defect 5 kali lipat dari ukuran standar
      const radiusOuter = Math.max(canvas.width * 0.015, 12) * 5;
      const radiusInner = Math.max(canvas.width * 0.010, 8) * 5;
      ctx.beginPath();
      ctx.arc(x, y, radiusOuter, 0, 2 * Math.PI);
      ctx.fillStyle = 'white';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, radiusInner, 0, 2 * Math.PI);
      ctx.fillStyle = 'red';
      ctx.fill();
      setEnlargedFloorplanImage(canvas.toDataURL('image/jpeg', 0.85));
    };

    const rx = data.pin_x ?? data.pinX ?? data.x;
    const ry = data.pin_y ?? data.pinY ?? data.y;
    const px = rx !== undefined && rx !== null && rx !== '' ? Number(rx) : null;
    const py = ry !== undefined && ry !== null && ry !== '' ? Number(ry) : null;

    if (px !== null && py !== null && !Number.isNaN(px) && !Number.isNaN(py)) {
      const img = new Image();
      img.crossOrigin = 'Anonymous';
      img.onload = () => drawEnlargedDot(img, px, py);
      img.src = baseImgSrc || markedImgSrc;
      return;
    }

    const markedImgEl = new Image();
    markedImgEl.crossOrigin = 'Anonymous';
    markedImgEl.onload = () => {
      try {
        const w = markedImgEl.width;
        const h = markedImgEl.height;
        const canvasM = document.createElement('canvas');
        canvasM.width = w;
        canvasM.height = h;
        const ctxM = canvasM.getContext('2d');
        ctxM.drawImage(markedImgEl, 0, 0);
        const dataM = ctxM.getImageData(0, 0, w, h).data;

        const detectAndDraw = (origImgEl = null, dataOrig = null) => {
          let sumX = 0, sumY = 0, count = 0;
          for (let y = 0; y < h; y += 2) {
            for (let x = 0; x < w; x += 2) {
              const idx = (y * w + x) * 4;
              const r = dataM[idx], g = dataM[idx + 1], b = dataM[idx + 2];
              const isRed = r > 180 && g < 85 && b < 85 && (r - g) > 100;
              if (!isRed) continue;
              if (dataOrig) {
                const or = dataOrig[idx], og = dataOrig[idx + 1], ob = dataOrig[idx + 2];
                if (Math.abs(r - or) < 40 && Math.abs(g - og) < 40 && Math.abs(b - ob) < 40) continue;
              }
              sumX += x;
              sumY += y;
              count++;
            }
          }
          if (count > 0) {
            const detX = ((sumX / count) / w) * 100;
            const detY = ((sumY / count) / h) * 100;
            drawEnlargedDot(origImgEl || markedImgEl, detX, detY);
          }
        };

        if (baseImgSrc && baseImgSrc !== markedImgSrc) {
          const origImgEl = new Image();
          origImgEl.crossOrigin = 'Anonymous';
          origImgEl.onload = () => {
            try {
              const canvasO = document.createElement('canvas');
              canvasO.width = w;
              canvasO.height = h;
              const ctxO = canvasO.getContext('2d');
              ctxO.drawImage(origImgEl, 0, 0, w, h);
              detectAndDraw(origImgEl, ctxO.getImageData(0, 0, w, h).data);
            } catch {
              detectAndDraw(null, null);
            }
          };
          origImgEl.onerror = () => detectAndDraw(null, null);
          origImgEl.src = baseImgSrc;
        } else {
          detectAndDraw(null, null);
        }
      } catch (err) {
        console.warn('Gagal memperbesar titik lokasi defect:', err);
      }
    };
    markedImgEl.src = markedImgSrc;
  }, [data, db.buildings]);

  if (!data) return null;

  const isNCR = data.defect_category === 'Hard (NCR)';
  const bldg = (db.buildings || []).find(b => b.id === data.building_id);
  const proj = bldg ? (db.projects || []).find(p => p.id === bldg.project_id) : (db.projects || []).find(p => p.id === data.project_id);
  const fp = bldg && bldg.floorplans ? bldg.floorplans.find(f => String(f.id) === String(data.floorplan_id)) : null;

  const projectName = data.project_name || (proj ? proj.project_name : '-');
  const buildingName = data.building_name || (bldg ? bldg.building_name : '-');
  const floorplanName = data.floorplan_name || (fp ? fp.name.replace(/\.[^/.]+$/, "") : '-');
  const floorplanImage = data.floorplan_image || data.marked_floorplan_image || (fp ? fp.image : null);

  const actionsForDefect = (db.actions || []).filter(a => a.defect_id === data.id);
  const latestAction = actionsForDefect.length > 0 ? actionsForDefect[actionsForDefect.length - 1] : null;

  const currentStatus = data.current_status || (latestAction ? latestAction.status : 'Open');
  const closingDate = data.action_date || (latestAction ? latestAction.action_date : '-');
  const actionNote = data.action_note !== undefined ? data.action_note : (latestAction ? latestAction.action_note : '');
  const actionPhotos = data.action_photos || (latestAction ? latestAction.action_photo : []) || [];
  const defectPhotos = data.defect_photo || [];

  const reporterName = (db.inspectors || []).find(i => String(i.id) === String(data.inspector_id))?.name || '-';
  const closingInspectorId = data.inspector_edit || (latestAction ? latestAction.inspector_edit : null);
  const closingInspectorName = (db.inspectors || []).find(i => String(i.id) === String(closingInspectorId))?.name || '-';

  const slaInfo = calculateSlaStatus(data.defect_date, data.sla_days, closingDate);

  const handlePrintPDF = () => {
    setIsExporting(true);
    setTimeout(() => {
      const element = document.getElementById('pqcs-doc-form-printable');
      const prefix = isNCR ? 'NCR_FORM' : 'DEFECT_FORM';
      const opt = {
        margin: [0, 0, 0, 0],
        filename: `${prefix}_${data.defect_code || 'Report'}_${new Date().toISOString().slice(0,10)}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          width: 794,
          height: 1122,
          windowWidth: 794,
          windowHeight: 1122,
          x: 0,
          y: 0,
          scrollX: 0,
          scrollY: 0
        },
        jsPDF: { unit: 'px', format: [794, 1122], orientation: 'portrait', hotfixes: ['px_scaling'] }
      };
      const execute = (h2p) => {
        h2p().set(opt).from(element).save().then(() => setIsExporting(false));
      };
      if (window.html2pdf) {
        execute(window.html2pdf);
      } else {
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
        script.onload = () => execute(window.html2pdf);
        document.head.appendChild(script);
      }
    }, 350);
  };

  // Palet Warna & Tipografi sesuai gambar lampiran (image_8c85c8.png) untuk NCR & DEFECT FORM
  const lightBlueBar = '#D9E8F6';
  const borderColor = '#0F172A';

  const labelCellStyle = {
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    fontWeight: 700,
    fontSize: '8.5pt',
    padding: '3.5px 8px',
    borderRight: `1.2px solid ${borderColor}`,
    borderBottom: `1.2px solid ${borderColor}`,
    textTransform: 'uppercase',
    lineHeight: '1.2'
  };

  const valueCellStyle = {
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    fontWeight: 600,
    fontSize: '8.5pt',
    padding: '3.5px 8px',
    borderBottom: `1.2px solid ${borderColor}`,
    lineHeight: '1.2'
  };

  const sectionBannerStyle = {
    backgroundColor: lightBlueBar,
    color: '#0F172A',
    fontWeight: 700,
    fontSize: '9pt',
    textAlign: 'center',
    padding: '4px 8px',
    letterSpacing: '0.03em',
    textTransform: 'uppercase',
    borderBottom: `1.2px solid ${borderColor}`
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex flex-col overflow-hidden animate-in fade-in duration-200">
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-sm print:hidden shrink-0 z-10">
        <button onClick={onClose} className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-sm font-bold uppercase tracking-wider flex items-center gap-2 transition-colors">
          <X size={18} strokeWidth={2.5}/> Tutup Preview
        </button>
        <div className="flex items-center gap-3">
          <span className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider ${isNCR ? 'bg-blue-100 text-[#0F4C81]' : 'bg-blue-100 text-blue-800'}`}>
            {isNCR ? 'NCR FORM (A4)' : 'DEFECT FORM (A4)'}
          </span>
          <button onClick={handlePrintPDF} disabled={isExporting} className="px-5 py-2.5 bg-[#0F4C81] hover:bg-blue-800 text-white rounded-xl text-sm font-bold uppercase tracking-wider flex items-center gap-2 shadow-md transition-all disabled:opacity-70">
            <Printer size={18} strokeWidth={2.5}/> {isExporting ? 'Mengekspor PDF...' : 'Print / Save PDF'}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 print:p-0 flex justify-center items-start">
        {/* Kertas A4 (794px x 1122px @ 96dpi) fit 1 halaman A4 tanpa terpotong */}
        <div
          id="pqcs-doc-form-printable"
          style={{
            width: '794px',
            height: '1122px',
            backgroundColor: '#FFFFFF',
            color: '#0F172A',
            fontFamily: 'Arial, Helvetica, sans-serif',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            padding: '18px 28px',
            overflow: 'hidden'
          }}
          className="shadow-2xl print:shadow-none shrink-0"
        >
          {isNCR ? (
            /* --- TATA LETAK PERSIS SESUAI GAMBAR LAMPIRAN NCR (image_8c85c8.png) --- */
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {/* Top Left Small Header */}
              <div style={{ fontSize: '8.5pt', fontStyle: 'italic', color: '#1E293B', marginBottom: '-4px' }}>
                PROJECT QUALITY CONTROL SYSTEM
              </div>

              {/* Main Banner Title */}
              <div style={{
                border: `1.5px solid ${borderColor}`,
                backgroundColor: lightBlueBar,
                color: '#0F172A',
                padding: '6px 12px',
                textAlign: 'center',
                fontSize: '14pt',
                fontWeight: 800,
                letterSpacing: '0.03em',
                textTransform: 'uppercase'
              }}>
                NON CONFORMANCE REPORT (NCR)
              </div>

              {/* ID RECORD & PROJECT NAME Full-Width Table */}
              <div style={{ border: `1.5px solid ${borderColor}`, backgroundColor: '#FFFFFF' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <tbody>
                    <tr>
                      <td style={{ ...labelCellStyle, width: '24%' }}>ID RECORD</td>
                      <td style={{ ...valueCellStyle, fontWeight: 700 }}>{data.defect_code || '-'}</td>
                    </tr>
                    <tr>
                      <td style={{ ...labelCellStyle, borderBottom: 'none' }}>PROJECT NAME</td>
                      <td style={{ ...valueCellStyle, borderBottom: 'none', fontWeight: 700 }}>{projectName}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* ROW 2: FINDING (LEFT) & DEFECT LOCATION (RIGHT) */}
              <div style={{ display: 'grid', gridTemplateColumns: '48% 50.5%', justifyContent: 'space-between', alignItems: 'stretch' }}>
                {/* LEFT: FINDING */}
                <div style={{ border: `1.5px solid ${borderColor}`, display: 'flex', flexDirection: 'column', backgroundColor: '#FFFFFF' }}>
                  <div style={sectionBannerStyle}>FINDING</div>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <tbody>
                      <tr>
                        <td style={{ ...labelCellStyle, width: '49%' }}>OBJECT / BUILDING</td>
                        <td style={valueCellStyle}>{buildingName}</td>
                      </tr>
                      <tr>
                        <td style={labelCellStyle}>DICIPLINE</td>
                        <td style={valueCellStyle}>{data.discipline || '-'}</td>
                      </tr>
                      <tr>
                        <td style={labelCellStyle}>FINDING CATEGORY</td>
                        <td style={{ ...valueCellStyle, fontWeight: 700 }}>{data.defect_category || '-'}</td>
                      </tr>
                      <tr>
                        <td style={labelCellStyle}>REPORT DATE</td>
                        <td style={valueCellStyle}>{data.defect_date || '-'}</td>
                      </tr>
                      <tr>
                        <td style={labelCellStyle}>DETAIL FINDING</td>
                        <td style={valueCellStyle}>{data.defect_type || '-'}</td>
                      </tr>
                      <tr>
                        <td style={labelCellStyle}>INSPECTOR NAME</td>
                        <td style={valueCellStyle}>{reporterName}</td>
                      </tr>
                      <tr>
                        <td style={labelCellStyle}>TARGET CLOSE (SLA)</td>
                        <td style={valueCellStyle}>{data.sla_days !== undefined ? `${data.sla_days} Hari` : '-'} ({slaInfo.text})</td>
                      </tr>
                      <tr>
                        <td style={labelCellStyle}>POSITION/LAYOUT</td>
                        <td style={valueCellStyle}>{floorplanName}</td>
                      </tr>
                    </tbody>
                  </table>
                  <div style={{ padding: '4px 8px', flex: 1, display: 'flex', flexDirection: 'column', minHeight: '46px' }}>
                    <div style={{ fontSize: '8.5pt', fontWeight: 700, color: '#0F172A', textTransform: 'uppercase', marginBottom: '2px' }}>
                      FINDING NOTE :
                    </div>
                    <div style={{ fontSize: '8.5pt', color: '#0F172A', whiteSpace: 'pre-wrap', wordBreak: 'break-word', lineHeight: '1.25' }}>
                      {data.notes || ''}
                    </div>
                  </div>
                </div>

                {/* RIGHT: DEFECT LOCATION */}
                <div style={{ border: `1.5px solid ${borderColor}`, display: 'flex', flexDirection: 'column', backgroundColor: '#FFFFFF' }}>
                  <div style={sectionBannerStyle}>DEFECT LOCATION</div>
                  <div style={{ flex: 1, padding: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '220px' }}>
                    {(enlargedFloorplanImage || floorplanImage) ? (
                      <img src={enlargedFloorplanImage || floorplanImage} alt="Defect Location" style={{ maxHeight: '225px', maxWidth: '100%', objectFit: 'contain' }} />
                    ) : (
                      <span style={{ fontSize: '8.5pt', color: '#94A3B8' }}></span>
                    )}
                  </div>
                </div>
              </div>

              {/* ROW 3: ACTION / CORRECTION FULL-WIDTH BANNER + 2-COLUMN BOXES */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0px' }}>
                <div style={{
                  border: `1.5px solid ${borderColor}`,
                  backgroundColor: lightBlueBar,
                  color: '#0F172A',
                  fontWeight: 700,
                  fontSize: '9pt',
                  textAlign: 'center',
                  padding: '4px 8px',
                  letterSpacing: '0.03em',
                  textTransform: 'uppercase',
                  marginBottom: '4px'
                }}>
                  ACTION / CORRECTION
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '48% 50.5%', justifyContent: 'space-between', alignItems: 'stretch' }}>
                  {/* Left: Status, Closing Date, Inspector Name */}
                  <div style={{ border: `1.5px solid ${borderColor}`, backgroundColor: '#FFFFFF' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <tbody>
                        <tr>
                          <td style={{ ...labelCellStyle, width: '49%' }}>STATUS FINDING</td>
                          <td style={{ ...valueCellStyle, fontWeight: 700, textTransform: 'uppercase' }}>{currentStatus}</td>
                        </tr>
                        <tr>
                          <td style={labelCellStyle}>CLOSING DATE</td>
                          <td style={valueCellStyle}>{closingDate || '-'}</td>
                        </tr>
                        <tr>
                          <td style={{ ...labelCellStyle, borderBottom: 'none' }}>INSPECTOR NAME</td>
                          <td style={{ ...valueCellStyle, borderBottom: 'none' }}>{closingInspectorName}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Right: ACTION NOTE */}
                  <div style={{ border: `1.5px solid ${borderColor}`, backgroundColor: '#FFFFFF', padding: '4px 8px', display: 'flex', flexDirection: 'column' }}>
                    <div style={{ fontSize: '8.5pt', fontWeight: 700, color: '#0F172A', textTransform: 'uppercase', marginBottom: '2px' }}>
                      ACTION NOTE :
                    </div>
                    <div style={{ fontSize: '8.5pt', color: '#0F172A', whiteSpace: 'pre-wrap', wordBreak: 'break-word', lineHeight: '1.25' }}>
                      {actionNote || ''}
                    </div>
                  </div>
                </div>
              </div>

              {/* ROW 4: PHOTO DEFECT / FINDING (2 COLUMNS, EACH STACKED PHOTO 1 ON TOP OF PHOTO 2) */}
              <div style={{ display: 'grid', gridTemplateColumns: '48% 50.5%', justifyContent: 'space-between', alignItems: 'stretch' }}>
                {/* LEFT PHOTO BOX: BEFORE / DEFECT */}
                <div style={{ border: `1.5px solid ${borderColor}`, display: 'flex', flexDirection: 'column', backgroundColor: '#FFFFFF' }}>
                  <div style={sectionBannerStyle}>PHOTO DEFECT / FINDING</div>
                  {/* Photo 1 */}
                  <div style={{ height: '162px', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', borderBottom: `1.2px solid ${borderColor}` }}>
                    {defectPhotos[0] ? (
                      <img src={defectPhotos[0]} alt="Defect Photo 1" style={{ maxHeight: '152px', maxWidth: '100%', objectFit: 'contain' }} />
                    ) : null}
                  </div>
                  <div style={{ borderBottom: `1.2px solid ${borderColor}`, textAlign: 'center', padding: '2.5px', fontSize: '8.5pt', fontWeight: 600, color: '#0F172A' }}>
                    Photo 1
                  </div>
                  {/* Photo 2 */}
                  <div style={{ height: '162px', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', borderBottom: `1.2px solid ${borderColor}` }}>
                    {defectPhotos[1] ? (
                      <img src={defectPhotos[1]} alt="Defect Photo 2" style={{ maxHeight: '152px', maxWidth: '100%', objectFit: 'contain' }} />
                    ) : null}
                  </div>
                  <div style={{ textAlign: 'center', padding: '2.5px', fontSize: '8.5pt', fontWeight: 600, color: '#0F172A' }}>
                    Photo 2
                  </div>
                </div>

                {/* RIGHT PHOTO BOX: AFTER / ACTION */}
                <div style={{ border: `1.5px solid ${borderColor}`, display: 'flex', flexDirection: 'column', backgroundColor: '#FFFFFF' }}>
                  <div style={sectionBannerStyle}>PHOTO ACTION / RECTIFICATION</div>
                  {/* Photo 1 */}
                  <div style={{ height: '162px', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', borderBottom: `1.2px solid ${borderColor}` }}>
                    {actionPhotos[0] ? (
                      <img src={actionPhotos[0]} alt="Action Photo 1" style={{ maxHeight: '152px', maxWidth: '100%', objectFit: 'contain' }} />
                    ) : null}
                  </div>
                  <div style={{ borderBottom: `1.2px solid ${borderColor}`, textAlign: 'center', padding: '2.5px', fontSize: '8.5pt', fontWeight: 600, color: '#0F172A' }}>
                    Photo 1
                  </div>
                  {/* Photo 2 */}
                  <div style={{ height: '162px', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', borderBottom: `1.2px solid ${borderColor}` }}>
                    {actionPhotos[1] ? (
                      <img src={actionPhotos[1]} alt="Action Photo 2" style={{ maxHeight: '152px', maxWidth: '100%', objectFit: 'contain' }} />
                    ) : null}
                  </div>
                  <div style={{ textAlign: 'center', padding: '2.5px', fontSize: '8.5pt', fontWeight: 600, color: '#0F172A' }}>
                    Photo 2
                  </div>
                </div>
              </div>

              {/* ROW 5: CLOSING SIGNATURE TABLE */}
              <div style={{ border: `1.5px solid ${borderColor}`, backgroundColor: '#FFFFFF' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center', fontSize: '9pt' }}>
                  <tbody>
                    <tr>
                      <td rowSpan={3} style={{
                        width: '25.5%',
                        borderRight: `1.5px solid ${borderColor}`,
                        fontWeight: 700,
                        fontSize: '10.5pt',
                        color: '#0F172A',
                        textAlign: 'center',
                        verticalAlign: 'middle',
                        padding: '6px'
                      }}>
                        Closing Signature
                      </td>
                      <td style={{ width: '24.8%', backgroundColor: lightBlueBar, fontWeight: 700, padding: '4px', borderRight: `1.2px solid ${borderColor}`, borderBottom: `1.2px solid ${borderColor}` }}>
                        CONTRACTOR
                      </td>
                      <td style={{ width: '24.8%', backgroundColor: lightBlueBar, fontWeight: 700, padding: '4px', borderRight: `1.2px solid ${borderColor}`, borderBottom: `1.2px solid ${borderColor}` }}>
                        CM CONSUNTANT
                      </td>
                      <td style={{ width: '24.9%', backgroundColor: lightBlueBar, fontWeight: 700, padding: '4px', borderBottom: `1.2px solid ${borderColor}` }}>
                        OWNER
                      </td>
                    </tr>
                    <tr>
                      <td style={{ height: '66px', borderRight: `1.2px solid ${borderColor}`, borderBottom: `1.2px solid ${borderColor}` }}></td>
                      <td style={{ height: '66px', borderRight: `1.2px solid ${borderColor}`, borderBottom: `1.2px solid ${borderColor}` }}></td>
                      <td style={{ height: '66px', borderBottom: `1.2px solid ${borderColor}` }}></td>
                    </tr>
                    <tr style={{ fontWeight: 700, fontSize: '8.5pt' }}>
                      <td style={{ padding: '3.5px', borderRight: `1.2px solid ${borderColor}` }}>PM / SM</td>
                      <td style={{ padding: '3.5px', borderRight: `1.2px solid ${borderColor}` }}>CM</td>
                      <td style={{ padding: '3.5px' }}>PM</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* --- DEFECT FORM (NON-NCR) --- */
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontSize: '8.5pt', fontStyle: 'italic', color: '#1E293B', marginBottom: '-4px' }}>
                PROJECT QUALITY CONTROL SYSTEM
              </div>
              <div style={{
                border: `1.5px solid ${borderColor}`,
                backgroundColor: lightBlueBar,
                color: '#0F172A',
                padding: '7px 14px',
                textAlign: 'center',
                fontSize: '14pt',
                fontWeight: 800,
                letterSpacing: '0.03em',
                textTransform: 'uppercase'
              }}>
                DEFECT FINDING REPORT
              </div>

              <div style={{ border: `1.5px solid ${borderColor}`, backgroundColor: '#FFFFFF' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <tbody>
                    <tr>
                      <td style={{ ...labelCellStyle, width: '24%' }}>ID RECORD</td>
                      <td style={{ ...valueCellStyle, fontWeight: 700 }}>{data.defect_code || '-'}</td>
                    </tr>
                    <tr>
                      <td style={{ ...labelCellStyle, borderBottom: 'none' }}>PROJECT NAME</td>
                      <td style={{ ...valueCellStyle, borderBottom: 'none', fontWeight: 700 }}>{projectName}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '48% 50.5%', justifyContent: 'space-between', alignItems: 'stretch' }}>
                <div style={{ border: `1.5px solid ${borderColor}`, display: 'flex', flexDirection: 'column', backgroundColor: '#FFFFFF' }}>
                  <div style={sectionBannerStyle}>FINDING</div>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <tbody>
                      <tr><td style={{ ...labelCellStyle, width: '49%' }}>OBJECT / BUILDING</td><td style={valueCellStyle}>{buildingName}</td></tr>
                      <tr><td style={labelCellStyle}>DICIPLINE</td><td style={valueCellStyle}>{data.discipline || '-'}</td></tr>
                      <tr><td style={labelCellStyle}>FINDING CATEGORY</td><td style={{ ...valueCellStyle, fontWeight: 700 }}>{data.defect_category || '-'}</td></tr>
                      <tr><td style={labelCellStyle}>REPORT DATE</td><td style={valueCellStyle}>{data.defect_date || '-'}</td></tr>
                      <tr><td style={labelCellStyle}>DETAIL FINDING</td><td style={valueCellStyle}>{data.defect_type || '-'}</td></tr>
                      <tr><td style={labelCellStyle}>INSPECTOR NAME</td><td style={valueCellStyle}>{reporterName}</td></tr>
                      <tr><td style={labelCellStyle}>TARGET CLOSE (SLA)</td><td style={valueCellStyle}>{data.sla_days !== undefined ? `${data.sla_days} Hari` : '-'} ({slaInfo.text})</td></tr>
                      <tr><td style={labelCellStyle}>POSITION/LAYOUT</td><td style={valueCellStyle}>{floorplanName}</td></tr>
                    </tbody>
                  </table>
                  <div style={{ padding: '4px 8px', flex: 1, display: 'flex', flexDirection: 'column', minHeight: '52px' }}>
                    <div style={{ fontSize: '8.5pt', fontWeight: 700, color: '#0F172A', textTransform: 'uppercase', marginBottom: '2px' }}>FINDING NOTE :</div>
                    <div style={{ fontSize: '8.5pt', color: '#0F172A', whiteSpace: 'pre-wrap', wordBreak: 'break-word', lineHeight: '1.25' }}>{data.notes || ''}</div>
                  </div>
                </div>

                <div style={{ border: `1.5px solid ${borderColor}`, display: 'flex', flexDirection: 'column', backgroundColor: '#FFFFFF' }}>
                  <div style={sectionBannerStyle}>DEFECT LOCATION</div>
                  <div style={{ flex: 1, padding: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '240px' }}>
                    {(enlargedFloorplanImage || floorplanImage) ? <img src={enlargedFloorplanImage || floorplanImage} alt="Defect Location" style={{ maxHeight: '240px', maxWidth: '100%', objectFit: 'contain' }} /> : null}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <div style={{ border: `1.5px solid ${borderColor}`, backgroundColor: lightBlueBar, color: '#0F172A', fontWeight: 700, fontSize: '9pt', textAlign: 'center', padding: '4px 8px', textTransform: 'uppercase', marginBottom: '4px' }}>
                  ACTION / CORRECTION
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '48% 50.5%', justifyContent: 'space-between', alignItems: 'stretch' }}>
                  <div style={{ border: `1.5px solid ${borderColor}`, backgroundColor: '#FFFFFF' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <tbody>
                        <tr><td style={{ ...labelCellStyle, width: '49%' }}>STATUS FINDING</td><td style={{ ...valueCellStyle, fontWeight: 700, textTransform: 'uppercase' }}>{currentStatus}</td></tr>
                        <tr><td style={labelCellStyle}>CLOSING DATE</td><td style={valueCellStyle}>{closingDate || '-'}</td></tr>
                        <tr><td style={{ ...labelCellStyle, borderBottom: 'none' }}>INSPECTOR NAME</td><td style={{ ...valueCellStyle, borderBottom: 'none' }}>{closingInspectorName}</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <div style={{ border: `1.5px solid ${borderColor}`, backgroundColor: '#FFFFFF', padding: '4px 8px' }}>
                    <div style={{ fontSize: '8.5pt', fontWeight: 700, color: '#0F172A', textTransform: 'uppercase', marginBottom: '2px' }}>ACTION NOTE :</div>
                    <div style={{ fontSize: '8.5pt', color: '#0F172A', whiteSpace: 'pre-wrap', wordBreak: 'break-word', lineHeight: '1.25' }}>{actionNote || ''}</div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '48% 50.5%', justifyContent: 'space-between', alignItems: 'stretch' }}>
                <div style={{ border: `1.5px solid ${borderColor}`, display: 'flex', flexDirection: 'column', backgroundColor: '#FFFFFF' }}>
                  <div style={sectionBannerStyle}>PHOTO DEFECT / FINDING</div>
                  <div style={{ height: '210px', padding: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: `1.2px solid ${borderColor}` }}>
                    {defectPhotos[0] ? <img src={defectPhotos[0]} alt="Photo 1" style={{ maxHeight: '198px', maxWidth: '100%', objectFit: 'contain' }} /> : null}
                  </div>
                  <div style={{ borderBottom: `1.2px solid ${borderColor}`, textAlign: 'center', padding: '3px', fontSize: '8.5pt', fontWeight: 600 }}>Photo 1</div>
                  <div style={{ height: '210px', padding: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: `1.2px solid ${borderColor}` }}>
                    {defectPhotos[1] ? <img src={defectPhotos[1]} alt="Photo 2" style={{ maxHeight: '198px', maxWidth: '100%', objectFit: 'contain' }} /> : null}
                  </div>
                  <div style={{ textAlign: 'center', padding: '3px', fontSize: '8.5pt', fontWeight: 600 }}>Photo 2</div>
                </div>

                <div style={{ border: `1.5px solid ${borderColor}`, display: 'flex', flexDirection: 'column', backgroundColor: '#FFFFFF' }}>
                  <div style={sectionBannerStyle}>PHOTO ACTION / RECTIFICATION</div>
                  <div style={{ height: '210px', padding: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: `1.2px solid ${borderColor}` }}>
                    {actionPhotos[0] ? <img src={actionPhotos[0]} alt="Photo 1" style={{ maxHeight: '198px', maxWidth: '100%', objectFit: 'contain' }} /> : null}
                  </div>
                  <div style={{ borderBottom: `1.2px solid ${borderColor}`, textAlign: 'center', padding: '3px', fontSize: '8.5pt', fontWeight: 600 }}>Photo 1</div>
                  <div style={{ height: '210px', padding: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: `1.2px solid ${borderColor}` }}>
                    {actionPhotos[1] ? <img src={actionPhotos[1]} alt="Photo 2" style={{ maxHeight: '198px', maxWidth: '100%', objectFit: 'contain' }} /> : null}
                  </div>
                  <div style={{ textAlign: 'center', padding: '3px', fontSize: '8.5pt', fontWeight: 600 }}>Photo 2</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// --- DATA MASTER VIEW (PROJECT & BUILDINGS) ---
function DataMasterView({ db, setDb, darkMode, currentUser }) {
  const [projectName, setProjectName] = useState('');
  const [projectCode, setProjectCode] = useState('');
  const [editingProjectId, setEditingProjectId] = useState(null);

  const [selectedProjectForBldg, setSelectedProjectForBldg] = useState('');
  const [buildingName, setBuildingName] = useState('');
  const [floorplanFiles, setFloorplanFiles] = useState([]);
  const [editingBuildingId, setEditingBuildingId] = useState(null);

  const [collapsedProjects, setCollapsedProjects] = useState({});
  const [statusMessage, setStatusMessage] = useState({ type: '', text: '' });
  const [isSaving, setIsSaving] = useState(false);

  const projectFormRef = useRef(null);
  const buildingFormRef = useRef(null);

  const showFeedback = (type, text) => {
    setStatusMessage({ type, text });
    setTimeout(() => {
      setStatusMessage(prev => (prev.text === text ? { type: '', text: '' } : prev));
    }, 4000);
  };

  const handleEditProject = (proj) => {
    setEditingProjectId(proj.id);
    setProjectName(proj.project_name || '');
    setProjectCode(proj.project_code || '');
    projectFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleCancelEditProject = () => {
    setEditingProjectId(null);
    setProjectName('');
    setProjectCode('');
  };

  const handleAddProject = async (e) => {
    e.preventDefault();
    if (!projectName.trim()) return;
    setIsSaving(true);
    try {
      const payload = {
        project_name: projectName.trim(),
        project_code: projectCode.trim() || `PRJ-${Date.now().toString().slice(-4)}`
      };

      if (editingProjectId) {
        const res = await fetchSupabase(`projects?id=eq.${editingProjectId}`, 'PATCH', payload);
        const updatedProject = (res && res[0]) ? res[0] : { id: editingProjectId, ...payload };
        setDb(prev => ({
          ...prev,
          projects: (prev.projects || []).map(p => String(p.id) === String(editingProjectId) ? updatedProject : p)
        }));
        handleCancelEditProject();
        showFeedback('success', 'Data proyek berhasil diperbarui.');
      } else {
        const res = await fetchSupabase('projects', 'POST', payload);
        if (res && res[0]) {
          setDb(prev => ({ ...prev, projects: [...(prev.projects || []), res[0]] }));
          setProjectName('');
          setProjectCode('');
          showFeedback('success', 'Proyek baru berhasil ditambahkan.');
        }
      }
    } catch (err) {
      showFeedback('error', 'Gagal menyimpan proyek: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteProject = async (id) => {
    try {
      await fetchSupabase(`buildings?project_id=eq.${id}`, 'DELETE');
      await fetchSupabase(`projects?id=eq.${id}`, 'DELETE');
      setDb(prev => ({
        ...prev,
        projects: (prev.projects || []).filter(p => String(p.id) !== String(id)),
        buildings: (prev.buildings || []).filter(b => String(b.project_id) !== String(id))
      }));
      if (String(editingProjectId) === String(id)) handleCancelEditProject();
      showFeedback('success', 'Proyek dan gedung terkait berhasil dihapus.');
    } catch (err) {
      showFeedback('error', 'Gagal menghapus proyek: ' + err.message);
    }
  };

  const handleFloorplanUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    const processed = [];
    for (let i = 0; i < files.length; i++) {
      const compressed = await compressImage(files[i]);
      processed.push({
        id: Date.now() + i,
        name: files[i].name,
        image: compressed
      });
    }
    setFloorplanFiles(prev => [...prev, ...processed]);
  };

  const handleEditBuilding = (bldg) => {
    setEditingBuildingId(bldg.id);
    setSelectedProjectForBldg(String(bldg.project_id || ''));
    setBuildingName(bldg.building_name || '');
    setFloorplanFiles(Array.isArray(bldg.floorplans) ? bldg.floorplans.map(f => ({ ...f })) : []);
    buildingFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleQuickAddBuilding = (projId) => {
    setEditingBuildingId(null);
    setSelectedProjectForBldg(String(projId));
    setBuildingName('');
    setFloorplanFiles([]);
    buildingFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleCancelEditBuilding = () => {
    setEditingBuildingId(null);
    setSelectedProjectForBldg('');
    setBuildingName('');
    setFloorplanFiles([]);
  };

  const handleRemoveFloorplan = (fpId) => {
    setFloorplanFiles(prev => prev.filter(f => String(f.id) !== String(fpId)));
  };

  const handleRenameFloorplan = (fpId, newName) => {
    setFloorplanFiles(prev => prev.map(f => String(f.id) === String(fpId) ? { ...f, name: newName } : f));
  };

  const handleAddBuilding = async (e) => {
    e.preventDefault();
    if (!selectedProjectForBldg || !buildingName.trim()) return;
    setIsSaving(true);
    try {
      const payload = {
        project_id: parseInt(selectedProjectForBldg),
        building_name: buildingName.trim(),
        floorplans: floorplanFiles
      };

      if (editingBuildingId) {
        const res = await fetchSupabase(`buildings?id=eq.${editingBuildingId}`, 'PATCH', payload);
        const updatedBuilding = (res && res[0]) ? res[0] : { id: editingBuildingId, ...payload };
        setDb(prev => ({
          ...prev,
          buildings: (prev.buildings || []).map(b => String(b.id) === String(editingBuildingId) ? updatedBuilding : b)
        }));
        handleCancelEditBuilding();
        showFeedback('success', 'Data gedung & denah berhasil diperbarui.');
      } else {
        const res = await fetchSupabase('buildings', 'POST', payload);
        if (res && res[0]) {
          setDb(prev => ({ ...prev, buildings: [...(prev.buildings || []), res[0]] }));
          setBuildingName('');
          setFloorplanFiles([]);
          showFeedback('success', 'Gedung & denah baru berhasil ditambahkan.');
        }
      }
    } catch (err) {
      showFeedback('error', 'Gagal menyimpan gedung/area: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteBuilding = async (id) => {
    try {
      await fetchSupabase(`buildings?id=eq.${id}`, 'DELETE');
      setDb(prev => ({
        ...prev,
        buildings: (prev.buildings || []).filter(b => String(b.id) !== String(id))
      }));
      if (String(editingBuildingId) === String(id)) {
        handleCancelEditBuilding();
      }
      showFeedback('success', 'Gedung berhasil dihapus.');
    } catch (err) {
      showFeedback('error', 'Gagal menghapus gedung: ' + err.message);
    }
  };

  const toggleProjectCollapse = (projId) => {
    setCollapsedProjects(prev => ({ ...prev, [projId]: !prev[projId] }));
  };

  const projectIds = new Set((db.projects || []).map(p => String(p.id)));
  const orphanBuildings = (db.buildings || []).filter(b => !projectIds.has(String(b.project_id)));

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm">
        <h2 className="text-2xl font-black text-slate-800 dark:text-white">Master Data: Project & Buildings</h2>
        <p className="text-xs font-medium text-slate-500 mt-1">Kelola struktur proyek, gedung/zona, serta unggah atau edit seluruh data proyek dan denah (floorplan).</p>
      </div>

      {statusMessage.text && (
        <div className={`px-4 py-3 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
          statusMessage.type === 'error'
            ? 'bg-rose-50 dark:bg-rose-900/30 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-300'
            : 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
        }`}>
          {statusMessage.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle size={16} />}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Bagian Form Input & Edit */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Form Tambah / Edit Proyek */}
        <div ref={projectFormRef} className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
              <Building size={18} className="text-[#0F4C81]"/>
              {editingProjectId ? 'Edit Data Proyek' : 'Tambah Proyek Baru'}
            </h3>
            {editingProjectId && (
              <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                Mode Edit
              </span>
            )}
          </div>
          <form onSubmit={handleAddProject} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Nama Proyek *</label>
              <input type="text" required value={projectName} onChange={e => setProjectName(e.target.value)} placeholder="Contoh: Apartemen Tower A" className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`} />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Kode Proyek (Opsional)</label>
              <input type="text" value={projectCode} onChange={e => setProjectCode(e.target.value)} placeholder="Contoh: PRJ-2026" className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`} />
            </div>
            <div className="flex gap-2">
              {editingProjectId && (
                <button
                  type="button"
                  onClick={handleCancelEditProject}
                  disabled={isSaving}
                  className="px-4 py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-white rounded-xl font-bold text-sm transition-all"
                >
                  Batal
                </button>
              )}
              <button type="submit" disabled={isSaving} className={`flex-1 py-3 ${editingProjectId ? 'bg-amber-600 hover:bg-amber-700' : 'bg-[#0F4C81] hover:bg-blue-800'} text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all`}>
                {editingProjectId ? <><Save size={16}/> Update Proyek</> : <><Plus size={16}/> Simpan Proyek</>}
              </button>
            </div>
          </form>
        </div>

        {/* Form Tambah / Edit Building & Floorplan */}
        <div ref={buildingFormRef} className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
              <MapPin size={18} className="text-[#0F4C81]"/>
              {editingBuildingId ? 'Edit Object / Building & Denah' : 'Tambah Object / Building & Denah'}
            </h3>
            {editingBuildingId && (
              <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                Mode Edit
              </span>
            )}
          </div>
          <form onSubmit={handleAddBuilding} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Pilih Proyek *</label>
              <select required value={selectedProjectForBldg} onChange={e => setSelectedProjectForBldg(e.target.value)} className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}>
                <option value="">-- Pilih Proyek --</option>
                {(db.projects || []).map(p => <option key={p.id} value={p.id}>{p.project_name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Nama Gedung / Zona / Lantai *</label>
              <input type="text" required value={buildingName} onChange={e => setBuildingName(e.target.value)} placeholder="Contoh: Lantai 1 - Lobby Utama" className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`} />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Upload Denah / Floorplan (Gambar)</label>
              <label className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl cursor-pointer hover:border-[#0F4C81] transition-colors text-xs font-bold text-slate-600 dark:text-slate-300">
                <UploadCloud size={18}/> {editingBuildingId ? 'Tambah Gambar Denah' : 'Pilih Gambar Denah'} ({floorplanFiles.length} tersimpan)
                <input type="file" accept="image/*" multiple onChange={handleFloorplanUpload} onClick={e => { e.target.value = null; }} className="hidden" />
              </label>

              {floorplanFiles.length > 0 && (
                <div className="mt-3 space-y-2 max-h-44 overflow-y-auto pr-1">
                  {floorplanFiles.map((fp, idx) => (
                    <div key={fp.id || idx} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700">
                      <div className="flex items-center gap-2.5 flex-1 min-w-0">
                        {fp.image && (
                          <img src={fp.image} alt={fp.name} className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-white" />
                        )}
                        <input
                          type="text"
                          value={fp.name || ''}
                          onChange={e => handleRenameFloorplan(fp.id, e.target.value)}
                          placeholder={`Nama Denah ${idx + 1}`}
                          className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border text-xs font-semibold outline-none ${darkMode ? 'bg-slate-800 border-slate-600 text-slate-100' : 'bg-white border-slate-200 text-slate-700'}`}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveFloorplan(fp.id)}
                        title="Hapus Denah"
                        className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded-lg transition-colors shrink-0"
                      >
                        <X size={15}/>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="flex gap-2">
              {editingBuildingId && (
                <button
                  type="button"
                  onClick={handleCancelEditBuilding}
                  disabled={isSaving}
                  className="px-4 py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-white rounded-xl font-bold text-sm transition-all"
                >
                  Batal
                </button>
              )}
              <button type="submit" disabled={isSaving} className={`flex-1 py-3 ${editingBuildingId ? 'bg-amber-600 hover:bg-amber-700' : 'bg-[#0F4C81] hover:bg-blue-800'} text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all`}>
                {editingBuildingId ? <><Save size={16}/> Update Building & Denah</> : <><Plus size={16}/> Simpan Building & Denah</>}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Daftar Struktural Proyek & Gedung */}
      <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-700">
          <div>
            <h3 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
              <Database size={18} className="text-[#0F4C81]"/> Struktur Proyek & Daftar Gedung
            </h3>
            <p className="text-xs font-medium text-slate-500 mt-0.5">
              Menampilkan {(db.projects || []).length} Proyek dan {(db.buildings || []).length} Gedung/Object secara hierarkis.
            </p>
          </div>
        </div>

        {(db.projects || []).length === 0 ? (
          <div className="p-8 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-400">
            Belum ada data proyek. Tambahkan proyek baru melalui form di atas.
          </div>
        ) : (
          <div className="space-y-4">
            {(db.projects || []).map((proj, projIdx) => {
              const projBuildings = (db.buildings || []).filter(b => String(b.project_id) === String(proj.id));
              const totalDenah = projBuildings.reduce((acc, b) => acc + ((b.floorplans || []).length), 0);
              const isCollapsed = !!collapsedProjects[proj.id];
              const isEditingProj = String(editingProjectId) === String(proj.id);

              return (
                <div
                  key={proj.id}
                  className={`rounded-2xl border overflow-hidden transition-all ${
                    isEditingProj
                      ? 'border-amber-400 dark:border-amber-600 ring-2 ring-amber-200/60 dark:ring-amber-900/40'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {/* Header Proyek */}
                  <div className={`px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 ${
                    darkMode ? 'bg-slate-900/80' : 'bg-gradient-to-r from-[#0F4C81]/10 via-blue-50/70 to-slate-50'
                  }`}>
                    <button
                      type="button"
                      onClick={() => toggleProjectCollapse(proj.id)}
                      className="flex items-center gap-3 text-left flex-1 min-w-[200px] outline-none"
                    >
                      <span className="w-8 h-8 rounded-xl bg-[#0F4C81] text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
                        {projIdx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm sm:text-base font-black text-slate-800 dark:text-white uppercase tracking-tight">
                            {proj.project_name}
                          </h4>
                          {proj.project_code && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-white dark:bg-slate-800 text-[#0F4C81] dark:text-blue-300 border border-blue-200 dark:border-slate-600">
                              {proj.project_code}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                          {projBuildings.length} Gedung / Object • {totalDenah} Denah
                        </p>
                      </div>
                      <span className="ml-auto sm:ml-2 text-slate-400">
                        {isCollapsed ? <ChevronRight size={18}/> : <ChevronDown size={18}/>}
                      </span>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleQuickAddBuilding(proj.id)}
                        title="Tambah Gedung di Proyek ini"
                        className="px-2.5 py-1.5 rounded-lg bg-[#0F4C81] hover:bg-blue-800 text-white text-[11px] font-bold flex items-center gap-1 transition-colors"
                      >
                        <Plus size={13}/> Gedung
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditProject(proj)}
                        title="Edit Data Proyek"
                        className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-900/30 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-bold flex items-center gap-1 transition-colors"
                      >
                        <Edit size={13}/> Edit
                      </button>
                      {currentUser?.role === 'Admin' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteProject(proj.id)}
                          title="Hapus Proyek"
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30 transition-colors"
                        >
                          <Trash2 size={15}/>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Daftar Gedung di Bawah Proyek */}
                  {!isCollapsed && (
                    <div className="p-4 bg-white dark:bg-slate-800/80 border-t border-slate-200/80 dark:border-slate-700">
                      {projBuildings.length === 0 ? (
                        <div className="py-4 px-4 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-dashed border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-400 flex items-center justify-between gap-3">
                          <span>Belum ada gedung / object pada proyek ini.</span>
                          <button
                            type="button"
                            onClick={() => handleQuickAddBuilding(proj.id)}
                            className="text-[#0F4C81] dark:text-blue-400 font-bold hover:underline flex items-center gap-1"
                          >
                            <Plus size={13}/> Tambah Gedung
                          </button>
                        </div>
                      ) : (
                        <div className="pl-3 sm:pl-5 border-l-2 border-[#0F4C81]/30 dark:border-blue-500/40 space-y-2.5">
                          {projBuildings.map((b, bIdx) => {
                            const isEditingBldg = String(editingBuildingId) === String(b.id);
                            const fps = Array.isArray(b.floorplans) ? b.floorplans : [];

                            return (
                              <div
                                key={b.id}
                                className={`p-3.5 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                                  isEditingBldg
                                    ? 'bg-amber-50/70 dark:bg-amber-900/20 border-amber-300 dark:border-amber-700'
                                    : 'bg-slate-50/80 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700'
                                }`}
                              >
                                <div className="space-y-1.5 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="w-5 h-5 rounded-md bg-blue-100 dark:bg-blue-900/50 text-[#0F4C81] dark:text-blue-300 text-[10px] font-black flex items-center justify-center shrink-0">
                                      {bIdx + 1}
                                    </span>
                                    <p className="text-sm font-extrabold text-slate-800 dark:text-white truncate">
                                      {b.building_name}
                                    </p>
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0">
                                      {fps.length} Denah
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                                  <button
                                    type="button"
                                    onClick={() => handleEditBuilding(b)}
                                    title="Edit Building & Denah"
                                    className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-900/30 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-bold flex items-center gap-1 transition-colors"
                                  >
                                    <Edit size={13}/> Edit
                                  </button>
                                  {currentUser?.role === 'Admin' && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteBuilding(b.id)}
                                      title="Hapus Building"
                                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30 transition-colors"
                                    >
                                      <Trash2 size={15}/>
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {orphanBuildings.length > 0 && (
              <div className="rounded-2xl border border-amber-200 dark:border-amber-800 overflow-hidden">
                <div className="px-4 py-3 bg-amber-50 dark:bg-amber-950/40 text-xs font-extrabold uppercase text-amber-700 dark:text-amber-300">
                  Gedung Tanpa Proyek Terhubung ({orphanBuildings.length})
                </div>
                <div className="p-4 space-y-2 bg-white dark:bg-slate-800">
                  {orphanBuildings.map(b => (
                    <div key={b.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700">
                      <div>
                        <p className="text-sm font-bold text-slate-800 dark:text-white">{b.building_name}</p>
                        <p className="text-[11px] font-semibold text-slate-400">{(b.floorplans || []).length} Denah</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEditBuilding(b)}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-[11px] font-bold flex items-center gap-1"
                        >
                          <Edit size={13}/> Edit
                        </button>
                        {currentUser?.role === 'Admin' && (
                          <button type="button" onClick={() => handleDeleteBuilding(b.id)} className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg">
                            <Trash2 size={15}/>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// --- INPUT DEFECT VIEW ---
function InputDefectView({ db, setDb, currentUser, darkMode, primaryColor }) {
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [buildingId, setBuildingId] = useState('');
  const [floorplanId, setFloorplanId] = useState('');
  const [discipline, setDiscipline] = useState('Struktur');
  const [defectType, setDefectType] = useState(DEFECT_DICTIONARY['Struktur'][0]);
  const [customDefectType, setCustomDefectType] = useState('');
  const [defectCategory, setDefectCategory] = useState('Minor');
  const [defectDate, setDefectDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [slaDays, setSlaDays] = useState(7);
  const [notes, setNotes] = useState('');
  const [pinPos, setPinPos] = useState({ x: 50, y: 50 });
  const [hasPinned, setHasPinned] = useState(false);
  const [photos, setPhotos] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [previewDocData, setPreviewDocData] = useState(null);

  const availableBuildings = (db.buildings || []).filter(b => String(b.project_id) === String(selectedProjectId));
  const selectedBuilding = availableBuildings.find(b => String(b.id) === String(buildingId));
  const availableFloorplans = selectedBuilding?.floorplans || [];
  const selectedFloorplan = availableFloorplans.find(f => String(f.id) === String(floorplanId));

  const handleDisciplineChange = (val) => {
    setDiscipline(val);
    const list = DEFECT_DICTIONARY[val] || ['Lain-lain'];
    setDefectType(list[0]);
  };

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (photos.length >= 2) {
      alert("Maksimum pengambilan/unggah foto adalah 2 foto.");
      return;
    }
    const remainingSlots = 2 - photos.length;
    const filesToProcess = files.slice(0, remainingSlots);
    const compressedList = [];
    for (const file of filesToProcess) {
      const comp = await compressImage(file);
      compressedList.push(comp);
    }
    setPhotos(prev => [...prev, ...compressedList].slice(0, 2));
  };

  const handlePinClick = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setPinPos({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
    setHasPinned(true);
  };

  const handleSave = async (openNcrPrint = false) => {
    if (!buildingId) {
      alert("Pilih Proyek dan Object/Building terlebih dahulu!");
      return;
    }
    setIsSubmitting(true);
    try {
      const markedImg = selectedFloorplan && hasPinned
        ? await generateMarkedImage(selectedFloorplan.image, pinPos.x, pinPos.y, 'red')
        : (selectedFloorplan?.image || null);

      const finalDefectType = defectType === 'Lain-lain' && customDefectType.trim() ? customDefectType.trim() : defectType;
      const codePrefix = defectCategory === 'Hard (NCR)' ? 'NCR' : 'DEF';
      const defectCode = `${codePrefix}-${new Date().getFullYear()}-${String((db.defects || []).length + 1).padStart(4, '0')}`;

      const payload = {
        defect_code: defectCode,
        building_id: parseInt(buildingId),
        floorplan_id: floorplanId || null,
        discipline,
        defect_type: finalDefectType,
        defect_category: defectCategory,
        defect_date: defectDate,
        sla_days: parseInt(slaDays) || 7,
        notes,
        pin_x: hasPinned ? pinPos.x : null,
        pin_y: hasPinned ? pinPos.y : null,
        marked_floorplan_image: markedImg,
        defect_photo: photos,
        inspector_id: currentUser?.id || 1
      };

      const res = await fetchSupabase('defects', 'POST', payload);
      const savedRecord = (res && res[0]) ? res[0] : { id: Date.now(), ...payload };
      setDb(prev => ({ ...prev, defects: [...(prev.defects || []), savedRecord] }));

      if (openNcrPrint) {
        setPreviewDocData(savedRecord);
      } else {
        alert("Data defect berhasil disimpan!");
      }

      // Reset form fields
      setNotes('');
      setPhotos([]);
      setHasPinned(false);
    } catch (err) {
      alert("Gagal menyimpan defect: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isNcrCategory = defectCategory === 'Hard (NCR)';

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm">
        <h2 className="text-2xl font-black text-slate-800 dark:text-white">Input Defect / Temuan Baru</h2>
        <p className="text-xs font-medium text-slate-500 mt-1">Catat temuan lapangan, tandai titik lokasi pada denah, dan unggah bukti foto (maks. 2 foto).</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Form Fields */}
        <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Proyek *</label>
              <select value={selectedProjectId} onChange={e => { setSelectedProjectId(e.target.value); setBuildingId(''); setFloorplanId(''); }} className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}>
                <option value="">-- Pilih Proyek --</option>
                {(db.projects || []).map(p => <option key={p.id} value={p.id}>{p.project_name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Object / Building *</label>
              <select value={buildingId} onChange={e => { setBuildingId(e.target.value); setFloorplanId(''); }} className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}>
                <option value="">-- Pilih Building --</option>
                {availableBuildings.map(b => <option key={b.id} value={b.id}>{b.building_name}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Disiplin Pekerjaan</label>
              <select value={discipline} onChange={e => handleDisciplineChange(e.target.value)} className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}>
                {Object.keys(DEFECT_DICTIONARY).map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Klasifikasi Temuan</label>
              <select value={defectCategory} onChange={e => setDefectCategory(e.target.value)} className={`w-full p-3 rounded-xl border-2 text-sm font-bold outline-none ${defectCategory === 'Hard (NCR)' ? 'border-rose-500 text-rose-600 bg-rose-50/40' : (darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200')}`}>
                <option value="Minor">Minor</option>
                <option value="Major">Major</option>
                <option value="Hard (NCR)">Hard (NCR)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Detail Temuan / Defect</label>
            <select value={defectType} onChange={e => setDefectType(e.target.value)} className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}>
              {(DEFECT_DICTIONARY[discipline] || ['Lain-lain']).map(item => <option key={item} value={item}>{item}</option>)}
            </select>
            {defectType === 'Lain-lain' && (
              <input type="text" value={customDefectType} onChange={e => setCustomDefectType(e.target.value)} placeholder="Tuliskan detail temuan spesifik..." className={`mt-2 w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`} />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Tanggal Temuan</label>
              <input type="date" value={defectDate} onChange={e => setDefectDate(e.target.value)} className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`} />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Target Close SLA (Hari)</label>
              <input type="number" min="1" value={slaDays} onChange={e => setSlaDays(e.target.value)} className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`} />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Catatan Temuan (Finding Note)</label>
            <textarea rows="3" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Jelaskan kronologi atau detail lokasi temuan..." className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`} />
          </div>

          {/* Foto Maksimum 2 */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-xs font-bold uppercase text-slate-500">Bukti Foto Defect ({photos.length}/2 Maks.)</label>
            </div>
            {photos.length < 2 && (
              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl cursor-pointer hover:border-[#0F4C81] transition-colors text-xs font-bold text-slate-600 dark:text-slate-300">
                  <Camera size={18}/> Kamera
                  <input type="file" accept="image/*" capture="environment" onChange={handlePhotoUpload} onClick={e => { e.target.value = null; }} className="hidden" />
                </label>
                <label className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl cursor-pointer hover:border-[#0F4C81] transition-colors text-xs font-bold text-slate-600 dark:text-slate-300">
                  <UploadCloud size={18}/> Upload File
                  <input type="file" accept="image/*" multiple onChange={handlePhotoUpload} onClick={e => { e.target.value = null; }} className="hidden" />
                </label>
              </div>
            )}
            {photos.length > 0 && (
              <div className="grid grid-cols-2 gap-3 mt-3">
                {photos.map((src, idx) => (
                  <div key={idx} className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 h-32">
                    <img src={src} alt={`Preview ${idx + 1}`} className="w-full h-full object-cover" />
                    <button type="button" onClick={() => setPhotos(prev => prev.filter((_, i) => i !== idx))} className="absolute top-1.5 right-1.5 p-1.5 bg-rose-600 text-white rounded-lg shadow"><Trash2 size={14}/></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Interactive Floorplan Pinpoint */}
        <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2"><MapPin size={18} className="text-rose-500"/> Penitikan Lokasi pada Denah</h3>
            <select value={floorplanId} onChange={e => { setFloorplanId(e.target.value); setHasPinned(false); }} className={`p-2.5 rounded-xl border-2 text-xs font-bold outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}>
              <option value="">-- Pilih Denah / Layout --</option>
              {availableFloorplans.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>

          <div className="flex-1 min-h-[360px] rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 flex items-center justify-center overflow-hidden relative">
            {selectedFloorplan ? (
              <div onClick={handlePinClick} className="relative cursor-crosshair inline-block max-w-full">
                <img src={selectedFloorplan.image} alt="Floorplan" className="max-h-[460px] w-auto object-contain select-none" />
                {hasPinned && (
                  <div
                    style={{ left: `${pinPos.x}%`, top: `${pinPos.y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-rose-600 border-2 border-white shadow-lg flex items-center justify-center text-white text-[10px] font-black animate-bounce"
                  >
                    !
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs font-bold text-slate-400 text-center px-6">Pilih Proyek, Building, dan Denah untuk menandai titik lokasi defect.</p>
            )}
          </div>
          {hasPinned && <p className="text-xs font-bold text-emerald-600 text-center">Titik koordinat terkunci pada X: {pinPos.x}%, Y: {pinPos.y}%</p>}
        </div>
      </div>

      {/* Action Buttons: Dipindah ke Paling Bawah */}
      <div className="bg-white dark:bg-slate-800 p-5 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col sm:flex-row gap-3">
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => handleSave(false)}
          className={`flex-1 py-4 px-6 ${primaryColor} text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-md transition-all disabled:opacity-60`}
        >
          <Save size={18}/> {isSubmitting ? 'Menyimpan...' : 'Simpan Data'}
        </button>
        <button
          type="button"
          disabled={!isNcrCategory || isSubmitting}
          onClick={() => handleSave(true)}
          className={`flex-1 py-4 px-6 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all ${
            isNcrCategory
              ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-md cursor-pointer'
              : 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'
          }`}
        >
          <Printer size={18}/> Print NCR & Simpan
        </button>
      </div>

      {previewDocData && (
        <DocumentFormPreviewModal data={previewDocData} db={db} onClose={() => setPreviewDocData(null)} />
      )}
    </div>
  );
}

// --- ACTION & PERBAIKAN VIEW ---
function ActionView({ db, setDb, currentUser, darkMode }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedDefect, setSelectedDefect] = useState(null);

  const getLatestAction = (defectId) => {
    const acts = (db.actions || []).filter(a => a.defect_id === defectId);
    return acts.length > 0 ? acts[acts.length - 1] : null;
  };

  const filteredList = (db.defects || []).filter(d => {
    const bldg = (db.buildings || []).find(b => b.id === d.building_id);
    const proj = bldg ? (db.projects || []).find(p => p.id === bldg.project_id) : null;
    const lastAct = getLatestAction(d.id);
    const status = lastAct ? lastAct.status : 'Open';
    const inspectorObj = (db.inspectors || []).find(i => String(i.id) === String(d.inspector_id));

    const matchStatus =
      statusFilter === 'ALL'
        ? true
        : statusFilter === 'NCR'
        ? d.defect_category === 'Hard (NCR)'
        : status === statusFilter;

    const keyword = searchTerm.toLowerCase();
    const matchText = !keyword ||
      (d.defect_code || '').toLowerCase().includes(keyword) ||
      (d.defect_type || '').toLowerCase().includes(keyword) ||
      (bldg?.building_name || '').toLowerCase().includes(keyword) ||
      (proj?.project_name || '').toLowerCase().includes(keyword) ||
      (inspectorObj?.name || '').toLowerCase().includes(keyword);
    return matchStatus && matchText;
  });

  if (selectedDefect) {
    return (
      <ActionDetailView
        defect={selectedDefect}
        db={db}
        setDb={setDb}
        currentUser={currentUser}
        darkMode={darkMode}
        onBack={() => setSelectedDefect(null)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-800 dark:text-white">Action & Perbaikan</h2>
          <p className="text-xs font-medium text-slate-500 mt-1">Pilih baris defect pada tabel untuk memperbarui status perbaikan, foto after, atau mencetak NCR.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input type="text" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Cari ID / temuan / inspector..." className={`w-full pl-10 pr-4 py-2.5 rounded-xl border-2 text-xs font-bold outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`} />
          </div>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={`px-3.5 py-2.5 rounded-xl border-2 text-xs font-bold outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}>
            <option value="ALL">Semua Status</option>
            <option value="Open">Open</option>
            <option value="Proses Perbaikan">Proses Perbaikan</option>
            <option value="Close">Close</option>
            <option value="NCR">NCR</option>
          </select>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-sm">
        <div className="overflow-x-auto rounded-t-xl border border-slate-200 dark:border-slate-700">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#23406E] text-white text-[11px] font-extrabold uppercase tracking-wider">
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center w-12">NO</th>
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center w-24">ID DEFECT</th>
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center w-24">TGL TEMUAN</th>
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center">BANGUNAN</th>
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center">DENAH</th>
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center">DISIPLIN</th>
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center">KATEGORI</th>
                <th className="py-3.5 px-4 border-r border-slate-400/30 text-center">JENIS TEMUAN</th>
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center">NAMA INSPECTOR</th>
                <th className="py-3.5 px-4 border-r border-slate-400/30 text-center">CATATAN AWAL</th>
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center w-20">INFO SLA</th>
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center w-24">TGL SELESAI</th>
                <th className="py-3.5 px-4 border-r border-slate-400/30 text-center">CATATAN ACTION</th>
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center">STATUS AKHIR</th>
                <th className="py-3.5 px-3 text-center">CLOSING BY</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {filteredList.map((d, idx) => {
                const bldg = (db.buildings || []).find(b => b.id === d.building_id);
                const fp = bldg && bldg.floorplans ? bldg.floorplans.find(f => String(f.id) === String(d.floorplan_id)) : null;
                const floorplanName = fp ? fp.name.replace(/\.[^/.]+$/, "") : '-';
                const lastAct = getLatestAction(d.id);
                const status = lastAct ? lastAct.status : 'Open';
                const actionDate = lastAct && lastAct.action_date ? lastAct.action_date : '-';
                const actionNote = lastAct && lastAct.action_note ? lastAct.action_note : '-';
                const sla = calculateSlaStatus(d.defect_date, d.sla_days, actionDate);

                const reporterObj = (db.inspectors || []).find(i => String(i.id) === String(d.inspector_id));
                const reporterName = reporterObj?.name || '-';

                const closerObj = lastAct?.inspector_edit
                  ? (db.inspectors || []).find(i => String(i.id) === String(lastAct.inspector_edit))
                  : null;
                const closingByName = status === 'Close' ? (closerObj?.name || '-') : '-';

                return (
                  <tr
                    key={d.id}
                    onClick={() => setSelectedDefect(d)}
                    title="Klik untuk membuka form Action & Perbaikan"
                    className={`cursor-pointer transition-colors ${
                      d.defect_category === 'Hard (NCR)'
                        ? 'bg-rose-50/40 hover:bg-rose-50 dark:bg-rose-950/20 dark:hover:bg-rose-950/40'
                        : 'bg-white hover:bg-blue-50/70 dark:bg-slate-800 dark:hover:bg-slate-700/60'
                    }`}
                  >
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 text-center font-medium text-slate-600 dark:text-slate-300">
                      {idx + 1}
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 text-center font-bold text-slate-800 dark:text-white whitespace-nowrap">
                      {d.defect_code}
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 text-center font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {d.defect_date}
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 font-semibold text-slate-800 dark:text-slate-200 uppercase">
                      {bldg?.building_name || '-'}
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-300">
                      {floorplanName}
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-300">
                      {d.discipline}
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 font-semibold whitespace-nowrap">
                      <span className={d.defect_category === 'Hard (NCR)' ? 'text-rose-600 font-extrabold' : 'text-slate-700 dark:text-slate-300'}>
                        {d.defect_category}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 border-r border-slate-200 dark:border-slate-700 font-semibold text-slate-800 dark:text-white min-w-[160px]">
                      {d.defect_type}
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {reporterName}
                    </td>
                    <td className="py-3.5 px-4 border-r border-slate-200 dark:border-slate-700 font-medium text-slate-600 dark:text-slate-300 min-w-[140px]">
                      {d.notes && d.notes.trim() !== '' ? d.notes : '-'}
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 text-center font-bold whitespace-nowrap">
                      <span className={sla.isLate ? 'text-rose-600' : 'text-emerald-600'}>{sla.text}</span>
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 text-center font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {actionDate}
                    </td>
                    <td className="py-3.5 px-4 border-r border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-300 min-w-[140px]">
                      {actionNote && actionNote.trim() !== '' ? actionNote : '-'}
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 text-center font-extrabold uppercase whitespace-nowrap">
                      <span className={
                        status === 'Close'
                          ? 'text-emerald-600'
                          : status === 'Proses Perbaikan'
                          ? 'text-amber-500'
                          : 'text-rose-500'
                      }>
                        {status === 'Close' ? 'CLOSE' : status === 'Proses Perbaikan' ? 'PROSES' : 'OPEN'}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-center font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {closingByName}
                    </td>
                  </tr>
                );
              })}
              {filteredList.length === 0 && (
                <tr>
                  <td colSpan={15} className="p-8 text-center text-sm font-bold text-slate-400">
                    Tidak ada data defect yang sesuai filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// --- ACTION DETAIL / UPDATE / DELETE VIEW ---
function ActionDetailView({ defect, db, setDb, currentUser, darkMode, onBack }) {
  const existingActions = (db.actions || []).filter(a => a.defect_id === defect.id);
  const latestAction = existingActions.length > 0 ? existingActions[existingActions.length - 1] : null;

  const initialBuilding = (db.buildings || []).find(b => String(b.id) === String(defect.building_id));
  const [selectedProjectId, setSelectedProjectId] = useState(initialBuilding ? String(initialBuilding.project_id) : '');
  const [buildingId, setBuildingId] = useState(defect.building_id ? String(defect.building_id) : '');
  const [floorplanId, setFloorplanId] = useState(() => {
    if (defect.floorplan_id !== undefined && defect.floorplan_id !== null && defect.floorplan_id !== '') {
      return String(defect.floorplan_id);
    }
    if (initialBuilding?.floorplans?.length === 1) {
      return String(initialBuilding.floorplans[0].id);
    }
    return '';
  });
  const [discipline, setDiscipline] = useState(defect.discipline || 'Struktur');

  const initialDictList = DEFECT_DICTIONARY[defect.discipline || 'Struktur'] || ['Lain-lain'];
  const isKnownDefectType = initialDictList.includes(defect.defect_type);
  const [defectType, setDefectType] = useState(isKnownDefectType ? defect.defect_type : 'Lain-lain');
  const [customDefectType, setCustomDefectType] = useState(isKnownDefectType ? '' : (defect.defect_type || ''));

  const [defectCategory, setDefectCategory] = useState(defect.defect_category || 'Minor');
  const [defectDate, setDefectDate] = useState(defect.defect_date || new Date().toISOString().slice(0, 10));
  const [slaDays, setSlaDays] = useState(defect.sla_days !== undefined && defect.sla_days !== null ? defect.sla_days : 7);
  const [notes, setNotes] = useState(defect.notes || '');
  const [reporterInspectorId, setReporterInspectorId] = useState(defect.inspector_id ? String(defect.inspector_id) : '');

  const rawPinX = defect.pin_x ?? defect.pinX ?? defect.x;
  const rawPinY = defect.pin_y ?? defect.pinY ?? defect.y;
  const parsedPinX = rawPinX !== undefined && rawPinX !== null && rawPinX !== '' ? Number(rawPinX) : null;
  const parsedPinY = rawPinY !== undefined && rawPinY !== null && rawPinY !== '' ? Number(rawPinY) : null;
  const hasExplicitPin = parsedPinX !== null && parsedPinY !== null && !Number.isNaN(parsedPinX) && !Number.isNaN(parsedPinY);

  const [pinPos, setPinPos] = useState({
    x: hasExplicitPin ? parsedPinX : 50,
    y: hasExplicitPin ? parsedPinY : 50
  });
  const [hasPinned, setHasPinned] = useState(hasExplicitPin || Boolean(defect.marked_floorplan_image));
  const [detectedRedDot, setDetectedRedDot] = useState(null);
  const [defectPhotos, setDefectPhotos] = useState((defect.defect_photo || []).slice(0, 2));

  const [status, setStatus] = useState(latestAction ? latestAction.status : 'Open');
  const [actionDate, setActionDate] = useState(latestAction?.action_date && latestAction.action_date !== '-' ? latestAction.action_date : new Date().toISOString().slice(0, 10));
  const [actionNote, setActionNote] = useState(latestAction?.action_note || '');
  const [actionPhotos, setActionPhotos] = useState((latestAction?.action_photo || []).slice(0, 2));
  const [closingInspectorId, setClosingInspectorId] = useState(
    latestAction?.inspector_edit
      ? String(latestAction.inspector_edit)
      : (currentUser?.id ? String(currentUser.id) : '')
  );

  const [isSaving, setIsSaving] = useState(false);
  const [previewDocData, setPreviewDocData] = useState(null);

  const availableBuildings = (db.buildings || []).filter(b => String(b.project_id) === String(selectedProjectId));
  const selectedBuilding = availableBuildings.find(b => String(b.id) === String(buildingId)) || initialBuilding;
  const availableFloorplans = selectedBuilding?.floorplans || [];
  const selectedFloorplan = availableFloorplans.find(f => String(f.id) === String(floorplanId))
    || (!floorplanId && availableFloorplans.length === 1 ? availableFloorplans[0] : null);

  // Sinkronisasi ulang koordinat & denah awal saat defect dipilih untuk diedit/update
  useEffect(() => {
    const bldg = (db.buildings || []).find(b => String(b.id) === String(defect.building_id));
    if (bldg) {
      setSelectedProjectId(prev => prev || String(bldg.project_id));
      setBuildingId(prev => prev || String(bldg.id));
    }

    if (defect.floorplan_id !== undefined && defect.floorplan_id !== null && defect.floorplan_id !== '') {
      setFloorplanId(String(defect.floorplan_id));
    } else if (bldg?.floorplans?.length === 1) {
      setFloorplanId(String(bldg.floorplans[0].id));
    }

    const rx = defect.pin_x ?? defect.pinX ?? defect.x;
    const ry = defect.pin_y ?? defect.pinY ?? defect.y;
    const px = rx !== undefined && rx !== null && rx !== '' ? Number(rx) : null;
    const py = ry !== undefined && ry !== null && ry !== '' ? Number(ry) : null;

    if (px !== null && py !== null && !Number.isNaN(px) && !Number.isNaN(py)) {
      setPinPos({ x: px, y: py });
      setHasPinned(true);
    } else if (defect.marked_floorplan_image) {
      setHasPinned(true);
      // Deteksi titik merah dari marked_floorplan_image (membandingkan dengan gambar denah asli jika tersedia)
      const markedImgEl = new Image();
      markedImgEl.crossOrigin = 'Anonymous';
      markedImgEl.onload = () => {
        try {
          const w = markedImgEl.width;
          const h = markedImgEl.height;
          const canvasM = document.createElement('canvas');
          canvasM.width = w;
          canvasM.height = h;
          const ctxM = canvasM.getContext('2d');
          ctxM.drawImage(markedImgEl, 0, 0);
          const dataM = ctxM.getImageData(0, 0, w, h).data;

          const matchedFp = bldg?.floorplans?.find(f => String(f.id) === String(defect.floorplan_id))
            || (bldg?.floorplans?.length === 1 ? bldg.floorplans[0] : null);

          const computeDot = (dataOrig = null) => {
            let sumX = 0, sumY = 0, count = 0;
            for (let y = 0; y < h; y += 2) {
              for (let x = 0; x < w; x += 2) {
                const idx = (y * w + x) * 4;
                const r = dataM[idx], g = dataM[idx + 1], b = dataM[idx + 2];
                const isRed = r > 180 && g < 85 && b < 85 && (r - g) > 100;
                if (!isRed) continue;
                if (dataOrig) {
                  const or = dataOrig[idx], og = dataOrig[idx + 1], ob = dataOrig[idx + 2];
                  if (Math.abs(r - or) < 40 && Math.abs(g - og) < 40 && Math.abs(b - ob) < 40) continue;
                }
                sumX += x;
                sumY += y;
                count++;
              }
            }
            if (count > 0) {
              const detX = Math.round(((sumX / count) / w) * 1000) / 10;
              const detY = Math.round(((sumY / count) / h) * 1000) / 10;
              setDetectedRedDot({ x: detX, y: detY });
              setPinPos({ x: detX, y: detY });
              setHasPinned(true);
            }
          };

          if (matchedFp?.image) {
            const origImgEl = new Image();
            origImgEl.crossOrigin = 'Anonymous';
            origImgEl.onload = () => {
              try {
                const canvasO = document.createElement('canvas');
                canvasO.width = w;
                canvasO.height = h;
                const ctxO = canvasO.getContext('2d');
                ctxO.drawImage(origImgEl, 0, 0, w, h);
                computeDot(ctxO.getImageData(0, 0, w, h).data);
              } catch {
                computeDot(null);
              }
            };
            origImgEl.onerror = () => computeDot(null);
            origImgEl.src = matchedFp.image;
          } else {
            computeDot(null);
          }
        } catch (err) {
          console.warn('Tidak dapat membaca piksel koordinat denah:', err);
        }
      };
      markedImgEl.src = defect.marked_floorplan_image;
    }
  }, [defect, db.buildings]);

  const handleDisciplineChange = (val) => {
    setDiscipline(val);
    const list = DEFECT_DICTIONARY[val] || ['Lain-lain'];
    setDefectType(list[0]);
  };

  const handlePinClick = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setPinPos({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
    setHasPinned(true);
  };

  const handlePhotoAdd = async (e, target) => {
    const files = Array.from(e.target.files || []);
    const currentList = target === 'defect' ? defectPhotos : actionPhotos;
    if (currentList.length >= 2) {
      alert("Maksimum pengambilan/unggah foto adalah 2 foto.");
      return;
    }
    const remaining = 2 - currentList.length;
    const processed = [];
    for (const f of files.slice(0, remaining)) {
      processed.push(await compressImage(f));
    }
    if (target === 'defect') {
      setDefectPhotos(prev => [...prev, ...processed].slice(0, 2));
    } else {
      setActionPhotos(prev => [...prev, ...processed].slice(0, 2));
    }
  };

  const handleUpdate = async (openNcrPrint = false) => {
    setIsSaving(true);
    try {
      const finalDefectType = defectType === 'Lain-lain' && customDefectType.trim() ? customDefectType.trim() : defectType;
      const markedImg = selectedFloorplan && hasPinned
        ? await generateMarkedImage(selectedFloorplan.image, pinPos.x, pinPos.y, 'red')
        : (selectedFloorplan?.image || defect.marked_floorplan_image || null);

      const defectPatch = {
        building_id: buildingId ? parseInt(buildingId) : defect.building_id,
        floorplan_id: floorplanId || null,
        discipline,
        defect_type: finalDefectType,
        defect_category: defectCategory,
        defect_date: defectDate,
        sla_days: parseInt(slaDays) || 7,
        notes,
        inspector_id: reporterInspectorId ? parseInt(reporterInspectorId) : (defect.inspector_id || currentUser?.id || 1),
        pin_x: hasPinned ? pinPos.x : null,
        pin_y: hasPinned ? pinPos.y : null,
        marked_floorplan_image: markedImg,
        defect_photo: defectPhotos.slice(0, 2)
      };

      const updatedDefectRes = await fetchSupabase(`defects?id=eq.${defect.id}`, 'PATCH', defectPatch);
      const savedDefect = (updatedDefectRes && updatedDefectRes[0]) ? { ...defect, ...defectPatch, ...updatedDefectRes[0] } : { ...defect, ...defectPatch };

      const finalClosingInspectorId = closingInspectorId ? parseInt(closingInspectorId) : (currentUser?.id || 1);

      const actionPayload = {
        defect_id: defect.id,
        status,
        action_date: status === 'Open' ? null : actionDate,
        action_note: actionNote,
        action_photo: actionPhotos.slice(0, 2),
        inspector_edit: finalClosingInspectorId
      };

      let savedAction = null;
      if (latestAction) {
        const res = await fetchSupabase(`actions?id=eq.${latestAction.id}`, 'PATCH', actionPayload);
        savedAction = (res && res[0]) ? res[0] : { ...latestAction, ...actionPayload };
        setDb(prev => ({
          ...prev,
          defects: (prev.defects || []).map(d => d.id === defect.id ? savedDefect : d),
          actions: (prev.actions || []).map(a => a.id === latestAction.id ? savedAction : a)
        }));
      } else {
        const res = await fetchSupabase('actions', 'POST', actionPayload);
        savedAction = (res && res[0]) ? res[0] : { id: Date.now(), ...actionPayload };
        setDb(prev => ({
          ...prev,
          defects: (prev.defects || []).map(d => d.id === defect.id ? savedDefect : d),
          actions: [...(prev.actions || []), savedAction]
        }));
      }

      const mergedPreview = {
        ...defect,
        ...defectPatch,
        current_status: status,
        action_date: actionPayload.action_date,
        action_note: actionNote,
        action_photos: actionPhotos.slice(0, 2),
        inspector_edit: finalClosingInspectorId
      };

      if (openNcrPrint) {
        setPreviewDocData(mergedPreview);
      } else {
        alert("Data defect & perbaikan berhasil diperbarui!");
        onBack();
      }
    } catch (err) {
      alert("Gagal memperbarui data: " + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteDefect = async () => {
    try {
      await fetchSupabase(`actions?defect_id=eq.${defect.id}`, 'DELETE');
      await fetchSupabase(`defects?id=eq.${defect.id}`, 'DELETE');
      setDb(prev => ({
        ...prev,
        defects: (prev.defects || []).filter(d => d.id !== defect.id),
        actions: (prev.actions || []).filter(a => a.defect_id !== defect.id)
      }));
      onBack();
    } catch (err) {
      alert("Gagal menghapus record: " + err.message);
    }
  };

  const isNcr = defectCategory === 'Hard (NCR)';
  const isAdmin = currentUser?.role === 'Admin';

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm flex items-center">
        <h2 className="text-2xl font-black text-[#0F4C81] dark:text-blue-400 tracking-tight">{defect.defect_code}</h2>
      </div>

      {/* BAGIAN 1: DATA DEFECT (LENGKAP SEPERTI INPUT DEFECT BARU) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
          <h3 className="text-base font-black text-slate-800 dark:text-white border-b pb-3 border-slate-100 dark:border-slate-700">1. Data Temuan (Input Defect)</h3>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Nama Inspector</label>
            <select
              value={reporterInspectorId}
              disabled={!isAdmin}
              onChange={e => setReporterInspectorId(e.target.value)}
              className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${
                !isAdmin
                  ? 'opacity-70 cursor-not-allowed bg-slate-100 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  : (darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200')
              }`}
            >
              <option value="">-- Pilih Nama Inspector --</option>
              {(db.inspectors || []).map(ins => (
                <option key={ins.id} value={ins.id}>{ins.name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Proyek *</label>
              <select value={selectedProjectId} onChange={e => { setSelectedProjectId(e.target.value); setBuildingId(''); setFloorplanId(''); }} className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}>
                <option value="">-- Pilih Proyek --</option>
                {(db.projects || []).map(p => <option key={p.id} value={p.id}>{p.project_name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Object / Building *</label>
              <select value={buildingId} onChange={e => { setBuildingId(e.target.value); setFloorplanId(''); }} className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}>
                <option value="">-- Pilih Building --</option>
                {availableBuildings.map(b => <option key={b.id} value={b.id}>{b.building_name}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Disiplin Pekerjaan</label>
              <select value={discipline} onChange={e => handleDisciplineChange(e.target.value)} className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}>
                {Object.keys(DEFECT_DICTIONARY).map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Klasifikasi Temuan</label>
              <select value={defectCategory} onChange={e => setDefectCategory(e.target.value)} className={`w-full p-3 rounded-xl border-2 text-sm font-bold outline-none ${defectCategory === 'Hard (NCR)' ? 'border-rose-500 text-rose-600 bg-rose-50/40' : (darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200')}`}>
                <option value="Minor">Minor</option>
                <option value="Major">Major</option>
                <option value="Hard (NCR)">Hard (NCR)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Detail Temuan / Defect</label>
            <select value={defectType} onChange={e => setDefectType(e.target.value)} className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}>
              {(DEFECT_DICTIONARY[discipline] || ['Lain-lain']).map(item => <option key={item} value={item}>{item}</option>)}
            </select>
            {defectType === 'Lain-lain' && (
              <input type="text" value={customDefectType} onChange={e => setCustomDefectType(e.target.value)} placeholder="Tuliskan detail temuan spesifik..." className={`mt-2 w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`} />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Tanggal Temuan</label>
              <input type="date" value={defectDate} onChange={e => setDefectDate(e.target.value)} className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`} />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Target Close SLA (Hari)</label>
              <input type="number" min="1" value={slaDays} onChange={e => setSlaDays(e.target.value)} className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`} />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Catatan Temuan (Finding Note)</label>
            <textarea rows="3" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Jelaskan kronologi atau detail lokasi temuan..." className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`} />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Bukti Foto Defect ({defectPhotos.length}/2 Maks.)</label>
            {defectPhotos.length < 2 && (
              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl cursor-pointer hover:border-[#0F4C81] transition-colors text-xs font-bold text-slate-600 dark:text-slate-300">
                  <Camera size={18}/> Kamera
                  <input type="file" accept="image/*" capture="environment" onChange={e => handlePhotoAdd(e, 'defect')} onClick={e => { e.target.value = null; }} className="hidden" />
                </label>
                <label className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl cursor-pointer hover:border-[#0F4C81] transition-colors text-xs font-bold text-slate-600 dark:text-slate-300">
                  <UploadCloud size={18}/> Upload File
                  <input type="file" accept="image/*" multiple onChange={e => handlePhotoAdd(e, 'defect')} onClick={e => { e.target.value = null; }} className="hidden" />
                </label>
              </div>
            )}
            {defectPhotos.length > 0 && (
              <div className="grid grid-cols-2 gap-3 mt-3">
                {defectPhotos.map((src, i) => (
                  <div key={i} className="relative h-32 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                    <img src={src} alt="Defect" className="w-full h-full object-cover" />
                    <button type="button" onClick={() => setDefectPhotos(prev => prev.filter((_, idx) => idx !== i))} className="absolute top-1.5 right-1.5 p-1.5 bg-rose-600 text-white rounded-lg shadow"><Trash2 size={14}/></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Interactive Floorplan Pinpoint */}
        <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3 border-slate-100 dark:border-slate-700">
            <h3 className="text-base font-black text-slate-800 dark:text-white flex items-center gap-2"><MapPin size={18} className="text-rose-500"/> Penitikan Lokasi pada Denah</h3>
            <select value={floorplanId} onChange={e => setFloorplanId(e.target.value)} className={`p-2.5 rounded-xl border-2 text-xs font-bold outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}>
              <option value="">-- Pilih Denah / Layout --</option>
              {availableFloorplans.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>

          <div className="flex-1 min-h-[360px] rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 flex items-center justify-center overflow-hidden relative">
            {selectedFloorplan ? (
              <div onClick={handlePinClick} className="relative cursor-crosshair inline-block max-w-full">
                <img src={selectedFloorplan.image} alt="Floorplan" className="max-h-[460px] w-auto object-contain select-none" />
                {hasPinned && (
                  <div
                    style={{ left: `${pinPos.x}%`, top: `${pinPos.y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10 flex flex-col items-center"
                  >
                    <div className="w-7 h-7 rounded-full bg-rose-600 border-2 border-white shadow-lg flex items-center justify-center text-white text-[11px] font-black animate-bounce">
                      !
                    </div>
                    <span className="mt-0.5 px-1.5 py-0.5 rounded bg-slate-900/85 text-white text-[9px] font-bold whitespace-nowrap shadow">
                      {pinPos.x}%, {pinPos.y}%
                    </span>
                  </div>
                )}
              </div>
            ) : defect.marked_floorplan_image ? (
              <div className="relative inline-block max-w-full">
                <img src={defect.marked_floorplan_image} alt="Marked Floorplan" className="max-h-[460px] w-auto object-contain select-none" />
                {(hasExplicitPin || detectedRedDot) && (
                  <div
                    style={{ left: `${pinPos.x}%`, top: `${pinPos.y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10 flex flex-col items-center"
                  >
                    <div className="w-7 h-7 rounded-full bg-rose-600 border-2 border-white shadow-lg flex items-center justify-center text-white text-[11px] font-black">
                      !
                    </div>
                    <span className="mt-0.5 px-1.5 py-0.5 rounded bg-slate-900/85 text-white text-[9px] font-bold whitespace-nowrap shadow">
                      {pinPos.x}%, {pinPos.y}%
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs font-bold text-slate-400 text-center px-6">Pilih Proyek, Building, dan Denah untuk menandai titik lokasi defect.</p>
            )}
          </div>
          {hasPinned && (
            <p className="text-xs font-bold text-emerald-600 text-center">
              {hasExplicitPin || detectedRedDot
                ? `Titik koordinat defect awal pada denah: X = ${pinPos.x}%, Y = ${pinPos.y}%`
                : 'Titik lokasi defect terpasang pada gambar denah tersimpan'}
            </p>
          )}
        </div>
      </div>

      {/* BAGIAN 2: INPUT DATA ACTION / CORRECTION */}
      <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
        <h3 className="text-base font-black text-slate-800 dark:text-white border-b pb-3 border-slate-100 dark:border-slate-700">2. Input Data Action & Perbaikan (Action / Correction)</h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Status Perbaikan</label>
                <select value={status} onChange={e => setStatus(e.target.value)} className={`w-full p-3 rounded-xl border-2 text-sm font-bold outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}>
                  <option value="Open">Open</option>
                  <option value="Proses Perbaikan">Proses Perbaikan</option>
                  <option value="Close">Close</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Tanggal Closing / Update</label>
                <input type="date" value={actionDate} onChange={e => setActionDate(e.target.value)} className={`w-full p-3 rounded-xl border-2 text-sm font-bold outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`} />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Closing Inspector</label>
                <select
                  value={closingInspectorId}
                  disabled={!isAdmin}
                  onChange={e => setClosingInspectorId(e.target.value)}
                  className={`w-full p-3 rounded-xl border-2 text-sm font-bold outline-none ${
                    !isAdmin
                      ? 'opacity-70 cursor-not-allowed bg-slate-100 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      : (darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200')
                  }`}
                >
                  <option value="">-- Pilih Inspector --</option>
                  {(db.inspectors || []).map(ins => (
                    <option key={ins.id} value={ins.id}>{ins.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Catatan Perbaikan (Action Note)</label>
              <textarea rows="3" value={actionNote} onChange={e => setActionNote(e.target.value)} placeholder="Jelaskan tindakan perbaikan yang telah dilakukan..." className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`} />
            </div>
          </div>

          <div className="space-y-3">
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Foto Hasil Perbaikan ({actionPhotos.length}/2 Maks.)</label>
            {actionPhotos.length < 2 && (
              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl cursor-pointer hover:border-[#0F4C81] transition-colors text-xs font-bold text-slate-500 dark:text-slate-300">
                  <Camera size={18}/> Kamera
                  <input type="file" accept="image/*" capture="environment" onChange={e => handlePhotoAdd(e, 'action')} onClick={e => { e.target.value = null; }} className="hidden" />
                </label>
                <label className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl cursor-pointer hover:border-[#0F4C81] transition-colors text-xs font-bold text-slate-500 dark:text-slate-300">
                  <UploadCloud size={18}/> Upload File
                  <input type="file" accept="image/*" multiple onChange={e => handlePhotoAdd(e, 'action')} onClick={e => { e.target.value = null; }} className="hidden" />
                </label>
              </div>
            )}
            {actionPhotos.length > 0 && (
              <div className="grid grid-cols-2 gap-3 mt-2">
                {actionPhotos.map((src, i) => (
                  <div key={i} className="relative h-32 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                    <img src={src} alt="Action" className="w-full h-full object-cover" />
                    <button type="button" onClick={() => setActionPhotos(prev => prev.filter((_, idx) => idx !== i))} className="absolute top-1.5 right-1.5 p-1.5 bg-rose-600 text-white rounded-lg shadow"><Trash2 size={14}/></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-700 grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            disabled={isSaving}
            onClick={handleDeleteDefect}
            className="w-full py-3.5 px-4 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-600 border border-rose-200 dark:border-rose-800 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <Trash2 size={17}/> Hapus Record
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={onBack}
            className="w-full py-3.5 px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-white rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60"
          >
            Kembali
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => handleUpdate(false)}
            className="w-full py-3.5 px-4 bg-[#0F4C81] hover:bg-blue-800 text-white rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md transition-all whitespace-nowrap disabled:opacity-60"
          >
            <Save size={17}/> {isSaving ? 'Menyimpan...' : 'Simpan Data'}
          </button>
          <button
            type="button"
            disabled={!isNcr || isSaving}
            onClick={() => handleUpdate(true)}
            className={`w-full py-3.5 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
              isNcr
                ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-md cursor-pointer'
                : 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Printer size={17}/> Print NCR & Simpan
          </button>
        </div>
      </div>

      {previewDocData && (
        <DocumentFormPreviewModal data={previewDocData} db={db} onClose={() => setPreviewDocData(null)} />
      )}
    </div>
  );
}

// --- REPORT VIEW ---
function ReportView({ db, darkMode }) {
  const [selectedProject, setSelectedProject] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [groupBy, setGroupBy] = useState('id');
  const [attachmentMode, setAttachmentMode] = useState('ringkas');
  const [selectedDocItem, setSelectedDocItem] = useState(null);
  const [isPrintingReport, setIsPrintingReport] = useState(false);

  const enrichedDefects = (db.defects || []).map(d => {
    const bldg = (db.buildings || []).find(b => b.id === d.building_id);
    const proj = bldg ? (db.projects || []).find(p => p.id === bldg.project_id) : null;
    const fp = bldg && bldg.floorplans ? bldg.floorplans.find(f => String(f.id) === String(d.floorplan_id)) : null;
    const acts = (db.actions || []).filter(a => a.defect_id === d.id);
    const lastAct = acts.length > 0 ? acts[acts.length - 1] : null;
    const inspectorObj = (db.inspectors || []).find(i => String(i.id) === String(d.inspector_id));

    return {
      ...d,
      project_id: proj?.id,
      project_name: proj?.project_name || '-',
      building_name: bldg?.building_name || '-',
      floorplan_name: fp ? fp.name.replace(/\.[^/.]+$/, "") : '-',
      floorplan_image: d.marked_floorplan_image || (fp ? fp.image : null),
      inspector_name: inspectorObj?.name || '-',
      current_status: lastAct ? lastAct.status : 'Open',
      action_date: lastAct && lastAct.action_date ? lastAct.action_date : '-',
      action_note: lastAct && lastAct.action_note ? lastAct.action_note : '',
      action_photos: lastAct ? lastAct.action_photo : [],
      inspector_edit: lastAct ? lastAct.inspector_edit : null
    };
  });

  const filteredReport = enrichedDefects
    .filter(item => {
      const matchProj = selectedProject === 'ALL' || String(item.project_id) === String(selectedProject);
      const matchStat = selectedStatus === 'ALL' || item.current_status === selectedStatus;
      return matchProj && matchStat;
    })
    .sort((a, b) => {
      if (groupBy === 'building') return (a.building_name || '').localeCompare(b.building_name || '');
      if (groupBy === 'discipline') return (a.discipline || '').localeCompare(b.discipline || '');
      if (groupBy === 'category') return (a.defect_category || '').localeCompare(b.defect_category || '');
      return String(b.defect_code || '').localeCompare(String(a.defect_code || ''));
    });

  const summary = {
    total: filteredReport.length,
    open: filteredReport.filter(r => r.current_status === 'Open').length,
    inProgress: filteredReport.filter(r => r.current_status === 'Proses Perbaikan').length,
    closed: filteredReport.filter(r => r.current_status === 'Close').length,
  };

  const selectedProjectTitle = selectedProject === 'ALL'
    ? ((db.projects || []).length === 1 ? db.projects[0].project_name : 'SELURUH PROYEK')
    : ((db.projects || []).find(p => String(p.id) === String(selectedProject))?.project_name || 'PROYEK TERPILIH');

  const handleExportCSV = () => {
    const headers = ['No', 'ID Defect', 'Tgl Temuan', 'Bangunan', 'Denah', 'Disiplin', 'Kategori', 'Jenis Temuan', 'Catatan Awal', 'Info SLA', 'Tgl Selesai', 'Catatan Action'];
    const rows = filteredReport.map((r, idx) => {
      const sla = calculateSlaStatus(r.defect_date, r.sla_days, r.action_date);
      return [
        idx + 1,
        r.defect_code,
        r.defect_date,
        r.building_name,
        r.floorplan_name,
        r.discipline,
        r.defect_category,
        r.defect_type,
        r.notes || '-',
        sla.text,
        r.action_date || '-',
        r.action_note || '-'
      ];
    });
    const csvContent = "data:text/csv;charset=utf-8," + [headers, ...rows].map(e => e.map(v => `"${String(v || '').replace(/"/g, '""')}"`).join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Laporan_QC_${selectedProjectTitle.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrintReportPDF = () => {
    setIsPrintingReport(true);
    setTimeout(() => {
      const element = document.getElementById('pqcs-report-pdf-container');
      const opt = {
        margin: [0, 0, 0, 0],
        filename: `Quality_Control_Report_${selectedProjectTitle.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0,10)}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, width: 1122, windowWidth: 1122, x: 0, y: 0, scrollX: 0, scrollY: 0 },
        jsPDF: { unit: 'px', format: [1122, 794], orientation: 'landscape', hotfixes: ['px_scaling'] }
      };
      const execute = (h2p) => h2p().set(opt).from(element).save().then(() => setIsPrintingReport(false));
      if (window.html2pdf) {
        execute(window.html2pdf);
      } else {
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
        script.onload = () => execute(window.html2pdf);
        document.head.appendChild(script);
      }
    }, 400);
  };

  // Pembagian halaman PDF A4 Landscape sesuai lampiran image_a6768c.jpg & image_a6df88.jpg
  const rowsPerPage = attachmentMode === 'foto' ? 6 : 13;
  const reportPages = [];
  if (filteredReport.length === 0) {
    reportPages.push([]);
  } else {
    for (let i = 0; i < filteredReport.length; i += rowsPerPage) {
      reportPages.push(filteredReport.slice(i, i + rowsPerPage));
    }
  }
  const formattedReportDate = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="space-y-4">
      {/* Top Toolbar Card sesuai image_8d8524.png */}
      <div className="bg-white dark:bg-slate-800 px-5 py-4 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-sm flex flex-wrap items-center justify-between gap-4 print:hidden">
        {/* Kiri: Icon + Status Tiket + Pengelompokan (+ Filter Proyek jika > 1 proyek) */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-[#0F4C81] dark:text-blue-400 flex items-center justify-center shrink-0">
            <FileText size={19} />
          </div>

          <div className="flex flex-col">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">STATUS TIKET</span>
            <select
              value={selectedStatus}
              onChange={e => setSelectedStatus(e.target.value)}
              className={`min-w-[155px] px-3 py-2 rounded-xl border text-xs font-bold outline-none cursor-pointer ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-700'}`}
            >
              <option value="ALL">Semua Status</option>
              <option value="Open">Open</option>
              <option value="Proses Perbaikan">Proses Perbaikan</option>
              <option value="Close">Close</option>
            </select>
          </div>

          <div className="hidden sm:block h-9 w-[1px] bg-slate-200 dark:bg-slate-700" />

          <div className="flex flex-col">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">PENGELOMPOKAN</span>
            <select
              value={groupBy}
              onChange={e => setGroupBy(e.target.value)}
              className={`min-w-[175px] px-3 py-2 rounded-xl border text-xs font-bold outline-none cursor-pointer ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-700'}`}
            >
              <option value="id">Berdasarkan ID</option>
              <option value="building">Berdasarkan Bangunan</option>
              <option value="discipline">Berdasarkan Disiplin</option>
              <option value="category">Berdasarkan Kategori</option>
            </select>
          </div>

          {(db.projects || []).length > 1 && (
            <>
              <div className="hidden sm:block h-9 w-[1px] bg-slate-200 dark:bg-slate-700" />
              <div className="flex flex-col">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">PROYEK</span>
                <select
                  value={selectedProject}
                  onChange={e => setSelectedProject(e.target.value)}
                  className={`min-w-[165px] px-3 py-2 rounded-xl border text-xs font-bold outline-none cursor-pointer ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-700'}`}
                >
                  <option value="ALL">Semua Proyek</option>
                  {(db.projects || []).map(p => <option key={p.id} value={p.id}>{p.project_name}</option>)}
                </select>
              </div>
            </>
          )}
        </div>

        {/* Kanan: Lampiran + Download CSV + Print PDF */}
        <div className="flex items-end gap-2.5 ml-auto">
          <div className="flex flex-col">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 text-right mb-1">LAMPIRAN</span>
            <select
              value={attachmentMode}
              onChange={e => setAttachmentMode(e.target.value)}
              className={`min-w-[155px] px-3 py-2 rounded-xl border text-xs font-bold outline-none cursor-pointer ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-700'}`}
            >
              <option value="ringkas">Ringkas (Teks)</option>
              <option value="foto">Lengkap (+ Foto)</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportCSV}
            title="Download CSV"
            className="p-2.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 transition-colors"
          >
            <Download size={16} />
          </button>

          <button
            type="button"
            onClick={handlePrintReportPDF}
            disabled={isPrintingReport}
            className="px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-extrabold uppercase tracking-wider flex items-center gap-2 shadow-sm transition-all disabled:opacity-60"
          >
            <Printer size={15} /> {isPrintingReport ? 'PRINTING...' : 'PRINT PDF'}
          </button>
        </div>
      </div>

      {/* Area Laporan Utama sesuai image_8d8524.png */}
      <div id="pqcs-report-table-printable" className="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-sm space-y-5">
        {/* Header: LAPORAN QC + Nama Proyek (kiri) & DICETAK PADA + Tanggal (kanan) */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-2">
          <div>
            <h2 className="text-xl font-black tracking-[0.08em] text-slate-900 dark:text-white uppercase">
              LAPORAN QC
            </h2>
            <div className="flex items-center gap-1.5 mt-1 text-xs font-extrabold uppercase tracking-wide text-[#0F4C81] dark:text-blue-400">
              <Building size={13} />
              <span>{selectedProjectTitle}</span>
            </div>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">DICETAK PADA</p>
            <p className="text-xs font-extrabold text-slate-800 dark:text-slate-200 mt-0.5">
              {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>
        </div>

        {/* 4 Summary Cards: TOTAL DEFECT, OPEN, PROSES, CLOSE */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: TOTAL DEFECT */}
          <div className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900/40 flex items-center justify-between shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">TOTAL DEFECT</p>
              <p className="text-2xl font-black text-[#1E3A8A] dark:text-blue-400 mt-1">{summary.total}</p>
            </div>
            <div className="w-8 h-8 rounded-lg border border-blue-100 bg-blue-50/70 text-[#2563EB] flex items-center justify-center">
              <FileText size={15} />
            </div>
          </div>

          {/* Card 2: OPEN */}
          <div className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900/40 flex items-center justify-between shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-rose-400 to-rose-600 inline-block shadow-sm" />
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">OPEN</p>
              </div>
              <p className="text-2xl font-black text-rose-500 mt-1">{summary.open}</p>
            </div>
            <div className="w-8 h-8 rounded-lg border border-rose-100 bg-rose-50/70 text-rose-500 flex items-center justify-center">
              <AlertCircle size={15} />
            </div>
          </div>

          {/* Card 3: PROSES */}
          <div className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900/40 flex items-center justify-between shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-amber-300 to-amber-500 inline-block shadow-sm" />
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">PROSES</p>
              </div>
              <p className="text-2xl font-black text-amber-500 mt-1">{summary.inProgress}</p>
            </div>
            <div className="w-8 h-8 rounded-lg border border-amber-100 bg-amber-50/70 text-amber-500 flex items-center justify-center">
              <Clock size={15} />
            </div>
          </div>

          {/* Card 4: CLOSE */}
          <div className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900/40 flex items-center justify-between shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-emerald-300 to-emerald-500 inline-block shadow-sm" />
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">CLOSE</p>
              </div>
              <p className="text-2xl font-black text-emerald-500 mt-1">{summary.closed}</p>
            </div>
            <div className="w-8 h-8 rounded-lg border border-emerald-100 bg-emerald-50/70 text-emerald-500 flex items-center justify-center">
              <CheckCircle size={15} />
            </div>
          </div>
        </div>

        {/* Tabel Laporan dengan Header Navy (#23406E), Sudut Atas Melengkung, dan Garis Grid */}
        <div className="overflow-x-auto rounded-t-xl border border-slate-200 dark:border-slate-700">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#23406E] text-white text-[11px] font-extrabold uppercase tracking-wider">
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center w-12">NO</th>
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center w-24">ID DEFECT</th>
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center w-24">TGL TEMUAN</th>
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center">BANGUNAN</th>
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center">DENAH</th>
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center">DISIPLIN</th>
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center">KATEGORI</th>
                <th className="py-3.5 px-4 border-r border-slate-400/30 text-center">JENIS TEMUAN</th>
                {attachmentMode === 'foto' && (
                  <>
                    <th className="py-3.5 px-3 border-r border-slate-400/30 text-center">DENAH LOKASI</th>
                    <th className="py-3.5 px-3 border-r border-slate-400/30 text-center">BUKTI DEFECT</th>
                  </>
                )}
                <th className="py-3.5 px-4 border-r border-slate-400/30 text-center">CATATAN AWAL</th>
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center w-20">INFO SLA</th>
                <th className="py-3.5 px-3 border-r border-slate-400/30 text-center w-24">TGL SELESAI</th>
                {attachmentMode === 'foto' && (
                  <th className="py-3.5 px-3 border-r border-slate-400/30 text-center">BUKTI SELESAI</th>
                )}
                <th className="py-3.5 px-4 border-r border-slate-400/30 text-center">CATATAN ACTION</th>
                <th className="py-3.5 px-3 text-center">STATUS AKHIR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {filteredReport.map((item, idx) => {
                const sla = calculateSlaStatus(item.defect_date, item.sla_days, item.action_date);
                return (
                  <tr
                    key={item.id}
                    onClick={() => setSelectedDocItem(item)}
                    title="Klik untuk membuka form cetak NCR / Defect"
                    className="hover:bg-blue-50/70 dark:hover:bg-slate-700/60 cursor-pointer transition-colors bg-white dark:bg-slate-800"
                  >
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 text-center font-medium text-slate-600 dark:text-slate-300">
                      {idx + 1}
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 text-center font-bold text-slate-800 dark:text-white whitespace-nowrap">
                      {item.defect_code}
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 text-center font-medium text-slate-700 dark:text-slate-300">
                      {item.defect_date}
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 font-semibold text-slate-800 dark:text-slate-200 uppercase">
                      {item.building_name}
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-300">
                      {item.floorplan_name}
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-300">
                      {item.discipline}
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {item.defect_category}
                    </td>
                    <td className="py-3.5 px-4 border-r border-slate-200 dark:border-slate-700 font-semibold text-slate-800 dark:text-white min-w-[160px]">
                      {item.defect_type}
                    </td>
                    {attachmentMode === 'foto' && (
                      <>
                        <td className="py-3 px-3 border-r border-slate-200 dark:border-slate-700 text-center min-w-[100px]">
                          {item.floorplan_image ? (
                            <img src={item.floorplan_image} alt="Denah Lokasi" className="w-16 h-20 object-contain mx-auto rounded border border-slate-200 bg-white shadow-xs" />
                          ) : (
                            <span className="text-slate-300 font-bold text-[11px]">N/A</span>
                          )}
                        </td>
                        <td className="py-3 px-3 border-r border-slate-200 dark:border-slate-700 text-center min-w-[110px]">
                          {(item.defect_photo || []).length > 0 ? (
                            <div className="flex flex-col items-center gap-1.5">
                              {(item.defect_photo || []).slice(0, 2).map((src, i) => (
                                <img key={i} src={src} alt={`Bukti Defect ${i + 1}`} className="w-20 h-20 object-cover rounded-lg border border-slate-200 shadow-xs" />
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-300 font-bold text-[11px]">N/A</span>
                          )}
                        </td>
                      </>
                    )}
                    <td className="py-3.5 px-4 border-r border-slate-200 dark:border-slate-700 font-medium text-slate-600 dark:text-slate-300 min-w-[140px]">
                      {item.notes && item.notes.trim() !== '' ? item.notes : '-'}
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 text-center font-bold text-emerald-600">
                      {sla.text}
                    </td>
                    <td className="py-3.5 px-3 border-r border-slate-200 dark:border-slate-700 text-center font-medium text-slate-700 dark:text-slate-300">
                      {item.action_date || '-'}
                    </td>
                    {attachmentMode === 'foto' && (
                      <td className="py-3 px-3 border-r border-slate-200 dark:border-slate-700 text-center min-w-[110px]">
                        {(item.action_photos || []).length > 0 ? (
                          <div className="flex flex-col items-center gap-1.5">
                            {(item.action_photos || []).slice(0, 2).map((src, i) => (
                              <img key={i} src={src} alt={`Bukti Selesai ${i + 1}`} className="w-20 h-20 object-cover rounded-lg border border-slate-200 shadow-xs" />
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-300 font-bold text-[11px]">N/A</span>
                        )}
                      </td>
                    )}
                    <td className="py-3.5 px-4 border-r border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-300 min-w-[140px]">
                      {item.action_note && item.action_note.trim() !== '' ? item.action_note : '-'}
                    </td>
                    <td className="py-3.5 px-3 text-center font-extrabold uppercase whitespace-nowrap">
                      <span className={
                        item.current_status === 'Close'
                          ? 'text-emerald-600'
                          : item.current_status === 'Proses Perbaikan'
                          ? 'text-amber-500'
                          : 'text-rose-500'
                      }>
                        {item.current_status === 'Close' ? 'CLOSE' : item.current_status === 'Proses Perbaikan' ? 'PROSES' : 'OPEN'}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {filteredReport.length === 0 && (
                <tr>
                  <td colSpan={attachmentMode === 'foto' ? 16 : 13} className="p-8 text-center text-slate-400 font-bold">
                    Belum ada data laporan untuk ditampilkan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedDocItem && (
        <DocumentFormPreviewModal data={selectedDocItem} db={db} onClose={() => setSelectedDocItem(null)} />
      )}

      {/* Template Khusus Export PDF A4 Landscape sesuai image_a6768c.jpg (Ringkas) & image_a6df88.jpg (Lengkap + Foto) */}
      {isPrintingReport && (
        <div style={{ position: 'fixed', left: '-9999px', top: 0, zIndex: -1 }}>
          <div id="pqcs-report-pdf-container" style={{ width: '1122px', backgroundColor: '#FFFFFF', fontFamily: 'Arial, Helvetica, sans-serif', color: '#0F172A' }}>
            {reportPages.map((pageRows, pageIdx) => (
              <div
                key={pageIdx}
                style={{
                  width: '1122px',
                  height: '794px',
                  padding: '22px 26px 18px 26px',
                  boxSizing: 'border-box',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  backgroundColor: '#FFFFFF',
                  pageBreakAfter: pageIdx < reportPages.length - 1 ? 'always' : 'auto'
                }}
              >
                <div>
                  {/* Header Dokumen: QUALITY CONTROL REPORT */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingBottom: '8px', borderBottom: '1.5px solid #1E293B', marginBottom: '14px' }}>
                    <div>
                      <div style={{ fontSize: '16pt', fontWeight: 900, letterSpacing: '0.06em', color: '#0F172A', textTransform: 'uppercase', lineHeight: 1.1 }}>
                        QUALITY CONTROL REPORT
                      </div>
                      <div style={{ fontSize: '9.5pt', fontWeight: 800, color: '#1E40AF', marginTop: '4px' }}>
                        Project Name: <span style={{ textTransform: 'uppercase' }}>{selectedProjectTitle}</span>
                      </div>
                    </div>
                    <div style={{ fontSize: '8.5pt', fontWeight: 700, color: '#0F172A' }}>
                      Report Date: {formattedReportDate}
                    </div>
                  </div>

                  {/* 4 Summary Cards */}
                  <div style={{ display: 'flex', gap: '12px', marginBottom: '14px' }}>
                    <div style={{ width: '155px', border: '1px solid #64748B', borderRadius: '6px', padding: '7px 12px', textAlign: 'center', backgroundColor: '#FFFFFF' }}>
                      <div style={{ fontSize: '8pt', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>TOTAL DEFECT</div>
                      <div style={{ fontSize: '14pt', fontWeight: 900, color: '#1E3A8A', marginTop: '2px' }}>{summary.total}</div>
                    </div>
                    <div style={{ width: '155px', border: '1px solid #64748B', borderRadius: '6px', padding: '7px 12px', textAlign: 'center', backgroundColor: '#FFFFFF' }}>
                      <div style={{ fontSize: '8pt', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>
                        <span style={{ width: '9px', height: '9px', borderRadius: '50%', backgroundColor: '#EF4444', display: 'inline-block' }} /> OPEN
                      </div>
                      <div style={{ fontSize: '14pt', fontWeight: 900, color: '#EF4444', marginTop: '2px' }}>{summary.open}</div>
                    </div>
                    <div style={{ width: '155px', border: '1px solid #64748B', borderRadius: '6px', padding: '7px 12px', textAlign: 'center', backgroundColor: '#FFFFFF' }}>
                      <div style={{ fontSize: '8pt', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>
                        <span style={{ width: '9px', height: '9px', borderRadius: '50%', backgroundColor: '#F59E0B', display: 'inline-block' }} /> PROSES
                      </div>
                      <div style={{ fontSize: '14pt', fontWeight: 900, color: '#F59E0B', marginTop: '2px' }}>{summary.inProgress}</div>
                    </div>
                    <div style={{ width: '155px', border: '1px solid #64748B', borderRadius: '6px', padding: '7px 12px', textAlign: 'center', backgroundColor: '#FFFFFF' }}>
                      <div style={{ fontSize: '8pt', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>
                        <span style={{ width: '9px', height: '9px', borderRadius: '50%', backgroundColor: '#10B981', display: 'inline-block' }} /> CLOSE
                      </div>
                      <div style={{ fontSize: '14pt', fontWeight: 900, color: '#10B981', marginTop: '2px' }}>{summary.closed}</div>
                    </div>
                  </div>

                  {/* Tabel PDF sesuai mode Lampiran */}
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '7.5pt', border: '1px solid #CBD5E1' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#124578', color: '#FFFFFF', fontWeight: 800, textTransform: 'uppercase', fontSize: '7.5pt' }}>
                        <th style={{ padding: '10px 4px', borderRight: '1px solid #3B6998', textAlign: 'center', width: '28px' }}>NO</th>
                        <th style={{ padding: '10px 5px', borderRight: '1px solid #3B6998', textAlign: 'center', width: '68px' }}>ID DEFECT</th>
                        <th style={{ padding: '10px 5px', borderRight: '1px solid #3B6998', textAlign: 'center', width: '68px' }}>TGL<br/>TEMUAN</th>
                        <th style={{ padding: '10px 5px', borderRight: '1px solid #3B6998', textAlign: 'center', width: '64px' }}>BANGUNAN</th>
                        <th style={{ padding: '10px 5px', borderRight: '1px solid #3B6998', textAlign: 'center', width: '54px' }}>DENAH</th>
                        <th style={{ padding: '10px 5px', borderRight: '1px solid #3B6998', textAlign: 'center', width: '66px' }}>DISIPLIN</th>
                        <th style={{ padding: '10px 5px', borderRight: '1px solid #3B6998', textAlign: 'center', width: '62px' }}>KATEGORI</th>
                        <th style={{ padding: '10px 6px', borderRight: '1px solid #3B6998', textAlign: 'center', width: attachmentMode === 'foto' ? '92px' : '118px' }}>JENIS<br/>TEMUAN</th>
                        {attachmentMode === 'foto' && (
                          <>
                            <th style={{ padding: '10px 5px', borderRight: '1px solid #3B6998', textAlign: 'center', width: '66px' }}>DENAH<br/>LOKASI</th>
                            <th style={{ padding: '10px 5px', borderRight: '1px solid #3B6998', textAlign: 'center', width: '74px' }}>BUKTI<br/>DEFECT</th>
                          </>
                        )}
                        <th style={{ padding: '10px 6px', borderRight: '1px solid #3B6998', textAlign: 'center', width: attachmentMode === 'foto' ? '82px' : '112px' }}>CATATAN<br/>AWAL</th>
                        <th style={{ padding: '10px 5px', borderRight: '1px solid #3B6998', textAlign: 'center', width: '56px' }}>INFO SLA</th>
                        <th style={{ padding: '10px 5px', borderRight: '1px solid #3B6998', textAlign: 'center', width: '68px' }}>TGL SELESAI</th>
                        {attachmentMode === 'foto' && (
                          <th style={{ padding: '10px 5px', borderRight: '1px solid #3B6998', textAlign: 'center', width: '74px' }}>BUKTI<br/>SELESAI</th>
                        )}
                        <th style={{ padding: '10px 6px', borderRight: '1px solid #3B6998', textAlign: 'center', width: attachmentMode === 'foto' ? '78px' : '96px' }}>CATATAN<br/>ACTION</th>
                        {attachmentMode === 'ringkas' && (
                          <th style={{ padding: '10px 5px', borderRight: '1px solid #3B6998', textAlign: 'center', width: '58px' }}>PIC CLOSE</th>
                        )}
                        <th style={{ padding: '10px 5px', textAlign: 'center', width: '66px' }}>STATUS<br/>AKHIR</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageRows.map((item, idx) => {
                        const globalIndex = pageIdx * rowsPerPage + idx + 1;
                        const sla = calculateSlaStatus(item.defect_date, item.sla_days, item.action_date);
                        const closerObj = item.inspector_edit
                          ? (db.inspectors || []).find(i => String(i.id) === String(item.inspector_edit))
                          : null;
                        const picClose = item.current_status === 'Close'
                          ? (closerObj?.initial || closerObj?.name || '-')
                          : '-';

                        const statusLabel = item.current_status === 'Close'
                          ? 'CLOSE'
                          : item.current_status === 'Proses Perbaikan'
                          ? 'PROSES PERBAIKAN'
                          : 'OPEN';

                        const statusColor = item.current_status === 'Close'
                          ? '#10B981'
                          : item.current_status === 'Proses Perbaikan'
                          ? '#F59E0B'
                          : '#EF4444';

                        return (
                          <tr key={item.id} style={{ borderBottom: '1px solid #CBD5E1', backgroundColor: '#FFFFFF', height: attachmentMode === 'foto' ? '82px' : '38px' }}>
                            <td style={{ padding: '5px 4px', borderRight: '1px solid #CBD5E1', textAlign: 'center', color: '#334155' }}>{globalIndex}</td>
                            <td style={{ padding: '5px 5px', borderRight: '1px solid #CBD5E1', textAlign: 'center', fontWeight: 700, color: '#0F172A', whiteSpace: 'nowrap' }}>{item.defect_code}</td>
                            <td style={{ padding: '5px 5px', borderRight: '1px solid #CBD5E1', textAlign: 'center', color: '#334155', whiteSpace: 'nowrap' }}>{item.defect_date}</td>
                            <td style={{ padding: '5px 5px', borderRight: '1px solid #CBD5E1', fontWeight: 600, color: '#0F172A', textTransform: 'uppercase' }}>{item.building_name}</td>
                            <td style={{ padding: '5px 5px', borderRight: '1px solid #CBD5E1', color: '#334155' }}>{item.floorplan_name}</td>
                            <td style={{ padding: '5px 5px', borderRight: '1px solid #CBD5E1', color: '#334155' }}>{item.discipline}</td>
                            <td style={{ padding: '5px 5px', borderRight: '1px solid #CBD5E1', color: '#334155', whiteSpace: 'nowrap' }}>{item.defect_category}</td>
                            <td style={{ padding: '5px 6px', borderRight: '1px solid #CBD5E1', color: '#0F172A', lineHeight: 1.25 }}>{item.defect_type}</td>
                            {attachmentMode === 'foto' && (
                              <>
                                <td style={{ padding: '4px', borderRight: '1px solid #CBD5E1', textAlign: 'center', verticalAlign: 'middle' }}>
                                  {item.floorplan_image ? (
                                    <img src={item.floorplan_image} alt="Denah" style={{ width: '44px', height: '66px', objectFit: 'contain', margin: '0 auto', border: '1px solid #CBD5E1', borderRadius: '2px' }} />
                                  ) : (
                                    <span style={{ color: '#94A3B8', fontWeight: 700 }}>N/A</span>
                                  )}
                                </td>
                                <td style={{ padding: '4px', borderRight: '1px solid #CBD5E1', textAlign: 'center', verticalAlign: 'middle' }}>
                                  {(item.defect_photo || [])[0] ? (
                                    <img src={item.defect_photo[0]} alt="Bukti Defect" style={{ width: '54px', height: '66px', objectFit: 'cover', margin: '0 auto', borderRadius: '4px', border: '1px solid #CBD5E1' }} />
                                  ) : (
                                    <span style={{ color: '#94A3B8', fontWeight: 700 }}>N/A</span>
                                  )}
                                </td>
                              </>
                            )}
                            <td style={{ padding: '5px 6px', borderRight: '1px solid #CBD5E1', color: '#334155', wordBreak: 'break-word', lineHeight: 1.25 }}>
                              {item.notes && item.notes.trim() !== '' ? item.notes : '-'}
                            </td>
                            <td style={{ padding: '5px 5px', borderRight: '1px solid #CBD5E1', textAlign: 'center', fontWeight: 700, color: sla.isLate ? '#EF4444' : '#10B981', whiteSpace: 'nowrap' }}>
                              {sla.text}
                            </td>
                            <td style={{ padding: '5px 5px', borderRight: '1px solid #CBD5E1', textAlign: 'center', color: '#334155', whiteSpace: 'nowrap' }}>
                              {item.action_date || '-'}
                            </td>
                            {attachmentMode === 'foto' && (
                              <td style={{ padding: '4px', borderRight: '1px solid #CBD5E1', textAlign: 'center', verticalAlign: 'middle' }}>
                                {(item.action_photos || [])[0] ? (
                                  <img src={item.action_photos[0]} alt="Bukti Selesai" style={{ width: '54px', height: '66px', objectFit: 'cover', margin: '0 auto', borderRadius: '4px', border: '1px solid #CBD5E1' }} />
                                ) : (
                                  <span style={{ color: '#94A3B8', fontWeight: 700 }}>N/A</span>
                                )}
                              </td>
                            )}
                            <td style={{ padding: '5px 6px', borderRight: '1px solid #CBD5E1', color: '#334155', wordBreak: 'break-word', lineHeight: 1.25 }}>
                              {item.action_note && item.action_note.trim() !== '' ? item.action_note : '-'}
                            </td>
                            {attachmentMode === 'ringkas' && (
                              <td style={{ padding: '5px 5px', borderRight: '1px solid #CBD5E1', textAlign: 'center', fontWeight: 600, color: '#334155' }}>
                                {picClose}
                              </td>
                            )}
                            <td style={{ padding: '5px 5px', textAlign: 'center', fontWeight: 800, color: statusColor, lineHeight: 1.2 }}>
                              {statusLabel}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Footer Halaman */}
                <div style={{ textAlign: 'right', fontSize: '7.5pt', fontWeight: 700, color: '#475569', paddingTop: '6px' }}>
                  Page {pageIdx + 1} of {reportPages.length}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// --- SETTINGS VIEW ---
function SettingsView({ db, setDb, darkMode, currentUser, setCurrentUser }) {
  const [name, setName] = useState('');
  const [initial, setInitial] = useState('');
  const [authority, setAuthority] = useState('User');
  const [password, setPassword] = useState('');
  const [editingUserId, setEditingUserId] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleEditUser = (ins) => {
    setErrorMessage('');
    setEditingUserId(ins.id);
    setName(ins.name || '');
    setInitial(ins.initial || '');
    const validRoles = ['Admin', 'User', 'Guest'];
    setAuthority(validRoles.includes(ins.authority) ? ins.authority : 'User');
    setPassword(ins.password || '');
  };

  const handleCancelEditUser = () => {
    setErrorMessage('');
    setEditingUserId(null);
    setName('');
    setInitial('');
    setAuthority('User');
    setPassword('');
  };

  const handleAddUser = async (e) => {
    e.preventDefault();
    if (!name.trim() || !password.trim()) return;
    setErrorMessage('');
    setIsSaving(true);
    try {
      const payload = {
        name: name.trim(),
        initial: initial.trim() || name.trim().slice(0, 3).toUpperCase(),
        authority,
        password: password.trim()
      };

      if (editingUserId) {
        const res = await fetchSupabase(`inspectors?id=eq.${editingUserId}`, 'PATCH', payload);
        const updatedUser = (res && res[0]) ? res[0] : { id: editingUserId, ...payload };
        setDb(prev => ({
          ...prev,
          inspectors: (prev.inspectors || []).map(i => String(i.id) === String(editingUserId) ? updatedUser : i)
        }));
        if (currentUser && setCurrentUser && String(currentUser.id) === String(editingUserId)) {
          setCurrentUser(prev => ({ ...prev, name: updatedUser.name, role: updatedUser.authority || prev.role }));
        }
        handleCancelEditUser();
      } else {
        const res = await fetchSupabase('inspectors', 'POST', payload);
        if (res && res[0]) {
          setDb(prev => ({ ...prev, inspectors: [...(prev.inspectors || []), res[0]] }));
          setName('');
          setInitial('');
          setPassword('');
        }
      }
    } catch (err) {
      setErrorMessage((editingUserId ? "Gagal memperbarui user: " : "Gagal menambah user: ") + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteUser = async (id) => {
    setErrorMessage('');
    try {
      await fetchSupabase(`inspectors?id=eq.${id}`, 'DELETE');
      setDb(prev => ({ ...prev, inspectors: (prev.inspectors || []).filter(i => i.id !== id) }));
      if (String(editingUserId) === String(id)) {
        handleCancelEditUser();
      }
    } catch (err) {
      setErrorMessage("Gagal menghapus user: " + err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm">
        <h2 className="text-2xl font-black text-slate-800 dark:text-white">Pengaturan Sistem & Manajemen User</h2>
        <p className="text-xs font-medium text-slate-500 mt-1">Kelola akun inspector dan hak akses administrator sistem PQCS.</p>
      </div>

      {errorMessage && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-300 text-xs font-bold">
          {errorMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
              <Users size={18} className="text-[#0F4C81]"/> {editingUserId ? 'Edit Akun User' : 'Tambah Akun User'}
            </h3>
            {editingUserId && (
              <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                Mode Edit
              </span>
            )}
          </div>
          <form onSubmit={handleAddUser} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Nama Lengkap *</label>
              <input type="text" required value={name} onChange={e => setName(e.target.value)} className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Inisial</label>
                <input type="text" value={initial} onChange={e => setInitial(e.target.value)} placeholder="ADM" className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`} />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Role / Hak Akses</label>
                <select value={authority} onChange={e => setAuthority(e.target.value)} className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`}>
                  <option value="Admin">Admin</option>
                  <option value="User">User</option>
                  <option value="Guest">Guest</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Password *</label>
              <input type="text" required value={password} onChange={e => setPassword(e.target.value)} className={`w-full p-3 rounded-xl border-2 text-sm font-medium outline-none ${darkMode ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-200'}`} />
            </div>
            <div className="flex gap-2">
              {editingUserId && (
                <button
                  type="button"
                  onClick={handleCancelEditUser}
                  disabled={isSaving}
                  className="px-4 py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-white rounded-xl font-bold text-sm transition-all"
                >
                  Batal
                </button>
              )}
              <button type="submit" disabled={isSaving} className={`flex-1 py-3 ${editingUserId ? 'bg-amber-600 hover:bg-amber-700' : 'bg-[#0F4C81] hover:bg-blue-800'} text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all`}>
                {editingUserId ? <><Save size={16}/> Update User</> : <><Plus size={16}/> Tambah User</>}
              </button>
            </div>
          </form>
        </div>

        <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm space-y-3">
          <h3 className="text-lg font-black text-slate-800 dark:text-white">Daftar User Terdaftar</h3>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {(db.inspectors || []).map(ins => {
              const isEditingThis = String(editingUserId) === String(ins.id);
              return (
                <div key={ins.id} className={`flex items-center justify-between p-3 rounded-xl border transition-colors ${isEditingThis ? 'bg-amber-50/70 dark:bg-amber-900/20 border-amber-300 dark:border-amber-700' : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700'}`}>
                  <div>
                    <p className="text-sm font-bold text-slate-800 dark:text-white">{ins.name} <span className="text-xs text-slate-400">({ins.initial})</span></p>
                    <p className="text-[11px] font-semibold text-[#0F4C81] dark:text-blue-400">{ins.authority}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => handleEditUser(ins)} title="Edit User" className="p-2 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-900/30 rounded-lg transition-colors">
                      <Edit size={16}/>
                    </button>
                    <button type="button" onClick={() => handleDeleteUser(ins.id)} title="Hapus User" className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded-lg transition-colors">
                      <Trash2 size={16}/>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
