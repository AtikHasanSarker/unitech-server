const { test } = require("node:test");
const assert = require("node:assert/strict");

if (!process.env.AUTH_ISSUER) {
  process.env.AUTH_ISSUER = "unitech-admin-tests";
}
if (!process.env.AUTH_AUDIENCE) {
  process.env.AUTH_AUDIENCE = "unitech-admin-api-tests";
}
if (!process.env.CLIENT_URL) {
  process.env.CLIENT_URL = "http://127.0.0.1";
}

const { requireAdmin } = require("../src/middleware/verifyToken");

function createResponse() {
  return {
    statusCode: null,
    body: null,
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("only the configured admin email with the admin role is authorized", () => {
  const originalAdminEmail = process.env.ADMIN_EMAIL;
  process.env.ADMIN_EMAIL = "owner@example.com";

  try {
    let nextCalled = false;
    const response = createResponse();
    requireAdmin(
      { user: { role: "admin", email: " OWNER@example.com " } },
      response,
      () => {
        nextCalled = true;
      },
    );

    assert.equal(nextCalled, true);
    assert.equal(response.statusCode, null);
  } finally {
    if (originalAdminEmail === undefined) {
      delete process.env.ADMIN_EMAIL;
    } else {
      process.env.ADMIN_EMAIL = originalAdminEmail;
    }
  }
});

test("admin role with a different email is denied", () => {
  const originalAdminEmail = process.env.ADMIN_EMAIL;
  process.env.ADMIN_EMAIL = "owner@example.com";

  try {
    let nextCalled = false;
    const response = createResponse();
    requireAdmin(
      { user: { role: "admin", email: "other@example.com" } },
      response,
      () => {
        nextCalled = true;
      },
    );

    assert.equal(nextCalled, false);
    assert.equal(response.statusCode, 403);
    assert.equal(response.body.success, false);
  } finally {
    if (originalAdminEmail === undefined) {
      delete process.env.ADMIN_EMAIL;
    } else {
      process.env.ADMIN_EMAIL = originalAdminEmail;
    }
  }
});

test("admin access is denied when ADMIN_EMAIL is not configured", () => {
  const originalAdminEmail = process.env.ADMIN_EMAIL;
  delete process.env.ADMIN_EMAIL;

  try {
    let nextCalled = false;
    const response = createResponse();
    requireAdmin(
      { user: { role: "admin", email: "owner@example.com" } },
      response,
      () => {
        nextCalled = true;
      },
    );

    assert.equal(nextCalled, false);
    assert.equal(response.statusCode, 403);
  } finally {
    if (originalAdminEmail !== undefined) {
      process.env.ADMIN_EMAIL = originalAdminEmail;
    }
  }
});
