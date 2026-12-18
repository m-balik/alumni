FROM node:24-alpine

ENV NODE_ENV=production
WORKDIR /app

# dependencies first, so this layer is cached until package*.json changes
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY . .
RUN mkdir -p /app/logs && chown -R node:node /app/logs

# never run the app as root
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-3000}/api/health" > /dev/null || exit 1

# migrations, the optional demo seed and the admin bootstrap run on startup (src/server.js)
CMD ["node", "src/server.js"]
