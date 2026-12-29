.intel_syntax noprefix
.text
.globl vver_classify_alarm_zone
.type vver_classify_alarm_zone, @function

# int64_t vver_classify_alarm_zone(
#     const int64_t *values,   # rdi: указатель на массив отсчётов мощности (в 0.1% Nном)
#     int64_t count,           # rsi: количество отсчётов
#     int64_t warn_limit,      # rdx: порог предупредительной сигнализации (напр., 1020 = 102.0%)
#     int64_t crit_limit       # rcx: порог аварийной защиты АЗ-1 (напр., 1070 = 107.0%)
# );
# Возвращает в rax суммарный индекс тяжести:
#   +100 за каждый отсчёт >= crit_limit,
#   +10  за каждый отсчёт >= warn_limit и < crit_limit,
#   -1   при некорректном входе (values == NULL или count <= 0).

vver_classify_alarm_zone:
    push rbp
    mov rbp, rsp
    push rbx                    # сохраняем callee-saved регистр rbx (ABI System V AMD64)

    test rdi, rdi               # проверка values == NULL
    jz .L_invalid
    cmp rsi, 0                  # проверка count <= 0
    jle .L_invalid

    xor rbx, rbx                # rbx = накопленный индекс тяжести (score = 0)
    xor r8, r8                  # r8  = индекс цикла i = 0

.L_loop:
    cmp r8, rsi                 # i < count ?
    jge .L_done
    mov r9, QWORD PTR [rdi + r8*8]   # r9 = values[i]
    cmp r9, rcx                 # values[i] >= crit_limit ?
    jge .L_crit
    cmp r9, rdx                 # values[i] >= warn_limit ?
    jge .L_warn
    jmp .L_next

.L_crit:
    add rbx, 100                # критическое превышение (АЗ-1)
    jmp .L_next

.L_warn:
    add rbx, 10                 # предупредительная зона

.L_next:
    inc r8                      # i++
    jmp .L_loop

.L_done:
    mov rax, rbx                # возвращаемое значение в rax
    pop rbx                     # восстанавливаем callee-saved rbx
    pop rbp
    ret

.L_invalid:
    mov rax, -1
    pop rbx
    pop rbp
    ret

.size vver_classify_alarm_zone, .-vver_classify_alarm_zone
.section .note.GNU-stack,"",@progbits
