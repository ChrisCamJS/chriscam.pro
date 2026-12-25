// src/pages/AccountPage.jsx
import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Palette,
  Eye,
  Package,
  Save,
  Upload,
  Trash2,
  Send,
  Loader2,
  CheckCircle2,
  Image as ImageIcon,
  FileArchive,
  FolderUp,
  Download,
  CreditCard,
  AlertTriangle,
  X,
  ExternalLink,
  Globe,
} from 'lucide-react';
import JSZip from 'jszip';
import { apiClient, formatCurrency } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import WebsitePreview from '../components/WebsitePreview/WebsitePreview';

const COLOR_PRESETS = [
  { name: 'Cobalt', primary: '#2563eb', secondary: '#0f172a', accent: '#f59e0b', bg: '#f8fafc', text: '#0f172a' },
  { name: 'Emerald', primary: '#059669', secondary: '#064e3b', accent: '#f97316', bg: '#f0fdf4', text: '#064e3b' },
  { name: 'Midnight', primary: '#7c3aed', secondary: '#111827', accent: '#06b6d4', bg: '#f5f3ff', text: '#111827' },
  { name: 'Crimson', primary: '#dc2626', secondary: '#1f2937', accent: '#fbbf24', bg: '#fef2f2', text: '#1f2937' },
  { name: 'Oceanic', primary: '#0284c7', secondary: '#0c4a6e', accent: '#14b8a6', bg: '#f0f9ff', text: '#0c4a6e' },
];

const EMPTY_PROFILE = {
  business_name: '',
  tagline: '',
  industry: '',
  description: '',
  target_audience: '',
  goals: '',
  website_url: '',
  primary_color: '#2563eb',
  secondary_color: '#0f172a',
  accent_color: '#f59e0b',
  background_color: '#f8fafc',
  text_color: '#0f172a',
  font_pairing: 'modern',
  layout_style: 'clean',
  logo_url: '',
  hero_image_url: '',
  cta_text: 'Get Started',
  features_list: '',
  contact_email: '',
  contact_phone: '',
  notes: '',
  status: 'draft',
};

