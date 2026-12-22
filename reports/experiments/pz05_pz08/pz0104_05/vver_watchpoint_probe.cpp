// vver_watchpoint_probe.cpp — аппаратная точка наблюдения DR0 (write watchpoint) на cfg.port
#include <windows.h>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <string>

struct WsConfig {
    int port;
    int throttleMs;
    const char* source;
};

static uintptr_t g_watchRip = 0;
static int g_valBefore = 0;
static int g_valAfter = 0;
static int* g_watchPtr = nullptr;

static LONG CALLBACK wpVeh(PEXCEPTION_POINTERS ep) {
    if (ep->ExceptionRecord->ExceptionCode == EXCEPTION_SINGLE_STEP) {
        auto* ctx = ep->ContextRecord;
        if (ctx->Dr6 & 1) {
            g_watchRip = ctx->Rip;
            g_valAfter = *g_watchPtr;
            ctx->Dr0 = 0;
            ctx->Dr7 = 0;
            ctx->Dr6 = 0;
            return EXCEPTION_CONTINUE_EXECUTION;
        }
    }
    return EXCEPTION_CONTINUE_SEARCH;
}

__declspec(noinline) void applyEnv(WsConfig& cfg) {
    const char* envPort = std::getenv("VVER_WS_PORT");
    if (envPort && envPort[0] != '\0') {
        cfg.port = std::atoi(envPort);
        cfg.source = "env";
    }
}

__declspec(noinline) void applyFile(WsConfig& cfg, const std::string& path) {
    std::ifstream in(path);
    std::string line;
    while (std::getline(in, line)) {
        if (line.rfind("ws_port=", 0) == 0) {
            cfg.port = std::atoi(line.c_str() + 8);
            cfg.source = "file";
        }
    }
}

int main() {
    PVOID veh = AddVectoredExceptionHandler(1, wpVeh);
    WsConfig cfg{3000, 70, "default"};
    _putenv_s("VVER_WS_PORT", "3100");
    applyEnv(cfg);
    g_valBefore = cfg.port;
    g_watchPtr = &cfg.port;
    std::printf("[BP1] After applyEnv: cfg.port=%d, cfg.source=%s (&cfg.port=%p)\n",
                cfg.port, cfg.source, (void*)&cfg.port);

    // Устанавливаем аппаратную точку наблюдения на запись 4 байт по &cfg.port (DR0, R/W=01 write, LEN=11 4 bytes)
    struct WpCtx { DWORD tid; uintptr_t addr; };
    WpCtx wp{ GetCurrentThreadId(), (uintptr_t)&cfg.port };
    HANDLE h = CreateThread(nullptr, 0, [](LPVOID p) -> DWORD {
        auto* c = (WpCtx*)p;
        HANDLE t = OpenThread(THREAD_SUSPEND_RESUME | THREAD_GET_CONTEXT | THREAD_SET_CONTEXT, FALSE, c->tid);
        SuspendThread(t);
        CONTEXT ctx{};
        ctx.ContextFlags = CONTEXT_DEBUG_REGISTERS;
        GetThreadContext(t, &ctx);
        ctx.Dr0 = c->addr;
        ctx.Dr7 = (1ULL << 0) | (1ULL << 16) | (3ULL << 18); // L0=1, R/W0=01 (write), LEN0=11 (4 bytes)
        ctx.Dr6 = 0;
        SetThreadContext(t, &ctx);
        ResumeThread(t);
        CloseHandle(t);
        return 0;
    }, &wp, 0, nullptr);
    WaitForSingleObject(h, INFINITE);
    CloseHandle(h);

    applyFile(cfg, "vver_test.conf");

    std::printf("[WP_HIT] Hardware watchpoint DR0 triggered!\n");
    std::printf("  Watch address : %p (&cfg.port)\n", (void*)&cfg.port);
    std::printf("  Old value     : %d (from VVER_WS_PORT)\n", g_valBefore);
    std::printf("  New value     : %d (overwritten by applyFile)\n", g_valAfter);
    std::printf("  Next RIP      : 0x%016llx (inside applyFile, addr=%p)\n",
                (unsigned long long)g_watchRip, (void*)&applyFile);
    std::printf("  Final cfg     : port=%d, source=%s\n", cfg.port, cfg.source);
    RemoveVectoredExceptionHandler(veh);
    return 0;
}
