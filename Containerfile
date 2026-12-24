# Verzweigt: Build mit Bun, Laufzeit nur Bun und der gebaute Server (.output), ohne Build-Werkzeuge und ohne Shell.
# Gebaut für amd64 und arm64 vom Docker-Release aus firsttris/workflows (.github/workflows/release.yml).

FROM docker.io/oven/bun:1.5.0 AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

# distroless: kein Paketmanager, keine Shell; läuft als Benutzer nonroot
FROM docker.io/oven/bun:1.5.0-distroless
WORKDIR /app
COPY --from=build /app/.output ./.output
ENV NODE_ENV=production PORT=3000 HOST=0.0.0.0
EXPOSE 3000
USER nonroot
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD ["bun", "-e", "fetch('http://127.0.0.1:3000/healthz').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
# Das Image setzt bun schon als ENTRYPOINT; „bun bun …“ wäre der Bundler mit Ziel Browser
ENTRYPOINT ["bun"]
CMD [".output/server/index.mjs"]
