import axios, { AxiosError } from 'axios';
import axiosRetry from 'axios-retry';
import * as core from '@actions/core';
import * as moment from 'moment';

import { LOG_DEBUG, LOG_INFO, LOG_WARNING, LOG_ERROR, SigningApiEndpoints } from './api.js';
import { pollUntilDone, extractErrorMessage } from './utils.js';
import { ACTION_VERSION } from './constants.js';

const MAX_RETRIES = 12;

export class SigningRequestRunner {
    constructor(inputs, downloader, settings) {
        this.inputs     = inputs;
        this.downloader = downloader;
        this.settings   = settings;
        this.api        = new SigningApiEndpoints(inputs.connectorUrl, inputs.organizationId);
        this.userAgent  =
            `SignPath.SubmitSigningRequestGitHubAction/${ACTION_VERSION}` +
            `(NodeJS/${process.version}; ${process.platform} ${process.arch}})`;
    }

    async run() {
        this.setupHttpClient();
        try {
            const requestId = await this.submitRequest();

            if (this.inputs.waitForCompletion) {
                await this.waitForCompletion(requestId);
                if (this.inputs.outputDirectory) {
                    await this.downloader.download(
                        this.api.artifactUrl(requestId),
                        this.inputs.skipDecompress
                    );
                }
            } else {
                await this.waitForArtifactFetch(requestId);
            }
        } catch (err) {
            core.setFailed(err.message);
        }
    }

    async submitRequest() {
        const endpoint = this.api.submitUrl();
        core.info('Submitting signing request to the SignPath connector...');

        const payload = this.buildPayload();
        const result  = (
            await axios.post(endpoint, payload, { responseType: 'json' }).catch(e => {
                if (e.code === AxiosError.ERR_BAD_REQUEST) {
                    const body = e.response;
                    if (body.data.error) {
                        this.forwardLogs(body.data.logs);
                        this.validateCiSetup(body.data.validationResult);
                        throw new Error(body.data.error);
                    }
                    return body;
                }
                core.error(`SignPath API error: ${e.message}`);
                throw new Error(extractErrorMessage(e));
            })
        ).data;

        this.validateResponse(result);
        this.forwardLogs(result.logs);
        this.validateCiSetup(result.validationResult);

        core.info(`Signing request submitted successfully`);
        core.info(`Request ID: ${result.signingRequestId}`);
        core.info(`View at: ${result.signingRequestUrl}`);

        this.inputs.setRequestId(result.signingRequestId);
        this.inputs.setRequestWebUrl(result.signingRequestUrl);
        this.inputs.setDownloadUrl(this.api.artifactUrl(result.signingRequestId));

        return result.signingRequestId;
    }

    validateCiSetup(validationResult) {
        if (!validationResult?.errors?.length) return;

        core.startGroup('CI system setup validation errors');
        core.error(
            `Artifact "${this.inputs.artifactId}" cannot be signed due to CI setup validation errors:`
        );
        for (const { error, howToFix } of validationResult.errors) {
            core.error(error);
            if (howToFix) core.info(howToFix);
        }
        core.endGroup();
        throw new Error('CI system validation failed.');
    }

    async waitForArtifactFetch(requestId) {
        core.info('Waiting for SignPath to download the unsigned artifact...');

        const intervalMs = this.settings.artifactFetchCheckIntervalSeconds * 1000;
        const finalStatus = await pollUntilDone(
            async () => {
                const status = await this.fetchStatus(requestId);
                if (!status.hasArtifactBeenDownloadedBySignPathInCaseOfArtifactRetrieval && !status.isFinalStatus) {
                    core.info('Artifact fetch status: not yet complete');
                    return { retry: true };
                }
                return { retry: false, result: status };
            },
            this.inputs.completionTimeoutSeconds * 1000,
            intervalMs,
            intervalMs
        );

        if (!finalStatus.hasArtifactBeenDownloadedBySignPathInCaseOfArtifactRetrieval) {
            const maxWait = moment.utc(this.inputs.completionTimeoutSeconds * 1000).format('hh:mm');
            if (!finalStatus.isFinalStatus) {
                core.error(`Exceeded maximum wait time of ${maxWait}; artifact still not fetched by SignPath`);
            } else {
                core.error('Request reached final state but the artifact was not fetched by SignPath');
            }
            throw new Error('The GitHub artifact was not downloaded by SignPath');
        }

        core.info('Unsigned artifact successfully fetched by SignPath');
    }

