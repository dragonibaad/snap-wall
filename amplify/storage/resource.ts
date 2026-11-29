import { defineStorage } from "@aws-amplify/backend";

export const storage = defineStorage({
  name: "snapWallPictures",
  access: (allow) => ({
    "pictures/*": [
      allow.authenticated.to(["read", "write", "delete"]),
      allow.groups(["USERS"]).to(["read", "write", "delete"]),
      allow.groups(["ADMINS"]).to(["read", "write", "delete"]),
    ],
  }),
});
