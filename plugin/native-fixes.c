#include <coreinit/cache.h>
#include <coreinit/debug.h>
#include <coreinit/dynload.h>
#include <coreinit/memorymap.h>
#include <coreinit/title.h>
#include <stdbool.h>
#include <stdint.h>
#include <string.h>
#include "wii-street-u-title.h"

struct WsuNativePatch {
    const char *name;
    uint32_t offset;
    uint32_t words;
    uint32_t original[37];
    uint32_t replacement[37];
};

#include "native-fixes.h"

typedef void (*KernelCopyFn)(uint32_t destination, uint32_t source, uint32_t size);
static KernelCopyFn kernelCopy;
static OSDynLoad_Module kernelModule;
static bool registered;

static void onModuleLoaded(OSDynLoad_Module module, void *context,
                           OSDynLoad_NotifyReason reason, OSDynLoad_NotifyData *info) {
    (void)module;
    (void)context;
    if (reason != OS_DYNLOAD_NOTIFY_LOADED || !info || !info->name || !info->textAddr)
        return;
    const char *name = strrchr(info->name, '/');
    name = name ? name + 1 : info->name;
    if (strcmp(name, "jsextension_ext-sphereview") &&
        strcmp(name, "jsextension_ext-sphereview.rpl"))
        return;

    for (size_t i = 0; i < sizeof(wsuNativePatches) / sizeof(wsuNativePatches[0]); ++i) {
        const struct WsuNativePatch *patch = &wsuNativePatches[i];
        const uint32_t size = patch->words * sizeof(uint32_t);
        if (patch->offset > info->textSize || size > info->textSize - patch->offset)
            continue;
        uint32_t address = info->textAddr + patch->offset;
        void *target = (void *)(uintptr_t)address;
        if (!memcmp(target, patch->replacement, size))
            continue;
        if (memcmp(target, patch->original, size))
            continue;
        _Alignas(64) uint32_t replacement[37];
        memcpy(replacement, patch->replacement, size);
        uint32_t dst = OSEffectiveToPhysical(address);
        uint32_t src = OSEffectiveToPhysical((uint32_t)(uintptr_t)replacement);
        if (!dst || !src || OSEffectiveToPhysical(address + size - 1) != dst + size - 1 ||
            OSEffectiveToPhysical((uint32_t)(uintptr_t)replacement + size - 1) != src + size - 1) {
            OSReport("[WSU Native] Skipped. Code is outside a contiguous physical range.\n");
            return;
        }
        DCFlushRange(replacement, size);
        kernelCopy(dst, src, size);
        DCInvalidateRange(target, size);
        ICInvalidateRange(target, size);
        OSReport("[WSU Native] %s: %s at text +0x%x\n", patch->name,
                 memcmp(target, patch->replacement, size) ? "Readback failed" : "Applied",
                 patch->offset);
    }

}

void WSUInstallNativeFixes(void) {
    if (!isWiiStreetUTitle())
        return;
    void *address = NULL;
    if (OSDynLoad_Acquire("homebrew_kernel", &kernelModule) != OS_DYNLOAD_OK ||
        OSDynLoad_FindExport(kernelModule, OS_DYNLOAD_EXPORT_FUNC, "KernelCopyData", &address) != OS_DYNLOAD_OK ||
        !address) {
        OSReport("[WSU Native] KernelModule unavailable.\n");
        return;
    }
    kernelCopy = (KernelCopyFn)address;
    registered = OSDynLoad_AddNotifyCallback(onModuleLoaded, NULL) == OS_DYNLOAD_OK;
    if (!registered)
        OSReport("[WSU Native] Could not subscribe to module loads.\n");
}

void WSURemoveNativeFixes(void) {
    if (registered)
        OSDynLoad_DelNotifyCallback(onModuleLoaded, NULL);
    registered = false;
    if (kernelModule)
        OSDynLoad_Release(kernelModule);
    kernelModule = NULL;
    kernelCopy = NULL;
}
