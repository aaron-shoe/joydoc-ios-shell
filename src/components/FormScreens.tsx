import { useMemo } from 'react';
import type { ParsedJoydoc, ParsedPage } from '../types/joydoc';
import {
  addCollectionRow,
  removeCollectionRow,
  updateCollectionCell,
  updateFieldValue,
} from '../lib/joydocState';
import { isDisplayOnlyField, pageFieldCount } from '../lib/joydocParser';
import { FieldRenderer } from './fields/FieldRenderer';
import {
  IOSGroupedList,
  IOSLargeTitle,
  IOSListRow,
  IOSNavBar,
  IOSSafeArea,
  IOSSection,
} from './ios/IOSChrome';

import { FormSetupPanel } from './FormSetupPanel';
import type { ViewMode } from './ViewModeToggle';
import { ViewModeToggle } from './ViewModeToggle';

interface PageListScreenProps {
  parsed: ParsedJoydoc;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  onOpenPage: (pageId: string) => void;
  onLoadFile: () => void;
  onExport: () => void;
  onFieldChange: (fieldId: string, value: unknown) => void;
}

export function PageListScreen({
  parsed,
  viewMode,
  onViewModeChange,
  onOpenPage,
  onLoadFile,
  onExport,
  onFieldChange,
}: PageListScreenProps) {
  return (
    <div className="screen-content">
      <IOSNavBar
        title=""
        trailing={<button type="button" className="ios-nav-button" onClick={onExport}>Export</button>}
      />
      <IOSLargeTitle title={parsed.doc.name} subtitle={`${parsed.doc.type} · Joydoc backend`} />
      <div className="ios-scroll">
        <IOSSection>
          <ViewModeToggle mode={viewMode} onChange={onViewModeChange} />
        </IOSSection>

        <FormSetupPanel parsed={parsed} onFieldChange={onFieldChange} />

        <IOSSection title="Sections">
          <IOSGroupedList>
            {parsed.pages.map((page) => (
              <IOSListRow
                key={page.page._id}
                label={page.page.name}
                value={<span className="ios-badge">{pageFieldCount(page)}</span>}
                chevron
                onClick={() => onOpenPage(page.page._id)}
              />
            ))}
          </IOSGroupedList>
        </IOSSection>

        {parsed.pages.some((page) => page.repeatField) ? (
          <IOSSection title="Repeat Pages">
            <IOSGroupedList>
              {parsed.pages
                .filter((page) => page.repeatField)
                .map((page) => (
                  <IOSListRow
                    key={`repeat-${page.page._id}`}
                    label={page.page.name}
                    value={page.repeatField}
                  />
                ))}
            </IOSGroupedList>
          </IOSSection>
        ) : null}

        <div className="ios-toolbar">
          <button type="button" className="ios-button ios-button--plain" onClick={onLoadFile}>
            Load Joydoc JSON
          </button>
        </div>
        <IOSSafeArea>
          <div className="ios-footer-note">
            Values are stored in Joydoc field.value and collection rows — same backend the web editor uses.
          </div>
        </IOSSafeArea>
      </div>
    </div>
  );
}

interface PageDetailScreenProps {
  parsed: ParsedJoydoc;
  page: ParsedPage;
  onBack: () => void;
  onDocChange: (doc: ParsedJoydoc['doc']) => void;
}

export function PageDetailScreen({ parsed, page, onBack, onDocChange }: PageDetailScreenProps) {
  const inputFields = useMemo(
    () => page.fields.filter(({ field }) => !isDisplayOnlyField(field) || field.type === 'block'),
    [page.fields],
  );

  const handleFieldChange = (fieldId: string, value: unknown) => {
    onDocChange(updateFieldValue(parsed.doc, fieldId, value));
  };

  const handleCollectionCellChange = (
    collectionId: string,
    rowIndex: number,
    columnId: string,
    value: unknown,
  ) => {
    onDocChange(updateCollectionCell(parsed.doc, collectionId, rowIndex, columnId, value));
  };

  return (
    <div className="screen-content">
      <IOSNavBar
        title={page.page.name}
        leading={
          <button type="button" className="ios-nav-button" onClick={onBack}>
            Back
          </button>
        }
      />
      <div className="ios-scroll">
        {page.repeatField ? (
          <IOSSection title="Repeat Context">
            <IOSGroupedList>
              <IOSListRow label="Repeat Field" value={page.repeatField} />
            </IOSGroupedList>
          </IOSSection>
        ) : null}

        <IOSSection>
          <IOSGroupedList>
            {inputFields
              .filter(({ field }) => field.type !== 'collection')
              .map(({ field }) => (
                <FieldRenderer
                  key={field._id}
                  field={field}
                  value={field.value}
                  onChange={(value) => handleFieldChange(field._id, value)}
                />
              ))}
          </IOSGroupedList>
        </IOSSection>

        {inputFields
          .filter(({ field }) => field.type === 'collection')
          .map(({ field }) => (
            <FieldRenderer
              key={field._id}
              field={field}
              value={field.value}
              onChange={(value) => handleFieldChange(field._id, value)}
              onCollectionCellChange={(rowIndex, columnId, value) =>
                handleCollectionCellChange(field._id, rowIndex, columnId, value)
              }
              onAddCollectionRow={() => onDocChange(addCollectionRow(parsed.doc, field._id))}
              onRemoveCollectionRow={(rowIndex) =>
                onDocChange(removeCollectionRow(parsed.doc, field._id, rowIndex))
              }
            />
          ))}

      </div>
    </div>
  );
}
