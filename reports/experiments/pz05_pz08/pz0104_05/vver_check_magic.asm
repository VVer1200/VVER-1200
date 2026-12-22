; vver_check_magic.asm — MASM x64 (Microsoft x64 ABI)
; Прототип в C++: extern "C" int vver_check_magic(const unsigned char* buf, size_t len);
; Назначение: проверяет, что len >= 4 и первые 4 байта буфера кадра телеметрии
; образуют сигнатуру 'VVER' (0x52455656 в little-endian: байты 56 56 45 52).
; Microsoft x64 ABI:
;   rcx = buf (const unsigned char*)
;   rdx = len (size_t)
;   eax = возвращаемое значение (1 — валидная сигнатура, 0 — нет)
;   Сохраняемые регистры (rbx, rbp, rdi, rsi, r12-r15) не изменяются.

.code
PUBLIC vver_check_magic

vver_check_magic PROC
    xor     eax, eax                ; результат = 0 (обнуляем eax целиком)
    test    rcx, rcx                ; buf == nullptr ?
    jz      done
    cmp     rdx, 4                  ; len < 4 ?
    jb      done
    cmp     dword ptr [rcx], 52455656h ; 'VVER' (56 56 45 52 LE)
    sete    al                      ; al = 1, если сигнатура совпала
done:
    ret
vver_check_magic ENDP

END
