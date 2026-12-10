FROM node:22-alpine

WORKDIR /workspace
COPY packages/shared packages/shared
COPY apps/courier-mobile/package.json apps/courier-mobile/package-lock.json apps/courier-mobile/
RUN npm ci --prefix apps/courier-mobile

COPY apps/courier-mobile apps/courier-mobile

WORKDIR /workspace/apps/courier-mobile
EXPOSE 8081
CMD ["npx", "expo", "start", "--lan", "--port", "8081"]
