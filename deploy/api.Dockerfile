FROM node@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS base
WORKDIR /app
COPY package.json package-lock.json ./

FROM base AS production
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM base AS goals
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY scripts/goals.ts scripts/
COPY src/fonts/ src/fonts/
COPY src/theme.css src/design-system.css src/
COPY src/ui/Workspace.tsx src/ui/
COPY src/ui/goals/ src/ui/goals/
COPY src/ui/knowledge/ src/ui/knowledge/
COPY src/ui/account/ src/ui/account/
COPY src/ui/library/ src/ui/library/
RUN --network=none npm run build:goals

FROM base
COPY --from=production /app/node_modules node_modules/
COPY --from=goals /app/dist/goals dist/goals/
COPY ontology/*.ts ontology/relationships.yaml ontology/
COPY server/*.ts server/
COPY scripts/personal-knowledge.ts scripts/knowledge-model.ts scripts/
COPY deploy/knowledge/host.sql deploy/knowledge/
RUN mkdir model && chown 1000:1000 model
USER 1000:1000
CMD ["node", "server/host.ts"]
