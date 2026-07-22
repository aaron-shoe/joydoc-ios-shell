import type {
  Joydoc,
  JoydocField,
  JoydocFieldPosition,
  JoydocPage,
  ParsedJoydoc,
  ParsedPage,
  ParsedPageField,
} from '../types/joydoc';
import { evaluateJoydocVisibility } from './joydocLogic';

const INPUT_FIELD_TYPES = new Set([
  'text',
  'textarea',
  'richText',
  'rte',
  'email',
  'number',
  'date',
  'dropdown',
  'multiSelect',
  'checkbox',
  'radio',
  'signature',
  'collection',
]);

export function detectFields(doc: Joydoc): JoydocField[] {
  if (doc.fields?.length) {
    return doc.fields;
  }

  const nested = doc.files?.[0]?.fields;
  if (nested?.length) {
    return nested;
  }

  return doc.fields ?? [];
}

export function getRepeatField(page: JoydocPage): string | undefined {
  return page._repeatField ?? page.metadata?._repeatField;
}

export function parseJoydoc(raw: Joydoc): ParsedJoydoc {
  const file = raw.files[0];
  if (!file) {
    throw new Error('Joydoc must contain at least one file');
  }

  const fields = detectFields(raw);
  const fieldsPath: ParsedJoydoc['fieldsPath'] = raw.fields?.length
    ? 'fields'
    : 'files[0].fields';

  const fieldMap = new Map<string, JoydocField>();
  for (const field of fields) {
    fieldMap.set(field._id, field);
  }

  const pageOrder = file.pageOrder?.length
    ? file.pageOrder
    : file.pages.map((page) => page._id);

  const pageById = new Map(file.pages.map((page) => [page._id, page]));

  const mobileView = file.views?.find((view) => view.type === 'mobile');
  const orderedPageIds = mobileView?.pageOrder?.length
    ? mobileView.pageOrder.filter((id) => pageById.has(id))
    : pageOrder.filter((id) => pageById.has(id));

  const visibility = evaluateJoydocVisibility(raw);

  const pages: ParsedPage[] = orderedPageIds
    .filter((pageId) => visibility.isPageVisible(pageId))
    .map((pageId) => {
    const page = pageById.get(pageId)!;
    const fieldsOnPage = resolvePageFields(page, fieldMap, visibility);
    return {
      page,
      fields: fieldsOnPage,
      repeatField: getRepeatField(page),
    };
  });

  console.log('[joydoc-ios-shell] parsed joydoc', {
    name: raw.name,
    type: raw.type,
    fieldsPath,
    fieldCount: fields.length,
    pageCount: pages.length,
    mobileView: Boolean(mobileView),
  });

  return {
    doc: raw,
    fieldsPath,
    pages,
    fieldMap,
    visibility,
  };
}

function resolvePageFields(
  page: JoydocPage,
  fieldMap: Map<string, JoydocField>,
  visibility: ParsedJoydoc['visibility'],
): ParsedPageField[] {
  const positions = page.fieldPositions ?? [];
  const resolved: ParsedPageField[] = [];

  for (const position of positions) {
    const field = fieldMap.get(position.field);
    if (!field || field.hidden || !visibility.isFieldVisible(field._id)) {
      continue;
    }

    if (field.type === 'collection' && !visibility.isCollectionVisible(field._id)) {
      continue;
    }

    if (!INPUT_FIELD_TYPES.has(field.type) && field.type !== 'block') {
      continue;
    }

    resolved.push({ field, position });
  }

  return sortByPosition(resolved);
}

function sortByPosition(fields: ParsedPageField[]): ParsedPageField[] {
  return [...fields].sort((a, b) => {
    const ay = a.position.y ?? 0;
    const by = b.position.y ?? 0;
    if (ay !== by) {
      return ay - by;
    }

    const ax = a.position.x ?? 0;
    const bx = b.position.x ?? 0;
    return ax - bx;
  });
}

export function fieldLabel(field: JoydocField): string {
  if (field.title?.trim()) {
    return field.title.trim();
  }

  if (field.identifier) {
    return humanizeIdentifier(field.identifier);
  }

  return 'Untitled Field';
}

export function humanizeIdentifier(identifier: string): string {
  return identifier
    .replace(/^properties_/, '')
    .replace(/^servicetrade_assets_/, '')
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function isDisplayOnlyField(field: JoydocField): boolean {
  return field.type === 'block' || field.type === 'display' || field.type === 'richText';
}

export function pageFieldCount(page: ParsedPage): number {
  return page.fields.filter(({ field }) => !isDisplayOnlyField(field)).length;
}

export function getPagePositions(page: JoydocPage): JoydocFieldPosition[] {
  return page.fieldPositions ?? [];
}
