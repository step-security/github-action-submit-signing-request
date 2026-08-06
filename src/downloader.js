import * as core from '@actions/core';
import * as fs from 'fs';
import * as path from 'path';
import * as nodeStreamZip from 'node-stream-zip';
import axios from 'axios';
import { PassThrough } from 'stream';

import { extractErrorMessage } from './utils.js';

class StreamWithTimeout extends PassThrough {
    constructor({ timeoutMs, message }) {
        super();
        const timer = setTimeout(() => this.emit('timeout', new Error(message)), timeoutMs);
        this.on('end', () => clearTimeout(timer));
    }
}

export class ArtifactDownloader {
    constructor(inputs) {
        this.inputs = inputs;
    }

    async download(artifactUrl, skipDecompress) {
        core.info(`Downloading signed artifact from ${artifactUrl}`);

        const timeoutMs = this.inputs.downloadTimeoutSeconds * 1000;
        const response  = await axios
            .get(artifactUrl, { responseType: 'stream', timeout: timeoutMs })
            .catch(e => { throw new Error(extractErrorMessage(e)); });

        const outDir = this.ensureDirectory(this.inputs.outputDirectory);
        core.info(`Saving signed artifact to ${outDir}`);

        const guard     = new StreamWithTimeout({ timeoutMs, message: `Download timed out after ${timeoutMs}ms` });
        const onTimeout = err => {
            response.data.req.abort();
            response.data.emit('error', err);
        };

        if (skipDecompress) {
            const fileName = this.parseFileName(response.headers['content-disposition']);
            const dest     = path.join(outDir, fileName);
            core.info(`Writing artifact to ${dest}`);
            await this.streamToFile(response.data, guard, dest, onTimeout);
            core.info(`Artifact written to ${dest}`);
        } else {
            const tmpDir = fs.mkdtempSync(`${process.env.RUNNER_TEMP}${path.sep}`);
            const tmpZip = path.join(tmpDir, 'artifact.zip');
            await this.streamToFile(response.data, guard, tmpZip, onTimeout);
            core.debug(`ZIP written to ${tmpZip}; extracting to ${outDir}`);

            const zip = new nodeStreamZip.async({ file: tmpZip });
            await zip.extract(null, outDir);
            core.info(`Artifact extracted to ${outDir}`);
        }
    }

    async streamToFile(stream, guard, dest, onTimeout) {
        const writer = fs.createWriteStream(dest);
        stream.pipe(guard).on('timeout', onTimeout).pipe(writer);
        await new Promise((resolve, reject) => {
            writer.on('finish', resolve);
            writer.on('error', reject);
        });
    }

    parseFileName(contentDisposition) {
        if (contentDisposition) {
            const extended = contentDisposition.match(/filename\*=UTF-8''([^;\s]+)/i);
            if (extended) return decodeURIComponent(extended[1]);

            const simple = contentDisposition.match(/filename=(?:(['"])(.*?)\1|([^;\s]*))/i);
            if (simple) return (simple[2] || simple[3] || '').trim();
        }
        return 'signed-artifact';
    }

    ensureDirectory(dirPath) {
        const abs = path.isAbsolute(dirPath)
            ? dirPath
            : path.join(process.env.GITHUB_WORKSPACE, dirPath);

        if (!fs.existsSync(abs)) {
            core.info(`Creating output directory: ${abs}`);
            fs.mkdirSync(abs, { recursive: true });
        }
        return abs;
    }
}
