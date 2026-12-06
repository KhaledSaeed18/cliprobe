# syntax=docker/dockerfile:1
# The image of the watch and serve census: the pinned packages from list.json and
# a small project for them to build, watch, test and serve. As in ../Dockerfile,
# files are downloaded with the network on and code only runs with it off.
FROM node:24-slim

# ps: process managers such as concurrently look for their children with it.
RUN apt-get update && apt-get install -y --no-install-recommends procps \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /census
# Written by run.mjs from list.json: one exact dependency per package.
COPY package.json ./
RUN npm install --ignore-scripts --legacy-peer-deps --no-audit --no-fund --omit=dev \
    && npm cache clean --force
RUN --network=none npm rebuild --foreground-scripts > /census/rebuild.log 2>&1 || true

ENV PATH=/census/node_modules/.bin:$PATH
# Inside /census, so the project's tools find the packages in /census/node_modules.
COPY project/ /census/project/
WORKDIR /census/project
