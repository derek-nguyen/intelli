FROM node@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS base
WORKDIR /app
COPY package.json package-lock.json ./

FROM base AS production
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM base AS goals
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY scripts/goals.ts scripts/
COPY src/ui/Goals.tsx src/ui/Areas.tsx src/ui/Reviewer.tsx src/ui/Workspace.tsx src/ui/goals-entry.tsx src/ui/knowledge-entry.tsx src/ui/
COPY src/notes/*.ts src/notes/*.tsx src/notes/
COPY src/fonts/ src/fonts/
COPY src/theme.css src/design-system.css src/goals.css src/knowledge.css src/
RUN --network=none npm run build:goals

FROM base
COPY --from=production /app/node_modules node_modules/
COPY --from=goals /app/dist/goals dist/goals/
COPY ontology/*.ts ontology/relationships.yaml ontology/
COPY server/*.ts server/
USER 1000:1000
CMD ["node", "server/main.ts"]
