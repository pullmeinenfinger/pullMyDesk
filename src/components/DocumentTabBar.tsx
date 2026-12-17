import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Columns2,
  CopyPlus,
  FilePlus,
  FileText,
  LayoutTemplate,
  Plus,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { OpenDocumentTab } from '../types/pdf';
import { useUiPreferences } from '../i18n/I18nContext';

interface DocumentTabBarProps {
  tabs: OpenDocumentTab[];
  activeTabId: string;
  splitViewOpen: boolean;
  canSwapPanes: boolean;
  embedded?: boolean;
  hideRightControls?: boolean;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onDuplicateTab: (tabId: string) => void;
  onReorderTabs: (fromId: string, toId: string) => void;
  onOpenNewTabClick: () => void;
  onCreateBlankTab: () => void;
  onOpenTemplateStudio?: () => void;
  onToggleSplitView: () => void;
  onSwapSplitPanes: () => void;
  onDropFilesIntoNewTabs?: (files: File[]) => void;
}

export const DocumentTabBar: React.FC<DocumentTabBarProps> = ({
  tabs,
  activeTabId,
  splitViewOpen,
  canSwapPanes,
  embedded = false,
  hideRightControls = false,
  onSelectTab,
  onCloseTab,
  onDuplicateTab,
  onReorderTabs,
  onOpenNewTabClick,
  onCreateBlankTab,
  onOpenTemplateStudio,
  onToggleSplitView,
  onSwapSplitPanes,
  onDropFilesIntoNewTabs,
}) => {
  const { t, fmt } = useUiPreferences();
  const [dragTabId, setDragTabId] = useState<string | null>(null);
  const [dragOverTabId, setDragOverTabId] = useState<string | null>(null);
  const [isFileDropOver, setIsFileDropOver] = useState<boolean>(false);

  return (
    <div
      className={`doc-tab-bar ${embedded ? 'embedded' : ''} ${isFileDropOver ? 'file-drop-over' : ''}`}
      role="tablist"
      aria-label={t.tabExtraBarAriaLabel}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsFileDropOver(true);
        }
      }}
      onDragLeave={() => setIsFileDropOver(false)}
      onDrop={(e) => {
        setIsFileDropOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0 && onDropFilesIntoNewTabs) {
          e.preventDefault();
          e.stopPropagation();
          onDropFilesIntoNewTabs(Array.from(e.dataTransfer.files));
        }
      }}
    >
      <div className="doc-tab-scroll">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const isOver = dragOverTabId === tab.id && dragTabId !== tab.id;
          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              draggable
              className={`doc-tab-item ${isActive ? 'active' : ''} ${isOver ? 'drag-over' : ''}`}
              title={
                tab.isDirty
                  ? fmt(t.tabExtraTabDirtyTitle, { fileName: tab.fileName, count: tab.pageCount })
                  : fmt(t.tabExtraTabTitle, { fileName: tab.fileName, count: tab.pageCount })
              }
              onClick={() => {
                onSelectTab(tab.id);
              }}
              onMouseDown={(e) => {
                // Middle-click closes tab
                if (e.button === 1) {
                  e.preventDefault();
                  onCloseTab(tab.id);
                }
              }}
              onDragStart={() => setDragTabId(tab.id)}
              onDragOver={(e) => {
                if (dragTabId && dragTabId !== tab.id) {
                  e.preventDefault();
                  setDragOverTabId(tab.id);
                }
              }}
              onDrop={(e) => {
                if (dragTabId && dragTabId !== tab.id) {
                  e.preventDefault();
                  e.stopPropagation();
                  onReorderTabs(dragTabId, tab.id);
                }
                setDragTabId(null);
                setDragOverTabId(null);
              }}
              onDragEnd={() => {
                setDragTabId(null);
                setDragOverTabId(null);
              }}
            >
              {tab.verifiedSignatureCount > 0 ? (
                tab.hasTamperedSignature ? (
                  <ShieldAlert size={13} className="doc-tab-ico danger" />
                ) : (
                  <ShieldCheck size={13} className="doc-tab-ico verified" />
                )
              ) : (
                <FileText size={13} className="doc-tab-ico" />
              )}

              <span className="doc-tab-name">{tab.fileName}</span>
              <span className="doc-tab-pages">{tab.pageCount}</span>

              {tab.isDirty && (
                <span className="doc-tab-dirty-dot" title={t.tabExtraModifiedSession} />
              )}

              <button
                type="button"
                className="doc-tab-close-btn"
                title={t.tabClose}
                aria-label={`${t.tabClose}: ${tab.fileName}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tab.id);
                }}
              >
                <X size={12} />
              </button>
            </div>
          );
        })}

        <div className="doc-tab-add-cluster">
          <button
            type="button"
            className="doc-tab-action-btn"
            onClick={onOpenNewTabClick}
            title={t.tabExtraOpenNewTitle}
          >
            <Plus size={14} />
          </button>
          <button
            type="button"
            className="doc-tab-action-btn"
            onClick={onCreateBlankTab}
            title={t.tabNewBlank}
          >
            <FilePlus size={13} />
          </button>
          {onOpenTemplateStudio && (
            <button
              type="button"
              className="doc-tab-action-btn"
              onClick={onOpenTemplateStudio}
              title={t.tabNewFromTemplate}
              aria-label={t.tabNewFromTemplate}
            >
              <LayoutTemplate size={13} />
            </button>
          )}
          <button
            type="button"
            className="doc-tab-action-btn hide-xs"
            onClick={() => onDuplicateTab(activeTabId)}
            title={t.tabDuplicate}
          >
            <CopyPlus size={13} />
          </button>
        </div>
      </div>

      {!hideRightControls && (
        <div className="doc-tab-bar-right">
          {splitViewOpen && canSwapPanes && (
            <button
              type="button"
              className="doc-tab-split-btn"
              onClick={onSwapSplitPanes}
              title={t.tabExtraSwapSplitTitle}
            >
              <ArrowLeftRight size={13} />
              <span className="hide-sm">{t.splitSwapPanes}</span>
            </button>
          )}
          <button
            type="button"
            className={`doc-tab-split-btn ${splitViewOpen ? 'active' : ''}`}
            onClick={onToggleSplitView}
            title={splitViewOpen ? t.tabExtraSplitCloseTitle : t.tabExtraSplitOpenTitle}
          >
            <Columns2 size={14} />
            <span className="hide-xs">{splitViewOpen ? t.splitCloseBtn : t.splitViewBtn}</span>
          </button>
        </div>
      )}
    </div>
  );
};