export default function AccountPage() {
  const { user, logout } = useAuth();
  const { clearCart } = useCart();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useState('profile'); // 'profile' | 'preview' | 'orders'
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [assets, setAssets] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingType, setUploadingType] = useState(null);
  const [openingPortal, setOpeningPortal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [approvingPreview, setApprovingPreview] = useState(false);

  const handleApprovePreview = async () => {
    setApprovingPreview(true);
    try {
      const res = await apiClient.post('/profile/approve', {});
      if (res?.profile) setProfile({ ...EMPTY_PROFILE, ...res.profile });
      addToast(res.message || 'Preview approved!', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to approve preview.', 'error');
    } finally {
      setApprovingPreview(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') return;
    setDeletingAccount(true);
    try {
      await apiClient.delete('/profile');
      clearCart();
      logout();
      addToast('Your account has been permanently deleted.', 'info');
      navigate('/', { replace: true });
    } catch (err) {
      addToast(err.message || 'Could not delete account.', 'error');
    } finally {
      setDeletingAccount(false);
    }
  };

  const openBillingPortal = async () => {
    setOpeningPortal(true);
    try {
      const res = await apiClient.post('/billing/portal', {});
      if (res?.url) {
        window.location.href = res.url;
        return;
      }
      addToast('Unable to open Stripe Billing Portal.', 'error');
    } catch (err) {
      addToast(err.message || 'Could not open billing portal.', 'error');
    } finally {
      setOpeningPortal(false);
    }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [profRes, ordRes] = await Promise.all([
        apiClient.get('/profile'),
        apiClient.get('/orders'),
      ]);
      if (profRes?.profile) setProfile({ ...EMPTY_PROFILE, ...profRes.profile });
      if (Array.isArray(profRes?.assets)) setAssets(profRes.assets);
      if (Array.isArray(ordRes?.items)) setOrders(ordRes.items);
    } catch (err) {
      addToast(err.message || 'Failed to load account data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadData();
    }, 0);
    return () => clearTimeout(id);
  }, [loadData]);

  const updateField = (field, value) => {
    setProfile((prev) => ({ ...prev, [field]: value }));
  };

  const applyPreset = (preset) => {
    setProfile((prev) => ({
      ...prev,
      primary_color: preset.primary,
      secondary_color: preset.secondary,
      accent_color: preset.accent,
      background_color: preset.bg,
      text_color: preset.text,
    }));
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    setSaving(true);
    try {
      const res = await apiClient.put('/profile', profile);
      if (res?.profile) setProfile({ ...EMPTY_PROFILE, ...res.profile });
      addToast('Branding profile saved!', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitBrief = async () => {
    setSubmitting(true);
    try {
      await apiClient.put('/profile', profile);
      const res = await apiClient.post('/profile/submit', {});
      if (res?.profile) setProfile({ ...EMPTY_PROFILE, ...res.profile });
      addToast('Design request submitted! I will review your preview and reach out.', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to submit design brief.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpload = async (file, assetType) => {
    if (!file) return;
    setUploadingType(assetType);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('asset_type', assetType);
      const res = await apiClient.upload('/profile/upload', formData);
      if (res?.asset) {
        setAssets((prev) => [res.asset, ...prev]);
        if (assetType === 'logo') updateField('logo_url', res.asset.file_path);
        if (assetType === 'hero') updateField('hero_image_url', res.asset.file_path);
        addToast(res.message || 'Uploaded successfully!', 'success');
      }
    } catch (err) {
      addToast(err.message || 'Upload failed.', 'error');
    } finally {
      setUploadingType(null);
    }
  };

  const handleMultiImageUpload = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    setUploadingType('gallery');
    let uploadedCount = 0;
    try {
      for (const file of files) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('asset_type', 'gallery');
        const res = await apiClient.upload('/profile/upload', formData);
        if (res?.asset) {
          setAssets((prev) => [res.asset, ...prev]);
          uploadedCount++;
        }
      }
      addToast(
        uploadedCount === 1 ? 'Image uploaded!' : `Uploaded ${uploadedCount} images!`,
        'success'
      );
    } catch (err) {
      addToast(err.message || 'One or more images failed to upload.', 'error');
    } finally {
      setUploadingType(null);
    }
  };

  const handleFolderUpload = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    const totalBytes = files.reduce((sum, f) => sum + (f.size || 0), 0);
    if (totalBytes > 104_857_600) {
      addToast('Selected folder exceeds the 100 MB limit.', 'error');
      return;
    }

    setUploadingType('site_archive');
    try {
      const zip = new JSZip();
      let folderName = 'website-folder';
      for (const file of files) {
        const relPath = file.webkitRelativePath || file.name;
        if (relPath.includes('/')) {
          folderName = relPath.split('/')[0] || folderName;
        }
        zip.file(relPath, file);
      }
      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
      if (blob.size > 104_857_600) {
        addToast('Compressed folder exceeds the 100 MB limit.', 'error');
        return;
      }
      const zipFile = new File([blob], `${folderName}.zip`, { type: 'application/zip' });
      const formData = new FormData();
      formData.append('file', zipFile);
      formData.append('asset_type', 'site_archive');
      const res = await apiClient.upload('/profile/upload', formData);
      if (res?.asset) {
        setAssets((prev) => [res.asset, ...prev]);
        addToast(`Uploaded folder "${folderName}" (${files.length} files)!`, 'success');
      }
    } catch (err) {
      addToast(err.message || 'Folder upload failed.', 'error');
    } finally {
      setUploadingType(null);
    }
  };

  const formatBytes = (bytes) => {
    const b = Number(bytes) || 0;
    if (b < 1024) return `${b} B`;
    if (b < 1_048_576) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / 1_048_576).toFixed(1)} MB`;
  };

  const handleDeleteAsset = async (assetId) => {
    try {
      await apiClient.delete(`/profile/assets/${assetId}`);
      setAssets((prev) => prev.filter((a) => a.id !== assetId));
      addToast('Asset removed.', 'info');
    } catch (err) {
      addToast(err.message || 'Failed to remove asset.', 'error');
    }
  };

  return (
    <section className="py-10 px-4 sm:px-6 bg-body grow">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-text-main">Client Portal</h1>
            <p className="text-text-muted mt-1">
              Signed in as <span className="font-semibold text-text-main">{user?.name}</span> ({user?.email})
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || loading}
              className="px-4 py-2.5 rounded-lg border border-border bg-surface text-text-main font-semibold flex items-center gap-2 hover:bg-slate-50 transition-colors disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Draft
            </button>
            <button
              type="button"
              onClick={handleSubmitBrief}
              disabled={submitting || loading}
              className="px-4 py-2.5 rounded-lg bg-primary text-white font-bold flex items-center gap-2 hover:bg-primary-hover transition-colors shadow-xs disabled:opacity-60"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Submit Request
            </button>
          </div>
        </div>

        {/* Live Sandbox Preview Banner */}
        {profile.preview_url && (
          <div className="mb-6 bg-green-50 border border-green-200 rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-green-100 text-green-700 flex items-center justify-center shrink-0">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-green-900 flex flex-wrap items-center gap-2">
                    Your Live Sandbox Preview Is Ready!
                    {profile.status === 'approved' && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-green-600 text-white">
                        Approved for Launch
                      </span>
                    )}
                    {profile.status === 'launched' && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-600 text-white">
                        Launched Live
                      </span>
                    )}
                  </h2>
                  <p className="text-sm text-green-800/90 mt-0.5 break-all">
                    {profile.preview_url}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <a
                  href={profile.preview_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 rounded-lg bg-green-600 text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-green-700 transition-colors"
                >
                  Open Sandbox Site
                  <ExternalLink className="w-4 h-4" />
                </a>
                {profile.status !== 'approved' && profile.status !== 'launched' && (
                  <button
                    type="button"
                    disabled={approvingPreview}
                    onClick={handleApprovePreview}
                    className="px-4 py-2.5 rounded-lg bg-slate-900 text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-slate-800 transition-colors disabled:opacity-60"
                  >
                    {approvingPreview ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    Approve for Launch
                  </button>
                )}
              </div>
            </div>

            {profile.custom_domain && (
              <div className="bg-white/90 border border-green-200 rounded-xl p-3.5 text-xs text-slate-700">
                <p className="font-bold text-text-main mb-1">
                  Custom Domain Connected: <span className="text-primary">{profile.custom_domain}</span>
                </p>
                <p>
                  Point a <strong>CNAME</strong> DNS record for <code className="bg-slate-100 px-1.5 py-0.5 rounded">{profile.custom_domain}</code> to{' '}
                  <code className="bg-slate-100 px-1.5 py-0.5 rounded">{profile.preview_slug}.pages.dev</code>.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-2 overflow-x-auto pb-2 mb-6 border-b border-border">
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg font-semibold text-sm whitespace-nowrap transition-colors ${
              tab === 'profile' ? 'bg-surface text-primary border border-b-0 border-border' : 'text-text-muted hover:text-text-main'
            }`}
          >
            <Palette className="w-4 h-4" />
            Business & Branding
          </button>
          <button
            type="button"
            onClick={() => setTab('preview')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg font-semibold text-sm whitespace-nowrap transition-colors ${
              tab === 'preview' ? 'bg-surface text-primary border border-b-0 border-border' : 'text-text-muted hover:text-text-main'
            }`}
          >
            <Eye className="w-4 h-4" />
            Live Website Preview
          </button>
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg font-semibold text-sm whitespace-nowrap transition-colors ${
              tab === 'orders' ? 'bg-surface text-primary border border-b-0 border-border' : 'text-text-muted hover:text-text-main'
            }`}
          >
            <Package className="w-4 h-4" />
            My Orders ({orders.length})
          </button>
        </div>

        {loading ? (
          <div className="py-24 flex justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : (
          <>
            {/* Tab 1: Business & Branding */}
            {tab === 'profile' && (
              <form onSubmit={handleSave} className="space-y-8">
                {/* Business Details */}
                <div className="bg-surface rounded-2xl border border-border p-6 sm:p-8 shadow-xs space-y-5">
                  <h2 className="text-xl font-bold text-text-main">Business Details</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-sm font-medium text-text-main mb-1.5">Business / App Name</label>
                      <input
                        type="text"
                        value={profile.business_name}
                        onChange={(e) => updateField('business_name', e.target.value)}
                        placeholder="e.g. Valley Roasters Coffee"
                        className="w-full px-4 py-2.5 rounded-lg border border-border bg-white focus:ring-2 focus:ring-primary outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-text-main mb-1.5">Industry / Category</label>
                      <input
                        type="text"
                        value={profile.industry}
                        onChange={(e) => updateField('industry', e.target.value)}
                        placeholder="e.g. Local Cafe, SaaS, Fitness"
                        className="w-full px-4 py-2.5 rounded-lg border border-border bg-white focus:ring-2 focus:ring-primary outline-none"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-text-main mb-1.5">Main Headline / Tagline</label>
                      <input
                        type="text"
                        value={profile.tagline}
                        onChange={(e) => updateField('tagline', e.target.value)}
                        placeholder="Small-batch coffee roasted fresh in the Ohio Valley."
                        className="w-full px-4 py-2.5 rounded-lg border border-border bg-white focus:ring-2 focus:ring-primary outline-none"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-text-main mb-1.5">Business Description</label>
                      <textarea
                        rows="3"
                        value={profile.description}
                        onChange={(e) => updateField('description', e.target.value)}
                        placeholder="Tell us about your business, what makes you unique, and what you want visitors to know."
                        className="w-full px-4 py-2.5 rounded-lg border border-border bg-white focus:ring-2 focus:ring-primary outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-text-main mb-1.5">Target Audience</label>
                      <input
                        type="text"
                        value={profile.target_audience}
                        onChange={(e) => updateField('target_audience', e.target.value)}
                        placeholder="e.g. Local homeowners, young professionals"
                        className="w-full px-4 py-2.5 rounded-lg border border-border bg-white focus:ring-2 focus:ring-primary outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-text-main mb-1.5">Primary Button Text (CTA)</label>
                      <input
                        type="text"
                        value={profile.cta_text}
                        onChange={(e) => updateField('cta_text', e.target.value)}
                        placeholder="Book a Consultation"
                        className="w-full px-4 py-2.5 rounded-lg border border-border bg-white focus:ring-2 focus:ring-primary outline-none"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-text-main mb-1.5">
                        Key Highlights / Features (one per line — shown in your preview!)
                      </label>
                      <textarea
                        rows="3"
                        value={profile.features_list}
                        onChange={(e) => updateField('features_list', e.target.value)}
                        placeholder={'Same-day local delivery\n5-star rated service\nEasy online booking'}
                        className="w-full px-4 py-2.5 rounded-lg border border-border bg-white focus:ring-2 focus:ring-primary outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-text-main mb-1.5">Public Contact Email</label>
                      <input
                        type="email"
                        value={profile.contact_email}
                        onChange={(e) => updateField('contact_email', e.target.value)}
                        className="w-full px-4 py-2.5 rounded-lg border border-border bg-white focus:ring-2 focus:ring-primary outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-text-main mb-1.5">Public Phone Number</label>
                      <input
                        type="text"
                        value={profile.contact_phone}
                        onChange={(e) => updateField('contact_phone', e.target.value)}
                        placeholder="(555) 123-4567"
                        className="w-full px-4 py-2.5 rounded-lg border border-border bg-white focus:ring-2 focus:ring-primary outline-none"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-text-main mb-1.5">Existing Website URL (optional)</label>
                      <input
                        type="url"
                        value={profile.website_url}
                        onChange={(e) => updateField('website_url', e.target.value)}
                        placeholder="https://yourbusiness.com"
                        className="w-full px-4 py-2.5 rounded-lg border border-border bg-white focus:ring-2 focus:ring-primary outline-none"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-text-main mb-1.5">Project Goals & Extra Notes</label>
                      <textarea
                        rows="3"
                        value={profile.notes}
                        onChange={(e) => updateField('notes', e.target.value)}
                        placeholder="Inspiration sites, required pages, integrations, deadlines..."
                        className="w-full px-4 py-2.5 rounded-lg border border-border bg-white focus:ring-2 focus:ring-primary outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Branding Colors & Typography */}
                <div className="bg-surface rounded-2xl border border-border p-6 sm:p-8 shadow-xs space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h2 className="text-xl font-bold text-text-main">Color Scheme & Style</h2>
                    <div className="flex flex-wrap gap-2">
                      {COLOR_PRESETS.map((preset) => (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => applyPreset(preset)}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border bg-white text-xs font-semibold hover:border-primary transition-colors"
                        >
                          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: preset.primary }} />
                          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: preset.accent }} />
                          {preset.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                    {[
                      { label: 'Primary', key: 'primary_color' },
                      { label: 'Secondary', key: 'secondary_color' },
                      { label: 'Accent', key: 'accent_color' },
                      { label: 'Background', key: 'background_color' },
                      { label: 'Text', key: 'text_color' },
                    ].map(({ label, key }) => (
                      <label key={key} className="block">
                        <span className="block text-xs font-semibold text-text-muted mb-1.5">{label}</span>
                        <div className="flex items-center gap-2 p-2 rounded-lg border border-border bg-white">
                          <input
                            type="color"
                            value={profile[key] || '#2563eb'}
                            onChange={(e) => updateField(key, e.target.value)}
                            className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
                          />
                          <input
                            type="text"
                            value={profile[key] || ''}
                            onChange={(e) => updateField(key, e.target.value)}
                            className="w-full text-xs font-mono outline-none"
                          />
                        </div>
                      </label>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-sm font-medium text-text-main mb-1.5">Font Pairing</label>
                      <select
                        value={profile.font_pairing}
                        onChange={(e) => updateField('font_pairing', e.target.value)}
                        className="w-full px-4 py-2.5 rounded-lg border border-border bg-white focus:ring-2 focus:ring-primary outline-none"
                      >
                        <option value="modern">Modern Sans-Serif (Clean & Friendly)</option>
                        <option value="editorial">Editorial Serif (Classic & Luxury)</option>
                        <option value="tech">Tech Monospace (Bold & Developer)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-text-main mb-1.5">Layout Vibe</label>
                      <select
                        value={profile.layout_style}
                        onChange={(e) => updateField('layout_style', e.target.value)}
                        className="w-full px-4 py-2.5 rounded-lg border border-border bg-white focus:ring-2 focus:ring-primary outline-none"
                      >
                        <option value="clean">Clean & Light (General)</option>
                        <option value="bold">Bold Gradient Hero</option>
                        <option value="minimal">Minimal & Airy</option>
                        <option value="contractor">Local Trade / Contractor</option>
                        <option value="restaurant">Restaurant / Cafe</option>
                        <option value="startup">SaaS / Tech Startup</option>
                        <option value="portfolio">Creative / Portfolio</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Brand Asset Uploads */}
                <div className="bg-surface rounded-2xl border border-border p-6 sm:p-8 shadow-xs space-y-6">
                  <div>
                    <h2 className="text-xl font-bold text-text-main">Logos, Images & Site Archives</h2>
                    <p className="text-sm text-text-muted mt-1">
                      Upload your logo, hero image, multiple gallery images, a `.zip` bundle (up to 50 MB), or an entire website folder for hosting (up to 100 MB).
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    {[
                      { type: 'logo', label: 'Logo', current: profile.logo_url, multiple: false, hint: 'PNG, JPG, WebP, GIF (max 5 MB)' },
                      { type: 'hero', label: 'Hero Banner Image', current: profile.hero_image_url, multiple: false, hint: 'PNG, JPG, WebP, GIF (max 5 MB)' },
                      { type: 'gallery', label: 'Gallery Images (Multi-Upload)', current: '', multiple: true, hint: 'Select as many images as needed' },
                    ].map((slot) => (
                      <div key={slot.type} className="border-2 border-dashed border-border rounded-xl p-5 text-center bg-body/50 flex flex-col justify-between gap-3">
                        <div>
                          <p className="font-semibold text-text-main text-sm mb-1">{slot.label}</p>
                          <p className="text-xs text-text-muted mb-2">{slot.hint}</p>
                          {slot.current ? (
                            <img
                              src={slot.current}
                              alt={slot.label}
                              className="h-24 mx-auto object-contain rounded-lg bg-white p-1 border border-border"
                            />
                          ) : (
                            <ImageIcon className="w-10 h-10 text-slate-300 mx-auto my-3" />
                          )}
                        </div>
                        <label className="cursor-pointer inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-white border border-border text-sm font-semibold text-text-main hover:border-primary hover:text-primary transition-colors">
                          {uploadingType === slot.type ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Upload className="w-4 h-4" />
                          )}
                          {slot.multiple ? 'Select Images' : slot.current ? 'Replace' : 'Upload'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            multiple={slot.multiple}
                            className="hidden"
                            onChange={(e) => {
                              if (slot.multiple) {
                                handleMultiImageUpload(e.target.files);
                              } else {
                                handleUpload(e.target.files?.[0], slot.type);
                              }
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    ))}
                  </div>

                  {/* ZIP & Full Website Folder Upload Slots */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="border-2 border-dashed border-blue-200 rounded-xl p-5 text-center bg-blue-50/40 flex flex-col justify-between gap-3">
                      <div>
                        <p className="font-semibold text-text-main text-sm mb-1">Extra Assets (.ZIP Bundle)</p>
                        <p className="text-xs text-text-muted mb-2">
                          Upload extra logos, photos, fonts, or documents in a single .zip file (max 50 MB).
                        </p>
                        <FileArchive className="w-10 h-10 text-primary/70 mx-auto my-2" />
                      </div>
                      <label className="cursor-pointer inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-white border border-primary/30 text-sm font-semibold text-primary hover:bg-blue-50 transition-colors">
                        {uploadingType === 'zip' ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Upload className="w-4 h-4" />
                        )}
                        Upload .ZIP (max 50 MB)
                        <input
                          type="file"
                          accept=".zip,application/zip"
                          className="hidden"
                          onChange={(e) => {
                            handleUpload(e.target.files?.[0], 'zip');
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>

                    <div className="border-2 border-dashed border-amber-200 rounded-xl p-5 text-center bg-amber-50/40 flex flex-col justify-between gap-3">
                      <div>
                        <p className="font-semibold text-text-main text-sm mb-1">Website Folder (For Hosting Setup)</p>
                        <p className="text-xs text-text-muted mb-2">
                          Pick an entire website folder — we'll zip it automatically in your browser (max 100 MB).
                        </p>
                        <FolderUp className="w-10 h-10 text-amber-500/80 mx-auto my-2" />
                      </div>
                      <label className="cursor-pointer inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-white border border-amber-300 text-sm font-semibold text-amber-700 hover:bg-amber-50 transition-colors">
                        {uploadingType === 'site_archive' ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <FolderUp className="w-4 h-4" />
                        )}
                        {uploadingType === 'site_archive' ? 'Zipping & Uploading...' : 'Select Folder (max 100 MB)'}
                        <input
                          type="file"
                          webkitdirectory=""
                          directory=""
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            handleFolderUpload(e.target.files);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {assets.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-text-muted mb-3">Uploaded Assets ({assets.length})</h3>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {assets.map((asset) => {
                          const isArchive = asset.asset_type === 'zip' || asset.asset_type === 'site_archive';
                          return (
                            <div key={asset.id} className="group relative border border-border rounded-lg overflow-hidden bg-white flex flex-col">
                              {isArchive ? (
                                <div className="w-full h-24 bg-slate-50 flex flex-col items-center justify-center px-2 text-center">
                                  <FileArchive className="w-8 h-8 text-primary mb-1" />
                                  <span className="text-[11px] font-medium text-text-main truncate w-full" title={asset.file_name}>
                                    {asset.file_name}
                                  </span>
                                  <span className="text-[10px] text-text-muted">{formatBytes(asset.file_size)}</span>
                                </div>
                              ) : (
                                <img src={asset.file_path} alt={asset.file_name} className="w-full h-24 object-cover" />
                              )}
                              <div className="p-2 flex items-center justify-between gap-2 text-xs border-t border-border mt-auto">
                                <span className="truncate font-medium capitalize text-text-muted">
                                  {asset.asset_type === 'site_archive' ? 'Site Folder' : asset.asset_type}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isArchive && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        apiClient
                                          .download(`/assets/${asset.id}/download`, asset.file_name || 'archive.zip')
                                          .catch((err) => addToast(err.message || 'Download failed.', 'error'))
                                      }
                                      className="text-primary hover:text-primary-hover"
                                      title="Download archive"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAsset(asset.id)}
                                    className="text-slate-400 hover:text-red-500"
                                    title="Delete asset"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setTab('preview')}
                    className="px-6 py-3 rounded-xl border border-primary text-primary font-bold flex items-center gap-2 hover:bg-blue-50 transition-colors"
                  >
                    <Eye className="w-4 h-4" />
                    Preview My Website
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-3 rounded-xl bg-primary text-white font-bold flex items-center gap-2 hover:bg-primary-hover transition-colors"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Save Branding Profile
                  </button>
                </div>

                {/* Danger Zone */}
                <div className="bg-red-50/60 border border-red-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="font-bold text-red-800 flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5" />
                      Delete Account
                    </h3>
                    <p className="text-sm text-red-700/90 mt-1">
                      Permanently delete your account, business profile, uploaded files, and order history. This cannot be undone.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteConfirmText('');
                      setShowDeleteModal(true);
                    }}
                    className="px-4 py-2.5 rounded-lg bg-red-600 text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-red-700 transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete Account
                  </button>
                </div>
              </form>
            )}

            {/* Tab 2: Live Preview with inline tweak controls */}
            {tab === 'preview' && (
              <div className="space-y-6">
                <div className="bg-surface border border-border rounded-2xl p-5 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-text-muted mb-1">Headline / Tagline</label>
                    <input
                      type="text"
                      value={profile.tagline}
                      onChange={(e) => updateField('tagline', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-border text-sm outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-text-muted mb-1">Button Text</label>
                    <input
                      type="text"
                      value={profile.cta_text}
                      onChange={(e) => updateField('cta_text', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-border text-sm outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-text-muted mb-1">Layout Style</label>
                    <select
                      value={profile.layout_style}
                      onChange={(e) => updateField('layout_style', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-border text-sm bg-white outline-none focus:ring-2 focus:ring-primary"
                    >
                      <option value="clean">Clean & Light</option>
                      <option value="bold">Bold Gradient</option>
                      <option value="minimal">Minimal</option>
                      <option value="contractor">Contractor</option>
                      <option value="restaurant">Restaurant</option>
                      <option value="startup">SaaS Startup</option>
                      <option value="portfolio">Portfolio</option>
                    </select>
                  </div>
                </div>

                <WebsitePreview profile={profile} />

                <div className="bg-surface border border-border rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="font-bold text-text-main flex items-center gap-2">
                      {profile.status === 'submitted' ? (
                        <>
                          <CheckCircle2 className="w-5 h-5 text-green-500" />
                          Your design brief has been submitted!
                        </>
                      ) : (
                        'Happy with how this looks?'
                      )}
                    </h3>
                    <p className="text-sm text-text-muted">
                      You can tweak colors, text, or images anytime, then save or submit your request for a custom build.
                    </p>
                  </div>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => handleSave()}
                      disabled={saving}
                      className="px-4 py-2.5 rounded-lg border border-border font-semibold text-sm hover:bg-slate-50"
                    >
                      Save Changes
                    </button>
                    <button
                      type="button"
                      onClick={handleSubmitBrief}
                      disabled={submitting}
                      className="px-5 py-2.5 rounded-lg bg-primary text-white font-bold text-sm hover:bg-primary-hover flex items-center gap-2"
                    >
                      {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      Submit Design Request
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Order History */}
            {tab === 'orders' && (
              <div className="space-y-4">
                <div className="bg-surface rounded-2xl border border-border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
                  <div>
                    <h3 className="font-bold text-text-main">Subscriptions & Billing</h3>
                    <p className="text-sm text-text-muted">
                      Cancel a recurring plan, update your payment method, or download invoices securely via Stripe.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openBillingPortal}
                    disabled={openingPortal}
                    className="px-4 py-2.5 rounded-lg bg-slate-900 text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-slate-800 transition-colors shrink-0 disabled:opacity-60"
                  >
                    {openingPortal ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CreditCard className="w-4 h-4" />
                    )}
                    Manage / Cancel Subscription
                  </button>
                </div>

                {orders.length === 0 ? (
                  <div className="bg-surface rounded-2xl border border-border p-12 text-center">
                    <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                    <h3 className="text-lg font-bold text-text-main mb-1">No orders yet</h3>
                    <p className="text-sm text-text-muted">
                      Add a service from the Services section to get started with Stripe checkout.
                    </p>
                  </div>
                ) : (
                  orders.map((order) => (
                    <div key={order.id} className="bg-surface rounded-2xl border border-border p-6 shadow-xs">
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
                        <div>
                          <span className="font-bold text-text-main">Order #{order.id}</span>
                          <span className="text-xs text-text-muted ml-3">
                            {new Date(order.created_at).toLocaleDateString()}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
                              order.status === 'paid' || order.status === 'completed'
                                ? 'bg-green-100 text-green-700'
                                : order.status === 'pending'
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {order.status}
                          </span>
                          <span className="text-lg font-bold text-text-main">
                            {formatCurrency(order.total_cents)}
                          </span>
                        </div>
                      </div>
                      <ul className="mt-4 space-y-2 text-sm">
                        {order.items?.map((item) => (
                          <li key={item.id} className="flex justify-between text-text-muted">
                            <span>
                              {item.quantity}× {item.service_title}
                            </span>
                            <span className="font-semibold text-text-main">
                              {formatCurrency(item.unit_price_cents * item.quantity)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Delete Account Warning Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close modal"
            onClick={() => setShowDeleteModal(false)}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
          />
          <div className="relative bg-surface rounded-2xl shadow-2xl border border-red-200 w-full max-w-md p-6 z-10 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-red-700">
                <AlertTriangle className="w-6 h-6 shrink-0" />
                <h2 className="text-lg font-bold">Delete Your Account?</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="p-1 rounded-lg text-text-muted hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-text-muted leading-relaxed">
              This will permanently remove your account (<span className="font-semibold text-text-main">{user?.email}</span>),
              your branding profile, all uploaded logos/images/archives, and your order history.
            </p>
            <div className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-3">
              If you have an active recurring subscription (like Ongoing Maintenance), please cancel it first in <strong>My Orders → Manage / Cancel Subscription</strong>.
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-main mb-1.5">
                Type <span className="font-mono text-red-600">DELETE</span> to confirm
              </label>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                className="w-full px-3 py-2 rounded-lg border border-border bg-white text-sm font-mono focus:ring-2 focus:ring-red-500 outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="px-4 py-2 rounded-lg border border-border text-sm font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteConfirmText !== 'DELETE' || deletingAccount}
                onClick={handleDeleteAccount}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-bold flex items-center gap-1.5 hover:bg-red-700 disabled:opacity-50"
              >
                {deletingAccount ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                Permanently Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
