# Snap Wall

Snap Wall is a serverless photo-sharing application built with React, TypeScript, Vite, and AWS Amplify Gen 2.

Authenticated users can:

- Sign in with email and password or Google
- Upload images to Amazon S3
- View the uploaded photo wall
- See the total number of stored photos
- Sign out from the application

## Architecture

- **Frontend:** React 19, TypeScript, Vite, and Amplify UI
- **Authentication:** Amazon Cognito user pool
- **Database:** AppSync GraphQL API and Amplify data model
- **Storage:** Amazon S3
- **REST API:** API Gateway and an AWS Lambda function
- **Monitoring:** CloudWatch alarm and dashboard

```text
React/Vite
    |
    +-- Cognito ---------------- Authentication
    |
    +-- AppSync ------------------ Photo metadata
    |
    +-- S3 ----------------------- Image files
    |
    +-- API Gateway / Lambda ---- Photo statistics
```

### Data model

The `Photo` model stores:

- `caption`
- `s3Key`
- `createdAt`
- `updatedAt`

Authenticated users can read photo records. The owner of a record can create or delete it.

### Authentication groups

Cognito uses two groups:

- `USERS` - assigned automatically after account confirmation
- `ADMINS` - available for administrative users

All new confirmed users are added to `USERS` by the post-confirmation Lambda trigger.

## AWS resources

The Amplify backend is defined under [`amplify/`](./amplify):

| Path                                                                            | Purpose                                                  |
| ------------------------------------------------------------------------------- | -------------------------------------------------------- |
| [`amplify/auth/resource.ts`](./amplify/auth/resource.ts)                        | Configures Cognito, Google sign-in, groups, and triggers |
| [`amplify/data/resource.ts`](./amplify/data/resource.ts)                        | Defines the AppSync `Photo` model                        |
| [`amplify/storage/resource.ts`](./amplify/storage/resource.ts)                  | Configures the S3 picture storage path                   |
| [`amplify/functions/post-confirmation/`](./amplify/functions/post-confirmation) | Adds confirmed users to the `USERS` group                |
| [`amplify/functions/stats/`](./amplify/functions/stats)                         | Counts objects stored in S3                              |
| [`amplify/backend.ts`](./amplify/backend.ts)                                    | Builds the backend, REST API, alarm, and dashboard       |

The deployed resource configuration is generated in [`amplify_outputs.json`](./amplify_outputs.json).

## Prerequisites

- Node.js 20 or newer
- npm
- An AWS account
- AWS CLI configured with deployment credentials
- Amplify CLI dependencies from this project

## Local setup

Install dependencies:

```bash
npm install
```

Start the local development server:

```bash
npm run dev
```

Vite normally opens the application at `http://localhost:5173`.

## Deploy the Amplify backend

Deploy through the Amplify CLI:

```bash
npx ampx sandbox
```

The sandbox command creates AWS resources and updates [`amplify_outputs.json`](./amplify_outputs.json).

For an Amplify-hosted production environment, deploy the backend with the Amplify application deployment workflow and replace the placeholder hosting callback URLs described below.

## Google sign-in setup

Google authentication requires two Amplify secrets:

```bash
npx ampx sandbox secret set GOOGLE_CLIENT_ID
npx ampx sandbox secret set GOOGLE_CLIENT_SECRET
```

Configure the following callback URLs in Google Cloud Console:

```text
http://localhost:5173/
https://<your-amplify-domain>/
```

Also update `callbackUrls` and `logoutUrls` in [`amplify/auth/resource.ts`](./amplify/auth/resource.ts), and replace `https://main.REPLACE_ME.amplifyapp.com/` in [`amplify_outputs.json`](./amplify_outputs.json) with the real deployment domain.

## Application workflow

1. A user signs in through Cognito.
2. The confirmed-user trigger adds the account to the `USERS` group.
3. The frontend uploads an image under `pictures/` in S3.
4. The frontend creates a `Photo` record through AppSync.
5. The photo wall lists records and obtains temporary S3 URLs for display.
6. The frontend calls `/stats` with the Cognito ID token.
7. The Lambda counts every object under `pictures/` and returns `photoCount`.

## REST endpoint

The deployed REST API exposes:

```http
GET /stats
Authorization: <Cognito ID token>
```

Example response:

```json
{
  "photoCount": 12
}
```

The endpoint is protected by a Cognito API Gateway authorizer and CORS is enabled for browser requests.

## Monitoring

The backend includes a CloudWatch dashboard named `snap-wall` that displays Lambda invocations and errors.

An alarm named `StatsErrorsAlarm` enters an alarm state if the stats Lambda reports at least one error in a five-minute period.

To test the alarm, set `FORCE_ERROR=true` in the stats Lambda environment temporarily. The Lambda will then intentionally throw an error. Remove the setting after testing.

## Available scripts

| Command                | Description                              |
| ---------------------- | ---------------------------------------- |
| `npm run dev`          | Start the Vite development server        |
| `npm run build`        | Type-check and create a production build |
| `npm run preview`      | Preview the production build locally     |
| `npm run lint`         | Run ESLint                               |
| `npm run format`       | Format project files with Prettier       |
| `npm run format:check` | Check formatting without changing files  |

## Validation

Before submitting or deploying changes, run:

```bash
npm run lint
npm run build
```

## Dependency audit notes

`npm audit` reports high and critical findings in `@aws-amplify/*` backend
tooling and its transitive dependencies (`@graphql-tools/utils`, `zod`,
`@aws-blocks/*`). These packages run at build and deploy time only and are
not bundled into the browser app. The suggested fix (`npm audit fix --force`)
downgrades `@aws-amplify/backend` to an incompatible version, so it was not
applied. The CI audit job checks production dependencies at critical severity.
Revisit when Amplify publishes patched releases.
