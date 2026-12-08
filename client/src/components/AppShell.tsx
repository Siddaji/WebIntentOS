import { useState } from "react";
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  History,
  LogOut,
  Menu,
  Search,
  Settings,
  X,
  type LucideIcon,
} from "lucide-react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import type { UserRole } from "../types/auth";

interface NavigationItem {
  label: string;
  path: string;
  icon: LucideIcon;
  roles: UserRole[];
}

const navigation: NavigationItem[] = [
  {
    label: "Overview",
    path: "/overview",
    icon: BarChart3,
    roles: ["ADMIN", "ANALYST", "VIEWER"],
  },
  {
    label: "Transactions",
    path: "/transactions",
    icon: ClipboardList,
    roles: ["ADMIN", "ANALYST", "VIEWER"],
  },
  {
    label: "Intent Workspace",
    path: "/intent",
    icon: Search,
    roles: ["ADMIN", "ANALYST"],
  },
  {
    label: "Execution History",
    path: "/executions",
    icon: History,
    roles: ["ADMIN", "ANALYST", "VIEWER"],
  },
  {
    label: "Reports",
    path: "/reports",
    icon: BarChart3,
    roles: ["ADMIN", "ANALYST", "VIEWER"],
  },
  {
    label: "Settings",
    path: "/settings",
    icon: Settings,
    roles: ["ADMIN", "ANALYST", "VIEWER"],
  },
];

const pageTitles: Record<string, string> = {
  "/overview": "Overview",
  "/transactions": "Transactions",
  "/intent": "Intent Workspace",
  "/executions": "Execution History",
  "/reports": "Reports",
  "/settings": "Settings",
};

function getPageTitle(pathname: string): string {
  if (pathname.startsWith("/transactions/")) return "Transaction detail";
  if (pathname.startsWith("/executions/")) return "Execution details";
  if (pathname.startsWith("/reports/")) return "Report details";
  return pageTitles[pathname] ?? "Overview";
}

export function AppShell() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!user) return null;

  const visibleNavigation = navigation.filter((item) =>
    item.roles.includes(user.role),
  );

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className={`app-shell ${collapsed ? "app-shell--collapsed" : ""}`}>
      {mobileOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside className={`sidebar ${mobileOpen ? "sidebar--open" : ""}`}>
        <div className="sidebar-brand">
          <span className="brand-mark" aria-hidden="true">W</span>
          <span className="brand-name">WebIntentOS</span>
          <button
            type="button"
            className="mobile-close"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Primary navigation">
          <span className="nav-section-label">Workspace</span>
          {visibleNavigation.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `nav-item ${isActive ? "nav-item--active" : ""}`
                }
                title={item.label}
                onClick={() => setMobileOpen(false)}
              >
                <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <button
          type="button"
          className="sidebar-collapse"
          onClick={() => setCollapsed((value) => !value)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          <span>{collapsed ? "Expand" : "Collapse"}</span>
        </button>

        <div className="sidebar-profile">
          <span className="profile-avatar" aria-hidden="true">
            {user.name
              .split(" ")
              .map((part) => part[0])
              .join("")
              .slice(0, 2)}
          </span>
          <div className="profile-copy">
            <strong>{user.name}</strong>
            <span className={`role-badge role-badge--${user.role.toLowerCase()}`}>
              {user.role}
            </span>
          </div>
          <button
            type="button"
            className="profile-menu"
            aria-label="Sign out"
            title="Sign out"
            onClick={handleLogout}
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>

      <section className="app-main">
        <header className="topbar">
          <div className="topbar-title">
            <button
              type="button"
              className="mobile-menu"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={20} />
            </button>
            <nav aria-label="Breadcrumb">
              <span>Workspace</span>
              <span aria-hidden="true">/</span>
              <strong>{getPageTitle(location.pathname)}</strong>
            </nav>
          </div>
          <div className="topbar-actions">
            <button type="button" className="topbar-signout" onClick={handleLogout}>
              Sign out
            </button>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </section>
    </div>
  );
}
