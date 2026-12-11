import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';

const { name, version } = JSON.parse(readFileSync('package.json', 'utf8'));
const registry = execFileSync('npm', ['config', 'get', 'registry'], { encoding: 'utf8' })
    .trim()
    .replace(/\/?$/, '/');
const url = new URL(`${encodeURIComponent(name)}/${encodeURIComponent(version)}`, registry);
const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });

let published = false;
if (response.ok) {
    const metadata = await response.json();
    if (metadata.name !== name || metadata.version !== version) {
        throw new Error(`Unexpected npm metadata for ${name}@${version}`);
    }
    published = true;
} else if (response.status !== 404) {
    throw new Error(`Could not check ${name}@${version}: npm returned HTTP ${response.status}`);
}

console.log(
    `${name}@${version}: ${published ? 'already published; skipping npm publish' : 'not yet published'}`,
);
appendFileSync(process.env.GITHUB_OUTPUT, `published=${published}\n`);
