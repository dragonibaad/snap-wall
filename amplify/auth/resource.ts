import { defineAuth, secret } from "@aws-amplify/backend";
import { postConfirmation } from "../functions/post-confirmation/resource";

const callbackUrls = [
  "http://localhost:5173/",
  "https://main.REPLACE_ME.amplifyapp.com/", // fill in after Amplify hosting is set up
];

export const auth = defineAuth({
  loginWith: {
    email: true,
    externalProviders: {
      google: {
        clientId: secret("GOOGLE_CLIENT_ID"),
        clientSecret: secret("GOOGLE_CLIENT_SECRET"),
        scopes: ["email", "profile", "openid"],
      },
      callbackUrls,
      logoutUrls: callbackUrls,
    },
  },
  groups: ["ADMINS", "USERS"],
  triggers: {
    postConfirmation,
  },
  access: (allow) => [allow.resource(postConfirmation).to(["addUserToGroup"])],
});
