FROM node:22-alpine

WORKDIR /app

COPY services/api/package.json services/api/package-lock.json ./
RUN npm ci --omit=dev

COPY services/api/ ./

ENV NODE_ENV=production
ENV PORT=5000

EXPOSE 5000

CMD ["node", "docker-entrypoint.js"]
