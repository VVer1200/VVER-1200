set pagination off
set confirm off
break evaluate_vver_batch
run --asm-test
echo \n--- DEBUG (-O0 -g3): пошаговое исполнение evaluate_vver_batch ---\n
info args
next
next
next
next
info locals
step
echo \n--- DEBUG (-O0 -g3): вход в compute_weighted_bonus (не встроена) ---\n
bt
info args
info locals
finish
info locals
quit
