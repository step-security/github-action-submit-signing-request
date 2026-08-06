[![StepSecurity Maintained Action](https://raw.githubusercontent.com/step-security/maintained-actions-assets/main/assets/maintained-action-banner.png)](https://docs.stepsecurity.io/actions/stepsecurity-maintained-actions)

# submit-signing-request

Sends a GitHub Actions artifact to the [SignPath](https://signpath.io) code-signing service and retrieves the signed result.

## Usage

```yaml
- name: Upload artifact for signing
  id: upload
  uses: actions/upload-artifact@v4
  with:
    name: my-artifact
    path: dist/

- name: Submit signing request
  uses: step-security/github-action-submit-signing-request@v1
  with:
    connector-url: 'https://githubactions.connectors.signpath.io'
    api-token: ${{ secrets.SIGNPATH_API_TOKEN }}
    organization-id: ${{ vars.SIGNPATH_ORG_ID }}
    project-slug: my-project
    signing-policy-slug: release-signing
    github-artifact-id: ${{ steps.upload.outputs.artifact-id }}
    output-artifact-directory: signed-dist/
```

### Wait-only mode (no download)

Omit `output-artifact-directory` to submit the request and wait for completion without downloading the result:

```yaml
- uses: step-security/github-action-submit-signing-request@v1
  with:
    connector-url: 'https://githubactions.connectors.signpath.io'
    api-token: ${{ secrets.SIGNPATH_API_TOKEN }}
    organization-id: ${{ vars.SIGNPATH_ORG_ID }}
    project-slug: my-project
    signing-policy-slug: release-signing
    github-artifact-id: ${{ steps.upload.outputs.artifact-id }}
```

### Fire-and-forget mode

Set `wait-for-completion: false` to return as soon as SignPath has fetched the artifact, without waiting for the signing result:

```yaml
- uses: step-security/github-action-submit-signing-request@v1
  with:
    connector-url: 'https://githubactions.connectors.signpath.io'
    api-token: ${{ secrets.SIGNPATH_API_TOKEN }}
    organization-id: ${{ vars.SIGNPATH_ORG_ID }}
    project-slug: my-project
    signing-policy-slug: release-signing
    github-artifact-id: ${{ steps.upload.outputs.artifact-id }}
    wait-for-completion: false
```

## Inputs

| Input | Required | Default | Description |
|---|---|---|---|
| `connector-url` | Yes | `https://githubactions.connectors.signpath.io` | Base URL of the SignPath GitHub Actions connector endpoint |
| `api-token` | Yes | — | Bearer token for the SignPath REST API |
| `organization-id` | Yes | — | Unique identifier of your SignPath organization |
| `project-slug` | Yes | — | URL-friendly identifier of the SignPath project |
| `signing-policy-slug` | Yes | — | URL-friendly identifier of the signing policy to apply |
| `artifact-configuration-slug` | No | — | Artifact configuration to use; omit for the project default |
| `github-artifact-id` | Yes | — | Numeric ID from `actions/upload-artifact` (`steps.<id>.outputs.artifact-id`) |
| `github-token` | No | `${{ github.token }}` | Token used to read workflow metadata and download the artifact |
| `parameters` | No | — | Per-parameter overrides (`name: "value"` pairs, one per line) |
| `wait-for-completion` | No | `true` | Block until the signing request reaches a final status |
| `wait-for-completion-timeout-in-seconds` | No | `600` | Maximum seconds to wait for the signing request to finish |
| `service-unavailable-timeout-in-seconds` | No | `600` | Retry budget in seconds for transient SignPath unavailability |
| `download-signed-artifact-timeout-in-seconds` | No | `300` | HTTP timeout for the signed artifact download |
| `output-artifact-directory` | No | — | Directory to write the signed artifact; omit to skip download |
| `skip-decompress` | No | `false` | Save the signed artifact as a ZIP instead of extracting it |

## Outputs

| Output | Description |
|---|---|
| `signing-request-id` | Identifier of the signing request created in SignPath |
| `signing-request-web-url` | Link to the signing request in the SignPath web UI |
| `signpath-api-url` | Base URL of the SignPath API used for this request |
| `signed-artifact-download-url` | Connector URL from which the signed artifact can be downloaded |

## Requirements

- The workflow must use the `actions/upload-artifact` action (v4+) and pass the resulting `artifact-id` as the `github-artifact-id` input.
- `github-token` must have **Actions: read** permission so SignPath can verify the workflow run.
- The SignPath connector must be reachable from the GitHub Actions runner.
