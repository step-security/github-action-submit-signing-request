export const LOG_DEBUG   = 'Debug';
export const LOG_INFO    = 'Information';
export const LOG_WARNING = 'Warning';
export const LOG_ERROR   = 'Error';

export class SigningApiEndpoints {
    constructor(baseUrl, orgId) {
        this.orgId   = orgId;
        this.version = '1.0';
        this.root    = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
        this.base    = `${this.root}/${encodeURIComponent(this.orgId)}/SigningRequests`;
    }

    submitUrl() {
        return `${this.base}?api-version=${this.version}`;
    }

    statusUrl(requestId) {
        return `${this.base}/${encodeURIComponent(requestId)}/Status?api-version=${this.version}`;
    }

    artifactUrl(requestId) {
        return `${this.base}/${encodeURIComponent(requestId)}/SignedArtifact?api-version=${this.version}`;
    }
}
