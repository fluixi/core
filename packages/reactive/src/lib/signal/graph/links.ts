/**
 * The edges of a graph node. Most nodes have one: a text hole reads one signal, a row's signal
 * feeds one hole. The first edge is a field here and a `Set` is made for the second, since a
 * `Set` per node weighed more than everything else in a list row.
 *
 * It answers to the `Set` methods the graph uses, because copies of this package on one page
 * share their nodes and an earlier copy expects a `Set`.
 */
export class Links<T> {
  private rest: Set<T> | null = null;

  constructor(private first?: T) {}

  get size(): number {
    return (this.first === undefined ? 0 : 1) + (this.rest ? this.rest.size : 0);
  }

  add(node: T): this {
    if (this.first === node) return this;
    // `rest` first, even with the field free: the node may be in there already.
    if (this.rest) this.rest.add(node);
    else if (this.first === undefined) this.first = node;
    else this.rest = new Set<T>().add(node);
    return this;
  }

  has(node: T): boolean {
    return this.first === node || !!this.rest?.has(node);
  }

  delete(node: T): boolean {
    if (this.first !== node) return !!this.rest?.delete(node);
    this.first = undefined;
    return true;
  }

  clear(): void {
    this.first = undefined;
    this.rest = null;
  }

  forEach(fn: (node: T) => void): void {
    if (this.first !== undefined) fn(this.first);
    this.rest?.forEach(fn);
  }

  /** Over a copy, so edges may change during the walk. */
  [Symbol.iterator](): IterableIterator<T> {
    const nodes: T[] = [];
    this.forEach((node) => nodes.push(node));
    return nodes[Symbol.iterator]();
  }
}
