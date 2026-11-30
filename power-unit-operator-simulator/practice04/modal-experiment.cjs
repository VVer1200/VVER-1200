
const { performance } = require('node:perf_hooks');

const TIMEOUT = 3000;
const BLOCK_DELAY = 500;
const BLOCK_DURATION = 2200;

const WARMUP = 2;
const MEASUREMENTS = 5;

// Искусственная нагрузка на основной поток
function blockThread(duration) {
    const start = performance.now();

    while (performance.now() - start < duration) {
        Math.sqrt(123456789);
    }
}

// Базовая модель таймера AZConfirmModal
function baseline(onCancel) {
    let secondsLeft = TIMEOUT / 1000;

    const timer = setInterval(() => {
        secondsLeft--;

        if (secondsLeft <= 0) {
            clearInterval(timer);
            onCancel();
        }
    }, 1000);
}

// Альтернативная модель с абсолютным сроком
function alternative(onCancel) {
    const deadline = performance.now() + TIMEOUT;

    const timer = setInterval(() => {
        const remaining = deadline - performance.now();

        if (remaining <= 0) {
            clearInterval(timer);
            onCancel();
        }
    }, 1000);
}

// Выполнение одного измерения
function measure(implementation) {
    return new Promise(resolve => {
        const start = performance.now();

        const loadTimer = setTimeout(() => {
            blockThread(BLOCK_DURATION);
        }, BLOCK_DELAY);

        implementation(() => {
            clearTimeout(loadTimer);

            const elapsed = performance.now() - start;

            resolve({
                elapsed,
                error: Math.abs(elapsed - TIMEOUT)
            });
        });
    });
}

function median(values) {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
}

function printResults(name, results) {
    const errors = results.map(r => r.error);
    const times = results.map(r => r.elapsed);

    console.log('\nVariant:', name);

    console.log(
        'Elapsed (ms):',
        times.map(v => v.toFixed(2)).join(', ')
    );

    console.log(
        'Errors (ms):',
        errors.map(v => v.toFixed(2)).join(', ')
    );

    console.log('Min error:', Math.min(...errors).toFixed(2));
    console.log('Median error:', median(errors).toFixed(2));
    console.log('Max error:', Math.max(...errors).toFixed(2));

    return median(errors);
}

async function main() {
    console.log('=== AZConfirmModal R5-R6 ===');
    console.log('Node:', process.version);
    console.log('Timeout:', TIMEOUT, 'ms');
    console.log('Block delay:', BLOCK_DELAY, 'ms');
    console.log('Block duration:', BLOCK_DURATION, 'ms');
    console.log('Warm-up:', WARMUP);
    console.log('Measurements:', MEASUREMENTS);

    console.log('\nWarming up...');

    for (let i = 0; i < WARMUP; i++) {
        await measure(baseline);
        await measure(alternative);
    }

    const baseResults = [];
    const altResults = [];

    console.log('Measuring...');

    for (let i = 0; i < MEASUREMENTS; i++) {
        if (i % 2 === 0) {
            baseResults.push(await measure(baseline));
            altResults.push(await measure(alternative));
        } else {
            altResults.push(await measure(alternative));
            baseResults.push(await measure(baseline));
        }

        console.log('Iteration', i + 1, 'completed');
    }

    const baseError = printResults(
        'Baseline (R5)',
        baseResults
    );

    const altError = printResults(
        'Alternative (R6)',
        altResults
    );

    const improvement = baseError > 0
        ? (1 - altError / baseError) * 100
        : 0;

    console.log('\nError reduction:',
        improvement.toFixed(2) + '%');

    console.log('Hypothesis:',
        improvement >= 80
            ? 'CONFIRMED'
            : 'NOT CONFIRMED');

    console.log('\nEXPERIMENT COMPLETED');
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
