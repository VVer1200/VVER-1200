
const { Worker, isMainThread, parentPort, workerData }
    = require('node:worker_threads');

const { performance } = require('node:perf_hooks');
const assert = require('node:assert/strict');
const http = require('node:http');
const os = require('node:os');

const SIZE = Number(process.argv[3] || 20000000);
const LOGICAL = os.cpus().length;

// ==========================================
// ОБЩИЙ ПРОТОКОЛ ИЗМЕРЕНИЯ
// ==========================================

async function benchmark(variants) {
    const results = variants.map(v => ({
        ...v,
        times: []
    }));

    // Прогрев
    for (let i = 0; i < 2; i++) {
        for (const v of results) {
            await v.run();
        }
    }

    // Пять измерений
    for (let i = 0; i < 5; i++) {
        for (const v of results) {
            const start = performance.now();

            await v.run();

            v.times.push(performance.now() - start);
        }
    }

    return results.map(v => {
        const sorted = [...v.times].sort((a, b) => a - b);

        const min = sorted[0];
        const median = sorted[2];
        const max = sorted[4];

        return {
            name: v.name,
            times: v.times,
            min,
            median,
            max,
            spread: (max - min) / median * 100
        };
    });
}

function printResults(results) {
    for (const r of results) {
        console.log('\nVariant:', r.name);

        console.log(
            'Runs (ms):',
            r.times.map(t => t.toFixed(2)).join(', ')
        );

        console.log('Min:', r.min.toFixed(2));
        console.log('Median:', r.median.toFixed(2));
        console.log('Max:', r.max.toFixed(2));
        console.log('Spread:', r.spread.toFixed(2) + '%');
    }
}

// ==========================================
// R1-R2. CPU-BOUND
// ==========================================

function calculate(start, end) {
    let result = 0;

    for (let i = start; i < end; i++) {
        const temperature = 280 + i % 60;
        const pressure = 150 + i % 20;

        result += Math.round(
            Math.sqrt(temperature * pressure) *
            Math.sin(i % 360) * 100
        );
    }

    return result;
}

// Последовательная версия
function sequential() {
    return calculate(0, SIZE);
}

// Параллельная версия
async function parallel(p) {
    const tasks = [];
    const chunk = Math.ceil(SIZE / p);

    for (let i = 0; i < p; i++) {
        const start = i * chunk;
        const end = Math.min(start + chunk, SIZE);

        tasks.push(new Promise((resolve, reject) => {
            const worker = new Worker(__filename, {
                workerData: { start, end }
            });

            let result;

            worker.on('message', value => {
                result = value;
            });

            worker.on('error', reject);

            worker.on('exit', code => {
                if (code === 0 && result !== undefined) {
                    resolve(result);
                } else {
                    reject(new Error('Worker failed'));
                }
            });
        }));
    }

    const parts = await Promise.all(tasks);

    return parts.reduce((sum, value) => sum + value, 0);
}

async function cpuExperiment() {
    console.log('\n=== CPU-BOUND R1-R2 ===');
    console.log('CPU:', os.cpus()[0].model);
    console.log('Logical processors:', LOGICAL);
    console.log('Input size:', SIZE);

    const counts = [...new Set([1, 2, 4, LOGICAL])];
    const expected = sequential();

    for (const p of counts) {
        assert.equal(await parallel(p), expected);
    }

    console.log('Correctness: PASS');
    console.log('Result:', expected);

    const results = await benchmark([
        {
            name: 'Sequential',
            run: sequential
        },
        ...counts.map(p => ({
            name: 'Workers ' + p,
            run: () => parallel(p)
        }))
    ]);

    printResults(results);

    const base = results[0].median;

    console.log('\nAcceleration and efficiency:');

    console.table(counts.map((p, i) => {
        const speedup = base / results[i + 1].median;

        const f = p > 1
            ? (1 / speedup - 1 / p) / (1 - 1 / p)
            : null;

        return {
            Workers: p,
            Speedup: speedup.toFixed(3),
            Efficiency: (speedup / p * 100).toFixed(2) + '%',
            Expected: (1 / (0.1 + 0.9 / p)).toFixed(3),
            Fraction: f === null ? 'N/A' : f.toFixed(3)
        };
    }));
}

// ==========================================
// R3. I/O-BOUND
// ==========================================

