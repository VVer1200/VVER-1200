// vver_abi_probe.cpp — реальный захват регистров Microsoft x64 и аппаратной точки наблюдения DR0 (Win32 Debug API)
#include <windows.h>
#include <cstdint>
#include <cstdio>
#include <cstring>

extern "C" int vver_check_magic(const unsigned char* buf, size_t len);

struct ProbeState {
    uintptr_t entryAddr;
    uintptr_t retAddr;
    uintptr_t rspAtEntry;
    uintptr_t rcxAtEntry;
    uintptr_t rdxAtEntry;
    uintptr_t rbxBefore, rbpBefore, r12Before;
    uintptr_t rbxAfter, rbpAfter, r12After;
    uint64_t  raxAfter;
    bool      capturedEntry;
    bool      capturedReturn;
};

static ProbeState g_probe{};

static LONG CALLBACK vehHandler(PEXCEPTION_POINTERS ep) {
    if (ep->ExceptionRecord->ExceptionCode == EXCEPTION_SINGLE_STEP) {
        auto* ctx = ep->ContextRecord;
        if (!g_probe.capturedEntry && ctx->Rip == g_probe.entryAddr) {
            g_probe.capturedEntry = true;
            g_probe.rcxAtEntry = ctx->Rcx;
            g_probe.rdxAtEntry = ctx->Rdx;
            g_probe.rspAtEntry = ctx->Rsp;
            g_probe.retAddr    = *(uintptr_t*)ctx->Rsp;
            g_probe.rbxBefore  = ctx->Rbx;
            g_probe.rbpBefore  = ctx->Rbp;
            g_probe.r12Before  = ctx->R12;
            // Переставляем аппаратную точку останова DR0 на адрес возврата [rsp]
            ctx->Dr0 = g_probe.retAddr;
            ctx->Dr7 = (1ULL << 0); // local execute breakpoint on DR0
            ctx->Dr6 = 0;
            return EXCEPTION_CONTINUE_EXECUTION;
        }
        if (g_probe.capturedEntry && !g_probe.capturedReturn && ctx->Rip == g_probe.retAddr) {
            g_probe.capturedReturn = true;
            g_probe.raxAfter  = ctx->Rax;
            g_probe.rbxAfter  = ctx->Rbx;
            g_probe.rbpAfter  = ctx->Rbp;
            g_probe.r12After  = ctx->R12;
            ctx->Dr0 = 0;
            ctx->Dr7 = 0;
            ctx->Dr6 = 0;
            return EXCEPTION_CONTINUE_EXECUTION;
        }
    }
    return EXCEPTION_CONTINUE_SEARCH;
}

static void runCallProbe(const char* label, const unsigned char* buf, size_t len) {
    std::memset(&g_probe, 0, sizeof(g_probe));
    g_probe.entryAddr = (uintptr_t)&vver_check_magic;

    // Ставим аппаратную точку останова на исполнение первой инструкции vver_check_magic (DR0)
    HANDLE hThread = GetCurrentThread();
    // Для установки DR0 на текущий поток используем вспомогательный поток
    struct SetBpCtx { DWORD tid; uintptr_t addr; };
    SetBpCtx bp{ GetCurrentThreadId(), g_probe.entryAddr };
    HANDLE helper = CreateThread(nullptr, 0, [](LPVOID p) -> DWORD {
        auto* c = (SetBpCtx*)p;
        HANDLE t = OpenThread(THREAD_SUSPEND_RESUME | THREAD_GET_CONTEXT | THREAD_SET_CONTEXT, FALSE, c->tid);
        SuspendThread(t);
        CONTEXT ctx{};
        ctx.ContextFlags = CONTEXT_DEBUG_REGISTERS;
        GetThreadContext(t, &ctx);
        ctx.Dr0 = c->addr;
        ctx.Dr7 = (1ULL << 0); // L0=1, R/W0=00 (execute), LEN0=00
        ctx.Dr6 = 0;
        SetThreadContext(t, &ctx);
        ResumeThread(t);
        CloseHandle(t);
        return 0;
    }, &bp, 0, nullptr);
    WaitForSingleObject(helper, INFINITE);
    CloseHandle(helper);

    int res = vver_check_magic(buf, len);

    std::printf("=== %s ===\n", label);
    std::printf("  buf=%p  len=%zu (0x%zx)  return=%d\n", (const void*)buf, len, len, res);
    std::printf("  entry RIP = 0x%016llx\n", (unsigned long long)g_probe.entryAddr);
    std::printf("  RCX (arg1)= 0x%016llx  (matches buf: %s)\n", (unsigned long long)g_probe.rcxAtEntry, g_probe.rcxAtEntry == (uintptr_t)buf ? "YES" : "NO");
    std::printf("  RDX (arg2)= 0x%016llx  (matches len: %s)\n", (unsigned long long)g_probe.rdxAtEntry, g_probe.rdxAtEntry == len ? "YES" : "NO");
    std::printf("  RSP entry = 0x%016llx  (RSP mod 16 = %llu)\n", (unsigned long long)g_probe.rspAtEntry, (unsigned long long)(g_probe.rspAtEntry % 16));
    std::printf("  [RSP] ret = 0x%016llx\n", (unsigned long long)g_probe.retAddr);
    std::printf("  RAX after = 0x%016llx  (EAX = %u)\n", (unsigned long long)g_probe.raxAfter, (unsigned)(g_probe.raxAfter & 0xFFFFFFFFu));
    std::printf("  Callee-saved unchanged (RBX/RBP/R12): %s\n",
                (g_probe.rbxBefore == g_probe.rbxAfter && g_probe.rbpBefore == g_probe.rbpAfter && g_probe.r12Before == g_probe.r12After) ? "YES" : "NO");
}

int main() {
    PVOID veh = AddVectoredExceptionHandler(1, vehHandler);
    unsigned char validFrame[16] = {'V','V','E','R', 0x01, 0x00, 0x00, 0x0C, 0x7B, 0x7D};
    unsigned char shortFrame[3]  = {'V','V','E'};
    runCallProbe("CALL 1: valid VVER frame (len=16)", validFrame, sizeof(validFrame));
    runCallProbe("CALL 2: short boundary frame (len=3)", shortFrame, sizeof(shortFrame));
    RemoveVectoredExceptionHandler(veh);
    return 0;
}
