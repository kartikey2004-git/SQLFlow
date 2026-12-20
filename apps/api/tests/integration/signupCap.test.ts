import { describe, it, expect, afterAll, afterEach } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app";
import { cleanupTestData, createTestUser } from "../helpers/fixtures";

const app = createApp();

afterEach(() => {
  delete process.env.MAX_USERS;
});

afterAll(cleanupTestData);

describe("Pilot sign-up cap (MAX_USERS)", () => {
  it("blocks new sign-ups once the cap is reached", async () => {
    await createTestUser();
    process.env.MAX_USERS = "1";

    const res = await request(app)
      .post("/auth/sign-up/email")
      .send({ email: `test_cap_${Date.now()}@example.com`, password: "password123", name: "Over Cap" });

    expect(res.status).toBe(403);
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("allows sign-ups when MAX_USERS is unset", async () => {
    const res = await request(app)
      .post("/auth/sign-up/email")
      .send({ email: `test_cap_ok_${Date.now()}@example.com`, password: "password123", name: "Under Cap" });

    expect(res.status).toBe(200);
  });
});
