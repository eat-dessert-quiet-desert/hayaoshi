import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, it } from 'vite-plus/test';
import ConnectionLost from './ConnectionLost';

it('サーバーで描画するときは WebSocket を使わず、切断の帯も出さない', () => {
    expect(renderToString(createElement(ConnectionLost))).toBe('');
});
