FROM node:22-alpine AS build

WORKDIR /workspace
ARG VITE_API_URL=http://localhost:5000/api
ENV VITE_API_URL=$VITE_API_URL

COPY apps/admin/package.json apps/admin/package-lock.json apps/admin/
RUN npm ci --prefix apps/admin
COPY apps/admin apps/admin
RUN npm run build --prefix apps/admin

FROM nginx:1.29-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/apps/admin/dist /usr/share/nginx/html
