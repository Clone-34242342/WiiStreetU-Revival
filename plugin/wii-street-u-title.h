#pragma once

#include <coreinit/title.h>
#include <stdint.h>
#include <stdbool.h>

static inline bool isWiiStreetUTitle(void) {
    switch (OSGetTitleID()) {
        case UINT64_C(0x000500001012d300):  // Japan
        case UINT64_C(0x0005000010132000):  // North America
        case UINT64_C(0x0005000010132100):  // Europe
            return true;
        default:
            return false;
    }
}
