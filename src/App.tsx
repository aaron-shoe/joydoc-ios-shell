import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import type { AssetContext, ServiceTradePayload } from './types/assets';
import { defaultAssetContext, parseServiceTradePayload } from './types/assets';
import { addManualParentAsset } from './lib/taskPlanner';
import type { Joydoc } from './types/joydoc';
import type { ViewMode } from './components/ViewModeToggle';
import { parseJoydoc } from './lib/joydocParser';
import { addCollectionRow, downloadJoydoc, updateFieldValue } from './lib/joydocState';
import { PageDetailScreen, PageListScreen } from './components/FormScreens';
import { TaskDetailScreen, TaskHomeScreen } from './components/TaskScreens';

type Screen =
  | { kind: 'home' }
  | { kind: 'page'; pageId: string }
  | { kind: 'task'; taskId: string };

export default function App() {
  const [doc, setDoc] = useState<Joydoc | null>(null);
  const [assetContext, setAssetContext] = useState<AssetContext>(defaultAssetContext());
  const [viewMode, setViewMode] = useState<ViewMode>('pages');
  const [screen, setScreen] = useState<Screen>({ kind: 'home' });
  const [loadError, setLoadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const payloadInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void loadInitialData();
  }, []);

  const parsed = useMemo(() => (doc ? parseJoydoc(doc) : null), [doc]);

  const activePage = useMemo(() => {
    if (!parsed || screen.kind !== 'page') {
      return null;
    }
    return parsed.pages.find((page) => page.page._id === screen.pageId) ?? null;
  }, [parsed, screen]);

  async function loadInitialData() {
    try {
      const [formResponse, payloadResponse] = await Promise.all([
        fetch('/sample-form.json'),
        fetch('/sample-dispatch-payload.json'),
      ]);

      if (!formResponse.ok) {
        throw new Error(`Failed to load sample form (${formResponse.status})`);
      }

      const json = (await formResponse.json()) as Joydoc;
      setDoc(json);
      setLoadError(null);

      if (payloadResponse.ok) {
        const payload = (await payloadResponse.json()) as ServiceTradePayload;
        setAssetContext(parseServiceTradePayload(payload));
      }

      console.log('[joydoc-ios-shell] initial data loaded', { name: json.name, id: json._id });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown load error';
      setLoadError(message);
      console.error('[joydoc-ios-shell] initial load failed', message);
    }
  }

  const handleViewModeChange = useCallback((mode: ViewMode) => {
    setViewMode(mode);
    setScreen({ kind: 'home' });
  }, []);

  const handleLoadFile = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleLoadPayload = useCallback(() => {
    payloadInputRef.current?.click();
  }, []);

  const handleFileSelected = useCallback(async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    try {
      const text = await file.text();
      const json = JSON.parse(text) as Joydoc;
      setDoc(json);
      setScreen({ kind: 'home' });
      setLoadError(null);
      console.log('[joydoc-ios-shell] loaded joydoc from file', { name: json.name, fileName: file.name });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid JSON file';
      setLoadError(message);
      console.error('[joydoc-ios-shell] file load failed', message);
    } finally {
      event.target.value = '';
    }
  }, []);

  const handlePayloadSelected = useCallback(async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    try {
      const text = await file.text();
      const payload = JSON.parse(text) as ServiceTradePayload;
      setAssetContext(parseServiceTradePayload(payload));
      setScreen({ kind: 'home' });
      console.log('[joydoc-ios-shell] loaded servicetrade payload', { fileName: file.name });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid payload JSON';
      setLoadError(message);
      console.error('[joydoc-ios-shell] payload load failed', message);
    } finally {
      event.target.value = '';
    }
  }, []);

  const handleFieldChange = useCallback((fieldId: string, value: unknown) => {
    if (!doc) {
      return;
    }
    setDoc(updateFieldValue(doc, fieldId, value));
  }, [doc]);

  const handleExport = useCallback(() => {
    if (!doc) {
      return;
    }
    downloadJoydoc(doc);
  }, [doc]);

  const handleAddParentAsset = useCallback(() => {
    const name = window.prompt('Building or area name', 'North Wing');
    if (!name?.trim()) {
      return;
    }
    setAssetContext((current) => addManualParentAsset(current, name.trim()));
  }, []);

  const handleAddComponent = useCallback(
    (collectionId: string) => {
      if (!doc) {
        return;
      }

      const systemAssetId = assetContext.assets.find((asset) => asset.type === 'sprinkler_system')?.asset_id;
      setDoc(addCollectionRow(doc, collectionId, systemAssetId ? { system_asset_id: systemAssetId } : undefined));
    },
    [doc, assetContext.assets],
  );

  const renderHome = () => {
    if (!parsed) {
      return null;
    }

    if (viewMode === 'tasks') {
      return (
        <TaskHomeScreen
          parsed={parsed}
          assetContext={assetContext}
          viewMode={viewMode}
          onViewModeChange={handleViewModeChange}
          onOpenTask={(taskId) => setScreen({ kind: 'task', taskId })}
          onLoadPayload={handleLoadPayload}
          onAddParentAsset={handleAddParentAsset}
          onAddComponent={handleAddComponent}
          onExport={handleExport}
          onFieldChange={handleFieldChange}
        />
      );
    }

    return (
      <PageListScreen
        parsed={parsed}
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        onOpenPage={(pageId) => setScreen({ kind: 'page', pageId })}
        onLoadFile={handleLoadFile}
        onExport={handleExport}
        onFieldChange={handleFieldChange}
      />
    );
  };

  return (
    <div className="app-shell">
      <div className="device-frame">
        <div className="device-notch" />
        {loadError ? (
          <div className="ios-empty-state">
            <p>{loadError}</p>
            <button type="button" className="ios-button" onClick={() => void loadInitialData()}>
              Retry
            </button>
          </div>
        ) : null}

        {!parsed ? (
          <div className="ios-empty-state">Loading Joydoc…</div>
        ) : screen.kind === 'home' ? (
          renderHome()
        ) : screen.kind === 'page' && activePage ? (
          <PageDetailScreen
            parsed={parsed}
            page={activePage}
            onBack={() => setScreen({ kind: 'home' })}
            onDocChange={setDoc}
          />
        ) : screen.kind === 'task' ? (
          <TaskDetailScreen
            parsed={parsed}
            assetContext={assetContext}
            taskId={screen.taskId}
            onBack={() => setScreen({ kind: 'home' })}
            onDocChange={setDoc}
          />
        ) : (
          <div className="ios-empty-state">
            Not found.
            <button type="button" className="ios-button ios-button--plain" onClick={() => setScreen({ kind: 'home' })}>
              Back
            </button>
          </div>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        style={{ display: 'none' }}
        onChange={handleFileSelected}
      />
      <input
        ref={payloadInputRef}
        type="file"
        accept="application/json,.json"
        style={{ display: 'none' }}
        onChange={handlePayloadSelected}
      />
    </div>
  );
}
