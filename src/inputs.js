import * as core from '@actions/core';
import { readNumericInput, parseParameters } from './utils.js';

export class ActionInputs {

    // ---- read ----

    get connectorUrl() {
        return core.getInput('connector-url', { required: true });
    }

    get organizationId() {
        return core.getInput('organization-id', { required: true });
    }

    get apiToken() {
        return core.getInput('api-token', { required: true });
    }

    get projectSlug() {
        return core.getInput('project-slug', { required: true });
    }

    get signingPolicySlug() {
        return core.getInput('signing-policy-slug', { required: true });
    }

    get artifactConfigurationSlug() {
        return core.getInput('artifact-configuration-slug', { required: false });
    }

    get artifactId() {
        return core.getInput('github-artifact-id', { required: true });
    }

    get githubToken() {
        return core.getInput('github-token', { required: true });
    }

    get parameters() {
        const raw = core.getInput('parameters', { required: false });
        return parseParameters(raw);
    }

    get waitForCompletion() {
        return core.getInput('wait-for-completion', { required: true }) === 'true';
    }

    get completionTimeoutSeconds() {
        return readNumericInput('wait-for-completion-timeout-in-seconds', { required: true });
    }

    get serviceTimeoutSeconds() {
        return readNumericInput('service-unavailable-timeout-in-seconds', { required: true });
    }

    get downloadTimeoutSeconds() {
        return readNumericInput('download-signed-artifact-timeout-in-seconds', { required: true });
    }

    get outputDirectory() {
        return core.getInput('output-artifact-directory', { required: false });
    }

    get skipDecompress() {
        return core.getInput('skip-decompress', { required: false }) === 'true';
    }

    // ---- write ----

    setRequestId(id) {
        core.setOutput('signing-request-id', id);
    }

    setRequestWebUrl(url) {
        core.setOutput('signing-request-web-url', url);
    }

    setDownloadUrl(url) {
        core.setOutput('signed-artifact-download-url', url);
    }
}
