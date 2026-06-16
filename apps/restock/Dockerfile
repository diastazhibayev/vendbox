FROM node:22-alpine AS builder
RUN npm install -g pnpm@9
WORKDIR /app
COPY package.json pnpm-workspace.yaml ./
COPY apps/restock/package.json ./apps/restock/
RUN echo "shamefully-hoist=true" > .npmrc
RUN pnpm install --ignore-scripts
COPY tsconfig.base.json ./
COPY apps/restock ./apps/restock
RUN cd apps/restock && PATH="/app/node_modules/.bin:$PATH" sh -c "tsc && vite build"

FROM nginx:alpine
COPY apps/restock/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/restock/dist /usr/share/nginx/html
EXPOSE 80
