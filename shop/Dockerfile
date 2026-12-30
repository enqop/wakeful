FROM node:26-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY shop.mjs store.mjs ./
USER node
EXPOSE 8080
CMD ["node", "shop.mjs"]
