import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BarChart3,
  ChevronRight,
  FolderOpen,
  LayoutGrid,
  List,
  MousePointerClick,
  PanelLeft,
  PanelRight,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { Theme, ToastKind } from '../types';
import type { ScanModel } from '../lib/model';
import { formatBytes, formatPercent } from '../lib/format';
import TitleBar, { ThemeToggle } from './TitleBar';
import FolderTree from './FolderTree';
import StatsStrip from './StatsStrip';
import TreemapView from './TreemapView';
import ContentsView from './ContentsView';
import InsightsView from './InsightsView';
import Inspector from './Inspector';
import ConfirmDialog, { categoryDetailLine } from './ConfirmDialog';

type TabId = 'treemap' | 'contents' | 'insights';

interface ResultsViewProps {
  model: ScanModel;
  revision: number;
  theme: Theme;
  onToggleTheme: () => void;
  onGoHome: () => void;
  onModelChanged: () => void;
  addToast: (message: string, kind?: ToastKind) => void;
}

const TABS: { id: TabId; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'treemap', label: 'Treemap', icon: LayoutGrid },
  { id: 'contents', label: 'Contents', icon: List },
  { id: 'insights', label: 'Insights', icon: BarChart3 },
];

export default function ResultsView({
  model,
  revision,
  theme,
  onToggleTheme,
  onGoHome,
  onModelChanged,
  addToast,
}: ResultsViewProps) {
  const [currentFolder, setCurrentFolder] = useState(0);
  const [nav, setNav] = useState<{ stack: number[]; index: number }>({ stack: [0], index: 0 });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [tab, setTab] = useState<TabId>('treemap');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [query, setQuery] = useState('');
  const [pendingTrash, setPendingTrash] = useState<number | null>(null);
  const [trashing, setTrashing] = useState(false);

  const deferredQuery = useDeferredValue(query);
  const tabBeforeSearchRef = useRef<TabId | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const crumbsRef = useRef<HTMLDivElement>(null);

  const searchTyping = query.trim().length > 0;
  const activeTab: TabId = searchTyping ? 'contents' : tab;

  /* ---------------- Search box ---------------- */

  const handleQueryChange = (value: string) => {
    const wasActive = query.trim().length > 0;
    const nowActive = value.trim().length > 0;
    if (!wasActive && nowActive) {
      tabBeforeSearchRef.current = tab;
      setTab('contents');
    } else if (wasActive && !nowActive) {
      const prev = tabBeforeSearchRef.current;
      tabBeforeSearchRef.current = null;
      if (prev) setTab(prev);
    }
    setQuery(value);
  };

  const clearSearch = () => handleQueryChange('');

  const handleTabChange = (next: TabId) => {
    if (searchTyping) {
      tabBeforeSearchRef.current = null;
      setQuery('');
    }
    setTab(next);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  /* ---------------- Navigation ---------------- */

  const navigateTo = useCallback(
    (id: number, select: number | null = null) => {
      if (!model.isAlive(id)) return;
      if (id === currentFolder) {
        setSelectedId(select);
        if (select !== null) setInspectorOpen(true);
        return;
      }
      setCurrentFolder(id);
      setSelectedId(select);
      if (select !== null) setInspectorOpen(true);
      setNav((prev) => {
        const stack = [...prev.stack.slice(0, prev.index + 1), id];
        return { stack, index: stack.length - 1 };
      });
    },
    [model, currentFolder],
  );

  const goBack = () => {
    if (nav.index <= 0) return;
    setCurrentFolder(nav.stack[nav.index - 1]);
    setSelectedId(null);
    setNav({ ...nav, index: nav.index - 1 });
  };

  const goForward = () => {
    if (nav.index >= nav.stack.length - 1) return;
    setCurrentFolder(nav.stack[nav.index + 1]);
    setSelectedId(null);
    setNav({ ...nav, index: nav.index + 1 });
  };

  const goUp = () => {
    if (currentFolder === 0) return;
    navigateTo(model.parentOf(currentFolder), null);
  };

  const handleEnterFolder = useCallback(
    (id: number) => {
      navigateTo(id, null);
    },
    [navigateTo],
  );

  const handleSelect = useCallback((id: number | null) => {
    setSelectedId(id);
    if (id !== null) setInspectorOpen(true);
  }, []);

  const handleReveal = useCallback(
    (id: number) => {
      window.sizeTree?.revealItem(model.pathOf(id));
    },
    [model],
  );

  const handleOpen = useCallback(
    async (id: number) => {
      const api = window.sizeTree;
      if (!api) return;
      const error = await api.openPath(model.pathOf(id));
      if (error) addToast(`Couldn’t open “${model.nameOf(id)}”: ${error}`, 'error');
    },
    [model, addToast],
  );

  const handleCopyPath = useCallback(
    async (text: string) => {
      try {
        const ok = await window.sizeTree?.copyText(text);
        if (ok === false) throw new Error('copy failed');
        addToast('Path copied to clipboard', 'success');
      } catch {
        addToast('Couldn’t copy the path to the clipboard', 'error');
      }
    },
    [addToast],
  );

  const handleOpenSearchResult = useCallback(
    (id: number) => {
      if (!model.isAlive(id)) return;
      const isFolder = model.kindOf(id) === 'folder';
      const targetFolder = isFolder ? id : model.parentOf(id);
      const previousTab = tabBeforeSearchRef.current;
      tabBeforeSearchRef.current = null;
      setQuery('');
      setTab(isFolder ? (previousTab && previousTab !== 'contents' ? previousTab : 'treemap') : 'contents');
      navigateTo(targetFolder, isFolder ? null : id);
      if (!isFolder) setInspectorOpen(true);
    },
    [model, navigateTo],
  );

  const handleOpenLargest = useCallback(
    (fileId: number) => {
      if (!model.isAlive(fileId)) return;
      const parent = model.parentOf(fileId);
      tabBeforeSearchRef.current = null;
      setQuery('');
      setTab('contents');
      navigateTo(parent, fileId);
      setInspectorOpen(true);
    },
    [model, navigateTo],
  );

  /* ---------------- Breadcrumbs ---------------- */

  const crumbs = useMemo(() => model.pathIds(currentFolder), [model, currentFolder, revision]);

  useEffect(() => {
    const el = crumbsRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [currentFolder, searchTyping, revision]);

  /* ---------------- Trash flow ---------------- */

  const handleRequestTrash = useCallback((id: number) => {
    if (id !== 0) setPendingTrash(id);
  }, []);

  const handleConfirmTrash = async () => {
    if (pendingTrash === null || trashing) return;
    const id = pendingTrash;
    const api = window.sizeTree;
    if (!api || !model.isAlive(id) || id === 0) {
      setPendingTrash(null);
      return;
    }

    setTrashing(true);
    const nodePath = model.pathOf(id);
    const nodeName = model.nameOf(id);
    const nodeSize = model.sizeOf(id);
    const result = await api.trashItem(nodePath);
    setTrashing(false);

    if (!result.ok) {
      addToast(result.error || 'Windows could not move that item to the Recycle Bin.', 'error');
      setPendingTrash(null);
      return;
    }

    const parent = model.parentOf(id);
    const currentAffected = model.covers(id, currentFolder);
    const selectedAffected = selectedId !== null && model.covers(id, selectedId);

    model.removeNode(id);
    onModelChanged();

    let nextFolder = currentFolder;
    let nextSelected = selectedId;
    if (currentAffected) {
      nextFolder = parent >= 0 && model.isAlive(parent) ? parent : 0;
      nextSelected = null;
    } else if (selectedAffected) {
      nextSelected = null;
    }

    setCurrentFolder(nextFolder);
    setSelectedId(nextSelected);
    setNav((prev) => {
      if (currentAffected) return { stack: [nextFolder], index: 0 };
      const before = prev.stack.slice(0, prev.index + 1).filter((nodeId) => model.isAlive(nodeId));
      const after = prev.stack.slice(prev.index + 1).filter((nodeId) => model.isAlive(nodeId));
      const stack = [...before, ...after];
      return {
        stack: stack.length ? stack : [nextFolder],
        index: Math.max(0, before.length - 1),
      };
    });

    setPendingTrash(null);
    addToast(`Moved “${nodeName}” to the Recycle Bin · ${formatBytes(nodeSize)} reclaimed`, 'success');
  };

  /* ---------------- Derived display data ---------------- */

  const currentFolderSize = model.sizeOf(currentFolder);
  const scopeName = currentFolder === 0 ? model.rootName : model.nameOf(currentFolder);

  const pendingData = useMemo(() => {
    if (pendingTrash === null || !model.isAlive(pendingTrash)) return null;
    const isFolder = model.kindOf(pendingTrash) === 'folder';
    const category = isFolder ? 'folder' : model.categoryOf(pendingTrash);
    const detail = categoryDetailLine(
      category,
      model.extensionOf(pendingTrash),
      formatBytes(model.sizeOf(pendingTrash)),
      model.fileCountOf(pendingTrash),
      model.folderCountOf(pendingTrash),
      isFolder,
    );
    return {
      name: model.nameOf(pendingTrash),
      path: model.pathOf(pendingTrash),
      category,
      isFolder,
      detail,
    };
  }, [pendingTrash, model, revision]);

  const inspectorTarget =
    selectedId !== null && model.isAlive(selectedId) ? selectedId : currentFolder;
  const inspectorSelected = selectedId !== null && inspectorTarget === selectedId;

  const tabHint = searchTyping
    ? 'Double-click a row to jump to its folder'
    : tab === 'treemap'
      ? 'Click a folder tile to drill in'
      : tab === 'contents'
        ? 'Double-click a row to open'
        : 'A closer look at the current folder';

  return (
    <div className="screen results-screen">
      <TitleBar
        center={
          <div className={`search-box${query ? ' has-text' : ''}`}>
            <Search size={15} className="search-ico" />
            <input
              ref={searchInputRef}
              value={query}
              onChange={(event) => handleQueryChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault();
                  if (query) handleQueryChange('');
                  else searchInputRef.current?.blur();
                }
              }}
              placeholder="Search files and folders…"
              aria-label="Search scanned files and folders"
              spellCheck={false}
              autoComplete="off"
            />
            {query ? (
              <button
                type="button"
                className="search-clear"
                onClick={clearSearch}
                title="Clear search"
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            ) : (
              <kbd className="search-kbd">Ctrl K</kbd>
            )}
          </div>
        }
        actions={
          <>
            <button
              type="button"
              className={`tb-icon-btn${sidebarOpen ? ' is-on' : ''}`}
              onClick={() => setSidebarOpen((open) => !open)}
              title={sidebarOpen ? 'Hide folder sidebar' : 'Show folder sidebar'}
              aria-label={sidebarOpen ? 'Hide folder sidebar' : 'Show folder sidebar'}
              aria-pressed={sidebarOpen}
            >
              <PanelLeft size={17} />
            </button>
            <button
              type="button"
              className={`tb-icon-btn${inspectorOpen ? ' is-on' : ''}`}
              onClick={() => setInspectorOpen((open) => !open)}
              title={inspectorOpen ? 'Hide inspector' : 'Show inspector'}
              aria-label={inspectorOpen ? 'Hide inspector' : 'Show inspector'}
              aria-pressed={inspectorOpen}
            >
              <PanelRight size={17} />
            </button>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <span className="tb-divider" />
            <button type="button" className="tb-new-btn" onClick={onGoHome} title="Start a new scan (Ctrl+N)">
              <Plus size={15} />
              New scan
            </button>
          </>
        }
      />

      <div className="results-body">
        {sidebarOpen && (
          <FolderTree
            model={model}
            revision={revision}
            currentFolder={currentFolder}
            onNavigate={(id) => navigateTo(id, null)}
            onCollapse={() => setSidebarOpen(false)}
          />
        )}

        <main className="workspace">
          <StatsStrip model={model} revision={revision} />

          <section className="work-panel">
            <div className="work-tabs">
              <div className="tabs" role="tablist" aria-label="Analysis views">
                {TABS.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === id}
                    className={`tab${activeTab === id ? ' is-active' : ''}`}
                    onClick={() => handleTabChange(id)}
                  >
                    <Icon size={15} />
                    {label}
                  </button>
                ))}
              </div>
              <span className="tab-hint">
                <MousePointerClick size={13} />
                {tabHint}
              </span>
            </div>

            <div className="work-toolbar">
              <div className="nav-btns">
                <button
                  type="button"
                  className="icon-btn"
                  disabled={nav.index <= 0}
                  onClick={goBack}
                  title="Back"
                  aria-label="Go back"
                >
                  <ArrowLeft size={16} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  disabled={nav.index >= nav.stack.length - 1}
                  onClick={goForward}
                  title="Forward"
                  aria-label="Go forward"
                >
                  <ArrowRight size={16} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  disabled={searchTyping || currentFolder === 0}
                  onClick={goUp}
                  title="Go up one level"
                  aria-label="Go up one level"
                >
                  <ArrowUp size={16} />
                </button>
              </div>

              <div className="toolbar-crumbs" ref={crumbsRef}>
                {searchTyping ? (
                  <div className="search-scope">
                    <Search size={14} />
                    <span>
                      Search results for <strong>“{query.trim()}”</strong>
                    </span>
                  </div>
                ) : (
                  <nav className="breadcrumbs" aria-label="Current folder path">
                    {crumbs.map((id, index) => {
                      const last = index === crumbs.length - 1;
                      const label = id === 0 ? model.rootName : model.nameOf(id);
                      return (
                        <span className="crumb-wrap" key={id}>
                          {index > 0 && <ChevronRight size={13} className="crumb-sep" />}
                          {last ? (
                            <span className="crumb is-current" title={model.pathOf(id)}>{label}</span>
                          ) : (
                            <button
                              type="button"
                              className="crumb"
                              onClick={() => navigateTo(id, null)}
                              title={model.pathOf(id)}
                            >
                              {label}
                            </button>
                          )}
                        </span>
                      );
                    })}
                  </nav>
                )}
              </div>

              {!searchTyping && (
                <div className="scope-pill" title={`Size of ${scopeName}`}>
                  <FolderOpen size={13} />
                  <strong>{formatBytes(currentFolderSize)}</strong>
                  <span>{formatPercent(currentFolderSize / Math.max(1, model.totalSize))} of scan</span>
                </div>
              )}
            </div>

            <div className="work-view">
              {activeTab === 'treemap' && (
                <TreemapView
                  model={model}
                  revision={revision}
                  currentFolder={currentFolder}
                  selectedId={selectedId}
                  onNavigate={(id) => navigateTo(id, null)}
                  onSelect={handleSelect}
                />
              )}
              {activeTab === 'contents' && (
                <ContentsView
                  model={model}
                  revision={revision}
                  currentFolder={currentFolder}
                  selectedId={selectedId}
                  query={deferredQuery}
                  onSelect={handleSelect}
                  onEnterFolder={handleEnterFolder}
                  onOpenFile={handleOpen}
                  onOpenSearchResult={handleOpenSearchResult}
                  onReveal={handleReveal}
                  onClearSearch={clearSearch}
                />
              )}
              {activeTab === 'insights' && (
                <InsightsView
                  model={model}
                  revision={revision}
                  currentFolder={currentFolder}
                  onNavigateFolder={handleEnterFolder}
                  onOpenLargest={handleOpenLargest}
                />
              )}
            </div>
          </section>
        </main>

        {inspectorOpen && (
          <Inspector
            model={model}
            revision={revision}
            targetId={inspectorTarget}
            selected={inspectorSelected}
            onClearSelection={() => setSelectedId(null)}
            onEnterFolder={handleEnterFolder}
            onOpen={handleOpen}
            onReveal={handleReveal}
            onRequestTrash={handleRequestTrash}
            onCopyPath={handleCopyPath}
          />
        )}
      </div>

      {pendingData && (
        <ConfirmDialog
          name={pendingData.name}
          path={pendingData.path}
          category={pendingData.category}
          isFolder={pendingData.isFolder}
          detailLine={pendingData.detail}
          busy={trashing}
          onCancel={() => {
            if (!trashing) setPendingTrash(null);
          }}
          onConfirm={handleConfirmTrash}
        />
      )}
    </div>
  );
}
