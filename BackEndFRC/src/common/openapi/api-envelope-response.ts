import { applyDecorators } from "@nestjs/common";
import { ApiExtraModels, ApiResponse, getSchemaPath } from "@nestjs/swagger";
import type { Type } from "@nestjs/common";

export function ApiEnvelopeResponse(status: number, model: Type<unknown>, nullable = false) {
  return applyDecorators(
    ApiExtraModels(model),
    ApiResponse({
      status,
      schema: {
        type: "object",
        required: ["data", "meta"],
        properties: {
          data: nullable ? { allOf: [{ $ref: getSchemaPath(model) }], nullable: true } : { $ref: getSchemaPath(model) },
          meta: {
            type: "object",
            required: ["requestId"],
            properties: { requestId: { type: "string" }, cursor: { type: "string" } },
          },
        },
      },
    }),
  );
}
