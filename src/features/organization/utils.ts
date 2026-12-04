import type { OrgCoverage, OrgPerson, OrgPosition } from "./types";

export function coverageFor(
  position: OrgPosition,
  positions: readonly OrgPosition[],
  owners: readonly OrgPerson[],
): OrgCoverage {
  if (position.holders.length > 0) {
    return { people: position.holders.map((holder) => holder.person), via: position };
  }
  const byId = new Map(positions.map((item) => [item.id, item]));
  const seen = new Set<string>([position.id]);
  let currentId = position.delegateToId ?? position.parentId;
  while (currentId && !seen.has(currentId)) {
    seen.add(currentId);
    const current = byId.get(currentId);
    if (!current) break;
    if (current.holders.length > 0) {
      return { people: current.holders.map((holder) => holder.person), via: current };
    }
    currentId = current.delegateToId ?? current.parentId;
  }
  return { people: [...owners], via: null };
}

export function vacantCount(positions: readonly OrgPosition[]): number {
  return positions.filter((position) => position.holders.length === 0).length;
}

export function delegateOptions(
  position: OrgPosition,
  positions: readonly OrgPosition[],
): OrgPosition[] {
  return positions.filter((item) => item.id !== position.id && item.delegateToId !== position.id);
}

export const LEVEL_LABEL: Record<number, string> = {
  1: "Direktur Utama",
  2: "Direktur",
  3: "General manager",
  4: "Manajer",
  5: "Supervisor",
  6: "Staf",
};

export interface TreeRow {
  position: OrgPosition;
  depth: number;
  outsideParent: OrgPosition | null;
}

export function departmentTree(departmentId: string, positions: readonly OrgPosition[]): TreeRow[] {
  const byId = new Map(positions.map((item) => [item.id, item]));
  const members = positions.filter((item) => item.departmentId === departmentId);
  const inside = new Set(members.map((item) => item.id));
  const children = new Map<string, OrgPosition[]>();
  const roots: OrgPosition[] = [];
  for (const item of members) {
    if (item.parentId && inside.has(item.parentId)) {
      children.set(item.parentId, [...(children.get(item.parentId) ?? []), item]);
    } else {
      roots.push(item);
    }
  }
  const rows: TreeRow[] = [];
  const visit = (item: OrgPosition, depth: number) => {
    const parent = item.parentId ? byId.get(item.parentId) : undefined;
    rows.push({
      position: item,
      depth,
      outsideParent: depth === 0 && parent && !inside.has(parent.id) ? parent : null,
    });
    for (const child of children.get(item.id) ?? []) visit(child, depth + 1);
  };
  for (const root of roots) visit(root, 0);
  return rows;
}

export function filledCount(positions: readonly OrgPosition[]): number {
  return positions.length - vacantCount(positions);
}
