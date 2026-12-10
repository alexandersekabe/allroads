FROM node:22-alpine AS build

WORKDIR /workspace
ARG VITE_API_URL=http://localhost:5000/api
ENV VITE_API_URL=$VITE_API_URL

COPY packages/shared packages/shared
COPY apps/courier-web/package.json apps/courier-web/package-lock.json apps/courier-web/
RUN npm ci --prefix apps/courier-web
COPY apps/courier-web apps/courier-web
RUN npm run build --prefix apps/courier-web

FROM nginx:1.29-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/apps/courier-web/dist /usr/share/nginx/html
