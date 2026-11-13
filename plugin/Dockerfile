FROM ghcr.io/wiiu-env/devkitppc:20260504
COPY --from=ghcr.io/wiiu-env/wiiupluginsystem:20260418 /artifacts /opt/devkitpro
COPY --from=ghcr.io/wiiu-env/wiiumodulesystem:20260418 /artifacts /opt/devkitpro
COPY --from=ghcr.io/wiiu-env/libcurlwrapper:20260331 /artifacts /opt/devkitpro
COPY --from=ghcr.io/wiiu-env/libcontentredirection:20260418 /artifacts /opt/devkitpro
RUN dkp-pacman -S --needed --noconfirm ppc-libpng ppc-zlib
WORKDIR /src/plugin
CMD ["make"]
