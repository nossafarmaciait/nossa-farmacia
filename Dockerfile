# syntax=docker/dockerfile:1
# Site institucional do Grupo Nossa Farmácia: build estático (scripts/build.mjs) servido por nginx.
#
#   docker build --build-arg DEPLOY_URL=http://localhost:8080/ -t site-institucional .
#   docker run --rm -p 8080:8080 site-institucional
#
# DEPLOY_URL entra no HTML (og:url, noindex, <base> do 404): cada ambiente tem a sua imagem.
# Só https://grupo.nossafarmacia.pt/ gera um site indexável; o padrão é um endereço local.

FROM node:22-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY site site
COPY scripts scripts
ARG DEPLOY_URL=http://localhost:8080/
# A chave do Maps fica visível no HTML publicado (é assim no Google Maps); protegem-na as
# restrições de website na consola da Google.
ARG GOOGLE_API_KEY=""
ARG GOOGLE_MAP_ID=""
ARG GA_MEASUREMENT_ID=""
# Data do último commit em site/ para o <lastmod> do sitemap (não há .git na imagem).
ARG SITE_LASTMOD=""
# PORTAL_PROXY=1: a página das farmácias e os formulários passam a usar o proxy do nginx para o
# Portal (/farmacias/farmacias.json e /api/formularios). Sem ele: dados de exemplo e envio por email.
ARG PORTAL_PROXY=""
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.29-alpine
# O nginx.conf é um template: ao arrancar, a imagem preenche só as variáveis PORTAL_* e o DNS do pod
# (NGINX_LOCAL_RESOLVERS); as do próprio nginx ($uri, ...) ficam como estão. As chaves vêm do secret
# site-institucional no cluster; vazias, o proxy responde 401 e o resto do site funciona.
COPY deploy/nginx.conf /etc/nginx/templates/default.conf.template
ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    NGINX_ENVSUBST_FILTER="^(PORTAL_|NGINX_LOCAL_RESOLVERS)" \
    PORTAL_HOST=portal.nossafarmacia.pt \
    PORTAL_API_KEY="" \
    PORTAL_CRM_API_KEY=""
COPY --from=build /src/dist /usr/share/nginx/html
EXPOSE 8080
