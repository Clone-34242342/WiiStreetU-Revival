#ifndef GUIDE_RINGS_H
#define GUIDE_RINGS_H

#include <stddef.h>
#include <stdint.h>

// Returns space-separated pairs of integer pixel coordinates, or NULL on failure.
char *guideRings(const uint8_t *data, size_t length);

#endif
