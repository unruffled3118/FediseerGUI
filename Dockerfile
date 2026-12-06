FROM node:20 as build

ENV NG_CLI_ANALYTICS="false"

COPY . /app
WORKDIR /app
RUN yarn install --frozen-lockfile
RUN yarn build

FROM nginx

LABEL org.opencontainers.image.title="FediseerGUI"
LABEL org.opencontainers.image.description="Fork of FediseerGUI maintained by unruffled"
LABEL org.opencontainers.image.source="https://github.com/unruffled3118/FediseerGUI"
LABEL org.opencontainers.image.licenses="MIT"

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY docker-build.sh /docker-entrypoint.d/99-docker-build.sh
COPY --from=build /app/dist/FediseerGUI/browser /usr/share/nginx/html
