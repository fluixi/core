/**
 * Scans a routes directory and builds a route tree following SolidStart conventions.
 * Pure utility, no bundler dependency.
 */

import * as fs from 'fs';
import * as path from 'path';

// TYPES

export interface ScannedRoute {
  /** Relative file path from routes dir: 'users/[id].tsx' */
  filePath: string;
  /** URL segment for this route: ':id', 'about', '' (index) */
  urlSegment: string;
  /** Full URL path: '/users/:id' */
  urlPath: string;
  /** Whether this is a layout file (layout.tsx) */
  isLayout: boolean;
  /** Whether this is an index file (index.tsx) */
  isIndex: boolean;
  /** Whether this has dynamic params ([id]) */
  isDynamic: boolean;
  /** Whether this is a catch-all ([...rest]) */
  isCatchAll: boolean;
  /** Whether the parent directory is a route group ((name)) */
  isGroup: boolean;
  /** Nested child routes */
  children: ScannedRoute[];
  parentUrlPath: string;
  /** Whether this route file exports a `routeData` function */
  hasRouteData: boolean;
  /** Whether it exports `routePreload`, run on link intent to warm what `routeData` reads */
  hasRoutePreload?: boolean;
}

export interface ScanOptions {
  /** File extensions to include */
  extensions?: string[];
}

const DEFAULT_EXTENSIONS = ['.tsx', '.ts', '.jsx', '.js'];

// SCANNING

/**
 * Scan a routes directory and return a tree of ScannedRoute nodes.
 */
/**
 * Whether a route module exports `name`: declared (`export const routeData`, `export async
 * function routeData`) or in an export list (`export { routeData } from './x'`,
 * `export { load as routeData }`). Type-only exports do not count.
 */
export function exportsName(source: string, name: string): boolean {
  if (new RegExp(`export\\s+(const|let|function|async\\s+function)\\s+${name}\\b`).test(source)) return true;
  for (const list of source.matchAll(/export\s+(type\s+)?\{([^}]*)\}/g)) {
    if (list[1]) continue;
    for (const specifier of list[2]!.split(',')) {
      const parts = specifier.trim().split(/\s+/);
      if (parts[0] === 'type') continue;
      const exported = parts.length === 3 && parts[1] === 'as' ? parts[2] : parts[0];
      if (exported === name) return true;
    }
  }
  return false;
}

/** Whether a route module exports `routeData`. See {@link exportsName}. */
export const exportsRouteData = (source: string): boolean => exportsName(source, 'routeData');

export function scanRoutes(
  routesDir: string,
  options: ScanOptions = {}
): ScannedRoute[] {
  const extensions = options.extensions ?? DEFAULT_EXTENSIONS;
  const absDir = path.resolve(routesDir);

  if (!fs.existsSync(absDir)) {
    return [];
  }

  return scanDirectory(absDir, absDir, '', extensions);
}

/**
 * Page files that answer the same address: `[a].tsx` and `[b].tsx` side by side, or the same
 * page in two route groups. The router takes the first in its order and the other never
 * renders, so the scan says so. Parameter names do not matter, only where they sit.
 */
export function overlappingRoutes(routes: ScannedRoute[]): string[][] {
  const byPath = new Map<string, string[]>();
  const visit = (nodes: ScannedRoute[]): void => {
    for (const route of nodes) {
      if (!route.isLayout) {
        const shape = route.urlPath.replace(/\/:[^/]+/g, '/:').replace(/\/\*[^/]*$/, '/*') || '/';
        byPath.set(shape, [...(byPath.get(shape) ?? []), route.filePath]);
      }
      visit(route.children);
    }
  };
  visit(routes);
  return [...byPath.values()].filter((files) => files.length > 1);
}

function scanDirectory(
  dir: string,
  rootDir: string,
  parentUrlPath: string,
  extensions: string[]
): ScannedRoute[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const routes: ScannedRoute[] = [];
  const layoutRoute: ScannedRoute | null = null;

  // Separate files and directories
  const files: fs.Dirent[] = [];
  const dirs: fs.Dirent[] = [];

  for (const entry of entries) {
    if (entry.isDirectory()) {
      dirs.push(entry);
    } else if (entry.isFile() && hasValidExtension(entry.name, extensions)) {
      files.push(entry);
    }
  }

  // Find layout file first
  let layout: ScannedRoute | undefined;
  const nonLayoutFiles: fs.Dirent[] = [];

  for (const file of files) {
    const baseName = stripExtension(file.name);
    if (baseName === 'layout') {
      layout = buildFileRoute(file.name, dir, rootDir, parentUrlPath, true);
    } else {
      nonLayoutFiles.push(file);
    }
  }

  // Build routes for non-layout files
  const fileRoutes: ScannedRoute[] = [];
  for (const file of nonLayoutFiles) {
    fileRoutes.push(
      buildFileRoute(file.name, dir, rootDir, parentUrlPath, false)
    );
  }

  // Build routes for subdirectories
  const dirRoutes: ScannedRoute[] = [];
  for (const d of dirs) {
    const dirName = d.name;
    const isGroup = isRouteGroup(dirName);
    const segment = isGroup ? '' : dirNameToSegment(dirName);
    const childUrlPath = segment
      ? joinUrlPath(parentUrlPath, segment)
      : parentUrlPath;

    const children = scanDirectory(
      path.join(dir, dirName),
      rootDir,
      childUrlPath,
      extensions
    );

    if (isGroup) {
      // Route groups: children are flattened to parent level
      dirRoutes.push(...children);
    } else {
      // Regular directory: becomes a nested route
      // If there's a DIRECT layout in the children (urlPath matches this dir's path),
      // it becomes the parent route. We must not pick up layouts from deeper descendants
      // (e.g. campaigns/[id]/workspace/layout.tsx must not be the layout for campaigns/).
      const childLayout = children.find((c) => c.isLayout && c.urlPath === childUrlPath);
      const childNonLayout = children.filter((c) => !c.isLayout || c.urlPath !== childUrlPath);

      if (childLayout) {
        // Preserve children from recursive scan, add any non-layout siblings
        childLayout.children = [...childLayout.children, ...childNonLayout];
        dirRoutes.push(childLayout);
      } else if (childNonLayout.length > 0) {
        // No layout, just add children with their full paths
        dirRoutes.push(...childNonLayout);
      }
    }
  }

  // Combine: if there's a layout at this level, nest everything under it
  if (layout) {
    layout.children = [...fileRoutes, ...dirRoutes];
    routes.push(layout);
  } else {
    routes.push(...fileRoutes, ...dirRoutes);
  }

  // Sort: static routes first, then dynamic, then catch-all
  return sortRoutes(routes);
}

