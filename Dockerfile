FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY index.html styles.css main.js README.md LICENSES.md /srv/
COPY vendor/ /srv/vendor/
COPY assets/ /srv/assets/
EXPOSE 8080
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