async function ioExperiment() {
    console.log('\n=== I/O-BOUND R3 ===');

    const COUNT = 40;
    const DELAY = 50;

    const server = http.createServer((req, res) => {
        setTimeout(() => {
            res.setHeader('Content-Type', 'application/json');
            res.setHeader('Cache-Control', 'no-store');

            res.end(JSON.stringify({
                temperature: 320,
                pressure: 160
            }));
        }, DELAY);
    });

    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
    });

    const port = server.address().port;

    function request() {
        return new Promise((resolve, reject) => {
            const req = http.get(
                `http://127.0.0.1:${port}`,
                res => {
                    let body = '';

                    res.on('data', chunk => body += chunk);
                    res.on('error', reject);

                    res.on('end', () => {
                        try {
                            assert.equal(res.statusCode, 200);
                            resolve(JSON.parse(body));
                        } catch (error) {
                            reject(error);
                        }
                    });
                }
            );

            req.on('error', reject);
            req.setTimeout(5000, () => {
                req.destroy(new Error('Request timeout'));
            });
        });
    }

    // Последовательное выполнение
    async function sequentialIO() {
        const results = [];

        for (let i = 0; i < COUNT; i++) {
            results.push(await request());
        }

        return results;
    }

    // Конкурентное выполнение
    async function concurrentIO(k) {
        const results = [];

        for (let i = 0; i < COUNT; i += k) {
            const size = Math.min(k, COUNT - i);

            const batch = await Promise.all(
                Array.from({ length: size }, request)
            );

            results.push(...batch);
        }

        return results;
    }

    try {
        const expected = await sequentialIO();

        for (const k of [2, 4, 8, 16]) {
            assert.deepEqual(
                await concurrentIO(k),
                expected
            );
        }

        console.log('Correctness: PASS');
        console.log('Requests:', COUNT);
        console.log('Artificial delay:', DELAY, 'ms');
        console.log('Cache: no-store');

        const results = await benchmark([
            {
                name: 'Sequential',
                run: sequentialIO
            },
            ...[2, 4, 8, 16].map(k => ({
                name: 'Concurrent ' + k,
                run: () => concurrentIO(k)
            }))
        ]);

        printResults(results);

        console.log('\nThroughput:');

        console.table(results.map(r => ({
            Variant: r.name,
            Median_ms: r.median.toFixed(2),
            Requests_sec:
                (COUNT * 1000 / r.median).toFixed(2)
        })));

    } finally {
        server.close();
    }
}

// ==========================================
// R4. РАЗДЕЛЯЕМОЕ СОСТОЯНИЕ
// ==========================================

function requestData(version, temperature, delay) {
    return new Promise(resolve => {
        setTimeout(() => {
            resolve({ version, temperature });
        }, delay);
    });
}

// Ошибочная версия
async function unsafe() {
    let state;

    await Promise.all([
        requestData(1, 300, 10).then(data => {
            state = data;
        }),

        requestData(2, 320, 1).then(data => {
            state = data;
        })
    ]);

    return state;
}

// Исправленная версия с проверкой версии
async function safe() {
    let state;

    function update(data) {
        if (!state || data.version > state.version) {
            state = data;
        }
    }

    await Promise.all([
        requestData(1, 300, 10).then(update),
        requestData(2, 320, 1).then(update)
    ]);

    return state;
}

// Версия без общего изменяемого состояния
async function isolated() {
    const results = await Promise.all([
        requestData(1, 300, 10),
        requestData(2, 320, 1)
    ]);

    return results.reduce((latest, data) =>
        data.version > latest.version ? data : latest
    );
}

async function stressTest(name, run) {
    let violations = 0;

    for (let i = 0; i < 100; i++) {
        const result = await run();

        if (result.version !== 2 ||
            result.temperature !== 320) {
            violations++;
        }
    }

    console.log(name, 'Violations:', violations + '/100');
}

async function raceExperiment() {
    console.log('\n=== RACE CONDITION R4 ===');
    console.log('Invariant: version=2, temperature=320');

    console.log('Unsafe example:', await unsafe());
    await stressTest('Unsafe', unsafe);

    console.log('Safe example:', await safe());
    await stressTest('Safe', safe);

    console.log('Isolated example:', await isolated());
    await stressTest('Isolated', isolated);

    assert.deepEqual(await safe(), await isolated());

    console.log('Correctness: PASS');

    async function repeat(run) {
        for (let i = 0; i < 20; i++) {
            const result = await run();

            assert.equal(result.version, 2);
            assert.equal(result.temperature, 320);
        }
    }

    const results = await benchmark([
        {
            name: 'Isolated',
            run: () => repeat(isolated)
        },
        {
            name: 'Version guard',
            run: () => repeat(safe)
        }
    ]);

    printResults(results);

    const cost = results[1].median - results[0].median;

    console.log(
        '\nSynchronization cost:',
        cost.toFixed(3),
        'ms per 20 operations'
    );
}

// ==========================================
// ЗАПУСК ЭКСПЕРИМЕНТОВ
// ==========================================

async function main() {
    const mode = process.argv[2] || 'all';

    console.log('Node:', process.version);
    console.log('OS:', os.platform(), os.release());
    console.log('Warm-up: 2');
    console.log('Measurements: 5');

    if (mode === 'cpu' || mode === 'all') {
        await cpuExperiment();
    }

    if (mode === 'io' || mode === 'all') {
        await ioExperiment();
    }

    if (mode === 'race' || mode === 'all') {
        await raceExperiment();
    }

    console.log('\nEXPERIMENTS COMPLETED');
}

if (!isMainThread) {
    parentPort.postMessage(
        calculate(workerData.start, workerData.end)
    );
} else {
    main().catch(error => {
        console.error(error);
        process.exitCode = 1;
    });
}
