const { test } = require("node:test");
const assert = require("node:assert/strict");
const { sendOrderEmails } = require("../src/services/orderEmail");

const order = {
  _id: { toString: () => "order-123" },
  userEmail: "customer@example.com",
  paymentMethod: "Cash on Delivery",
  deliveryAddress: "Noakhali, Bangladesh",
  items: [{ name: "USB Cable", quantity: 2, price: 150 }],
  subtotal: 300,
  discount: 0,
  shippingFee: 60,
  total: 360,
};

test("sends order details to the configured admin and customer emails", async () => {
  const sentMessages = [];
  const emailStatus = await sendOrderEmails(order, {
    env: {
      ADMIN_EMAIL: "admin@example.com",
      SMTP_USER: "sender@gmail.com",
      SMTP_PASS: "test-password",
    },
    createTransport: (options) => {
      assert.equal(options.host, "smtp.gmail.com");
      assert.equal(options.port, 465);
      assert.equal(options.secure, true);
      return {
        sendMail: async (message) => {
          sentMessages.push(message);
          return { accepted: [message.to], rejected: [] };
        },
      };
    },
  });

  assert.deepEqual(emailStatus, { admin: true, customer: true });
  assert.deepEqual(
    sentMessages.map(({ to }) => to).sort(),
    ["admin@example.com", "customer@example.com"],
  );
  assert.ok(sentMessages.every(({ text }) => text.includes("order-123")));
  assert.ok(sentMessages.every(({ text }) => text.includes("USB Cable x 2")));
});

test("reports a recipient as unsent when SMTP rejects it", async () => {
  const emailStatus = await sendOrderEmails(order, {
    env: {
      ADMIN_EMAIL: "admin@example.com",
      SMTP_USER: "sender@gmail.com",
      SMTP_PASS: "test-password",
    },
    createTransport: () => ({
      sendMail: async ({ to }) => ({
        accepted: to === "admin@example.com" ? [to] : [],
        rejected: to === "customer@example.com" ? [to] : [],
        response: "550 mailbox unavailable",
      }),
    }),
  });

  assert.deepEqual(emailStatus, { admin: true, customer: false });
});

test("fails explicitly if Gmail SMTP credentials are missing", async () => {
  await assert.rejects(
    sendOrderEmails(order, {
      env: {
        ADMIN_EMAIL: "admin@example.com",
      },
    }),
    /SMTP_USER and SMTP_PASS must be configured/,
  );
});
