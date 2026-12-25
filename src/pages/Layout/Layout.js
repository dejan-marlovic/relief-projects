import GuidanceNote from "../../components/GuidanceNote/GuidanceNote";
import ActionButton from "../../components/ActionButton/ActionButton";
import { OpenEditorProvider } from "../../context/OpenEditorContext";
import SearchableSelect from "../../components/SearchableSelect/SearchableSelect";
import { isArchivedProject, visibleProjects } from "../../utils/projectArchive";
import { DEFAULT_TITLE, DEFAULT_SUBTITLE } from "../../utils/brandingText";
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import styles from "./Layout.module.scss";
import { ProjectContext } from "../../context/ProjectContext";
import { FiLogOut, FiLayers } from "react-icons/fi";
import { useBranding } from "../../context/BrandingContext";
import { useAuth } from "../../context/AuthContext";
import { UnsavedChangesContext } from "../../context/UnsavedChangesContext";

import useMediaQuery from "../../hooks/useMediaQuery";
import MobileTileNavigation from "../../components/MobileTileNavigation/MobileTileNavigation";
import NavigationGroup from "./NavigationGroup";

const Layout = () => {
  const isPhone = useMediaQuery("(max-width: 700px)");
  const [openGroup, setOpenGroup] = useState(null);
  const [showArchivedProjects, setShowArchivedProjects] = useState(false);
  const closeGroup = useCallback(() => setOpenGroup(null), []);
  const location = useLocation();
  const navigate = useNavigate();
  const { logoUrl, applicationTitle = DEFAULT_TITLE, applicationSubtitle = DEFAULT_SUBTITLE } = useBranding();
  React.useEffect(() => { document.title = applicationTitle; }, [applicationTitle]);
  const { clearAuth, hasRole, hasAnyRole } = useAuth();
  const [unsavedChangeKeys, setUnsavedChangeKeys] = useState(() => new Set());
  const hasUnsavedChanges = unsavedChangeKeys.size > 0;

  const setUnsavedChange = useCallback((key, isUnsaved) => {
    setUnsavedChangeKeys((current) => {
      const alreadyTracked = current.has(key);
      if (alreadyTracked === isUnsaved) return current;
      const next = new Set(current);
      if (isUnsaved) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);

  const confirmDiscardUnsavedChanges = useCallback(
    () =>
      !hasUnsavedChanges ||
      window.confirm(
        "You have unsaved changes. Leave this page without saving them?",
      ),
    [hasUnsavedChanges],
  );

  const unsavedChangesContextValue = useMemo(
    () => ({
      setUnsavedChange,
      hasUnsavedChanges,
      confirmDiscardUnsavedChanges,
    }),
    [confirmDiscardUnsavedChanges, hasUnsavedChanges, setUnsavedChange],
  );

  const { projects, selectedProjectId, setSelectedProjectId } =
    useContext(ProjectContext);

  const selectedProject = projects?.find(
    (project) => String(project.id) === String(selectedProjectId)
  );
  const projectTabLabel =
    selectedProject?.projectName || selectedProject?.name || "Project";

  const handleSelectChange = (e) => {
    if (
      String(e.target.value) !== String(selectedProjectId) &&
      !confirmDiscardUnsavedChanges()
    ) {
      return;
    }
    setSelectedProjectId(e.target.value);
  };

  const handleLogout = () => {
    if (!confirmDiscardUnsavedChanges()) return;
    clearAuth();
    localStorage.removeItem("selectedProjectId");
    navigate("/login");
  };

  useEffect(() => {
    const token = localStorage.getItem("authToken");
    if (!token) navigate("/login");
  }, [navigate]);

  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;
    const warnBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [hasUnsavedChanges]);

  const isRegisterPage = location.pathname === "/register-project";
  const isStatisticsPage = location.pathname === "/statistics";
  const isTravelSchedulePage = location.pathname === "/travel-schedule";
  const isOperationalGuidePage = location.pathname === "/operational-guide";
  const isAboutPage = location.pathname === "/about";
  const usesInternalTableScroll = [
    "/transactions",
    "/payments",
    "/signatures",
    "/recipients",
  ].includes(location.pathname);

  // ✅ NEW: Admin page is global (no project context needed)
  const isAdminPage = location.pathname.startsWith("/admin");

  // ✅ hide selector where project context is not needed
  const hideSelector =
    isRegisterPage ||
    isStatisticsPage ||
    isTravelSchedulePage ||
    isOperationalGuidePage ||
    isAboutPage ||
    isAdminPage;

  const isActive = (path) => location.pathname === path || (path === "/project" && location.pathname === "/") ||
    (path === "/admin" && location.pathname.startsWith("/admin/"));

  const navigationItems = [
    ["/project", projectTabLabel],
    ["/budgets", "Budgets"],
    ["/transactions", "Transactions"],
    ["/payments", "Payments"],
    ["/signatures", "Signatures"],
    ["/recipients", "Recipients"],
    ["/organizations", "Organizations"],
    ["/documents", "Documents"],
    ["/follow-ups", "Follow-ups"],
    ["/risks", "Risks"],
    ["/results", "Results"],
    ["/findings-lessons", "Findings & lessons"],
    ["/travel", "Travel"],
    ["/assessment", "Assessment"],
    ["/statistics", "Statistics"],
    ["/travel-schedule", "Travel schedule"],
    ["/register-project", "New Project"],
    ["/operational-guide", "Guide"],
    ["/about", "About"],
    ["/admin", "Admin"],
  ].filter(([path]) => {
    if (path === "/admin") return hasRole("ADMIN");
    if (path === "/register-project") return hasAnyRole("ADMIN", "PROJECT_MANAGER");
    return true;
  });

  const currentPage = navigationItems.find(([path]) => isActive(path))?.[0] || "";

  const categories = [
    { label: "Finance", paths: ["/budgets", "/transactions", "/payments", "/signatures", "/recipients"] },
    // Future travel and assessment pages can join this group when implemented.
    { label: "Project work", paths: ["/assessment", "/documents", "/follow-ups", "/risks", "/results", "/findings-lessons", "/travel", "/organizations"] },
    { label: "Overview", paths: ["/statistics", "/travel-schedule"] },
    { label: "Help", paths: ["/operational-guide", "/about"] },
  ].map(group => ({ ...group, items: navigationItems.filter(([path]) => group.paths.includes(path)) }));

  const contentRef = useRef(null);
  const pageItems = [navigationItems.find(([path]) => path === "/project"), navigationItems.find(([path]) => path === "/register-project"), ...categories.flatMap(group => group.items), navigationItems.find(([path]) => path === "/admin")].filter(Boolean);
  const pageIndex = pageItems.findIndex(([path]) => path === currentPage);
  const movePage = direction => {
    const next = pageIndex >= 0 && pageItems[pageIndex + direction];
    if (next && confirmDiscardUnsavedChanges()) navigate(next[0]);
  };

  useEffect(() => { setOpenGroup(null); }, [location.pathname, isPhone]);

  return (
    <div
      className={`${styles.layoutShell} ${
        usesInternalTableScroll ? styles.fixedTableViewport : ""
      }`}
    >
      <header className={styles.headerBar}>
        <div className={styles.headerTitleBlock}>
          <div className={styles.brandRow}>
            <FiLayers className={styles.brandIcon} />
            <h1 className={styles.headerTitle}>
              {applicationTitle === DEFAULT_TITLE
                ? <><span className={styles.headerTitleAccent}>Relief</span> Projects</>
                : applicationTitle}
            </h1>
          </div>
          {applicationSubtitle && <p className={styles.headerSubtitle}>{applicationSubtitle}</p>}
        </div>

        <GuidanceNote className={styles.projectContextNote} aria-label="Project context" title={isTravelSchedulePage ? "Across projects" : selectedProject ? "Your selected project" : "Project context"}>
            <p>
              {isTravelSchedulePage ? "The travel schedule uses its own project and date filters. Opening a request selects its project and takes you to Travel." : <>Most tabs show data for your selected project, including budgets,
              transactions and payment orders. {hideSelector
                ? "Use the Project selector on a project page to switch projects. This page is not filtered by that selection."
                : "Use the Project selector to switch projects."}</>}
            </p>
        </GuidanceNote>

        <div className={styles.headerRight}>
          {!hideSelector && (
            <div className={styles.selectorInline}>
              <label htmlFor="layout-project" className={styles.selectorLabel}>Project</label>
              <div className={styles.selectorControl}>
              <SearchableSelect
                id="layout-project"
                value={selectedProjectId}
                onChange={handleSelectChange}
                className={styles.selectInput}
              >
                {!selectedProjectId && <option value="" disabled>Choose a project</option>}
                {visibleProjects(projects, showArchivedProjects, selectedProjectId).map((project) => (
                  <option key={project.id} value={project.id} data-muted={isArchivedProject(project) ? "true" : undefined} className={isArchivedProject(project) ? styles.archivedProject : undefined}>
                    {project.projectName}{isArchivedProject(project) ? " — Archived" : ""}
                  </option>
                ))}
              </SearchableSelect>
              </div>
              <div className={styles.selectorExtras}>
              <label className={styles.archiveToggle}>
                <input type="checkbox" checked={showArchivedProjects} onChange={event => setShowArchivedProjects(event.target.checked)} />
                Show archived projects
              </label>
              {isArchivedProject(selectedProject) && <small className={styles.archiveNotice}>Archived project — read only. Unarchive in Closeout & archive to edit.{!showArchivedProjects && " It remains selected until you choose another project."}</small>}
              </div>
            </div>
          )}

          <ActionButton
            type="button"
            className={styles.logoutIcon}
            onClick={handleLogout}
            aria-label="Logout"
          >
            <FiLogOut />
          </ActionButton>
        </div>
        <div className={styles.logoWrap}>
          <img
            src={logoUrl}
            alt={`${applicationTitle} logo`}
            className={styles.logo}
            onError={(event) => {
              event.currentTarget.onerror = null;
              event.currentTarget.src = "/logo.png";
            }}
          />
        </div>
      </header>

      <nav className={styles.nav} aria-label="Main navigation">
        {!isPhone && <div className={styles.navigationLabel}><FiLayers aria-hidden="true" /> Navigation</div>}
        {isPhone ? (
          <div className={styles.pagePicker}>
            <label htmlFor="layout-page" className={styles.selectorLabel}>Current page</label>
            <SearchableSelect
              id="layout-page"
              className={styles.selectInput}
              value={currentPage}
              onChange={(event) => {
                const nextPage = event.target.value;
                if (nextPage !== currentPage && confirmDiscardUnsavedChanges()) navigate(nextPage);
              }}
            >
              {!currentPage && <option value="" disabled>Select page</option>}
              <option value="/project">{projectTabLabel}</option>
              {hasAnyRole("ADMIN", "PROJECT_MANAGER") && <option value="/register-project">New Project</option>}
              {categories.map(group => <optgroup key={group.label} label={group.label}>{group.items.map(([path, label]) => <option key={path} value={path}>{label}</option>)}</optgroup>)}
              {hasRole("ADMIN") && <option value="/admin">Admin</option>}
            </SearchableSelect>
            <div data-action-group="header" className={styles.pageActions} aria-label="Page navigation">
              <ActionButton type="button" disabled={pageIndex <= 0} onClick={() => movePage(-1)}>← Previous page</ActionButton>
              <ActionButton type="button" disabled={pageIndex < 0 || pageIndex >= pageItems.length - 1} onClick={() => movePage(1)}>Next page →</ActionButton>
            </div>
          </div>
        ) : (
        <ul className={styles.tabList}>
          {navigationItems.filter(([path]) => path === "/project").map(([path, label]) => {
            const isAdminTab = path === "/admin";
            const isProjectTab = path === "/project";

            return (
              <li key={path} className={styles.tabItem}>
                <Link
                  to={path}
                  aria-current={isActive(path) ? "page" : undefined}
                  title={isProjectTab ? `${label} — Currently selected project. Most tabs show data for this project.` : undefined}
                  aria-label={isProjectTab ? label : undefined}
                  onClick={(event) => {
                    if (
                      !isActive(path) &&
                      !confirmDiscardUnsavedChanges()
                    ) {
                      event.preventDefault();
                    }
                  }}
                  className={`${styles.tabLink} ${
                    isActive(path) ? styles.active : ""
                  } ${isAdminTab ? styles.adminTab : ""} ${
                    isProjectTab ? styles.projectTab : ""
                  }`}
                >
                  {isProjectTab ? (
                    <>
                      <span className={styles.projectTabName}>{label}</span>
                      <span className={styles.projectTabSubtitle}>Selected project</span>
                    </>
                  ) : label}
                </Link>
              </li>
            );
            })}
          {categories.map(group => <NavigationGroup key={group.label} {...group} isActive={isActive} open={openGroup === group.label} onToggle={() => setOpenGroup(current => current === group.label ? null : group.label)} onClose={closeGroup} confirmNavigation={confirmDiscardUnsavedChanges} />)}
          {hasAnyRole("ADMIN", "PROJECT_MANAGER") && <li className={styles.tabItem}><Link to="/register-project" className={`${styles.tabLink} ${isActive("/register-project") ? styles.active : ""}`} aria-current={isActive("/register-project") ? "page" : undefined} onClick={event => { if (!isActive("/register-project") && !confirmDiscardUnsavedChanges()) event.preventDefault(); }}>New Project</Link></li>}
          {hasRole("ADMIN") && <li className={styles.tabItem}><Link to="/admin" className={`${styles.tabLink} ${styles.adminTab} ${isActive("/admin") ? styles.active : ""}`} aria-current={isActive("/admin") ? "page" : undefined} onClick={event => { if (!isActive("/admin") && !confirmDiscardUnsavedChanges()) event.preventDefault(); }}>Admin</Link></li>}
        </ul>
        )}
      </nav>

      <OpenEditorProvider><main ref={contentRef} className={styles.content}>
        <UnsavedChangesContext.Provider value={unsavedChangesContextValue}>
          <Outlet />
        </UnsavedChangesContext.Provider>
      </main></OpenEditorProvider>
      {isPhone && <MobileTileNavigation rootRef={contentRef} route={`${location.pathname}:${selectedProjectId}`} />}
    </div>
  );
};

export default Layout;
