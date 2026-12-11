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
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.29-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist /usr/share/nginx/html
EXPOSE 8080
