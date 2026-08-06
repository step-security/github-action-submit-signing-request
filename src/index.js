import { validateSubscription } from './subscription.js';
import { ActionInputs } from './inputs.js';
import { ArtifactDownloader } from './downloader.js';
import { PollSettings } from './constants.js';
import { SigningRequestRunner } from './runner.js';

await validateSubscription();

const inputs     = new ActionInputs();
const downloader = new ArtifactDownloader(inputs);
const settings   = new PollSettings();

new SigningRequestRunner(inputs, downloader, settings).run();
