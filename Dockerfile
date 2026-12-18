# Imágenes base. En CI se usan los espejos públicos de AWS (Docker Hub responde 401 en los runners).
ARG NODE_IMAGE=node:22-alpine
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.29-alpine

FROM ${NODE_IMAGE} AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM ${NGINX_IMAGE}
# Parches de seguridad de Alpine publicados después de la imagen base (los detecta Grype en la CI).
# La imagen corre como el usuario nginx (101); solo este paso necesita root.
USER root
RUN apk upgrade --no-cache
USER 101
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=20s --timeout=3s --retries=3 CMD wget -q --spider http://localhost:8080/healthz || exit 1
