FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
WORKDIR /srv
RUN mkdir /data && chown node:node /data && chmod 700 /data
COPY routes.mjs store.mjs server.mjs main.mjs admin.mjs ./
USER node
EXPOSE 8080
HEALTHCHECK --interval=20s --timeout=6s --start-period=10s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:8080/health').then(r=>process.exit(r.ok?0:1))"]
CMD ["node","main.mjs"]
