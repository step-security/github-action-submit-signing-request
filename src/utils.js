import * as moment from 'moment';
import * as core from '@actions/core';

export async function pollUntilDone(operation, timeoutMs, minDelayMs, maxDelayMs) {
    const startedAt = Date.now();
    let delay = minDelayMs;
    let outcome;

    while (true) {
        outcome = await operation();
        if (!outcome.retry) break;

        const elapsed = Date.now() - startedAt;
        if (elapsed > timeoutMs) {
            throw new Error(`Operation timed out after ${moment.utc(elapsed).format('HH:mm:ss')}`);
        }

        core.info(`Checking again in ${moment.duration(delay).humanize()}`);
        await new Promise(r => setTimeout(r, delay));
        delay = Math.min(delay * 2, maxDelayMs);
    }

    return outcome.result;
}

export function readNumericInput(name, options) {
    const raw = core.getInput(name, options);
    const num = parseInt(raw, 10);
    if (isNaN(num)) throw new Error(`Input "${name}" must be a number`);
    return num;
}

export function extractErrorMessage(err) {
    const { response } = err;
    if (response?.data) {
        return typeof response.data === 'string'
            ? response.data
            : JSON.stringify(response.data);
    }
    return err.message;
}

export function parseParameters(raw) {
    return raw.split('\n').map(parseParameter).filter(Boolean);
}

function parseParameter(line) {
    if (!line) return null;

    const sep = line.indexOf(':');
    if (sep === -1) throw new Error(`Invalid parameter line: ${line}`);

    const name     = line.slice(0, sep).trim();
    const rawValue = line.slice(sep + 1).trim();

    if (!name) throw new Error(`Parameter name cannot be empty. Line: ${line}`);
    if (!/^[a-zA-Z0-9.\-_]+$/.test(name)) {
        throw new Error(
            `Invalid parameter name: "${name}". Only alphanumeric characters, dots, dashes, and underscores are allowed.`
        );
    }

    let value;
    try {
        value = JSON.parse(rawValue);
    } catch (e) {
        throw new Error(`Invalid parameter value: ${rawValue} — ${e}. Must be a valid JSON string.`);
    }

    if (typeof value !== 'string') {
        throw new Error(`Invalid parameter value: ${rawValue}. Must resolve to a JSON string.`);
    }

    return { name, value };
}
