const nodemailer = require("nodemailer");

const formatMoney = (amount) =>
  `BDT ${Number(amount || 0).toLocaleString("en-BD")}`;

function normalizeRecipient(recipient) {
  if (typeof recipient === "string") {
    return recipient.trim().toLowerCase();
  }

  return typeof recipient?.address === "string"
    ? recipient.address.trim().toLowerCase()
    : "";
}

function buildOrderEmailMessages(order, recipients) {
  const items = order.items
    .map(
      (item) =>
        `- ${item.name} x ${item.quantity}: ${formatMoney(item.price * item.quantity)}`,
    )
    .join("\n");
  const orderId = order._id.toString();
  const summary = [
    `Order ID: ${orderId}`,
    `Customer email: ${order.userEmail || "Unavailable"}`,
    `Payment method: ${order.paymentMethod}`,
    "",
    "Items:",
    items,
    "",
    `Subtotal: ${formatMoney(order.subtotal)}`,
    `Discount: ${formatMoney(order.discount)}`,
    `Shipping: ${formatMoney(order.shippingFee)}`,
    `Total: ${formatMoney(order.total)}`,
  ];

  return [
    {
      recipient: "admin",
      to: recipients.admin,
      subject: `New UniTech order ${orderId}`,
      text: [
        "A new order has been placed.",
        ...summary,
        "",
        "Delivery details:",
        order.deliveryAddress || "Not provided",
      ].join("\n"),
    },
    {
      recipient: "customer",
      to: recipients.customer,
      subject: `UniTech order confirmation ${orderId}`,
      text: [
        "Thank you for your UniTech order.",
        ...summary.filter((line) => !line.startsWith("Customer email:")),
        "",
        "We will contact you about delivery if needed.",
      ].join("\n"),
    },
  ];
}

async function sendOrderEmails(order, options = {}) {
  const env = options.env || process.env;
  const recipients = {
    admin: env.ADMIN_EMAIL?.trim() || "",
    customer:
      typeof order.userEmail === "string" ? order.userEmail.trim() : "",
  };
  const emailStatus = { admin: false, customer: false };
  const messages = buildOrderEmailMessages(order, recipients).filter(
    (message) => message.to,
  );

  if (messages.length === 0) {
    return emailStatus;
  }

  const smtpUser = env.SMTP_USER?.trim();
  const smtpPassword = env.SMTP_PASS;

  if (!smtpUser || !smtpPassword) {
    throw new Error("SMTP_USER and SMTP_PASS must be configured to send order emails");
  }

  const port = Number(env.SMTP_PORT || 465);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be a valid port number");
  }

  const secureSetting = env.SMTP_SECURE?.trim().toLowerCase();

  if (secureSetting && secureSetting !== "true" && secureSetting !== "false") {
    throw new Error("SMTP_SECURE must be true or false");
  }

  const createTransport =
    options.createTransport || nodemailer.createTransport;
  const transporter = createTransport({
    host: env.SMTP_HOST?.trim() || "smtp.gmail.com",
    port,
    secure: secureSetting ? secureSetting === "true" : port === 465,
    auth: { user: smtpUser, pass: smtpPassword },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 10000,
  });
  const from = env.EMAIL_FROM?.trim() || smtpUser;

  await Promise.all(
    messages.map(async ({ recipient, ...message }) => {
      try {
        const info = await transporter.sendMail({ from, ...message });
        const accepted = Array.isArray(info?.accepted)
          ? info.accepted.some(
              (address) =>
                normalizeRecipient(address) ===
                message.to.trim().toLowerCase(),
            )
          : false;
        const rejected = Array.isArray(info?.rejected)
          ? info.rejected.some(
              (address) =>
                normalizeRecipient(address) ===
                message.to.trim().toLowerCase(),
            )
          : false;

        if (accepted && !rejected) {
          emailStatus[recipient] = true;
        } else {
          console.error(`SMTP did not accept the ${recipient} order email`, {
            acceptedCount: info?.accepted?.length || 0,
            rejectedCount: info?.rejected?.length || 0,
            response: info?.response,
          });
        }
      } catch (error) {
        console.error(`Failed to send ${recipient} order email`, error);
      }
    }),
  );

  return emailStatus;
}

module.exports = { buildOrderEmailMessages, sendOrderEmails };
