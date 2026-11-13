#include "guide-rings.h"

#include <png.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>

enum { SIDE = 256, PIXELS = SIDE * SIDE };

static bool pale(const uint8_t *p) {
    int green = p[1] - p[0], blue = p[2] - p[1];
    return p[3] >= 60 && p[3] <= 150 && p[0] >= 165 &&
           green >= 18 && green <= 64 && blue >= 0 && blue <= 25;
}

static void enqueue(uint8_t *pending, uint16_t *queue, unsigned *count, unsigned i) {
    if (pending[i]) {
        pending[i] = 0;
        queue[(*count)++] = i;
    }
}

char *guideRings(const uint8_t *data, size_t length) {
    png_image image = { .version = PNG_IMAGE_VERSION };
    uint8_t *pixels = NULL, *pending = NULL;
    uint16_t *queue = NULL;
    char *rings = NULL;
    if (!png_image_begin_read_from_memory(&image, data, length) ||
        image.width != SIDE || image.height != SIDE)
        goto done;
    image.format = PNG_FORMAT_RGBA;
    pixels = malloc(PNG_IMAGE_SIZE(image));
    pending = malloc(PIXELS);
    queue = malloc(PIXELS * sizeof(*queue));
    if (!pixels || !pending || !queue || !png_image_finish_read(&image, NULL, pixels, 0, NULL))
        goto done;
    rings = malloc((PIXELS / 20) * 8 + 1);
    if (!rings)
        goto done;
    char *out = rings;
    *out = 0;
    for (unsigned i = 0; i < PIXELS; ++i)
        pending[i] = pale(pixels + 4 * i);
    for (unsigned i = 0; i < PIXELS; ++i) {
        unsigned count = 0;
        enqueue(pending, queue, &count, i);
        if (!count)
            continue;
        int left = SIDE, top = SIDE, right = 0, bottom = 0;
        unsigned sumX = 0, sumY = 0;
        for (unsigned j = 0; j < count; ++j) {
            unsigned p = queue[j];
            int x = p % SIDE, y = p / SIDE;
            if (x < left) left = x;
            if (x > right) right = x;
            if (y < top) top = y;
            if (y > bottom) bottom = y;
            sumX += x;
            sumY += y;
            if (x > 0) enqueue(pending, queue, &count, p - 1);
            if (x + 1 < SIDE) enqueue(pending, queue, &count, p + 1);
            if (y > 0) enqueue(pending, queue, &count, p - SIDE);
            if (y + 1 < SIDE) enqueue(pending, queue, &count, p + SIDE);
        }
        int width = right - left + 1, height = bottom - top + 1;
        if (width < 5 || height < 5 || width > 11 || height > 11 ||
            abs(width - height) > 2 || count < 20 || count > 80 ||
            count * 100 < (unsigned)(width * height * 56) ||
            left < 2 || top < 2 || right + 2 >= SIDE || bottom + 2 >= SIDE)
            continue;
        unsigned quadrants = 0;
        for (int y = top - 2; y <= bottom + 2; ++y) {
            for (int x = left - 2; x <= right + 2; ++x) {
                const uint8_t *p = pixels + 4 * (y * SIDE + x);
                if (p[3] >= 85 && p[0] < 115 && p[1] > p[0] + 45)
                    quadrants |= 1u << (((unsigned)x * count >= sumX) +
                                         2 * ((unsigned)y * count >= sumY));
            }
        }
        if (quadrants == 15)
            out += sprintf(out, "%u %u ", (sumX + count / 2) / count, (sumY + count / 2) / count);
    }
done:
    png_image_free(&image);
    free(queue);
    free(pending);
    free(pixels);
    return rings;
}
