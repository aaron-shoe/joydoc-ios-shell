export type JoydocFieldType =
  | 'text'
  | 'textarea'
  | 'richText'
  | 'rte'
  | 'email'
  | 'number'
  | 'date'
  | 'dropdown'
  | 'multiSelect'
  | 'checkbox'
  | 'radio'
  | 'image'
  | 'file'
  | 'signature'
  | 'table'
  | 'chart'
  | 'collection'
  | 'block'
  | 'display';

export interface JoydocOption {
  _id: string;
  value: string;
}

export interface JoydocLogicCondition {
  _id?: string;
  field: string;
  condition: string;
  value?: string | number;
}

export interface JoydocLogic {
  _id?: string;
  action: 'show' | 'hide';
  eval: 'and' | 'or';
  conditions: JoydocLogicCondition[];
}

export interface JoydocTableColumn {
  _id: string;
  identifier?: string;
  type: JoydocFieldType;
  title?: string;
  options?: JoydocOption[];
  value?: unknown;
  hidden?: boolean;
  logic?: JoydocLogic;
}

export interface JoydocSchemaDefinition {
  title?: string;
  root?: boolean;
  children?: string[];
  tableColumns?: JoydocTableColumn[];
  hidden?: boolean;
  logic?: JoydocLogic;
}

export interface JoydocField {
  _id: string;
  file: string;
  type: JoydocFieldType;
  identifier?: string;
  title?: string;
  value?: unknown;
  options?: JoydocOption[];
  schema?: Record<string, JoydocSchemaDefinition>;
  required?: boolean;
  hidden?: boolean;
  readonly?: boolean;
  logic?: JoydocLogic;
}

export interface JoydocFieldPosition {
  field: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
}

export interface JoydocPage {
  _id: string;
  name: string;
  fieldPositions?: JoydocFieldPosition[];
  width?: number;
  height?: number;
  cols?: number;
  rowHeight?: number;
  layout?: string;
  presentation?: string;
  _repeatField?: string;
  metadata?: {
    _repeatField?: string;
    _repeatAsset?: string;
  };
  hidden?: boolean;
  logic?: JoydocLogic;
}

export interface JoydocView {
  type: string;
  pages?: Array<{ _id: string; name?: string }>;
  pageOrder?: string[];
}

export interface JoydocFile {
  _id: string;
  name?: string;
  styles?: unknown;
  pages: JoydocPage[];
  pageOrder: string[];
  views?: JoydocView[];
  fields?: JoydocField[];
}

export interface Joydoc {
  _id: string;
  type: 'template' | 'document';
  name: string;
  createdOn?: number;
  deleted?: boolean;
  fields: JoydocField[];
  files: JoydocFile[];
}

export interface ParsedPageField {
  field: JoydocField;
  position: JoydocFieldPosition;
}

export interface ParsedPage {
  page: JoydocPage;
  fields: ParsedPageField[];
  repeatField?: string;
}

export interface ParsedJoydoc {
  doc: Joydoc;
  fieldsPath: 'fields' | 'files[0].fields';
  pages: ParsedPage[];
  fieldMap: Map<string, JoydocField>;
  visibility: LogicVisibilityState;
}

export interface LogicVisibilityState {
  hiddenPageIds: Set<string>;
  hiddenFieldIds: Set<string>;
  /** Entire collection field hidden (field-level logic on collection) */
  hiddenCollectionIds: Set<string>;
  /** Schema keys hidden within a collection */
  hiddenSchemaKeys: Map<string, Set<string>>;
  /** Column hidden by default after field-level logic (all rows) */
  hiddenColumnIds: Set<string>;
  isPageVisible: (pageId: string) => boolean;
  isFieldVisible: (fieldId: string) => boolean;
  isCollectionVisible: (collectionId: string) => boolean;
  isColumnVisible: (collectionId: string, columnId: string, row?: CollectionRow) => boolean;
}

export interface CollectionRow {
  _id?: string;
  [columnId: string]: unknown;
}

export type FieldChangeHandler = (
  fieldId: string,
  value: unknown,
  context?: { collectionId?: string; rowIndex?: number; columnId?: string },
) => void;
