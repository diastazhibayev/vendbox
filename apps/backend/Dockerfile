FROM node:22-alpine AS builder
RUN npm install -g pnpm@9
WORKDIR /app

# Install deps at workspace root (pnpm hoists to root node_modules)
COPY package.json pnpm-workspace.yaml ./
COPY apps/backend/package.json ./apps/backend/
RUN pnpm install --ignore-scripts

# Generate Prisma client (needs source schema)
COPY apps/backend/prisma ./apps/backend/prisma
RUN pnpm --filter backend db:generate

# Build TypeScript
COPY tsconfig.base.json ./
COPY apps/backend/src ./apps/backend/src
COPY apps/backend/tsconfig.json ./apps/backend/
RUN pnpm --filter backend build

FROM node:22-alpine AS runner
WORKDIR /app
RUN npm install -g pnpm@9

# Install production deps only
COPY package.json pnpm-workspace.yaml ./
COPY apps/backend/package.json ./apps/backend/
RUN pnpm install --prod --ignore-scripts

# Copy Prisma schema + generated client
COPY apps/backend/prisma ./apps/backend/prisma
COPY --from=builder /app/node_modules/.pnpm ./node_modules/.pnpm
COPY --from=builder /app/apps/backend/node_modules ./apps/backend/node_modules

# Copy compiled output
COPY --from=builder /app/apps/backend/dist ./apps/backend/dist

WORKDIR /app/apps/backend
ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "dist/index.js"]
