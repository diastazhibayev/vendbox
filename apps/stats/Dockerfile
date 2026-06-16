FROM node:22-alpine AS builder
RUN npm install -g pnpm@9
WORKDIR /app
COPY package.json pnpm-workspace.yaml ./
COPY apps/stats/package.json ./apps/stats/
RUN echo "shamefully-hoist=true" > .npmrc
RUN pnpm install --ignore-scripts
COPY tsconfig.base.json ./
COPY apps/stats ./apps/stats
RUN cd apps/stats && PATH="/app/node_modules/.bin:$PATH" sh -c "tsc && vite build"

FROM nginx:alpine
COPY apps/stats/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/stats/dist /usr/share/nginx/html
EXPOSE 80
