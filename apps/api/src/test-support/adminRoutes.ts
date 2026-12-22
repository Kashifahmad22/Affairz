import { app } from '../server';

type Layer = { route?: { path: string; methods: Record<string, boolean> }; handle?: { stack?: Layer[] }; regexp?: { source: string }; keys?: unknown[] };
/** Every route mounted under /api/v1/admin as `METHOD /path` (path relative to /api/v1/admin), found by walking the Express router. Test runs only. */
export function adminRoutes(): string[] {
  const found: string[] = [];
  const walk = (stack: Layer[], prefix: string) => {
    for (const layer of stack) {
      if (layer.route) { for (const method of Object.keys(layer.route.methods)) found.push(`${method.toUpperCase()} ${prefix}${layer.route.path}`); }
      else if (layer.handle?.stack) {
        const segment = layer.keys?.length ? '' : (layer.regexp?.source ?? '').replace(/^\^\\\//, '/').replace(/\\\/\?\(\?=\\\/\|\$\)$/, '').replace(/\\\//g, '/');
        walk(layer.handle.stack, prefix + segment);
      }
    }
  };
  walk((app as unknown as { _router: { stack: Layer[] } })._router.stack, '');
  return found.filter((route) => route.includes('/api/v1/admin/')).map((route) => route.replace('/api/v1/admin', ''));
}

/** The same list limited to routes that change data (not GET or HEAD). */
export const mutatingAdminRoutes = () => adminRoutes().filter((route) => !route.startsWith('GET ') && !route.startsWith('HEAD '));

