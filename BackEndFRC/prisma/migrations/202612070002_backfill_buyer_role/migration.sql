INSERT INTO "user_roles" ("userId", "role")
SELECT "id", 'BUYER'::"GlobalRole"
FROM "users"
ON CONFLICT ("userId", "role") DO NOTHING;
