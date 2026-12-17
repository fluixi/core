// @vitest-environment jsdom
/** An owner that already flushed its onMount callbacks runs the ones added to it later. */
import { describe, expect, it } from 'vitest';
import { createRoot, runWithOwner, getOwner } from '@fluixi/reactive';
import { onMount } from './component.js';

const flush = () => new Promise((resolve) => setTimeout(resolve));

describe('onMount on an owner used again', () => {
  it('runs a callback added after the first flush', async () => {
    const ran: string[] = [];
    let owner: ReturnType<typeof getOwner>;
    createRoot(() => {
      owner = getOwner();
      onMount(() => void ran.push('first'));
    });
    await flush();
    // What a hot swap does: build the component again under the same owner.
    runWithOwner(owner!, () => onMount(() => void ran.push('second')));
    await flush();
    expect(ran).toEqual(['first', 'second']);
  });
});
