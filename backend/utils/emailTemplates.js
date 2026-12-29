// The text of every email the shop sends. Each function returns
// { subject, text, html }; plain text is included for mail apps that don't
// show HTML and because it helps keep emails out of spam.

import { storeUrl } from "./mailer.js"
import { displayOrderNumber } from "./orderNumber.js"

const SHOP = "Nimora"
const SHOP_PHONE = "076 480 1658"

const escapeHtml = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c])

const money = (amount) =>
    `Rs. ${Number(amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

// Same short number the customer sees on the website, e.g. #1A2B3C4D
// NIM-1001 style, or #1A2B3C4D for orders made before numbers existed
export const orderNumber = (orderOrId) => displayOrderNumber(orderOrId)

const orderLink = (order) => `${storeUrl()}/orders/${order._id}`

const layout = (heading, bodyHtml) => `<!DOCTYPE html>
<html><body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,Helvetica,sans-serif;color:#333">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f5;padding:24px 0">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e5e5e5">
<tr><td style="padding:20px 28px;border-bottom:1px solid #eee;font-size:22px;letter-spacing:4px;font-weight:bold">NIMORA</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font-size:20px;color:#111">${escapeHtml(heading)}</h1>
${bodyHtml}
</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid #eee;font-size:12px;color:#888">
${SHOP} · Morawaka, Matara, Sri Lanka · ${SHOP_PHONE}
</td></tr>
</table>
</td></tr></table>
</body></html>`

const p = (html) => `<p style="margin:0 0 14px;font-size:14px;line-height:1.6">${html}</p>`

const button = (href, label) =>
    `<p style="margin:22px 0"><a href="${escapeHtml(href)}" style="background:#000;color:#fff;text-decoration:none;padding:12px 22px;font-size:14px;display:inline-block">${escapeHtml(label)}</a></p>`

const itemsTable = (order) => {
    const rows = order.items.map((item) => `<tr>
<td style="padding:6px 0;font-size:14px">${escapeHtml(item.name)} <span style="color:#888">(${escapeHtml(item.size)}) × ${item.quantity}</span></td>
<td style="padding:6px 0;font-size:14px;text-align:right;white-space:nowrap">${money(item.price * item.quantity)}</td></tr>`).join("")
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 16px;border-top:1px solid #eee;border-bottom:1px solid #eee">
${rows}
${order.discount?.amount ? `<tr><td style="padding:6px 0;font-size:14px;color:#666">Discount (${escapeHtml(order.discount.code)})</td><td style="padding:6px 0;font-size:14px;text-align:right">−${money(order.discount.amount)}</td></tr>` : ""}
<tr><td style="padding:6px 0;font-size:14px;color:#666">Delivery</td><td style="padding:6px 0;font-size:14px;text-align:right">${money(order.deliveryFee)}</td></tr>
<tr><td style="padding:6px 0;font-size:14px;font-weight:bold">Total (cash on delivery)</td><td style="padding:6px 0;font-size:14px;text-align:right;font-weight:bold">${money(order.amount)}</td></tr>
</table>`
}

const itemsText = (order) =>
    order.items.map((item) => `- ${item.name} (${item.size}) x ${item.quantity}: ${money(item.price * item.quantity)}`).join("\n") +
    (order.discount?.amount ? `\nDiscount (${order.discount.code}): -${money(order.discount.amount)}` : "") +
    `\nDelivery: ${money(order.deliveryFee)}\nTotal (cash on delivery): ${money(order.amount)}`

const addressLines = (a = {}) =>
    [`${a.firstName || ""} ${a.lastName || ""}`.trim(), a.street, [a.city, a.state, a.zipcode].filter(Boolean).join(", "), a.country, a.phone].filter(Boolean)

// ---------- Account ----------

export const verifyEmailTemplate = (name, link) => ({
    subject: `Confirm your email for ${SHOP}`,
    text: `Hi ${name},\n\nWelcome to ${SHOP}! Please confirm your email address by opening this link (valid for 24 hours):\n\n${link}\n\nIf you didn't create an account, you can ignore this email.`,
    html: layout(`Welcome to ${SHOP}, ${name}!`,
        p("Please confirm your email address, so we can send you order updates and help if you forget your password.") +
        button(link, "Confirm my email") +
        p(`<span style="color:#888;font-size:12px">This link is valid for 24 hours. If you didn't create an account, you can ignore this email.</span>`))
})

export const passwordResetTemplate = (name, link, minutes) => ({
    subject: `Reset your ${SHOP} password`,
    text: `Hi ${name},\n\nSomeone (hopefully you) asked to reset your ${SHOP} password. Open this link to choose a new one (valid for ${minutes} minutes):\n\n${link}\n\nIf you didn't ask for this, ignore this email: your password stays the same.`,
    html: layout("Reset your password",
        p(`Hi ${escapeHtml(name)}, someone (hopefully you) asked to reset your ${SHOP} password.`) +
        button(link, "Choose a new password") +
        p(`<span style="color:#888;font-size:12px">This link is valid for ${minutes} minutes and works once. If you didn't ask for this, ignore this email: your password stays the same.</span>`))
})

export const passwordChangedTemplate = (name) => ({
    subject: `Your ${SHOP} password was changed`,
    text: `Hi ${name},\n\nYour ${SHOP} password was just changed, and you were logged out on other devices.\n\nIf this wasn't you, reset your password straight away from the login page, or call us on ${SHOP_PHONE}.`,
    html: layout("Your password was changed",
        p(`Hi ${escapeHtml(name)}, your ${SHOP} password was just changed, and you were logged out on other devices.`) +
        p(`If this wasn't you, reset your password straight away from the login page, or call us on ${SHOP_PHONE}.`))
})

