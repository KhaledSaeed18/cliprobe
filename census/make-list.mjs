#!/usr/bin/env node
// Writes census/packages.json: the most-downloaded npm packages that ship a
// command, each pinned to the version that is latest today.
//
//   node census/make-list.mjs [count]     (default 100; needs the network)
//
// The ranking is npm-high-impact's list of packages by downloads, read as text,
// never run. Run this only to refresh the census: the committed list is what
// makes two runs comparable.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RANKING_VERSION = '1.13.0';
const RANKING = `https://unpkg.com/npm-high-impact@${RANKING_VERSION}/lib/top-download.js`;
const OUT = fileURLToPath(new URL('./packages.json', import.meta.url));
const count = Number(process.argv[2] ?? 100);
const BATCH = 12;

/** Fetches a URL, trying again after a dropped connection; an HTTP error is final. */
async function get(url, tries = 4) {
    for (let attempt = 1; ; attempt++) {
        try {
            const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
            if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`, { cause: 'http' });
            return response;
        } catch (error) {
            if (attempt === tries || error.cause === 'http') throw error;
            await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
        }
    }
}

/** The commands a package installs: the keys of `bin`, or its own name for a string. */
function binsOf(manifest) {
    const { bin, name } = manifest;
    if (typeof bin === 'string') return [name.split('/').at(-1)];
    return bin && typeof bin === 'object' ? Object.keys(bin) : [];
}

const ranking = await (await get(RANKING)).text();
const names = [...ranking.matchAll(/^\s+'([^']+)',?$/gm)].map((m) => m[1]);
if (names.length < 1000) throw new Error(`only ${names.length} names in ${RANKING}`);

const packages = [];
const seen = new Set();
for (let i = 0; i < names.length && packages.length < count; i += BATCH) {
    const manifests = await Promise.all(
        names.slice(i, i + BATCH).map(async (name) => {
            const url = `https://registry.npmjs.org/${name.replace('/', '%2F')}/latest`;
            return (await get(url)).json();
        })
    );
    for (const manifest of manifests) {
        // A command another package already installs under that name can't be told apart.
        const bins = binsOf(manifest).filter((bin) => !seen.has(bin));
        if (bins.length === 0 || packages.length >= count) continue;
        for (const bin of bins) seen.add(bin);
        packages.push({ name: manifest.name, version: manifest.version, bins });
    }
    process.stderr.write(`\r${packages.length}/${count} after ${i + BATCH} packages`);
}
process.stderr.write('\n');

const list = {
    source: `npm-high-impact@${RANKING_VERSION}, top downloads, the first ${count} with a bin`,
    pinned: new Date().toISOString().slice(0, 10),
    packages,
};
writeFileSync(OUT, JSON.stringify(list, null, 4) + '\n');
const commands = packages.reduce((n, p) => n + p.bins.length, 0);
process.stdout.write(`${packages.length} packages, ${commands} commands -> ${OUT}\n`);
