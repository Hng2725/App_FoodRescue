import { z } from "zod";

const postgresUrl = z
  .string()
  .url()
  .refine(
    (value) => value.startsWith("postgresql://") || value.startsWith("postgres://"),
    "must be a PostgreSQL connection URL",
  );

const commaSeparated = z
  .string()
  .default("")
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );

function blankToUndefined(value: unknown): unknown {
  return typeof value === "string" && value.trim() === "" ? undefined : value;
}

const environmentSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  DATABASE_URL: postgresUrl,
  DIRECT_URL: postgresUrl.optional(),
  JWT_ACCESS_SECRET: z.string().min(32),
  GOOGLE_WEB_CLIENT_IDS: commaSeparated,
  GOOGLE_ANDROID_CLIENT_IDS: commaSeparated,
  GOOGLE_IOS_CLIENT_IDS: commaSeparated,
  EMAIL_PROVIDER: z.enum(["local", "resend"]).default("local"),
  LOCAL_EMAIL_LINKS: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  RESEND_API_KEY: z.preprocess(blankToUndefined, z.string().min(10).optional()),
  EMAIL_FROM: z.string().min(3).default("FoodRescue Campus <noreply@example.com>"),
  APP_PUBLIC_URL: z.string().url().default("http://localhost:3000"),
  FIREBASE_SERVICE_ACCOUNT_JSON: z.preprocess(blankToUndefined, z.string().min(20).optional()),
  SUPABASE_URL: z.preprocess(blankToUndefined, z.string().url().optional()),
  SUPABASE_SERVICE_ROLE_KEY: z.preprocess(blankToUndefined, z.string().min(20).optional()),
  SUPABASE_PUBLIC_BUCKET: z.string().min(1).default("public-assets"),
  SUPABASE_PRIVATE_BUCKET: z.string().min(1).default("private-documents"),
  TRUSTED_PROXIES: commaSeparated,
  CORS_ORIGINS: z
    .string()
    .default("http://localhost:3000,http://localhost:8081,http://localhost:5173")
    .transform((value) =>
      value
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
});

export type Environment = Omit<
  z.infer<typeof environmentSchema>,
  "DIRECT_URL"
> & {
  DIRECT_URL: string;
  GOOGLE_CLIENT_IDS: string[];
};

export function parseEnvironment(
  input: Record<string, unknown>,
): Environment {
  const parsed = environmentSchema.parse(input);

  if (parsed.NODE_ENV === "production" && parsed.EMAIL_PROVIDER !== "resend") {
    throw new Error(
      "EMAIL_PROVIDER must be resend in production so transactional email fails closed",
    );
  }
  if (parsed.NODE_ENV === "production" && parsed.RESEND_API_KEY === undefined) {
    throw new Error("RESEND_API_KEY is required in production");
  }

  return {
    ...parsed,
    DIRECT_URL: parsed.DIRECT_URL ?? parsed.DATABASE_URL,
    GOOGLE_CLIENT_IDS: [
      ...new Set([
        ...parsed.GOOGLE_WEB_CLIENT_IDS,
        ...parsed.GOOGLE_ANDROID_CLIENT_IDS,
        ...parsed.GOOGLE_IOS_CLIENT_IDS,
      ]),
    ],
  };
}
