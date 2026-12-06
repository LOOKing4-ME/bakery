import type { User } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { authorize, authorizeBakeryOwner, deriveRoles } from "./authorize";

const baseUser: User = {
  id: "u1",
  email: "a@example.mn",
  phone: null,
  passwordHash: "x",
  avatarKey: null,
  name: "A",
  isAdmin: false,
  createdAt: new Date(),
};

describe("deriveRoles", () => {
  it("makes everyone a customer", () => {
    expect(deriveRoles(baseUser, null)).toEqual(["customer"]);
  });

  it("adds baker for bakery owners", () => {
    expect(deriveRoles(baseUser, "b1")).toEqual(["customer", "baker"]);
  });

  it("adds admin for isAdmin users", () => {
    expect(deriveRoles({ ...baseUser, isAdmin: true }, null)).toEqual(["customer", "admin"]);
  });
});

describe("authorize", () => {
  const customer = { roles: ["customer" as const] };
  const admin = { roles: ["customer" as const, "admin" as const] };

  it("requires a user", () => {
    expect(authorize(null)).toBe("unauthenticated");
    expect(authorize(null, "admin")).toBe("unauthenticated");
  });

  it("allows any signed-in user when no role is required", () => {
    expect(authorize(customer)).toBe("ok");
  });

  it("forbids users lacking the role", () => {
    expect(authorize(customer, "admin")).toBe("forbidden");
    expect(authorize(customer, "baker")).toBe("forbidden");
  });

  it("allows users with the role", () => {
    expect(authorize(admin, "admin")).toBe("ok");
    expect(authorize(customer, "customer")).toBe("ok");
  });
});

describe("authorizeBakeryOwner", () => {
  it("requires a user", () => {
    expect(authorizeBakeryOwner(null, "b1")).toBe("unauthenticated");
  });

  it("allows the owner only", () => {
    expect(authorizeBakeryOwner({ bakeryId: "b1" }, "b1")).toBe("ok");
    expect(authorizeBakeryOwner({ bakeryId: "b2" }, "b1")).toBe("forbidden");
    expect(authorizeBakeryOwner({ bakeryId: null }, "b1")).toBe("forbidden");
  });
});
