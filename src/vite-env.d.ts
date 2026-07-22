/// <reference types="vite/client" />

declare module '@joyfill/conditional-logic' {
  export function applyLogic<T extends { _id: string; hidden?: boolean; logic?: unknown }>(
    items: T[],
    fields: Array<{ _id: string; type?: string; value?: unknown }>,
    fieldLookupKey: string,
  ): T[];
}
