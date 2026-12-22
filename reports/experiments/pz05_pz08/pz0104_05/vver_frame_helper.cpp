// vver_frame_helper.cpp — нативный вспомогательный модуль проверки кадров и конфигурации ВВЭР-1200
#include <cassert>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <string>
#include <windows.h>
#include <intrin.h>

extern "C" int vver_check_magic(const unsigned char* buf, size_t len);

struct WsConfig {
    int port;
    int throttleMs;
    const char* source;
};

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
        } else if (line.rfind("throttle_ms=", 0) == 0) {
            cfg.throttleMs = std::atoi(line.c_str() + 12);
        }
    }
}

// Версия с дефектом: порядок applyEnv -> applyFile нарушает приоритет CR-001 (env > file > default)
__declspec(noinline) WsConfig loadConfig(const std::string& confPath, bool fixedOrder) {
    WsConfig cfg{3000, 70, "default"};
    if (fixedOrder) {
        applyFile(cfg, confPath);
        applyEnv(cfg);
    } else {
        applyEnv(cfg);
        applyFile(cfg, confPath);
    }
    return cfg;
}

__declspec(noinline) int validateFrameHeader(const unsigned char* buf, size_t len, int channelIndex, int maxChannels) {
    assert(channelIndex >= 0 && channelIndex < maxChannels);
    int ok = vver_check_magic(buf, len);
    if (ok) {
        return 100 + channelIndex;
    }
    return -1;
}

// Инструментальная трассировка Microsoft x64 ABI (регистры, RSP, адрес возврата, RAX)
// через контекст аппаратной точки останова / векторного обработчика на входе в vver_check_magic
static volatile int g_trapCount = 0;

int main(int argc, char** argv) {
    bool fixed = (argc > 1 && std::strcmp(argv[1], "--fixed") == 0);
    bool testAssert = (argc > 1 && std::strcmp(argv[1], "--bad-channel") == 0);

    std::string confPath = "vver_test.conf";
    {
        std::ofstream out(confPath);
        out << "ws_port=3000\n";
        out << "throttle_ms=70\n";
    }
    _putenv_s("VVER_WS_PORT", "3100");

    WsConfig cfg = loadConfig(confPath, fixed);
    std::printf("[CONFIG] mode=%s port=%d throttleMs=%d source=%s\n",
                fixed ? "FIXED" : "BUGGY", cfg.port, cfg.throttleMs, cfg.source);

    unsigned char validFrame[16] = {'V','V','E','R', 0x01, 0x00, 0x00, 0x0C, 0x7B, 0x7D};
    unsigned char shortFrame[3]  = {'V','V','E'};

    int r1 = validateFrameHeader(validFrame, sizeof(validFrame), 0, 4);
    int r2 = validateFrameHeader(shortFrame, sizeof(shortFrame), 0, 4);
    std::printf("[ASM_CHECK] valid(buf=%p, len=%zu) -> %d (raw=%d)\n",
                (void*)validFrame, sizeof(validFrame), r1, vver_check_magic(validFrame, sizeof(validFrame)));
    std::printf("[ASM_CHECK] short(buf=%p, len=%zu) -> %d (raw=%d)\n",
                (void*)shortFrame, sizeof(shortFrame), r2, vver_check_magic(shortFrame, sizeof(shortFrame)));

    if (testAssert) {
        std::printf("[ASSERT_TEST] Calling validateFrameHeader with channelIndex=5, maxChannels=4\n");
        int r3 = validateFrameHeader(validFrame, sizeof(validFrame), 5, 4);
        std::printf("[ASSERT_TEST] Returned %d (assert was NOT active!)\n", r3);
    }
    return 0;
}
