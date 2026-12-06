# syntax=docker/dockerfile:1
# The census image: the pinned packages from packages.json. Their files are
# downloaded with the network on; their code only ever runs with it off, both
# the install scripts here and every probe (a container with --network none).
FROM node:24-slim

WORKDIR /census
# Written by run.mjs from packages.json: one exact dependency per package.
COPY package.json ./
RUN npm install --ignore-scripts --legacy-peer-deps --no-audit --no-fund --omit=dev \
    && npm cache clean --force
# Install scripts, as a real install runs them (esbuild swaps its launcher for the
# native binary), but offline: one that wants to download something fails, and
# that package stays as it was unpacked.
RUN --network=none npm rebuild --foreground-scripts > /census/rebuild.log 2>&1 || true

ENV PATH=/census/node_modules/.bin:$PATH
# Probes run in an empty directory, as a user's first try would.
WORKDIR /work
