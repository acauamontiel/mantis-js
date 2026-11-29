# Development image: the pinned Node plus the three browser engines and their system libraries.
# compose.yaml mounts the repository at /repo. Dependencies are installed there with `npm ci`, not in the image;
# they are installed here once only to fetch the browsers that match package-lock.json.
FROM node:22.23.5-bookworm-slim
WORKDIR /repo
COPY package.json package-lock.json .npmrc ./
RUN npm ci && npx playwright install --with-deps --only-shell && rm -rf node_modules
