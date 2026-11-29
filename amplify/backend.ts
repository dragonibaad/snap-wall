import { defineBackend } from "@aws-amplify/backend";
import { Duration } from "aws-cdk-lib";
import * as apigw from "aws-cdk-lib/aws-apigateway";
import * as cw from "aws-cdk-lib/aws-cloudwatch";
import { auth } from "./auth/resource";
import { data } from "./data/resource";
import { storage } from "./storage/resource";
import { postConfirmation } from "./functions/post-confirmation/resource";
import { stats } from "./functions/stats/resource";

const backend = defineBackend({ auth, data, storage, postConfirmation, stats });

// ---- REST API: API Gateway + Lambda + Cognito authorizer ----
const apiStack = backend.createStack("snap-wall-api");
const statsFn = backend.stats.resources.lambda;
const bucket = backend.storage.resources.bucket;
const userPool = backend.auth.resources.userPool;

bucket.grantRead(statsFn);
statsFn.addEnvironment("BUCKET_NAME", bucket.bucketName);

const restApi = new apigw.RestApi(apiStack, "SnapWallRestApi", {
  restApiName: "snap-wall-rest",
  deployOptions: { stageName: "prod" },
  defaultCorsPreflightOptions: {
    allowOrigins: apigw.Cors.ALL_ORIGINS,
    allowMethods: apigw.Cors.ALL_METHODS,
    allowHeaders: ["Authorization", "Content-Type"],
  },
});

// Make API Gateway's own error responses (401/403 from the authorizer, 5xx
// from a failed Lambda) include CORS headers, so the browser can read them.
const corsGatewayHeaders = {
  "Access-Control-Allow-Origin": "'*'",
  "Access-Control-Allow-Headers": "'Authorization,Content-Type'",
  "Access-Control-Allow-Methods": "'GET,OPTIONS'",
};

const gatewayResponses: [string, apigw.ResponseType][] = [
  ["CorsUnauthorized", apigw.ResponseType.UNAUTHORIZED],
  ["CorsAccessDenied", apigw.ResponseType.ACCESS_DENIED],
  ["CorsDefault4xx", apigw.ResponseType.DEFAULT_4XX],
  ["CorsDefault5xx", apigw.ResponseType.DEFAULT_5XX],
];

for (const [id, type] of gatewayResponses) {
  restApi.addGatewayResponse(id, {
    type,
    responseHeaders: corsGatewayHeaders,
  });
}

const authorizer = new apigw.CognitoUserPoolsAuthorizer(
  apiStack,
  "SnapWallAuthorizer",
  {
    cognitoUserPools: [userPool],
  },
);

restApi.root
  .addResource("stats")
  .addMethod("GET", new apigw.LambdaIntegration(statsFn), {
    authorizer,
    authorizationType: apigw.AuthorizationType.COGNITO,
  });

// Expose the REST URL to the frontend via amplify_outputs.json
backend.addOutput({
  custom: { statsApiUrl: `${restApi.url}stats` },
});

// ---- Monitoring: alarm + dashboard ----
const errorsAlarm = new cw.Alarm(apiStack, "StatsErrorsAlarm", {
  metric: statsFn.metricErrors({ period: Duration.minutes(5) }),
  threshold: 1,
  evaluationPeriods: 1,
  alarmDescription: "Stats Lambda threw an error",
});

new cw.Dashboard(apiStack, "SnapWallDashboard", {
  dashboardName: "snap-wall",
}).addWidgets(
  new cw.GraphWidget({
    title: "Stats Lambda: invocations and errors",
    left: [statsFn.metricInvocations(), statsFn.metricErrors()],
  }),
  new cw.AlarmWidget({ title: "Stats errors alarm", alarm: errorsAlarm }),
);
