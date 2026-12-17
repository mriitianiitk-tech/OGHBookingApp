import React, { useState, useEffect, useRef } from 'react';
import { 
  Building2, 
  RotateCw, 
  Moon, 
  Sun, 
  Settings, 
  LogOut,
  Smartphone,
  LayoutGrid,
  ClipboardList,
  MoreVertical,
  ArrowDownToLine,
  ArrowUpFromLine,
  ChevronDown
} from 'lucide-react';

export default function Navbar({
  activeTab,
  onSwitchTab,
  pendingRequestsCount = 0,
  theme,
  onToggleTheme,
  lastSyncTime,
  isSyncing,
  onPullSync,
  onPushSync,
  onOpenSettings,
  onLogout,
  onInstallPwa,
  canInstallPwa
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [syncMenuOpen, setSyncMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const syncRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
      if (syncRef.current && !syncRef.current.contains(e.target)) {
        setSyncMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="app-header">
      <div className="brand-section">
        <div className="brand-icon" title="BLW Accommodation">
          <Building2 size={18} />
        </div>
        <div className="brand-text-desktop">
          <div className="brand-title">
            <span>BLW Accommodation</span>
          </div>
        </div>
      </div>

      {/* Integrated Top-Level View Switcher */}
      <div className="main-view-tabs">
        <button
          className={`main-view-tab ${activeTab === 'rooms' ? 'active' : ''}`}
          onClick={() => onSwitchTab('rooms')}
        >
          <LayoutGrid size={14} />
          <span>Room Matrix</span>
        </button>
        <button
          className={`main-view-tab ${activeTab === 'requests' ? 'active' : ''}`}
          onClick={() => onSwitchTab('requests')}
        >
          <ClipboardList size={14} />
          <span>Requests</span>
          {pendingRequestsCount > 0 && (
            <span className="main-tab-badge">{pendingRequestsCount}</span>
          )}
        </button>
      </div>

      {/* Desktop Utility Actions */}
      <div className="nav-actions nav-actions-desktop">
        <div className="dropdown-anchor" ref={syncRef}>
          <button
            type="button"
            className="sync-badge sync-badge-btn"
            onClick={() => setSyncMenuOpen(prev => !prev)}
            title={lastSyncTime ? `Synced at ${lastSyncTime} — Choose Pull or Push` : 'Cloud Sync Options'}
          >
            <span className={`sync-dot ${isSyncing ? 'syncing' : ''}`} />
            <span className="sync-text">{isSyncing ? 'Syncing...' : lastSyncTime ? lastSyncTime : 'Live'}</span>
            {isSyncing ? <RotateCw size={12} className="animate-spin" /> : <ChevronDown size={12} />}
          </button>

          {syncMenuOpen && (
            <div className="dropdown-popover right">
              <button
                type="button"
                className="dropdown-item"
                disabled={isSyncing}
                onClick={() => { onPullSync(); setSyncMenuOpen(false); }}
              >
                <ArrowDownToLine size={14} color="var(--primary)" />
                <span>Pull from Cloud (Down)</span>
              </button>
              <button
                type="button"
                className="dropdown-item"
                disabled={isSyncing}
                onClick={() => { onPushSync(); setSyncMenuOpen(false); }}
              >
                <ArrowUpFromLine size={14} color="#10b981" />
                <span>Push to Cloud (Up)</span>
              </button>
            </div>
          )}
        </div>

        {canInstallPwa && (
          <button 
            className="btn btn-secondary btn-icon-only install-highlight"
            onClick={onInstallPwa}
            title="Install App on Device"
          >
            <Smartphone size={15} />
          </button>
        )}

        <button 
          className="btn btn-secondary btn-icon-only" 
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>

        <button 
          className="btn btn-secondary btn-icon-only" 
          onClick={onOpenSettings}
          title="Settings & Backups"
        >
          <Settings size={15} />
        </button>

        <button 
          className="btn btn-danger btn-sm btn-icon-only" 
          onClick={onLogout}
          title="Logout"
        >
          <LogOut size={15} />
        </button>
      </div>

      {/* Mobile Compact Menu Button */}
      <div className="nav-menu-mobile" ref={menuRef}>
        <button
          type="button"
          className="btn btn-secondary btn-icon-only"
          onClick={() => setMenuOpen(prev => !prev)}
          title="Menu"
        >
          <MoreVertical size={16} />
        </button>

        {menuOpen && (
          <div className="dropdown-popover right">
            <button
              type="button"
              className="dropdown-item"
              disabled={isSyncing}
              onClick={() => { onPullSync(); setMenuOpen(false); }}
            >
              <ArrowDownToLine size={14} color="var(--primary)" />
              <span>Pull from Cloud (Down)</span>
            </button>

            <button
              type="button"
              className="dropdown-item"
              disabled={isSyncing}
              onClick={() => { onPushSync(); setMenuOpen(false); }}
            >
              <ArrowUpFromLine size={14} color="#10b981" />
              <span>Push to Cloud (Up)</span>
            </button>

            <div className="dropdown-divider" />

            {canInstallPwa && (
              <button
                type="button"
                className="dropdown-item"
                onClick={() => { onInstallPwa(); setMenuOpen(false); }}
              >
                <Smartphone size={14} />
                <span>Install App</span>
              </button>
            )}

            <button
              type="button"
              className="dropdown-item"
              onClick={() => { onToggleTheme(); setMenuOpen(false); }}
            >
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
            </button>

            <button
              type="button"
              className="dropdown-item"
              onClick={() => { onOpenSettings(); setMenuOpen(false); }}
            >
              <Settings size={14} />
              <span>Settings &amp; Backups</span>
            </button>

            <div className="dropdown-divider" />

            <button
              type="button"
              className="dropdown-item danger"
              onClick={() => { onLogout(); setMenuOpen(false); }}
            >
              <LogOut size={14} />
              <span>Logout</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
