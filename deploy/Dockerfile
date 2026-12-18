FROM caddy:2-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0
COPY index.html today.html filing-desk.html review.html version.txt /site/
USER 65532:65532
ENTRYPOINT ["caddy", "file-server", "--root", "/site", "--listen", ":8080"]
CMD []
