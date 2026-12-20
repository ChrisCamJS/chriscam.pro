// src/context/SiteDataContext.jsx
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiClient } from '../services/api';
import { DEFAULT_SERVICES, DEFAULT_PORTFOLIO, DEFAULT_SOCIAL_LINKS } from '../data/defaults';

const SiteDataContext = createContext(null);

export function SiteDataProvider({ children }) {
  const [services, setServices] = useState(DEFAULT_SERVICES);
  const [portfolio, setPortfolio] = useState(DEFAULT_PORTFOLIO);
  const [socialLinks, setSocialLinks] = useState(DEFAULT_SOCIAL_LINKS);
  const [apiConnected, setApiConnected] = useState(false);

  const refreshSiteData = useCallback(async () => {
    try {
      const [svcRes, portRes, socRes] = await Promise.all([
        apiClient.get('/services'),
        apiClient.get('/portfolio'),
        apiClient.get('/social-links'),
      ]);
      if (Array.isArray(svcRes?.items)) setServices(svcRes.items);
      if (Array.isArray(portRes?.items)) setPortfolio(portRes.items);
      if (Array.isArray(socRes?.items)) setSocialLinks(socRes.items);
      setApiConnected(true);
    } catch {
      // Backend not connected yet; keep default fallback content so UI remains intact
      setApiConnected(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      refreshSiteData();
    }, 0);
    return () => clearTimeout(id);
  }, [refreshSiteData]);

  return (
    <SiteDataContext.Provider
      value={{
        services,
        portfolio,
        socialLinks,
        apiConnected,
        refreshSiteData,
      }}
    >
      {children}
    </SiteDataContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSiteData() {
  const ctx = useContext(SiteDataContext);
  if (!ctx) throw new Error('useSiteData must be used inside SiteDataProvider');
  return ctx;
}
