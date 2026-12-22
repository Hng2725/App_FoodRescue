import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const openapi = JSON.parse(readFileSync("openapi.json", "utf8"));

describe("exported API contract", () => {
  it("describes the native token response for login, refresh and Google", () => {
    for (const action of ["login", "refresh", "google"]) {
      expect(openapi.paths[`/api/v1/auth/${action}`].post.responses["200"].content?.["application/json"].schema)
        .toMatchObject({ properties: { data: { $ref: "#/components/schemas/MobileSessionDto" } } });
    }
    expect(openapi.components.schemas.AuthTokensDto.required)
      .toEqual(expect.arrayContaining(["accessToken", "refreshToken", "tokenType", "accessExpiresInSeconds", "refreshExpiresAt"]));
  });
  it("exports the order API and the shared auth, profile and files contract", () => {
    expect(Object.keys(openapi.paths)).toEqual(expect.arrayContaining([
      "/api/v1/orders", "/api/v1/auth/register", "/api/v1/auth/web/login", "/api/v1/auth/web/refresh",
      "/api/v1/auth/web/logout", "/api/v1/users/me", "/api/v1/files/upload-intents",
    ]));
    expect(openapi.components.schemas.GlobalRole.enum).toContain("BUYER");
    expect(openapi.components.schemas.WebSessionDto.properties).not.toHaveProperty("refreshToken");
    expect(openapi.components.schemas.RegisterDto.required).toEqual(expect.arrayContaining(["email", "password", "displayName"]));
    expect(openapi.components.securitySchemes.frc_refresh).toMatchObject({ in: "cookie", name: "frc_refresh" });
    expect(openapi.paths["/api/v1/auth/web/login"].post.responses["200"].content["application/json"].schema)
      .toMatchObject({ required: ["data", "meta"], properties: { data: { $ref: "#/components/schemas/WebSessionDto" } } });
  });
  it("documents mobile catalog filters, paging and favorite targets", () => {
    const offers = openapi.paths["/api/v1/offers"].get;
    const filters = offers.parameters.map(({name}: {name: string}) => name) as string[];
    expect(filters).toHaveLength(new Set(filters).size);
    expect(filters).toEqual(expect.arrayContaining([
      "query", "city", "storeId", "minPriceVnd", "maxPriceVnd", "latitude", "longitude",
      "radiusKm", "excludeAllergenIds", "cursor", "limit",
    ]));
    expect(offers.responses["200"].content["application/json"].schema.properties.data.$ref)
      .toBe("#/components/schemas/CatalogOfferPageDto");
    expect(openapi.components.schemas.FavoriteTargetDto.properties).toHaveProperty("storeId");
    expect(openapi.paths["/api/v1/stores"].get.parameters.map(({name}: {name: string}) => name))
      .toEqual(expect.arrayContaining(["cursor", "limit"]));
  });
  it("documents buyerId on orders, cursor pages and moderation endpoints", () => {
    expect(openapi.components.schemas.OrderDetailDto.properties).toHaveProperty("buyerId");
    expect(openapi.components.schemas.OrderDetailDto.properties).not.toHaveProperty("pickupCodeHash");
    expect(openapi.components.schemas.CartViewDto.properties).toHaveProperty("previewTotalVnd");
    expect(openapi.components.schemas.OrderPageResponseDto.properties).toHaveProperty("nextCursor");
    expect(openapi.components.schemas.StoreReviewsPageDto.properties).toHaveProperty("nextCursor");
    expect(openapi.components.schemas.ReportPageDto.properties).toHaveProperty("nextCursor");
    expect(openapi.components.schemas.AdminReportsDto.properties).toHaveProperty("nextCursor");
  });
});
