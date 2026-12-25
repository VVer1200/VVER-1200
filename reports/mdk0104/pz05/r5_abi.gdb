set pagination off
set confirm off
break *vver_classify_alarm_zone
run --asm-test
echo \n=== ВЫЗОВ 1 (штатный: count=5, warn=1020, crit=1070) — ВХОД В vver_classify_alarm_zone ===\n
info registers rdi rsi rdx rcx rax rbx rsp rbp rip
x/1a $rsp
x/5gd $rdi
stepi
stepi
stepi
bt 2
finish
echo \n=== ВЫЗОВ 1 — ПОСЛЕ ВОЗВРАТА (ret) ===\n
info registers rax rbx rsp rip

continue
echo \n=== ВЫЗОВ 2 (изменённые аргументы: count=6, warn=1020, crit=1050) — ВХОД В vver_classify_alarm_zone ===\n
info registers rdi rsi rdx rcx rax rbx rsp rbp rip
x/1a $rsp
x/6gd $rdi
stepi
stepi
stepi
finish
echo \n=== ВЫЗОВ 2 — ПОСЛЕ ВОЗВРАТА (ret) ===\n
info registers rax rbx rsp rip
quit
