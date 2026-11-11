#include <coreinit/cache.h>
#include <coreinit/debug.h>
#include <coreinit/dynload.h>
#include <coreinit/memorymap.h>
#include <coreinit/title.h>
#include <stdbool.h>
#include <stdint.h>
#include <string.h>
#include <wups.h>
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
static void patchExportedModule(OSDynLoad_Module sphere, void *load);

DECL_FUNCTION(OSDynLoad_Error, OSDynLoad_FindExport, OSDynLoad_Module module,
              OSDynLoad_ExportType type, const char *name, void **address) {
    OSDynLoad_Error result = real_OSDynLoad_FindExport(module, type, name, address);
    if (result == OS_DYNLOAD_OK && type == OS_DYNLOAD_EXPORT_FUNC && name &&
        !strcmp(name, "jsextension_load") && address && *address && kernelCopy &&
        isWiiStreetUTitle())
        patchExportedModule(module, *address);
    return result;
}

WUPS_MUST_REPLACE_FOR_PROCESS(OSDynLoad_FindExport, WUPS_LOADER_LIBRARY_COREINIT,
                              OSDynLoad_FindExport, WUPS_FP_TARGET_PROCESS_GAME);

static void applyNativeFixes(uint32_t textAddr, uint32_t textSize) {
    unsigned recognized = 0;
    for (size_t i = 0; i < sizeof(wsuNativePatches) / sizeof(wsuNativePatches[0]); ++i) {
        const struct WsuNativePatch *patch = &wsuNativePatches[i];
        const uint32_t size = patch->words * sizeof(uint32_t);
        if (patch->offset > textSize || size > textSize - patch->offset)
            continue;
        uint32_t address = textAddr + patch->offset;
        void *target = (void *)(uintptr_t)address;
        if (!memcmp(target, patch->replacement, size)) {
            ++recognized;
            OSReport("[WSU Native] %s: Already applied at text +0x%x\n", patch->name, patch->offset);
            continue;
        }
        if (memcmp(target, patch->original, size))
            continue;
        ++recognized;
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
        // dcbi faults against this read-only text mapping on real hardware.
        // Match FunctionPatcherModule's kernel-copy + dcbf/icbi sequence.
        DCFlushRange(target, size);
        ICInvalidateRange(target, size);
        OSReport("[WSU Native] %s: %s at text +0x%x\n", patch->name,
                 memcmp(target, patch->replacement, size) ? "Readback failed" : "Applied",
                 patch->offset);
    }
    if (recognized != 2)
        OSReport("[WSU Native] Recognized %u of 2 fixes at text 0x%x size 0x%x.\n",
                 recognized, textAddr, textSize);
}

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
    OSReport("[WSU Native] SphereView load notification: %s\n", name);
    applyNativeFixes(info->textAddr, info->textSize);
}

static void patchExportedModule(OSDynLoad_Module sphere, void *load) {
    char moduleName[256] = {0};
    int32_t length = sizeof(moduleName);
    if (OSDynLoad_GetModuleName(sphere, moduleName, &length) != OS_DYNLOAD_OK)
        return;
    moduleName[sizeof(moduleName) - 1] = 0;
    const char *name = strrchr(moduleName, '/');
    name = name ? name + 1 : moduleName;
    if (strcmp(name, "jsextension_ext-sphereview") &&
        strcmp(name, "jsextension_ext-sphereview.rpl"))
        return;
    /* Both verified v96/v144 binaries export jsextension_load at text +0x1838.
       The unload export independently identifies their exact text span. Do not
       acquire an absent module: loading it early could change initialization. */
    void *unload = NULL;
    if (real_OSDynLoad_FindExport(sphere, OS_DYNLOAD_EXPORT_FUNC, "jsextension_unload", &unload) != OS_DYNLOAD_OK)
        return;
    uintptr_t entry = (uintptr_t)load;
    if (entry < 0x1838)
        return;
    uint32_t base = (uint32_t)(entry - 0x1838);
    uint32_t size;
    if ((uintptr_t)unload == (uintptr_t)base + 0x19b8)
        size = 0x1f214;
    else if ((uintptr_t)unload == (uintptr_t)base + 0x1994)
        size = 0x1f97c;
    else {
        OSReport("[WSU Native] Loaded SphereView export layout is unrecognized.\n");
        return;
    }
    OSReport("[WSU Native] Checking SphereView before its exported entry executes.\n");
    applyNativeFixes(base, size);
}

static void patchAlreadyLoadedModule(void) {
    OSDynLoad_Module sphere = NULL;
    OSDynLoad_Error status = OSDynLoad_IsModuleLoaded("jsextension_ext-sphereview", &sphere);
    // Success may still return a null handle when the module is absent.
    if (status != OS_DYNLOAD_OK || !sphere) {
        OSReport("[WSU Native] Waiting for SphereView entry lookup (status 0x%x, handle %p).\n",
                 (unsigned)status, sphere);
        return;
    }
    void *load = NULL;
    status = real_OSDynLoad_FindExport(sphere, OS_DYNLOAD_EXPORT_FUNC, "jsextension_load", &load);
    if (status == OS_DYNLOAD_OK && load)
        patchExportedModule(sphere, load);
    else
        OSReport("[WSU Native] SphereView entry lookup deferred (status 0x%x, handle %p).\n",
                 (unsigned)status, sphere);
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
    patchAlreadyLoadedModule();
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
