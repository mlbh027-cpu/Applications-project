
FROM node:20-bookworm

WORKDIR /app

COPY package.json ./

RUN npm install --omit=dev

COPY server.js ./

COPY public ./public

RUN mkdir -p uploads

ENV NODE_ENV=production

EXPOSE 3000

CMD ["npm", "start"]
