import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlaygroundClient } from './client.js';
import type { PlaygroundState, PlaygroundWorker } from './client.js';
import type { PlaygroundOutput } from './run.js';

const makeWorker = (): PlaygroundWorker => ({
    onmessage: null,
    onerror: null,
    onmessageerror: null,
    postMessage: vi.fn<PlaygroundWorker['postMessage']>(),
    terminate: vi.fn<PlaygroundWorker['terminate']>(),
});

const complete = (worker: PlaygroundWorker, code: string): void => {
    const response: PlaygroundOutput = {
        result: { code, changed: true, appliedRules: ['style/heading-space'], warnings: [] },
        diff: [{ kind: 'add', parts: [{ text: code, mark: true }] }],
    };
    worker.onmessage?.(new MessageEvent('message', { data: response }));
};

describe('试用页 Worker 请求', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('新输入或规则立即清空旧输出，只发送最新请求', () => {
        const worker = makeWorker();
        const update = vi.fn<(state: PlaygroundState) => void>();
        const client = createPlaygroundClient(() => worker, update);

        client.submit({ input: '==甲==', ruleIds: ['style/heading-space'] });
        vi.advanceTimersByTime(250);
        complete(worker, '== 甲 ==');
        expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'ready' }));

        client.submit({ input: '==乙==', ruleIds: ['style/heading-space'] });
        expect(update).toHaveBeenLastCalledWith({ kind: 'pending' });
        client.submit({ input: '==乙==', ruleIds: [] });
        vi.advanceTimersByTime(250);
        expect(worker.postMessage).toHaveBeenCalledTimes(2);
        expect(worker.postMessage).toHaveBeenLastCalledWith({ input: '==乙==', ruleIds: [] });
        client.dispose();
    });

    it('更改规则选项时取消正在运行的请求，忽略旧 Worker 延后到达的响应', () => {
        const oldWorker = makeWorker();
        const nextWorker = makeWorker();
        const createWorker = vi
            .fn<() => PlaygroundWorker>(() => nextWorker)
            .mockReturnValueOnce(oldWorker);
        const update = vi.fn<(state: PlaygroundState) => void>();
        const client = createPlaygroundClient(createWorker, update);

        const request = { input: '== 标题 ==', ruleIds: ['style/heading-space'] };
        client.submit(request);
        vi.advanceTimersByTime(250);
        const next = {
            ...request,
            ruleOptions: { 'style/heading-space': { spacing: 'never' as const } },
        };
        client.submit(next);
        expect(oldWorker.terminate).toHaveBeenCalledOnce();
        complete(oldWorker, '过期结果');
        expect(update).toHaveBeenLastCalledWith({ kind: 'pending' });

        vi.advanceTimersByTime(250);
        expect(nextWorker.postMessage).toHaveBeenCalledWith(next);
        complete(nextWorker, '最新结果');
        expect(update).toHaveBeenLastCalledWith({
            kind: 'ready',
            output: {
                result: {
                    code: '最新结果',
                    changed: true,
                    appliedRules: ['style/heading-space'],
                    warnings: [],
                },
                diff: [{ kind: 'add', parts: [{ text: '最新结果', mark: true }] }],
            },
        });
        client.dispose();
    });

    it('超时后结束请求，后续输入可以重新运行', () => {
        const worker = makeWorker();
        const nextWorker = makeWorker();
        const update = vi.fn<(state: PlaygroundState) => void>();
        const client = createPlaygroundClient(
            vi.fn<() => PlaygroundWorker>(() => nextWorker).mockReturnValueOnce(worker),
            update,
        );

        client.submit({ input: '超时输入', ruleIds: [] });
        vi.advanceTimersByTime(250 + 10_000);
        expect(worker.terminate).toHaveBeenCalledOnce();
        expect(update).toHaveBeenLastCalledWith({ kind: 'timeout' });

        client.submit({ input: '新内容', ruleIds: [] });
        vi.advanceTimersByTime(250);
        complete(nextWorker, '最新结果');
        expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'ready' }));
        client.dispose();
    });

    it.each(['error', 'messageerror'] as const)('Worker %s 失败后清空输出并释放 Worker', (type) => {
        const worker = makeWorker();
        const update = vi.fn<(state: PlaygroundState) => void>();
        const client = createPlaygroundClient(() => worker, update);

        client.submit({ input: '==甲==', ruleIds: [] });
        vi.advanceTimersByTime(250);
        complete(worker, '== 甲 ==');
        client.submit({ input: '==乙==', ruleIds: [] });
        vi.advanceTimersByTime(250);
        if (type === 'error') {
            worker.onerror?.(new Event(type) as ErrorEvent);
        } else {
            worker.onmessageerror?.(new MessageEvent(type));
        }
        expect(update).toHaveBeenLastCalledWith({ kind: 'worker-error' });
        expect(worker.terminate).toHaveBeenCalledOnce();
        client.dispose();
    });

    it('清空输入取消请求并忽略 Worker 后续消息', () => {
        const worker = makeWorker();
        const update = vi.fn<(state: PlaygroundState) => void>();
        const client = createPlaygroundClient(() => worker, update);

        client.submit({ input: '待整理', ruleIds: [] });
        vi.advanceTimersByTime(250);
        client.submit({ input: '', ruleIds: [] });
        expect(worker.terminate).toHaveBeenCalledOnce();
        complete(worker, '过期结果');
        expect(update).toHaveBeenLastCalledWith({ kind: 'idle' });
        client.dispose();
    });
});
