import type { EnquiryItem, FinishRoute, ProcessRoute } from '../types/types';

export function parseRouteIds(raw: unknown): unknown[] {
  if (raw == null) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const j = JSON.parse(raw);
      return Array.isArray(j) ? j : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function formatRouteIdsSequence(
  item: EnquiryItem,
  routes: ProcessRoute[],
  finishRoutes: FinishRoute[],
): string {
  const pIds = parseRouteIds(item.processRouteIds);
  const fIds = parseRouteIds(item.finishRouteIds);
  const names: string[] = [];
  pIds.forEach((rid) => {
    const r = routes.find((rt) => Number(rt.routeId) === Number(rid));
    if (r?.routeName) names.push(r.routeName);
  });
  fIds.forEach((rid) => {
    const r = finishRoutes.find((rt) => Number(rt.routeId) === Number(rid));
    if (r?.routeName) names.push(r.routeName);
  });
  return names.join(' → ');
}

export type RouteDisplayEntry = {
  key: string;
  name: string;
  kind: 'process' | 'finish';
};

/** Ordered process routes then finish routes — for compact badges in line-item tables. */
export function getRouteEntriesForItem(
  item: EnquiryItem,
  routes: ProcessRoute[],
  finishRoutes: FinishRoute[],
): RouteDisplayEntry[] {
  const out: RouteDisplayEntry[] = [];
  for (const rid of parseRouteIds(item.processRouteIds)) {
    const r = routes.find((rt) => Number(rt.routeId) === Number(rid));
    out.push({
      key: `p-${rid}`,
      name: r?.routeName?.trim() ? String(r.routeName) : `#${rid}`,
      kind: 'process',
    });
  }
  for (const rid of parseRouteIds(item.finishRouteIds)) {
    const r = finishRoutes.find((rt) => Number(rt.routeId) === Number(rid));
    out.push({
      key: `f-${rid}`,
      name: r?.routeName?.trim() ? String(r.routeName) : `#${rid}`,
      kind: 'finish',
    });
  }
  return out;
}
