import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, it } from 'vite-plus/test';
import ConnectionLost from './ConnectionLost';

it('サーバーで描画するときは WebSocket を使わず、切断の帯も出さない', () => {
    const html = renderToString(createElement(ConnectionLost, { refreshState: 'idle', refresh: () => {} }));
    expect(html).toContain('role="status"');
    expect(html).not.toContain('<button');
    expect(html).not.toContain('ライブ更新');
});
