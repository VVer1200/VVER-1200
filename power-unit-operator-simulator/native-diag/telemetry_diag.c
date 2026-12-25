#include "telemetry_diag.h"
#include <assert.h>
#include <stddef.h>

/* Кольцевой буфер последних 4 отсчётов телеметрии (намеренный дефект индексации для Р1: % 5 вместо % 4) */
static void record_ring_sample(DiagContext *ctx, int seq_idx, int64_t power_x10) {
    int slot = seq_idx % (VVER_RING_CAP + 1); /* ДЕФЕКТ: при seq_idx == 4 пишет в ring[4] -> crit_limit */
    ctx->ring[slot] = power_x10;
}

void analyze_telemetry_stream(
    const int64_t *samples,
    int count,
    int64_t warn_limit,
    int64_t crit_limit,
    AlarmSummary *out
) {
    DiagContext ctx;
    for (int k = 0; k < VVER_RING_CAP; k++) {
        ctx.ring[k] = 0;
    }
    ctx.crit_limit = crit_limit;
    ctx.warn_limit = warn_limit;
    ctx.warn_count = 0;
    ctx.crit_count = 0;
    ctx.peak_power = 0;

    for (int i = 0; i < count; i++) {
        int64_t power = samples[i];
        record_ring_sample(&ctx, i, power);
        if (power > ctx.peak_power) {
            ctx.peak_power = power;
        }
        if (power >= ctx.crit_limit) {
            ctx.crit_count++;
        } else if (power >= ctx.warn_limit) {
            ctx.warn_count++;
        }
    }

    if (out != NULL) {
        out->warn_count = ctx.warn_count;
        out->crit_count = ctx.crit_count;
        out->peak_power = ctx.peak_power;
        out->final_crit_limit = ctx.crit_limit;
    }
}

static int64_t compute_weighted_bonus(int64_t base_score, int64_t count) {
    int64_t normalized = base_score;
    if (base_score >= 100 && count > 0) {
        normalized += count * 2;
    }
    return normalized;
}

__attribute__((noinline))
int64_t evaluate_vver_batch(
    const int64_t *samples,
    int64_t count,
    int64_t warn_limit,
    int64_t crit_limit
) {
    int64_t effective_warn = warn_limit;
    int64_t effective_crit = crit_limit;
    int64_t raw_score = vver_classify_alarm_zone(samples, count, effective_warn, effective_crit);
    if (raw_score < 0) {
        return raw_score;
    }
    int64_t adjusted = compute_weighted_bonus(raw_score, count);
    return adjusted;
}

int64_t validate_nominal_margin(int64_t margin_x10) {
    assert(margin_x10 >= 0 && "Thermal power margin must be non-negative");
    return margin_x10;
}
