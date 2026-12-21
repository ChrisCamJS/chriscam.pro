// src/components/Nav/Nav.jsx
import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, Code2, ShoppingCart, User, ShieldCheck, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';

export default function Nav() {
  const [isOpen, setIsOpen] = useState(false);
  const navRef = useRef(null);
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { itemCount, setIsOpen: setCartOpen } = useCart();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (event) => {
      if (navRef.current && !navRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSectionClick = (hash) => {
    setIsOpen(false);
    if (location.pathname !== '/') {
      navigate('/');
      setTimeout(() => {
        const el = document.querySelector(hash);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return;
    }
    const el = document.querySelector(hash);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleLogout = () => {
    logout();
    setIsOpen(false);
    navigate('/');
  };

  return (
    <nav ref={navRef} className="sticky top-0 z-40 bg-surface/90 backdrop-blur-md border-b border-border shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex justify-between items-center h-20">
          {/* Brand */}
          <Link
            to="/"
            className="flex items-center gap-2 text-xl sm:text-2xl font-bold text-text-main hover:text-orange-500 transition-colors"
            onClick={() => setIsOpen(false)}
          >
            <Code2 className="w-7 h-7 sm:w-8 sm:h-8 text-primary" />
            <span>ChrisCam.pro</span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-6">
            <button
              type="button"
              onClick={() => handleSectionClick('#services')}
              className="text-text-muted hover:text-primary font-medium transition-colors"
            >
              Services
            </button>
            <button
              type="button"
              onClick={() => handleSectionClick('#projects')}
              className="text-text-muted hover:text-primary font-medium transition-colors"
            >
              Portfolio
            </button>

            {isAdmin && (
              <Link
                to="/admin"
                className="flex items-center gap-1.5 text-sm font-semibold text-amber-600 hover:text-amber-700 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200 transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                Admin
              </Link>
            )}

            {isAuthenticated ? (
              <div className="flex items-center gap-3">
                <Link
                  to="/account"
                  className="flex items-center gap-1.5 text-sm font-semibold text-text-main hover:text-primary transition-colors"
                >
                  <User className="w-4 h-4" />
                  <span>{user?.name?.split(' ')[0] || 'Account'}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-2 rounded-lg text-text-muted hover:text-red-500 hover:bg-red-50 transition-colors"
                  title="Log out"
                  aria-label="Log out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="flex items-center gap-1.5 text-text-muted hover:text-primary font-medium transition-colors"
              >
                <User className="w-4 h-4" />
                Sign In
              </Link>
            )}

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="relative p-2.5 rounded-lg border border-border bg-white text-text-main hover:border-primary hover:text-primary transition-colors"
              aria-label="Open cart"
            >
              <ShoppingCart className="w-5 h-5" />
              {itemCount > 0 && (
                <span className="absolute -top-2 -right-2 min-w-[20px] h-5 px-1 rounded-full bg-orange-500 text-white text-xs font-bold flex items-center justify-center shadow">
                  {itemCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSectionClick('#services')}
              className="px-5 py-2.5 rounded-lg bg-primary text-white font-bold hover:bg-orange-500 transition-all shadow-sm hover:-translate-y-0.5"
            >
              Hire Me
            </button>
          </div>

          {/* Mobile Actions */}
          <div className="md:hidden flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="relative p-2 rounded-lg text-text-main hover:text-primary transition-colors"
              aria-label="Open cart"
            >
              <ShoppingCart className="w-6 h-6" />
              {itemCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-500 text-white text-[11px] font-bold flex items-center justify-center">
                  {itemCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              className="p-2 text-text-main hover:text-primary transition-colors focus:outline-none"
              aria-label="Toggle navigation menu"
            >
              {isOpen ? <X className="w-7 h-7" /> : <Menu className="w-7 h-7" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {isOpen && (
        <div className="md:hidden bg-surface border-b border-border shadow-lg absolute w-full left-0">
          <div className="px-6 py-4 space-y-2 flex flex-col">
            <button
              type="button"
              onClick={() => handleSectionClick('#services')}
              className="text-left px-4 py-3 text-text-muted hover:text-primary hover:bg-blue-50 rounded-lg font-medium text-lg transition-colors"
            >
              Services
            </button>
            <button
              type="button"
              onClick={() => handleSectionClick('#projects')}
              className="text-left px-4 py-3 text-text-muted hover:text-primary hover:bg-blue-50 rounded-lg font-medium text-lg transition-colors"
            >
              Portfolio
            </button>

            {isAdmin && (
              <Link
                to="/admin"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-2 px-4 py-3 text-amber-700 bg-amber-50 rounded-lg font-semibold text-lg"
              >
                <ShieldCheck className="w-5 h-5" />
                Admin Dashboard
              </Link>
            )}

            {isAuthenticated ? (
              <>
                <Link
                  to="/account"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center gap-2 px-4 py-3 text-text-main hover:bg-blue-50 rounded-lg font-medium text-lg"
                >
                  <User className="w-5 h-5" />
                  Client Portal ({user?.name?.split(' ')[0]})
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-2 text-left px-4 py-3 text-red-600 hover:bg-red-50 rounded-lg font-medium text-lg"
                >
                  <LogOut className="w-5 h-5" />
                  Log Out
                </button>
              </>
            ) : (
              <Link
                to="/login"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-2 px-4 py-3 text-text-main hover:bg-blue-50 rounded-lg font-medium text-lg"
              >
                <User className="w-5 h-5" />
                Sign In / Register
              </Link>
            )}

            <button
              type="button"
              onClick={() => handleSectionClick('#services')}
              className="block text-center px-5 py-3 mt-2 rounded-lg bg-primary text-white font-bold hover:bg-orange-500 transition-colors shadow-sm"
            >
              Hire Me
            </button>
          </div>
        </div>
      )}
    </nav>
  );
}
