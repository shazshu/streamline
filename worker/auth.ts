
import { betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";

interface AuthEnv {
  DB: D1Database;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  ALLOWED_ORIGINS?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
}

interface WorkspaceUser {
  id: string;
  name?: string | null;
}

/**
 * Creates a personal workspace for a user.
 *
 * The deterministic workspace ID and slug make this operation
 * safe to repeat without creating duplicate personal workspaces.
 */
async function ensurePersonalWorkspace(
  db: D1Database,
  user: WorkspaceUser,
): Promise<void> {
  const userName = user.name?.trim() || "Creator";
  const workspaceId = `personal_${user.id}`;
  const workspaceSlug = `personal-${user.id}`;

  await db.batch([
    db.prepare(`
      INSERT OR IGNORE INTO workspaces (
        id,
        name,
        slug,
        created_by_user_id
      )
      VALUES (?, ?, ?, ?)
    `).bind(
      workspaceId,
      `${userName}'s Studio`,
      workspaceSlug,
      user.id,
    ),

    db.prepare(`
      INSERT OR IGNORE INTO workspace_members (
        workspace_id,
        user_id,
        role,
        joined_at
      )
      VALUES (?, ?, 'owner', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    `).bind(
      workspaceId,
      user.id,
    ),
  ]);
}

export function createAuthOptions(env: AuthEnv) {
  const googleConfigured = Boolean(
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
  );

  return {
    database: env.DB,

    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,

    trustedOrigins: env.ALLOWED_ORIGINS
      ?.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean) ?? ["http://localhost:5173"],

    user: {
      modelName: "users",
      fields: {
        name: "display_name",
        email: "email",
        image: "avatar_url",
        emailVerified: "email_verified",
        createdAt: "created_at",
        updatedAt: "updated_at",
      },
    },

    // Automatically provision a personal workspace whenever
    // Better Auth creates a new user.
    databaseHooks: {
      user: {
        create: {
          after: async (user: WorkspaceUser) => {
            await ensurePersonalWorkspace(env.DB, user);
          },
        },
      },
    },

    // Also provision a workspace when an existing user signs in.
    // This handles accounts created before workspace provisioning
    // was introduced.
    hooks: {
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-in/email") {
          const user = ctx.context.newSession?.user;

          if (user) {
            await ensurePersonalWorkspace(env.DB, user);
          }
        }
      }),
    },

advanced: {
  ipAddress: {
    ipAddressHeaders: ["cf-connecting-ip"],
  },
  defaultCookieAttributes: {
    sameSite: "none" as const,
    secure: true,
    httpOnly: true,
  },
},

    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
    },

    emailVerification: {
      sendOnSignUp: false,

      sendVerificationEmail: async (
        { user, url }: {
          user: { email: string };
          url: string;
        },
        request?: Request
      ) => {
        const requestHost = request
          ? new URL(request.url).hostname
          : "";

        const configuredHost = new URL(env.BETTER_AUTH_URL).hostname;

        const localHosts = ["localhost", "127.0.0.1"];

        const isLocalDevelopment =
          localHosts.includes(requestHost) &&
          localHosts.includes(configuredHost);

        if (isLocalDevelopment) {
          console.info(
            "\n[STREAMLINE LOCAL EMAIL VERIFICATION]"
          );
          console.info(`Recipient: ${user.email}`);
          console.info("Verification URL:");
          console.info(url);
          console.info(
            "[END LOCAL EMAIL VERIFICATION]\n"
          );
        } else {
          console.warn(
            "Email verification delivery is not configured for production."
          );
        }
      },
    },

    ...(googleConfigured && {
      socialProviders: {
        google: {
          clientId: env.GOOGLE_CLIENT_ID!,
          clientSecret: env.GOOGLE_CLIENT_SECRET!,
        },
      },
    }),
  };
}

export function createAuth(env: AuthEnv) {
  return betterAuth(createAuthOptions(env));
}
