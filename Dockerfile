# Longproof claims agent. On Phala Cloud it runs inside an Intel TDX CVM and
# gets real quotes from /var/run/dstack.sock; elsewhere it falls back to a
# clearly marked simulated quote.
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
COPY core/package.json core/package.json
COPY agent/package.json agent/package.json
COPY app/package.json app/package.json
RUN npm ci --workspace @longproof/agent --include-workspace-root --ignore-scripts
COPY core core
COPY agent agent
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data TEE_MODE=auto
EXPOSE 8080
CMD ["npx", "tsx", "agent/src/server.ts"]
