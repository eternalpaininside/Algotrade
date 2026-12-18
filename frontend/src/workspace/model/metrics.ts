export interface ForecastMetrics {
    mae: number;
    mape: number | null;
    comparedPoints: number;
}

export function calculateMetrics(
    predicted: number[],
    actual: number[]
): ForecastMetrics | null {
    const count = Math.min(predicted.length, actual.length);

    if (count === 0) {
        return null;
    }

    let absoluteError = 0;
    let percentageError = 0;
    let percentageCount = 0;
    let comparedPoints = 0;

    for (let i = 0; i < count; i++) {
        if (!Number.isFinite(actual[i]) ||
            !Number.isFinite(predicted[i])) {
            continue;
        }

        const error = Math.abs(actual[i] - predicted[i]);

        absoluteError += error;
        comparedPoints++;

        if (actual[i] !== 0) {
            percentageError += error / Math.abs(actual[i]);
            percentageCount++;
        }
    }

    if (comparedPoints === 0) {
        return null;
    }

    return {
        mae: absoluteError / comparedPoints,
        mape: percentageCount > 0
            ? percentageError / percentageCount * 100
            : null,
        comparedPoints,
    };
}
