// Authentication: password hashing + JWT bearer tokens.
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { HttpError } = require('./http');

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
const BCRYPT_ROUNDS = 10;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be set in backend/.env and be at least 32 characters long.');
}

const hashPassword = (plain) => bcrypt.hash(plain, BCRYPT_ROUNDS);
const verifyPassword = (plain, hash) => bcrypt.compare(plain, hash);

const signToken = (userId) => jwt.sign({ sub: userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

// Requires a valid "Authorization: Bearer <token>" header.
// Sets req.userId from the verified token - never from the request body.
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'Authentication required');
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (typeof payload.sub !== 'string') throw new Error('bad payload');
    req.userId = payload.sub;
  } catch {
    throw new HttpError(401, 'Invalid or expired token');
  }
  next();
}

module.exports = { hashPassword, verifyPassword, signToken, requireAuth };
