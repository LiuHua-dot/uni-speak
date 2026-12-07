FROM node:22-alpine

WORKDIR /app

# 只装运行所需：前端是预构建的静态文件，服务端零依赖
COPY package.json ./
COPY dist ./dist
COPY server ./server

ENV PORT=8080
ENV DATA_DIR=/data
VOLUME ["/data"]

EXPOSE 8080
CMD ["node", "server/index.mjs"]
