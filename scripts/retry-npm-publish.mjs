import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';

const { name, version } = JSON.parse(readFileSync('package.json', 'utf8'));
const registry = execFileSync('pnpm', ['config', 'get', 'registry'], { encoding: 'utf8' })
    .trim()
    .replace(/\/?$/, '/');
const spec = `${name}@${version}`;
const url = new URL(`${encodeURIComponent(name)}/${encodeURIComponent(version)}`, registry);

const isPublished = async () => {
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
    if (response.status === 404) {
        return false;
    }
    if (!response.ok) {
        throw new Error(`Could not check ${spec}: npm returned HTTP ${response.status}`);
    }
    const metadata = await response.json();
    if (metadata.name !== name || metadata.version !== version) {
        throw new Error(`Unexpected npm metadata for ${spec}`);
    }
    return true;
};

const isDuplicatePublish = (stdout) => {
    // 生命周期脚本可能在 npm 的最终 JSON 结果之前输出普通日志。
    const start = stdout.lastIndexOf('\n{') + 1;
    try {
        const { error } = JSON.parse(stdout.slice(start));
        return (
            error?.code === 'EPUBLISHCONFLICT' ||
            /cannot publish over the previously published versions/i.test(error?.summary ?? '')
        );
    } catch {
        return false;
    }
};

const retryPublish = async () => {
    if (await isPublished()) {
        console.log(`${spec} is already published; continuing with release assets`);
        return 0;
    }

    const result = spawnSync(
        'npm',
        ['publish', '--provenance', '--access', 'public', '--json', '--registry', registry],
        { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
    );
    if (result.error) {
        throw result.error;
    }
    process.stdout.write(result.stdout);
    process.stderr.write(result.stderr);
    if (result.status === 0) {
        return 0;
    }
    if (isDuplicatePublish(result.stdout)) {
        // 发布冲突后短暂重查，只有准确版本可见时才继续处理附件。
        for (const delay of [0, 1000, 2000]) {
            await setTimeout(delay);
            if (await isPublished()) {
                console.log(`${spec} is now published; continuing with release assets`);
                return 0;
            }
        }
    }
    return result.status ?? 1;
};

process.exitCode = await retryPublish();
