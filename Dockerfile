FROM node:20-slim AS build-stage

RUN apt-get update && apt-get install -y python3 make g++ libsqlite3-dev

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install

COPY . .

EXPOSE 5173

CMD ["npm", "run", "dev"]
