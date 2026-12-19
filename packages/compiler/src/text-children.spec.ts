import { describe, expect, it } from 'vitest';
import { compile } from '../test/fixtures.js';

const jsx = (body: string) => compile(`import { Button } from './b';\nexport const a = () => ${body};`, { filename: 'test.tsx' });
const html = (body: string) =>
  compile(`import { Button } from './b';\nexport const a = () => html\`${body}\`;`, {
    filename: 'test.ts',
    format: 'html',
    signalModule: '@fluixi/dom',
    controlFlowModule: '@fluixi/dom',
  });

describe('text children', () => {
  it('marks a component whose children are text and expressions with no markup', () => {
    for (const body of ['<Button>Save</Button>', '<Button>Save {n()}</Button>', "<Button>{t('save')}</Button>", '<Button>{a ? 1 : "b"}</Button>']) {
      const code = jsx(body);
      expect(code, body).toContain('[TEXT_CHILDREN]: true');
      expect(code, body).toMatch(/import \{[^}]*\bTEXT_CHILDREN\b[^}]*\} from "@fluixi\/dom"/);
    }
  });

  it('leaves components with markup in their children, or none, unmarked', () => {
    for (const body of ['<Button><b>x</b></Button>', '<Button>{ok() && <b>x</b>}</Button>', '<Button>{items.map((i) => <i>{i}</i>)}</Button>', '<Button>a<></></Button>', '<Button />', '<Button></Button>']) {
      expect(jsx(body), body).not.toContain('TEXT_CHILDREN');
    }
  });

  it('marks html templates the same way, holding back a hole that may build markup', () => {
    expect(html('<${Button}>Save ${() => n()}</>')).toContain('[TEXT_CHILDREN]: true');
    expect(html('<${Button}><b>x</b></>')).not.toContain('TEXT_CHILDREN');
    expect(html('<${Button}>${() => html`<b>x</b>`}</>')).not.toContain('TEXT_CHILDREN');
  });
});
