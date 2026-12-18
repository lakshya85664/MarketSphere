FROM node:24-alpine
WORKDIR /app
COPY services/api/package*.json ./
RUN npm ci --no-audit --no-fund
COPY services/api/ ./
COPY database/001.sql /app/database/001.sql
COPY database/004.sql /app/database/004.sql
COPY database/003.sql /app/database/003.sql
RUN chown -R node:node /app
USER node
EXPOSE 4000
CMD ["npm","start"]
