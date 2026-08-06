/**
 * Lightweight mock of the SignPath GitHub Actions connector.
 *
 * Handles the three endpoints the action calls:
 *   POST  /:org/SigningRequests               → submit
 *   GET   /:org/SigningRequests/:id/Status    → poll
 *   GET   /:org/SigningRequests/:id/SignedArtifact → download
 *   GET   /health                             → readiness probe
 *
 * Set MOCK_ARTIFACT_PATH to the ZIP file to serve for the artifact endpoint.
 * Defaults to test/fixtures/signed.zip relative to cwd.
 */

import http from 'http';
import fs from 'fs';
import path from 'path';

const PORT          = process.env.MOCK_PORT || 3000;
const ARTIFACT_PATH = process.env.MOCK_ARTIFACT_PATH || 'test/fixtures/signed.zip';
const MOCK_ID       = 'mock-signing-request-id';

function send(res, status, body) {
    const payload = typeof body === 'string' ? body : JSON.stringify(body);
    res.writeHead(status, {
        'Content-Type': typeof body === 'string' ? 'text/plain' : 'application/json',
    });
    res.end(payload);
}

const server = http.createServer((req, res) => {
    const { method, url } = req;
    const pathname = new URL(url, `http://localhost:${PORT}`).pathname;

    console.log(`[mock] ${method} ${pathname}`);

    // Readiness probe
    if (method === 'GET' && pathname === '/health') {
        return send(res, 200, 'ok');
    }

    // POST /:org/SigningRequests  →  submit signing request
    if (method === 'POST' && /\/SigningRequests$/.test(pathname)) {
        req.resume(); // drain body
        return req.on('end', () =>
            send(res, 200, {
                signingRequestId:  MOCK_ID,
                signingRequestUrl: `https://app.signpath.io/mock/${MOCK_ID}`,
                logs: [
                    { level: 'Information', message: 'Mock: signing request accepted' },
                ],
                validationResult: null,
            })
        );
    }

    // GET /:org/SigningRequests/:id/Status  →  completed immediately
    if (method === 'GET' && pathname.endsWith('/Status')) {
        return send(res, 200, {
            status:         'Completed',
            isFinalStatus:  true,
            hasArtifactBeenDownloadedBySignPathInCaseOfArtifactRetrieval: true,
        });
    }

    // GET /:org/SigningRequests/:id/SignedArtifact  →  serve the test ZIP
    if (method === 'GET' && pathname.endsWith('/SignedArtifact')) {
        const abs = path.resolve(ARTIFACT_PATH);
        if (!fs.existsSync(abs)) {
            console.error(`[mock] artifact not found: ${abs}`);
            return send(res, 500, `Artifact file not found: ${abs}`);
        }
        const data = fs.readFileSync(abs);
        res.writeHead(200, {
            'Content-Type':        'application/zip',
            'Content-Disposition': 'attachment; filename="signed.zip"',
            'Content-Length':      data.length,
        });
        return res.end(data);
    }

    console.warn(`[mock] unmatched route: ${method} ${pathname}`);
    send(res, 404, `No mock route for ${method} ${pathname}`);
});

server.listen(PORT, () => {
    console.log(`[mock] SignPath connector listening on port ${PORT}`);
});
