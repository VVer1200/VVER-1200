#ifndef VVER_TELEMETRY_DIAG_H
#define VVER_TELEMETRY_DIAG_H

#include <stdint.h>

#define VVER_RING_CAP 4

typedef struct {
    int64_t ring[VVER_RING_CAP];
    int64_t crit_limit;
    int64_t warn_limit;
    int warn_count;
    int crit_count;
    int64_t peak_power;
} DiagContext;

typedef struct {
    int warn_count;
    int crit_count;
    int64_t peak_power;
    int64_t final_crit_limit;
} AlarmSummary;

/* Ассемблерная функция (vver_alarm_check.s, System V AMD64 ABI) */
int64_t vver_classify_alarm_zone(
    const int64_t *values,
    int64_t count,
    int64_t warn_limit,
    int64_t crit_limit
);

/* Анализ потока синтетической телеметрии ВВЭР-1200 */
void analyze_telemetry_stream(
    const int64_t *samples,
    int count,
    int64_t warn_limit,
    int64_t crit_limit,
    AlarmSummary *out
);

/* Вызывающая функция для ПЗ №5 (Р3, Р4, Р5, Р6) */
int64_t evaluate_vver_batch(
    const int64_t *samples,
    int64_t count,
    int64_t warn_limit,
    int64_t crit_limit
);

/* Проверка инварианта запаса мощности (для сравнения Debug assert vs Release -DNDEBUG) */
int64_t validate_nominal_margin(int64_t margin_x10);

#endif
