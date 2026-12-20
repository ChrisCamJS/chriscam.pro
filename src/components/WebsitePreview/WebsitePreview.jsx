// src/components/WebsitePreview/WebsitePreview.jsx
import { useState } from 'react';
import { Monitor, Smartphone, Mail, Phone, Globe, Sparkles, CheckCircle2 } from 'lucide-react';

const FONT_MAP = {
  modern: { fontFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif' },
  editorial: { fontFamily: 'Georgia, Cambria, "Times New Roman", serif' },
  tech: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' },
};

export default function WebsitePreview({ profile }) {
  const [viewport, setViewport] = useState('desktop'); // 'desktop' | 'mobile'

  const brandName = profile.business_name || 'Your Business Name';
  const tagline = profile.tagline || 'A clear, compelling headline that explains what you do best.';
  const description =
    profile.description ||
    'Describe your products, services, or story here. As you update your branding profile, this live website preview adapts automatically.';
  const ctaText = profile.cta_text || 'Get Started';
  const primary = profile.primary_color || '#2563eb';
  const secondary = profile.secondary_color || '#0f172a';
  const accent = profile.accent_color || '#f59e0b';
  const bg = profile.background_color || '#f8fafc';
  const text = profile.text_color || '#0f172a';
  const fontStyle = FONT_MAP[profile.font_pairing] || FONT_MAP.modern;
  const isBold = profile.layout_style === 'bold';
  const isMinimal = profile.layout_style === 'minimal';

  const features = (profile.features_list || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const displayFeatures =
    features.length > 0
      ? features.slice(0, 3)
      : ['Fast, Mobile-Ready Design', 'Tailored Brand Identity', 'Built for Conversions'];

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-surface border border-border rounded-xl px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-text-main">
          <Sparkles className="w-4 h-4 text-primary" />
          Live Prototype Preview
          {profile.status === 'submitted' && (
            <span className="ml-2 px-2.5 py-0.5 text-xs rounded-full bg-green-100 text-green-700 font-semibold">
              Submitted
            </span>
          )}
        </div>
        <div className="inline-flex rounded-lg border border-border p-1 bg-body">
          <button
            type="button"
            onClick={() => setViewport('desktop')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              viewport === 'desktop' ? 'bg-surface text-primary shadow-xs' : 'text-text-muted hover:text-text-main'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            Desktop
          </button>
          <button
            type="button"
            onClick={() => setViewport('mobile')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              viewport === 'mobile' ? 'bg-surface text-primary shadow-xs' : 'text-text-muted hover:text-text-main'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            Mobile
          </button>
        </div>
      </div>

      {/* Browser frame */}
      <div className="flex justify-center bg-slate-200/70 rounded-2xl p-3 sm:p-6 border border-border overflow-hidden">
        <div
          className={`rounded-xl shadow-2xl overflow-hidden border border-slate-300 transition-all duration-300 ${
            viewport === 'mobile' ? 'w-full max-w-[375px]' : 'w-full'
          }`}
          style={{ backgroundColor: bg, color: text, ...fontStyle }}
        >
          {/* Fake browser chrome */}
          <div className="bg-slate-800 text-slate-300 px-3 py-2 flex items-center gap-2 text-xs">
            <div className="flex gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-green-400" />
            </div>
            <div className="flex-1 bg-slate-700/80 rounded px-2.5 py-0.5 truncate text-center text-[11px]">
              {profile.website_url || `https://${brandName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'yourbrand'}.com`}
            </div>
          </div>

          {/* Navbar */}
          <header
            className="px-5 py-4 flex items-center justify-between border-b"
            style={{
              backgroundColor: isBold ? secondary : '#ffffff',
              color: isBold ? '#ffffff' : text,
              borderColor: isBold ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)',
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {profile.logo_url ? (
                <img
                  src={profile.logo_url}
                  alt={brandName}
                  className="h-8 w-8 rounded-lg object-contain bg-white/90 p-0.5"
                />
              ) : (
                <div
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-white font-bold text-sm shrink-0"
                  style={{ backgroundColor: primary }}
                >
                  {brandName.charAt(0).toUpperCase()}
                </div>
              )}
              <span className="font-bold truncate">{brandName}</span>
            </div>
            <div className={`items-center gap-4 text-xs font-medium ${viewport === 'mobile' ? 'hidden' : 'flex'}`}>
              <span className="opacity-80">About</span>
              <span className="opacity-80">Services</span>
              <span
                className="px-3 py-1.5 rounded-md font-bold text-white"
                style={{ backgroundColor: accent }}
              >
                {ctaText}
              </span>
            </div>
          </header>

          {/* Hero */}
          <div
            className={`px-6 ${isMinimal ? 'py-10' : 'py-12'} ${
              viewport === 'mobile' ? 'grid grid-cols-1 gap-6' : 'grid grid-cols-12 gap-8 items-center'
            }`}
            style={
              isBold
                ? { background: `linear-gradient(135deg, ${secondary} 0%, ${primary} 100%)`, color: '#ffffff' }
                : {}
            }
          >
            <div className={viewport === 'mobile' ? '' : profile.hero_image_url ? 'col-span-7' : 'col-span-12 text-center max-w-2xl mx-auto'}>
              {profile.industry && (
                <span
                  className="inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full mb-3"
                  style={{
                    backgroundColor: isBold ? 'rgba(255,255,255,0.2)' : `${accent}22`,
                    color: isBold ? '#ffffff' : accent,
                  }}
                >
                  {profile.industry}
                </span>
              )}
              <h2 className={`${viewport === 'mobile' ? 'text-2xl' : 'text-3xl sm:text-4xl'} font-extrabold leading-tight mb-3`}>
                {tagline}
              </h2>
              <p className="text-sm opacity-80 leading-relaxed mb-6">{description}</p>
              <div className={`flex flex-wrap gap-3 ${!profile.hero_image_url && viewport !== 'mobile' ? 'justify-center' : ''}`}>
                <span
                  className="inline-flex items-center px-5 py-2.5 rounded-lg text-sm font-bold text-white shadow"
                  style={{ backgroundColor: isBold ? accent : primary }}
                >
                  {ctaText}
                </span>
                <span
                  className="inline-flex items-center px-5 py-2.5 rounded-lg text-sm font-semibold border"
                  style={{
                    borderColor: isBold ? 'rgba(255,255,255,0.4)' : primary,
                    color: isBold ? '#ffffff' : primary,
                  }}
                >
                  Learn More
                </span>
              </div>
            </div>

            {profile.hero_image_url && (
              <div className={viewport === 'mobile' ? '' : 'col-span-5'}>
                <img
                  src={profile.hero_image_url}
                  alt={`${brandName} hero`}
                  className="w-full h-48 sm:h-56 object-cover rounded-xl shadow-lg border border-white/20"
                />
              </div>
            )}
          </div>

          {/* Highlights / Features */}
          <div className="px-6 py-8 border-t" style={{ borderColor: 'rgba(15,23,42,0.08)', backgroundColor: '#ffffff' }}>
            <div className={`grid gap-4 ${viewport === 'mobile' ? 'grid-cols-1' : 'grid-cols-3'}`}>
              {displayFeatures.map((feat, i) => (
                <div
                  key={i}
                  className="p-4 rounded-xl border"
                  style={{ borderColor: 'rgba(15,23,42,0.08)', backgroundColor: bg }}
                >
                  <CheckCircle2 className="w-5 h-5 mb-2" style={{ color: primary }} />
                  <p className="text-sm font-bold" style={{ color: secondary }}>
                    {feat}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Footer */}
          <footer
            className="px-6 py-5 text-white text-xs flex flex-col sm:flex-row items-center justify-between gap-2"
            style={{ backgroundColor: secondary }}
          >
            <span className="font-semibold">© {new Date().getFullYear()} {brandName}</span>
            <div className="flex flex-wrap items-center gap-4 opacity-85">
              {profile.contact_email && (
                <span className="flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5" /> {profile.contact_email}
                </span>
              )}
              {profile.contact_phone && (
                <span className="flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5" /> {profile.contact_phone}
                </span>
              )}
              {!profile.contact_email && !profile.contact_phone && (
                <span className="flex items-center gap-1">
                  <Globe className="w-3.5 h-3.5" /> Built by ChrisCam.pro
                </span>
              )}
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
