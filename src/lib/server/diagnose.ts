import { Prisma } from "@prisma/client";

/**
 * Stable, non-sensitive reason codes for server failures, so a deployment problem can be
 * diagnosed from logs or the readiness check without exposing values: codes and
 * variable NAMES only, never connection strings, secrets or user data.
 */

export type ConfigCode =
  | "config_database_url_missing"
  | "config_hmac_secret_invalid"
  | "config_upstash_incomplete"
  | "config_invalid";

export type ReasonCode =
  ConfigCode | "db_unreachable" | "db_auth_failed" | "db_schema_missing" | "db_error" | "unknown";

/** A configuration problem detected at startup. `message` names variables, never values. */
export class ConfigError extends Error {
  constructor(
    readonly code: ConfigCode,
    message: string
  ) {
    super(message);
    this.name = "ConfigError";
  }
}

const DB_CODES: Record<string, ReasonCode> = {
  P1000: "db_auth_failed",
  P1001: "db_unreachable",
  P1002: "db_unreachable",
  P1003: "db_schema_missing", // database does not exist
  P1010: "db_auth_failed", // access denied
  P1011: "db_unreachable", // TLS error
  P1017: "db_unreachable", // server closed the connection
  P2021: "db_schema_missing", // table does not exist (migrations not applied)
  P2022: "db_schema_missing", // column does not exist (migrations behind)
};

/** Driver-adapter cause kinds (Prisma 7 wraps raw-query failures as P2010 with these). */
const ADAPTER_KINDS: Record<string, ReasonCode> = {
  DatabaseNotReachable: "db_unreachable",
  ConnectionClosed: "db_unreachable",
  SocketTimeout: "db_unreachable",
  TlsConnectionError: "db_unreachable",
  AuthenticationFailed: "db_auth_failed",
  DatabaseAccessDenied: "db_auth_failed",
  DatabaseDoesNotExist: "db_schema_missing",
  TableDoesNotExist: "db_schema_missing",
  ColumnNotFound: "db_schema_missing",
};

export function diagnosticCode(error: unknown): ReasonCode {
  if (error instanceof ConfigError) return error.code;
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    const kind = (error.meta as { driverAdapterError?: { cause?: { kind?: string } } } | undefined)
      ?.driverAdapterError?.cause?.kind;
    return (kind && ADAPTER_KINDS[kind]) || DB_CODES[error.code] || "db_error";
  }
  if (error instanceof Prisma.PrismaClientInitializationError)
    return (error.errorCode && DB_CODES[error.errorCode]) || "db_unreachable";
  if (
    error instanceof Prisma.PrismaClientRustPanicError ||
    error instanceof Prisma.PrismaClientUnknownRequestError
  )
    return "db_error";
  const message = error instanceof Error ? error.message : "";
  if (/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|getaddrinfo|Connection terminated/i.test(message))
    return "db_unreachable";
  if (/password authentication failed/i.test(message)) return "db_auth_failed";
  return "unknown";
}
