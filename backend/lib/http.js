// Small HTTP helpers shared by every route module.

class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

// Validates `data` against a zod schema. Throws a 400 HttpError with readable
// field messages when invalid, otherwise returns the parsed (typed/trimmed) value.
function validate(schema, data) {
  const result = schema.safeParse(data ?? {});
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join('.') || '(body)',
      message: issue.message,
    }));
    throw new HttpError(400, details.map((d) => `${d.field}: ${d.message}`).join('; '), details);
  }
  return result.data;
}

// Public shape of a user. The password hash is never included.
const publicUserSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  avatarUrl: true,
  createdAt: true,
};

module.exports = { HttpError, validate, publicUserSelect };
