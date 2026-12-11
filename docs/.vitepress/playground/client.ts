import type { PlaygroundOutput, PlaygroundRequest, PlaygroundResponse } from './run.js';

export interface PlaygroundWorker {
    onmessage: ((event: MessageEvent<PlaygroundResponse>) => void) | null;
    onerror: ((event: ErrorEvent) => void) | null;
    onmessageerror: ((event: MessageEvent) => void) | null;
    readonly postMessage: (request: PlaygroundRequest) => void;
    readonly terminate: () => void;
}

export type PlaygroundState =
    | { readonly kind: 'idle' | 'pending' | 'timeout' | 'worker-error' }
    | { readonly kind: 'ready'; readonly output: PlaygroundOutput }
    | { readonly kind: 'tidy-error'; readonly message: string };

interface PlaygroundClient {
    submit(request: PlaygroundRequest): void;
    dispose(): void;
}

const DEBOUNCE_MS = 250;
const REQUEST_TIMEOUT_MS = 10_000;

/** 只发布当前输入和规则对应的结果，取消过期或超时的 Worker。 */
export const createPlaygroundClient = (
    createWorker: () => PlaygroundWorker,
    update: (state: PlaygroundState) => void,
): PlaygroundClient => {
    let worker: PlaygroundWorker | undefined;
    let debounce: ReturnType<typeof setTimeout> | undefined;
    let deadline: ReturnType<typeof setTimeout> | undefined;

    const stopWorker = (): void => {
        clearTimeout(deadline);
        deadline = undefined;
        worker?.terminate();
        worker = undefined;
    };

    const run = (request: PlaygroundRequest): void => {
        debounce = undefined;
        try {
            const current = (worker ??= createWorker());
            const fail = (kind: 'timeout' | 'worker-error'): void => {
                if (worker === current) {
                    const pending = deadline !== undefined;
                    stopWorker();
                    if (pending) {
                        update({ kind });
                    }
                }
            };
            current.onmessage = ({ data }: MessageEvent<PlaygroundResponse>): void => {
                if (worker !== current || deadline === undefined) {
                    return;
                }
                clearTimeout(deadline);
                deadline = undefined;
                update(
                    'error' in data
                        ? { kind: 'tidy-error', message: data.error }
                        : { kind: 'ready', output: data },
                );
            };
            current.onerror = (): void => fail('worker-error');
            current.onmessageerror = (): void => fail('worker-error');
            deadline = setTimeout(() => fail('timeout'), REQUEST_TIMEOUT_MS);
            current.postMessage(request);
        } catch {
            stopWorker();
            update({ kind: 'worker-error' });
        }
    };

    return {
        submit(request) {
            clearTimeout(debounce);
            if (deadline !== undefined) {
                stopWorker();
            }
            if (request.input === '') {
                update({ kind: 'idle' });
                return;
            }
            update({ kind: 'pending' });
            debounce = setTimeout(() => run(request), DEBOUNCE_MS);
        },
        dispose() {
            clearTimeout(debounce);
            stopWorker();
        },
    };
};