    async waitForCompletion(requestId) {
        core.info('Polling for signing request completion...');

        const finalStatus = await pollUntilDone(
            async () => {
                const status = await this.fetchStatus(requestId);
                if (status && !status.isFinalStatus) {
                    core.info(`Status is "${status.status}" (not final) — checking again shortly...`);
                    return { retry: true };
                }
                return { retry: false, result: status };
            },
            this.inputs.completionTimeoutSeconds * 1000,
            this.settings.minStatusCheckIntervalSeconds * 1000,
            this.settings.maxStatusCheckIntervalSeconds * 1000
        );

        core.info(`Signing request status: ${finalStatus.status}`);

        if (!finalStatus.isFinalStatus) {
            const maxWait = moment.utc(this.inputs.completionTimeoutSeconds * 1000).format('hh:mm');
            core.error(`Exceeded maximum wait time of ${maxWait}; request did not reach a final state`);
            throw new Error(`Signing request did not complete. Current status: "${finalStatus.status}"`);
        }

        if (finalStatus.status !== 'Completed') {
            throw new Error(`Signing request ended with status: "${finalStatus.status}"`);
        }

        return finalStatus;
    }

    async fetchStatus(requestId) {
        const url = this.api.statusUrl(requestId);
        return axios
            .get(url, { responseType: 'json' })
            .catch(e => {
                core.error(`SignPath API error: ${e.message}`);
                core.error(`Status URL: ${url}`);
                throw new Error(extractErrorMessage(e));
            })
            .then(r => r.data);
    }

    setupHttpClient() {
        axios.defaults.headers.common['User-Agent'] = this.userAgent;
        axios.defaults.headers.common.Authorization = `Bearer ${this.inputs.apiToken}`;
        axios.defaults.timeout = this.inputs.serviceTimeoutSeconds * 1000;

        axios.interceptors.request.use(req => {
            core.debug(`→ ${req.method?.toUpperCase()} ${req.url}`);
            return req;
        });

        axios.interceptors.response.use(
            res => {
                core.debug(`← ${res.status} ${res.statusText} from ${res.request.url}`);
                return res;
            },
            err => {
                if (err.response) {
                    core.debug(`← ${err.response.status} ${err.response.statusText}`);
                } else {
                    core.debug(`Request failed: ${err.message ?? err}`);
                }
                return Promise.reject(err);
            }
        );

        axiosRetry.isNetworkOrIdempotentRequestError = err =>
            axiosRetry.isNetworkError(err) || axiosRetry.isIdempotentRequestError(err);

        axiosRetry.isIdempotentRequestError = err => {
            if (!err.config?.method) return false;
            return axiosRetry.isRetryableError(err);
        };

        axiosRetry.isRetryableError = err => {
            let isRetryable = false;
            if (err.response) {
                const { status } = err.response;
                if (status === 502 || status === 503 || status === 504) {
                    isRetryable = true;
                    core.info(`SignPath temporarily unavailable (HTTP ${status})`);
                } else if (status === 429) {
                    isRetryable = true;
                    core.info('SignPath rate limit hit (HTTP 429)');
                }
            }
            return err.code !== 'ECONNABORTED' && (!err.response || isRetryable);
        };

        axiosRetry(axios, {
            retryDelay: axiosRetry.exponentialDelay,
            retries: MAX_RETRIES,
            retryCondition: axiosRetry.isNetworkOrIdempotentRequestError
        });
    }

    validateResponse(result) {
        if (!result.validationResult && !result.signingRequestId) {
            core.error(`Unexpected connector response: ${JSON.stringify(result)}`);
            throw new Error(
                'Signing request was not created. ' +
                'Verify that connector-url points to the SignPath GitHub Actions connector.'
            );
        }
    }

    forwardLogs(logs) {
        if (!logs?.length) return;
        for (const { level, message } of logs) {
            switch (level) {
                case LOG_DEBUG:   core.debug(message);   break;
                case LOG_INFO:    core.info(message);    break;
                case LOG_WARNING: core.warning(message); break;
                case LOG_ERROR:   core.error(message);   break;
                default:          core.info(`${level}: ${message}`); break;
            }
        }
    }

    buildPayload() {
        return {
            artifactId:                             this.inputs.artifactId,
            gitHubWorkflowRunId:                    process.env.GITHUB_RUN_ID,
            gitHubRepository:                       process.env.GITHUB_REPOSITORY,
            gitHubToken:                            this.inputs.githubToken,
            signPathProjectSlug:                    this.inputs.projectSlug,
            signPathSigningPolicySlug:              this.inputs.signingPolicySlug,
            signPathArtifactConfigurationSlug:      this.inputs.artifactConfigurationSlug,
            parameters:                             this.inputs.parameters,
        };
    }
}
