import { ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";

const s3 = new S3Client({});

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization,Content-Type",
  "Access-Control-Allow-Methods": "GET,OPTIONS",
};

export const handler = async () => {
  // Temporary: set FORCE_ERROR=true on the Lambda to test the alarm, then remove it.
  if (process.env.FORCE_ERROR === "true") {
    throw new Error("Intentional failure for alarm test");
  }

  let count = 0;
  let token: string | undefined;
  do {
    const res = await s3.send(
      new ListObjectsV2Command({
        Bucket: process.env.BUCKET_NAME,
        Prefix: "pictures/",
        ContinuationToken: token,
      }),
    );
    count += res.KeyCount ?? 0;
    token = res.NextContinuationToken;
  } while (token);

  return {
    statusCode: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({ photoCount: count }),
  };
};
