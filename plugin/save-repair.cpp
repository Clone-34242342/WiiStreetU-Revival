#include <coreinit/debug.h>
#include "wii-street-u-title.h"
#include <nn/act/client_cpp.h>
#include <nn/save.h>
#include <wups.h>

DECL_FUNCTION(SAVEStatus, SAVEInitSaveDir, uint8_t slot) {
    if (!isWiiStreetUTitle() || slot != 0)
        return real_SAVEInitSaveDir(slot);

    // A debugger launch can omit the active user. Use the console's configured
    // default for this save operation only, and only if that slot is occupied.
    const auto defaultSlot = nn::act::GetDefaultAccount();
    if (defaultSlot < 1 || defaultSlot > 12 || !nn::act::IsSlotOccupied(defaultSlot)) {
        OSReport("[WSU Direct] Launch has no active user or usable default save slot\n");
        return real_SAVEInitSaveDir(slot);
    }

    const auto result = real_SAVEInitSaveDir(defaultSlot);
    OSReport("[WSU Direct] Default save slot %u initialized with result %d\n",
             static_cast<unsigned>(defaultSlot), static_cast<int>(result));
    return result;
}

WUPS_MUST_REPLACE_FOR_PROCESS(SAVEInitSaveDir, WUPS_LOADER_LIBRARY_NN_SAVE, SAVEInitSaveDir,
                              WUPS_FP_TARGET_PROCESS_GAME);
