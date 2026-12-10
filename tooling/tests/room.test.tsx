import { chromium, type Page, type WebSocketRoute } from 'playwright';
import { expect, it } from 'vite-plus/test';

async function advance(host: Page, to: number) {
    await host.getByRole('button', { name: '次の問題へ' }).click();
    await host.getByRole('button', { name: `第 ${to} 問へ進む` }).click();
}

it('実配信で名簿・勝者・次問を共有し、逆順・欠落・再接続から復帰する', async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
        const newScreen = async () => {
            const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
            return context.newPage();
        };
        const [host, first, second] = await Promise.all([newScreen(), newScreen(), newScreen()]);
        await Promise.all([host.clock.install(), second.clock.install()]);
        let order: 'normal' | 'hold' | 'reverse' | 'drop' = 'normal';
        let held: string | Buffer | undefined;
        let newestFrame: string | Buffer | undefined;
        let delivered = 0;
        let subscriptions = 0;
        let disconnect: WebSocketRoute | undefined;
        let offline = false;
        let skipHostWinner = false;
        let missedHostEvents = 0;
        await host.routeWebSocket(/\/app\//, (socket) => {
            const server = socket.connectToServer();
            server.onMessage((frame) => {
                if (skipHostWinner && frame.toString().includes('"event":"QuestionChanged"')) {
                    missedHostEvents++;
                    return;
                }
                socket.send(frame);
            });
        });
        await second.routeWebSocket(/\/app\//, (socket) => {
            if (offline) {
                void socket.close({ code: 1001 });
                return;
            }
            disconnect = socket;
            const server = socket.connectToServer();
            server.onMessage((frame) => {
                const message = frame.toString();
                if (message.includes('subscription_succeeded')) subscriptions++;
                if (!message.includes('"event":"QuestionChanged"')) {
                    socket.send(frame);
                    return;
                }
                delivered++;
                if (order === 'drop') return;
                if (order === 'hold') {
                    held = frame;
                    return;
                }
                socket.send(frame);
                if (order === 'reverse' && held !== undefined) socket.send(held);
                newestFrame = frame;
            });
        });
        const baseURL = process.env.BROWSER_TEST_URL;
        if (!baseURL) throw new Error('BROWSER_TEST_URL is required');
        await host.goto(baseURL);
        await host.getByRole('button', { name: '部屋を作る' }).click();
        const code = (await host.getByText(/^参加コード [\d ]+$/).innerText()).replace(/\D/g, '');
        for (const [page, name] of [
            [first, '光'],
            [second, '風'],
        ] as const) {
            await page.goto(new URL('/join/' + code, host.url()).href);
            await page.getByRole('textbox').fill(name);
            await page.getByRole('button', { name: '入る' }).click();
            await page.getByRole('button', { name: '押す' }).waitFor();
            await host.getByRole('listitem').filter({ hasText: name }).waitFor();
        }
        await expect.poll(() => subscriptions).toBe(1);
        order = 'hold';
        await first.setViewportSize({ width: 390, height: 600 });
        const pressButton = first.getByRole('button', { name: '押す' });
        const box = await pressButton.boundingBox();
        expect(box && box.y >= 0 && box.y + box.height <= 600).toBe(true);
        let presses = 0;
        first.on('request', (req) => {
            if (req.method() === 'POST' && new URL(req.url()).pathname.endsWith('/buzzes')) presses++;
        });
        await pressButton.focus();
        await first.keyboard.press('Space');
        await first.keyboard.press('Space');
        await first.getByRole('button', { name: '押す' }).waitFor({ state: 'detached' });
        await host.getByText('光', { exact: true }).waitFor();
        await expect.poll(() => held !== undefined).toBe(true);
        expect(presses).toBe(1);
        order = 'reverse';
        await advance(host, 2);
        await expect.poll(() => delivered).toBe(2);
        // Both actual frames are now inside Inertia's 32 ms collection window.
        await expect
            .poll(() => second.locator('input[name="question_no"]').getAttribute('value', { timeout: 300 }), {
                timeout: 2500,
            })
            .toBe('2');
        await second.getByRole('button', { name: '押す' }).waitFor();
        held = newestFrame; // 再度、第2問（受付中）をその勝者より遅く届ける。
        await first.getByRole('button', { name: '押す' }).click();
        await second.getByText('光', { exact: true }).waitFor({ timeout: 2500 });
        await host.getByText('光', { exact: true }).waitFor();
        order = 'drop';
        await advance(host, 3);
        await expect.poll(() => delivered).toBe(4);
        // 通知を捨てた後、次の定期取得まで時計を進める。HTTP 応答と画面への反映を待つ。
        await second.clock.fastForward(10_000);
        await second.getByRole('button', { name: '押す' }).waitFor({ timeout: 4000 });
        expect(await second.locator('input[name="question_no"]').inputValue()).toBe('3');
        // The same committed winner is missed by both idle screens.
        skipHostWinner = true;
        await first.getByRole('button', { name: '押す' }).click();
        await expect.poll(() => missedHostEvents).toBe(1);
        await Promise.all(
            [host, second].map(async (page) => {
                await page.clock.fastForward(10_000);
                await page.getByText('光', { exact: true }).waitFor({ timeout: 4000 });
            }),
        );
        expect(subscriptions).toBe(1);
        skipHostWinner = false;
        order = 'normal';
        // Interrupt only the receiving socket. A fresh subscription and the current
        // question must both be observable without navigating the participant.
        offline = true;
        if (!disconnect) throw new Error('Missing participant WebSocket');
        await disconnect.close({ code: 1001 });
        await second.getByRole('button', { name: '最新の状態を確認' }).waitFor();
        await advance(host, 4);
        offline = false;
        await expect.poll(() => subscriptions, { timeout: 20000 }).toBeGreaterThan(1);
        await second.getByRole('button', { name: '押す' }).waitFor();
        expect(await second.locator('input[name="question_no"]').inputValue()).toBe('4');
        await first.getByRole('button', { name: '押す' }).click();
        await second.getByText('光', { exact: true }).waitFor({ timeout: 2500 });
        await second.reload();
        await second.getByText('光', { exact: true }).waitFor();
        const beforeNavigation = presses;
        await first.goto(baseURL);
        await first.goBack();
        await first.getByText('第4問、あなたの勝ち', { exact: true }).waitFor();
        expect(presses).toBe(beforeNavigation);

        // Reuse a participant's browser in another room whose question number is lower.
        const nextHost = await newScreen();
        await nextHost.goto(baseURL);
        await nextHost.getByRole('button', { name: '部屋を作る' }).click();
        const nextCode = (await nextHost.getByText(/^参加コード [\d ]+$/).innerText()).replace(/\D/g, '');
        await second.goto(baseURL);
        await second.getByRole('textbox').fill(nextCode);
        await second.getByRole('button', { name: '入る' }).click();
        await second.getByRole('textbox', { name: /ニックネーム/ }).fill('風');
        await second.getByRole('button', { name: '入る' }).click();
        await second.getByText('第1問、受付中', { exact: true }).waitFor();
    } finally {
        await browser.close();
    }
}, 90000);
