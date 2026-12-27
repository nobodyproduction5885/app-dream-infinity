import type { FastifyReply } from 'fastify';
import {
  ZodError,
  type SafeParseReturnType,
  type ZodTypeAny,
  type input as ZodInput,
  type output as ZodOutput,
} from 'zod';
import { ErrorSchema } from '@infinity/shared';

/**
 * Raised when a response payload fails schema validation. Fastify errors already surface during the
 * request lifecycle; this class differentiates issues that arise after handlers run.
 */
export class ResponseValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ResponseValidationError';
  }
}

/**
 * Optional overrides for {@link parseOrReply}, letting callers customise HTTP status codes and error
 * messages.
 *
 * @property statusCode - HTTP status to use when validation fails (defaults to `400`).
 * @property errorMessage - Custom message or formatter invoked with the Zod error.
 */
export interface ParseOrReplyOptions {
  statusCode?: number;
  errorMessage?: string | ((error: ZodError) => string);
}

/**
 * Converts a Zod validation error into a concise, human-friendly string by combining issue paths and
 * messages.
 *
 * @param error - Validation failure returned by Zod.
 * @returns Aggregated error message.
 */
export function formatValidationError(error: ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.join('.') || 'value';
      return `${path}: ${issue.message}`;
    })
    .join('; ');
}

type SchemaInput<TSchema extends ZodTypeAny> = ZodInput<TSchema>;
type SchemaOutput<TSchema extends ZodTypeAny> = ZodOutput<TSchema>;

/**
 * Lightweight wrapper around `schema.safeParse` that keeps type inference pleasant for callers.
 */
function toSafeParseResult<TSchema extends ZodTypeAny>(
  schema: TSchema,
  payload: unknown,
): SafeParseReturnType<SchemaInput<TSchema>, SchemaOutput<TSchema>> {
  return schema.safeParse(payload);
}

/**
 * Attempts to parse a payload with the provided schema. When validation fails the helper writes a
 * structured error response using {@link ErrorSchema} and returns `undefined` so handlers can abort
 * gracefully.
 *
 * @param schema - Zod schema that validates the payload.
 * @param payload - Data to validate.
 * @param reply - Fastify reply used to send errors.
 * @param options - Optional overrides for response status and messaging.
 * @returns The parsed value or `undefined` when validation fails.
 */
export function parseOrReply<TSchema extends ZodTypeAny>(
  schema: TSchema,
  payload: unknown,
  reply: FastifyReply,
  options: ParseOrReplyOptions = {},
): SchemaOutput<TSchema> | undefined {
  const result = toSafeParseResult(schema, payload);

  if (result.success) {
    return result.data;
  }

  const statusCode = options.statusCode ?? 400;
  const messageSource = options.errorMessage;
  const message =
    typeof messageSource === 'function'
      ? messageSource(result.error)
      : messageSource || formatValidationError(result.error);

  reply.status(statusCode).send(ErrorSchema.parse({ error: message }));
  return undefined;
}

/**
 * Validates a handler response before it leaves the server. Throws when validation fails to surface
 * the bug to Fastify's error handler.
 *
 * @param schema - Zod schema that represents the response contract.
 * @param payload - Value being sent to the client.
 * @returns The validated payload.
 * @throws {@link ResponseValidationError} when parsing fails.
 */
export function parseResponse<TSchema extends ZodTypeAny>(
  schema: TSchema,
  payload: unknown,
): SchemaOutput<TSchema> {
  const result = toSafeParseResult(schema, payload);

  if (result.success) {
    return result.data;
  }

  const message = formatValidationError(result.error);
  throw new ResponseValidationError(`Response validation failed: ${message}`);
}
