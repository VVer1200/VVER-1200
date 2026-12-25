CC = gcc
CFLAGS_COMMON = -Wall -Wextra -std=c11
CFLAGS_DEBUG = -O0 -g3 -fno-omit-frame-pointer $(CFLAGS_COMMON)
CFLAGS_RELEASE = -O2 -DNDEBUG $(CFLAGS_COMMON)
SRC = main.c telemetry_diag.c vver_alarm_check.s

.PHONY: all debug release clean

all: debug release

debug:
	$(CC) $(CFLAGS_DEBUG) $(SRC) -o vver_diag_debug

release:
	$(CC) $(CFLAGS_RELEASE) $(SRC) -o vver_diag_release

clean:
	rm -f vver_diag_debug vver_diag_release
