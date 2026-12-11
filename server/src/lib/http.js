export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export const badRequest = (msg, extra) => new HttpError(400, msg, extra);
export const notFound = (msg = "Not found") => new HttpError(404, msg);

export function errorHandler(err, _req, res, _next) {
  const status = err.status || (err.name === "MulterError" ? 400 : 500);
  if (!err.status && status >= 500) console.error(err);
  res.status(status).json({ error: err.message || "Something went wrong", ...(err.extra || {}) });
}

export const pick = (obj, keys) =>
  Object.fromEntries(keys.filter((k) => obj?.[k] !== undefined).map((k) => [k, obj[k]]));

export const todayISO = (d = new Date()) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};
