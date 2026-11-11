#define _GNU_SOURCE
#include <assert.h>
#include <stdbool.h>
#include <stdint.h>
#include <stddef.h>
#include <stdio.h>
#include <string.h>
#include <sys/mman.h>
#include <stdarg.h>
typedef void *OSDynLoad_Module;
typedef int OSDynLoad_NotifyReason;
typedef int OSDynLoad_Error;
typedef int OSDynLoad_ExportType;
#define DECL_FUNCTION(res,name,...) res (*real_##name)(__VA_ARGS__); res my_##name(__VA_ARGS__)
#define WUPS_MUST_REPLACE_FOR_PROCESS(...)
typedef struct {char *name;uint32_t textAddr,textOffset,textSize;} OSDynLoad_NotifyData;
#define OS_DYNLOAD_NOTIFY_LOADED 1
#define OS_DYNLOAD_OK 0
#define OS_DYNLOAD_EXPORT_FUNC 0
static unsigned char *code;
static bool loaded;
static unsigned copies,registeredCalls;
static void *flushed;
static uintptr_t unloadOffset;
static bool isWiiStreetUTitle(void){return true;}
static void copyKernel(uint32_t d,uint32_t s,uint32_t n){(void)s;memcpy((void*)(uintptr_t)d,flushed,n);copies++;}
static uint32_t OSEffectiveToPhysical(uint32_t a){return a;}
static void DCFlushRange(void *p,uint32_t n){flushed=p;(void)n;}

static void ICInvalidateRange(void *p,uint32_t n){(void)p;(void)n;}
static void OSReport(const char *f,...){(void)f;}
static int OSDynLoad_Acquire(const char *n,OSDynLoad_Module *m){(void)n;*m=(void*)1;return 0;}
static int stub_FindExport(OSDynLoad_Module m,int kind,const char *n,void **p){(void)m;(void)kind;
 if(!strcmp(n,"KernelCopyData"))*p=(void*)copyKernel;
 else if(!strcmp(n,"jsextension_load"))*p=code+0x1838;
 else if(!strcmp(n,"jsextension_unload"))*p=code+unloadOffset;
 else return -1;
 return 0;
}
static int OSDynLoad_IsModuleLoaded(const char *n,OSDynLoad_Module *m){(void)n;*m=loaded?(void*)2:NULL;return 0;}
static int OSDynLoad_GetModuleName(OSDynLoad_Module m,char *s,int32_t *n){(void)n;strcpy(s,m==(void*)2?"/vol/code/jsextension_ext-sphereview.rpl":"other-extension.rpl");return 0;}
static int OSDynLoad_AddNotifyCallback(void(*f)(OSDynLoad_Module,void*,int,OSDynLoad_NotifyData*),void *c){(void)f;(void)c;registeredCalls++;return 0;}
static void OSDynLoad_DelNotifyCallback(void(*f)(OSDynLoad_Module,void*,int,OSDynLoad_NotifyData*),void*c){(void)f;(void)c;}
static void OSDynLoad_Release(OSDynLoad_Module m){(void)m;}
static int OSDynLoad_FindExport(OSDynLoad_Module m,int t,const char*n,void**p){return stub_FindExport(m,t,n,p);}
#include "native-body.c"
static void seed(unsigned version){memset(code,0,0x20000);memcpy(code+wsuNativePatches[version].offset,wsuNativePatches[version].original,44);memcpy(code+wsuNativePatches[version+2].offset,wsuNativePatches[version+2].original,148);}
int main(void){
 real_OSDynLoad_FindExport=stub_FindExport;
 code=mmap((void*)0x10000000,0x20000,PROT_READ|PROT_WRITE,MAP_PRIVATE|MAP_ANONYMOUS|MAP_FIXED_NOREPLACE,-1,0);assert(code!=MAP_FAILED);
 for(unsigned v=0;v<2;v++){
  seed(v);loaded=true;unloadOffset=v?0x1994:0x19b8;copies=0;WSUInstallNativeFixes();assert(copies==2);patchAlreadyLoadedModule();assert(copies==2);WSURemoveNativeFixes();
  seed(v);loaded=false;copies=0;WSUInstallNativeFixes();assert(copies==0);OSDynLoad_NotifyData info={"jsextension_ext-sphereview.rpl",(uint32_t)(uintptr_t)code,0,0x20000};onModuleLoaded(NULL,NULL,1,&info);assert(copies==2);WSURemoveNativeFixes();
  seed(v);loaded=false;copies=0;WSUInstallNativeFixes();assert(copies==0);loaded=true;void *entry=NULL;assert(my_OSDynLoad_FindExport((void*)2,0,"jsextension_load",&entry)==0);assert(entry==code+0x1838);assert(copies==2);WSURemoveNativeFixes();
  seed(v);copies=0;kernelCopy=copyKernel;entry=NULL;assert(my_OSDynLoad_FindExport((void*)3,0,"jsextension_load",&entry)==0);assert(copies==0);kernelCopy=NULL;
  seed(v);loaded=true;unloadOffset=0x1234;copies=0;WSUInstallNativeFixes();assert(copies==0);WSURemoveNativeFixes();
  memset(code,0,0x20000);loaded=true;unloadOffset=v?0x1994:0x19b8;copies=0;WSUInstallNativeFixes();assert(copies==0);WSURemoveNativeFixes();
 }
 assert(registeredCalls==10);puts("PASS: already-loaded, successful-null absent handle, future notification, export hook before entry, unrelated module rejection, idempotence and unknown code/layout rejection for v96/v144");
}
