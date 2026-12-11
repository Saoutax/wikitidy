/// <reference lib="webworker" />

import { runPlayground } from './run.js';
import type { PlaygroundRequest, PlaygroundResponse } from './run.js';

const worker = self as unknown as DedicatedWorkerGlobalScope;
worker.onmessage = ({ data }: MessageEvent<PlaygroundRequest>): void => {
    let response: PlaygroundResponse;
    try {
        response = { result: runPlayground(data) };
    } catch (error) {
        response = { error: error instanceof Error ? error.message : String(error) };
    }
    worker.postMessage(response);
};
