import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { useWebsite, SchoolUpdate } from '@/context/WebsiteContext';
import { 
  BookOpen, 
  ChevronRight, 
  X,
  Phone,
  Mail,
  MapPin,
  Bell,
  Download,
  PlayCircle,
  Calendar,
  Shield,
  Quote,
  Pause,
  Play
} from 'lucide-react';
import { cn } from '@/lib/utils';

export default function LandingPage() {
  const navigate = useNavigate();
  const { settings } = useWebsite();
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedNotice, setSelectedNotice] = useState<SchoolUpdate | null>(null);
  const [tickerPaused, setTickerPaused] = useState(false);

  const notices: SchoolUpdate[] =
    settings.updatesList && settings.updatesList.length > 0
      ? settings.updatesList
      : [
          {
            id: 'default-notice',
            title: `Welcome to ${settings.schoolName || 'Bhogamur Jatiya Vidya Niketon'}`,
            date: 'Notice Board',
            description: 'Check this space regularly for admissions, exam schedules, and holiday announcements.',
            isImportant: false
          }
        ];

  const marqueeItems =
    notices.length >= 3 ? notices : [...notices, ...notices, ...notices].slice(0, Math.max(4, notices.length * 2));

  const principalParagraphs = (
    settings.principalMessageBody ||
    "Dear Parents, Students, and Well-wishers,\n\nIt gives me immense pleasure to welcome you to our distinguished institution. We have consistently strived to create an environment that encourages curiosity, critical thinking, and innovation. We believe that every child is unique and possesses extraordinary potential waiting to be discovered.\n\nOur dedicated faculty focuses on delivering a holistic educational experience. Beyond the rigorous academic curriculum, we emphasize the importance of sports, arts, and moral values."
  )
    .split('\n')
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="min-h-screen bg-[#fafafa] text-slate-800 font-sans selection:bg-blue-500/30">
      {/* Navigation */}
      <nav className="fixed top-2 inset-x-0 z-50 pointer-events-none px-4 sm:px-6">
        <div className="max-w-7xl mx-auto w-full">
          {/* Floating Menu Pill */}
          <div className="pointer-events-auto bg-slate-900/60 backdrop-blur-xl shadow-lg shadow-blue-900/10 border border-slate-700/50 rounded-full px-4 sm:px-6 py-2 flex items-center justify-between gap-4 w-full">
            
            {/* Logo on the Left */}
            <div 
              className="flex items-center gap-3 shrink-0 cursor-pointer pl-1"
              onClick={() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }}
            >
              {settings.logoUrl ? (
                <img src={settings.logoUrl} alt="Logo" className="w-8 h-8 sm:w-10 sm:h-10 object-contain drop-shadow-md" />
              ) : (
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-md border border-white/20">
                  <BookOpen className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
              )}
              <span className="text-white font-bold tracking-tight hidden md:block drop-shadow-md text-sm lg:text-base whitespace-nowrap">
                {settings.schoolName || "Bhogamur Jatiya Vidya Niketon"}
              </span>
            </div>

            {/* Nav Links */}
            <div className="flex items-center gap-2 sm:gap-4 lg:gap-6 overflow-x-auto hide-scrollbar w-full sm:w-auto ml-auto pr-2 sm:pr-0">
              <button onClick={() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="text-xs sm:text-sm font-semibold text-white drop-shadow-md hover:text-blue-200 transition-colors whitespace-nowrap px-2 py-1">
                Home
              </button>
              <button onClick={() => navigate('/gallery')} className="text-xs sm:text-sm font-semibold text-white drop-shadow-md hover:text-blue-200 transition-colors whitespace-nowrap px-2 py-1">
                Gallery
              </button>
              <button onClick={() => navigate('/result')} className="text-xs sm:text-sm font-semibold text-white drop-shadow-md hover:text-blue-200 transition-colors whitespace-nowrap px-2 py-1">
                Check Result
              </button>
              <button onClick={() => navigate('/our-staff')} className="text-xs sm:text-sm font-semibold text-white drop-shadow-md hover:text-blue-200 transition-colors whitespace-nowrap px-2 py-1">
                Our Staff
              </button>
              <button onClick={() => navigate('/online-admission')} className="text-xs sm:text-sm font-semibold text-white drop-shadow-md hover:text-blue-200 transition-colors whitespace-nowrap px-2 py-1">
                Online Admission
              </button>
              <button onClick={() => navigate('/contact')} className="text-xs sm:text-sm font-semibold text-white drop-shadow-md hover:text-blue-200 transition-colors whitespace-nowrap px-2 py-1">
                Contact
              </button>
              <button onClick={() => navigate('/login?role=admin')} className="text-xs sm:text-sm font-semibold bg-white/20 hover:bg-white/30 text-white rounded-full px-3 py-1 transition-colors whitespace-nowrap flex items-center gap-1.5 border border-white/30 ml-2">
                <Shield className="w-3.5 h-3.5" />
                Admin
              </button>
              {/* Spacer to ensure last item is fully visible when scrolled */}
              <div className="w-1 sm:w-2 shrink-0"></div>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="pt-24 pb-12 md:pb-16 px-1.5 sm:px-4 bg-slate-900 text-white relative z-40 flex flex-col justify-center min-h-[45vh] lg:min-h-[50vh]">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-blue-500 to-transparent opacity-80" />
          
          {/* Animated Glow Blobs - Intense */}
          <motion.div 
            animate={{ 
              scale: [1, 1.25, 1],
              opacity: [0.4, 0.8, 0.4]
            }}
            transition={{
              duration: 8,
              repeat: Infinity,
              ease: "easeInOut"
            }}
            className="absolute -top-40 -right-20 w-[500px] h-[500px] bg-blue-500/50 rounded-full blur-[80px] pointer-events-none mix-blend-screen" 
          />
          <motion.div 
            animate={{ 
              scale: [1, 1.4, 1],
              opacity: [0.3, 0.7, 0.3]
            }}
            transition={{
              duration: 10,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 1
            }}
            className="absolute bottom-[-10%] left-[-10%] w-[600px] h-[600px] bg-indigo-500/40 rounded-full blur-[90px] pointer-events-none mix-blend-screen" 
          />
          <motion.div 
            animate={{ 
              scale: [1, 1.3, 1],
              opacity: [0.3, 0.6, 0.3]
            }}
            transition={{
              duration: 9,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 2
            }}
            className="absolute top-[20%] left-[30%] w-[450px] h-[450px] bg-purple-500/40 rounded-full blur-[80px] pointer-events-none mix-blend-screen" 
          />
          
          {settings.heroOverlayImageUrl && (
            <>
              <div className="absolute inset-0 bg-cover bg-center bg-no-repeat opacity-30 object-cover mix-blend-overlay" style={{ backgroundImage: `url(${settings.heroOverlayImageUrl})` }}></div>
              <div className="absolute inset-0 bg-gradient-to-b from-slate-900/50 via-slate-900/80 to-slate-900 pointer-events-none"></div>
            </>
          )}
        </div>
        
        <div className="max-w-7xl mx-auto relative z-10 w-full mt-4 lg:mt-6 flex flex-col lg:flex-row items-center justify-between gap-6 lg:gap-10 px-0 sm:px-6">
          
          {/* Left Side: Hero Content (No background behind Assamese title) */}
          <motion.div 
            initial={{ opacity: 0, x: -25 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6 }}
            className="w-full lg:w-[66%] flex flex-col items-center lg:items-start text-center lg:text-left relative z-50"
          >
            <h1 
              className="text-[clamp(1.6rem,7.8vw,2.85rem)] sm:text-3xl md:text-4xl lg:text-[2.25rem] xl:text-[2.75rem] font-tiro font-bold tracking-tighter sm:tracking-tight leading-[1.3] whitespace-nowrap bg-gradient-to-r from-amber-300 via-white to-cyan-300 bg-clip-text text-transparent py-2 antialiased select-none"
            >
              {settings.heroHeadline}
            </h1>
            
            <p className="text-slate-200 text-sm sm:text-base md:text-xl font-tiro font-bold mt-3 lg:mt-4 max-w-2xl mx-auto lg:mx-0 leading-relaxed border-l-4 border-green-500 pl-4 py-1.5 bg-gradient-to-r from-green-500/10 to-transparent text-left">
               {settings.aboutText || "য’ত সপোনৰ আৰম্ভণি হয় আৰু ভৱিষ্যত উজলি উঠে।"}
            </p>
            
            {/* Call to Action Buttons */}
            <div className="flex flex-row flex-wrap items-center justify-center lg:justify-start gap-3 mt-6 lg:mt-8 w-full">
              <button 
                onClick={() => navigate('/courses')}
                className="flex items-center justify-center gap-2 bg-white text-slate-900 font-bold text-sm sm:text-base px-6 py-3 rounded-full shadow-lg hover:shadow-xl transition-all duration-300 hover:-translate-y-0.5 active:scale-95 whitespace-nowrap"
              >
                Our Courses 
                <BookOpen className="w-4.5 h-4.5" />
              </button>
              <button 
                onClick={() => navigate('/prospectus')}
                className="flex items-center justify-center gap-2 bg-white/10 backdrop-blur-md hover:bg-white/20 border border-white/20 text-white font-bold text-sm sm:text-base px-6 py-3 rounded-full transition-all duration-300 shadow-md hover:shadow-lg hover:-translate-y-0.5 active:scale-95 whitespace-nowrap"
              >
                <Download className="w-4.5 h-4.5" />
                Prospectus
              </button>
              <button 
                onClick={() => navigate('/video')}
                className="flex items-center justify-center gap-2 bg-white/10 backdrop-blur-md hover:bg-white/20 border border-white/20 text-white font-bold text-sm sm:text-base px-6 py-3 rounded-full transition-all duration-300 shadow-md hover:shadow-lg hover:-translate-y-0.5 active:scale-95 whitespace-nowrap"
              >
                <PlayCircle className="w-4.5 h-4.5" />
                Watch Tour
              </button>
            </div>
          </motion.div>

          {/* Right Side: Big School Logo */}
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.15 }}
            className="w-full lg:w-[34%] flex items-center justify-center relative z-30"
          >
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.schoolName || 'School Logo'}
                className="w-52 h-52 sm:w-64 sm:h-64 lg:w-72 lg:h-72 xl:w-80 xl:h-80 object-contain drop-shadow-[0_20px_40px_rgba(59,130,246,0.3)]"
              />
            ) : (
              <div className="w-48 h-48 sm:w-60 sm:h-60 lg:w-72 lg:h-72 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-2xl border border-white/20">
                <BookOpen className="w-24 h-24 sm:w-28 sm:h-28" />
              </div>
            )}
          </motion.div>
        </div>
      </section>

      {/* Futuristic Right-to-Left Scrolling Notice Board */}
      <section
        id="updates"
        aria-label="Notice Board"
        className="relative bg-slate-950 text-white border-y border-cyan-500/30 overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_15%_50%,rgba(14,165,233,0.16),transparent_45%),radial-gradient(circle_at_85%_50%,rgba(99,102,241,0.16),transparent_45%)] pointer-events-none"
        />
        <div className="max-w-7xl mx-auto px-3 sm:px-6 relative z-10 flex items-center gap-3 sm:gap-5 h-16 sm:h-[72px]">
          {/* Left Anchor Label */}
          <div className="flex items-center gap-2.5 shrink-0 pr-3 sm:pr-5 border-r border-slate-800">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-sm shadow-cyan-500/25">
              <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <span className="text-sm sm:text-base md:text-lg font-extrabold tracking-tight text-white whitespace-nowrap">
              Notice Board
            </span>
          </div>

          {/* Smooth Right-to-Left Marquee Track */}
          <div className="relative flex-1 overflow-hidden marquee-track">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-6 sm:w-12 bg-gradient-to-r from-slate-950 to-transparent z-10"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-6 sm:w-12 bg-gradient-to-l from-slate-950 to-transparent z-10"
            />

            <div className={cn("animate-marquee-rtl items-center", tickerPaused && "is-paused")}>
              {[...marqueeItems, ...marqueeItems].map((update, idx) => (
                <button
                  key={`${update.id}-${idx}`}
                  type="button"
                  onClick={() => setSelectedNotice(update)}
                  className="group inline-flex items-center gap-3 px-5 sm:px-7 py-2 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-xl transition-colors hover:bg-white/5"
                >
                  <span
                    className={cn(
                      "text-xs sm:text-sm md:text-base font-mono tabular-nums font-bold",
                      update.isImportant ? "text-amber-300" : "text-cyan-300"
                    )}
                  >
                    {update.date || 'Notice'}
                  </span>
                  <span className="text-slate-600 text-base" aria-hidden="true">·</span>
                  <span className="text-sm sm:text-base md:text-lg font-bold text-white group-hover:text-cyan-300 transition-colors">
                    {update.title}
                  </span>
                  {update.description && (
                    <>
                      <span className="hidden sm:inline text-slate-600 text-base" aria-hidden="true">—</span>
                      <span className="hidden sm:inline text-xs sm:text-sm md:text-base font-medium text-slate-300 max-w-[260px] md:max-w-[380px] truncate">
                        {update.description}
                      </span>
                    </>
                  )}
                  <span className="ml-4 sm:ml-6 text-slate-700 text-lg" aria-hidden="true">/</span>
                </button>
              ))}
            </div>
          </div>

          {/* Pause / Play Control */}
          <button
            type="button"
            onClick={() => setTickerPaused((prev) => !prev)}
            aria-label={tickerPaused ? 'Resume notice scrolling' : 'Pause notice scrolling'}
            title={tickerPaused ? 'Resume' : 'Pause'}
            className="shrink-0 w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-slate-800 bg-slate-900/90 hover:bg-slate-800 text-slate-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            {tickerPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
        </div>
      </section>

      {/* Economical & Well-Designed Principal's Message Section */}
      <section id="principal-message" className="py-10 sm:py-14 bg-[#fafafa] border-b border-slate-200/70">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
              {/* Left Column: Principal Portrait & Attribution */}
              <div className="lg:col-span-4 bg-slate-900 text-white p-6 sm:p-7 flex flex-row lg:flex-col items-center lg:items-start justify-between lg:justify-center gap-4 relative overflow-hidden">
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(59,130,246,0.22),transparent_55%)] pointer-events-none"
                />

                <div className="relative z-10 w-24 h-28 sm:w-28 sm:h-32 lg:w-full lg:h-auto lg:aspect-[4/3] rounded-2xl overflow-hidden bg-slate-800/70 border border-white/10 shrink-0">
                  {settings.principalImageUrl ? (
                    <img
                      src={settings.principalImageUrl}
                      alt={
                        !settings.principalName || settings.principalName.trim().toLowerCase() === 'dr. s. k. sharma'
                          ? 'Mubarak Hussain'
                          : settings.principalName
                      }
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  ) : null}
                </div>

                <div className="relative z-10 flex-1 min-w-0 lg:w-full lg:pt-1">
                  <p className="text-xs font-medium text-blue-300">
                    {!settings.principalTitle || settings.principalTitle.trim().toLowerCase() === 'principal'
                      ? 'Director'
                      : settings.principalTitle}
                  </p>
                  <h3 className="text-lg sm:text-xl font-tiro font-bold text-white leading-snug mt-0.5 truncate">
                    {!settings.principalName || settings.principalName.trim().toLowerCase() === 'dr. s. k. sharma'
                      ? 'Mubarak Hussain'
                      : settings.principalName}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 line-clamp-1">
                    {settings.schoolName || 'Bhogamur Jatiya Vidya Niketon'}
                  </p>

                  {settings.principalSignatureUrl && (
                    <div className="mt-3 pt-3 border-t border-white/10">
                      <img
                        src={settings.principalSignatureUrl}
                        alt="Director Signature"
                        referrerPolicy="no-referrer"
                        className="h-9 object-contain brightness-0 invert opacity-85"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Editorial Message Content */}
              <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-blue-700 tracking-wide">
                      Director&apos;s Message
                    </span>
                    <Quote className="w-6 h-6 text-slate-200 shrink-0" aria-hidden="true" />
                  </div>

                  <h2 className="text-2xl sm:text-3xl font-tiro font-bold text-slate-900 leading-tight text-balance">
                    {!settings.principalMessageTitle ||
                    settings.principalMessageTitle.trim().toLowerCase() === "from the principal's desk"
                      ? "From the Director's Desk"
                      : settings.principalMessageTitle}
                  </h2>

                  <blockquote className="text-base sm:text-lg font-tiro italic text-slate-800 leading-relaxed border-y border-slate-100 py-3">
                    &ldquo;{settings.principalMessageQuote || "Education is not just about academic excellence, but about nurturing character, creativity, and compassion in every child."}&rdquo;
                  </blockquote>

                  <div className="space-y-2.5 text-sm sm:text-[15px] text-slate-600 leading-relaxed">
                    {principalParagraphs.slice(0, 2).map((paragraph, idx) => (
                      <p key={idx} className={idx === 1 ? 'line-clamp-3' : undefined}>
                        {paragraph}
                      </p>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>Excellence</span>
                    <span aria-hidden="true">·</span>
                    <span>Character</span>
                    <span aria-hidden="true">·</span>
                    <span>Holistic Growth</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate('/principal-message')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Read Full Message</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Gallery Section */}
      {settings.galleryImages && settings.galleryImages.length > 0 && (
        <section className="py-24 bg-white relative">
          <div className="max-w-[1400px] mx-auto px-4 md:px-8">
            <div className="text-center max-w-2xl mx-auto mb-16">
              <h2 className="text-sm font-bold text-blue-600 uppercase tracking-widest mb-2">{settings.galleryTitle || 'Campus Life'}</h2>
              <h3 className="text-3xl lg:text-4xl font-bold text-slate-900 mb-4 tracking-tight">{settings.gallerySubtitle || 'A glimpse into our vibrant school'}</h3>
              <p className="text-lg text-slate-500 font-medium">{settings.galleryDescription || 'Explore the world-class facilities and joyful moments at our campus.'}</p>
            </div>
            
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {settings.galleryImages.map((img, i) => (
                 <motion.div 
                   key={i}
                   initial={{ opacity: 0, y: 20 }}
                   whileInView={{ opacity: 1, y: 0 }}
                   viewport={{ once: true }}
                   transition={{ delay: i * 0.1 }}
                   className={cn(
                     "group relative bg-white rounded-[1.5rem] overflow-hidden shadow-xl shadow-slate-200/50 hover:shadow-2xl hover:-translate-y-2 transition-all duration-300 border border-slate-100 cursor-pointer p-[3px]",
                     i === 0 ? "md:col-span-2 md:row-span-2 aspect-square" : "aspect-square"
                   )}
                 >
                    {/* Neon Spinners visible on hover in a subtle way */}
                    <div className="absolute inset-[-100%] bg-[conic-gradient(from_0deg,transparent_0_340deg,#0ea5e9_360deg)] animate-[spin_3s_linear_infinite] opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                    <div className="absolute inset-[-100%] bg-[conic-gradient(from_180deg,transparent_0_340deg,#e879f9_360deg)] animate-[spin_3s_linear_infinite] opacity-0 group-hover:opacity-100 transition-opacity duration-500" />

                    <div className="relative h-full w-full rounded-[calc(1.5rem-3px)] overflow-hidden bg-slate-900 flex items-center justify-center isolate">
                      <img src={img} alt={`Gallery ${i}`} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 ease-out" />
                      <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center duration-300">
                        <span className="text-white text-xs font-bold uppercase tracking-widest border border-white/30 backdrop-blur-sm px-3 py-1 rounded-full">View</span>
                      </div>
                    </div>
                 </motion.div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Footer */}
      <footer className="bg-slate-950 pt-20 pb-10 text-slate-400">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12 mb-16">
            <div>
              <div className="flex items-center gap-3 mb-6">
                {settings.logoUrl ? (
                   <img src={settings.logoUrl} alt={settings.schoolName} className="h-8 object-contain brightness-0 invert" />
                ) : (
                   <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white">
                     <BookOpen className="w-5 h-5" />
                   </div>
                )}
                <span className="text-sm xl:text-[15px] font-bold text-white tracking-tight whitespace-nowrap">{settings.schoolName}</span>
              </div>
              <p className="text-sm mb-6 max-w-xs font-tiro text-slate-300 italic">{settings.aboutText}</p>
              <div className="flex gap-4">
                <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-blue-600 transition-colors cursor-pointer" />
                <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-blue-600 transition-colors cursor-pointer" />
                <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-blue-600 transition-colors cursor-pointer" />
              </div>
            </div>
            
            <div>
              <h4 className="text-white font-bold mb-6">Product</h4>
              <ul className="space-y-3 text-sm">
                <li><button onClick={() => navigate('/gallery')} className="hover:text-white transition-colors text-left">Gallery</button></li>
                <li><a href="#" className="hover:text-white transition-colors">Pricing</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Case Studies</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Integrations</a></li>
              </ul>
            </div>

            <div>
              <h4 className="text-white font-bold mb-6">Support</h4>
              <ul className="space-y-3 text-sm">
                <li><a href="#" className="hover:text-white transition-colors">Documentation</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Help Center</a></li>
                <li><a href="#" className="hover:text-white transition-colors">API Reference</a></li>
                <li><button onClick={() => navigate('/contact')} className="hover:text-white transition-colors text-left">Contact Us</button></li>
              </ul>
            </div>

            <div>
              <h4 className="text-white font-bold mb-6">Connect</h4>
              <ul className="space-y-4 text-sm">
                <li className="flex items-start gap-3">
                   <MapPin className="w-5 h-5 text-blue-500 shrink-0" />
                   <span>{settings.address}</span>
                </li>
                <li className="flex items-center gap-3">
                   <Phone className="w-5 h-5 text-blue-500 shrink-0" />
                   <span>{settings.phone}</span>
                </li>
                <li className="flex items-center gap-3">
                   <Mail className="w-5 h-5 text-blue-500 shrink-0" />
                   <span>{settings.email}</span>
                </li>
              </ul>
            </div>
          </div>
          
          <div className="pt-8 border-t border-white/10 flex flex-col md:flex-row justify-between items-center gap-4 text-sm">
            <p>&copy; 2026 {settings.schoolName} Systems Inc. All rights reserved.</p>
            <div className="flex gap-6">
              <a href="#" className="hover:text-white transition-colors">Terms</a>
              <a href="#" className="hover:text-white transition-colors">Privacy Policy</a>
            </div>
          </div>
        </div>
      </footer>

      {/* Full Image Modal */}
      <AnimatePresence>
        {selectedImage && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/90 backdrop-blur-sm"
            onClick={() => setSelectedImage(null)}
          >
            <button 
              className="absolute top-6 right-6 p-2 bg-white/10 hover:bg-white/20 text-white rounded-full transition-colors"
              onClick={() => setSelectedImage(null)}
            >
              <X className="w-6 h-6" />
            </button>
            <motion.img 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              src={selectedImage} 
              alt="Full view" 
              className="max-w-full max-h-[90vh] rounded-2xl shadow-2xl object-contain border border-white/10"
              onClick={(e) => e.stopPropagation()}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Notice Detail Modal */}
      <AnimatePresence>
        {selectedNotice && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-xs"
            onClick={() => setSelectedNotice(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {selectedNotice.imageUrl && (
                <div className="aspect-video w-full overflow-hidden bg-slate-100">
                  <img
                    src={selectedNotice.imageUrl}
                    alt={selectedNotice.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="p-6 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                    <Calendar className="w-3.5 h-3.5 text-blue-600" />
                    <span className="tabular-nums">{selectedNotice.date}</span>
                    {selectedNotice.isImportant && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-amber-700">Important Notice</span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedNotice(null)}
                    aria-label="Close notice details"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <h3 className="text-xl font-tiro font-bold text-slate-900 leading-snug">
                  {selectedNotice.title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                  {selectedNotice.description}
                </p>

                <div className="pt-3 border-t border-slate-100 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setSelectedNotice(null)}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
