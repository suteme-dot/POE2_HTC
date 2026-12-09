import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { tx } from './tx.ts';

vi.mock('./ja.ts', () => ({
  ja: {
    'Raise <0>Search effort</0> and compute again.': '<0>探索の強度</0>を上げて、もう一度計算してください。',
    'Spent <0>{v}</0> over {n} moves': '{n} 手で <0>{v}</0> を使いました',
    'A <0/> icon': 'アイコン <0/>',
  },
}));

describe('tx', () => {
  it('puts the element where the translation puts it, keeping its props', () => {
    const { container } = render(<p>{tx('Raise <0>Search effort</0> and compute again.', [<strong key="0" className="x">{null}</strong>])}</p>);
    expect(container.innerHTML).toBe('<p><strong class="x">探索の強度</strong>を上げて、もう一度計算してください。</p>');
  });

  it('fills placeholders inside and outside the tags, in the translation’s order', () => {
    const { container } = render(<p>{tx('Spent <0>{v}</0> over {n} moves', [<b key="0">{null}</b>], { v: '12 ex', n: 3 })}</p>);
    expect(container.innerHTML).toBe('<p>3 手で <b>12 ex</b> を使いました</p>');
  });

  it('places a self-closing element as it is', () => {
    const { container } = render(<p>{tx('A <0/> icon', [<i key="0" className="dot" />])}</p>);
    expect(container.innerHTML).toBe('<p>アイコン <i class="dot"></i></p>');
  });

  it('renders the English sentence when there is no translation', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { container } = render(<p>{tx('Not <0>translated</0> yet', [<em key="0">{null}</em>])}</p>);
    expect(container.innerHTML).toBe('<p>Not <em>translated</em> yet</p>');
    warn.mockRestore();
  });
});
