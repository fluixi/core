/**
 * Whether an expression has markup written anywhere inside it: JSX, or a tagged template such as
 * `html`, which is how a template file writes markup. Read on the source tree, before nested
 * templates are compiled.
 */
export function holdsMarkup(node: unknown): boolean {
  if (!node || typeof node !== 'object') return false;
  if (Array.isArray(node)) return node.some(holdsMarkup);
  const type = (node as { type?: unknown }).type;
  if (type === 'JSXElement' || type === 'JSXFragment' || type === 'TaggedTemplateExpression') return true;
  for (const key in node) {
    if (key !== 'parent' && key !== 'loc' && key !== 'range' && holdsMarkup((node as Record<string, unknown>)[key])) return true;
  }
  return false;
}