// ROUTE BUILDING

function buildFileRoute(
  fileName: string,
  dir: string,
  rootDir: string,
  parentUrlPath: string,
  isLayout: boolean
): ScannedRoute {
  const baseName = stripExtension(fileName);
  const filePath = path.relative(rootDir, path.join(dir, fileName));
  const isIndex = baseName === 'index';
  const isCatchAll = baseName.startsWith('[...');
  const isDynamic = !isCatchAll && baseName.startsWith('[') && baseName.endsWith(']');

  let urlSegment: string;
  if (isLayout) {
    urlSegment = '';
  } else if (isIndex) {
    urlSegment = '/';
  } else if (isCatchAll) {
    // [...rest] -> *rest
    const paramName = baseName.slice(4, -1); // remove '[...' and ']'
    urlSegment = `*${paramName}`;
  } else if (isDynamic) {
    // [id] -> :id
    const paramName = baseName.slice(1, -1); // remove '[' and ']'
    urlSegment = `:${paramName}`;
  } else {
    urlSegment = baseName;
  }

  const urlPath = isLayout
    ? parentUrlPath || '/'
    : isIndex
      ? parentUrlPath || '/'
      : joinUrlPath(parentUrlPath, urlSegment);

  // Detect if the file exports a `routeData` function (static analysis at scan time)
  const absoluteFilePath = path.join(dir, fileName);
  let hasRouteData = false;
  let hasRoutePreload = false;
  try {
    const content = fs.readFileSync(absoluteFilePath, 'utf-8');
    hasRouteData = exportsRouteData(content);
    hasRoutePreload = exportsName(content, 'routePreload');
  } catch {
    // If file can't be read, assume no routeData
  }

  return {
    filePath: filePath.replace(/\\/g, '/'), // normalize to forward slashes
    urlSegment,
    urlPath,
    isLayout,
    isIndex,
    isDynamic,
    isCatchAll,
    isGroup: false,
    children: [],
    parentUrlPath,
    hasRouteData,
    hasRoutePreload,
    rootDir,
    dir
  } as any;
}

// UTILITIES

function hasValidExtension(fileName: string, extensions: string[]): boolean {
  return extensions.some((ext) => fileName.endsWith(ext));
}

function stripExtension(fileName: string): string {
  const lastDot = fileName.lastIndexOf('.');
  return lastDot > 0 ? fileName.slice(0, lastDot) : fileName;
}

function isRouteGroup(dirName: string): boolean {
  return dirName.startsWith('(') && dirName.endsWith(')');
}

/** Convert a directory name to its URL segment, matching the same rules as file names. */
function dirNameToSegment(dirName: string): string {
  if (dirName.startsWith('[...') && dirName.endsWith(']')) {
    return '*' + dirName.slice(4, -1); // [...rest] -> *rest
  }
  if (dirName.startsWith('[') && dirName.endsWith(']')) {
    return ':' + dirName.slice(1, -1); // [id] -> :id
  }
  return dirName;
}

function joinUrlPath(parent: string, segment: string): string {
  const base = parent.endsWith('/') ? parent : parent + '/';
  return base + segment;
}

/**
 * Sort routes by specificity: static > dynamic > catch-all.
 * Index routes come before non-index at the same level.
 */
function sortRoutes(routes: ScannedRoute[]): ScannedRoute[] {
  return routes.sort((a, b) => {
    // Layouts first (they wrap children)
    if (a.isLayout && !b.isLayout) return -1;
    if (!a.isLayout && b.isLayout) return 1;

    // Index routes before others
    if (a.isIndex && !b.isIndex) return -1;
    if (!a.isIndex && b.isIndex) return 1;

    // Static before dynamic
    if (!a.isDynamic && !a.isCatchAll && (b.isDynamic || b.isCatchAll)) return -1;
    if ((a.isDynamic || a.isCatchAll) && !b.isDynamic && !b.isCatchAll) return 1;

    // Dynamic before catch-all
    if (a.isDynamic && b.isCatchAll) return -1;
    if (a.isCatchAll && b.isDynamic) return 1;

    // Alphabetical fallback
    return a.urlSegment.localeCompare(b.urlSegment);
  });
}
