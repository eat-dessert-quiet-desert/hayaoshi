import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vite-plus/test';
import ActionButton from './ActionButton';

it.each(['primary', 'secondary'] as const)('%s の操作では送信中と入力不足を区別する', (variant) => {
    function button(state: 'ready' | 'pending' | 'unavailable') {
        return renderToStaticMarkup(createElement(ActionButton, { variant, state, children: '入る' }));
    }

    expect(button('ready')).not.toContain('disabled');
    expect(button('pending')).toContain('disabled');
    expect(button('pending')).toContain('aria-busy="true"');
    expect(button('unavailable')).toContain('disabled');
    expect(button('unavailable')).toContain('aria-busy="false"');
});
