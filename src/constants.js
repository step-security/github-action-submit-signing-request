export const ACTION_VERSION = '2.2.0';

export class PollSettings {
    constructor() {
        this.minStatusCheckIntervalSeconds = 10;
        this.maxStatusCheckIntervalSeconds = 60 * 20;
        this.artifactFetchCheckIntervalSeconds = 5;
    }
}
