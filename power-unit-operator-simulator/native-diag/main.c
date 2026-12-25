#include "telemetry_diag.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int run_stream_check(void) {
    /* 7 синтетических отсчётов мощности ВВЭР-1200 (в 0.1% Nном):
       980 (98.0%), 995 (99.5%), 1010 (101.0%), 1035 (103.5% -> warn),
       1150 (115.0% -> crit), 1085 (108.5% -> crit), 1095 (109.5% -> crit).
       Ожидается: warn_count = 1, crit_count = 3, peak = 1150, final_crit_limit = 1070. */
    const int64_t samples[7] = {980, 995, 1010, 1035, 1150, 1085, 1095};
    const int64_t warn_limit = 1020;
    const int64_t crit_limit = 1070;
    AlarmSummary summary;

    analyze_telemetry_stream(samples, 7, warn_limit, crit_limit, &summary);

    printf("STREAM_CHECK warn=%d crit=%d peak=%lld final_crit_limit=%lld\n",
           summary.warn_count,
           summary.crit_count,
           (long long)summary.peak_power,
           (long long)summary.final_crit_limit);

    if (summary.warn_count != 1 || summary.crit_count != 3 || summary.final_crit_limit != 1070) {
        printf("STATUS=FAIL (expected warn=1 crit=3 final_crit_limit=1070)\n");
        return 1;
    }
    printf("STATUS=PASS\n");
    return 0;
}

static int run_asm_check(void) {
    /* Вызов 1: штатный (5 отсчётов: 2 warn [1030, 1065] + 1 crit [1085] => raw=120, bonus=+10 => 130) */
    const int64_t batch1[5] = {980, 1015, 1030, 1065, 1085};
    int64_t res1 = evaluate_vver_batch(batch1, 5, 1020, 1070);

    /* Вызов 2: изменённые аргументы (6 отсчётов, crit_limit снижен до 1050:
       1030 -> warn(+10), 1065 -> crit(+100), 1085 -> crit(+100), 1050 -> crit(+100)
       => raw=310, bonus=+12 => 322) */
    const int64_t batch2[6] = {980, 1015, 1030, 1065, 1085, 1050};
    int64_t res2 = evaluate_vver_batch(batch2, 6, 1020, 1050);

    /* Граничные случаи */
    const int64_t edge_exact[2] = {1020, 1070}; /* ровно на границах: 10 + 100 = 110, +4 = 114 */
    int64_t res_exact = evaluate_vver_batch(edge_exact, 2, 1020, 1070);
    int64_t res_empty = evaluate_vver_batch(batch1, 0, 1020, 1070);
    int64_t res_null = evaluate_vver_batch(NULL, 5, 1020, 1070);

    printf("ASM_CHECK call1=%lld call2=%lld exact=%lld empty=%lld null=%lld\n",
           (long long)res1,
           (long long)res2,
           (long long)res_exact,
           (long long)res_empty,
           (long long)res_null);

    if (res1 == 130 && res2 == 322 && res_exact == 114 && res_empty == -1 && res_null == -1) {
        printf("STATUS=PASS\n");
        return 0;
    }
    printf("STATUS=FAIL\n");
    return 1;
}

static int run_assert_probe(void) {
    int64_t margin = validate_nominal_margin(-5);
    printf("ASSERT_PROBE_RETURNED margin=%lld\n", (long long)margin);
    return 0;
}

static int run_stdin_bridge(void) {
    int64_t values[256];
    int64_t count = 0;
    long long v = 0;
    while (count < 256 && scanf("%lld", &v) == 1) {
        values[count++] = (int64_t)v;
    }
    int64_t score = evaluate_vver_batch(values, count, 1020, 1070);
    printf("{\"count\":%lld,\"severityScore\":%lld}\n", (long long)count, (long long)score);
    return 0;
}

int main(int argc, char **argv) {
    if (argc < 2 || strcmp(argv[1], "--stream") == 0) {
        return run_stream_check();
    }
    if (strcmp(argv[1], "--asm-test") == 0) {
        return run_asm_check();
    }
    if (strcmp(argv[1], "--assert-probe") == 0) {
        return run_assert_probe();
    }
    if (strcmp(argv[1], "--stdin") == 0) {
        return run_stdin_bridge();
    }
    fprintf(stderr, "Usage: %s [--stream|--asm-test|--assert-probe|--stdin]\n", argv[0]);
    return 2;
}
