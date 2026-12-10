FROM node:22-alpine

WORKDIR /workspace
COPY packages/shared packages/shared
COPY apps/mobile/package.json apps/mobile/package-lock.json apps/mobile/
RUN npm ci --prefix apps/mobile

COPY apps/mobile apps/mobile

WORKDIR /workspace/apps/mobile
EXPOSE 8081
CMD ["npx", "expo", "start", "--lan", "--port", "8081"]
