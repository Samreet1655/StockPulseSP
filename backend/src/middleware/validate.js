const AppError = require('../utils/AppError');
// Validates and replaces req.body with the parsed value (unknown keys, such as "role", are stripped).
module.exports = (schema) => (req, res, next) => {
  const r = schema.safeParse(req.body ?? {});
  if (r.success) { req.body = r.data; return next(); }
  const details = {};
  for (const i of r.error.issues) { const k = i.path[i.path.length - 1] ?? 'body'; if (!(k in details)) details[k] = i.message; }
  next(new AppError('Validation failed', 400, details));
};
