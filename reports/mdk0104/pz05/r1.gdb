set pagination off
set confirm off
break telemetry_diag.c:28
run --stream
echo \n--- BREAKPOINT 1: telemetry_diag.c:28 (проверка Гипотезы 1: аргументы и инициализация ctx) ---\n
bt
info frame
info args
info locals
print &ctx.ring[0]
print &ctx.ring[4]
print &ctx.crit_limit
echo \n--- HARDWARE WATCHPOINT: watch ctx.crit_limit (проверка Гипотезы 2: кто перезаписывает порог) ---\n
watch ctx.crit_limit
continue
bt
info args
info locals
print &ctx->ring[slot]
print &ctx->crit_limit
up
print i
print samples[i]
continue
quit
