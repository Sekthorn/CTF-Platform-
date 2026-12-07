FROM node:24-alpine
WORKDIR /srv/lab
RUN mkdir /data && chown node:node /data
COPY worker.mjs index.html session.js ./
USER node
CMD ["node", "worker.mjs"]
