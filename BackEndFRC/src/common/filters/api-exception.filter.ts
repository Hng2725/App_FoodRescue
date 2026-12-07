import {
  BadRequestException,
  Catch,
  type ExceptionFilter,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
  UnauthorizedException,
  type ArgumentsHost,
} from "@nestjs/common";
import type { ApiFailure } from "../contracts/api-envelope";
import { AppError } from "../errors/app-error";
import { ERROR_CODES } from "../errors/error-codes";
import {
  getRequestId,
  type RequestWithContext,
} from "../interceptors/request-context.interceptor";

interface JsonResponse {
  status(statusCode: number): JsonResponse;
  json(body: ApiFailure): void;
}

interface PublicError {
  status: number;
  code: string;
  message: string;
  details?: unknown;
}

function httpError(exception: HttpException): PublicError {
  const status = exception.getStatus();

  if (exception instanceof BadRequestException) {
    const response = exception.getResponse();
    const messages =
      typeof response === "object" && response !== null && "message" in response
        ? (response as { message?: unknown }).message
        : undefined;

    return {
      status,
      code: ERROR_CODES.VALIDATION_ERROR,
      message: "Request validation failed",
      ...(messages === undefined ? {} : { details: messages }),
    };
  }

  if (exception instanceof UnauthorizedException) {
    return {
      status,
      code: ERROR_CODES.UNAUTHORIZED,
      message: "Authentication is required",
    };
  }

  if (exception instanceof ForbiddenException) {
    return {
      status,
      code: ERROR_CODES.FORBIDDEN,
      message: "This action is not allowed",
    };
  }

  if (exception instanceof NotFoundException) {
    return {
      status,
      code: ERROR_CODES.NOT_FOUND,
      message: "Resource not found",
    };
  }

  if (status === HttpStatus.TOO_MANY_REQUESTS) {
    return {
      status,
      code: ERROR_CODES.RATE_LIMITED,
      message: "Too many requests",
    };
  }

  return {
    status,
    code: `HTTP_${status}`,
    message: "The request could not be completed",
  };
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<RequestWithContext>();
    const response = http.getResponse<JsonResponse>();
    const requestId = getRequestId(request);

    let publicError: PublicError;
    if (exception instanceof AppError) {
      publicError = {
        status: exception.status,
        code: exception.code,
        message: exception.message,
        ...(exception.details === undefined
          ? {}
          : { details: exception.details }),
      };
    } else if (exception instanceof HttpException) {
      publicError = httpError(exception);
    } else {
      publicError = {
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        code: ERROR_CODES.INTERNAL_ERROR,
        message: "An unexpected error occurred",
      };
      this.logger.error(`Unexpected API error [requestId=${requestId}]`);
    }

    response.status(publicError.status).json({
      error: {
        code: publicError.code,
        message: publicError.message,
        ...(publicError.details === undefined
          ? {}
          : { details: publicError.details }),
      },
      meta: { requestId },
    });
  }
}
