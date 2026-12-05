
FROM oven/bun:1.4.5-alpine

RUN apk add --no-cache nodejs npm git

WORKDIR /app

COPY package.json bun.lockb ./
RUN bun install

COPY . .

RUN bun next telemetry disable

CMD ["bun", "dev", "-H", "0.0.0.0"]
