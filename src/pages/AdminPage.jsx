// src/pages/AdminPage.jsx
import { useEffect, useState, useCallback } from 'react';
import {
  LayoutDashboard,
  Briefcase,
  FolderKanban,
  Share2,
  Mail,
  ShoppingBag,
  Users,
  Plus,
  Pencil,
  Trash2,
  X,
  Save,
  Send,
  Upload,
  Loader2,
  ExternalLink,
  Download,
  CheckCircle2,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Rocket,
  Globe,
  Sparkles,
} from 'lucide-react';
import { apiClient, formatCurrency } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useSiteData } from '../context/SiteDataContext';
import { ServiceIcon, SERVICE_ICON_OPTIONS, SocialIcon, SOCIAL_ICON_OPTIONS } from '../utils/icons';

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'services', label: 'Services', icon: Briefcase },
  { id: 'portfolio', label: 'Portfolio', icon: FolderKanban },
  { id: 'social', label: 'Social Links', icon: Share2 },
  { id: 'contacts', label: 'Contacts', icon: Mail },
  { id: 'orders', label: 'Orders', icon: ShoppingBag },
  { id: 'clients', label: 'Clients', icon: Users },
];

export default function AdminPage() {
  const { addToast } = useToast();
  const { refreshSiteData } = useSiteData();
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);

  const [stats, setStats] = useState(null);
  const [services, setServices] = useState([]);
  const [portfolio, setPortfolio] = useState([]);
  const [socialLinks, setSocialLinks] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [clients, setClients] = useState([]);

  // Modal / Form states
  const [serviceForm, setServiceForm] = useState(null);
  const [portfolioForm, setPortfolioForm] = useState(null);
  const [socialForm, setSocialForm] = useState(null);
  const [replyTarget, setReplyTarget] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [deployingAssetId, setDeployingAssetId] = useState(null);
  const [generatingClientId, setGeneratingClientId] = useState(null);
  const [domainInputs, setDomainInputs] = useState({});
  const [domainBusyClientId, setDomainBusyClientId] = useState(null);
  const [quoteForm, setQuoteForm] = useState({ title: '', amount_dollars: '', customer_email: '', description: '' });
  const [creatingQuote, setCreatingQuote] = useState(false);
  const [generatedQuoteUrl, setGeneratedQuoteUrl] = useState('');

  const createCustomQuoteLink = async (e) => {
    e.preventDefault();
    setCreatingQuote(true);
    setGeneratedQuoteUrl('');
    try {
      const res = await apiClient.post('/admin/quotes/create-link', quoteForm);
      setGeneratedQuoteUrl(res.url || '');
      addToast(res.message || 'Payment link created!', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to create payment link.', 'error');
    } finally {
      setCreatingQuote(false);
    }
  };

  const connectCustomDomain = async (client) => {
    const domain = (domainInputs[client.id] || '').trim();
    if (!domain) return;
    setDomainBusyClientId(client.id);
    try {
      const res = await apiClient.post(`/admin/users/${client.id}/custom-domain`, { domain });
      addToast(res.message || 'Custom domain connected!', 'success');
      setDomainInputs((prev) => ({ ...prev, [client.id]: '' }));
      await loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to connect custom domain.', 'error');
    } finally {
      setDomainBusyClientId(null);
    }
  };

  const removeCustomDomain = async (client) => {
    if (!window.confirm(`Remove custom domain "${client.custom_domain}"?`)) return;
    setDomainBusyClientId(client.id);
    try {
      const res = await apiClient.delete(`/admin/users/${client.id}/custom-domain`);
      addToast(res.message || 'Custom domain removed.', 'info');
      await loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to remove custom domain.', 'error');
    } finally {
      setDomainBusyClientId(null);
    }
  };

  const markLaunched = async (client) => {
    try {
      const res = await apiClient.post(`/admin/users/${client.id}/mark-launched`, {});
      addToast(res.message || 'Marked as launched!', 'success');
      await loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to update launch status.', 'error');
    }
  };

  const generateDemoSite = async (client) => {
    setGeneratingClientId(client.id);
    try {
      const res = await apiClient.post(`/admin/users/${client.id}/generate-sandbox`, {});
      addToast(res.message || 'Demo site generated!', 'success');
      await loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to generate demo site.', 'error');
    } finally {
      setGeneratingClientId(null);
    }
  };

  const deployToSandbox = async (asset) => {
    setDeployingAssetId(asset.id);
    try {
      const res = await apiClient.post(`/admin/assets/${asset.id}/deploy-sandbox`, {});
      addToast(res.message || 'Sandbox deployed!', 'success');
      await loadAll();
    } catch (err) {
      addToast(err.message || 'Sandbox deployment failed.', 'error');
    } finally {
      setDeployingAssetId(null);
    }
  };

  const unpublishSandbox = async (client) => {
    if (!window.confirm(`Unpublish and remove the sandbox preview for ${client.name}?`)) return;
    try {
      const res = await apiClient.delete(`/admin/users/${client.id}/sandbox`);
      addToast(res.message || 'Sandbox preview removed.', 'info');
      await loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to unpublish sandbox.', 'error');
    }
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [st, sv, po, so, co, or, cl] = await Promise.all([
        apiClient.get('/admin/stats'),
        apiClient.get('/admin/services'),
        apiClient.get('/admin/portfolio'),
        apiClient.get('/admin/social-links'),
        apiClient.get('/admin/contacts'),
        apiClient.get('/admin/orders'),
        apiClient.get('/admin/users'),
      ]);
      setStats(st.stats);
      setServices(sv.items || []);
      setPortfolio(po.items || []);
      setSocialLinks(so.items || []);
      setContacts(co.items || []);
      setOrders(or.items || []);
      setClients(cl.items || []);
    } catch (err) {
      addToast(err.message || 'Failed to load admin data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadAll();
    }, 0);
    return () => clearTimeout(id);
  }, [loadAll]);

  const seedDefaults = async () => {
    setSeeding(true);
    try {
      const res = await apiClient.post('/admin/seed-defaults', {});
      addToast(res.message || 'Default site content loaded!', 'success');
      await Promise.all([loadAll(), refreshSiteData()]);
    } catch (err) {
      addToast(err.message || 'Failed to load default content.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const toggleVisibility = async (endpoint, item, label) => {
    const isCurrentlyActive = Boolean(Number(item.is_active));
    const nextActive = !isCurrentlyActive;
    try {
      await apiClient.put(endpoint, { is_active: nextActive });
      addToast(`${label} ${nextActive ? 'is now visible' : 'is now hidden'} on the live site.`, 'info');
      await Promise.all([loadAll(), refreshSiteData()]);
    } catch (err) {
      addToast(err.message || 'Failed to update visibility.', 'error');
    }
  };

  const moveItem = async (resource, list, setList, index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= list.length || reordering) return;
    const nextList = [...list];
    const [moved] = nextList.splice(index, 1);
    nextList.splice(targetIndex, 0, moved);
    setList(nextList);
    setReordering(true);
    try {
      await apiClient.put('/admin/reorder', {
        resource,
        ids: nextList.map((it) => it.id),
      });
      await refreshSiteData();
    } catch (err) {
      setList(list);
      addToast(err.message || 'Failed to save new order.', 'error');
    } finally {
      setReordering(false);
    }
  };

  // ---------- Services CRUD ----------
  const openNewService = () =>
    setServiceForm({
      title: '',
      price_dollars: '99',
      price_label: '',
      billing_type: 'one_time',
      icon: 'LayoutTemplate',
      description: '',
      sort_order: services.length + 1,
      is_active: true,
    });

  const openEditService = (svc) =>
    setServiceForm({
      ...svc,
      price_dollars: ((Number(svc.price_cents) || 0) / 100).toString(),
    });

  const saveService = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: serviceForm.title,
        price_cents: Math.round((parseFloat(serviceForm.price_dollars) || 0) * 100),
        price_label: serviceForm.price_label,
        billing_type: serviceForm.billing_type,
        icon: serviceForm.icon,
        description: serviceForm.description,
        sort_order: Number(serviceForm.sort_order) || 0,
        is_active: Boolean(serviceForm.is_active),
      };
      if (serviceForm.id) {
        await apiClient.put(`/admin/services/${serviceForm.id}`, payload);
        addToast('Service updated.', 'success');
      } else {
        await apiClient.post('/admin/services', payload);
        addToast('Service created.', 'success');
      }
      setServiceForm(null);
      await Promise.all([loadAll(), refreshSiteData()]);
    } catch (err) {
      addToast(err.message || 'Failed to save service.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const deleteService = async (id) => {
    if (!window.confirm('Delete this service?')) return;
    try {
      await apiClient.delete(`/admin/services/${id}`);
      addToast('Service deleted.', 'info');
      await Promise.all([loadAll(), refreshSiteData()]);
    } catch (err) {
      addToast(err.message || 'Delete failed.', 'error');
    }
  };

  // ---------- Portfolio CRUD ----------
  const openNewPortfolio = () =>
    setPortfolioForm({
      title: '',
      image_url: '',
      overlay_text: '',
      description: '',
      tags_text: '',
      live_url: '',
      sort_order: portfolio.length + 1,
      is_active: true,
    });

  const openEditPortfolio = (item) =>
    setPortfolioForm({
      ...item,
      tags_text: Array.isArray(item.tags) ? item.tags.map((t) => t.name).join(', ') : '',
    });

  const handlePortfolioImageUpload = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiClient.upload('/admin/upload', fd);
      if (res?.file_path) {
        setPortfolioForm((prev) => ({ ...prev, image_url: res.file_path }));
        addToast('Screenshot uploaded.', 'success');
      }
    } catch (err) {
      addToast(err.message || 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const savePortfolio = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: portfolioForm.title,
        image_url: portfolioForm.image_url,
        overlay_text: portfolioForm.overlay_text,
        description: portfolioForm.description,
        tags: portfolioForm.tags_text,
        live_url: portfolioForm.live_url,
        sort_order: Number(portfolioForm.sort_order) || 0,
        is_active: Boolean(portfolioForm.is_active),
      };
      if (portfolioForm.id) {
        await apiClient.put(`/admin/portfolio/${portfolioForm.id}`, payload);
        addToast('Portfolio item updated.', 'success');
      } else {
        await apiClient.post('/admin/portfolio', payload);
        addToast('Portfolio item added.', 'success');
      }
      setPortfolioForm(null);
      await Promise.all([loadAll(), refreshSiteData()]);
    } catch (err) {
      addToast(err.message || 'Failed to save portfolio item.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const deletePortfolio = async (id) => {
    if (!window.confirm('Delete this portfolio piece?')) return;
    try {
      await apiClient.delete(`/admin/portfolio/${id}`);
      addToast('Portfolio item deleted.', 'info');
      await Promise.all([loadAll(), refreshSiteData()]);
    } catch (err) {
      addToast(err.message || 'Delete failed.', 'error');
    }
  };

  // ---------- Social Links CRUD ----------
  const openNewSocial = () =>
    setSocialForm({
      platform: '',
      label: '',
      url: '',
      icon_key: 'github',
      sort_order: socialLinks.length + 1,
      is_active: true,
    });

  const saveSocial = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        platform: socialForm.platform,
        label: socialForm.label || socialForm.platform,
        url: socialForm.url,
        icon_key: socialForm.icon_key,
        sort_order: Number(socialForm.sort_order) || 0,
        is_active: Boolean(socialForm.is_active),
      };
      if (socialForm.id) {
        await apiClient.put(`/admin/social-links/${socialForm.id}`, payload);
        addToast('Social link updated.', 'success');
      } else {
        await apiClient.post('/admin/social-links', payload);
        addToast('Social link added.', 'success');
      }
      setSocialForm(null);
      await Promise.all([loadAll(), refreshSiteData()]);
    } catch (err) {
      addToast(err.message || 'Failed to save social link.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const deleteSocial = async (id) => {
    if (!window.confirm('Remove this social link from the footer?')) return;
    try {
      await apiClient.delete(`/admin/social-links/${id}`);
      addToast('Social link removed.', 'info');
      await Promise.all([loadAll(), refreshSiteData()]);
    } catch (err) {
      addToast(err.message || 'Delete failed.', 'error');
    }
  };

  // ---------- Contact Replies ----------
  const sendReply = async (e) => {
    e.preventDefault();
    if (!replyTarget || !replyText.trim()) return;
    setSaving(true);
    try {
      const res = await apiClient.post(`/admin/contacts/${replyTarget.id}/reply`, {
        reply: replyText,
      });
      addToast(res.message || 'Reply sent!', 'success');
      setReplyTarget(null);
      setReplyText('');
      await loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to send reply.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const deleteContact = async (id) => {
    if (!window.confirm('Delete this contact submission?')) return;
    try {
      await apiClient.delete(`/admin/contacts/${id}`);
      addToast('Submission deleted.', 'info');
      await loadAll();
    } catch (err) {
      addToast(err.message || 'Delete failed.', 'error');
    }
  };

  const updateOrderStatus = async (orderId, status) => {
    try {
      await apiClient.put(`/admin/orders/${orderId}/status`, { status });
      addToast('Order status updated.', 'success');
      await loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to update status.', 'error');
    }
  };

  const deleteOrder = async (orderId) => {
    if (!window.confirm(`Delete order #${orderId}? This cannot be undone.`)) return;
    try {
      await apiClient.delete(`/admin/orders/${orderId}`);
      addToast('Order deleted.', 'info');
      await loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to delete order.', 'error');
    }
  };

  return (
    <section className="py-8 px-4 sm:px-6 bg-body grow">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-bold text-text-main">Admin Dashboard</h1>
            <p className="text-sm text-text-muted mt-0.5">
              Manage services, portfolio pieces, footer social links, contact replies, and client orders.
            </p>
          </div>
          {!loading && (services.length === 0 || portfolio.length === 0 || socialLinks.length === 0) && (
            <button
              type="button"
              onClick={seedDefaults}
              disabled={seeding}
              className="px-4 py-2.5 rounded-lg bg-amber-500 text-white font-bold text-sm flex items-center gap-2 hover:bg-amber-600 transition-colors shadow-xs disabled:opacity-60"
            >
              {seeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              Load Current Site Content
            </button>
          )}
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-2 overflow-x-auto pb-2 mb-6 border-b border-border">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg text-sm font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-surface text-primary border border-b-0 border-border'
                    : 'text-text-muted hover:text-text-main'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
                {t.id === 'contacts' && stats?.open_contacts > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 text-[11px] rounded-full bg-orange-500 text-white font-bold">
                    {stats.open_contacts}
                  </span>
                )}
                {t.id === 'clients' && stats?.approved_launches > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 text-[11px] rounded-full bg-green-600 text-white font-bold">
                    {stats.approved_launches}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="py-24 flex justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : (
          <>
            {/* Overview */}
            {tab === 'overview' && stats && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Services', value: stats.services, color: 'text-blue-600' },
                  { label: 'Portfolio Pieces', value: stats.portfolio, color: 'text-indigo-600' },
                  { label: 'Open Messages', value: stats.open_contacts, color: 'text-orange-600' },
                  { label: 'Paid Revenue', value: formatCurrency(stats.revenue_cents), color: 'text-green-600' },
                  { label: 'Total Orders', value: stats.orders, color: 'text-text-main' },
                  { label: 'Registered Clients', value: stats.users, color: 'text-cyan-600' },
                  { label: 'Ready to Launch', value: stats.approved_launches || 0, color: 'text-green-600', targetTab: 'clients' },
                  { label: 'Social Links', value: stats.social_links, color: 'text-purple-600' },
                ].map((card) => (
                  <div
                    key={card.label}
                    onClick={() => card.targetTab && setTab(card.targetTab)}
                    className={`bg-surface rounded-xl border border-border p-5 shadow-xs ${card.targetTab ? 'cursor-pointer hover:border-green-400 transition-colors' : ''}`}
                  >
                    <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{card.label}</p>
                    <p className={`text-3xl font-extrabold mt-2 ${card.color}`}>{card.value}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Services */}
            {tab === 'services' && (
              <div className="space-y-4">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={openNewService}
                    className="px-4 py-2.5 rounded-lg bg-primary text-white font-bold text-sm flex items-center gap-2 hover:bg-primary-hover"
                  >
                    <Plus className="w-4 h-4" />
                    Add Service
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {services.map((svc, idx) => (
                    <div key={svc.id} className={`bg-surface rounded-xl border border-border p-5 flex gap-4 shadow-xs transition-opacity ${!svc.is_active ? 'opacity-70' : ''}`}>
                      <div className="w-12 h-12 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
                        <ServiceIcon name={svc.icon} className="w-6 h-6 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-bold text-text-main">{svc.title}</h3>
                            <p className="text-sm font-semibold text-primary">{svc.price_label}</p>
                          </div>
                          {!svc.is_active && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-500">
                              Hidden
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-text-muted mt-2 line-clamp-2">{svc.description}</p>
                        <div className="flex flex-wrap gap-2 mt-3">
                          <button
                            type="button"
                            onClick={() => openEditService(svc)}
                            className="text-xs font-semibold px-3 py-1.5 rounded-md border border-border hover:bg-slate-50 flex items-center gap-1"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleVisibility(`/admin/services/${svc.id}`, svc, svc.title)}
                            className={`text-xs font-semibold px-3 py-1.5 rounded-md border flex items-center gap-1 ${
                              svc.is_active
                                ? 'border-amber-200 text-amber-700 hover:bg-amber-50'
                                : 'border-green-200 text-green-700 hover:bg-green-50'
                            }`}
                          >
                            {svc.is_active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            {svc.is_active ? 'Hide' : 'Show'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteService(svc.id)}
                            className="text-xs font-semibold px-3 py-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50 flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                          </button>
                          <div className="inline-flex rounded-md border border-border overflow-hidden ml-auto">
                            <button
                              type="button"
                              disabled={idx === 0 || reordering}
                              onClick={() => moveItem('services', services, setServices, idx, -1)}
                              className="px-2 py-1.5 text-text-muted hover:bg-slate-50 hover:text-text-main disabled:opacity-30"
                              title="Move up"
                              aria-label={`Move ${svc.title} up`}
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === services.length - 1 || reordering}
                              onClick={() => moveItem('services', services, setServices, idx, 1)}
                              className="px-2 py-1.5 border-l border-border text-text-muted hover:bg-slate-50 hover:text-text-main disabled:opacity-30"
                              title="Move down"
                              aria-label={`Move ${svc.title} down`}
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Portfolio */}
            {tab === 'portfolio' && (
              <div className="space-y-4">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={openNewPortfolio}
                    className="px-4 py-2.5 rounded-lg bg-primary text-white font-bold text-sm flex items-center gap-2 hover:bg-primary-hover"
                  >
                    <Plus className="w-4 h-4" />
                    Add Portfolio Piece
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {portfolio.map((item, idx) => (
                    <div key={item.id} className={`bg-surface rounded-xl border border-border overflow-hidden shadow-xs flex flex-col transition-opacity ${!item.is_active ? 'opacity-70' : ''}`}>
                      <div className="h-40 bg-slate-100 relative">
                        {item.image_url && (
                          <img src={item.image_url} alt={item.title} className="w-full h-full object-cover" />
                        )}
                        {!item.is_active && (
                          <span className="absolute top-2 right-2 text-xs font-bold px-2 py-0.5 rounded bg-slate-900/80 text-white">
                            Hidden
                          </span>
                        )}
                      </div>
                      <div className="p-4 flex-1 flex flex-col">
                        <h3 className="font-bold text-text-main">{item.title}</h3>
                        <p className="text-xs text-text-muted mt-1 line-clamp-2 grow">{item.description}</p>
                        <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-border">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => openEditPortfolio(item)}
                              className="text-xs font-semibold px-3 py-1.5 rounded-md border border-border hover:bg-slate-50 flex items-center gap-1"
                            >
                              <Pencil className="w-3.5 h-3.5" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleVisibility(`/admin/portfolio/${item.id}`, item, item.title)}
                              className={`text-xs font-semibold px-3 py-1.5 rounded-md border flex items-center gap-1 ${
                                item.is_active
                                  ? 'border-amber-200 text-amber-700 hover:bg-amber-50'
                                  : 'border-green-200 text-green-700 hover:bg-green-50'
                              }`}
                            >
                              {item.is_active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              {item.is_active ? 'Hide' : 'Show'}
                            </button>
                            <button
                              type="button"
                              onClick={() => deletePortfolio(item.id)}
                              className="text-xs font-semibold px-3 py-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50 flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Delete
                            </button>
                            <div className="inline-flex rounded-md border border-border overflow-hidden">
                              <button
                                type="button"
                                disabled={idx === 0 || reordering}
                                onClick={() => moveItem('portfolio', portfolio, setPortfolio, idx, -1)}
                                className="px-2 py-1.5 text-text-muted hover:bg-slate-50 hover:text-text-main disabled:opacity-30"
                                title="Move earlier"
                                aria-label={`Move ${item.title} earlier`}
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === portfolio.length - 1 || reordering}
                                onClick={() => moveItem('portfolio', portfolio, setPortfolio, idx, 1)}
                                className="px-2 py-1.5 border-l border-border text-text-muted hover:bg-slate-50 hover:text-text-main disabled:opacity-30"
                                title="Move later"
                                aria-label={`Move ${item.title} later`}
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          {item.live_url && (
                            <a href={item.live_url} target="_blank" rel="noopener noreferrer" className="text-primary hover:text-primary-hover">
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Social Links */}
            {tab === 'social' && (
              <div className="space-y-4">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={openNewSocial}
                    className="px-4 py-2.5 rounded-lg bg-primary text-white font-bold text-sm flex items-center gap-2 hover:bg-primary-hover"
                  >
                    <Plus className="w-4 h-4" />
                    Add Social Link
                  </button>
                </div>
                <div className="bg-surface rounded-xl border border-border divide-y divide-border overflow-hidden">
                  {socialLinks.map((link, idx) => (
                    <div key={link.id} className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-opacity ${!Number(link.is_active) ? 'opacity-65' : ''}`}>
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                          <SocialIcon iconKey={link.icon_key} className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-text-main flex items-center gap-2">
                            {link.platform}
                            {!link.is_active && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">Hidden</span>
                            )}
                          </p>
                          <p className="text-xs text-text-muted truncate">{link.url}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSocialForm({ ...link, is_active: Boolean(Number(link.is_active)) })}
                          className="text-xs font-semibold px-3 py-1.5 rounded-md border border-border hover:bg-slate-50 flex items-center gap-1"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleVisibility(`/admin/social-links/${link.id}`, link, link.platform)}
                          className={`text-xs font-semibold px-3 py-1.5 rounded-md border flex items-center gap-1 ${
                            Number(link.is_active)
                              ? 'border-amber-200 text-amber-700 hover:bg-amber-50'
                              : 'border-green-200 text-green-700 hover:bg-green-50'
                          }`}
                        >
                          {Number(link.is_active) ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          {Number(link.is_active) ? 'Hide' : 'Show'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSocial(link.id)}
                          className="text-xs font-semibold px-3 py-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50 flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove
                        </button>
                        <div className="inline-flex rounded-md border border-border overflow-hidden">
                          <button
                            type="button"
                            disabled={idx === 0 || reordering}
                            onClick={() => moveItem('social-links', socialLinks, setSocialLinks, idx, -1)}
                            className="px-2 py-1.5 text-text-muted hover:bg-slate-50 hover:text-text-main disabled:opacity-30"
                            title="Move up"
                            aria-label={`Move ${link.platform} up`}
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === socialLinks.length - 1 || reordering}
                            onClick={() => moveItem('social-links', socialLinks, setSocialLinks, idx, 1)}
                            className="px-2 py-1.5 border-l border-border text-text-muted hover:bg-slate-50 hover:text-text-main disabled:opacity-30"
                            title="Move down"
                            aria-label={`Move ${link.platform} down`}
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Contact Submissions */}
            {tab === 'contacts' && (
              <div className="space-y-4">
                {contacts.length === 0 ? (
                  <div className="bg-surface rounded-xl border border-border p-12 text-center text-text-muted">
                    No contact form submissions yet.
                  </div>
                ) : (
                  contacts.map((c) => (
                    <div key={c.id} className="bg-surface rounded-xl border border-border p-5 space-y-3 shadow-xs">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="font-bold text-text-main">{c.name}</h3>
                          <p className="text-xs text-text-muted">
                            {c.email} · {new Date(c.created_at).toLocaleString()}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase ${
                            c.status === 'new'
                              ? 'bg-orange-100 text-orange-700'
                              : c.status === 'replied'
                              ? 'bg-green-100 text-green-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {c.status}
                        </span>
                      </div>
                      <p className="text-sm text-text-main whitespace-pre-wrap bg-body p-3 rounded-lg border border-border">
                        {c.message}
                      </p>
                      {c.admin_reply && (
                        <div className="text-sm bg-blue-50 border border-blue-200 p-3 rounded-lg">
                          <p className="text-xs font-bold text-blue-700 mb-1">Your Reply:</p>
                          <p className="text-slate-700 whitespace-pre-wrap">{c.admin_reply}</p>
                        </div>
                      )}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTarget(c);
                            setReplyText(c.admin_reply || '');
                          }}
                          className="text-xs font-semibold px-3 py-1.5 rounded-md bg-primary text-white hover:bg-primary-hover flex items-center gap-1"
                        >
                          <Send className="w-3.5 h-3.5" /> Reply
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteContact(c.id)}
                          className="text-xs font-semibold px-3 py-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50 flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Orders */}
            {tab === 'orders' && (
              <div className="space-y-6">
                {/* Custom Quote Stripe Payment Link Generator */}
                <form onSubmit={createCustomQuoteLink} className="bg-surface rounded-xl border border-border p-5 shadow-xs space-y-4">
                  <div>
                    <h2 className="font-bold text-text-main">Create Custom Quote Payment Link</h2>
                    <p className="text-xs text-text-muted">Generate a one-off Stripe Checkout link for custom scopes (e.g. $2,000 e-commerce build).</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <input
                      type="text"
                      required
                      value={quoteForm.title}
                      onChange={(e) => setQuoteForm({ ...quoteForm, title: e.target.value })}
                      placeholder="Project title"
                      className="px-3 py-2 rounded-lg border border-border bg-white text-sm outline-none focus:ring-2 focus:ring-primary"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      required
                      value={quoteForm.amount_dollars}
                      onChange={(e) => setQuoteForm({ ...quoteForm, amount_dollars: e.target.value })}
                      placeholder="Amount (USD)"
                      className="px-3 py-2 rounded-lg border border-border bg-white text-sm outline-none focus:ring-2 focus:ring-primary"
                    />
                    <input
                      type="email"
                      value={quoteForm.customer_email}
                      onChange={(e) => setQuoteForm({ ...quoteForm, customer_email: e.target.value })}
                      placeholder="Client email (optional)"
                      className="px-3 py-2 rounded-lg border border-border bg-white text-sm outline-none focus:ring-2 focus:ring-primary"
                    />
                    <button
                      type="submit"
                      disabled={creatingQuote}
                      className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-primary-hover disabled:opacity-60"
                    >
                      {creatingQuote ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                      Generate Link
                    </button>
                  </div>
                  {generatedQuoteUrl && (
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-xs">
                      <a href={generatedQuoteUrl} target="_blank" rel="noopener noreferrer" className="text-green-800 font-mono truncate hover:underline">
                        {generatedQuoteUrl}
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(generatedQuoteUrl);
                          addToast('Payment link copied!', 'success');
                        }}
                        className="px-2.5 py-1 rounded bg-green-600 text-white font-semibold shrink-0 hover:bg-green-700"
                      >
                        Copy Link
                      </button>
                    </div>
                  )}
                </form>

                {orders.length === 0 ? (
                  <div className="bg-surface rounded-xl border border-border p-12 text-center text-text-muted">
                    No customer orders yet.
                  </div>
                ) : (
                  orders.map((order) => (
                    <div key={order.id} className="bg-surface rounded-xl border border-border p-5 space-y-3 shadow-xs">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <span className="font-bold text-text-main">Order #{order.id}</span>
                          <span className="text-sm text-text-muted ml-2">
                            {order.customer_name} ({order.customer_email})
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                          <select
                            value={order.status}
                            onChange={(e) => updateOrderStatus(order.id, e.target.value)}
                            className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-border bg-white"
                          >
                            <option value="pending">pending</option>
                            <option value="paid">paid</option>
                            <option value="completed">completed</option>
                            <option value="failed">failed</option>
                            <option value="refunded">refunded</option>
                            <option value="cancelled">cancelled</option>
                          </select>
                          {order.status !== 'completed' && (
                            <button
                              type="button"
                              onClick={() => updateOrderStatus(order.id, 'completed')}
                              className="text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-green-600 text-white hover:bg-green-700 flex items-center gap-1 transition-colors"
                              title="Mark order as completed"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Complete
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteOrder(order.id)}
                            className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 flex items-center gap-1 transition-colors"
                            title="Delete order"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                          <span className="font-bold text-lg text-text-main ml-1">
                            {formatCurrency(order.total_cents)}
                          </span>
                        </div>
                      </div>
                      <ul className="text-sm space-y-1 text-text-muted border-t border-border pt-3">
                        {order.items?.map((it) => (
                          <li key={it.id} className="flex justify-between">
                            <span>{it.quantity}× {it.service_title}</span>
                            <span className="font-semibold text-text-main">
                              {formatCurrency(it.unit_price_cents * it.quantity)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      {order.brand_snapshot?.business_name && (
                        <p className="text-xs text-primary bg-blue-50 px-3 py-1.5 rounded-lg inline-block">
                          Brand Snapshot: {order.brand_snapshot.business_name}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Clients */}
            {tab === 'clients' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {clients.map((cl) => (
                  <div key={cl.id} className="bg-surface rounded-xl border border-border p-5 space-y-2 shadow-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-text-main">{cl.name}</h3>
                        <p className="text-xs text-text-muted">{cl.email}</p>
                      </div>
                      <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        {cl.role}
                      </span>
                    </div>
                    {cl.business_name && (
                      <div className="pt-2 border-t border-border text-sm">
                        <p className="font-semibold text-text-main">{cl.business_name}</p>
                        {cl.tagline && <p className="text-xs text-text-muted">{cl.tagline}</p>}
                        <div className="flex items-center gap-2 mt-2">
                          {[cl.primary_color, cl.secondary_color, cl.accent_color]
                            .filter(Boolean)
                            .map((hex, i) => (
                              <span
                                key={i}
                                className="w-5 h-5 rounded-full border border-slate-200"
                                style={{ backgroundColor: hex }}
                                title={hex}
                              />
                            ))}
                          {cl.profile_status && (
                            <span
                              className={`ml-auto text-xs font-bold uppercase px-2 py-0.5 rounded-full ${
                                cl.profile_status === 'approved'
                                  ? 'bg-green-600 text-white'
                                  : cl.profile_status === 'launched'
                                  ? 'bg-blue-600 text-white'
                                  : cl.profile_status === 'submitted'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'text-primary'
                              }`}
                            >
                              {cl.profile_status === 'approved'
                                ? 'Approved — Ready to Launch'
                                : cl.profile_status === 'launched'
                                ? 'Launched Live'
                                : cl.profile_status}
                            </span>
                          )}
                        </div>
                        {cl.profile_status === 'approved' && (
                          <button
                            type="button"
                            onClick={() => markLaunched(cl)}
                            className="mt-2.5 w-full py-2 px-3 rounded-lg bg-green-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-green-700 transition-colors"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Mark as Launched
                          </button>
                        )}
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            disabled={generatingClientId === cl.id}
                            onClick={() => generateDemoSite(cl)}
                            className="flex-1 py-2 px-3 rounded-lg bg-primary text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-primary-hover transition-colors disabled:opacity-60"
                          >
                            {generatingClientId === cl.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5" />
                            )}
                            {cl.preview_url ? 'Regenerate Demo' : 'Generate Demo'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              apiClient
                                .download(
                                  `/admin/users/${cl.id}/download-demo`,
                                  `${cl.preview_slug || cl.business_name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'demo-site'}.zip`
                                )
                                .catch((err) => addToast(err.message || 'Download failed.', 'error'))
                            }
                            className="py-2 px-3 rounded-lg border border-border bg-white text-text-main text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-50 transition-colors shrink-0"
                            title="Download standalone HTML/CSS/assets .zip"
                          >
                            <Download className="w-3.5 h-3.5" />
                            .ZIP
                          </button>
                        </div>
                      </div>
                    )}
                    {cl.preview_url && (
                      <div className="pt-2 border-t border-border space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-xs">
                          <a
                            href={cl.preview_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-green-800 hover:underline flex items-center gap-1.5 truncate"
                          >
                            <Globe className="w-3.5 h-3.5 shrink-0" />
                            Live Sandbox Preview
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                          <button
                            type="button"
                            onClick={() => unpublishSandbox(cl)}
                            className="text-red-600 hover:text-red-700 font-semibold shrink-0"
                          >
                            Unpublish
                          </button>
                        </div>

                        {cl.custom_domain ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 text-xs">
                            <span className="text-blue-900 font-semibold truncate">
                              Domain: {cl.custom_domain}
                            </span>
                            <button
                              type="button"
                              disabled={domainBusyClientId === cl.id}
                              onClick={() => removeCustomDomain(cl)}
                              className="text-red-600 hover:text-red-700 font-semibold shrink-0"
                            >
                              Remove
                            </button>
                          </div>
                        ) : (
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={domainInputs[cl.id] || ''}
                              onChange={(e) => setDomainInputs((prev) => ({ ...prev, [cl.id]: e.target.value }))}
                              placeholder="Connect domain (e.g. site.com)"
                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-border bg-white text-xs outline-none focus:ring-2 focus:ring-primary"
                            />
                            <button
                              type="button"
                              disabled={domainBusyClientId === cl.id || !(domainInputs[cl.id] || '').trim()}
                              onClick={() => connectCustomDomain(cl)}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 shrink-0"
                            >
                              {domainBusyClientId === cl.id ? '...' : 'Connect'}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                    {Array.isArray(cl.assets) && cl.assets.length > 0 && (
                      <div className="pt-2 border-t border-border space-y-1.5">
                        <p className="text-xs font-semibold text-text-muted">
                          Uploaded Files ({cl.assets.length})
                        </p>
                        <ul className="space-y-1">
                          {cl.assets.map((asset) => {
                            const isArchive = asset.asset_type === 'zip' || asset.asset_type === 'site_archive';
                            return (
                              <li
                                key={asset.id}
                                className="flex flex-wrap items-center justify-between gap-2 text-xs bg-body px-2.5 py-1.5 rounded-lg border border-border"
                              >
                                <span className="truncate font-medium text-text-main flex-1 min-w-0" title={asset.file_name}>
                                  <span className="uppercase text-[10px] font-bold text-primary mr-1.5">
                                    {asset.asset_type === 'site_archive' ? 'SITE' : asset.asset_type}
                                  </span>
                                  {asset.file_name}
                                </span>
                                <div className="flex items-center gap-2.5 shrink-0">
                                  {isArchive && (
                                    <button
                                      type="button"
                                      disabled={deployingAssetId === asset.id}
                                      onClick={() => deployToSandbox(asset)}
                                      className="text-green-700 hover:text-green-800 font-semibold flex items-center gap-1 disabled:opacity-50"
                                      title="Extract static files to sandbox preview"
                                    >
                                      {deployingAssetId === asset.id ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <Rocket className="w-3.5 h-3.5" />
                                      )}
                                      Deploy
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      apiClient
                                        .download(`/assets/${asset.id}/download`, asset.file_name || 'asset')
                                        .catch((err) => addToast(err.message || 'Download failed.', 'error'))
                                    }
                                    className="text-primary hover:text-primary-hover font-semibold flex items-center gap-1"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    Download
                                  </button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Service Modal */}
      {serviceForm && (
        <Modal title={serviceForm.id ? 'Edit Service' : 'Add Service'} onClose={() => setServiceForm(null)}>
          <form onSubmit={saveService} className="space-y-4">
            <Input label="Title" required value={serviceForm.title} onChange={(v) => setServiceForm({ ...serviceForm, title: v })} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Price (USD)"
                type="number"
                step="0.01"
                value={serviceForm.price_dollars}
                onChange={(v) => setServiceForm({ ...serviceForm, price_dollars: v })}
              />
              <div>
                <label className="block text-xs font-semibold text-text-muted mb-1">Billing Type</label>
                <select
                  value={serviceForm.billing_type}
                  onChange={(e) => setServiceForm({ ...serviceForm, billing_type: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-white text-sm"
                >
                  <option value="one_time">One-Time</option>
                  <option value="monthly">Monthly</option>
                  <option value="custom">Custom Quote</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Display Label (optional)"
                placeholder="e.g. Starts at $99"
                value={serviceForm.price_label}
                onChange={(v) => setServiceForm({ ...serviceForm, price_label: v })}
              />
              <div>
                <label className="block text-xs font-semibold text-text-muted mb-1">Icon</label>
                <select
                  value={serviceForm.icon}
                  onChange={(e) => setServiceForm({ ...serviceForm, icon: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-white text-sm"
                >
                  {SERVICE_ICON_OPTIONS.map((ic) => (
                    <option key={ic} value={ic}>{ic}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">Description</label>
              <textarea
                rows="4"
                required
                value={serviceForm.description}
                onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-border text-sm focus:ring-2 focus:ring-primary outline-none"
              />
            </div>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={Boolean(serviceForm.is_active)}
                onChange={(e) => setServiceForm({ ...serviceForm, is_active: e.target.checked })}
              />
              Visible on public website
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setServiceForm(null)} className="px-4 py-2 rounded-lg border border-border text-sm font-semibold">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-bold flex items-center gap-1.5">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Portfolio Modal */}
      {portfolioForm && (
        <Modal title={portfolioForm.id ? 'Edit Portfolio Piece' : 'Add Portfolio Piece'} onClose={() => setPortfolioForm(null)}>
          <form onSubmit={savePortfolio} className="space-y-4">
            <Input label="Project Title" required value={portfolioForm.title} onChange={(v) => setPortfolioForm({ ...portfolioForm, title: v })} />
            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">Image URL or Upload</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={portfolioForm.image_url}
                  onChange={(e) => setPortfolioForm({ ...portfolioForm, image_url: e.target.value })}
                  placeholder="/images/project.JPG"
                  className="flex-1 px-3 py-2 rounded-lg border border-border text-sm"
                />
                <label className="cursor-pointer px-3 py-2 rounded-lg border border-border bg-white text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50">
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  Upload
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      handlePortfolioImageUpload(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
            <Input label="Hover Overlay Text" placeholder="React 19 + Headless PHP" value={portfolioForm.overlay_text} onChange={(v) => setPortfolioForm({ ...portfolioForm, overlay_text: v })} />
            <Input label="Live URL" type="url" placeholder="https://..." value={portfolioForm.live_url} onChange={(v) => setPortfolioForm({ ...portfolioForm, live_url: v })} />
            <Input label="Tags (comma separated)" placeholder="React 19, Tailwind CSS, PHP" value={portfolioForm.tags_text} onChange={(v) => setPortfolioForm({ ...portfolioForm, tags_text: v })} />
            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">Description</label>
              <textarea
                rows="3"
                required
                value={portfolioForm.description}
                onChange={(e) => setPortfolioForm({ ...portfolioForm, description: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-border text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={Boolean(portfolioForm.is_active)}
                onChange={(e) => setPortfolioForm({ ...portfolioForm, is_active: e.target.checked })}
              />
              Visible on public website
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPortfolioForm(null)} className="px-4 py-2 rounded-lg border border-border text-sm font-semibold">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-bold flex items-center gap-1.5">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Social Link Modal */}
      {socialForm && (
        <Modal title={socialForm.id ? 'Edit Social Link' : 'Add Social Link'} onClose={() => setSocialForm(null)}>
          <form onSubmit={saveSocial} className="space-y-4">
            <Input label="Platform Name" required placeholder="e.g. GitHub" value={socialForm.platform} onChange={(v) => setSocialForm({ ...socialForm, platform: v })} />
            <Input label="URL" type="url" required placeholder="https://..." value={socialForm.url} onChange={(v) => setSocialForm({ ...socialForm, url: v })} />
            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">Icon</label>
              <select
                value={socialForm.icon_key}
                onChange={(e) => setSocialForm({ ...socialForm, icon_key: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-border bg-white text-sm"
              >
                {SOCIAL_ICON_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>{opt.label}</option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={Boolean(socialForm.is_active)}
                onChange={(e) => setSocialForm({ ...socialForm, is_active: e.target.checked })}
              />
              Visible in footer
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSocialForm(null)} className="px-4 py-2 rounded-lg border border-border text-sm font-semibold">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-bold flex items-center gap-1.5">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Reply Modal */}
      {replyTarget && (
        <Modal title={`Reply to ${replyTarget.name}`} onClose={() => setReplyTarget(null)}>
          <form onSubmit={sendReply} className="space-y-4">
            <div className="text-xs text-text-muted bg-body p-3 rounded-lg border border-border">
              <p className="font-semibold text-text-main mb-1">Original message ({replyTarget.email}):</p>
              <p>{replyTarget.message}</p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">Your Reply</label>
              <textarea
                rows="5"
                required
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write your response..."
                className="w-full px-3 py-2 rounded-lg border border-border text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setReplyTarget(null)} className="px-4 py-2 rounded-lg border border-border text-sm font-semibold">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-bold flex items-center gap-1.5">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Send Reply
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <button type="button" onClick={onClose} aria-label="Close modal" className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs" />
      <div className="relative bg-surface rounded-2xl shadow-2xl border border-border w-full max-w-2xl lg:max-w-3xl max-h-[92vh] overflow-y-auto z-10">
        <div className="sticky top-0 bg-surface z-10 flex items-center justify-between px-5 sm:px-7 py-4 border-b border-border rounded-t-2xl">
          <h2 className="text-lg sm:text-xl font-bold text-text-main">{title}</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-text-muted hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 sm:p-7">
          {children}
        </div>
      </div>
    </div>
  );
}

function Input({ label, type = 'text', value, onChange, required = false, placeholder = '', step }) {
  return (
    <div>
      <label className="block text-xs font-semibold text-text-muted mb-1">{label}</label>
      <input
        type={type}
        required={required}
        step={step}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 rounded-lg border border-border bg-white text-sm focus:ring-2 focus:ring-primary outline-none"
      />
    </div>
  );
}
