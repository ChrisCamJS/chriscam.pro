// src/components/Footer/Footer.jsx
import { Link } from 'react-router-dom';
import { Code2 } from 'lucide-react';
import { useSiteData } from '../../context/SiteDataContext';
import { SocialIcon } from '../../utils/icons';

export default function Footer() {
  const currentYear = new Date().getFullYear();
  const { socialLinks } = useSiteData();

  return (
    <footer className="bg-slate-900 text-slate-400 py-12 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col md:flex-row justify-between items-center gap-6">
          {/* Brand and Copyright Area */}
          <div className="flex flex-col items-center md:items-start mb-4 md:mb-0">
            <div className="flex items-center gap-2 mb-2">
              <Code2 className="w-6 h-6 text-orange-500" />
              <span className="font-bold text-white text-xl">Chris Cameron</span>
            </div>
            <span className="text-sm">© {currentYear}. All rights reserved.</span>
          </div>

          {/* Dynamic Social Links */}
          <div className="flex flex-wrap justify-center gap-5">
            {socialLinks.map((link) => (
              <a
                key={link.id}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white transition-all hover:-translate-y-1 transform duration-300"
                aria-label={link.label || link.platform}
                title={link.label || link.platform}
              >
                <SocialIcon iconKey={link.icon_key || link.platform} className="w-6 h-6" />
              </a>
            ))}
          </div>
        </div>

        <div className="mt-8 pt-8 border-t border-slate-800 text-center text-sm flex flex-col md:flex-row justify-between items-center gap-4">
          <p>Engineered in the Ohio Valley. Fueled by plants and pure logic.</p>
          <div className="flex items-center gap-4">
            <p>
              Built with <span className="text-cyan-400 font-semibold">React 19</span> &{' '}
              <span className="text-teal-400 font-semibold">Tailwind v4</span>
            </p>
            <Link to="/admin" className="text-slate-600 hover:text-slate-300 transition-colors">
              Admin
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
