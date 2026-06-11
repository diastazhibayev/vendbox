FROM node:22-alpine AS builder
RUN npm install -g pnpm@9
WORKDIR /app
COPY package.json pnpm-workspace.yaml ./
COPY apps/web/package.json ./apps/web/
RUN echo "shamefully-hoist=true" > .npmrc
RUN pnpm install --ignore-scripts
COPY tsconfig.base.json ./
COPY apps/web ./apps/web
RUN cd apps/web && PATH="/app/node_modules/.bin:$PATH" sh -c "tsc && vite build"

FROM nginx:alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
