set pagination off
set confirm off
break evaluate_vver_batch
run --asm-test
echo \n--- RELEASE (-O2 -g -DNDEBUG): пошаговое исполнение evaluate_vver_batch ---\n
info args
info locals
next
info locals
next
info locals
step
bt
info locals
quit
