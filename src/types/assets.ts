export type AssetTier = 'parent' | 'system' | 'component';

export interface ServiceTradeAsset {
  asset_id: number;
  name: string;
  type: string;
  parent_id?: number | null;
  service_line?: string | null;
  properties_location_in_site?: string | null;
  [key: string]: unknown;
}

export interface ServiceTradePayload {
  servicetrade_location_name?: string;
  servicetrade_job_number?: number;
  servicetrade_assets?: ServiceTradeAsset[];
  [key: string]: unknown;
}

export interface AssetRecord extends ServiceTradeAsset {
  source: 'servicetrade' | 'manual';
}

export interface AssetContext {
  locationName: string;
  jobNumber?: number;
  assets: AssetRecord[];
}

export const PARENT_ASSET_TYPES = new Set([
  'building_group',
  'building',
  'site',
  'location',
  'floor',
]);

export const SYSTEM_ASSET_TYPES = new Set([
  'sprinkler_system',
  'fire_alarm_system',
  'standpipe_system',
  'fire_pump',
  'kitchen_hood',
  'special_hazard',
  'fire_extinguisher_system',
]);

export function isParentAssetType(type: string): boolean {
  return PARENT_ASSET_TYPES.has(type) || type.includes('building');
}

export function isSystemAssetType(type: string): boolean {
  return SYSTEM_ASSET_TYPES.has(type) || type.endsWith('_system');
}

export function collectionIdentifierToAssetType(identifier: string): string {
  return identifier.replace(/^servicetrade_assets_/, '');
}

export function assetTypeToCollectionIdentifier(type: string): string {
  return `servicetrade_assets_${type}`;
}

export function createManualAsset(
  name: string,
  type: string,
  parentId?: number | null,
): AssetRecord {
  const asset: AssetRecord = {
    asset_id: Date.now() + Math.floor(Math.random() * 1000),
    name,
    type,
    parent_id: parentId ?? null,
    source: 'manual',
  };
  console.log('[joydoc-ios-shell] manual asset created', asset);
  return asset;
}

export function parseServiceTradePayload(payload: ServiceTradePayload): AssetContext {
  const assets: AssetRecord[] = [];

  if (Array.isArray(payload.servicetrade_assets)) {
    for (const asset of payload.servicetrade_assets) {
      assets.push({ ...asset, source: 'servicetrade' });
    }
  }

  for (const [key, value] of Object.entries(payload)) {
    if (!key.startsWith('servicetrade_assets_') || key === 'servicetrade_assets') {
      continue;
    }
    if (!Array.isArray(value)) {
      continue;
    }

    const assetType = key.replace('servicetrade_assets_', '');
    for (const item of value as ServiceTradeAsset[]) {
      if (assets.some((existing) => existing.asset_id === item.asset_id)) {
        continue;
      }
      assets.push({
        ...item,
        type: item.type ?? assetType,
        source: 'servicetrade',
      });
    }
  }

  console.log('[joydoc-ios-shell] parsed servicetrade payload', {
    location: payload.servicetrade_location_name,
    assetCount: assets.length,
  });

  return {
    locationName: payload.servicetrade_location_name ?? 'Inspection Site',
    jobNumber: payload.servicetrade_job_number,
    assets,
  };
}

export function defaultAssetContext(): AssetContext {
  return {
    locationName: 'Demo Site',
    assets: [
      {
        asset_id: 1001,
        name: 'Main Building',
        type: 'building_group',
        parent_id: null,
        source: 'manual',
      },
      {
        asset_id: 2001,
        name: 'Wet Sprinkler System',
        type: 'sprinkler_system',
        parent_id: 1001,
        source: 'manual',
      },
    ],
  };
}