// ---------- Orders (customer) ----------

export const orderPlacedTemplate = (order) => {
    const no = orderNumber(order)
    const name = order.address?.firstName || "there"
    return {
        subject: `Order ${no} received – thank you!`,
        text: `Hi ${name},\n\nThank you for your order ${no}. We'll call you if we need anything, and email you when it ships.\n\n${itemsText(order)}\n\nDeliver to:\n${addressLines(order.address).join("\n")}\n\nView your order: ${orderLink(order)}\n\nYou can cancel online while the status is still "Order Placed". Questions? Call ${SHOP_PHONE}.`,
        html: layout(`Thank you for your order, ${name}!`,
            p(`We've received order <b>${escapeHtml(no)}</b>. We'll email you when it ships.`) +
            itemsTable(order) +
            p(`<b>Deliver to</b><br>${addressLines(order.address).map(escapeHtml).join("<br>")}`) +
            button(orderLink(order), "View your order") +
            p(`<span style="color:#888;font-size:12px">You can cancel online while the status is still "Order Placed". Questions? Call ${SHOP_PHONE}.</span>`))
    }
}

const STATUS_MESSAGES = {
    "Shipped": "Good news: your order is on its way.",
    "Out for delivery": "Your order is out for delivery today. Please keep the cash ready and your phone nearby.",
    "Delivered": "Your order has been delivered. We hope you love it! If anything isn't right, contact us within 7 days for a return or exchange.",
    "Cancelled": "Your order has been cancelled."
}

// Statuses that email the customer. "Packing" is skipped to keep emails few.
export const NOTIFY_STATUSES = Object.keys(STATUS_MESSAGES)

export const orderStatusTemplate = (order, status, cancelledBy) => {
    const no = orderNumber(order)
    const name = order.address?.firstName || "there"
    let message = STATUS_MESSAGES[status]
    if (status === "Cancelled") {
        message = cancelledBy === "customer"
            ? "As you asked, your order has been cancelled. Nothing more is needed from you."
            : `Your order has been cancelled by ${SHOP}. If you didn't expect this, please call us on ${SHOP_PHONE}.`
    }
    // Courier details once the parcel is with a courier
    const tracking = status !== "Cancelled" && order.trackingNumber
        ? `${order.courier ? `Courier: ${order.courier}. ` : ""}Tracking number: ${order.trackingNumber}`
        : ""
    return {
        subject: `Order ${no}: ${status}`,
        text: `Hi ${name},\n\n${message}${tracking ? `\n${tracking}` : ""}\n\n${itemsText(order)}\n\nView your order: ${orderLink(order)}\n\nQuestions? Call ${SHOP_PHONE}.`,
        html: layout(`Order ${no}: ${status}`,
            p(`Hi ${escapeHtml(name)}, ${escapeHtml(message)}`) +
            (tracking ? p(`<b>${escapeHtml(tracking)}</b>`) : "") +
            itemsTable(order) +
            button(orderLink(order), "View your order"))
    }
}

// ---------- Shop owner ----------

export const newOrderOwnerTemplate = (order) => {
    const no = orderNumber(order)
    const a = order.address || {}
    return {
        subject: `New order ${no} – ${money(order.amount)}`,
        text: `New order ${no}\n\n${itemsText(order)}\n\nCustomer:\n${addressLines(a).join("\n")}\n${a.email || ""}\n\nManage it in the admin dashboard.`,
        html: layout(`New order ${no}`,
            itemsTable(order) +
            p(`<b>Customer</b><br>${addressLines(a).map(escapeHtml).join("<br>")}<br>${escapeHtml(a.email)}`) +
            p("Manage it in the admin dashboard → Orders."))
    }
}

export const customerCancelledOwnerTemplate = (order) => {
    const no = orderNumber(order)
    const a = order.address || {}
    return {
        subject: `Order ${no} was cancelled by the customer`,
        text: `${a.firstName || ""} ${a.lastName || ""} cancelled order ${no}. The items have been returned to stock.\n\n${itemsText(order)}`,
        html: layout(`Order ${no} cancelled by the customer`,
            p(`${escapeHtml(`${a.firstName || ""} ${a.lastName || ""}`.trim())} cancelled this order. The items have been returned to stock.`) +
            itemsTable(order))
    }
}

export const contactMessageOwnerTemplate = (msg) => ({
    subject: `New message from ${msg.name} (website)`,
    text: `From: ${msg.name} <${msg.email}>${msg.phone ? `\nPhone: ${msg.phone}` : ""}\n\n${msg.message}\n\nReply to this email to answer, or see all messages in the admin dashboard.`,
    html: layout(`New message from ${msg.name}`,
        p(`<b>From:</b> ${escapeHtml(msg.name)} &lt;${escapeHtml(msg.email)}&gt;${msg.phone ? `<br><b>Phone:</b> ${escapeHtml(msg.phone)}` : ""}`) +
        `<div style="margin:0 0 14px;padding:12px;background:#fafafa;border:1px solid #eee;font-size:14px;line-height:1.6;white-space:pre-wrap">${escapeHtml(msg.message)}</div>` +
        p(`<span style="color:#888;font-size:12px">Reply to this email to answer. All messages are also in the admin dashboard → Messages.</span>`))
})
